/**
 * Idempotent seed: upserts every seed food into FoodCache (never expires).
 * Run: `npm run seed` (compiled) or `npm run seed:dev` (tsx), e.g. via `railway run`.
 */
import { connectDB, disconnectDB } from './config/db';
import { FoodCache } from './models/FoodCache';
import { User } from './models/User';
import { FoodLogModel } from './models/FoodLog';
import { HydrationLog } from './models/HydrationLog';
import { WeightLog } from './models/WeightLog';
import { RecipeModel } from './models/Recipe';
import { MealPlanModel } from './models/MealPlan';
import { ChatMessage } from './models/ChatMessage';
import { SEED_FOODS } from './data/foods';

async function main(): Promise<void> {
  await connectDB();
  // Make sure indexes (incl. the FoodCache TTL index) exist before writing.
  await Promise.all([User, FoodCache, FoodLogModel, HydrationLog, WeightLog, RecipeModel, MealPlanModel, ChatMessage].map((m) => m.syncIndexes()));

  const ops = SEED_FOODS.map((f) => ({
    updateOne: {
      filter: { key: f.key },
      update: {
        $set: {
          key: f.key,
          name: f.name,
          aliases: f.aliases,
          brand: null,
          per100g: f.per100g,
          servingSizes: f.servingSizes,
          prebiotic_score: f.prebiotic_score,
          satiety_index: f.satiety_index,
          glycemic_load: f.glycemic_load,
          nova_group: f.nova_group,
          priceINRPer100g: f.priceINRPer100g,
          source: 'seed' as const,
          expiresAt: null,
        },
      },
      upsert: true,
    },
  }));
  const result = await FoodCache.bulkWrite(ops, { ordered: false });
  const count = await FoodCache.countDocuments({ source: 'seed' });
  // eslint-disable-next-line no-console
  console.log(`[seed] upserted ${result.upsertedCount}, updated ${result.modifiedCount}, seed foods in DB: ${count}`);
  await disconnectDB();
}

main().catch(async (err) => {
  // eslint-disable-next-line no-console
  console.error('[seed] failed:', err);
  await disconnectDB().catch(() => undefined);
  process.exit(1);
});
