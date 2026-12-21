import { Router } from 'express';
import { FoodLogModel } from '../models/FoodLog';
import { WeightLog } from '../models/WeightLog';
import { currentUser, requireSquad, requireUser } from '../middleware/squadAuth';
import { parseQuery } from '../middleware/validate';
import { dateQuerySchema, rangeQuerySchema } from '../types/schemas';
import type { MicroFix, MicroRow, MicrosResponse, PhysiqueResponse, RoughageDay, RoughageFood, RoughageResponse } from '../types/api';
import { sumNutrients, type MicroKey } from '../types/nutrients';
import { MICRO_REFERENCE, microReference, movingAverage7, naKRatio, weeklyRate } from '../services/calculator';
import { todayKey } from '../services/aggregation';
import { cleanNutrients, toPublicUser } from '../services/serialize';
import { SEED_FOODS } from '../data/foods';
import { addDays, lastNDays } from '../utils/dates';

export const analyticsRouter = Router();
analyticsRouter.use(requireSquad, requireUser);

const r1 = (v: number | null) => (v === null ? null : Math.round(v * 10) / 10);

analyticsRouter.get('/roughage', async (req, res) => {
  const user = currentUser(req);
  const { range } = parseQuery(rangeQuerySchema, req.query);
  const today = todayKey(user);
  const keys = lastNDays(today, range === '30d' ? 30 : 7);
  const logs = await FoodLogModel.find({ userId: user._id, dateKey: { $in: keys } }).lean();

  const days: RoughageDay[] = keys.map((k) => {
    const t = sumNutrients(logs.filter((l) => l.dateKey === k).map((l) => cleanNutrients(l.totals)));
    return { dateKey: k, total: r1(t.fiber_total_g), soluble: r1(t.fiber_soluble_g), insoluble: r1(t.fiber_insoluble_g) };
  });
  const known = days.filter((d) => d.total !== null);
  const todayFoods: RoughageFood[] = logs
    .filter((l) => l.dateKey === today)
    .flatMap((l) =>
      l.items.map((i) => {
        const n = cleanNutrients(i.nutrients);
        return {
          name: i.name,
          grams: i.grams,
          mealType: l.mealType,
          fiber_total_g: r1(n.fiber_total_g),
          fiber_soluble_g: r1(n.fiber_soluble_g),
          fiber_insoluble_g: r1(n.fiber_insoluble_g),
        };
      }),
    )
    .sort((a, b) => (b.fiber_total_g ?? -1) - (a.fiber_total_g ?? -1));

  const body: RoughageResponse = {
    range,
    target: { total: user.targets.fiber_g, soluble: user.targets.fiber_soluble_g, insoluble: user.targets.fiber_insoluble_g },
    today: days[days.length - 1],
    days,
    averageTotal: known.length ? r1(known.reduce((s, d) => s + (d.total ?? 0), 0) / known.length) : null,
    todayFoods,
  };
  res.json(body);
});

analyticsRouter.get('/micros', async (req, res) => {
  const user = currentUser(req);
  const { date } = parseQuery(dateQuerySchema, req.query);
  const dateKey = date ?? todayKey(user);
  const logs = await FoodLogModel.find({ userId: user._id, dateKey }).lean();
  const totals = sumNutrients(logs.map((l) => cleanNutrients(l.totals)));

  const rows: MicroRow[] = MICRO_REFERENCE.map((m) => {
    const amount = r1(totals[m.key]);
    const reference = microReference(m.key, user.sex);
    return {
      key: m.key,
      label: m.label,
      unit: m.unit,
      amount,
      reference,
      kind: m.kind,
      pct: amount === null ? null : Math.round((amount / reference) * 100),
    };
  });

  // Budget fixes for the 3 biggest known deficits, from seeded whole foods.
  const deficits = rows
    .filter((r) => r.kind === 'target' && r.pct !== null && r.pct < 100)
    .sort((a, b) => (a.pct ?? 0) - (b.pct ?? 0))
    .slice(0, 3);
  const used = new Set<string>();
  const fixes: MicroFix[] = [];
  for (const d of deficits) {
    const key = d.key as MicroKey;
    const ref = d.reference;
    const candidates = SEED_FOODS.filter((f) => !f.supplement && !used.has(f.key) && (f.per100g[key] ?? 0) > 0 && f.servingSizes.length > 0)
      .map((f) => {
        const s = f.servingSizes[0];
        const amount = ((f.per100g[key] ?? 0) * s.grams) / 100;
        const cost = (s.grams / 100) * f.priceINRPer100g;
        const coverage = amount / ref;
        return { f, s, amount, cost, coverage, score: (Math.min(coverage, 0.6) / Math.max(cost, 2)) * (coverage >= 0.15 ? 2 : 1) };
      })
      .sort((a, b) => b.score - a.score);
    const best = candidates[0];
    if (!best) continue;
    used.add(best.f.key);
    fixes.push({
      nutrientKey: key,
      nutrientLabel: d.label,
      foodKey: best.f.key,
      foodName: best.f.name,
      servingLabel: best.s.label,
      grams: best.s.grams,
      amount: Math.round(best.amount * 10) / 10,
      unit: d.unit,
      pctOfReference: Math.round(best.coverage * 100),
      estCostINR: Math.round(best.cost),
    });
  }

  const ratio = naKRatio(totals.sodium_mg, totals.potassium_mg);
  const body: MicrosResponse = {
    dateKey,
    rows,
    naK: { sodium_mg: r1(totals.sodium_mg), potassium_mg: r1(totals.potassium_mg), ratio, good: ratio === null ? null : ratio < 1 },
    fixes,
  };
  res.json(body);
});

analyticsRouter.get('/physique', async (req, res) => {
  const user = currentUser(req);
  const today = todayKey(user);
  const docs = await WeightLog.find({ userId: user._id, dateKey: { $gte: addDays(today, -120) } }).sort({ dateKey: 1 }).lean();
  const points = docs.map((d) => ({ dateKey: d.dateKey, weightKg: d.weightKg, waistCm: d.waistCm ?? null }));
  const pub = toPublicUser(user.toObject());
  const body: PhysiqueResponse = {
    points,
    movingAverage: movingAverage7(points),
    ratePerWeekKg: weeklyRate(points, today),
    latest: points[points.length - 1] ?? null,
    phase: user.phase,
    targets: pub.targets,
  };
  res.json(body);
});
