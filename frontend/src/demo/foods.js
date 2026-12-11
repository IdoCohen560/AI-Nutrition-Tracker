// Demo-mode nutrition: a small food table plus a JS port of the backend's local
// fallback parser (backend/services/nlp.py _heuristic_parse + nutrition.parse_quantity_to_grams).
// Values are per 100 g, rounded from USDA FoodData Central (SR Legacy / FNDDS) entries.
// shortcut: ~35 foods with approximate values, upgrade when the demo talks to the real backend.

const MICRO_KEYS = [
  'vitamin_a_mcg', 'vitamin_c_mg', 'vitamin_d_mcg', 'vitamin_e_mg', 'vitamin_k_mcg',
  'thiamin_mg', 'riboflavin_mg', 'niacin_mg', 'vitamin_b6_mg', 'folate_mcg', 'vitamin_b12_mcg',
  'calcium_mg', 'iron_mg', 'magnesium_mg', 'potassium_mg', 'zinc_mg',
];

// [keywords], serving grams, cup grams|null,
// macros: cal, protein, carbs, fat, sat fat, chol mg, sodium mg, fiber, sugars, added sugars
// micros: in MICRO_KEYS order
const FOODS = [
  [['egg'], 50, null, [143, 12.6, 0.7, 9.5, 3.1, 372, 142, 0, 0.4, 0], [160, 0, 2, 1.05, 0.3, 0.04, 0.46, 0.08, 0.17, 47, 0.89, 56, 1.75, 12, 138, 1.29]],
  [['toast', 'bread'], 32, null, [252, 12.4, 43, 3.5, 0.7, 0, 450, 6, 4.4, 3], [0, 0, 0, 0.35, 7.8, 0.4, 0.17, 4.4, 0.2, 42, 0, 161, 2.5, 76, 250, 1.8]],
  [['avocado'], 75, 150, [160, 2, 8.5, 14.7, 2.1, 0, 7, 6.7, 0.7, 0], [7, 10, 0, 2.07, 21, 0.07, 0.13, 1.74, 0.26, 81, 0, 12, 0.55, 29, 485, 0.64]],
  [['greek yogurt', 'yogurt'], 170, 245, [59, 10.2, 3.6, 0.4, 0.1, 5, 36, 0, 3.2, 0], [1, 0, 0, 0.01, 0, 0.02, 0.28, 0.21, 0.06, 7, 0.75, 110, 0.07, 11, 141, 0.52]],
  [['blueberr', 'berries'], 148, 148, [57, 0.7, 14.5, 0.3, 0, 0, 1, 2.4, 10, 0], [3, 9.7, 0, 0.57, 19.3, 0.04, 0.04, 0.42, 0.05, 6, 0, 6, 0.28, 6, 77, 0.16]],
  [['granola'], 55, 110, [471, 10, 64, 20, 3.6, 0, 26, 5.3, 20, 17], [1, 1, 0, 6, 4, 0.5, 0.2, 1.8, 0.2, 50, 0, 76, 3.4, 130, 500, 2.9]],
  [['oatmeal', 'oats', 'porridge'], 234, 234, [71, 2.5, 12, 1.5, 0.3, 0, 4, 1.7, 0.3, 0], [0, 0, 0, 0.08, 0.3, 0.08, 0.02, 0.23, 0.01, 6, 0, 9, 0.9, 27, 70, 1]],
  [['banana'], 118, 150, [89, 1.1, 22.8, 0.3, 0.1, 0, 1, 2.6, 12.2, 0], [3, 8.7, 0, 0.1, 0.5, 0.03, 0.07, 0.67, 0.37, 20, 0, 5, 0.26, 27, 358, 0.15]],
  [['apple'], 182, 125, [52, 0.3, 13.8, 0.2, 0, 0, 1, 2.4, 10.4, 0], [3, 4.6, 0, 0.18, 2.2, 0.02, 0.03, 0.09, 0.04, 3, 0, 6, 0.12, 5, 107, 0.04]],
  [['orange'], 131, 180, [47, 0.9, 11.8, 0.1, 0, 0, 0, 2.4, 9.4, 0], [11, 53.2, 0, 0.18, 0, 0.09, 0.04, 0.28, 0.06, 30, 0, 40, 0.1, 10, 181, 0.07]],
  [['almond butter'], 32, null, [614, 21, 18.8, 55.5, 4.2, 0, 7, 10.3, 4.4, 0], [0, 0, 0, 24.2, 0, 0.04, 0.94, 3.2, 0.1, 53, 0, 347, 3.5, 279, 748, 3.3]],
  [['peanut butter'], 32, null, [588, 25.1, 20, 50.4, 10.1, 0, 426, 6, 9.2, 5], [0, 0, 0, 9.1, 0.3, 0.15, 0.19, 13.4, 0.44, 87, 0, 43, 1.7, 168, 558, 2.5]],
  [['almond'], 28, 143, [579, 21.2, 21.6, 49.9, 3.8, 0, 1, 12.5, 4.4, 0], [0, 0, 0, 25.6, 0, 0.2, 1.14, 3.6, 0.14, 44, 0, 269, 3.7, 270, 733, 3.1]],
  [['chicken'], 120, 140, [165, 31, 0, 3.6, 1, 85, 74, 0, 0, 0], [6, 0, 0.1, 0.27, 0.3, 0.07, 0.11, 13.7, 0.6, 4, 0.34, 15, 1, 29, 256, 1]],
  [['salmon'], 140, null, [206, 22.1, 0, 12.4, 2.5, 63, 61, 0, 0, 0], [69, 3.7, 13.1, 1.1, 0.1, 0.34, 0.14, 8, 0.65, 34, 2.8, 15, 0.34, 30, 384, 0.43]],
  [['steak', 'sirloin', 'beef'], 150, null, [211, 30, 0, 9.3, 3.6, 89, 64, 0, 0, 0], [0, 0, 0.1, 0.4, 1.5, 0.08, 0.2, 8, 0.6, 10, 1.9, 20, 2.6, 27, 350, 5.8]],
  [['brown rice'], 195, 195, [123, 2.7, 25.6, 1, 0.3, 0, 4, 1.6, 0.2, 0], [0, 0, 0, 0.03, 0.2, 0.18, 0.07, 2.56, 0.12, 9, 0, 3, 0.56, 39, 86, 0.71]],
  [['rice'], 158, 158, [130, 2.7, 28.2, 0.3, 0.1, 0, 1, 0.4, 0.1, 0], [0, 0, 0, 0.04, 0, 0.16, 0.01, 1.5, 0.09, 58, 0, 10, 1.2, 12, 35, 0.49]],
  [['quinoa'], 185, 185, [120, 4.4, 21.3, 1.9, 0.2, 0, 7, 2.8, 0.9, 0], [0, 0, 0, 0.63, 0, 0.11, 0.11, 0.41, 0.12, 42, 0, 17, 1.5, 64, 172, 1.1]],
  [['broccoli'], 156, 156, [35, 2.4, 7.2, 0.4, 0.1, 0, 41, 3.3, 1.4, 0], [77, 64.9, 0, 1.45, 141, 0.06, 0.12, 0.55, 0.2, 108, 0, 40, 0.67, 21, 293, 0.45]],
  [['spinach', 'greens', 'kale'], 85, 30, [23, 2.9, 3.6, 0.4, 0.1, 0, 79, 2.2, 0.4, 0], [469, 28, 0, 2, 483, 0.08, 0.19, 0.72, 0.2, 194, 0, 99, 2.7, 79, 558, 0.53]],
  [['sweet potato'], 150, 200, [90, 2, 20.7, 0.2, 0.1, 0, 36, 3.3, 6.5, 0], [961, 19.6, 0, 0.71, 2.3, 0.11, 0.11, 1.49, 0.29, 6, 0, 38, 0.69, 27, 475, 0.32]],
  [['black beans', 'beans'], 172, 172, [132, 8.9, 23.7, 0.5, 0.1, 0, 1, 8.7, 0.3, 0], [0, 0, 0, 0.87, 3.3, 0.24, 0.06, 0.5, 0.07, 149, 0, 27, 2.1, 70, 355, 1.1]],
  [['carrot'], 85, 128, [35, 0.6, 8.2, 0.1, 0, 0, 78, 2.9, 4.8, 0], [690, 2.6, 0, 1, 9.4, 0.03, 0.04, 0.55, 0.1, 33, 0, 32, 0.9, 10, 237, 0.17]],
  [['hummus'], 60, 246, [166, 7.9, 14.3, 9.6, 1.4, 0, 379, 6, 0.3, 0], [1, 0, 0, 0.75, 3, 0.18, 0.05, 0.58, 0.2, 83, 0, 38, 2.4, 71, 228, 1.8]],
  [['burrito bowl', 'burrito'], 450, null, [150, 10, 16, 5, 1.8, 25, 380, 3.5, 1.5, 0], [40, 8, 0.1, 0.8, 15, 0.1, 0.08, 3.5, 0.25, 45, 0.15, 50, 1.3, 35, 280, 1]],
  [['turkey sandwich', 'sandwich'], 200, null, [230, 14, 24, 8, 2.5, 30, 800, 2.5, 4, 2], [30, 2, 0.2, 0.6, 10, 0.25, 0.2, 4.5, 0.25, 45, 0.4, 90, 2, 30, 250, 1.5]],
  [['caesar salad', 'salad'], 200, 85, [160, 6, 7, 12.5, 2.8, 15, 400, 1.5, 1.5, 0.5], [120, 10, 0.1, 1, 60, 0.05, 0.08, 0.5, 0.07, 60, 0.2, 110, 1, 15, 200, 0.6]],
  [['pasta', 'spaghetti', 'marinara'], 300, 220, [130, 4.5, 24, 2, 0.3, 0, 250, 2, 3, 1.5], [25, 4, 0, 1, 4, 0.2, 0.1, 1.8, 0.1, 60, 0, 15, 1.2, 20, 180, 0.6]],
  [['pizza'], 107, null, [266, 11.4, 33.3, 9.7, 4.5, 17, 598, 2.3, 3.6, 1], [65, 1, 0.2, 0.9, 4, 0.4, 0.3, 4, 0.1, 90, 0.5, 188, 2.5, 24, 172, 1.3]],
  [['string cheese', 'mozzarella', 'cheese'], 28, 113, [254, 24.3, 2.8, 15.9, 10.1, 64, 619, 0, 1.1, 0], [170, 0, 0.3, 0.3, 1.3, 0.02, 0.3, 0.1, 0.07, 9, 0.82, 782, 0.22, 23, 95, 2.8]],
  [['dark chocolate', 'chocolate'], 20, null, [598, 7.8, 45.9, 42.6, 24.5, 3, 20, 10.9, 24, 24], [2, 0, 0, 0.6, 7.3, 0.03, 0.08, 1.05, 0.04, 0, 0.3, 73, 11.9, 228, 715, 3.3]],
  [['latte'], 360, 240, [50, 3.3, 4.9, 1.9, 1.1, 8, 40, 0, 4.8, 0], [55, 0, 1.2, 0.03, 0.1, 0.04, 0.18, 0.1, 0.04, 5, 0.5, 120, 0.03, 12, 150, 0.45]],
  [['milk'], 244, 244, [50, 3.3, 4.8, 2, 1.3, 8, 47, 0, 5.1, 0], [55, 0, 1.2, 0.03, 0.2, 0.04, 0.19, 0.09, 0.04, 5, 0.53, 120, 0.03, 11, 150, 0.42]],
  [['coffee', 'espresso'], 240, 240, [1, 0.1, 0, 0, 0, 0, 2, 0, 0, 0], [0, 0, 0, 0, 0.1, 0.01, 0.08, 0.19, 0, 2, 0, 2, 0.01, 3, 49, 0.01]],
  [['olive oil'], 14, null, [884, 0, 0, 100, 13.8, 0, 2, 0, 0, 0], [0, 0, 0, 14.4, 60, 0, 0, 0, 0, 0, 0, 1, 0.56, 0, 1, 0]],
  [['water'], 240, 240, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], new Array(16).fill(0)],
];

