/**
 * Daily insight: one sentence, generated at most once every 2 hours per user and
 * only when new logs exist since the last one. Generation runs in the background so
 * the summary endpoint stays fast; until then a deterministic sentence is shown.
 */
import type { DaySummary } from '../types/api';
import type { UserDoc } from '../models/User';
import { User } from '../models/User';
import { FoodLogModel } from '../models/FoodLog';
import { HydrationLog } from '../models/HydrationLog';
import { aiConfigured, generateJSON, insightGeminiSchema } from './aiService';
import { aiInsightSchema } from '../types/schemas';

const REFRESH_MS = 2 * 60 * 60 * 1000;
const inFlight = new Set<string>();

const pct = (v: number | null, t: number) => (v === null || t <= 0 ? 0 : Math.round((v / t) * 100));

/** Rule-based fallback insight (also used when AI is unavailable). */
export function deterministicInsight(s: DaySummary): string | null {
  if (s.itemCount === 0 && s.hydration.water_ml === 0) return null;
  const protein = pct(s.totals.protein_g, s.targets.protein_g);
  const fiber = pct(s.totals.fiber_total_g, s.targets.fiber_g);
  const water = pct(s.hydration.water_ml, s.targets.water_ml);
  const kcal = pct(s.totals.calories, s.targets.calories);
  const proteinLeft = Math.max(0, Math.round(s.targets.protein_g - (s.totals.protein_g ?? 0)));
  if (kcal > 110) return `You're at ${kcal}% of calories — keep the rest of today lean and protein-heavy.`;
  if (protein < 60 && proteinLeft > 0) return `Protein is at ${protein}% — ${proteinLeft} g to go; a scoop of whey plus 4 eggs covers ~50 g.`;
  if (fiber < 50) return `Fiber is only ${fiber}% of target — add a katori of rajma/chole or a tbsp of chia.`;
  if (water < 50) return `Hydration is at ${water}% — drink 500 mL now and another with your next meal.`;
  if (protein >= 100 && fiber >= 100) return 'Protein and fiber both hit — solid day, keep calories on target.';
  return `Protein ${protein}%, fiber ${fiber}%, water ${water}% — steady; close the gaps at your next meal.`;
}

/** Fingerprint of the numbers an insight talks about; any log, delete or drink changes it. */
export function insightBasis(s: DaySummary): string {
  const t = s.totals;
  return [s.itemCount, t.calories ?? '-', t.protein_g ?? '-', t.fiber_total_g ?? '-', s.hydration.water_ml].join('|');
}

export function currentInsight(user: UserDoc, summary: DaySummary): string | null {
  const ins = user.insight;
  // The AI sentence quotes numbers, so only show it while the day still matches what it saw.
  // Otherwise the rule-based sentence (always current) shows until the refresh lands.
  if (ins && ins.dateKey === summary.dateKey && ins.basis === insightBasis(summary)) return ins.text;
  return deterministicInsight(summary);
}

async function latestActivity(user: UserDoc, dateKey: string): Promise<Date | null> {
  const [log, hyd] = await Promise.all([
    FoodLogModel.findOne({ userId: user._id, dateKey }, { updatedAt: 1 }).sort({ updatedAt: -1 }).lean(),
    HydrationLog.findOne({ userId: user._id, dateKey }, { updatedAt: 1 }).lean(),
  ]);
  const times = [log?.updatedAt, hyd?.updatedAt].filter((d): d is Date => d instanceof Date);
  return times.length ? new Date(Math.max(...times.map((d) => d.getTime()))) : null;
}

/** Fire-and-forget: refresh the cached insight if the 2-hour / new-logs rule allows. */
export function scheduleInsightRefresh(user: UserDoc, summary: DaySummary): void {
  if (!aiConfigured() || summary.itemCount === 0) return;
  const id = user._id.toString();
  if (inFlight.has(id)) return;
  const prev = user.insight;
  const sameDay = prev?.dateKey === summary.dateKey;
  if (sameDay && prev && Date.now() - new Date(prev.generatedAt).getTime() < REFRESH_MS) return;

  inFlight.add(id);
  void (async () => {
    try {
      const last = await latestActivity(user, summary.dateKey);
      if (!last) return;
      if (sameDay && prev && last.getTime() <= new Date(prev.generatedAt).getTime()) return; // nothing new

      const t = summary.totals;
      const prompt = [
        `Athlete phase: ${user.phase}. Training day: ${summary.isTrainingDay ? 'yes' : 'no'}.`,
        `Targets: ${summary.targets.calories} kcal, protein ${summary.targets.protein_g} g, carbs ${summary.targets.carbs_g} g, fat ${summary.targets.fat_g} g, fiber ${summary.targets.fiber_g} g, water ${summary.targets.water_ml} mL.`,
        `Eaten so far: ${t.calories ?? 'unknown'} kcal, protein ${t.protein_g ?? 'unknown'} g, carbs ${t.carbs_g ?? 'unknown'} g, fat ${t.fat_total_g ?? 'unknown'} g, fiber ${t.fiber_total_g ?? 'unknown'} g (soluble ${t.fiber_soluble_g ?? 'unknown'} g), sodium ${t.sodium_mg ?? 'unknown'} mg, water ${summary.hydration.water_ml} mL, creatine ${summary.hydration.creatine_g} g.`,
        `Meals logged: ${summary.meals.map((m) => `${m.mealType}: ${m.logs.flatMap((l) => l.items.map((i) => i.name)).join(', ')}`).join(' | ')}`,
      ].join('\n');
      const { data } = await generateJSON({
        label: 'insight',
        system:
          'You are KILO, a terse sports-nutrition coach for Indian college athletes. Write ONE actionable sentence (max 25 words) about the single most important gap or win today. Use numbers. Suggest cheap hostel-available foods when relevant. No greetings, no emojis.',
        prompt,
        schema: insightGeminiSchema,
        validator: aiInsightSchema,
        temperature: 0.5,
      });
      await User.updateOne(
        { _id: user._id },
        { $set: { insight: { dateKey: summary.dateKey, text: data.insight, generatedAt: new Date(), basis: insightBasis(summary) } } },
      );
    } catch (err) {
      // eslint-disable-next-line no-console
      console.warn('[insight] refresh failed:', err instanceof Error ? err.message : err);
    } finally {
      inFlight.delete(id);
    }
  })();
}
