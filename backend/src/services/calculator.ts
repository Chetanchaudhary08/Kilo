/**
 * KILO calculation engine — pure functions only (no I/O), unit-test friendly.
 */
import type { DayTargets, Phase, Sex, Targets } from '../types/api';
import type { MicroKey } from '../types/nutrients';
import { daysBetween } from '../utils/dates';

export interface Biometrics {
  sex: Sex;
  birthYear: number;
  heightCm: number;
  weightKg: number;
  bodyFatPct: number | null;
  activityLevel: number;
  phase: Phase;
  calorieOverride: number | null;
}

const r = (v: number) => Math.round(v);

export function ageFrom(birthYear: number, now: Date = new Date()): number {
  return Math.max(14, now.getUTCFullYear() - birthYear);
}

/** Katch-McArdle when body fat is known, otherwise Mifflin-St Jeor. */
export function bmr(b: Pick<Biometrics, 'sex' | 'birthYear' | 'heightCm' | 'weightKg' | 'bodyFatPct'>, now = new Date()): {
  value: number;
  formula: Targets['formula'];
} {
  if (b.bodyFatPct !== null && b.bodyFatPct > 0 && b.bodyFatPct < 70) {
    const lbm = b.weightKg * (1 - b.bodyFatPct / 100);
    return { value: 370 + 21.6 * lbm, formula: 'katch_mcardle' };
  }
  const age = ageFrom(b.birthYear, now);
  const base = 10 * b.weightKg + 6.25 * b.heightCm - 5 * age;
  return { value: b.sex === 'male' ? base + 5 : base - 161, formula: 'mifflin_st_jeor' };
}

export function tdee(bmrValue: number, activityLevel: number): number {
  const level = Math.min(1.9, Math.max(1.2, activityLevel));
  return bmrValue * level;
}

export const PHASE_CALORIE_DELTA: Record<Phase, number> = {
  clean_bulk: 300,
  recomp: 0,
  maintain: 0,
  cut: -500,
  peak_week: -300,
};

export function phaseCalories(phase: Phase, tdeeValue: number, bmrValue: number): number {
  const raw = tdeeValue + PHASE_CALORIE_DELTA[phase];
  if (phase === 'cut') return Math.max(raw, bmrValue * 1.1);
  return raw;
}

export function proteinPerKg(phase: Phase): number {
  return phase === 'cut' || phase === 'peak_week' ? 2.2 : 2.0;
}

export function fiberTarget(calories: number): { total: number; soluble: number; insoluble: number } {
  const total = Math.max(30, (14 * calories) / 1000);
  return { total, soluble: total * 0.3, insoluble: total * 0.7 };
}

export function waterTargets(weightKg: number, phase: Phase): { rest: number; training: number } {
  if (phase === 'peak_week') return { rest: 45 * weightKg, training: 45 * weightKg };
  return { rest: 35 * weightKg, training: 45 * weightKg };
}

export const SODIUM_UPPER_LIMIT_MG = 2300;

/**
 * Full target computation.
 * - fat: 25 % of calories, floor 0.7 g/kg
 * - carbs: remaining calories (floor 0)
 * - peak_week: carbs fixed at 2 g/kg; fat absorbs the remaining calories (floor 0.7 g/kg)
 */
export function computeTargets(b: Biometrics, now = new Date()): Targets {
  const { value: bmrValue, formula } = bmr(b, now);
  const tdeeValue = tdee(bmrValue, b.activityLevel);
  const calories = b.calorieOverride ?? phaseCalories(b.phase, tdeeValue, bmrValue);

  const protein = b.weightKg * proteinPerKg(b.phase);
  const fatFloor = 0.7 * b.weightKg;
  let fat: number;
  let carbs: number;

  if (b.phase === 'peak_week') {
    carbs = 2 * b.weightKg;
    fat = Math.max(fatFloor, (calories - protein * 4 - carbs * 4) / 9);
  } else {
    fat = Math.max(fatFloor, (calories * 0.25) / 9);
    carbs = Math.max(0, (calories - protein * 4 - fat * 9) / 4);
  }

  const fiber = fiberTarget(calories);
  const water = waterTargets(b.weightKg, b.phase);

  return {
    bmr: r(bmrValue),
    tdee: r(tdeeValue),
    calories: r(calories),
    protein_g: r(protein),
    carbs_g: r(carbs),
    fat_g: r(fat),
    fiber_g: r(fiber.total),
    fiber_soluble_g: r(fiber.soluble),
    fiber_insoluble_g: r(fiber.insoluble),
    water_ml_rest: r(water.rest),
    water_ml_training: r(water.training),
    sodium_limit_mg: SODIUM_UPPER_LIMIT_MG,
    formula,
  };
}

