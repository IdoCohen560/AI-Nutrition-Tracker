// In-browser stand-in for the FastAPI backend, used only by the public demo account.
// Each visitor gets their own copy in localStorage, so nobody can see or vandalize
// anyone else's data, and "Try the demo" always starts from a fresh seed.
// Handlers mirror backend/routers/* response shapes.
import { enrichItem, parseMeal } from './foods';
import { buildSeed, localISO, naiveUTC } from './seed';

export const DEMO_TOKEN = 'demo';
const KEY = 'nutriboo_demo_state_v1';

const MICRO_META = [
  ['vitamin_a_mcg', 'Vitamin A', 'mcg', 900], ['vitamin_c_mg', 'Vitamin C', 'mg', 90],
  ['vitamin_d_mcg', 'Vitamin D', 'mcg', 20], ['vitamin_e_mg', 'Vitamin E', 'mg', 15],
  ['vitamin_k_mcg', 'Vitamin K', 'mcg', 120], ['thiamin_mg', 'Thiamin (B1)', 'mg', 1.2],
  ['riboflavin_mg', 'Riboflavin (B2)', 'mg', 1.3], ['niacin_mg', 'Niacin (B3)', 'mg', 16],
  ['vitamin_b6_mg', 'Vitamin B6', 'mg', 1.7], ['folate_mcg', 'Folate', 'mcg', 400],
  ['vitamin_b12_mcg', 'Vitamin B12', 'mcg', 2.4], ['calcium_mg', 'Calcium', 'mg', 1300],
  ['iron_mg', 'Iron', 'mg', 18], ['magnesium_mg', 'Magnesium', 'mg', 420],
  ['potassium_mg', 'Potassium', 'mg', 4700], ['zinc_mg', 'Zinc', 'mg', 11],
];
const TOTAL_FIELDS = [
  ['total_calories', 'calories'], ['total_protein_g', 'protein_g'], ['total_carbs_g', 'carbs_g'],
  ['total_fat_g', 'fat_g'], ['total_saturated_fat_g', 'saturated_fat_g'], ['total_cholesterol_mg', 'cholesterol_mg'],
  ['total_sodium_mg', 'sodium_mg'], ['total_fiber_g', 'fiber_g'], ['total_sugars_g', 'sugars_g'],
  ['total_added_sugars_g', 'added_sugars_g'],
];

// Keyword filter so the demo's suggestions honor Settings > Diet (the server applies its own rules).
// Matched at word starts, so 'egg' skips 'veggie' and 'almond' skips nothing it shouldn't.
const MEAT = ['chicken', 'turkey', 'steak', 'sirloin', 'beef', 'pork', 'bacon', 'ham', 'burrito', 'sausage'];
const SEAFOOD = ['salmon', 'tuna', 'fish', 'shrimp'];
const RESTRICTED = {
  vegetarian: [...MEAT, ...SEAFOOD, 'caesar'],
  vegan: [...MEAT, ...SEAFOOD, 'caesar', 'egg', 'yogurt', 'cheese', 'string cheese', 'honey', 'whey'],
  pescatarian: MEAT,
  halal: ['pork', 'bacon', 'ham'],
  kosher: ['pork', 'bacon', 'ham', 'shrimp'],
  gluten_free: ['toast', 'bread', 'pasta', 'pizza', 'granola', 'sandwich', 'burrito', 'bagel', 'caesar'],
  dairy_free: ['yogurt', 'cheese', 'caesar', 'pizza', 'whey'],
  nut_free: ['almond', 'peanut', 'walnut', 'cashew', 'pecan'],
  low_carb: ['rice', 'pasta', 'bread', 'toast', 'granola', 'oatmeal', 'banana', 'potato', 'pizza'],
  keto: ['rice', 'pasta', 'bread', 'toast', 'granola', 'oatmeal', 'banana', 'potato', 'pizza', 'apple', 'orange'],
};

export function resetDemo() {
  localStorage.setItem(KEY, JSON.stringify(buildSeed()));
}
export function clearDemo() {
  localStorage.removeItem(KEY);
}
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s?.user) return s;
  } catch { /* corrupt state: reseed below */ }
  const s = buildSeed();
  localStorage.setItem(KEY, JSON.stringify(s));
  return s;
}
const save = (s) => localStorage.setItem(KEY, JSON.stringify(s));
const fail = (msg) => { throw new Error(msg); };

