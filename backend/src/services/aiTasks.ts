/** AI use-cases: meal parsing (text/photo) and the command router/assistant. */
import type { CommandResponse, MealType, ParseMealRequest, ParseMealResponse } from '../types/api';
import { aiCommandSchema, aiParseMealSchema, type AICommand } from '../types/schemas';
import type { UserDoc } from '../models/User';
import { ChatMessage } from '../models/ChatMessage';
import { FoodLogModel } from '../models/FoodLog';
import { WeightLog } from '../models/WeightLog';
import { SEED_FOODS } from '../data/foods';
import { commandGeminiSchema, generateJSON, parseMealGeminiSchema } from './aiService';
import { defaultMealType, getDaySummary, itemsTotals } from './aggregation';
import { itemsLabel, reconcileItems } from './foodMatch';
import { applyTargets } from './targets';
import { toPublicUser } from './serialize';

const FOOD_LIST = SEED_FOODS.map((f) => `${f.key} = ${f.name}`).join('\n');

const PORTION_RULES = `
PORTION CONVENTIONS (Indian hostel / mess):
- 1 katori (small steel bowl) ≈ 150 g of dal, sabzi, curd, rajma, chole, sambar
- 1 roti/chapati ≈ 40 g; 1 paratha ≈ 80 g; 1 puri ≈ 25 g; 1 idli ≈ 40 g; 1 dosa ≈ 90 g
- 1 plate rice ≈ 250 g cooked; 1 katori rice ≈ 150 g; 1 plate poha/upma ≈ 200 g
- 1 egg ≈ 50 g; 1 egg white ≈ 33 g; 1 scoop whey ≈ 30–32 g; 1 serving creatine = 5 g
- 1 glass milk ≈ 250 mL ≈ 258 g; 1 cup chai ≈ 120 mL; 1 tbsp ≈ 15 g (oil/ghee 13–14 g); 1 tsp ≈ 5 g
- 1 mess veg thali ≈ 580 g (rice, 2 roti, dal, sabzi, salad)
- Restaurant/mess sabzi usually carries 1–2 tsp oil per katori; dal tadka ≈ 1 tsp ghee per katori; paratha ≈ 1 tsp ghee each.`;

const ITEM_RULES = `
ITEM RULES:
1. List EVERY component as its own item, including cooking oil, ghee, butter, sugar in tea, and sauces.
2. "grams" is the total edible weight eaten for that item (all servings combined). "servings" is the count (e.g. 4 for "4 eggs").
3. "per100g" holds nutrient values per 100 g of the food AS EATEN. Use null for any value you do not know with reasonable confidence — never put 0 for unknown. Only use 0 when the food truly contains none (e.g. fiber in egg, cholesterol-free oil carbs).
4. If the item is one of the KILO database foods below, set "foodKey" to its key (the server will use database values). Otherwise foodKey = null.
5. "estimatedFields" lists every nutrient key whose value you estimated rather than knew from a reference database.
6. confidence_score: 0–1 for how sure you are about identity + portion. Photos without scale cues ≤ 0.6.
7. prebiotic_score and satiety_index are 1–10; nova_group 1–4; glycemic_load for the portion. Null if unsure.

KILO DATABASE FOODS (key = name):
${FOOD_LIST}`;

/**
 * Did the user name a meal slot? Models tend to guess one (often "lunch") even when
 * told not to, so their guess is only trusted when the text actually mentions a meal.
 */
const MEAL_WORDS = /\b(breakfast|brunch|lunch|dinner|supper|snacks?|pre[\s-]?workout|post[\s-]?workout|before (the )?gym|after (the )?gym|morning|evening|night|tiffin|nashta|khana)\b/i;
export function mentionsMealSlot(text: string | undefined): boolean {
  return Boolean(text && MEAL_WORDS.test(text));
}

/* ------------------------------------------------------------------ */
/* parse-meal                                                          */
/* ------------------------------------------------------------------ */

