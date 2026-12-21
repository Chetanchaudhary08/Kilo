/**
 * Seed food database — values per 100 g (edible portion, as eaten unless noted).
 * Sources: USDA FoodData Central (SR Legacy / Foundation) and IFCT 2017 (NIN, India);
 * composite Indian dishes (dal tadka, rajma, chole, sambar, poha, upma, thali) are
 * recipe-weighted estimates from IFCT ingredients + typical hostel/mess recipes.
 * Fields the references don't report are left undefined → stored as null ("unknown").
 * Soluble/insoluble fiber split comes from published fiber-fraction tables where available.
 * priceINRPer100g = rough Indian retail / mess price (2025), used for planner budgets only.
 */
import { completeNutrients, type Nutrients } from '../types/nutrients';

type Short = Partial<{
  kcal: number; p: number; c: number; sug: number; asug: number; st: number;
  f: number; sf: number; mf: number; pf: number; tf: number;
  fib: number; sol: number; ins: number;
  fe: number; ca: number; mg: number; k: number; na: number; zn: number;
  va: number; vc: number; vd: number; b12: number; fol: number;
}>;

export type Diet = 'veg' | 'egg' | 'nonveg';

export interface SeedFood {
  key: string;
  name: string;
  aliases: string[];
  per100g: Nutrients;
  servingSizes: { label: string; grams: number }[];
  prebiotic_score: number | null;
  satiety_index: number | null;
  /** glycemic load per 100 g */
  glycemic_load: number | null;
  nova_group: number;
  priceINRPer100g: number;
  diet: Diet;
  /** For grocery lists: count pieces instead of grams. */
  groceryUnit?: { unit: string; grams: number };
  /** Pure supplement/condiment — excluded from meal-plan templates and micro fixes. */
  supplement?: boolean;
}

function nut(s: Short): Nutrients {
  return completeNutrients({
    calories: s.kcal,
    protein_g: s.p,
    carbs_g: s.c,
    sugar_g: s.sug,
    added_sugar_g: s.asug,
    starch_g: s.st,
    fat_total_g: s.f,
    fat_saturated_g: s.sf,
    fat_monounsaturated_g: s.mf,
    fat_polyunsaturated_g: s.pf,
    fat_trans_g: s.tf,
    fiber_total_g: s.fib,
    fiber_soluble_g: s.sol,
    fiber_insoluble_g: s.ins,
    iron_mg: s.fe,
    calcium_mg: s.ca,
    magnesium_mg: s.mg,
    potassium_mg: s.k,
    sodium_mg: s.na,
    zinc_mg: s.zn,
    vitamin_a_mcg: s.va,
    vitamin_c_mg: s.vc,
    vitamin_d_iu: s.vd,
    vitamin_b12_mcg: s.b12,
    folate_mcg: s.fol,
  });
}

type Def = [
  key: string,
  name: string,
  aliases: string[],
  values: Short,
  servings: [string, number][],
  meta: { pre: number | null; sat: number | null; gl: number | null; nova: number; price: number; diet: Diet; unit?: [string, number]; supplement?: boolean },
];

