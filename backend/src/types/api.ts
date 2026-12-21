/**
 * API contract shared by backend and mobile.
 * mobile/lib/types.ts mirrors this file (and the type part of nutrients.ts) exactly.
 * This file must stay dependency-free (types + const tuples only).
 */
import type { ItemMetadata, Nutrients, NutrientKey } from './nutrients';

/* ------------------------------------------------------------------ */
/* Enumerations                                                        */
/* ------------------------------------------------------------------ */

export const SEXES = ['male', 'female'] as const;
export type Sex = (typeof SEXES)[number];

export const PHASES = ['clean_bulk', 'recomp', 'cut', 'maintain', 'peak_week'] as const;
export type Phase = (typeof PHASES)[number];

export const UNIT_SYSTEMS = ['metric', 'imperial'] as const;
export type UnitSystem = (typeof UNIT_SYSTEMS)[number];

export const MEAL_TYPES = ['pre_workout', 'post_workout', 'breakfast', 'lunch', 'dinner', 'late_night', 'snack'] as const;
export type MealType = (typeof MEAL_TYPES)[number];

export const HYDRATION_TYPES = ['water', 'electrolyte', 'caffeine', 'creatine'] as const;
export type HydrationType = (typeof HYDRATION_TYPES)[number];
export type HydrationUnit = 'ml' | 'mg' | 'g';

export const STAPLES = ['whey_scoop', 'eggs_4', 'creatine_5g', 'water_500'] as const;
export type Staple = (typeof STAPLES)[number];

/** Whitelist of navigable routes (the 12 screens). */
export const APP_ROUTES = [
  '/onboarding',
  '/(tabs)',
  '/(tabs)/log',
  '/(tabs)/analytics',
  '/(tabs)/planner',
  '/(tabs)/assistant',
  '/analytics/roughage',
  '/analytics/micros',
  '/analytics/physique',
  '/recipes',
  '/squad',
  '/settings',
] as const;
export type AppRoute = (typeof APP_ROUTES)[number];

export const LOG_MODES = ['text', 'camera', 'barcode', 'search', 'hydration'] as const;
export type LogMode = (typeof LOG_MODES)[number];

export const INTENTS = ['NAVIGATE', 'LOG_FOOD', 'QUERY_STATS', 'UPDATE_GOAL', 'CHAT'] as const;
export type Intent = (typeof INTENTS)[number];

/* ------------------------------------------------------------------ */
/* Core entities                                                       */
/* ------------------------------------------------------------------ */

export interface FoodItemInput {
  name: string;
  grams: number;
  servings: number;
  /** FoodCache key if the item came from (or matched) the database. */
  foodKey: string | null;
  per100g: Nutrients;
  metadata: ItemMetadata;
}

export interface FoodItem extends FoodItemInput {
  _id?: string;
  /** Nutrients for `grams` (server-computed from per100g). */
  nutrients: Nutrients;
}

export interface Targets {
  bmr: number;
  tdee: number;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
  fiber_soluble_g: number;
  fiber_insoluble_g: number;
  water_ml_rest: number;
  water_ml_training: number;
  sodium_limit_mg: number;
  formula: 'katch_mcardle' | 'mifflin_st_jeor';
}

export interface PublicUser {
  _id: string;
  name: string;
  squadCode: string;
  hasPin: boolean;
  sex: Sex;
  birthYear: number;
  heightCm: number;
  weightKg: number;
  bodyFatPct: number | null;
  activityLevel: number;
  phase: Phase;
  trainingDays: number[]; // 0 = Sunday … 6 = Saturday
  units: UnitSystem;
  monochrome: boolean;
  timezone: string;
  calorieOverride: number | null;
  targets: Targets;
  createdAt: string;
}

export interface FoodLog {
  _id: string;
  userId: string;
  dateKey: string;
  mealType: MealType;
  items: (FoodItem & { _id: string })[];
  totals: Nutrients;
  createdAt: string;
  updatedAt: string;
}

export interface HydrationEntry {
  _id: string;
  type: HydrationType;
  amount: number;
  unit: HydrationUnit;
  at: string;
}

export interface HydrationTotals {
  water_ml: number;
  electrolyte_ml: number;
  caffeine_mg: number;
  creatine_g: number;
}

export interface HydrationDay {
  dateKey: string;
  entries: HydrationEntry[];
  totals: HydrationTotals;
}