const GENERIC = [120, 5, 15, 4, 1, 10, 100, 1, 2, 0];
const UNIT_TO_G = {
  g: 1, gram: 1, grams: 1, gm: 1, kg: 1000, mg: 0.001, oz: 28.3495, ounce: 28.3495, ounces: 28.3495,
  lb: 453.592, lbs: 453.592, pound: 453.592, pounds: 453.592, ml: 1, l: 1000,
  tbsp: 15, tablespoon: 15, tablespoons: 15, tsp: 5, teaspoon: 5, teaspoons: 5,
};
const WORD_NUMBERS = {
  one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8',
  nine: '9', ten: '10', eleven: '11', twelve: '12', half: '0.5', quarter: '0.25',
};

// Longest keyword wins so "brown rice" beats "rice" and "almond butter" beats "almond".
export function findFood(name) {
  const lower = name.toLowerCase();
  let best = null;
  let bestLen = 0;
  for (const f of FOODS) {
    for (const kw of f[0]) {
      if (lower.includes(kw) && kw.length > bestLen) { best = f; bestLen = kw.length; }
    }
  }
  return best;
}

export function quantityToGrams(qty, name) {
  const food = findFood(name);
  const serving = food ? food[1] : 100;
  if (!qty) return serving;
  const q = String(qty).trim().toLowerCase();
  let count = 1;
  let rest = q;
  const m = q.match(/^\s*(\d+\/\d+|\d+(?:\.\d+)?)\s*/);
  if (m) {
    const [a, b] = m[1].split('/');
    count = b ? (Number(b) ? Number(a) / Number(b) : 1) : Number(a);
    rest = q.slice(m[0].length);
  } else if (/^(a\s+)?half\s+/.test(q)) {
    count = 0.5;
    rest = q.replace(/^(a\s+)?half\s+/, '');
  } else if (/^(a|an|one)\s+/.test(q)) {
    rest = q.replace(/^(a|an|one)\s+/, '');
  }
  const unit = (rest.match(/^([a-z]+)/) || [])[1] || '';
  if (UNIT_TO_G[unit]) return count * UNIT_TO_G[unit];
  if (unit === 'cup' || unit === 'cups') return count * ((food && food[2]) || 240);
  return count * serving;
}

