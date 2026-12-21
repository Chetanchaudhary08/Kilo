/**
 * Reconcile AI-parsed items with the food database: when an item matches a seeded
 * or cached food, its per-100 g values are used field-by-field; any gaps keep the
 * AI value and are marked in estimatedFields. Unmatched items are fully AI-estimated.
 */
import type { FoodItem } from '../types/api';
import { NUTRIENT_KEYS, completeNutrients, type FoodSource, type NutrientKey, type Nutrients } from '../types/nutrients';
import type { AIFoodItem } from '../types/schemas';
import { FoodCache, type IFoodCache } from '../models/FoodCache';
import { SEED_BY_KEY, matchSeedFood, normalizeFoodName } from '../data/foods';
import { buildFoodItem } from './aggregation';
import { cleanNutrients } from './serialize';

interface DbFood {
  key: string;
  name: string;
  per100g: Nutrients;
  prebiotic_score: number | null;
  satiety_index: number | null;
  glycemic_load: number | null;
  nova_group: number | null;
  source: IFoodCache['source'];
}

async function findDbFood(item: AIFoodItem): Promise<DbFood | null> {
  const norm = normalizeFoodName(item.name);
  const seedMatch = matchSeedFood(item.name);
  const keys = [item.foodKey, seedMatch?.key, norm].filter((k): k is string => Boolean(k));

  const docs = await FoodCache.find({ $or: [{ key: { $in: keys } }, { aliases: norm }] }).lean();
  for (const k of keys) {
    const d = docs.find((x) => x.key === k);
    if (d) return { ...d, per100g: cleanNutrients(d.per100g) };
  }
  if (docs[0]) return { ...docs[0], per100g: cleanNutrients(docs[0].per100g) };

  // Database not seeded yet? Fall back to the in-code seed table.
  const seed = (item.foodKey && SEED_BY_KEY.get(item.foodKey)) || seedMatch;
  if (seed) {
    return {
      key: seed.key,
      name: seed.name,
      per100g: seed.per100g,
      prebiotic_score: seed.prebiotic_score,
      satiety_index: seed.satiety_index,
      glycemic_load: seed.glycemic_load,
      nova_group: seed.nova_group,
      source: 'seed',
    };
  }
  return null;
}

const portionGL = (glPer100: number | null, grams: number): number | null =>
  glPer100 === null ? null : Math.round(glPer100 * (grams / 100) * 10) / 10;

export async function reconcileItems(items: AIFoodItem[], aiSource: Extract<FoodSource, 'ai_text' | 'ai_photo'>): Promise<FoodItem[]> {
  const out: FoodItem[] = [];
  for (const item of items) {
    const aiPer100 = completeNutrients(item.per100g);
    const db = await findDbFood(item);

    if (db) {
      const merged = { ...db.per100g };
      const estimated: NutrientKey[] = [];
      for (const k of NUTRIENT_KEYS) {
        if (merged[k] === null && aiPer100[k] !== null) {
          merged[k] = aiPer100[k];
          estimated.push(k);
        }
      }
      out.push(
        buildFoodItem({
          name: db.name,
          grams: item.grams,
          servings: item.servings,
          foodKey: db.key,
          per100g: completeNutrients(merged),
          metadata: {
            prebiotic_score: db.prebiotic_score ?? item.prebiotic_score,
            satiety_index: db.satiety_index ?? item.satiety_index,
            glycemic_load: portionGL(db.glycemic_load, item.grams) ?? item.glycemic_load,
            nova_group: db.nova_group ?? item.nova_group,
            // Nutrient values are from the database; the remaining uncertainty is the portion.
            confidence_score: Math.max(item.confidence_score, aiSource === 'ai_photo' ? 0.6 : 0.85),
            source: db.source === 'ai_text' ? aiSource : db.source,
            estimatedFields: estimated.filter((k) => k !== 'net_carbs_g'),
          },
        }),
      );
    } else {
      const estimated = NUTRIENT_KEYS.filter((k) => aiPer100[k] !== null && k !== 'net_carbs_g');
      out.push(
        buildFoodItem({
          name: item.name,
          grams: item.grams,
          servings: item.servings,
          foodKey: null,
          per100g: aiPer100,
          metadata: {
            prebiotic_score: item.prebiotic_score,
            satiety_index: item.satiety_index,
            glycemic_load: item.glycemic_load,
            nova_group: item.nova_group,
            confidence_score: Math.min(item.confidence_score, 0.8),
            source: aiSource,
            estimatedFields: estimated,
          },
        }),
      );
    }
  }
  return out;
}

/** "4 boiled eggs + whey" style label for toasts. */
export function itemsLabel(items: { name: string; servings: number }[]): string {
  const parts = items.slice(0, 3).map((i) => {
    const name = i.name.replace(/\s*\(.*?\)\s*/g, ' ').trim().toLowerCase();
    if (i.servings > 1 && Number.isInteger(i.servings)) return `${i.servings} ${/s$/.test(name) ? name : `${name}s`}`;
    return name;
  });
  const more = items.length > 3 ? ` +${items.length - 3} more` : '';
  return parts.join(' + ') + more;
}
