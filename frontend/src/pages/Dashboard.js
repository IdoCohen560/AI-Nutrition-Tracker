import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import Calendar from '../components/Calendar';
import Icon from '../components/Icon';
import UnitToggle from '../components/UnitToggle';
import { AdaptiveTargetCard, FastingCard, StatsCard, StepsCard, WaterCard, WeightCard } from '../components/Wellness';
import { useAuth } from '../context/AuthContext';

const MEAL_ORDER = ['breakfast', 'lunch', 'dinner', 'snacks'];
const MEAL_LABEL = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snacks: 'Snacks' };
// Validated with the dataviz palette checker against the card surface (see App.css --chart-*).
const MACROS = [
  { key: 'protein', label: 'Protein', kcal: 4, color: 'var(--chart-protein)' },
  { key: 'carbs', label: 'Carbs', kcal: 4, color: 'var(--chart-carbs)' },
  { key: 'fat', label: 'Fat', kcal: 9, color: 'var(--chart-fat)' },
];

function fmtNum(n, digits = 0) {
  if (n == null) return '–';
  return Number(n).toLocaleString(undefined, { maximumFractionDigits: digits });
}

function fmtDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
}

function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function qtyLabel(q) {
  if (!q) return null;
  return /^\s*\d+(?:\.\d+)?\s*$/.test(String(q)) ? `× ${String(q).trim()}` : q;
}

export default function Dashboard() {
  const today = todayISO();
  const [params, setParams] = useSearchParams();
  const urlDate = params.get('date');
  const range = params.get('range') === 'weekly' ? 'weekly' : 'daily';
  const date = urlDate && urlDate <= today ? urlDate : today;
  const { user, refreshUser } = useAuth();
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [weightVersion, setWeightVersion] = useState(0);

  const setRange = (r) => {
    const next = new URLSearchParams(params);
    if (r === 'daily') next.delete('range'); else next.set('range', r);
    setParams(next, { replace: true });
  };

  const load = useCallback(async () => {
    setErr('');
    try {
      const tz = new Date().getTimezoneOffset();
      setData(await api(`/dashboard/breakdown?date=${date}&range=${range}&tz=${tz}`));
    } catch (ex) {
      setErr(ex.message);
    }
  }, [date, range]);

  useEffect(() => { load(); }, [load]);

  const isToday = date === today;
  const hasMicros = data?.micros?.some((m) => m.amount > 0);

  return (
    <div className="page dashboard">
      <div className="page-head">
        <div>
          <p className="eyebrow">{isToday ? 'Today' : 'Looking back'}{range === 'weekly' ? ' · last 7 days' : ''}</p>
          <h1>{fmtDate(date)}</h1>
          {!isToday && (
            <button type="button" className="btn ghost small" onClick={() => setParams({}, { replace: true })}>
              Back to today
            </button>
          )}
        </div>
        <div className="page-head-controls">
          <div className="range-toggle small" role="group" aria-label="Range">
            <button type="button" aria-pressed={range === 'daily'} className={range === 'daily' ? 'active' : ''} onClick={() => setRange('daily')}>Day</button>
            <button type="button" aria-pressed={range === 'weekly'} className={range === 'weekly' ? 'active' : ''} onClick={() => setRange('weekly')}>Week</button>
          </div>
          <UnitToggle />
        </div>
      </div>

      {err && <div className="error-banner">{err}</div>}
      {!data && !err && <div className="skeleton-grid"><div /><div /><div /></div>}

      {data && (
        <>
          <div className="summary-grid">
            <CaloriesCard cal={data.calories} range={range} />
            <MacroCard macros={data.macros} />
            <StatsCard refreshKey={data.calories?.consumed || 0} />
          </div>

          {range === 'daily' && (
            <section className="meals-section" aria-labelledby="meals-title">
              <div className="section-head">
                <h2 id="meals-title">Meals</h2>
                <Link to={`/log${isToday ? '' : `?date=${date}`}`} className="btn primary small">
                  <Icon name="plus" size={16} /> Log food
                </Link>
              </div>
              <div className="meals-grid">
                {MEAL_ORDER.map((mt) => (
                  <MealCard key={mt} mt={mt} meal={data.meals?.[mt]} date={date} isToday={isToday} />
                ))}
              </div>
              {isToday && <Suggestions refreshKey={data.calories?.consumed || 0} />}
            </section>
          )}

          {hasMicros && <MicrosCard micros={data.micros} range={range} />}
        </>
      )}

      <section aria-labelledby="wellness-title">
        <div className="section-head"><h2 id="wellness-title">Wellness</h2></div>
        <div className="wellness-grid">
          <WaterCard user={user} onUpdated={refreshUser} date={isToday ? undefined : date} />
          <StepsCard date={isToday ? undefined : date} />
          <FastingCard />
          <AdaptiveTargetCard refreshKey={weightVersion} user={user} onApplied={() => { refreshUser(); load(); }} />
        </div>
        <WeightCard user={user} onSaved={() => { refreshUser(); setWeightVersion((v) => v + 1); }} />
      </section>

      <Calendar />
    </div>
  );
}