const localDay = (createdAt) => localISO(new Date(`${createdAt}Z`));
const shiftDay = (iso, n) => {
  const [y, m, d] = iso.split('-').map(Number);
  return localISO(new Date(y, m - 1, d + n));
};
const sum = (rows, f) => rows.reduce((a, r) => a + (r[f] || 0), 0);
const round1 = (n) => Math.round(n * 10) / 10;

function entryOut(e) {
  const out = { ...e };
  TOTAL_FIELDS.forEach(([t, f]) => { out[t] = sum(e.items, f); });
  return out;
}
const entriesBetween = (s, from, to) =>
  s.entries.filter((e) => { const d = localDay(e.created_at); return d >= from && d <= to; }).map(entryOut);

function userOut(u) {
  const bmi = u.height_cm && u.weight_kg ? round1(u.weight_kg / (u.height_cm / 100) ** 2) : null;
  return { ...u, bmi };
}

function breakdown(s, date, range) {
  const from = range === 'weekly' ? shiftDay(date, -6) : date;
  const rows = entriesBetween(s, from, date);
  const t = Object.fromEntries(TOTAL_FIELDS.map(([k]) => [k, sum(rows, k)]));
  const goal = s.user.daily_calorie_goal;
  const budget = goal != null ? (range === 'weekly' ? goal * 7 : goal) : null;
  const consumed = t.total_calories;
  const delta = budget != null ? budget - consumed : null;
  const pct = (v, dv) => Math.round((v / dv) * 100);
  const microTotals = {};
  rows.forEach((e) => e.items.forEach((it) => Object.entries(it.micros || {}).forEach(([k, v]) => {
    microTotals[k] = (microTotals[k] || 0) + (v || 0);
  })));
  const mult = range === 'weekly' ? 7 : 1;
  const meals = {};
  ['breakfast', 'lunch', 'dinner', 'snack'].forEach((mt) => {
    const m = rows.filter((e) => e.meal_type === mt);
    const key = mt === 'snack' ? 'snacks' : mt;
    meals[key] = {
      calories: sum(m, 'total_calories'),
      items: m.flatMap((e) => e.items),
      suggested_calories: key === 'snacks' ? (goal ? Math.max(0, Math.floor((goal - consumed) / 4)) : 0) : null,
    };
  });
  return {
    date, range,
    calories: { consumed, burned: 0, net: consumed, budget, delta, state: delta == null ? null : delta >= 0 ? 'under' : 'over' },
    macros: {
      fat: { grams: t.total_fat_g, pct_dv: pct(t.total_fat_g, 78) },
      saturated_fat: { grams: t.total_saturated_fat_g, pct_dv: pct(t.total_saturated_fat_g, 20) },
      cholesterol: { mg: t.total_cholesterol_mg, pct_dv: pct(t.total_cholesterol_mg, 300) },
      sodium: { mg: t.total_sodium_mg, pct_dv: pct(t.total_sodium_mg, 2300) },
      carbs: { grams: t.total_carbs_g, pct_dv: pct(t.total_carbs_g, 275) },
      fiber: { grams: t.total_fiber_g, pct_dv: pct(t.total_fiber_g, 28) },
      sugars: { grams: t.total_sugars_g, pct_dv: null },
      added_sugars: { grams: t.total_added_sugars_g, pct_dv: pct(t.total_added_sugars_g, 50) },
      protein: { grams: t.total_protein_g, pct_dv: pct(t.total_protein_g, 50) },
    },
    micros: MICRO_META.map(([k, label, unit, dv]) => {
      const amount = Math.round((microTotals[k] || 0) * 100) / 100;
      return { label, amount, unit, dv_amount: dv * mult, pct_dv: Math.round((amount / (dv * mult)) * 100) };
    }),
    meals,
  };
}