const r2 = (n) => Math.round(n * 100) / 100;

// Returns [FoodItemOut, source] with the same shape as backend nutrition.enrich_item.
export function enrichItem(name, quantity) {
  const grams = quantityToGrams(quantity, name);
  const food = findFood(name);
  const per100 = food ? food[3] : GENERIC;
  const k = grams / 100;
  const [cal, p, c, f, sf, chol, sod, fib, sug, asug] = per100.map((v) => r2(v * k));
  const micros = {};
  if (food) MICRO_KEYS.forEach((key, i) => { micros[key] = Math.round(food[4][i] * k * 1000) / 1000; });
  const item = {
    name: name.trim() || 'food',
    quantity: quantity || `${Math.round(grams)}g`,
    calories: Math.round(cal),
    protein_g: p, carbs_g: c, fat_g: f, saturated_fat_g: sf, cholesterol_mg: chol,
    sodium_mg: sod, fiber_g: fib, sugars_g: sug, added_sugars_g: asug,
    micros: food ? micros : null,
  };
  return [item, food ? 'usda' : 'generic'];
}

export function parseMeal(text) {
  const t = text.trim();
  if (!t) return [[], 0];
  const parts = t
    .split(/\s*,\s*|\s+(?:and|with|plus)\s+|\s*[;&\n]\s*|\s*\+\s*/i)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => {
      const m = p.match(/^([A-Za-z]+)(\s+.+)$/);
      const d = m && WORD_NUMBERS[m[1].toLowerCase()];
      return d ? d + m[2] : p;
    });
  const items = parts.map((p) => {
    const m = p.match(/^(\d+(?:\.\d+)?)\s*(cup|cups|oz|g|gram|grams|slice|slices|piece|pieces|serving|servings)?\s+(.+)$/i);
    const cap = (x) => x.charAt(0).toUpperCase() + x.slice(1);
    if (!m) return { name: cap(p), quantity: null };
    const name = cap(m[3].trim());
    return { name, quantity: `${m[1]} ${m[2] || ''}`.trim() + ' ' + name };
  });
  const conf = parts.length <= 2 && t.length < 120 ? 0.88 : parts.length <= 4 ? 0.72 : 0.55;
  return [items, conf];
}