function CaloriesCard({ cal, range }) {
  const budget = cal?.budget;
  const pct = budget ? Math.min(1, Math.max(0, cal.net / budget)) : 0;
  const over = cal?.state === 'over';
  const r = 52;
  const c = 2 * Math.PI * r;
  return (
    <div className="card calories-card">
      <h2 className="card-title">Calories</h2>
      <div className="calories-body">
        <div className="ring" role="img" aria-label={budget ? `${fmtNum(cal.net)} of ${fmtNum(budget)} kcal eaten` : `${fmtNum(cal?.net)} kcal eaten`}>
          <svg viewBox="0 0 120 120" width="136" height="136" aria-hidden="true">
            <circle cx="60" cy="60" r={r} className="ring-track" />
            <circle
              cx="60" cy="60" r={r}
              className={`ring-fill ${over ? 'over' : ''}`}
              strokeDasharray={`${pct * c} ${c}`}
              transform="rotate(-90 60 60)"
            />
          </svg>
          <div className="ring-center">
            <strong className="ring-num">{cal?.delta != null ? fmtNum(Math.abs(cal.delta)) : fmtNum(cal?.net)}</strong>
            <span>{cal?.delta == null ? 'kcal eaten' : over ? 'kcal over' : 'kcal left'}</span>
          </div>
        </div>
        <dl className="kv">
          <div><dt>Eaten</dt><dd>{fmtNum(cal?.consumed)}</dd></div>
          <div><dt>{range === 'weekly' ? 'Weekly budget' : 'Budget'}</dt><dd>{fmtNum(budget)}</dd></div>
          {cal?.burned > 0 && <div><dt>Burned</dt><dd>{fmtNum(cal.burned)}</dd></div>}
        </dl>
      </div>
      {budget == null && <p className="notice">Set a daily goal in Settings to track your budget.</p>}
    </div>
  );
}

function MacroCard({ macros }) {
  const kcal = MACROS.map((m) => (macros?.[m.key]?.grams || 0) * m.kcal);
  const total = kcal.reduce((a, b) => a + b, 0);
  return (
    <div className="card macro-card">
      <h2 className="card-title">Macros</h2>
      {total === 0 ? (
        <p className="muted">Log a meal to see your protein, carb and fat split.</p>
      ) : (
        <>
          <div className="macro-bar" role="img" aria-label={MACROS.map((m, i) => `${m.label} ${Math.round((kcal[i] / total) * 100)}%`).join(', ')}>
            {MACROS.map((m, i) => kcal[i] > 0 && (
              <span key={m.key} style={{ flexGrow: kcal[i], background: m.color }} title={`${m.label}: ${Math.round((kcal[i] / total) * 100)}% of calories`} />
            ))}
          </div>
          <ul className="macro-legend">
            {MACROS.map((m, i) => (
              <li key={m.key} className="macro-row">
                <span className="macro-dot" style={{ background: m.color }} />
                <span className="macro-label">{m.label}</span>
                <span className="macro-val">{fmtNum(macros[m.key]?.grams, 1)} g</span>
                <span className="macro-dv">{Math.round((kcal[i] / total) * 100)}%</span>
              </li>
            ))}
          </ul>
          <dl className="kv compact">
            <div><dt>Fiber</dt><dd>{fmtNum(macros.fiber?.grams, 1)} g</dd></div>
            <div><dt>Sugars</dt><dd>{fmtNum(macros.sugars?.grams, 1)} g</dd></div>
            <div><dt>Sat. fat</dt><dd>{fmtNum(macros.saturated_fat?.grams, 1)} g</dd></div>
            <div><dt>Sodium</dt><dd>{fmtNum(macros.sodium?.mg)} mg</dd></div>
            <div><dt>Cholesterol</dt><dd>{fmtNum(macros.cholesterol?.mg)} mg</dd></div>
          </dl>
        </>
      )}
    </div>
  );
}

