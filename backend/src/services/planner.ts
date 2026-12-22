/**
 * Weekly meal planner.
 * 1. Ask the AI for a 7-day plan built only from seeded food keys (budget, hostel-friendly).
 *    If the AI is unavailable or returns unusable data, use built-in rotating templates.
 * 2. Deterministically scale each day to hit the user's targets (±10 %).
 * 3. Build the grocery list by summing ingredients (no second AI call).
 */
import type { GeneratePlanRequest, MealType, PlanDay, PlanItem, PlanMeal } from '../types/api';
import { nutrientsForGrams, sumNutrients } from '../types/nutrients';
import { SEED_BY_KEY, SEED_FOODS, type Diet, type SeedFood } from '../data/foods';
import type { UserDoc } from '../models/User';
import { aiMealPlanSchema, type AIMealPlan } from '../types/schemas';
import { aiConfigured, generateJSON, mealPlanGeminiSchema } from './aiService';
import { dayTargets } from './calculator';
import { addDays } from '../utils/dates';
import { isTrainingDay } from './aggregation';

type Slot = { mealType: MealType; name: string; items: [string, number][] };

/* ------------------------------------------------------------------ */
/* Templates (fallback + sanity anchor)                                */
/* ------------------------------------------------------------------ */

const TEMPLATES: Record<'breakfast' | 'lunch' | 'pre_workout' | 'post_workout' | 'dinner' | 'snack', Slot[]> = {
  breakfast: [
    { mealType: 'breakfast', name: 'Oats, milk & banana', items: [['oats', 60], ['whole_milk', 250], ['banana', 118], ['peanut_butter', 16]] },
    { mealType: 'breakfast', name: 'Eggs on brown toast', items: [['boiled_egg', 200], ['brown_bread', 56], ['banana', 118]] },
    { mealType: 'breakfast', name: 'Poha with eggs & curd', items: [['poha', 250], ['boiled_egg', 100], ['curd', 150]] },
    { mealType: 'breakfast', name: 'Paneer paratha & curd', items: [['paratha', 160], ['paneer', 60], ['curd', 150]] },
    { mealType: 'breakfast', name: 'Idli sambar & milk', items: [['idli', 160], ['sambar', 150], ['skim_milk', 250]] },
  ],
  lunch: [
    { mealType: 'lunch', name: 'Rice, dal & chicken', items: [['white_rice', 250], ['dal_tadka', 150], ['chicken_breast_cooked', 150], ['cucumber', 100]] },
    { mealType: 'lunch', name: 'Roti, rajma & curd', items: [['roti', 160], ['rajma', 150], ['curd', 150], ['spinach', 150]] },
    { mealType: 'lunch', name: 'Brown rice, chole & paneer', items: [['brown_rice', 200], ['chole', 150], ['paneer', 80], ['tomato', 100]] },
    { mealType: 'lunch', name: 'Mess thali + curd', items: [['mess_veg_thali', 580], ['curd', 150]] },
    { mealType: 'lunch', name: 'Rice, sambar & fish', items: [['white_rice', 250], ['sambar', 150], ['fish_rohu', 150], ['carrot', 60]] },
  ],
  pre_workout: [
    { mealType: 'pre_workout', name: 'Banana & coffee', items: [['banana', 118], ['black_coffee', 240], ['dates', 30]] },
    { mealType: 'pre_workout', name: 'Toast & honey', items: [['white_bread', 50], ['honey', 14], ['banana', 118]] },
  ],
  post_workout: [
    { mealType: 'post_workout', name: 'Whey in milk', items: [['whey_concentrate', 32], ['skim_milk', 250]] },
    { mealType: 'post_workout', name: 'Greek yogurt bowl', items: [['greek_yogurt', 170], ['banana', 118], ['chia_seeds', 12]] },
  ],
  dinner: [
    { mealType: 'dinner', name: 'Roti, chicken & broccoli', items: [['roti', 160], ['chicken_thigh', 150], ['broccoli', 100], ['dal_tadka', 150]] },
    { mealType: 'dinner', name: 'Paneer, palak & roti', items: [['roti', 120], ['paneer', 100], ['spinach', 150], ['kala_chana', 150]] },
    { mealType: 'dinner', name: 'Soya chunks rice bowl', items: [['soy_chunks', 50], ['white_rice', 200], ['dal_tadka', 150], ['cucumber', 100]] },
    { mealType: 'dinner', name: 'Tofu stir-fry & rice', items: [['tofu', 150], ['brown_rice', 200], ['broccoli', 100], ['olive_oil', 7]] },
    { mealType: 'dinner', name: 'Egg bhurji & roti', items: [['omelette', 180], ['roti', 120], ['moong_sprouts', 100]] },
  ],
  snack: [
    { mealType: 'snack', name: 'Peanuts & apple', items: [['peanuts', 30], ['apple', 182]] },
    { mealType: 'snack', name: 'Sprouts chaat', items: [['moong_sprouts', 150], ['tomato', 60], ['onion', 30]] },
    { mealType: 'snack', name: 'Curd, papaya & flax', items: [['curd', 150], ['papaya', 145], ['flax_seeds', 10]] },
    { mealType: 'snack', name: 'Almonds & orange', items: [['almonds', 20], ['orange', 130]] },
  ],
};