export async function parseMeal(user: UserDoc, req: ParseMealRequest): Promise<ParseMealResponse> {
  const isPhoto = Boolean(req.imageBase64);
  const prompt = [
    isPhoto
      ? 'Identify every food and drink in this photo and estimate portions using visual scale cues (a standard steel thali ≈ 30 cm, katori ≈ 150 mL, spoon ≈ 15 cm).'
      : 'Parse this meal description into individual food items.',
    req.text ? `User's description: """${req.text}"""` : '',
    req.mealType ? `Meal slot chosen by the user: ${req.mealType}.` : 'Set mealType only if the description names the meal (e.g. "for lunch", "post workout"); otherwise null.',
  ]
    .filter(Boolean)
    .join('\n');

  const { data, provider } = await generateJSON({
    label: 'parse-meal',
    system: `You are KILO's nutrition parser for Indian college athletes and lifters. Return structured JSON only.\n${PORTION_RULES}\n${ITEM_RULES}`,
    prompt,
    imageBase64: req.imageBase64,
    imageMimeType: 'image/jpeg',
    schema: parseMealGeminiSchema,
    validator: aiParseMealSchema,
  });

  const items = await reconcileItems(data.items, isPhoto ? 'ai_photo' : 'ai_text');
  const aiSlot = mentionsMealSlot(req.text) ? data.mealType : null;
  const mealType: MealType = req.mealType ?? aiSlot ?? defaultMealType(user.timezone);
  return { items, mealType, provider };
}

/* ------------------------------------------------------------------ */
/* command router / assistant                                          */
/* ------------------------------------------------------------------ */

const ROUTING = `
INTENTS:
- NAVIGATE: user wants to open a screen. Set "route" (whitelist only) and for the logger optionally params.mode.
- LOG_FOOD: user states they ate/drank something or asks to log food. Fill "logPayload" with mealType + items. The server saves it.
- QUERY_STATS: user asks about their numbers (protein left, calories, fiber…). Answer from the provided totals/targets in "reply".
- UPDATE_GOAL: user wants to change phase (clean_bulk | recomp | cut | maintain | peak_week), activity level (1.2–1.9) or bodyweight (kg). Fill "goalPatch" with only those fields.
- CHAT: anything else (nutrition questions, advice). Answer briefly in "reply".

ROUTE WHITELIST & EXAMPLES:
- "home", "dashboard", "today" → /(tabs)
- "log a meal", "add food" → /(tabs)/log
- "scan my food", "camera", "photo of my plate" → /(tabs)/log with params.mode = "camera"
- "scan barcode" → /(tabs)/log with params.mode = "barcode"
- "search food" → /(tabs)/log with params.mode = "search"
- "log water", "log creatine", "hydration" (without an amount) → /(tabs)/log with params.mode = "hydration"
- "analytics", "stats hub" → /(tabs)/analytics
- "show my fiber", "roughage" → /analytics/roughage
- "vitamins", "micros", "minerals", "sodium" → /analytics/micros
- "my weight", "check my bulk", "physique", "log weight" → /analytics/physique
- "meal planner", "grocery list", "plan my week" → /(tabs)/planner
- "recipes", "my shakes" → /recipes
- "squad", "compare with friends", "leaderboard" → /squad
- "settings", "update my calories", "switch to lbs" → /settings
- "assistant", "chat" → /(tabs)/assistant
- "switch profile", "log out" → /onboarding

LOG_FOOD EXAMPLE: "Log 4 boiled eggs and 1 scoop whey post workout" →
intent LOG_FOOD, route null, logPayload { mealType: "post_workout", items: [ {name "Boiled egg", foodKey "boiled_egg", grams 200, servings 4, …}, {name "Whey protein", foodKey "whey_concentrate", grams 32, servings 1, …} ] }, reply "Logged 4 eggs + whey."

RULES:
- route MUST be null unless intent is NAVIGATE. logPayload MUST be null unless intent is LOG_FOOD. goalPatch MUST be null unless intent is UPDATE_GOAL.
- If the meal slot isn't stated for LOG_FOOD, use the suggested default slot given below.
- Water or creatine WITH an amount ("drank 500 ml water") is not food: use NAVIGATE to /(tabs)/log with mode "hydration" and say they can tap to log it.
- "reply" is 1–2 short sentences, friendly, numbers rounded, no emojis.`;

