import { Router } from 'express';
import { isValidObjectId } from 'mongoose';
import { HydrationLog } from '../models/HydrationLog';
import { badRequest, notFound } from '../middleware/errorHandler';
import { currentUser, requireSquad, requireUser } from '../middleware/squadAuth';
import { parseQuery, validateBody } from '../middleware/validate';
import { addHydrationSchema, dateQuerySchema } from '../types/schemas';
import type { AddHydrationRequest, CreatineStreakResponse, HydrationDay } from '../types/api';
import { creatineStreak, todayKey, unitFor } from '../services/aggregation';
import { toHydrationDay } from '../services/serialize';

export const hydrationRouter = Router();
hydrationRouter.use(requireSquad, requireUser);

hydrationRouter.get('/creatine-streak', async (req, res) => {
  const user = currentUser(req);
  const body: CreatineStreakResponse = await creatineStreak(user._id, todayKey(user));
  res.json(body);
});

hydrationRouter.get('/', async (req, res) => {
  const user = currentUser(req);
  const { date } = parseQuery(dateQuerySchema, req.query);
  const dateKey = date ?? todayKey(user);
  const doc = await HydrationLog.findOne({ userId: user._id, dateKey });
  const body: HydrationDay = toHydrationDay(dateKey, doc ? doc.entries.toObject() : []);
  res.json(body);
});

hydrationRouter.post('/', validateBody(addHydrationSchema), async (req, res) => {
  const user = currentUser(req);
  const b = req.body as AddHydrationRequest;
  const doc = await HydrationLog.findOneAndUpdate(
    { userId: user._id, dateKey: b.dateKey },
    { $push: { entries: { type: b.type, amount: b.amount, unit: unitFor(b.type), at: new Date() } } },
    { upsert: true, new: true },
  );
  const body: HydrationDay = toHydrationDay(b.dateKey, doc.entries.toObject());
  res.status(201).json(body);
});

hydrationRouter.delete('/entries/:entryId', async (req, res) => {
  const user = currentUser(req);
  const entryId = String(req.params.entryId);
  if (!isValidObjectId(entryId)) throw badRequest('Invalid entry id');
  const doc = await HydrationLog.findOneAndUpdate(
    { userId: user._id, 'entries._id': entryId },
    { $pull: { entries: { _id: entryId } } },
    { new: true },
  );
  if (!doc) throw notFound('Hydration entry');
  const body: HydrationDay = toHydrationDay(doc.dateKey, doc.entries.toObject());
  res.json(body);
});