export function dayTargets(t: Targets, isTrainingDay: boolean): DayTargets {
  return {
    calories: t.calories,
    protein_g: t.protein_g,
    carbs_g: t.carbs_g,
    fat_g: t.fat_g,
    fiber_g: t.fiber_g,
    fiber_soluble_g: t.fiber_soluble_g,
    fiber_insoluble_g: t.fiber_insoluble_g,
    water_ml: isTrainingDay ? t.water_ml_training : t.water_ml_rest,
  };
}

/* ------------------------------------------------------------------ */
/* Micronutrient reference (adults 19–30, IOM / NIH ODS)               */
/* ------------------------------------------------------------------ */

export interface MicroReference {
  key: MicroKey;
  label: string;
  unit: string;
  kind: 'target' | 'limit';
  male: number;
  female: number;
}

export const MICRO_REFERENCE: MicroReference[] = [
  { key: 'iron_mg', label: 'Iron', unit: 'mg', kind: 'target', male: 8, female: 18 },
  { key: 'calcium_mg', label: 'Calcium', unit: 'mg', kind: 'target', male: 1000, female: 1000 },
  { key: 'magnesium_mg', label: 'Magnesium', unit: 'mg', kind: 'target', male: 400, female: 310 },
  { key: 'potassium_mg', label: 'Potassium', unit: 'mg', kind: 'target', male: 3400, female: 2600 },
  { key: 'sodium_mg', label: 'Sodium', unit: 'mg', kind: 'limit', male: SODIUM_UPPER_LIMIT_MG, female: SODIUM_UPPER_LIMIT_MG },
  { key: 'zinc_mg', label: 'Zinc', unit: 'mg', kind: 'target', male: 11, female: 8 },
  { key: 'vitamin_a_mcg', label: 'Vitamin A', unit: 'mcg', kind: 'target', male: 900, female: 700 },
  { key: 'vitamin_c_mg', label: 'Vitamin C', unit: 'mg', kind: 'target', male: 90, female: 75 },
  { key: 'vitamin_d_iu', label: 'Vitamin D', unit: 'IU', kind: 'target', male: 600, female: 600 },
  { key: 'vitamin_b12_mcg', label: 'Vitamin B12', unit: 'mcg', kind: 'target', male: 2.4, female: 2.4 },
  { key: 'folate_mcg', label: 'Folate', unit: 'mcg', kind: 'target', male: 400, female: 400 },
];

export function microReference(key: MicroKey, sex: Sex): number {
  const ref = MICRO_REFERENCE.find((m) => m.key === key);
  if (!ref) throw new Error(`Unknown micronutrient ${key}`);
  return sex === 'male' ? ref.male : ref.female;
}

/** Sodium ÷ potassium; null when either is unknown or potassium is 0. */
export function naKRatio(sodiumMg: number | null, potassiumMg: number | null): number | null {
  if (sodiumMg === null || potassiumMg === null || potassiumMg <= 0) return null;
  return Math.round((sodiumMg / potassiumMg) * 100) / 100;
}

/* ------------------------------------------------------------------ */
/* Weight trend                                                        */
/* ------------------------------------------------------------------ */

export interface WeightPoint {
  dateKey: string;
  weightKg: number;
}

/** Trailing 7-day moving average (calendar window, using whatever points exist in it). */
export function movingAverage7(points: WeightPoint[]): { dateKey: string; value: number }[] {
  const sorted = [...points].sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  return sorted.map((p) => {
    const window = sorted.filter((q) => {
      const d = daysBetween(q.dateKey, p.dateKey);
      return d >= 0 && d < 7;
    });
    const avg = window.reduce((s, q) => s + q.weightKg, 0) / window.length;
    return { dateKey: p.dateKey, value: Math.round(avg * 100) / 100 };
  });
}

/**
 * Weekly rate of change (kg/week) = slope of an ordinary least-squares fit
 * over the 14 days ending at `endDateKey`. Needs ≥2 points spanning ≥2 days.
 */
export function weeklyRate(points: WeightPoint[], endDateKey: string): number | null {
  const window = points.filter((p) => {
    const d = daysBetween(p.dateKey, endDateKey);
    return d >= 0 && d < 14;
  });
  if (window.length < 2) return null;
  const xs = window.map((p) => -daysBetween(p.dateKey, endDateKey));
  const ys = window.map((p) => p.weightKg);
  const span = Math.max(...xs) - Math.min(...xs);
  if (span < 2) return null;
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i += 1) {
    num += (xs[i] - mx) * (ys[i] - my);
    den += (xs[i] - mx) ** 2;
  }
  if (den === 0) return null;
  return Math.round((num / den) * 7 * 100) / 100;
}

/** Percentage helper capped for display math (not for storage). */
export function pct(value: number | null, target: number): number {
  if (value === null || target <= 0) return 0;
  return Math.round((value / target) * 100);
}
