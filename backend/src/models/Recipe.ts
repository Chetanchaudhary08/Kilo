import { Schema, model, type Types } from 'mongoose';
import type { RecipeIngredient } from '../types/api';
import type { Nutrients } from '../types/nutrients';
import { NutrientsSchema } from './shared';

export interface IRecipe {
  ownerId: Types.ObjectId;
  ownerName: string;
  squadCode: string;
  name: string;
  ingredients: RecipeIngredient[];
  servings: number;
  totalGrams: number;
  total: Nutrients;
  perServing: Nutrients;
  sharedWithSquad: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const IngredientSchema = new Schema<RecipeIngredient>(
  {
    name: { type: String, required: true, trim: true, maxlength: 160 },
    grams: { type: Number, required: true, min: 0 },
    foodKey: { type: String, default: null },
    per100g: { type: NutrientsSchema, required: true },
  },
  { _id: false },
);

const RecipeSchema = new Schema<IRecipe>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    ownerName: { type: String, required: true },
    squadCode: { type: String, required: true, uppercase: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    ingredients: { type: [IngredientSchema], default: [] },
    servings: { type: Number, required: true, min: 1, max: 50 },
    totalGrams: { type: Number, required: true, min: 0 },
    total: { type: NutrientsSchema, required: true },
    perServing: { type: NutrientsSchema, required: true },
    sharedWithSquad: { type: Boolean, default: false },
  },
  { timestamps: true },
);

RecipeSchema.index({ squadCode: 1 });
RecipeSchema.index({ ownerId: 1 });

export const RecipeModel = model<IRecipe>('Recipe', RecipeSchema);
