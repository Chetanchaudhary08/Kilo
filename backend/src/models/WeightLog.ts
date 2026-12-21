import { Schema, model, type Types } from 'mongoose';

export interface IWeightLog {
  userId: Types.ObjectId;
  dateKey: string;
  weightKg: number;
  waistCm: number | null;
  note: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const WeightLogSchema = new Schema<IWeightLog>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    dateKey: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    weightKg: { type: Number, required: true, min: 30, max: 300 },
    waistCm: { type: Number, default: null, min: 40, max: 200 },
    note: { type: String, default: null, maxlength: 280 },
  },
  { timestamps: true },
);

// One entry per user per day: re-logging the same day updates it.
WeightLogSchema.index({ userId: 1, dateKey: 1 }, { unique: true });

export const WeightLog = model<IWeightLog>('WeightLog', WeightLogSchema);
