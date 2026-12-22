import { z } from 'zod';

/**
 * Single source of truth for nutrient fields.
 * `null` always means "unknown" and must never be rendered or summed as 0.
 * Mirrored (types + pure helpers) in mobile/lib/types.ts and mobile/lib/units.ts.
 */
export const NUTRIENT_KEYS = [
  'calories',
  'protein_g',
  'carbs_g',
  'net_carbs_g',
  'sugar_g',
  'added_sugar_g',
  'starch_g',
  'fat_total_g',
  'fat_saturated_g',
  'fat_monounsaturated_g',
  'fat_polyunsaturated_g',
  'fat_trans_g',
  'fiber_total_g',
  'fiber_soluble_g',
  'fiber_insoluble_g',
  'iron_mg',
  'calcium_mg',
  'magnesium_mg',
  'potassium_mg',
  'sodium_mg',
  'zinc_mg',
  'vitamin_a_mcg',
  'vitamin_c_mg',
  'vitamin_d_iu',
  'vitamin_b12_mcg',
  'folate_mcg',
] as const;

export type NutrientKey = (typeof NUTRIENT_KEYS)[number];

export type Nutrients = { [K in NutrientKey]: number | null };

export const MICRO_KEYS = [
  'iron_mg',
  'calcium_mg',
  'magnesium_mg',
  'potassium_mg',
  'sodium_mg',
  'zinc_mg',
  'vitamin_a_mcg',
  'vitamin_c_mg',
  'vitamin_d_iu',
  'vitamin_b12_mcg',
  'folate_mcg',
] as const satisfies readonly NutrientKey[];

export type MicroKey = (typeof MICRO_KEYS)[number];

export const FOOD_SOURCES = ['seed', 'off', 'ai_text', 'ai_photo', 'recipe', 'manual'] as const;
export type FoodSource = (typeof FOOD_SOURCES)[number];

export interface ItemMetadata {
  prebiotic_score: number | null; // 1–10
  satiety_index: number | null; // 1–10
  glycemic_load: number | null; // per portion
  nova_group: number | null; // 1–4
  confidence_score: number; // 0–1
  source: FoodSource;
  estimatedFields: NutrientKey[];
}

/* ------------------------------------------------------------------ */
/* zod                                                                 */
/* ------------------------------------------------------------------ */

const n = z.number().finite().nullable();

export const nutrientsSchema = z.object({
  calories: n,
  protein_g: n,
  carbs_g: n,
  net_carbs_g: n,
  sugar_g: n,
  added_sugar_g: n,
  starch_g: n,
  fat_total_g: n,
  fat_saturated_g: n,
  fat_monounsaturated_g: n,
  fat_polyunsaturated_g: n,
  fat_trans_g: n,
  fiber_total_g: n,
  fiber_soluble_g: n,
  fiber_insoluble_g: n,
  iron_mg: n,
  calcium_mg: n,
  magnesium_mg: n,
  potassium_mg: n,
  sodium_mg: n,
  zinc_mg: n,
  vitamin_a_mcg: n,
  vitamin_c_mg: n,
  vitamin_d_iu: n,
  vitamin_b12_mcg: n,
  folate_mcg: n,
}) satisfies z.ZodType<Nutrients>;

/** Lenient variant for AI output: missing keys become null. */
export const partialNutrientsSchema = nutrientsSchema
  .partial()
  .transform((v): Nutrients => completeNutrients(v));

export const nutrientKeySchema = z.enum(NUTRIENT_KEYS);

export const itemMetadataSchema = z.object({
  prebiotic_score: z.number().min(1).max(10).nullable(),
  satiety_index: z.number().min(1).max(10).nullable(),
  glycemic_load: z.number().min(0).max(200).nullable(),
  nova_group: z.number().int().min(1).max(4).nullable(),
  confidence_score: z.number().min(0).max(1),
  source: z.enum(FOOD_SOURCES),
  estimatedFields: z.array(nutrientKeySchema),
}) satisfies z.ZodType<ItemMetadata>;

/* ------------------------------------------------------------------ */
/* pure helpers                                                        */
/* ------------------------------------------------------------------ */

export function emptyNutrients(): Nutrients {
  const out = {} as Nutrients;
  for (const k of NUTRIENT_KEYS) out[k] = null;
  return out;
}

export function completeNutrients(partial: Partial<Record<NutrientKey, number | null | undefined>>): Nutrients {
  const out = emptyNutrients();
  for (const k of NUTRIENT_KEYS) {
    const v = partial[k];
    out[k] = typeof v === 'number' && Number.isFinite(v) ? v : null;
  }
  return withNetCarbs(out);
}

const round = (v: number, dp: number) => {
  const f = 10 ** dp;
  return Math.round(v * f) / f;
};

export function roundNutrients(nu: Nutrients): Nutrients {
  const out = emptyNutrients();
  for (const k of NUTRIENT_KEYS) {
    const v = nu[k];
    out[k] = v === null ? null : round(v, k === 'calories' ? 0 : v < 10 ? 2 : 1);
  }
  return out;
}

/** net carbs = carbs − total fiber (only when both are known). */
export function withNetCarbs(nu: Nutrients): Nutrients {
  if (nu.carbs_g !== null && nu.fiber_total_g !== null) {
    return { ...nu, net_carbs_g: Math.max(0, nu.carbs_g - nu.fiber_total_g) };
  }
  return nu;
}

export function scaleNutrients(nu: Nutrients, factor: number): Nutrients {
  const out = emptyNutrients();
  for (const k of NUTRIENT_KEYS) {
    const v = nu[k];
    out[k] = v === null ? null : v * factor;
  }
  return out;
}

/** Every nutrient known to be 0 (e.g. a day with nothing logged). */
export function zeroNutrients(): Nutrients {
  return Object.fromEntries(NUTRIENT_KEYS.map((k) => [k, 0])) as unknown as Nutrients;
}

/** Nutrients for `grams` of a food given its per-100 g values. */
export function nutrientsForGrams(per100g: Nutrients, grams: number): Nutrients {
  return roundNutrients(scaleNutrients(per100g, grams / 100));
}

/**
 * Sum that respects unknowns: a field is null only if it is null in every input.
 * Known values are summed; unknown contributions are skipped (shown as partial in UI).
 */
export function sumNutrients(list: Nutrients[]): Nutrients {
  const out = emptyNutrients();
  for (const k of NUTRIENT_KEYS) {
    let acc: number | null = null;
    for (const nu of list) {
      const v = nu[k];
      if (v !== null && v !== undefined) acc = (acc ?? 0) + v;
    }
    out[k] = acc;
  }
  return roundNutrients(out);
}
