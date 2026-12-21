import { Schema } from 'mongoose';
import { FOOD_SOURCES, NUTRIENT_KEYS, type ItemMetadata, type Nutrients } from '../types/nutrients';
import type { FoodItem } from '../types/api';

/** Reusable Nutrients subdocument: every field defaults to null (= unknown). */
const nutrientFields: Record<string, { type: NumberConstructor; default: null }> = {};
for (const k of NUTRIENT_KEYS) nutrientFields[k] = { type: Number, default: null };

export const NutrientsSchema = new Schema<Nutrients>(nutrientFields, { _id: false });

export const ItemMetadataSchema = new Schema<ItemMetadata>(
  {
    prebiotic_score: { type: Number, default: null, min: 1, max: 10 },
    satiety_index: { type: Number, default: null, min: 1, max: 10 },
    glycemic_load: { type: Number, default: null },
    nova_group: { type: Number, default: null, min: 1, max: 4 },
    confidence_score: { type: Number, default: 0.5, min: 0, max: 1 },
    source: { type: String, enum: FOOD_SOURCES, default: 'manual' },
    estimatedFields: { type: [String], default: [] },
  },
  { _id: false },
);

export const FoodItemSchema = new Schema<FoodItem>({
  name: { type: String, required: true, trim: true, maxlength: 160 },
  grams: { type: Number, required: true, min: 0 },
  servings: { type: Number, default: 1, min: 0 },
  foodKey: { type: String, default: null },
  per100g: { type: NutrientsSchema, required: true },
  nutrients: { type: NutrientsSchema, required: true },
  metadata: { type: ItemMetadataSchema, required: true },
});
