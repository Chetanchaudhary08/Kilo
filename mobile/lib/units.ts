/** Pure helpers: nutrient math (mirrors backend/src/types/nutrients.ts), formatting, unit conversion, dates. */
import { getCalendars } from 'expo-localization';
import { NUTRIENT_KEYS, type MealType, type NutrientKey, type Nutrients, type UnitSystem } from './types';

export function emptyNutrients(): Nutrients {
  const out = {} as Nutrients;
  for (const k of NUTRIENT_KEYS) out[k] = null;
  return out;
}

export function withNetCarbs(n: Nutrients): Nutrients {
  if (n.carbs_g !== null && n.fiber_total_g !== null) return { ...n, net_carbs_g: Math.max(0, n.carbs_g - n.fiber_total_g) };
  return n;
}

const round = (v: number, dp: number) => Math.round(v * 10 ** dp) / 10 ** dp;

export function nutrientsForGrams(per100g: Nutrients, grams: number): Nutrients {
  const base = withNetCarbs(per100g);
  const out = emptyNutrients();
  for (const k of NUTRIENT_KEYS) {
    const v = base[k];
    out[k] = v === null ? null : round((v * grams) / 100, k === 'calories' ? 0 : v < 10 ? 2 : 1);
  }
  return out;
}

/** null only if null everywhere; known values summed. */
/** Every nutrient known to be 0 (a day with nothing logged). */
export function zeroNutrients(): Nutrients {
  return Object.fromEntries(NUTRIENT_KEYS.map((k) => [k, 0])) as unknown as Nutrients;
}

export function sumNutrients(list: Nutrients[]): Nutrients {
  const out = emptyNutrients();
  for (const k of NUTRIENT_KEYS) {
    let acc: number | null = null;
    for (const n of list) {
      const v = n[k];
      if (v !== null && v !== undefined) acc = (acc ?? 0) + v;
    }
    out[k] = acc === null ? null : round(acc, 1);
  }
  return out;
}

/* ------------------------------ formatting ------------------------------ */

export const DASH = '—';

/** Unknown (null) renders as "—", never 0. */
export function fmt(v: number | null | undefined, dp = 0): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return DASH;
  return v.toLocaleString('en-IN', { maximumFractionDigits: dp, minimumFractionDigits: 0 });
}

export function fmtPct(v: number | null | undefined): string {
  return v === null || v === undefined ? DASH : `${Math.round(v)}%`;
}

export const pctOf = (v: number | null, target: number): number | null =>
  v === null || target <= 0 ? null : Math.round((v / target) * 100);

export const NUTRIENT_LABELS: Record<NutrientKey, { label: string; unit: string }> = {
  calories: { label: 'Calories', unit: 'kcal' },
  protein_g: { label: 'Protein', unit: 'g' },
  carbs_g: { label: 'Carbs', unit: 'g' },
  net_carbs_g: { label: 'Net carbs', unit: 'g' },
  sugar_g: { label: 'Sugar', unit: 'g' },
  added_sugar_g: { label: 'Added sugar', unit: 'g' },
  starch_g: { label: 'Starch', unit: 'g' },
  fat_total_g: { label: 'Fat', unit: 'g' },
  fat_saturated_g: { label: 'Saturated', unit: 'g' },
  fat_monounsaturated_g: { label: 'Mono', unit: 'g' },
  fat_polyunsaturated_g: { label: 'Poly', unit: 'g' },
  fat_trans_g: { label: 'Trans', unit: 'g' },
  fiber_total_g: { label: 'Fiber', unit: 'g' },
  fiber_soluble_g: { label: 'Soluble', unit: 'g' },
  fiber_insoluble_g: { label: 'Insoluble', unit: 'g' },
  iron_mg: { label: 'Iron', unit: 'mg' },
  calcium_mg: { label: 'Calcium', unit: 'mg' },
  magnesium_mg: { label: 'Magnesium', unit: 'mg' },
  potassium_mg: { label: 'Potassium', unit: 'mg' },
  sodium_mg: { label: 'Sodium', unit: 'mg' },
  zinc_mg: { label: 'Zinc', unit: 'mg' },
  vitamin_a_mcg: { label: 'Vitamin A', unit: 'mcg' },
  vitamin_c_mg: { label: 'Vitamin C', unit: 'mg' },
  vitamin_d_iu: { label: 'Vitamin D', unit: 'IU' },
  vitamin_b12_mcg: { label: 'B12', unit: 'mcg' },
  folate_mcg: { label: 'Folate', unit: 'mcg' },
};

