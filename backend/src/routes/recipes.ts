import { Router } from 'express';
import { isValidObjectId } from 'mongoose';
import { RecipeModel } from '../models/Recipe';
import { FoodLogModel } from '../models/FoodLog';
import { badRequest, forbidden, notFound } from '../middleware/errorHandler';
import { currentUser, requireSquad, requireUser } from '../middleware/squadAuth';
import { validateBody } from '../middleware/validate';
import { createRecipeSchema, logRecipeSchema } from '../types/schemas';
import type { CreateRecipeRequest, LogRecipeRequest, LogResponse, RecipeResponse, RecipesResponse } from '../types/api';
import { nutrientsForGrams, roundNutrients, scaleNutrients, sumNutrients, withNetCarbs } from '../types/nutrients';
import { buildFoodItem, itemsTotals } from '../services/aggregation';
import { cleanNutrients, toFoodLog, toRecipe } from '../services/serialize';

export const recipesRouter = Router();
recipesRouter.use(requireSquad, requireUser);

recipesRouter.get('/', async (req, res) => {
  const user = currentUser(req);
  const [mine, squad] = await Promise.all([
    RecipeModel.find({ ownerId: user._id }).sort({ updatedAt: -1 }).lean(),
    RecipeModel.find({ squadCode: req.squadCode, sharedWithSquad: true, ownerId: { $ne: user._id } }).sort({ updatedAt: -1 }).lean(),
  ]);
  const body: RecipesResponse = { mine: mine.map(toRecipe), squad: squad.map(toRecipe) };
  res.json(body);
});

recipesRouter.post('/', validateBody(createRecipeSchema), async (req, res) => {
  const user = currentUser(req);
  const b = req.body as CreateRecipeRequest;
  const ingredients = b.ingredients.map((i) => ({ ...i, per100g: withNetCarbs(i.per100g) }));
  const total = sumNutrients(ingredients.map((i) => nutrientsForGrams(i.per100g, i.grams)));
  const totalGrams = ingredients.reduce((s, i) => s + i.grams, 0);
  const recipe = await RecipeModel.create({
    ownerId: user._id,
    ownerName: user.name,
    squadCode: req.squadCode,
    name: b.name,
    ingredients,
    servings: b.servings,
    totalGrams,
    total,
    perServing: roundNutrients(scaleNutrients(total, 1 / b.servings)),
    sharedWithSquad: b.sharedWithSquad,
  });
  const body: RecipeResponse = { recipe: toRecipe(recipe.toObject()) };
  res.status(201).json(body);
});

recipesRouter.post('/:id/log', validateBody(logRecipeSchema), async (req, res) => {
  const user = currentUser(req);
  const id = String(req.params.id);
  if (!isValidObjectId(id)) throw badRequest('Invalid recipe id');
  const recipe = await RecipeModel.findById(id).lean();
  if (!recipe) throw notFound('Recipe');
  const own = recipe.ownerId.toString() === user._id.toString();
  if (!own && !(recipe.sharedWithSquad && recipe.squadCode === req.squadCode)) throw forbidden('Recipe is not shared with you');

  const b = req.body as LogRecipeRequest;
  const total = cleanNutrients(recipe.total);
  const per100g = recipe.totalGrams > 0 ? scaleNutrients(total, 100 / recipe.totalGrams) : total;
  const grams = (recipe.totalGrams / recipe.servings) * b.servings;
  const item = buildFoodItem({
    name: recipe.name,
    grams,
    servings: b.servings,
    foodKey: `recipe:${recipe._id.toString()}`,
    per100g,
    metadata: {
      prebiotic_score: null,
      satiety_index: null,
      glycemic_load: null,
      nova_group: null,
      confidence_score: 1,
      source: 'recipe',
      estimatedFields: [],
    },
  });
  const log = await FoodLogModel.create({ userId: user._id, dateKey: b.dateKey, mealType: b.mealType, items: [item], totals: itemsTotals([item]) });
  const body: LogResponse = { log: toFoodLog(log.toObject()) };
  res.status(201).json(body);
});

recipesRouter.delete('/:id', async (req, res) => {
  const user = currentUser(req);
  const id = String(req.params.id);
  if (!isValidObjectId(id)) throw badRequest('Invalid recipe id');
  const result = await RecipeModel.deleteOne({ _id: id, ownerId: user._id });
  if (result.deletedCount === 0) throw notFound('Recipe');
  res.json({ deletedRecipeId: id });
});