function dietScore(s, today) {
  const rows = entriesBetween(s, shiftDay(today, -29), today);
  if (!rows.length) return [null, {}];
  const byDay = {};
  rows.forEach((e) => { (byDay[localDay(e.created_at)] ||= []).push(e); });
  const proTarget = Math.max(50, (s.user.weight_kg || 70) * 0.8);
  const days = Object.values(byDay);
  const scores = days.map((d) => {
    const pro = sum(d, 'total_protein_g'); const fib = sum(d, 'total_fiber_g');
    const sod = sum(d, 'total_sodium_mg'); const sat = sum(d, 'total_saturated_fat_g');
    const sug = sum(d, 'total_added_sugars_g');
    const raw = Math.min(25, (pro / proTarget) * 25) + Math.min(25, (fib / 28) * 25)
      + Math.max(0, 25 - (Math.max(0, sod - 2300) / 2300) * 25) * 0.5
      + Math.max(0, 25 - (Math.max(0, sat - 20) / 20) * 25) * 0.5;
    return Math.max(0, Math.min(100, Math.round(raw - Math.min(15, (Math.max(0, sug - 50) / 50) * 15))));
  });
  const n = days.length;
  const avg = (f) => round1(sum(rows, f) / n);
  return [Math.round(scores.reduce((a, b) => a + b, 0) / n), {
    days_logged: n, window_days: 30, avg_calories: avg('total_calories'), avg_protein_g: avg('total_protein_g'),
    avg_fiber_g: avg('total_fiber_g'), avg_sodium_mg: avg('total_sodium_mg'),
    avg_saturated_fat_g: avg('total_saturated_fat_g'), avg_added_sugars_g: avg('total_added_sugars_g'),
    protein_target_g: round1(proTarget),
  }];
}

function stats(s) {
  const today = localISO(new Date());
  const logged = new Set(s.entries.map((e) => localDay(e.created_at)));
  let streak = 0;
  for (let i = logged.has(today) ? 0 : 1; logged.has(shiftDay(today, -i)); i++) streak++;
  const recent = [];
  [...s.entries].reverse().forEach((e) => e.items.forEach((it) => {
    if (recent.length < 12 && !recent.some((r) => r.toLowerCase() === it.name.toLowerCase())) recent.push(it.name);
  }));
  const [score, br] = dietScore(s, today);
  return { streak_days: streak, diet_score: score, diet_score_breakdown: br, recent_foods: recent };
}

function adaptiveTarget(s) {
  const u = s.user;
  const [y, m, d] = u.date_of_birth.split('-').map(Number);
  const now = new Date();
  const age = now.getFullYear() - y - ((now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) ? 1 : 0);
  const bmr = 10 * u.weight_kg + 6.25 * u.height_cm - 5 * age + (u.sex === 'male' ? 5 : u.sex === 'female' ? -161 : -78);
  const mult = { sedentary: 1.2, light: 1.375, moderate: 1.55, active: 1.725, very_active: 1.9 }[u.activity_level] || 1.55;
  const tdee = Math.round(bmr * mult);
  const goal = u.fitness_goal || 'maintain';
  const goalDelta = { lose: -500, gain: 300, recomp: -200, maintain: 0 }[goal] || 0;
  const cutoff = localISO(new Date(now.getTime() - 28 * 864e5));
  const w = s.weights.filter((x) => x.recorded_for >= cutoff);
  let trend = null;
  if (w.length >= 2) {
    const days = (new Date(w[w.length - 1].recorded_for) - new Date(w[0].recorded_for)) / 864e5;
    if (days > 0) trend = Math.round(((w[w.length - 1].weight_kg - w[0].weight_kg) / days) * 7 * 100) / 100;
  }
  let suggested = tdee + goalDelta;
  const reason = [`Baseline TDEE ${tdee} kcal`];
  if (goalDelta) reason.push(`goal '${goal}' adjusts ${goalDelta > 0 ? '+' : ''}${goalDelta}`);
  if (trend != null && goal === 'lose' && trend > -0.2) { suggested -= 150; reason.push('weight trend flat — lowering 150 kcal'); }
  const rows = entriesBetween(s, shiftDay(localISO(now), -13), localISO(now));
  const byDay = {};
  rows.forEach((e) => { const k = localDay(e.created_at); byDay[k] = (byDay[k] || 0) + e.total_calories; });
  const n = Object.keys(byDay).length;
  return {
    suggested_calories: Math.max(1200, Math.min(5000, suggested)), current_goal: u.daily_calorie_goal,
    reason: reason.join('; '), baseline_tdee: tdee, weight_trend_kg_per_week: trend,
    avg_logged_calories: n ? Math.round(Object.values(byDay).reduce((a, b) => a + b, 0) / n) : null,
  };
}

