import { Router } from 'express';
import { WeightLog } from '../models/WeightLog';
import { currentUser, requireSquad, requireUser } from '../middleware/squadAuth';
import { parseQuery, validateBody } from '../middleware/validate';
import { logWeightSchema, weightQuerySchema } from '../types/schemas';
import type { LogWeightRequest, LogWeightResponse, WeightListResponse } from '../types/api';
import { todayKey } from '../services/aggregation';
import { applyTargets } from '../services/targets';
import { toPublicUser, toWeightEntry } from '../services/serialize';
import { addDays } from '../utils/dates';

export const weightRouter = Router();
weightRouter.use(requireSquad, requireUser);

weightRouter.get('/', async (req, res) => {
  const user = currentUser(req);
  const { days } = parseQuery(weightQuerySchema, req.query);
  const since = addDays(todayKey(user), -days);
  const docs = await WeightLog.find({ userId: user._id, dateKey: { $gte: since } }).sort({ dateKey: 1 }).lean();
  const body: WeightListResponse = { entries: docs.map(toWeightEntry) };
  res.json(body);
});

weightRouter.post('/', validateBody(logWeightSchema), async (req, res) => {
  const user = currentUser(req);
  const b = req.body as LogWeightRequest;
  // Unique (userId, dateKey): re-logging the same day updates that entry.
  const entry = await WeightLog.findOneAndUpdate(
    { userId: user._id, dateKey: b.dateKey },
    { $set: { weightKg: b.weightKg, waistCm: b.waistCm ?? null, note: b.note ?? null } },
    { upsert: true, new: true, lean: true },
  );
  if (!entry) throw new Error('Weight upsert returned no document');
  // If this is the most recent weigh-in, it becomes the profile weight and targets are recomputed.
  const newer = await WeightLog.exists({ userId: user._id, dateKey: { $gt: b.dateKey } });
  if (!newer && Math.abs(user.weightKg - b.weightKg) > 0.001) {
    user.weightKg = b.weightKg;
    applyTargets(user);
    await user.save();
  }
  const body: LogWeightResponse = { entry: toWeightEntry(entry), user: toPublicUser(user.toObject()) };
  res.status(201).json(body);
});
