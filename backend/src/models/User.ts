import { Schema, model, type HydratedDocument, type Types } from 'mongoose';
import { PHASES, SEXES, UNIT_SYSTEMS, type Phase, type Sex, type Targets, type UnitSystem } from '../types/api';

export interface UserInsight {
  dateKey: string;
  text: string;
  generatedAt: Date;
  /** What the day looked like when the insight was written; it is shown only while this still matches. */
  basis?: string;
}

export interface IUser {
  name: string;
  squadCode: string;
  pinHash: string | null;
  sessionTokenHash: string | null;
  sex: Sex;
  birthYear: number;
  heightCm: number;
  weightKg: number;
  bodyFatPct: number | null;
  activityLevel: number;
  phase: Phase;
  trainingDays: number[];
  units: UnitSystem;
  monochrome: boolean;
  timezone: string;
  calorieOverride: number | null;
  targets: Targets;
  insight: UserInsight | null;
  createdAt: Date;
  updatedAt: Date;
}

export type UserDoc = HydratedDocument<IUser> & { _id: Types.ObjectId };

const TargetsSchema = new Schema<Targets>(
  {
    bmr: Number,
    tdee: Number,
    calories: Number,
    protein_g: Number,
    carbs_g: Number,
    fat_g: Number,
    fiber_g: Number,
    fiber_soluble_g: Number,
    fiber_insoluble_g: Number,
    water_ml_rest: Number,
    water_ml_training: Number,
    sodium_limit_mg: Number,
    formula: { type: String, enum: ['katch_mcardle', 'mifflin_st_jeor'] },
  },
  { _id: false },
);

const InsightSchema = new Schema<UserInsight>(
  { dateKey: String, text: String, generatedAt: Date, basis: String },
  { _id: false },
);

const UserSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true, minlength: 1, maxlength: 40 },
    squadCode: { type: String, required: true, uppercase: true, trim: true },
    pinHash: { type: String, default: null },
    sessionTokenHash: { type: String, default: null },
    sex: { type: String, enum: SEXES, required: true },
    birthYear: { type: Number, required: true, min: 1900, max: 2100 },
    heightCm: { type: Number, required: true, min: 100, max: 250 },
    weightKg: { type: Number, required: true, min: 30, max: 300 },
    bodyFatPct: { type: Number, default: null, min: 3, max: 60 },
    activityLevel: { type: Number, required: true, min: 1.2, max: 1.9 },
    phase: { type: String, enum: PHASES, required: true },
    trainingDays: { type: [Number], default: [1, 2, 3, 4, 5, 6] },
    units: { type: String, enum: UNIT_SYSTEMS, default: 'metric' },
    monochrome: { type: Boolean, default: false },
    timezone: { type: String, default: 'Asia/Kolkata' },
    calorieOverride: { type: Number, default: null, min: 1000, max: 8000 },
    targets: { type: TargetsSchema, required: true },
    insight: { type: InsightSchema, default: null },
  },
  { timestamps: true },
);

UserSchema.index({ squadCode: 1 });
UserSchema.index({ squadCode: 1, name: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });

export const User = model<IUser>('User', UserSchema);