const DEFS: Def[] = [
  // ── Eggs & meat & fish ────────────────────────────────────────────
  ['boiled_egg', 'Boiled egg', ['egg', 'eggs', 'hard boiled egg', 'anda', 'boiled eggs'],
    { kcal: 155, p: 12.6, c: 1.1, sug: 1.1, asug: 0, f: 10.6, sf: 3.3, mf: 4.1, pf: 1.4, tf: 0, fib: 0, sol: 0, ins: 0, fe: 1.19, ca: 50, mg: 10, k: 126, na: 124, zn: 1.05, va: 149, vc: 0, vd: 87, b12: 1.11, fol: 44 },
    [['1 large egg', 50], ['4 eggs', 200]], { pre: 1, sat: 8, gl: 0, nova: 1, price: 14, diet: 'egg', unit: ['eggs', 50] }],
  ['omelette', 'Omelette', ['egg omelette', 'masala omelette', 'omlet', 'omelet'],
    { kcal: 154, p: 10.6, c: 0.6, sug: 0.4, f: 11.7, sf: 3.3, mf: 4.5, pf: 2.0, fib: 0, sol: 0, ins: 0, fe: 1.48, ca: 48, mg: 11, k: 117, na: 155, zn: 0.9, va: 160, vc: 0, vd: 75, b12: 0.9, fol: 39 },
    [['2-egg omelette', 120], ['3-egg omelette', 180]], { pre: 1, sat: 7, gl: 0, nova: 1, price: 16, diet: 'egg' }],
  ['egg_whites', 'Egg whites', ['egg white', 'whites'],
    { kcal: 52, p: 10.9, c: 0.7, sug: 0.7, asug: 0, f: 0.2, sf: 0, fib: 0, sol: 0, ins: 0, fe: 0.08, ca: 7, mg: 11, k: 163, na: 166, zn: 0.03, va: 0, vc: 0, vd: 0, b12: 0.09, fol: 4 },
    [['1 egg white', 33], ['6 egg whites', 198]], { pre: 1, sat: 7, gl: 0, nova: 1, price: 20, diet: 'egg', unit: ['eggs', 33] }],
  ['chicken_breast_raw', 'Chicken breast (raw)', ['raw chicken breast', 'chicken breast uncooked'],
    { kcal: 120, p: 22.5, c: 0, sug: 0, f: 2.6, sf: 0.56, mf: 0.69, pf: 0.39, tf: 0.01, fib: 0, sol: 0, ins: 0, fe: 0.37, ca: 5, mg: 28, k: 334, na: 45, zn: 0.68, va: 9, vc: 0, vd: 4, b12: 0.21, fol: 4 },
    [['100 g raw', 100], ['200 g raw', 200]], { pre: 1, sat: 8, gl: 0, nova: 1, price: 26, diet: 'nonveg' }],
  ['chicken_breast_cooked', 'Chicken breast (cooked)', ['chicken breast', 'grilled chicken', 'boiled chicken', 'chicken', 'tandoori chicken breast'],
    { kcal: 165, p: 31, c: 0, sug: 0, f: 3.6, sf: 1.01, mf: 1.24, pf: 0.77, tf: 0.04, fib: 0, sol: 0, ins: 0, fe: 1.04, ca: 15, mg: 29, k: 256, na: 74, zn: 1.0, va: 6, vc: 0, vd: 4, b12: 0.34, fol: 4 },
    [['1 breast piece', 120], ['150 g', 150]], { pre: 1, sat: 9, gl: 0, nova: 1, price: 36, diet: 'nonveg' }],
  ['chicken_thigh', 'Chicken thigh (cooked, skinless)', ['chicken thigh', 'chicken leg'],
    { kcal: 209, p: 26, c: 0, sug: 0, f: 10.9, sf: 3.0, mf: 4.5, pf: 2.4, tf: 0.1, fib: 0, sol: 0, ins: 0, fe: 1.3, ca: 11, mg: 23, k: 269, na: 95, zn: 2.4, va: 18, vc: 0, vd: 8, b12: 0.35, fol: 8 },
    [['1 thigh', 100], ['2 thighs', 200]], { pre: 1, sat: 8, gl: 0, nova: 1, price: 30, diet: 'nonveg' }],
  ['fish_rohu', 'Fish (rohu, cooked)', ['rohu', 'fish', 'fish curry', 'rohu fish'],
    { kcal: 111, p: 19.7, c: 0, sug: 0, f: 3.4, sf: 0.9, mf: 1.1, pf: 0.9, fib: 0, sol: 0, ins: 0, fe: 1.1, ca: 120, mg: 28, k: 300, na: 60, zn: 0.9 },
    [['1 piece', 100], ['2 pieces', 200]], { pre: 1, sat: 8, gl: 0, nova: 1, price: 30, diet: 'nonveg' }],

  // ── Supplements ──────────────────────────────────────────────────
  ['whey_isolate', 'Whey protein isolate', ['whey isolate', 'iso whey', 'isolate'],
    { kcal: 370, p: 88, c: 3, sug: 1.5, f: 1, sf: 0.5, fib: 0, sol: 0, ins: 0, ca: 500, mg: 80, k: 500, na: 200 },
    [['1 scoop', 30], ['2 scoops', 60]], { pre: 1, sat: 6, gl: 1, nova: 4, price: 350, diet: 'veg', supplement: true }],
  ['whey_concentrate', 'Whey protein concentrate', ['whey', 'whey protein', 'protein shake', 'protein powder', 'scoop whey'],
    { kcal: 400, p: 78, c: 8, sug: 5, f: 6, sf: 3.5, fib: 0, sol: 0, ins: 0, ca: 450, mg: 70, k: 550, na: 180 },
    [['1 scoop', 32], ['2 scoops', 64]], { pre: 1, sat: 6, gl: 2, nova: 4, price: 250, diet: 'veg', supplement: true }],
  ['creatine', 'Creatine monohydrate', ['creatine monohydrate'],
    { kcal: 0, p: 0, c: 0, sug: 0, asug: 0, f: 0, sf: 0, fib: 0, sol: 0, ins: 0, na: 0 },
    [['1 serving', 5]], { pre: null, sat: null, gl: 0, nova: 4, price: 480, diet: 'veg', supplement: true }],

  // ── Grains & breakfast ──────────────────────────────────────────
  ['oats', 'Oats (dry)', ['rolled oats', 'oatmeal', 'porridge oats', 'oats'],
    { kcal: 389, p: 16.9, c: 66.3, sug: 1, asug: 0, st: 55, f: 6.9, sf: 1.2, mf: 2.2, pf: 2.5, tf: 0, fib: 10.6, sol: 4.0, ins: 6.6, fe: 4.72, ca: 54, mg: 177, k: 429, na: 2, zn: 3.97, va: 0, vc: 0, vd: 0, b12: 0, fol: 56 },
    [['40 g (½ cup)', 40], ['60 g', 60]], { pre: 8, sat: 8, gl: 30, nova: 1, price: 18, diet: 'veg' }],
  ['white_rice', 'White rice (cooked)', ['rice', 'steamed rice', 'chawal', 'plain rice'],
    { kcal: 130, p: 2.7, c: 28.2, sug: 0.05, asug: 0, st: 27.6, f: 0.3, sf: 0.08, mf: 0.09, pf: 0.08, fib: 0.4, sol: 0.1, ins: 0.3, fe: 0.2, ca: 10, mg: 12, k: 35, na: 1, zn: 0.49, va: 0, vc: 0, vd: 0, b12: 0, fol: 3 },
    [['1 katori', 150], ['1 plate', 250]], { pre: 2, sat: 4, gl: 20, nova: 1, price: 2.5, diet: 'veg' }],
  ['brown_rice', 'Brown rice (cooked)', ['brown rice'],
    { kcal: 123, p: 2.7, c: 25.6, sug: 0.2, asug: 0, f: 1.0, sf: 0.26, mf: 0.34, pf: 0.36, fib: 1.6, sol: 0.3, ins: 1.3, fe: 0.56, ca: 3, mg: 39, k: 86, na: 4, zn: 0.71, va: 0, vc: 0, vd: 0, b12: 0, fol: 9 },
    [['1 katori', 150], ['1 plate', 250]], { pre: 4, sat: 5, gl: 16, nova: 1, price: 4, diet: 'veg' }],
  ['poha', 'Poha', ['kanda poha', 'flattened rice', 'aval'],
    { kcal: 158, p: 3.0, c: 28, sug: 1.5, f: 4, sf: 0.6, fib: 1.2, sol: 0.3, ins: 0.9, fe: 2.6, ca: 10, mg: 15, k: 80, na: 300, vc: 2 },
    [['1 plate', 200]], { pre: 3, sat: 5, gl: 18, nova: 2, price: 4, diet: 'veg' }],
  ['upma', 'Upma', ['rava upma', 'suji upma'],
    { kcal: 145, p: 3.5, c: 21, sug: 1, f: 5, sf: 1.0, fib: 1.5, sol: 0.4, ins: 1.1, fe: 1.0, ca: 15, mg: 18, k: 90, na: 320 },
    [['1 plate', 200]], { pre: 3, sat: 5, gl: 14, nova: 2, price: 4, diet: 'veg' }],
  ['idli', 'Idli', ['idly', 'idlis'],
    { kcal: 130, p: 4.5, c: 27, sug: 0.5, f: 0.6, sf: 0.1, fib: 1.5, sol: 0.4, ins: 1.1, fe: 0.8, ca: 15, mg: 20, k: 60, na: 240 },
    [['1 idli', 40], ['3 idlis', 120]], { pre: 4, sat: 5, gl: 18, nova: 2, price: 8, diet: 'veg', unit: ['idlis', 40] }],
  ['dosa', 'Dosa (plain)', ['plain dosa', 'sada dosa'],
    { kcal: 168, p: 3.9, c: 29, sug: 0.5, f: 3.7, sf: 0.6, fib: 1.2, sol: 0.3, ins: 0.9, fe: 0.9, ca: 12, mg: 20, k: 80, na: 250 },
    [['1 dosa', 90]], { pre: 4, sat: 4, gl: 20, nova: 2, price: 15, diet: 'veg' }],
  ['roti', 'Roti (whole wheat)', ['chapati', 'phulka', 'chapatti', 'rotis', 'chapatis'],
    { kcal: 297, p: 9.8, c: 55.0, sug: 1.7, asug: 0, f: 3.7, sf: 0.7, mf: 0.6, pf: 1.4, fib: 4.9, sol: 1.0, ins: 3.9, fe: 3.0, ca: 30, mg: 80, k: 220, na: 10, zn: 1.8, va: 0, vc: 0, vd: 0, b12: 0, fol: 30 },
    [['1 roti', 40], ['2 rotis', 80], ['4 rotis', 160]], { pre: 5, sat: 6, gl: 33, nova: 1, price: 8, diet: 'veg', unit: ['rotis', 40] }],
  ['paratha', 'Paratha (plain, with ghee)', ['parantha', 'aloo paratha', 'lachha paratha'],
    { kcal: 326, p: 6.4, c: 45, sug: 1.5, f: 13, sf: 5, mf: 4, pf: 2, fib: 4, sol: 0.8, ins: 3.2, fe: 2.0, ca: 25, mg: 50, k: 150, na: 300 },
    [['1 paratha', 80], ['2 parathas', 160]], { pre: 4, sat: 6, gl: 27, nova: 2, price: 12, diet: 'veg' }],
  ['white_bread', 'White bread', ['bread', 'sandwich bread', 'white bread slice'],
    { kcal: 266, p: 8.9, c: 49.4, sug: 5.3, asug: 4, f: 3.3, sf: 0.7, mf: 0.6, pf: 1.4, fib: 2.7, sol: 0.9, ins: 1.8, fe: 1.5, ca: 50, mg: 23, k: 120, na: 490, zn: 0.7, fol: 30 },
    [['1 slice', 25], ['2 slices', 50]], { pre: 2, sat: 3, gl: 33, nova: 4, price: 9, diet: 'veg' }],
  ['brown_bread', 'Brown bread', ['whole wheat bread', 'atta bread', 'multigrain bread'],
    { kcal: 247, p: 13, c: 41, sug: 6, asug: 4, f: 3.4, sf: 0.7, fib: 6.8, sol: 1.2, ins: 5.6, fe: 2.5, ca: 60, mg: 75, k: 250, na: 450, zn: 1.8, fol: 42 },
    [['1 slice', 28], ['2 slices', 56]], { pre: 4, sat: 5, gl: 20, nova: 4, price: 12, diet: 'veg' }],
  ['sourdough', 'Sourdough bread', ['sourdough'],
    { kcal: 272, p: 10.7, c: 51.9, sug: 2, f: 2.4, sf: 0.5, fib: 2.2, sol: 0.7, ins: 1.5, fe: 1.5, ca: 43, mg: 26, k: 117, na: 600 },
    [['1 slice', 50]], { pre: 4, sat: 5, gl: 28, nova: 3, price: 30, diet: 'veg' }],
  ['maggi', 'Maggi instant noodles (as sold)', ['maggi', 'instant noodles', 'noodles', 'maggie'],
    { kcal: 427, p: 8.5, c: 62.4, sug: 1.8, f: 15.8, sf: 7.2, tf: 0.1, fib: 2.0, na: 1230 },
    [['1 packet (70 g)', 70], ['2 packets', 140]], { pre: 1, sat: 2, gl: 40, nova: 4, price: 20, diet: 'veg' }],

  // ── Dals, legumes, soy ─────────────────────────────────────────────
  ['dal_tadka', 'Dal tadka', ['dal', 'daal', 'toor dal', 'yellow dal', 'dal fry', 'moong dal'],
    { kcal: 115, p: 6, c: 14, sug: 1, f: 4, sf: 1.2, fib: 3, sol: 0.8, ins: 2.2, fe: 1.6, ca: 25, mg: 30, k: 260, na: 330, zn: 0.8, fol: 60 },
    [['1 katori', 150]], { pre: 6, sat: 6, gl: 5, nova: 2, price: 6, diet: 'veg' }],
  ['rajma', 'Rajma curry', ['rajma', 'kidney beans', 'rajma masala'],
    { kcal: 140, p: 6, c: 18, sug: 1, f: 4.5, sf: 0.8, fib: 5.5, sol: 1.6, ins: 3.9, fe: 2.0, ca: 40, mg: 40, k: 350, na: 300, zn: 0.9, fol: 90 },
    [['1 katori', 150]], { pre: 8, sat: 7, gl: 5, nova: 2, price: 8, diet: 'veg' }],
  ['chole', 'Chole (chickpea curry)', ['chana masala', 'chole', 'chickpeas', 'chana'],
    { kcal: 160, p: 6.8, c: 21, sug: 2, f: 5.5, sf: 0.9, fib: 6, sol: 1.3, ins: 4.7, fe: 2.2, ca: 45, mg: 40, k: 270, na: 330, zn: 1.2, fol: 120 },
    [['1 katori', 150]], { pre: 8, sat: 7, gl: 6, nova: 2, price: 8, diet: 'veg' }],
  ['kala_chana', 'Kala chana (boiled)', ['black chickpeas', 'boiled chana', 'kala chana'],
    { kcal: 164, p: 8.9, c: 27.4, sug: 4.8, f: 2.6, sf: 0.27, mf: 0.58, pf: 1.16, fib: 7.6, sol: 1.5, ins: 6.1, fe: 2.89, ca: 49, mg: 48, k: 291, na: 7, zn: 1.53, va: 1, vc: 1.3, fol: 172 },
    [['1 katori', 150]], { pre: 8, sat: 8, gl: 6, nova: 1, price: 6, diet: 'veg' }],
  ['sambar', 'Sambar', ['sambhar'],
    { kcal: 65, p: 3, c: 9, sug: 2, f: 2, sf: 0.4, fib: 2.5, sol: 0.7, ins: 1.8, fe: 1.0, ca: 30, mg: 20, k: 200, na: 300, vc: 5 },
    [['1 katori', 150]], { pre: 6, sat: 5, gl: 3, nova: 2, price: 4, diet: 'veg' }],
  ['moong_sprouts', 'Moong sprouts', ['sprouts', 'mung bean sprouts', 'sprouted moong'],
    { kcal: 30, p: 3.0, c: 5.9, sug: 4.1, asug: 0, f: 0.2, sf: 0.05, fib: 1.8, sol: 0.4, ins: 1.4, fe: 0.91, ca: 13, mg: 21, k: 149, na: 6, zn: 0.41, va: 1, vc: 13.2, vd: 0, b12: 0, fol: 61 },
    [['1 katori', 100]], { pre: 7, sat: 6, gl: 1, nova: 1, price: 8, diet: 'veg' }],
  ['soy_chunks', 'Soy chunks (dry)', ['soya chunks', 'meal maker', 'nutrela', 'soya'],
    { kcal: 345, p: 52, c: 33, sug: 3, f: 0.5, sf: 0.1, fib: 13, sol: 3, ins: 10, fe: 10, ca: 350, mg: 290, k: 2400, na: 5, zn: 4.5, fol: 300 },
    [['30 g dry', 30], ['50 g dry', 50]], { pre: 6, sat: 8, gl: 3, nova: 2, price: 22, diet: 'veg' }],
  ['tofu', 'Tofu (firm)', ['tofu', 'bean curd'],
    { kcal: 144, p: 17.3, c: 2.8, sug: 0.6, f: 8.7, sf: 1.26, mf: 1.93, pf: 4.92, fib: 2.3, sol: 0.5, ins: 1.8, fe: 2.66, ca: 683, mg: 58, k: 237, na: 14, zn: 1.57, va: 0, vc: 0.2, vd: 0, b12: 0, fol: 29 },
    [['100 g', 100], ['200 g block', 200]], { pre: 3, sat: 7, gl: 0, nova: 2, price: 30, diet: 'veg' }],

  // ── Dairy ────────────────────────────────────────────────────────
  ['paneer', 'Paneer', ['cottage cheese', 'paneer bhurji', 'paneer tikka'],
    { kcal: 265, p: 18.3, c: 1.2, sug: 1.2, asug: 0, f: 20.8, sf: 13, mf: 6, pf: 0.7, fib: 0, sol: 0, ins: 0, fe: 0.2, ca: 480, mg: 20, k: 100, na: 18, zn: 2.7, va: 200, vc: 0, vd: 15, b12: 0.8, fol: 10 },
    [['100 g', 100], ['50 g', 50]], { pre: 1, sat: 7, gl: 0, nova: 1, price: 40, diet: 'veg' }],
  ['curd', 'Curd (dahi)', ['dahi', 'yogurt', 'plain yogurt', 'raita'],
    { kcal: 61, p: 3.5, c: 4.7, sug: 4.7, asug: 0, f: 3.3, sf: 2.1, mf: 0.9, pf: 0.1, fib: 0, sol: 0, ins: 0, fe: 0.05, ca: 121, mg: 12, k: 155, na: 46, zn: 0.59, va: 27, vc: 0.5, vd: 2, b12: 0.37, fol: 7 },
    [['1 katori', 150]], { pre: 3, sat: 5, gl: 1, nova: 1, price: 6, diet: 'veg' }],
  ['greek_yogurt', 'Greek yogurt (plain, nonfat)', ['greek yogurt', 'hung curd'],
    { kcal: 59, p: 10.2, c: 3.6, sug: 3.2, asug: 0, f: 0.4, sf: 0.12, fib: 0, sol: 0, ins: 0, fe: 0.07, ca: 110, mg: 11, k: 141, na: 36, zn: 0.52, va: 1, vc: 0, vd: 0, b12: 0.75, fol: 7 },
    [['1 cup', 170], ['100 g', 100]], { pre: 3, sat: 7, gl: 1, nova: 1, price: 40, diet: 'veg' }],
  ['whole_milk', 'Whole milk', ['milk', 'full cream milk', 'doodh'],
    { kcal: 61, p: 3.2, c: 4.8, sug: 5.0, asug: 0, f: 3.3, sf: 1.86, mf: 0.81, pf: 0.2, fib: 0, sol: 0, ins: 0, fe: 0.03, ca: 113, mg: 10, k: 132, na: 43, zn: 0.37, va: 46, vc: 0, vd: 40, b12: 0.45, fol: 5 },
    [['1 glass (250 ml)', 258], ['1 cup (200 ml)', 206]], { pre: 1, sat: 4, gl: 1, nova: 1, price: 6.5, diet: 'veg' }],
  ['skim_milk', 'Skim milk', ['toned milk', 'skimmed milk', 'double toned milk'],
    { kcal: 34, p: 3.4, c: 5.0, sug: 5.0, asug: 0, f: 0.1, sf: 0.06, fib: 0, sol: 0, ins: 0, fe: 0.03, ca: 122, mg: 11, k: 156, na: 42, zn: 0.42, va: 61, vc: 0, vd: 47, b12: 0.5, fol: 5 },
    [['1 glass (250 ml)', 258]], { pre: 1, sat: 4, gl: 1, nova: 1, price: 5, diet: 'veg' }],

  // ── Fruit ──────────────────────────────────────────────────────────
  ['banana', 'Banana', ['kela', 'bananas'],
    { kcal: 89, p: 1.1, c: 22.8, sug: 12.2, asug: 0, st: 5.4, f: 0.3, sf: 0.11, mf: 0.03, pf: 0.07, fib: 2.6, sol: 0.7, ins: 1.9, fe: 0.26, ca: 5, mg: 27, k: 358, na: 1, zn: 0.15, va: 3, vc: 8.7, vd: 0, b12: 0, fol: 20 },
    [['1 medium', 118], ['1 small', 100]], { pre: 7, sat: 5, gl: 11, nova: 1, price: 5, diet: 'veg', unit: ['pcs', 118] }],
  ['apple', 'Apple', ['seb', 'apples'],
    { kcal: 52, p: 0.26, c: 13.8, sug: 10.4, asug: 0, f: 0.17, sf: 0.03, fib: 2.4, sol: 0.6, ins: 1.8, fe: 0.12, ca: 6, mg: 5, k: 107, na: 1, zn: 0.04, va: 3, vc: 4.6, vd: 0, b12: 0, fol: 3 },
    [['1 medium', 182]], { pre: 6, sat: 6, gl: 6, nova: 1, price: 18, diet: 'veg', unit: ['pcs', 182] }],
  ['orange', 'Orange', ['santra', 'oranges', 'kinnow'],
    { kcal: 47, p: 0.94, c: 11.8, sug: 9.4, asug: 0, f: 0.12, sf: 0.02, fib: 2.4, sol: 1.4, ins: 1.0, fe: 0.1, ca: 40, mg: 10, k: 181, na: 0, zn: 0.07, va: 11, vc: 53.2, vd: 0, b12: 0, fol: 30 },
    [['1 medium', 130]], { pre: 5, sat: 6, gl: 5, nova: 1, price: 10, diet: 'veg', unit: ['pcs', 130] }],
  ['papaya', 'Papaya', ['papita'],
    { kcal: 43, p: 0.47, c: 10.8, sug: 7.8, asug: 0, f: 0.26, sf: 0.08, fib: 1.7, sol: 0.7, ins: 1.0, fe: 0.25, ca: 20, mg: 21, k: 182, na: 8, zn: 0.08, va: 47, vc: 60.9, vd: 0, b12: 0, fol: 37 },
    [['1 cup', 145]], { pre: 5, sat: 5, gl: 6, nova: 1, price: 5, diet: 'veg' }],
  ['mango', 'Mango', ['aam', 'mangoes'],
    { kcal: 60, p: 0.82, c: 15, sug: 13.7, asug: 0, f: 0.38, sf: 0.09, fib: 1.6, sol: 0.7, ins: 0.9, fe: 0.16, ca: 11, mg: 10, k: 168, na: 1, zn: 0.09, va: 54, vc: 36.4, vd: 0, b12: 0, fol: 43 },
    [['1 cup sliced', 165], ['1 whole', 200]], { pre: 4, sat: 4, gl: 8, nova: 1, price: 10, diet: 'veg' }],
  ['dates', 'Dates (dried)', ['khajoor', 'dates', 'medjool'],
    { kcal: 282, p: 2.45, c: 75, sug: 63.4, asug: 0, f: 0.39, sf: 0.03, fib: 8, sol: 1.3, ins: 6.7, fe: 1.02, ca: 39, mg: 43, k: 656, na: 2, zn: 0.29, va: 0, vc: 0.4, vd: 0, b12: 0, fol: 19 },
    [['1 date', 10], ['3 dates', 30]], { pre: 6, sat: 4, gl: 42, nova: 1, price: 30, diet: 'veg' }],

  // ── Vegetables ────────────────────────────────────────────────────
  ['broccoli', 'Broccoli', ['brocolli'],
    { kcal: 34, p: 2.8, c: 6.6, sug: 1.7, asug: 0, f: 0.37, sf: 0.04, fib: 2.6, sol: 1.0, ins: 1.6, fe: 0.73, ca: 47, mg: 21, k: 316, na: 33, zn: 0.41, va: 31, vc: 89.2, vd: 0, b12: 0, fol: 63 },
    [['1 cup chopped', 91], ['100 g', 100]], { pre: 6, sat: 6, gl: 1, nova: 1, price: 20, diet: 'veg' }],
  ['spinach', 'Spinach', ['palak', 'palak sabzi'],
    { kcal: 23, p: 2.9, c: 3.6, sug: 0.4, asug: 0, f: 0.39, sf: 0.06, fib: 2.2, sol: 0.5, ins: 1.7, fe: 2.71, ca: 99, mg: 79, k: 558, na: 79, zn: 0.53, va: 469, vc: 28.1, vd: 0, b12: 0, fol: 194 },
    [['1 cup raw', 30], ['1 katori cooked', 150]], { pre: 5, sat: 4, gl: 0, nova: 1, price: 6, diet: 'veg' }],
  ['cucumber', 'Cucumber', ['kheera', 'salad cucumber'],
    { kcal: 15, p: 0.65, c: 3.6, sug: 1.7, asug: 0, f: 0.11, sf: 0.04, fib: 0.5, sol: 0.1, ins: 0.4, fe: 0.28, ca: 16, mg: 13, k: 147, na: 2, zn: 0.2, va: 5, vc: 2.8, vd: 0, b12: 0, fol: 7 },
    [['1 medium', 200], ['1 cup sliced', 104]], { pre: 2, sat: 4, gl: 1, nova: 1, price: 4, diet: 'veg' }],
  ['tomato', 'Tomato', ['tamatar', 'tomatoes'],
    { kcal: 18, p: 0.88, c: 3.9, sug: 2.6, asug: 0, f: 0.2, sf: 0.03, fib: 1.2, sol: 0.2, ins: 1.0, fe: 0.27, ca: 10, mg: 11, k: 237, na: 5, zn: 0.17, va: 42, vc: 13.7, vd: 0, b12: 0, fol: 15 },
    [['1 medium', 123]], { pre: 3, sat: 3, gl: 1, nova: 1, price: 3, diet: 'veg' }],
  ['onion', 'Onion', ['pyaz', 'onions'],
    { kcal: 40, p: 1.1, c: 9.3, sug: 4.2, asug: 0, f: 0.1, sf: 0.04, fib: 1.7, sol: 0.6, ins: 1.1, fe: 0.21, ca: 23, mg: 10, k: 146, na: 4, zn: 0.17, va: 0, vc: 7.4, vd: 0, b12: 0, fol: 19 },
    [['1 medium', 110]], { pre: 8, sat: 3, gl: 3, nova: 1, price: 3.5, diet: 'veg' }],
  ['carrot', 'Carrot', ['gajar', 'carrots'],
    { kcal: 41, p: 0.93, c: 9.6, sug: 4.7, asug: 0, f: 0.24, sf: 0.04, fib: 2.8, sol: 1.1, ins: 1.7, fe: 0.3, ca: 33, mg: 12, k: 320, na: 69, zn: 0.24, va: 835, vc: 5.9, vd: 0, b12: 0, fol: 19 },
    [['1 medium', 61]], { pre: 5, sat: 4, gl: 3, nova: 1, price: 4, diet: 'veg' }],
  ['sweet_potato', 'Sweet potato (boiled)', ['shakarkandi', 'sweet potatoes'],
    { kcal: 76, p: 1.37, c: 17.7, sug: 5.7, asug: 0, st: 9.5, f: 0.14, sf: 0.03, fib: 2.5, sol: 0.8, ins: 1.7, fe: 0.72, ca: 27, mg: 18, k: 230, na: 27, zn: 0.2, va: 787, vc: 12.8, vd: 0, b12: 0, fol: 6 },
    [['1 medium', 150]], { pre: 6, sat: 7, gl: 11, nova: 1, price: 5, diet: 'veg' }],
  ['potato', 'Potato (boiled)', ['aloo', 'potatoes', 'boiled potato'],
    { kcal: 87, p: 1.87, c: 20.1, sug: 0.9, asug: 0, st: 17, f: 0.1, sf: 0.03, fib: 1.8, sol: 0.6, ins: 1.2, fe: 0.31, ca: 5, mg: 22, k: 379, na: 4, zn: 0.3, va: 0, vc: 13, vd: 0, b12: 0, fol: 10 },
    [['1 medium', 150]], { pre: 4, sat: 9, gl: 15, nova: 1, price: 3, diet: 'veg' }],

  // ── Nuts & seeds ──────────────────────────────────────────────────
  ['peanuts', 'Peanuts', ['groundnuts', 'moongfali', 'roasted peanuts'],
    { kcal: 567, p: 25.8, c: 16.1, sug: 4, asug: 0, f: 49.2, sf: 6.3, mf: 24.4, pf: 15.6, tf: 0, fib: 8.5, sol: 1.9, ins: 6.6, fe: 4.58, ca: 92, mg: 168, k: 705, na: 18, zn: 3.27, va: 0, vc: 0, vd: 0, b12: 0, fol: 240 },
    [['1 handful', 30]], { pre: 5, sat: 6, gl: 2, nova: 1, price: 15, diet: 'veg' }],
  ['peanut_butter', 'Peanut butter', ['pb', 'peanut butter'],
    { kcal: 588, p: 25, c: 20, sug: 9.2, asug: 5, f: 50, sf: 10.3, mf: 24.7, pf: 12.5, tf: 0.1, fib: 6, sol: 1.2, ins: 4.8, fe: 1.9, ca: 43, mg: 154, k: 649, na: 459, zn: 2.5, va: 0, vc: 0, vd: 0, b12: 0, fol: 87 },
    [['1 tbsp', 16], ['2 tbsp', 32]], { pre: 3, sat: 5, gl: 3, nova: 3, price: 35, diet: 'veg' }],
  ['almonds', 'Almonds', ['badam'],
    { kcal: 579, p: 21.2, c: 21.6, sug: 4.4, asug: 0, f: 49.9, sf: 3.8, mf: 31.6, pf: 12.3, tf: 0, fib: 12.5, sol: 1.1, ins: 11.4, fe: 3.71, ca: 269, mg: 270, k: 733, na: 1, zn: 3.12, va: 0, vc: 0, vd: 0, b12: 0, fol: 44 },
    [['10 almonds', 12], ['1 handful', 28]], { pre: 6, sat: 6, gl: 1, nova: 1, price: 90, diet: 'veg' }],
  ['walnuts', 'Walnuts', ['akhrot'],
    { kcal: 654, p: 15.2, c: 13.7, sug: 2.6, asug: 0, f: 65.2, sf: 6.1, mf: 8.9, pf: 47.2, fib: 6.7, sol: 0.8, ins: 5.9, fe: 2.91, ca: 98, mg: 158, k: 441, na: 2, zn: 3.09, va: 1, vc: 1.3, vd: 0, b12: 0, fol: 98 },
    [['5 halves', 10], ['1 handful', 28]], { pre: 5, sat: 6, gl: 1, nova: 1, price: 140, diet: 'veg' }],
  ['pumpkin_seeds', 'Pumpkin seeds', ['pepitas'],
    { kcal: 559, p: 30.2, c: 10.7, sug: 1.4, asug: 0, f: 49, sf: 8.7, mf: 16.2, pf: 21, fib: 6, sol: 1.0, ins: 5.0, fe: 8.82, ca: 46, mg: 592, k: 809, na: 7, zn: 7.81, va: 1, vc: 1.9, vd: 0, b12: 0, fol: 58 },
    [['1 tbsp', 10], ['2 tbsp', 20]], { pre: 4, sat: 6, gl: 1, nova: 1, price: 80, diet: 'veg' }],
  ['chia_seeds', 'Chia seeds', ['chia'],
    { kcal: 486, p: 16.5, c: 42.1, sug: 0, asug: 0, f: 30.7, sf: 3.33, mf: 2.31, pf: 23.7, fib: 34.4, sol: 5.5, ins: 28.9, fe: 7.72, ca: 631, mg: 335, k: 407, na: 16, zn: 4.58, va: 0, vc: 1.6, vd: 0, b12: 0, fol: 49 },
    [['1 tbsp', 12]], { pre: 8, sat: 7, gl: 1, nova: 1, price: 60, diet: 'veg' }],
  ['flax_seeds', 'Flax seeds', ['alsi', 'flaxseed', 'linseed'],
    { kcal: 534, p: 18.3, c: 28.9, sug: 1.6, asug: 0, f: 42.2, sf: 3.66, mf: 7.53, pf: 28.7, fib: 27.3, sol: 8.1, ins: 19.2, fe: 5.73, ca: 255, mg: 392, k: 813, na: 30, zn: 4.34, va: 0, vc: 0.6, vd: 0, b12: 0, fol: 87 },
    [['1 tbsp', 10]], { pre: 8, sat: 7, gl: 1, nova: 1, price: 30, diet: 'veg' }],

  // ── Beverages ─────────────────────────────────────────────────────
  ['black_coffee', 'Black coffee', ['coffee', 'americano', 'espresso'],
    { kcal: 2, p: 0.12, c: 0, sug: 0, asug: 0, f: 0.02, fib: 0, sol: 0, ins: 0, fe: 0.01, ca: 2, mg: 3, k: 49, na: 2, zn: 0.02, va: 0, vc: 0, vd: 0, b12: 0, fol: 2 },
    [['1 cup', 240]], { pre: null, sat: 1, gl: 0, nova: 1, price: 3, diet: 'veg' }],
  ['chai', 'Chai with sugar', ['chai', 'tea', 'masala chai', 'milk tea', 'cutting chai'],
    { kcal: 52, p: 1.5, c: 7.5, sug: 7, asug: 5.5, f: 1.6, sf: 1.0, fib: 0, sol: 0, ins: 0, ca: 55, k: 80, na: 20, b12: 0.2 },
    [['1 cup', 120], ['1 cutting', 75]], { pre: 1, sat: 2, gl: 5, nova: 3, price: 8, diet: 'veg' }],

  // ── Fats, sweeteners ──────────────────────────────────────────────
  ['ghee', 'Ghee', ['desi ghee', 'clarified butter'],
    { kcal: 900, p: 0, c: 0, sug: 0, asug: 0, f: 99.8, sf: 61.9, mf: 28.7, pf: 3.7, tf: 3.0, fib: 0, sol: 0, ins: 0, va: 840 },
    [['1 tsp', 5], ['1 tbsp', 13]], { pre: null, sat: 2, gl: 0, nova: 2, price: 60, diet: 'veg' }],
  ['mustard_oil', 'Mustard oil', ['sarson oil', 'cooking oil', 'oil'],
    { kcal: 884, p: 0, c: 0, sug: 0, f: 100, sf: 11.6, mf: 59.2, pf: 21.2, tf: 0, fib: 0, sol: 0, ins: 0, na: 0 },
    [['1 tsp', 5], ['1 tbsp', 14]], { pre: null, sat: 2, gl: 0, nova: 2, price: 18, diet: 'veg' }],
  ['olive_oil', 'Olive oil', ['extra virgin olive oil', 'evoo'],
    { kcal: 884, p: 0, c: 0, sug: 0, f: 100, sf: 13.8, mf: 73, pf: 10.5, tf: 0, fib: 0, sol: 0, ins: 0, fe: 0.56, ca: 1, k: 1, na: 2, vd: 0 },
    [['1 tsp', 5], ['1 tbsp', 14]], { pre: null, sat: 2, gl: 0, nova: 2, price: 80, diet: 'veg' }],
  ['honey', 'Honey', ['shahad'],
    { kcal: 304, p: 0.3, c: 82.4, sug: 82.1, asug: 82.1, f: 0, fib: 0.2, sol: 0.1, ins: 0.1, fe: 0.42, ca: 6, mg: 2, k: 52, na: 4, zn: 0.22, vc: 0.5, fol: 2 },
    [['1 tsp', 7], ['1 tbsp', 21]], { pre: 2, sat: 2, gl: 47, nova: 2, price: 40, diet: 'veg' }],

  // ── Mess ───────────────────────────────────────────────────────────
  ['mess_veg_thali', 'Mess veg thali', ['veg thali', 'thali', 'mess food', 'mess lunch', 'mess dinner'],
    { kcal: 130, p: 4, c: 20, sug: 2, f: 3.8, sf: 1.2, fib: 2.8, sol: 0.7, ins: 2.1, fe: 1.2, ca: 30, mg: 30, k: 200, na: 280 },
    [['1 thali (rice, 2 roti, dal, sabzi, salad)', 580]], { pre: 5, sat: 6, gl: 13, nova: 2, price: 14, diet: 'veg' }],
];

