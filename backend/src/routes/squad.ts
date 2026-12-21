import { Router } from 'express';
import { User } from '../models/User';
import { FoodLogModel } from '../models/FoodLog';
import { HydrationLog } from '../models/HydrationLog';
import { currentUser, requireSquad, requireUser } from '../middleware/squadAuth';
import { parseQuery } from '../middleware/validate';
import { dateQuerySchema } from '../types/schemas';
import type { LeaderboardEntry, LeaderboardResponse } from '../types/api';
import { sumNutrients } from '../types/nutrients';
import { creatineStreak, hydrationTotals, isTrainingDay, todayKey } from '../services/aggregation';
import { dayTargets } from '../services/calculator';
import { cleanNutrients } from '../services/serialize';

export const squadRouter = Router();
squadRouter.use(requireSquad, requireUser);

const pctOf = (v: number | null, t: number) => (v === null || t <= 0 ? 0 : Math.round((v / t) * 100));

squadRouter.get('/leaderboard', async (req, res) => {
  const me = currentUser(req);
  const { date } = parseQuery(dateQuerySchema, req.query);
  const dateKey = date ?? todayKey(me);
  const members = await User.find({ squadCode: req.squadCode });
  const ids = members.map((m) => m._id);
  const [logs, hyd] = await Promise.all([
    FoodLogModel.find({ userId: { $in: ids }, dateKey }, { userId: 1, totals: 1 }).lean(),
    HydrationLog.find({ userId: { $in: ids }, dateKey }, { userId: 1, entries: 1 }).lean(),
  ]);

  const entries: LeaderboardEntry[] = await Promise.all(
    members.map(async (m) => {
      const id = m._id.toString();
      const totals = sumNutrients(logs.filter((l) => l.userId.toString() === id).map((l) => cleanNutrients(l.totals)));
      const water = hydrationTotals(hyd.find((h) => h.userId.toString() === id)?.entries ?? []).water_ml;
      const t = dayTargets(m.targets, isTrainingDay(m, dateKey));
      const proteinPct = pctOf(totals.protein_g, t.protein_g);
      const fiberPct = pctOf(totals.fiber_total_g, t.fiber_g);
      const waterPct = pctOf(water, t.water_ml);
      const { streak } = await creatineStreak(m._id, dateKey);
      const avgHitPct = Math.round((Math.min(proteinPct, 100) + Math.min(fiberPct, 100) + Math.min(waterPct, 100)) / 3);
      return { userId: id, name: m.name, proteinPct, fiberPct, waterPct, creatineStreak: streak, avgHitPct, isMe: id === me._id.toString() };
    }),
  );
  entries.sort((a, b) => b.avgHitPct - a.avgHitPct || b.creatineStreak - a.creatineStreak || a.name.localeCompare(b.name));
  const body: LeaderboardResponse = { dateKey, entries };
  res.json(body);
});