export const MEAL_LABELS: Record<MealType, string> = {
  pre_workout: 'Pre-workout',
  post_workout: 'Post-workout',
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  late_night: 'Late night',
  snack: 'Snack',
};

export function defaultMealType(date = new Date()): MealType {
  const h = date.getHours();
  if (h >= 5 && h < 11) return 'breakfast';
  if (h >= 11 && h < 16) return 'lunch';
  if (h >= 16 && h < 19) return 'snack';
  if (h >= 19 && h < 23) return 'dinner';
  return 'late_night';
}

/* ------------------------------ units ------------------------------ */
// Everything is stored metric; conversion happens only in the UI.

const KG_PER_LB = 0.45359237;
const CM_PER_IN = 2.54;

export const kgToLb = (kg: number) => kg / KG_PER_LB;
export const lbToKg = (lb: number) => lb * KG_PER_LB;
export const cmToIn = (cm: number) => cm / CM_PER_IN;
export const inToCm = (inch: number) => inch * CM_PER_IN;

export const weightUnit = (u: UnitSystem) => (u === 'imperial' ? 'lb' : 'kg');
export const lengthUnit = (u: UnitSystem) => (u === 'imperial' ? 'in' : 'cm');

export function displayWeight(kg: number | null | undefined, u: UnitSystem, dp = 1): string {
  if (kg === null || kg === undefined) return DASH;
  return fmt(u === 'imperial' ? kgToLb(kg) : kg, dp);
}
export function displayLength(cm: number | null | undefined, u: UnitSystem, dp = 1): string {
  if (cm === null || cm === undefined) return DASH;
  return fmt(u === 'imperial' ? cmToIn(cm) : cm, dp);
}
/** Parse user-entered weight in their unit → kg (null if invalid). */
export function parseWeightToKg(text: string, u: UnitSystem): number | null {
  const v = Number.parseFloat(text.replace(',', '.'));
  if (!Number.isFinite(v) || v <= 0) return null;
  return round(u === 'imperial' ? lbToKg(v) : v, 2);
}
export function parseLengthToCm(text: string, u: UnitSystem): number | null {
  const v = Number.parseFloat(text.replace(',', '.'));
  if (!Number.isFinite(v) || v <= 0) return null;
  return round(u === 'imperial' ? inToCm(v) : v, 1);
}
export const toInputWeight = (kg: number, u: UnitSystem) => String(round(u === 'imperial' ? kgToLb(kg) : kg, 1));
export const toInputLength = (cm: number, u: UnitSystem) => String(round(u === 'imperial' ? cmToIn(cm) : cm, 1));

/* ------------------------------ dates ------------------------------ */

const pad = (n: number) => String(n).padStart(2, '0');

/** Today's dateKey in the device's local timezone (= the user's timezone). */
export function todayKey(d = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function addDaysKey(key: string, days: number): string {
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(y, m - 1, d + days);
  return todayKey(dt);
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function weekdayShort(key: string): string {
  const [y, m, d] = key.split('-').map(Number);
  return WEEKDAYS[new Date(y, m - 1, d).getDay()];
}
export function dateLabel(key: string): string {
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return `${WEEKDAYS[dt.getDay()]} ${d} ${MONTHS[m - 1]}`;
}
export function shortDate(key: string): string {
  const [, m, d] = key.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]}`;
}

export function detectTimezone(): string {
  try {
    const tz = getCalendars()[0]?.timeZone;
    if (tz) return tz;
  } catch {
    /* fall through */
  }
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
}
