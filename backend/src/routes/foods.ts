import { Router } from 'express';
import { requireSquad } from '../middleware/squadAuth';
import { parseQuery } from '../middleware/validate';
import { searchQuerySchema } from '../types/schemas';
import type { BarcodeResponse, FoodSearchResponse } from '../types/api';
import { lookupBarcode, searchFoods } from '../services/openFoodFacts';

export const foodsRouter = Router();
foodsRouter.use(requireSquad);

foodsRouter.get('/search', async (req, res) => {
  const { q } = parseQuery(searchQuerySchema, req.query);
  const body: FoodSearchResponse = { query: q, results: await searchFoods(q) };
  res.json(body);
});

foodsRouter.get('/barcode/:code', async (req, res) => {
  const body: BarcodeResponse = { result: await lookupBarcode(String(req.params.code)) };
  res.json(body);
});
