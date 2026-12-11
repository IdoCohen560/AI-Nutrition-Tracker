import { enrichItem } from './foods';

// Two weeks of believable history for a demo user who wants to lose a little weight.
// [meal_type, food name, quantity]
const MENUS = [
  [['breakfast', 'Greek yogurt', '1 cup'], ['breakfast', 'Blueberries', '0.5 cup'], ['breakfast', 'Granola', '0.25 cup'],
   ['lunch', 'Chicken burrito bowl', null], ['snack', 'Apple', null], ['snack', 'Almonds', '1 oz'],
   ['dinner', 'Salmon', '5 oz'], ['dinner', 'Quinoa', '1 cup'], ['dinner', 'Broccoli', '1 cup']],
  [['breakfast', 'Eggs', '2 eggs'], ['breakfast', 'Whole wheat toast', '2 slices'], ['breakfast', 'Avocado', 'half avocado'],
   ['lunch', 'Turkey sandwich', null], ['lunch', 'Baby carrots', '3 oz'], ['snack', 'Hummus', '2 tbsp'],
   ['dinner', 'Pasta marinara', '1.5 cups'], ['dinner', 'Caesar salad', null]],
  [['breakfast', 'Oatmeal', '1 cup'], ['breakfast', 'Banana', null], ['breakfast', 'Almond butter', '1 tbsp'],
   ['lunch', 'Caesar salad', null], ['lunch', 'Grilled chicken breast', '4 oz'], ['snack', 'String cheese', null],
   ['dinner', 'Sirloin steak', '5 oz'], ['dinner', 'Sweet potato', null], ['dinner', 'Spinach', '2 cups']],
  [['breakfast', 'Oat milk latte', null], ['breakfast', 'Banana', null],
   ['lunch', 'Brown rice', '1 cup'], ['lunch', 'Black beans', '0.5 cup'], ['lunch', 'Avocado', 'half avocado'],
   ['snack', 'Dark chocolate', '20g'], ['dinner', 'Pizza', '2 slices'], ['dinner', 'Caesar salad', null]],
  [['breakfast', 'Greek yogurt', '1 cup'], ['breakfast', 'Granola', '0.25 cup'], ['breakfast', 'Orange', null],
   ['lunch', 'Grilled chicken breast', '4 oz'], ['lunch', 'Quinoa', '1 cup'], ['lunch', 'Spinach', '2 cups'],
   ['snack', 'Apple', null], ['snack', 'Almond butter', '1 tbsp'],
   ['dinner', 'Salmon', '5 oz'], ['dinner', 'Brown rice', '1 cup'], ['dinner', 'Broccoli', '1 cup']],
];
// What today looks like when a visitor arrives: breakfast + lunch done, dinner open.
const TODAY = [
  ['breakfast', 'Eggs', '2 eggs'], ['breakfast', 'Whole wheat toast', '1 slice'], ['breakfast', 'Avocado', 'half avocado'],
  ['breakfast', 'Coffee', '1 cup'], ['lunch', 'Chicken burrito bowl', null], ['snack', 'Blueberries', '0.5 cup'],
];

const pad = (n) => String(n).padStart(2, '0');
export const localISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
// Same wire format as the backend: naive UTC, no "Z".
export const naiveUTC = (d) => d.toISOString().slice(0, 19);

export function buildSeed(now = new Date()) {
  let id = 1;
  const entries = [];
  const add = ([meal, name, qty], at) => {
    const [item] = enrichItem(name, qty);
    entries.push({ id: id++, meal_type: meal, description_text: item.name, items: [item], parse_confidence: 0.9, created_at: naiveUTC(at) });
  };
  for (let back = 13; back >= 1; back--) {
    if (back === 9) continue; // one missed day keeps the calendar honest
    const noon = new Date(now.getFullYear(), now.getMonth(), now.getDate() - back, 12, 0, 0);
    MENUS[back % MENUS.length].forEach((row, i) => add(row, new Date(noon.getTime() + i * 60000)));
  }
  // Today's entries sit before "now" (never in the future) and inside today.
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const base = Math.min(now.getTime() - 600e3, midnight + 12 * 3600e3);
  TODAY.forEach((row, i) => add(row, new Date(Math.max(midnight + i * 1000, base - (TODAY.length - i) * 60e3))));

  const weights = [];
  const water = {};
  const steps = {};
  for (let back = 30; back >= 0; back--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - back);
    const key = localISO(d);
    if (back % 2 === 0 || back < 4) {
      // ~0.45 kg/week downward trend with a little day-to-day noise
      const kg = 68.4 - (30 - back) * 0.064 + Math.sin(back * 1.7) * 0.25;
      weights.push({ id: weights.length + 1, weight_kg: Math.round(kg * 10) / 10, recorded_for: key, created_at: naiveUTC(d) });
    }
    if (back > 0) {
      water[key] = 5 + ((back * 7) % 5);
      steps[key] = 6200 + ((back * 1373) % 5600);
    }
  }
  water[localISO(now)] = 5;
  steps[localISO(now)] = 6840;

  return {
    nextId: id,
    user: {
      id: 1, email: 'demo@nutriboo.ai', daily_calorie_goal: 1850, onboarding_completed: true, role: 'user',
      sex: 'female', date_of_birth: '1996-04-12', height_cm: 168, weight_kg: weights[weights.length - 1].weight_kg,
      activity_level: 'moderate', fitness_goal: 'lose', dietary_restrictions: [], allergies: ['peanut'],
      dislikes: ['olives'], notes: 'Prefers high-protein breakfasts.', use_metric: false, water_goal_cups: 8,
    },
    entries,
    weights,
    water,
    steps,
    favorites: ['Greek yogurt', 'Salmon', 'Oatmeal'],
    fast: null,
  };
}