const DIET_RANK: Record<Diet, number> = { veg: 0, egg: 1, nonveg: 2 };

function allowed(slot: Slot, vegetarian: boolean): boolean {
  if (!vegetarian) return true;
  return slot.items.every(([k]) => DIET_RANK[SEED_BY_KEY.get(k)?.diet ?? 'veg'] === 0);
}

function templateWeek(vegetarian: boolean, trainingFlags: boolean[]): Slot[][] {
  const pick = (list: Slot[], i: number) => {
    const ok = list.filter((s) => allowed(s, vegetarian));
    return ok[i % ok.length];
  };
  return trainingFlags.map((training, i) => {
    const day: Slot[] = [pick(TEMPLATES.breakfast, i), pick(TEMPLATES.lunch, i)];
    if (training) day.push(pick(TEMPLATES.pre_workout, i), pick(TEMPLATES.post_workout, i));
    day.push(pick(TEMPLATES.snack, i), pick(TEMPLATES.dinner, i));
    return day;
  });
}

/* ------------------------------------------------------------------ */
/* Scaling to targets                                                  */
/* ------------------------------------------------------------------ */

const toPlanItem = (food: SeedFood, grams: number): PlanItem => {
  const g = Math.max(5, Math.round(grams / 5) * 5);
  return { foodKey: food.key, name: food.name, grams: g, nutrients: nutrientsForGrams(food.per100g, g) };
};

const kcalOf = (items: PlanItem[]) => items.reduce((s, i) => s + (i.nutrients.calories ?? 0), 0);
const proteinOf = (items: PlanItem[]) => items.reduce((s, i) => s + (i.nutrients.protein_g ?? 0), 0);

/** Scale a day so calories match the target and protein is within −10 %. */
function fitDay(slots: Slot[], targetKcal: number, targetProtein: number): PlanMeal[] {
  let meals: { mealType: MealType; name: string; items: { food: SeedFood; grams: number }[] }[] = slots.map((s) => ({
    mealType: s.mealType,
    name: s.name,
    items: s.items
      .map(([k, g]) => ({ food: SEED_BY_KEY.get(k), grams: g }))
      .filter((x): x is { food: SeedFood; grams: number } => Boolean(x.food)),
  }));
  meals = meals.filter((m) => m.items.length > 0);

  const build = () => meals.map((m) => ({ mealType: m.mealType, name: m.name, items: m.items.map((i) => toPlanItem(i.food, i.grams)) }));
  const flat = () => build().flatMap((m) => m.items);

  const scaleAll = (exclude?: string) => {
    const items = flat();
    const fixed = items.filter((i) => i.foodKey === exclude).reduce((s, i) => s + (i.nutrients.calories ?? 0), 0);
    const scalable = kcalOf(items) - fixed;
    if (scalable <= 0) return;
    const factor = Math.min(2.5, Math.max(0.4, (targetKcal - fixed) / scalable));
    for (const m of meals) for (const i of m.items) if (i.food.key !== exclude) i.grams *= factor;
  };

  scaleAll();
  const protein = proteinOf(flat());
  if (protein < targetProtein * 0.9) {
    const whey = SEED_BY_KEY.get('whey_concentrate');
    if (whey) {
      const needed = Math.min(64, Math.ceil(((targetProtein - protein) / (whey.per100g.protein_g ?? 78)) * 100));
      let host = meals.find((m) => m.mealType === 'post_workout') ?? meals.find((m) => m.mealType === 'snack');
      if (!host) {
        host = { mealType: 'snack', name: 'Protein shake', items: [] };
        meals.push(host);
      }
      const existing = host.items.find((i) => i.food.key === whey.key);
      if (existing) existing.grams += needed;
      else host.items.push({ food: whey, grams: needed });
      scaleAll(whey.key);
    }
  }
  return build();
}

/* ------------------------------------------------------------------ */
/* AI plan                                                             */
/* ------------------------------------------------------------------ */

