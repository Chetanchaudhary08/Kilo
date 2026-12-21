import { Router } from 'express';
import { isValidObjectId } from 'mongoose';
import { FoodLogModel } from '../models/FoodLog';
import { HydrationLog } from '../models/HydrationLog';
import { badRequest, notFound } from '../middleware/errorHandler';
import { currentUser, requireSquad, requireUser } from '../middleware/squadAuth';
import { parseQuery, validateBody } from '../middleware/validate';
import { createLogSchema, dateQuerySchema, quickLogSchema, updateLogSchema } from '../types/schemas';
import type {
  CreateLogRequest,
  DaySummary,
  DeleteItemResponse,
  FoodItem,
  LogResponse,
  LogsResponse,
  QuickLogRequest,
  QuickLogResponse,
  Staple,
  UpdateLogRequest,
} from '../types/api';
import { buildFoodItem, defaultMealType, getDaySummary, itemsTotals, todayKey, unitFor } from '../services/aggregation';
import { scheduleInsightRefresh } from '../services/insight';
import { toFoodLog, toHydrationDay } from '../services/serialize';
import { seedFood } from '../data/foods';

export const logsRouter = Router();
logsRouter.use(requireSquad, requireUser);

function seedItem(key: string, grams: number, servings: number): FoodItem {
  const f = seedFood(key);
  return buildFoodItem({
    name: f.name,
    grams,
    servings,
    foodKey: f.key,
    per100g: f.per100g,
    metadata: {
      prebiotic_score: f.prebiotic_score,
      satiety_index: f.satiety_index,
      glycemic_load: f.glycemic_load === null ? null : Math.round(f.glycemic_load * grams) / 100,
      nova_group: f.nova_group,
      confidence_score: 1,
      source: 'seed',
      estimatedFields: [],
    },
  });
}

const FOOD_STAPLES: Partial<Record<Staple, { label: string; item: () => FoodItem }>> = {
  whey_scoop: { label: '1 scoop whey', item: () => seedItem('whey_concentrate', 32, 1) },
  eggs_4: { label: '4 eggs', item: () => seedItem('boiled_egg', 200, 4) },
};

const HYDRATION_STAPLES: Partial<Record<Staple, { label: string; type: 'creatine' | 'water'; amount: number }>> = {
  creatine_5g: { label: '5 g creatine', type: 'creatine', amount: 5 },
  water_500: { label: '500 mL water', type: 'water', amount: 500 },
};

logsRouter.get('/summary', async (req, res) => {
  const user = currentUser(req);
  const { date } = parseQuery(dateQuerySchema, req.query);
  const summary: DaySummary = await getDaySummary(user, date ?? todayKey(user));
  if (summary.dateKey === todayKey(user)) scheduleInsightRefresh(user, summary);
  res.json(summary);
});

logsRouter.get('/', async (req, res) => {
  const user = currentUser(req);
  const { date } = parseQuery(dateQuerySchema, req.query);
  const dateKey = date ?? todayKey(user);
  const docs = await FoodLogModel.find({ userId: user._id, dateKey }).sort({ createdAt: 1 });
  const body: LogsResponse = { dateKey, logs: docs.map((d) => toFoodLog(d.toObject())) };
  res.json(body);
});

logsRouter.post('/', validateBody(createLogSchema), async (req, res) => {
  const user = currentUser(req);
  const b = req.body as CreateLogRequest;
  const items = b.items.map(buildFoodItem);
  const log = await FoodLogModel.create({ userId: user._id, dateKey: b.dateKey, mealType: b.mealType, items, totals: itemsTotals(items) });
  const body: LogResponse = { log: toFoodLog(log.toObject()) };
  res.status(201).json(body);
});

logsRouter.post('/quick', validateBody(quickLogSchema), async (req, res) => {
  const user = currentUser(req);
  const b = req.body as QuickLogRequest;
  const food = FOOD_STAPLES[b.staple];
  if (food) {
    const item = food.item();
    const log = await FoodLogModel.create({
      userId: user._id,
      dateKey: b.dateKey,
      mealType: b.mealType ?? defaultMealType(user.timezone),
      items: [item],
      totals: itemsTotals([item]),
    });
    const body: QuickLogResponse = {
      kind: 'food',
      log: toFoodLog(log.toObject()),
      hydration: null,
      hydrationEntryId: null,
      label: `Logged ${food.label}`,
      calories: item.nutrients.calories,
    };
    res.status(201).json(body);
    return;
  }
  const hyd = HYDRATION_STAPLES[b.staple];
  if (!hyd) throw badRequest('Unknown staple');
  const doc = await HydrationLog.findOneAndUpdate(
    { userId: user._id, dateKey: b.dateKey },
    { $push: { entries: { type: hyd.type, amount: hyd.amount, unit: unitFor(hyd.type), at: new Date() } } },
    { upsert: true, new: true },
  );
  const entries = doc.entries.toObject();
  const body: QuickLogResponse = {
    kind: 'hydration',
    log: null,
    hydration: toHydrationDay(b.dateKey, entries),
    hydrationEntryId: entries[entries.length - 1]?._id.toString() ?? null,
    label: `Logged ${hyd.label}`,
    calories: null,
  };
  res.status(201).json(body);
});

logsRouter.patch('/:id', validateBody(updateLogSchema), async (req, res) => {
  const user = currentUser(req);
  const id = String(req.params.id);
  if (!isValidObjectId(id)) throw badRequest('Invalid log id');
  const log = await FoodLogModel.findOne({ _id: id, userId: user._id });
  if (!log) throw notFound('Log');
  const b = req.body as UpdateLogRequest;
  if (b.mealType) log.mealType = b.mealType;
  if (b.items) {
    const items = b.items.map(buildFoodItem);
    log.set('items', items);
    log.totals = itemsTotals(items);
  }
  await log.save();
  const body: LogResponse = { log: toFoodLog(log.toObject()) };
  res.json(body);
});

logsRouter.delete('/:id', async (req, res) => {
  const user = currentUser(req);
  const id = String(req.params.id);
  if (!isValidObjectId(id)) throw badRequest('Invalid log id');
  const result = await FoodLogModel.deleteOne({ _id: id, userId: user._id });
  if (result.deletedCount === 0) throw notFound('Log');
  res.json({ deletedLogId: id });
});

logsRouter.delete('/:id/items/:itemId', async (req, res) => {
  const user = currentUser(req);
  const id = String(req.params.id);
  const itemId = String(req.params.itemId);
  if (!isValidObjectId(id) || !isValidObjectId(itemId)) throw badRequest('Invalid id');
  const log = await FoodLogModel.findOne({ _id: id, userId: user._id });
  if (!log) throw notFound('Log');
  const item = log.items.id(itemId);
  if (!item) throw notFound('Item');
  item.deleteOne();
  if (log.items.length === 0) {
    await log.deleteOne();
    const body: DeleteItemResponse = { log: null, deletedLogId: id };
    res.json(body);
    return;
  }
  log.totals = itemsTotals(log.items);
  await log.save();
  const body: DeleteItemResponse = { log: toFoodLog(log.toObject()), deletedLogId: null };
  res.json(body);
});
