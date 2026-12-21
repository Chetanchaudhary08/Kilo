import type { FoodItem, FoodSearchResult } from './types';
import { nutrientsForGrams } from './units';

/** Turn a database/Open Food Facts search result into a previewable FoodItem. */
export function itemFromSearch(r: FoodSearchResult, grams?: number): FoodItem {
  const g = grams ?? r.servingSizes[0]?.grams ?? 100;
  return {
    name: r.brand ? `${r.name} (${r.brand})` : r.name,
    grams: g,
    servings: 1,
    foodKey: r.key,
    per100g: r.per100g,
    nutrients: nutrientsForGrams(r.per100g, g),
    metadata: {
      prebiotic_score: r.metadata.prebiotic_score,
      satiety_index: r.metadata.satiety_index,
      glycemic_load: r.metadata.glycemic_load === null ? null : Math.round(r.metadata.glycemic_load * g) / 100,
      nova_group: r.metadata.nova_group,
      confidence_score: r.source === 'seed' ? 1 : 0.9,
      source: r.source === 'seed' ? 'seed' : r.source === 'off' ? 'off' : 'manual',
      estimatedFields: [],
    },
  };
}
