/** Daily aggregation: building items, totals, day summaries, hydration, streaks. */
import type { Types } from 'mongoose';
import {
  MEAL_TYPES,
  type DaySummary,
  type FoodItem,
  type FoodItemInput,
  type HydrationTotals,
  type MealType,
} from '../types/api';
import { nutrientsForGrams, sumNutrients, withNetCarbs, zeroNutrients, type Nutrients } from '../types/nutrients';
import { FoodLogModel } from '../models/FoodLog';
import { HydrationLog, type IHydrationEntry } from '../models/HydrationLog';
import type { UserDoc } from '../models/User';
import { dayTargets } from './calculator';
import { addDays, dateKeyFor, hourIn, weekdayOf } from '../utils/dates';
import { toFoodLog } from './serialize';
import { currentInsight } from './insight';

/** Server-side source of truth for an item's nutrients: per100g × grams. */
export function buildFoodItem(input: FoodItemInput): FoodItem {
  const per100g = withNetCarbs(input.per100g);
  return {
    name: input.name.trim(),
    grams: Math.round(input.grams * 10) / 10,
    servings: input.servings,
    foodKey: input.foodKey,
    per100g,
    nutrients: nutrientsForGrams(per100g, input.grams),
    metadata: {
      ...input.metadata,
      estimatedFields: [...new Set(input.metadata.estimatedFields)],
    },
  };
}

export function itemsTotals(items: { nutrients: Nutrients }[]): Nutrients {
  return sumNutrients(items.map((i) => i.nutrients));
}

export function hydrationTotals(entries: Pick<IHydrationEntry, 'type' | 'amount'>[]): HydrationTotals {
  const t: HydrationTotals = { water_ml: 0, electrolyte_ml: 0, caffeine_mg: 0, creatine_g: 0 };
  for (const e of entries) {
    if (e.type === 'water') t.water_ml += e.amount;
    else if (e.type === 'electrolyte') {
      t.electrolyte_ml += e.amount;
      t.water_ml += e.amount; // electrolyte drinks count toward fluid intake
    } else if (e.type === 'caffeine') t.caffeine_mg += e.amount;
    else if (e.type === 'creatine') t.creatine_g += e.amount;
  }
  return t;
}

export const unitFor = (type: IHydrationEntry['type']): IHydrationEntry['unit'] =>
  type === 'caffeine' ? 'mg' : type === 'creatine' ? 'g' : 'ml';

export function todayKey(user: Pick<UserDoc, 'timezone'>): string {
  return dateKeyFor(user.timezone);
}

export function isTrainingDay(user: Pick<UserDoc, 'trainingDays'>, dateKey: string): boolean {
  return user.trainingDays.includes(weekdayOf(dateKey));
}

/** Sensible meal slot from the time of day in the user's timezone. */
export function defaultMealType(timezone: string, date = new Date()): MealType {
  const h = hourIn(timezone, date);
  if (h >= 5 && h < 11) return 'breakfast';
  if (h >= 11 && h < 16) return 'lunch';
  if (h >= 16 && h < 19) return 'snack';
  if (h >= 19 && h < 23) return 'dinner';
  return 'late_night';
}

export async function getDaySummary(user: UserDoc, dateKey: string): Promise<DaySummary> {
  const [logDocs, hydration] = await Promise.all([
    FoodLogModel.find({ userId: user._id, dateKey }).sort({ createdAt: 1 }),
    HydrationLog.findOne({ userId: user._id, dateKey }),
  ]);
  const logs = logDocs.map((d) => toFoodLog(d.toObject()));
  const meals = MEAL_TYPES.map((mealType) => {
    const ml = logs.filter((l) => l.mealType === mealType);
    return { mealType, logs: ml, totals: sumNutrients(ml.map((l) => l.totals)) };
  }).filter((m) => m.logs.length > 0);

  // Nothing logged is a known zero, not "unknown" (which the app shows as —).
  const totals = logs.length > 0 ? sumNutrients(logs.map((l) => l.totals)) : zeroNutrients();
  const hyd = hydrationTotals(hydration?.entries ?? []);
  const training = isTrainingDay(user, dateKey);
  const summary: DaySummary = {
    dateKey,
    isTrainingDay: training,
    targets: dayTargets(user.targets, training),
    totals,
    meals,
    hydration: hyd,
    itemCount: logs.reduce((s, l) => s + l.items.length, 0),
    insight: null,
  };
  summary.insight = currentInsight(user, summary);
  return summary;
}

/** Consecutive days with creatine logged, ending today (or yesterday if today isn't logged yet). */
export async function creatineStreak(userId: Types.ObjectId, today: string): Promise<{ streak: number; loggedToday: boolean }> {
  const since = addDays(today, -400);
  const docs = await HydrationLog.find(
    { userId, dateKey: { $gte: since, $lte: today }, 'entries.type': 'creatine' },
    { dateKey: 1 },
  ).lean();
  const days = new Set(docs.map((d) => d.dateKey));
  const loggedToday = days.has(today);
  let cursor = loggedToday ? today : addDays(today, -1);
  let streak = 0;
  while (days.has(cursor)) {
    streak += 1;
    cursor = addDays(cursor, -1);
  }
  return { streak, loggedToday };
}
