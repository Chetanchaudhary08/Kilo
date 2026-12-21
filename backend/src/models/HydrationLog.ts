import { Schema, model, type Types } from 'mongoose';
import { HYDRATION_TYPES, type HydrationType, type HydrationUnit } from '../types/api';

export interface IHydrationEntry {
  _id: Types.ObjectId;
  type: HydrationType;
  amount: number;
  unit: HydrationUnit;
  at: Date;
}

export interface IHydrationLog {
  userId: Types.ObjectId;
  dateKey: string;
  entries: Types.DocumentArray<IHydrationEntry>;
  createdAt: Date;
  updatedAt: Date;
}

const EntrySchema = new Schema<IHydrationEntry>({
  type: { type: String, enum: HYDRATION_TYPES, required: true },
  amount: { type: Number, required: true, min: 0 },
  unit: { type: String, enum: ['ml', 'mg', 'g'], required: true },
  at: { type: Date, default: () => new Date() },
});

const HydrationLogSchema = new Schema<IHydrationLog>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    dateKey: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    entries: { type: [EntrySchema], default: [] },
  },
  { timestamps: true },
);

HydrationLogSchema.index({ userId: 1, dateKey: 1 }, { unique: true });

export const HydrationLog = model<IHydrationLog>('HydrationLog', HydrationLogSchema);