function recommendations(s) {
  const today = localISO(new Date());
  const todays = entriesBetween(s, today, today);
  const remaining = s.user.daily_calorie_goal - sum(todays, 'total_calories');
  if (remaining <= 0) {
    return { remaining_calories: remaining, mode: 'no_budget', items: [
      { food_name: 'Water', estimated_calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0, reason: 'At or over budget — zero-calorie hydration.' },
    ] };
  }
  const blocked = [...s.user.allergies, ...s.user.dislikes, ...(s.user.dietary_restrictions || []).flatMap((r) => RESTRICTED[r] || [])]
    .map((x) => x.toLowerCase().replace(/[^a-z ]/g, '').trim()).filter(Boolean);
  const todayNames = new Set(todays.flatMap((e) => e.items.map((i) => i.name.toLowerCase())));
  const counts = {};
  s.entries.forEach((e) => e.items.forEach((i) => { const k = i.name; counts[k] = (counts[k] || 0) + 1; }));
  const items = Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .map(([name]) => name)
    .filter((n) => !todayNames.has(n.toLowerCase()) && !blocked.some((b) => new RegExp(`\\b${b}`).test(n.toLowerCase())))
    .map((n) => enrichItem(n, null)[0])
    .filter((it) => it.calories <= remaining)
    .slice(0, 5)
    .map((it) => ({
      food_name: it.name, estimated_calories: it.calories, protein_g: it.protein_g, carbs_g: it.carbs_g, fat_g: it.fat_g,
      reason: it.protein_g >= 20 ? 'High-protein pick from your history; fits remaining calories.' : 'From your log history; fits remaining calories.',
    }));
  return { items, remaining_calories: remaining, mode: 'normal' };
}

function fastStatus(f) {
  if (!f) return { active: false };
  return { active: true, started_at: f.started_at, target_hours: f.target_hours,
    elapsed_hours: Math.round(((Date.now() - new Date(f.started_at)) / 3600e3) * 100) / 100 };
}