function MealCard({ mt, meal = { calories: 0, items: [] }, date, isToday }) {
  const logHref = `/log?meal=${mt === 'snacks' ? 'snack' : mt}${isToday ? '' : `&date=${date}`}`;
  return (
    <div className="card meal-card">
      <div className="card-header">
        <h3>{MEAL_LABEL[mt]}</h3>
        <span className="meal-kcal">{fmtNum(meal.calories)} kcal</span>
      </div>
      {meal.items?.length > 0 ? (
        <ul className="item-list">
          {meal.items.map((it, i) => (
            <li key={i}>
              <span className="item-name">
                {it.name}
                {qtyLabel(it.quantity) && <span className="muted small"> · {qtyLabel(it.quantity)}</span>}
              </span>
              <span className="item-kcal">{fmtNum(it.calories)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted small empty-meal">
          {mt === 'snacks' && meal.suggested_calories ? `Room for about ${meal.suggested_calories} kcal.` : 'Nothing logged yet.'}
        </p>
      )}
      <Link to={logHref} className="btn linkish small add-link" aria-label={`Add food to ${MEAL_LABEL[mt]}`}>
        <Icon name="plus" size={16} /> Add
      </Link>
    </div>
  );
}

const mealNow = () => { const h = new Date().getHours(); return h < 11 ? 'breakfast' : h < 16 ? 'lunch' : h < 21 ? 'dinner' : 'snack'; };

function Suggestions({ refreshKey }) {
  const [recs, setRecs] = useState(null);
  useEffect(() => {
    api('/recommendations').then(setRecs).catch(() => setRecs(null));
  }, [refreshKey]);
  if (!recs?.items?.length) return null;
  return (
    <div className="card suggestions">
      <div className="card-header">
        <h3><Icon name="sparkle" size={18} /> Suggested next</h3>
        <span className="muted small">{fmtNum(recs.remaining_calories)} kcal left today</span>
      </div>
      <ul className="rec-list">
        {recs.items.map((r) => (
          <li key={r.food_name}>
            <div>
              <strong>{r.food_name}</strong>
              <span className="muted small">{r.estimated_calories} kcal · {fmtNum(r.protein_g, 1)} g protein</span>
            </div>
            <Link className="btn ghost small" to={`/log?meal=${mealNow()}&text=${encodeURIComponent(r.food_name)}`}>Log it</Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function MicrosCard({ micros, range }) {
  const groups = [['Vitamins', micros.slice(0, 11)], ['Minerals', micros.slice(11)]];
  return (
    <section className="card micros-card" aria-labelledby="micros-title">
      <div className="card-header">
        <h2 id="micros-title" className="card-title">Vitamins &amp; minerals</h2>
        <span className="muted small">% of FDA daily value{range === 'weekly' ? ' × 7' : ''}</span>
      </div>
      {groups.map(([title, list]) => (
        <div key={title} className="micro-group">
          <h3 className="micro-group-title">{title}</h3>
          <ul className="micro-grid">
            {list.map((m) => (
              <li key={m.label} className="micro-row" title={`${m.label}: ${fmtNum(m.amount, 1)} ${m.unit} of ${fmtNum(m.dv_amount)} ${m.unit}`}>
                <div className="label-line">
                  <span className="label">{m.label}</span>
                  <span className="value">{m.pct_dv ?? 0}%</span>
                </div>
                <div className="micro-bar" aria-hidden="true">
                  <span className={m.pct_dv >= 100 ? 'hit' : ''} style={{ width: `${Math.min(100, m.pct_dv || 0)}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
