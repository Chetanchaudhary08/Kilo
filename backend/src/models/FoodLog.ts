import { Schema, model, type Types } from 'mongoose';
import { MEAL_TYPES, type FoodItem, type MealType } from '../types/api';
import type { Nutrients } from '../types/nutrients';
import { FoodItemSchema, NutrientsSchema } from './shared';

export interface IFoodLog {
  userId: Types.ObjectId;
  dateKey: string;
  mealType: MealType;
  items: Types.DocumentArray<FoodItem & { _id: Types.ObjectId }>;
  totals: Nutrients;
  createdAt: Date;
  updatedAt: Date;
}

const FoodLogSchema = new Schema<IFoodLog>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    dateKey: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    mealType: { type: String, enum: MEAL_TYPES, required: true },
    items: { type: [FoodItemSchema], default: [] },
    totals: { type: NutrientsSchema, required: true },
  },
  { timestamps: true },
);

FoodLogSchema.index({ userId: 1, dateKey: 1 });

export const FoodLogModel = model<IFoodLog>('FoodLog', FoodLogSchema);