async function aiWeek(user: UserDoc, opts: GeneratePlanRequest, trainingFlags: boolean[]): Promise<Slot[][] | null> {
  if (!aiConfigured()) return null;
  const vegetarian = opts.vegetarian ?? false;
  const foods = SEED_FOODS.filter((f) => f.key !== 'creatine' && (!vegetarian || f.diet === 'veg'))
    .map((f) => {
      const n = f.per100g;
      return `${f.key} | ${f.name} | per100g ${n.calories} kcal P${n.protein_g} C${n.carbs_g} F${n.fat_total_g} fib${n.fiber_total_g ?? '?'} | ₹${f.priceINRPer100g}/100g | ${f.diet} | servings: ${f.servingSizes.map((s) => `${s.label}=${s.grams}g`).join(', ')}`;
    })
    .join('\n');
  const t = user.targets;
  const prompt = [
    `Create a 7-day high-protein, budget meal plan for a ${user.sex} athlete, ${user.weightKg} kg, phase ${user.phase}.`,
    `Daily targets: ${t.calories} kcal, protein ${t.protein_g} g, carbs ${t.carbs_g} g, fat ${t.fat_g} g, fiber ≥ ${t.fiber_g} g. Each day must land within ±10 % of these.`,
    `Training days (Mon→Sun): ${trainingFlags.map((f) => (f ? 'T' : 'R')).join(' ')} — include pre_workout and post_workout meals on T days.`,
    `Budget: about ₹${opts.budgetINRPerDay ?? 250} per day. Hostel-friendly: no oven, mostly mess food + simple add-ons (eggs, whey, curd, fruit, sprouts, peanuts, soy chunks).`,
    vegetarian ? 'STRICTLY vegetarian (no eggs, meat or fish).' : 'Eggs, chicken and fish are allowed.',
    opts.notes ? `User notes: ${opts.notes}` : '',
    'Use ONLY these foodKeys (grams are as eaten):',
    foods,
    'Vary meals across days; 4–6 meals per day; realistic portions. Meal names must only mention foods that are in that meal.',
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const { data } = await generateJSON<AIMealPlan>({
      label: 'meal-plan',
      budgetMs: 55_000,
      perCallMs: 40_000,
      system: 'You are KILO, a sports dietitian for Indian college athletes. Return structured JSON only.',
      prompt,
      schema: mealPlanGeminiSchema,
      validator: aiMealPlanSchema,
      temperature: 0.6,
    });
    const week = data.days.map((d) =>
      d.meals
        .map((m) => {
          const items = m.items.filter((i) => SEED_BY_KEY.has(i.foodKey) && i.foodKey !== 'creatine').map((i) => [i.foodKey, i.grams] as [string, number]);
          return { mealType: m.mealType, name: mealTitle(m.name, items), items };
        })
        .filter((m) => m.items.length > 0),
    );
    return week.every((d) => d.length >= 2) ? week : null;
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn('[planner] AI plan failed, using templates:', err instanceof Error ? err.message : err);
    return null;
  }
}

/** Words a meal title may use without naming a food. */
const TITLE_FILLER = new Set(['with', 'and', 'plus', 'bowl', 'plate', 'shake', 'meal', 'combo', 'mess', 'thali', 'style', 'quick', 'light', 'heavy', 'power', 'protein', 'high', 'bulk', 'post', 'workout', 'pre', 'snack', 'lunch', 'dinner', 'breakfast', 'side', 'mix', 'masala', 'homemade', 'simple', 'classic', 'hostel', 'fresh', 'healthy', 'loaded']);

/**
 * Keep the model's title only if every food it names is actually in the meal. Items
 * with unknown foodKeys are dropped, so a title like "Whey & Rice Puffs" can outlive
 * its rice puffs; then the title is rebuilt from the real items.
 */
export function mealTitle(title: string, items: [string, number][]): string {
  const known = items
    .map(([k]) => SEED_BY_KEY.get(k))
    .filter((f): f is SeedFood => Boolean(f))
    .flatMap((f) => [f.name, f.key.replace(/_/g, ' '), ...f.aliases])
    .join(' ')
    .toLowerCase();
  const words = title.toLowerCase().match(/[a-z]{4,}/g) ?? [];
  const honest = words.every((w) => TITLE_FILLER.has(w) || known.includes(w) || known.includes(w.replace(/e?s$/, '')));
  if (honest && title.trim()) return title.trim();
  const names = items.map(([k]) => SEED_BY_KEY.get(k)?.name.replace(/\s*\(.*\)$/, '')).filter(Boolean);
  return names.slice(0, 3).join(' + ');
}

/* ------------------------------------------------------------------ */
/* Grocery list                                                        */
/* ------------------------------------------------------------------ */