export const SEED_FOODS: SeedFood[] = DEFS.map(([key, name, aliases, values, servings, m]) => ({
  key,
  name,
  aliases: aliases.map((a) => a.toLowerCase()),
  per100g: nut(values),
  servingSizes: servings.map(([label, grams]) => ({ label, grams })),
  prebiotic_score: m.pre,
  satiety_index: m.sat,
  glycemic_load: m.gl,
  nova_group: m.nova,
  priceINRPer100g: m.price,
  diet: m.diet,
  groceryUnit: m.unit ? { unit: m.unit[0], grams: m.unit[1] } : undefined,
  supplement: m.supplement,
}));

export const SEED_BY_KEY: ReadonlyMap<string, SeedFood> = new Map(SEED_FOODS.map((f) => [f.key, f]));

export function seedFood(key: string): SeedFood {
  const f = SEED_BY_KEY.get(key);
  if (!f) throw new Error(`Unknown seed food: ${key}`);
  return f;
}

/** Normalize a food name for cache keys / matching. */
export function normalizeFoodName(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\(.*?\)/g, ' ')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Match a free-text food name against seed keys/names/aliases (exact normalized, then singular). */
export function matchSeedFood(name: string): SeedFood | null {
  const norm = normalizeFoodName(name).replace(/^\d+(?: \d+)?\s*(?:x\s*)?/, '').trim();
  if (!norm) return null;
  const variants = new Set([norm, norm.replace(/s$/, ''), norm.replace(/es$/, '')]);
  for (const f of SEED_FOODS) {
    const candidates = [f.key.replace(/_/g, ' '), normalizeFoodName(f.name), ...f.aliases.map(normalizeFoodName)];
    if (candidates.some((c) => variants.has(c))) return f;
  }
  return null;
}
