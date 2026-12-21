import { Router } from 'express';
import { isValidObjectId } from 'mongoose';
import { MealPlanModel } from '../models/MealPlan';
import { badRequest, notFound } from '../middleware/errorHandler';
import { currentUser, requireSquad, requireUser } from '../middleware/squadAuth';
import { aiLimiter } from '../middleware/rateLimit';
import { parseQuery, validateBody } from '../middleware/validate';
import { generatePlanSchema, updateGrocerySchema, weekQuerySchema } from '../types/schemas';
import type { GeneratePlanRequest, GroceryToggleResponse, PlannerResponse, UpdateGroceryRequest } from '../types/api';
import { todayKey } from '../services/aggregation';
import { generateWeekPlan } from '../services/planner';
import { toGroceryItem, toMealPlan } from '../services/serialize';
import { weekStartOf } from '../utils/dates';

export const plannerRouter = Router();
plannerRouter.use(requireSquad, requireUser);

plannerRouter.get('/', async (req, res) => {
  const user = currentUser(req);
  const { week } = parseQuery(weekQuerySchema, req.query);
  const weekStart = weekStartOf(week ?? todayKey(user));
  const plan = await MealPlanModel.findOne({ userId: user._id, weekStart });
  const body: PlannerResponse = { plan: plan ? toMealPlan(plan.toObject()) : null };
  res.json(body);
});

plannerRouter.post('/generate', aiLimiter, validateBody(generatePlanSchema), async (req, res) => {
  const user = currentUser(req);
  const b = req.body as GeneratePlanRequest;
  const weekStart = weekStartOf(b.weekStart ?? todayKey(user));
  const { days, grocery, generatedBy } = await generateWeekPlan(user, weekStart, b);
  const plan = await MealPlanModel.findOneAndUpdate(
    { userId: user._id, weekStart },
    { $set: { days, groceryList: grocery.items.map((g) => ({ ...g, checked: false })), groceryTotalINR: grocery.total, generatedBy } },
    { upsert: true, new: true, runValidators: true },
  );
  const body: PlannerResponse = { plan: toMealPlan(plan.toObject()) };
  res.status(201).json(body);
});

plannerRouter.patch('/grocery/:itemId', validateBody(updateGrocerySchema), async (req, res) => {
  const user = currentUser(req);
  const itemId = String(req.params.itemId);
  if (!isValidObjectId(itemId)) throw badRequest('Invalid grocery item id');
  const { checked } = req.body as UpdateGroceryRequest;
  const plan = await MealPlanModel.findOneAndUpdate(
    { userId: user._id, 'groceryList._id': itemId },
    { $set: { 'groceryList.$.checked': checked } },
    { new: true },
  );
  const item = plan?.groceryList.id(itemId);
  if (!plan || !item) throw notFound('Grocery item');
  const body: GroceryToggleResponse = { item: toGroceryItem(item.toObject()) };
  res.json(body);
});
