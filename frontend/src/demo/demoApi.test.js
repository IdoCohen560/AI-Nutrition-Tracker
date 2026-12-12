import { demoApi, resetDemo } from './demoApi';
import { localISO } from './seed';

const today = localISO(new Date());

beforeEach(() => {
  localStorage.clear();
  resetDemo();
});

test('seeded account populates every screen', async () => {
  const me = await demoApi('/users/me');
  expect(me.onboarding_completed).toBe(true);
  const b = await demoApi(`/dashboard/breakdown?date=${today}&range=daily`);
  expect(b.calories.consumed).toBeGreaterThan(300);
  expect(b.micros).toHaveLength(16);
  expect(b.micros.every((m) => m.amount > 0)).toBe(true);
  const hist = await demoApi(`/logs/history?start=${localISO(new Date(Date.now() - 13 * 864e5))}&end=${today}`);
  expect(hist.length).toBeGreaterThan(50);
  const stats = await demoApi('/stats');
  expect(stats.streak_days).toBeGreaterThanOrEqual(8);
  expect(stats.diet_score).not.toBeNull();
  expect((await demoApi('/weight?days=90')).length).toBeGreaterThan(10);
  const recs = await demoApi('/recommendations');
  expect(recs.items.length).toBeGreaterThan(0);
  // allergy-aware: the demo user is allergic to peanuts
  expect(recs.items.some((r) => /peanut/i.test(r.food_name))).toBe(false);
});

test('parse then save a meal shows up on the dashboard', async () => {
  const parsed = await demoApi('/logs/parse', { method: 'POST', body: JSON.stringify({ text: 'three eggs and 1 cup brown rice' }) });
  expect(parsed.items.map((i) => i.name)).toEqual(['Eggs', 'Brown rice']);
  expect(parsed.items[0].calories).toBe(Math.round(143 * 1.5)); // 3 x 50 g
  expect(parsed.items[1].calories).toBe(Math.round(123 * 1.95)); // 1 cup = 195 g
  const before = (await demoApi(`/dashboard/breakdown?date=${today}`)).calories.consumed;
  await demoApi('/logs', { method: 'POST', body: JSON.stringify({ meal_type: 'dinner', items: parsed.items, for_date: today }) });
  const after = await demoApi(`/dashboard/breakdown?date=${today}`);
  expect(after.calories.consumed).toBe(before + parsed.items[0].calories + parsed.items[1].calories);
  expect(after.meals.dinner.items).toHaveLength(2);
});

test('unknown foods are flagged as estimates and future dates are rejected', async () => {
  const parsed = await demoApi('/logs/parse', { method: 'POST', body: JSON.stringify({ text: 'dragonfruit smoothie' }) });
  expect(parsed.nutrition_warnings).toEqual(['Dragonfruit smoothie']);
  await expect(demoApi('/logs', { method: 'POST', body: JSON.stringify({ meal_type: 'lunch', items: parsed.items, for_date: '2999-01-01' }) }))
    .rejects.toThrow('future');
});

test('suggestions honor dietary restrictions', async () => {
  await demoApi('/users/me', { method: 'PATCH', body: JSON.stringify({ dietary_restrictions: ['vegan', 'nut_free'] }) });
  const { items } = await demoApi('/recommendations');
  expect(items.length).toBeGreaterThan(0);
  expect(items.some((r) => /chicken|turkey|steak|salmon|egg|yogurt|cheese|almond|caesar/i.test(r.food_name))).toBe(false);
});
