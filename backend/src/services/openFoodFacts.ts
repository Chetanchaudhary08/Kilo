/**
 * Food lookup chain: Seed DB → FoodCache → Open Food Facts → cache back (90-day TTL).
 * Open Food Facts reports minerals/vitamins in grams per 100 g; converted here.
 */
import { FoodCache, cacheExpiry, type IFoodCache } from '../models/FoodCache';
import type { FoodSearchResult } from '../types/api';
import { completeNutrients, type Nutrients } from '../types/nutrients';
import { normalizeFoodName } from '../data/foods';
import { cleanNutrients } from './serialize';
import { notFound } from '../middleware/errorHandler';

const OFF_BASE = 'https://world.openfoodfacts.org';
const USER_AGENT = 'KILO-NutritionApp/1.0 (private group app)';
const OFF_TIMEOUT_MS = 7000;

type OffNutriments = Record<string, number | string | undefined>;

interface OffProduct {
  code?: string;
  product_name?: string;
  product_name_en?: string;
  brands?: string;
  nutriments?: OffNutriments;
  serving_quantity?: number | string;
  serving_size?: string;
  nova_group?: number | string;
}

const num = (v: unknown): number | null => {
  const n = typeof v === 'string' ? Number.parseFloat(v) : typeof v === 'number' ? v : NaN;
  return Number.isFinite(n) ? n : null;
};

function offNutrients(nm: OffNutriments = {}): Nutrients {
  const g = (k: string) => num(nm[`${k}_100g`]);
  const times = (v: number | null, f: number) => (v === null ? null : v * f);
  let kcal = g('energy-kcal');
  if (kcal === null) {
    const kj = g('energy-kj') ?? g('energy');
    kcal = kj === null ? null : kj / 4.184;
  }
  let sodium = times(g('sodium'), 1000);
  if (sodium === null) {
    const salt = g('salt');
    sodium = salt === null ? null : salt * 400; // salt (g) × 0.4 → sodium g → ×1000 mg
  }
  return completeNutrients({
    calories: kcal,
    protein_g: g('proteins'),
    carbs_g: g('carbohydrates'),
    sugar_g: g('sugars'),
    added_sugar_g: g('added-sugars'),
    starch_g: g('starch'),
    fat_total_g: g('fat'),
    fat_saturated_g: g('saturated-fat'),
    fat_monounsaturated_g: g('monounsaturated-fat'),
    fat_polyunsaturated_g: g('polyunsaturated-fat'),
    fat_trans_g: g('trans-fat'),
    fiber_total_g: g('fiber'),
    fiber_soluble_g: g('soluble-fiber'),
    fiber_insoluble_g: g('insoluble-fiber'),
    iron_mg: times(g('iron'), 1000),
    calcium_mg: times(g('calcium'), 1000),
    magnesium_mg: times(g('magnesium'), 1000),
    potassium_mg: times(g('potassium'), 1000),
    sodium_mg: sodium,
    zinc_mg: times(g('zinc'), 1000),
    vitamin_a_mcg: times(g('vitamin-a'), 1e6),
    vitamin_c_mg: times(g('vitamin-c'), 1000),
    vitamin_d_iu: times(g('vitamin-d'), 1e6 * 40),
    vitamin_b12_mcg: times(g('vitamin-b12'), 1e6),
    folate_mcg: times(g('vitamin-b9') ?? g('folates'), 1e6),
  });
}

