import { Schema, model, type Types } from 'mongoose';
import { MEAL_TYPES, type PlanDay, type PlanItem, type PlanMeal } from '../types/api';
import { NutrientsSchema } from './shared';

export interface IGroceryItem {
  _id: Types.ObjectId;
  name: string;
  qty: number;
  unit: string;
  estCostINR: number;
  checked: boolean;
}

export interface IMealPlan {
  userId: Types.ObjectId;
  weekStart: string;
  days: PlanDay[];
  groceryList: Types.DocumentArray<IGroceryItem>;
  groceryTotalINR: number;
  generatedBy: 'ai' | 'template';
  createdAt: Date;
  updatedAt: Date;
}

const PlanItemSchema = new Schema<PlanItem>(
  {
    foodKey: { type: String, required: true },
    name: { type: String, required: true },
    grams: { type: Number, required: true, min: 0 },
    nutrients: { type: NutrientsSchema, required: true },
  },
  { _id: false },
);

const PlanMealSchema = new Schema<PlanMeal>(
  {
    mealType: { type: String, enum: MEAL_TYPES, required: true },
    name: { type: String, required: true },
    items: { type: [PlanItemSchema], default: [] },
  },
  { _id: false },
);

const PlanDaySchema = new Schema<PlanDay>(
  {
    dateKey: { type: String, required: true },
    meals: { type: [PlanMealSchema], default: [] },
    totals: { type: NutrientsSchema, required: true },
  },
  { _id: false },
);

const GrocerySchema = new Schema<IGroceryItem>({
  name: { type: String, required: true },
  qty: { type: Number, required: true },
  unit: { type: String, required: true },
  estCostINR: { type: Number, default: 0 },
  checked: { type: Boolean, default: false },
});

const MealPlanSchema = new Schema<IMealPlan>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    weekStart: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    days: {
      type: [PlanDaySchema],
      validate: [(v: unknown[]) => v.length === 7, 'A meal plan has exactly 7 days'],
    },
    groceryList: { type: [GrocerySchema], default: [] },
    groceryTotalINR: { type: Number, default: 0 },
    generatedBy: { type: String, enum: ['ai', 'template'], required: true },
  },
  { timestamps: true },
);

MealPlanSchema.index({ userId: 1, weekStart: 1 }, { unique: true });

export const MealPlanModel = model<IMealPlan>('MealPlan', MealPlanSchema);