export interface WeightEntry {
  _id: string;
  dateKey: string;
  weightKg: number;
  waistCm: number | null;
  note: string | null;
}

export interface FoodSearchResult {
  key: string;
  name: string;
  brand: string | null;
  per100g: Nutrients;
  servingSizes: { label: string; grams: number }[];
  source: 'seed' | 'off' | 'ai_text' | 'manual';
  metadata: Omit<ItemMetadata, 'source' | 'estimatedFields' | 'confidence_score'>;
}

export interface RecipeIngredient {
  name: string;
  grams: number;
  foodKey: string | null;
  per100g: Nutrients;
}

export interface Recipe {
  _id: string;
  ownerId: string;
  ownerName: string;
  squadCode: string;
  name: string;
  ingredients: RecipeIngredient[];
  servings: number;
  totalGrams: number;
  total: Nutrients;
  perServing: Nutrients;
  sharedWithSquad: boolean;
  createdAt: string;
}

export interface PlanItem {
  foodKey: string;
  name: string;
  grams: number;
  nutrients: Nutrients;
}

export interface PlanMeal {
  mealType: MealType;
  name: string;
  items: PlanItem[];
}

export interface PlanDay {
  dateKey: string;
  meals: PlanMeal[];
  totals: Nutrients;
}

export interface GroceryItem {
  _id: string;
  name: string;
  qty: number;
  unit: string;
  estCostINR: number;
  checked: boolean;
}

export interface MealPlan {
  _id: string;
  weekStart: string;
  days: PlanDay[];
  groceryList: GroceryItem[];
  groceryTotalINR: number;
  generatedBy: 'ai' | 'template';
  createdAt: string;
}

export interface ChatMessageDTO {
  _id: string;
  role: 'user' | 'assistant';
  content: string;
  intent: Intent | null;
  createdAt: string;
}

/* ------------------------------------------------------------------ */
/* Requests                                                            */
/* ------------------------------------------------------------------ */

export interface CreateUserRequest {
  name: string;
  pin?: string | null;
  sex: Sex;
  birthYear: number;
  heightCm: number;
  weightKg: number;
  bodyFatPct?: number | null;
  activityLevel: number;
  phase: Phase;
  trainingDays?: number[];
  units?: UnitSystem;
  timezone: string;
}

export interface VerifyPinRequest {
  pin: string;
}

export interface UpdateUserRequest {
  name?: string;
  /** New 4-digit PIN, or null to remove the PIN. */
  pin?: string | null;
  sex?: Sex;
  birthYear?: number;
  heightCm?: number;
  weightKg?: number;
  bodyFatPct?: number | null;
  activityLevel?: number;
  phase?: Phase;
  trainingDays?: number[];
  units?: UnitSystem;
  monochrome?: boolean;
  timezone?: string;
  calorieOverride?: number | null;
}

export interface CreateLogRequest {
  dateKey: string;
  mealType: MealType;
  items: FoodItemInput[];
}

export interface UpdateLogRequest {
  mealType?: MealType;
  items?: FoodItemInput[];
}

export interface QuickLogRequest {
  staple: Staple;
  dateKey: string;
  mealType?: MealType;
}

export interface AddHydrationRequest {
  dateKey: string;
  type: HydrationType;
  amount: number;
}

export interface LogWeightRequest {
  dateKey: string;
  weightKg: number;
  waistCm?: number | null;
  note?: string | null;
}

export interface CreateRecipeRequest {
  name: string;
  ingredients: RecipeIngredient[];
  servings: number;
  sharedWithSquad: boolean;
}

export interface LogRecipeRequest {
  dateKey: string;
  mealType: MealType;
  servings: number;
}

export interface GeneratePlanRequest {
  weekStart?: string;
  budgetINRPerDay?: number;
  vegetarian?: boolean;
  notes?: string;
}

export interface UpdateGroceryRequest {
  checked: boolean;
}

export interface ParseMealRequest {
  text?: string;
  imageBase64?: string;
  mealType?: MealType;
  dateKey: string;
}

export interface CommandRequest {
  message: string;
  dateKey: string;
}

/* ------------------------------------------------------------------ */
/* Responses                                                           */
/* ------------------------------------------------------------------ */

export interface ApiErrorBody {
  error: { code: string; message: string; details?: unknown };
}

export interface HealthResponse {
  ok: boolean;
  db: 'up' | 'down';
  ai: { gemini: boolean; openai: boolean };
  version: string;
  time: string;
}

