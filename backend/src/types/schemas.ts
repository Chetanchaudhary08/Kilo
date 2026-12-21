/** zod request schemas — every request body / query is validated with one of these. */
import { z } from 'zod';
import {
  APP_ROUTES,
  HYDRATION_TYPES,
  INTENTS,
  LOG_MODES,
  MEAL_TYPES,
  PHASES,
  SEXES,
  STAPLES,
  UNIT_SYSTEMS,
  type CreateLogRequest,
  type CreateRecipeRequest,
  type CreateUserRequest,
  type FoodItemInput,
  type GeneratePlanRequest,
  type LogRecipeRequest,
  type LogWeightRequest,
  type ParseMealRequest,
  type QuickLogRequest,
  type AddHydrationRequest,
  type UpdateGroceryRequest,
  type UpdateLogRequest,
  type UpdateUserRequest,
  type CommandRequest,
  type VerifyPinRequest,
  type RecipeIngredient,
} from './api';
import { itemMetadataSchema, nutrientsSchema } from './nutrients';
import { DATE_KEY_RE, isValidTimezone } from '../utils/dates';

export const dateKeySchema = z.string().regex(DATE_KEY_RE, 'must be YYYY-MM-DD');
export const pinSchema = z.string().regex(/^\d{4}$/, 'PIN must be 4 digits');
export const mealTypeSchema = z.enum(MEAL_TYPES);
const timezoneSchema = z.string().min(1).max(64).refine(isValidTimezone, 'unknown IANA timezone');
const trainingDaysSchema = z.array(z.number().int().min(0).max(6)).max(7).transform((d) => [...new Set(d)].sort());
const currentYear = new Date().getUTCFullYear();

export const createUserSchema = z.object({
  name: z.string().trim().min(1).max(40),
  pin: pinSchema.nullable().optional(),
  sex: z.enum(SEXES),
  birthYear: z.number().int().min(1940).max(currentYear - 12),
  heightCm: z.number().min(100).max(250),
  weightKg: z.number().min(30).max(300),
  bodyFatPct: z.number().min(3).max(60).nullable().optional(),
  activityLevel: z.number().min(1.2).max(1.9),
  phase: z.enum(PHASES),
  trainingDays: trainingDaysSchema.optional(),
  units: z.enum(UNIT_SYSTEMS).optional(),
  timezone: timezoneSchema,
}) satisfies z.ZodType<CreateUserRequest, z.ZodTypeDef, unknown>;

export const verifyPinSchema = z.object({ pin: pinSchema }) satisfies z.ZodType<VerifyPinRequest>;

export const updateUserSchema = z
  .object({
    name: z.string().trim().min(1).max(40),
    pin: pinSchema.nullable(),
    sex: z.enum(SEXES),
    birthYear: z.number().int().min(1940).max(currentYear - 12),
    heightCm: z.number().min(100).max(250),
    weightKg: z.number().min(30).max(300),
    bodyFatPct: z.number().min(3).max(60).nullable(),
    activityLevel: z.number().min(1.2).max(1.9),
    phase: z.enum(PHASES),
    trainingDays: trainingDaysSchema,
    units: z.enum(UNIT_SYSTEMS),
    monochrome: z.boolean(),
    timezone: timezoneSchema,
    calorieOverride: z.number().int().min(1000).max(8000).nullable(),
  })
  .partial()
  .strict() satisfies z.ZodType<UpdateUserRequest, z.ZodTypeDef, unknown>;

export const foodItemInputSchema = z.object({
  name: z.string().trim().min(1).max(160),
  grams: z.number().min(0).max(5000),
  servings: z.number().min(0).max(100).default(1),
  foodKey: z.string().max(200).nullable().default(null),
  per100g: nutrientsSchema,
  metadata: itemMetadataSchema,
}) satisfies z.ZodType<FoodItemInput, z.ZodTypeDef, unknown>;

export const createLogSchema = z.object({
  dateKey: dateKeySchema,
  mealType: mealTypeSchema,
  items: z.array(foodItemInputSchema).min(1).max(40),
}) satisfies z.ZodType<CreateLogRequest, z.ZodTypeDef, unknown>;

export const updateLogSchema = z
  .object({
    mealType: mealTypeSchema,
    items: z.array(foodItemInputSchema).min(1).max(40),
  })
  .partial()
  .refine((v) => v.mealType !== undefined || v.items !== undefined, 'Nothing to update') satisfies z.ZodType<
  UpdateLogRequest,
  z.ZodTypeDef,
  unknown
>;

export const quickLogSchema = z.object({
  staple: z.enum(STAPLES),
  dateKey: dateKeySchema,
  mealType: mealTypeSchema.optional(),
}) satisfies z.ZodType<QuickLogRequest>;

export const addHydrationSchema = z.object({
  dateKey: dateKeySchema,
  type: z.enum(HYDRATION_TYPES),
  amount: z.number().positive().max(10_000),
}) satisfies z.ZodType<AddHydrationRequest>;

export const logWeightSchema = z.object({
  dateKey: dateKeySchema,
  weightKg: z.number().min(30).max(300),
  waistCm: z.number().min(40).max(200).nullable().optional(),
  note: z.string().trim().max(280).nullable().optional(),
}) satisfies z.ZodType<LogWeightRequest>;