export async function demoApi(path, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const body = options.body ? JSON.parse(options.body) : {};
  const url = new URL(path, 'http://demo');
  const q = Object.fromEntries(url.searchParams);
  const p = url.pathname;
  const s = load();
  const today = localISO(new Date());
  const route = `${method} ${p}`;

  switch (route) {
    case 'GET /users/me': return userOut(s.user);
    case 'PATCH /users/me':
      Object.assign(s.user, body); save(s); return userOut(s.user);
    case 'GET /users/me/adaptive-target': return adaptiveTarget(s);
    case 'POST /auth/logout': return { ok: true };
    case 'GET /dashboard/breakdown': return breakdown(s, q.date || today, q.range === 'weekly' ? 'weekly' : 'daily');
    case 'GET /dashboard/calendar': {
      const to = q.to && q.to < today ? q.to : today;
      const from = q.from || shiftDay(to, -29);
      const byDay = {};
      entriesBetween(s, from, to).forEach((e) => { (byDay[localDay(e.created_at)] ||= []).push(e); });
      return { from_date: from, to_date: to, days: Object.keys(byDay).sort().map((k) => ({
        date: k, consumed_calories: sum(byDay[k], 'total_calories'),
        total_protein_g: round1(sum(byDay[k], 'total_protein_g')), total_carbs_g: round1(sum(byDay[k], 'total_carbs_g')),
        total_fat_g: round1(sum(byDay[k], 'total_fat_g')), entries_count: byDay[k].length,
      })) };
    }
    case 'GET /recommendations': return recommendations(s);
    case 'GET /logs/history':
      if (q.end < q.start) fail('end must be on or after start');
      return entriesBetween(s, q.start, q.end).reverse();
    case 'POST /logs/parse': {
      const [raw, conf] = parseMeal(body.text || '');
      if (!raw.length) return { items: [], parse_confidence: conf, requires_confirmation: true, nlp_error: 'Could not parse any food items from the description.', nutrition_warnings: [] };
      const enriched = raw.map((r) => enrichItem(r.name, r.quantity));
      const c = enriched.every(([, src]) => src !== 'generic') ? Math.max(conf, 0.9) : conf;
      return {
        items: enriched.map(([it]) => it), parse_confidence: c, requires_confirmation: c < 0.8, nlp_error: null,
        nutrition_warnings: enriched.filter(([, src]) => src === 'generic').map(([it]) => it.name),
      };
    }
    case 'POST /logs/rescale': return enrichItem(body.name, body.quantity)[0];
    case 'POST /logs/import-recipe':
      return { found: false, error: 'Recipe import calls out to the live server, so it is off in the demo.' };
    case 'POST /logs': {
      if (!body.items?.length) fail('At least one food item is required');
      const day = body.for_date || today;
      if (day > today) fail('Cannot log for a future date');
      const [y, m, d] = day.split('-').map(Number);
      const at = day === today ? new Date() : new Date(y, m - 1, d, 12);
      const e = { id: s.nextId++, meal_type: body.meal_type, description_text: body.description_text || '', items: body.items, parse_confidence: body.parse_confidence ?? null, created_at: naiveUTC(at) };
      s.entries.push(e); save(s); return entryOut(e);
    }
    case 'GET /weight': {
      const cutoff = shiftDay(today, -Number(q.days || 90));
      return [...s.weights].sort((a, b) => a.recorded_for.localeCompare(b.recorded_for)).filter((w) => w.recorded_for >= cutoff);
    }
    case 'POST /weight': {
      if (!(body.weight_kg > 0 && body.weight_kg <= 600)) fail('weight_kg out of range');
      const day = body.for_date || today;
      let w = s.weights.find((x) => x.recorded_for === day);
      if (w) w.weight_kg = body.weight_kg;
      else s.weights.push((w = { id: Math.max(0, ...s.weights.map((x) => x.id)) + 1, weight_kg: body.weight_kg, recorded_for: day, created_at: naiveUTC(new Date()) }));
      if (s.weights.every((x) => x.recorded_for <= day)) s.user.weight_kg = body.weight_kg;
      save(s); return w;
    }
    case 'GET /water': return { date: q.date || today, cups: s.water[q.date || today] || 0 };
    case 'POST /water': {
      const day = body.for_date || today;
      s.water[day] = Math.max(0, (s.water[day] || 0) + (body.delta ?? 1)); save(s);
      return { date: day, cups: s.water[day] };
    }
    case 'GET /steps': return { date: q.date || today, steps: s.steps[q.date || today] || 0 };
    case 'POST /steps': {
      const day = body.for_date || today;
      s.steps[day] = Math.max(0, Math.floor(body.steps || 0)); save(s);
      return { date: day, steps: s.steps[day] };
    }
    case 'GET /fast': return fastStatus(s.fast);
    case 'POST /fast/start':
      s.fast = { started_at: new Date().toISOString(), target_hours: body.target_hours || 16 }; save(s); return fastStatus(s.fast);
    case 'POST /fast/stop': s.fast = null; save(s); return fastStatus(null);
    case 'GET /favorites': return s.favorites;
    case 'PUT /favorites':
      s.favorites = [...new Set((body.foods || []).map((f) => f.trim()).filter(Boolean))].slice(0, 30); save(s); return s.favorites;
    case 'GET /stats': return stats(s);
    default: break;
  }
  const logId = p.match(/^\/logs\/(\d+)$/);
  if (logId && method === 'DELETE') {
    const before = s.entries.length;
    s.entries = s.entries.filter((e) => e.id !== Number(logId[1]));
    if (s.entries.length === before) fail('Entry not found');
    save(s); return null;
  }
  const weightId = p.match(/^\/weight\/(\d+)$/);
  if (weightId && method === 'DELETE') {
    s.weights = s.weights.filter((w) => w.id !== Number(weightId[1]));
    const latest = [...s.weights].sort((a, b) => b.recorded_for.localeCompare(a.recorded_for))[0];
    s.user.weight_kg = latest ? latest.weight_kg : null;
    save(s); return null;
  }
  return fail('Not available in the demo.');
}