/** How cooked/as-eaten foods map to what you actually buy (factor = raw grams per eaten gram). */
const BUY_AS: Record<string, { name: string; factor: number; unitFrom?: string } | 'mess'> = {
  white_rice: { name: 'Rice (raw)', factor: 0.4 },
  brown_rice: { name: 'Brown rice (raw)', factor: 0.4 },
  dal_tadka: { name: 'Toor / moong dal (raw)', factor: 0.33 },
  rajma: { name: 'Rajma (dry)', factor: 0.35 },
  chole: { name: 'Kabuli chana (dry)', factor: 0.35 },
  kala_chana: { name: 'Kala chana (dry)', factor: 0.45 },
  chicken_breast_cooked: { name: 'Chicken breast (raw)', factor: 1.35 },
  chicken_thigh: { name: 'Chicken thigh (raw)', factor: 1.35 },
  fish_rohu: { name: 'Rohu fish (raw)', factor: 1.3 },
  roti: { name: 'Atta (whole wheat flour)', factor: 0.7 },
  poha: { name: 'Poha (dry)', factor: 0.4 },
  upma: { name: 'Rava / suji', factor: 0.35 },
  omelette: { name: 'Eggs', factor: 0.85, unitFrom: 'boiled_egg' },
  boiled_egg: { name: 'Eggs', factor: 1, unitFrom: 'boiled_egg' },
  egg_whites: { name: 'Eggs', factor: 1, unitFrom: 'egg_whites' },
  paratha: 'mess',
  idli: 'mess',
  dosa: 'mess',
  sambar: 'mess',
  mess_veg_thali: 'mess',
};

export interface GroceryLine {
  name: string;
  qty: number;
  unit: string;
  estCostINR: number;
}

export function buildGroceryList(days: PlanDay[]): { items: GroceryLine[]; total: number } {
  const acc = new Map<string, { name: string; grams: number; pieces: number; cost: number; pieceUnit: string | null }>();
  for (const d of days) {
    for (const m of d.meals) {
      for (const it of m.items) {
        const food = SEED_BY_KEY.get(it.foodKey);
        if (!food) continue;
        const rule = BUY_AS[food.key];
        if (rule === 'mess') continue; // bought prepaid at the mess
        const name = rule?.name ?? food.name;
        const buyGrams = it.grams * (rule?.factor ?? 1);
        const unitFood = rule?.unitFrom ? SEED_BY_KEY.get(rule.unitFrom) : food;
        const row = acc.get(name) ?? { name, grams: 0, pieces: 0, cost: 0, pieceUnit: unitFood?.groceryUnit?.unit ?? null };
        row.grams += buyGrams;
        if (unitFood?.groceryUnit) row.pieces += buyGrams / unitFood.groceryUnit.grams;
        row.cost += (it.grams / 100) * food.priceINRPer100g;
        acc.set(name, row);
      }
    }
  }
  const items: GroceryLine[] = [...acc.values()]
    .map((r) => {
      if (r.pieceUnit) return { name: r.name, qty: Math.ceil(r.pieces), unit: r.pieceUnit, estCostINR: Math.round(r.cost) };
      if (r.grams >= 1000) return { name: r.name, qty: Math.round(r.grams / 100) / 10, unit: 'kg', estCostINR: Math.round(r.cost) };
      return { name: r.name, qty: Math.max(10, Math.ceil(r.grams / 10) * 10), unit: 'g', estCostINR: Math.round(r.cost) };
    })
    .sort((a, b) => b.estCostINR - a.estCostINR);
  return { items, total: items.reduce((s, i) => s + i.estCostINR, 0) };
}

/* ------------------------------------------------------------------ */
/* Public entry                                                        */
/* ------------------------------------------------------------------ */

export async function generateWeekPlan(
  user: UserDoc,
  weekStart: string,
  opts: GeneratePlanRequest,
): Promise<{ days: PlanDay[]; grocery: { items: GroceryLine[]; total: number }; generatedBy: 'ai' | 'template' }> {
  const dateKeys = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const trainingFlags = dateKeys.map((k) => isTrainingDay(user, k));
  const ai = await aiWeek(user, opts, trainingFlags);
  const week = ai ?? templateWeek(opts.vegetarian ?? false, trainingFlags);

  const days: PlanDay[] = week.map((slots, i) => {
    const t = dayTargets(user.targets, trainingFlags[i]);
    const meals = fitDay(slots, t.calories, t.protein_g);
    return { dateKey: dateKeys[i], meals, totals: sumNutrients(meals.flatMap((m) => m.items.map((it) => it.nutrients))) };
  });
  return { days, grocery: buildGroceryList(days), generatedBy: ai ? 'ai' : 'template' };
}