export interface UsersListResponse {
  squadCode: string;
  users: PublicUser[];
}

export interface UserResponse {
  user: PublicUser;
}

export interface SessionResponse {
  user: PublicUser;
  sessionToken: string | null;
}

export interface LogsResponse {
  dateKey: string;
  logs: FoodLog[];
}

export interface LogResponse {
  log: FoodLog;
}

export interface DeleteItemResponse {
  /** The updated log, or null if the last item was removed and the log deleted. */
  log: FoodLog | null;
  deletedLogId: string | null;
}

export interface DayTargets {
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
  fiber_soluble_g: number;
  fiber_insoluble_g: number;
  water_ml: number;
}

export interface MealBreakdown {
  mealType: MealType;
  logs: FoodLog[];
  totals: Nutrients;
}

export interface DaySummary {
  dateKey: string;
  isTrainingDay: boolean;
  targets: DayTargets;
  totals: Nutrients;
  meals: MealBreakdown[];
  hydration: HydrationTotals;
  itemCount: number;
  insight: string | null;
}

export interface QuickLogResponse {
  kind: 'food' | 'hydration';
  log: FoodLog | null;
  hydration: HydrationDay | null;
  hydrationEntryId: string | null;
  label: string;
  calories: number | null;
}

export interface CreatineStreakResponse {
  streak: number;
  loggedToday: boolean;
}

export interface WeightListResponse {
  entries: WeightEntry[];
}

export interface LogWeightResponse {
  entry: WeightEntry;
  user: PublicUser;
}

export interface RoughageDay {
  dateKey: string;
  total: number | null;
  soluble: number | null;
  insoluble: number | null;
}

export interface RoughageFood {
  name: string;
  grams: number;
  mealType: MealType;
  fiber_total_g: number | null;
  fiber_soluble_g: number | null;
  fiber_insoluble_g: number | null;
}

export interface RoughageResponse {
  range: '7d' | '30d';
  target: { total: number; soluble: number; insoluble: number };
  today: RoughageDay;
  days: RoughageDay[];
  averageTotal: number | null;
  todayFoods: RoughageFood[];
}

export interface MicroRow {
  key: NutrientKey;
  label: string;
  unit: string;
  amount: number | null;
  reference: number;
  kind: 'target' | 'limit';
  pct: number | null;
}

export interface MicroFix {
  nutrientKey: NutrientKey;
  nutrientLabel: string;
  foodKey: string;
  foodName: string;
  servingLabel: string;
  grams: number;
  amount: number;
  unit: string;
  pctOfReference: number;
  estCostINR: number | null;
}

export interface MicrosResponse {
  dateKey: string;
  rows: MicroRow[];
  naK: { sodium_mg: number | null; potassium_mg: number | null; ratio: number | null; good: boolean | null };
  fixes: MicroFix[];
}

export interface PhysiquePoint {
  dateKey: string;
  weightKg: number;
  waistCm: number | null;
}

export interface PhysiqueResponse {
  points: PhysiquePoint[];
  movingAverage: { dateKey: string; value: number }[];
  ratePerWeekKg: number | null;
  latest: PhysiquePoint | null;
  phase: Phase;
  targets: Targets;
}

export interface FoodSearchResponse {
  query: string;
  results: FoodSearchResult[];
}

export interface BarcodeResponse {
  result: FoodSearchResult;
}

export interface RecipesResponse {
  mine: Recipe[];
  squad: Recipe[];
}

export interface RecipeResponse {
  recipe: Recipe;
}

export interface PlannerResponse {
  plan: MealPlan | null;
}

export interface GroceryToggleResponse {
  item: GroceryItem;
}

export interface LeaderboardEntry {
  userId: string;
  name: string;
  proteinPct: number;
  fiberPct: number;
  waterPct: number;
  creatineStreak: number;
  avgHitPct: number;
  isMe: boolean;
}

export interface LeaderboardResponse {
  dateKey: string;
  entries: LeaderboardEntry[];
}

export interface ParseMealResponse {
  items: FoodItem[];
  mealType: MealType;
  provider: 'gemini' | 'openai';
}

export interface CommandResponse {
  intent: Intent;
  route: AppRoute | null;
  params: { mode?: LogMode };
  reply: string;
  logged: { logId: string; label: string; calories: number | null } | null;
  user: PublicUser | null;
}

export interface ChatHistoryResponse {
  messages: ChatMessageDTO[];
}
