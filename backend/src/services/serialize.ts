/** Converts Mongoose documents into the plain API DTOs from types/api.ts. */
import type { Types } from 'mongoose';
import type {
  ChatMessageDTO,
  FoodItem,
  FoodLog,
  GroceryItem,
  HydrationDay,
  HydrationEntry,
  MealPlan,
  PublicUser,
  Recipe,
  WeightEntry,
} from '../types/api';
import { completeNutrients, type ItemMetadata, type NutrientKey, type Nutrients } from '../types/nutrients';
import type { IUser } from '../models/User';
import type { IFoodLog } from '../models/FoodLog';
import type { IHydrationEntry } from '../models/HydrationLog';
import type { IWeightLog } from '../models/WeightLog';
import type { IRecipe } from '../models/Recipe';
import type { IMealPlan } from '../models/MealPlan';
import type { IChatMessage } from '../models/ChatMessage';
import { hydrationTotals } from './aggregation';

type WithId<T> = T & { _id: Types.ObjectId };

const iso = (d: Date | string | undefined | null): string => (d ? new Date(d).toISOString() : new Date(0).toISOString());

/** Mongoose subdocs may carry extra keys / undefined; normalize to a complete Nutrients object. */
export const cleanNutrients = (n: unknown): Nutrients =>
  completeNutrients((n ?? {}) as Partial<Record<NutrientKey, number | null>>);

const cleanMetadata = (m: Partial<ItemMetadata> | undefined): ItemMetadata => ({
  prebiotic_score: m?.prebiotic_score ?? null,
  satiety_index: m?.satiety_index ?? null,
  glycemic_load: m?.glycemic_load ?? null,
  nova_group: m?.nova_group ?? null,
  confidence_score: m?.confidence_score ?? 0.5,
  source: m?.source ?? 'manual',
  estimatedFields: (m?.estimatedFields ?? []) as NutrientKey[],
});

export function toPublicUser(u: WithId<IUser>): PublicUser {
  return {
    _id: u._id.toString(),
    name: u.name,
    squadCode: u.squadCode,
    hasPin: Boolean(u.pinHash),
    sex: u.sex,
    birthYear: u.birthYear,
    heightCm: u.heightCm,
    weightKg: u.weightKg,
    bodyFatPct: u.bodyFatPct ?? null,
    activityLevel: u.activityLevel,
    phase: u.phase,
    trainingDays: [...(u.trainingDays ?? [])],
    units: u.units,
    monochrome: Boolean(u.monochrome),
    timezone: u.timezone,
    calorieOverride: u.calorieOverride ?? null,
    targets: {
      bmr: u.targets.bmr,
      tdee: u.targets.tdee,
      calories: u.targets.calories,
      protein_g: u.targets.protein_g,
      carbs_g: u.targets.carbs_g,
      fat_g: u.targets.fat_g,
      fiber_g: u.targets.fiber_g,
      fiber_soluble_g: u.targets.fiber_soluble_g,
      fiber_insoluble_g: u.targets.fiber_insoluble_g,
      water_ml_rest: u.targets.water_ml_rest,
      water_ml_training: u.targets.water_ml_training,
      sodium_limit_mg: u.targets.sodium_limit_mg,
      formula: u.targets.formula,
    },
    createdAt: iso(u.createdAt),
  };
}

export function toFoodItem(i: FoodItem & { _id?: Types.ObjectId | string }): FoodItem & { _id: string } {
  return {
    _id: i._id ? i._id.toString() : '',
    name: i.name,
    grams: i.grams,
    servings: i.servings ?? 1,
    foodKey: i.foodKey ?? null,
    per100g: cleanNutrients(i.per100g),
    nutrients: cleanNutrients(i.nutrients),
    metadata: cleanMetadata(i.metadata),
  };
}

export function toFoodLog(l: WithId<Omit<IFoodLog, 'items'>> & { items: (FoodItem & { _id: Types.ObjectId })[] }): FoodLog {
  return {
    _id: l._id.toString(),
    userId: l.userId.toString(),
    dateKey: l.dateKey,
    mealType: l.mealType,
    items: l.items.map(toFoodItem),
    totals: cleanNutrients(l.totals),
    createdAt: iso(l.createdAt),
    updatedAt: iso(l.updatedAt),
  };
}

export function toHydrationEntry(e: IHydrationEntry): HydrationEntry {
  return { _id: e._id.toString(), type: e.type, amount: e.amount, unit: e.unit, at: iso(e.at) };
}

export function toHydrationDay(dateKey: string, entries: IHydrationEntry[]): HydrationDay {
  return { dateKey, entries: entries.map(toHydrationEntry), totals: hydrationTotals(entries) };
}

export function toWeightEntry(w: WithId<IWeightLog>): WeightEntry {
  return {
    _id: w._id.toString(),
    dateKey: w.dateKey,
    weightKg: w.weightKg,
    waistCm: w.waistCm ?? null,
    note: w.note ?? null,
  };
}

export function toRecipe(r: WithId<IRecipe>): Recipe {
  return {
    _id: r._id.toString(),
    ownerId: r.ownerId.toString(),
    ownerName: r.ownerName,
    squadCode: r.squadCode,
    name: r.name,
    ingredients: r.ingredients.map((i) => ({
      name: i.name,
      grams: i.grams,
      foodKey: i.foodKey ?? null,
      per100g: cleanNutrients(i.per100g),
    })),
    servings: r.servings,
    totalGrams: r.totalGrams,
    total: cleanNutrients(r.total),
    perServing: cleanNutrients(r.perServing),
    sharedWithSquad: r.sharedWithSquad,
    createdAt: iso(r.createdAt),
  };
}

export function toGroceryItem(g: { _id: Types.ObjectId; name: string; qty: number; unit: string; estCostINR: number; checked: boolean }): GroceryItem {
  return { _id: g._id.toString(), name: g.name, qty: g.qty, unit: g.unit, estCostINR: g.estCostINR, checked: g.checked };
}

export function toMealPlan(p: WithId<Omit<IMealPlan, 'groceryList'>> & { groceryList: { _id: Types.ObjectId; name: string; qty: number; unit: string; estCostINR: number; checked: boolean }[] }): MealPlan {
  return {
    _id: p._id.toString(),
    weekStart: p.weekStart,
    days: p.days.map((d) => ({
      dateKey: d.dateKey,
      totals: cleanNutrients(d.totals),
      meals: d.meals.map((m) => ({
        mealType: m.mealType,
        name: m.name,
        items: m.items.map((it) => ({ foodKey: it.foodKey, name: it.name, grams: it.grams, nutrients: cleanNutrients(it.nutrients) })),
      })),
    })),
    groceryList: p.groceryList.map(toGroceryItem),
    groceryTotalINR: p.groceryTotalINR,
    generatedBy: p.generatedBy,
    createdAt: iso(p.createdAt),
  };
}

export function toChatMessage(m: WithId<IChatMessage>): ChatMessageDTO {
  return { _id: m._id.toString(), role: m.role, content: m.content, intent: m.intent ?? null, createdAt: iso(m.createdAt) };
}