export async function runCommand(user: UserDoc, message: string, dateKey: string): Promise<CommandResponse> {
  const [summary, history] = await Promise.all([
    getDaySummary(user, dateKey),
    ChatMessage.find({ userId: user._id }).sort({ createdAt: -1 }).limit(10).lean(),
  ]);
  const t = summary.totals;
  const context = [
    `PROFILE: ${user.name}, ${user.sex}, ${user.weightKg} kg, phase ${user.phase}, activity ${user.activityLevel}.`,
    `TODAY (${dateKey}, ${summary.isTrainingDay ? 'training' : 'rest'} day) TARGETS: ${summary.targets.calories} kcal, P ${summary.targets.protein_g} g, C ${summary.targets.carbs_g} g, F ${summary.targets.fat_g} g, fiber ${summary.targets.fiber_g} g, water ${summary.targets.water_ml} mL.`,
    `EATEN: ${t.calories ?? 0} kcal, P ${t.protein_g ?? 0} g, C ${t.carbs_g ?? 0} g, F ${t.fat_total_g ?? 0} g, fiber ${t.fiber_total_g ?? 0} g, sodium ${t.sodium_mg ?? 'unknown'} mg; water ${summary.hydration.water_ml} mL; creatine ${summary.hydration.creatine_g} g.`,
    `SUGGESTED DEFAULT MEAL SLOT: ${defaultMealType(user.timezone)}`,
    'RECENT CONVERSATION (oldest first):',
    ...history.reverse().map((m) => `${m.role.toUpperCase()}: ${m.content}`),
    '',
    `USER MESSAGE: """${message}"""`,
  ].join('\n');

  const { data } = await generateJSON<AICommand>({
    label: 'command',
    system: `You are KILO, the in-app assistant and command router of a nutrition tracker for Indian college athletes. Return structured JSON only.\n${ROUTING}\n${PORTION_RULES}\n${ITEM_RULES}`,
    prompt: context,
    schema: commandGeminiSchema,
    validator: aiCommandSchema,
  });

  const res: CommandResponse = {
    intent: data.intent,
    route: null,
    params: {},
    reply: data.reply,
    logged: null,
    user: null,
  };

  if (data.intent === 'NAVIGATE' && data.route) {
    res.route = data.route;
    res.params = data.route === '/(tabs)/log' ? data.params : {};
  } else if (data.intent === 'LOG_FOOD' && data.logPayload && data.logPayload.items.length > 0) {
    const items = await reconcileItems(data.logPayload.items, 'ai_text');
    const totals = itemsTotals(items);
    const log = await FoodLogModel.create({
      userId: user._id,
      dateKey,
      mealType: mentionsMealSlot(message) ? data.logPayload.mealType : defaultMealType(user.timezone),
      items,
      totals,
    });
    res.logged = { logId: log._id.toString(), label: `Logged ${itemsLabel(items)}`, calories: totals.calories };
  } else if (data.intent === 'UPDATE_GOAL' && data.goalPatch) {
    const g = data.goalPatch;
    let changed = false;
    if (g.phase) {
      user.phase = g.phase;
      changed = true;
    }
    if (typeof g.activityLevel === 'number') {
      user.activityLevel = g.activityLevel;
      changed = true;
    }
    if (typeof g.weightKg === 'number') {
      user.weightKg = g.weightKg;
      changed = true;
      await WeightLog.updateOne(
        { userId: user._id, dateKey },
        { $set: { weightKg: g.weightKg }, $setOnInsert: { waistCm: null, note: null } },
        { upsert: true },
      );
    }
    if (changed) {
      applyTargets(user);
      await user.save();
      res.user = toPublicUser(user.toObject());
    } else {
      res.intent = 'CHAT';
    }
  } else if (data.intent === 'NAVIGATE' || data.intent === 'LOG_FOOD' || data.intent === 'UPDATE_GOAL') {
    // Intent without its payload — degrade to a chat reply.
    res.intent = 'CHAT';
  }

  await ChatMessage.insertMany([
    { userId: user._id, role: 'user', content: message, intent: null },
    { userId: user._id, role: 'assistant', content: res.reply, intent: res.intent },
  ]);
  return res;
}