export const recipeIngredientSchema = z.object({
  name: z.string().trim().min(1).max(160),
  grams: z.number().positive().max(5000),
  foodKey: z.string().max(200).nullable(),
  per100g: nutrientsSchema,
}) satisfies z.ZodType<RecipeIngredient>;

export const createRecipeSchema = z.object({
  name: z.string().trim().min(1).max(80),
  ingredients: z.array(recipeIngredientSchema).min(1).max(40),
  servings: z.number().int().min(1).max(50),
  sharedWithSquad: z.boolean(),
}) satisfies z.ZodType<CreateRecipeRequest>;

export const logRecipeSchema = z.object({
  dateKey: dateKeySchema,
  mealType: mealTypeSchema,
  servings: z.number().positive().max(20),
}) satisfies z.ZodType<LogRecipeRequest>;

export const generatePlanSchema = z.object({
  weekStart: dateKeySchema.optional(),
  budgetINRPerDay: z.number().min(50).max(5000).optional(),
  vegetarian: z.boolean().optional(),
  notes: z.string().trim().max(300).optional(),
}) satisfies z.ZodType<GeneratePlanRequest>;

export const updateGrocerySchema = z.object({ checked: z.boolean() }) satisfies z.ZodType<UpdateGroceryRequest>;

/** ≈ 7.5 MB of base64 (~5.6 MB JPEG) — client resizes to ≤1024 px so real photos are far smaller. */
const MAX_IMAGE_BASE64 = 7_500_000;

export const parseMealSchema = z
  .object({
    text: z.string().trim().max(2000).optional(),
    imageBase64: z
      .string()
      .max(MAX_IMAGE_BASE64, 'image too large')
      .transform((s) => s.replace(/^data:image\/\w+;base64,/, ''))
      .optional(),
    mealType: mealTypeSchema.optional(),
    dateKey: dateKeySchema,
  })
  .refine((v) => Boolean(v.text) || Boolean(v.imageBase64), 'Provide text or imageBase64') satisfies z.ZodType<
  ParseMealRequest,
  z.ZodTypeDef,
  unknown
>;

export const commandSchema = z.object({
  message: z.string().trim().min(1).max(1000),
  dateKey: dateKeySchema,
}) satisfies z.ZodType<CommandRequest>;

/* ---------------- query schemas ---------------- */

export const dateQuerySchema = z.object({ date: dateKeySchema.optional() });
export const squadQuerySchema = z.object({ squad: z.string().optional() });
export const rangeQuerySchema = z.object({ range: z.enum(['7d', '30d']).default('7d') });
export const weekQuerySchema = z.object({ week: dateKeySchema.optional() });
export const searchQuerySchema = z.object({ q: z.string().trim().min(1).max(100) });
export const weightQuerySchema = z.object({ days: z.coerce.number().int().min(7).max(730).default(120) });

/* ---------------- AI output schemas ---------------- */

const nullableNum = (min: number, max: number) =>
  z
    .union([z.number(), z.null()])
    .transform((v) => (v === null || !Number.isFinite(v) ? null : Math.min(max, Math.max(min, v))));

export const aiFoodItemSchema = z.object({
  name: z.string().trim().min(1).max(160),
  foodKey: z.string().nullable(),
  grams: z.number().positive().max(5000),
  servings: z.number().positive().max(100).catch(1),
  per100g: nutrientsSchema.partial().transform((v) => v),
  prebiotic_score: nullableNum(1, 10),
  satiety_index: nullableNum(1, 10),
  glycemic_load: nullableNum(0, 200),
  nova_group: nullableNum(1, 4).transform((v) => (v === null ? null : Math.round(v))),
  confidence_score: z.number().transform((v) => Math.min(1, Math.max(0, v))),
  estimatedFields: z.array(z.string()),
});
export type AIFoodItem = z.infer<typeof aiFoodItemSchema>;

export const aiParseMealSchema = z.object({
  mealType: mealTypeSchema.nullable(),
  items: z.array(aiFoodItemSchema).min(1).max(30),
});

export const aiCommandSchema = z.object({
  intent: z.enum(INTENTS),
  route: z.enum(APP_ROUTES).nullable(),
  params: z
    .object({ mode: z.enum(LOG_MODES).nullable().optional() })
    .nullable()
    .transform((p) => (p?.mode ? { mode: p.mode } : {})),
  logPayload: z
    .object({
      mealType: mealTypeSchema,
      items: z.array(aiFoodItemSchema).min(1).max(30),
    })
    .nullable(),
  goalPatch: z
    .object({
      phase: z.enum(PHASES).nullable().optional(),
      activityLevel: z.number().min(1.2).max(1.9).nullable().optional(),
      weightKg: z.number().min(30).max(300).nullable().optional(),
    })
    .nullable(),
  reply: z.string().trim().min(1).max(1200),
});
export type AICommand = z.infer<typeof aiCommandSchema>;

export const aiMealPlanSchema = z.object({
  days: z
    .array(
      z.object({
        meals: z
          .array(
            z.object({
              mealType: mealTypeSchema,
              name: z.string().trim().min(1).max(80),
              items: z.array(z.object({ foodKey: z.string(), grams: z.number().positive().max(2000) })).min(1).max(12),
            }),
          )
          .min(2)
          .max(7),
      }),
    )
    .length(7),
});
export type AIMealPlan = z.infer<typeof aiMealPlanSchema>;

export const aiInsightSchema = z.object({ insight: z.string().trim().min(5).max(220) });