async function offFetch<T>(path: string, timeoutMs = OFF_TIMEOUT_MS): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${OFF_BASE}${path}`, { signal: controller.signal, headers: { 'User-Agent': USER_AGENT } });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function productToCache(p: OffProduct): Omit<IFoodCache, 'createdAt' | 'updatedAt'> | null {
  const name = (p.product_name_en || p.product_name || '').trim();
  if (!p.code || !name) return null;
  const per100g = offNutrients(p.nutriments);
  if (per100g.calories === null && per100g.protein_g === null) return null;
  const servingGrams = num(p.serving_quantity);
  const servingSizes = [{ label: '100 g', grams: 100 }];
  if (servingGrams && servingGrams > 0 && servingGrams !== 100) {
    servingSizes.unshift({ label: p.serving_size ? `1 serving (${p.serving_size})` : '1 serving', grams: servingGrams });
  }
  const nova = num(p.nova_group);
  return {
    key: `barcode:${p.code}`,
    name,
    aliases: [normalizeFoodName(name)],
    brand: p.brands?.split(',')[0]?.trim() || null,
    per100g,
    servingSizes,
    prebiotic_score: null,
    satiety_index: null,
    glycemic_load: null,
    nova_group: nova !== null && nova >= 1 && nova <= 4 ? nova : null,
    priceINRPer100g: null,
    source: 'off',
    expiresAt: cacheExpiry(),
  };
}

export function toSearchResult(d: Pick<IFoodCache, 'key' | 'name' | 'brand' | 'per100g' | 'servingSizes' | 'source' | 'prebiotic_score' | 'satiety_index' | 'glycemic_load' | 'nova_group'>): FoodSearchResult {
  return {
    key: d.key,
    name: d.name,
    brand: d.brand ?? null,
    per100g: cleanNutrients(d.per100g),
    servingSizes: (d.servingSizes ?? []).map((s) => ({ label: s.label, grams: s.grams })),
    source: d.source,
    metadata: {
      prebiotic_score: d.prebiotic_score ?? null,
      satiety_index: d.satiety_index ?? null,
      glycemic_load: d.glycemic_load ?? null,
      nova_group: d.nova_group ?? null,
    },
  };
}

async function cacheProducts(products: OffProduct[]): Promise<FoodSearchResult[]> {
  const docs = products.map(productToCache).filter((d): d is NonNullable<typeof d> => d !== null);
  await Promise.all(
    docs.map((d) => FoodCache.updateOne({ key: d.key }, { $set: d }, { upsert: true }).catch(() => undefined)),
  );
  return docs.map(toSearchResult);
}

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Text search: DB (seed + cache) first; Open Food Facts only when the DB has fewer than 5 hits. */
export async function searchFoods(q: string): Promise<FoodSearchResult[]> {
  const norm = normalizeFoodName(q);
  const re = new RegExp(escapeRegex(norm || q.trim()), 'i');
  const match = { $or: [{ name: re }, { aliases: re }, { key: re }] };
  // Seed foods are queried separately so cached Open Food Facts products can never crowd them out.
  const [seed, cached] = await Promise.all([
    FoodCache.find({ ...match, source: 'seed' }).limit(25).lean(),
    FoodCache.find({ ...match, source: { $ne: 'seed' } }).limit(25).lean(),
  ]);
  const local = [...seed, ...cached];
  local.sort((a, b) => {
    const rank = (d: typeof a) => (d.source === 'seed' ? 0 : 1) + (normalizeFoodName(d.name).startsWith(norm) ? 0 : 0.5);
    return rank(a) - rank(b) || a.name.length - b.name.length;
  });
  const results = local.map(toSearchResult);

  if (results.length < 5) {
    // Both lookups share one budget so the whole search stays under the app's 10 s timeout.
    const deadline = Date.now() + 8000;
    const search = async (extra: Record<string, string>) => {
      const timeLeft = deadline - Date.now();
      if (timeLeft < 1500) return;
      const params = new URLSearchParams({
        search_terms: q,
        search_simple: '1',
        action: 'process',
        json: '1',
        page_size: '12',
        fields: 'code,product_name,product_name_en,brands,nutriments,serving_quantity,serving_size,nova_group',
        ...extra,
      });
      const data = await offFetch<{ products?: OffProduct[] }>(`/cgi/search.pl?${params.toString()}`, Math.min(OFF_TIMEOUT_MS, timeLeft));
      if (!data?.products?.length) return;
      const fromOff = await cacheProducts(data.products);
      const seen = new Set(results.map((r) => r.key));
      for (const r of fromOff) if (!seen.has(r.key)) results.push(r);
    };
    // Products sold in India first (Amul, MuscleBlaze, Haldiram's…); worldwide only to fill up.
    await search({ tagtype_0: 'countries', tag_contains_0: 'contains', tag_0: 'india' });
    if (results.length < 8) await search({});
  }
  // The same product is often listed under several barcodes; show it once.
  const seenNames = new Set<string>();
  return results
    .filter((r) => {
      const id = `${r.name.trim().toLowerCase()}|${(r.brand ?? '').trim().toLowerCase()}`;
      if (seenNames.has(id)) return false;
      seenNames.add(id);
      return true;
    })
    .slice(0, 25);
}

export async function lookupBarcode(code: string): Promise<FoodSearchResult> {
  const clean = code.replace(/\D/g, '');
  if (clean.length < 6) throw notFound('Barcode');
  const key = `barcode:${clean}`;
  const cached = await FoodCache.findOne({ key }).lean();
  if (cached) return toSearchResult(cached);

  const data = await offFetch<{ status?: number; product?: OffProduct }>(
    `/api/v2/product/${clean}.json?fields=code,product_name,product_name_en,brands,nutriments,serving_quantity,serving_size,nova_group`,
  );
  if (!data || data.status !== 1 || !data.product) throw notFound('Product for this barcode');
  const [result] = await cacheProducts([{ ...data.product, code: data.product.code ?? clean }]);
  if (!result) throw notFound('Nutrition data for this barcode');
  return result;
}
