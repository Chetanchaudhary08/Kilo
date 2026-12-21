import { Schema, model } from 'mongoose';
import type { Nutrients } from '../types/nutrients';
import { NutrientsSchema } from './shared';

export const CACHE_TTL_DAYS = 90;

export interface IFoodCache {
  /** Normalized name (e.g. "boiled egg") or "barcode:<code>". */
  key: string;
  name: string;
  aliases: string[];
  brand: string | null;
  per100g: Nutrients;
  servingSizes: { label: string; grams: number }[];
  prebiotic_score: number | null;
  satiety_index: number | null;
  /** Glycemic load per 100 g. */
  glycemic_load: number | null;
  nova_group: number | null;
  priceINRPer100g: number | null;
  source: 'seed' | 'off' | 'ai_text' | 'manual';
  /** null = never expires (seeded foods). */
  expiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const FoodCacheSchema = new Schema<IFoodCache>(
  {
    key: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    aliases: { type: [String], default: [] },
    brand: { type: String, default: null },
    per100g: { type: NutrientsSchema, required: true },
    servingSizes: {
      type: [new Schema({ label: String, grams: Number }, { _id: false })],
      default: [],
    },
    prebiotic_score: { type: Number, default: null },
    satiety_index: { type: Number, default: null },
    glycemic_load: { type: Number, default: null },
    nova_group: { type: Number, default: null },
    priceINRPer100g: { type: Number, default: null },
    source: { type: String, enum: ['seed', 'off', 'ai_text', 'manual'], required: true },
    expiresAt: { type: Date, default: null },
  },
  { timestamps: true },
);

// TTL: documents expire at `expiresAt`; documents with expiresAt = null never expire.
FoodCacheSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
FoodCacheSchema.index({ name: 'text', aliases: 'text' });
FoodCacheSchema.index({ aliases: 1 });

export const FoodCache = model<IFoodCache>('FoodCache', FoodCacheSchema);

export const cacheExpiry = (): Date => new Date(Date.now() + CACHE_TTL_DAYS * 24 * 60 * 60 * 1000);
