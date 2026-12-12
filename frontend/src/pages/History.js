import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import Icon from '../components/Icon';
import UnitToggle from '../components/UnitToggle';
import { useAuth } from '../context/AuthContext';

const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function pad(n) { return String(n).padStart(2, '0'); }

function localToday() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function firstOfMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`;
}

function toISO(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function parseISO(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function startOfWeek(iso) {
  const d = parseISO(iso);
  d.setDate(d.getDate() - d.getDay());
  return toISO(d);
}

function shiftDays(iso, n) {
  const d = parseISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
}

function fmtDate(iso) {
  return parseISO(iso).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

function fmtShort(iso) {
  return parseISO(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

const MEAL_ORDER = ['breakfast', 'lunch', 'dinner', 'snacks', 'snack'];
const MEAL_LABEL = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snacks: 'Snacks', snack: 'Snacks' };

function mealRank(m) {
  const i = MEAL_ORDER.indexOf((m || '').toLowerCase());
  return i === -1 ? MEAL_ORDER.length : i;
}

function groupByMeal(entries) {
  const buckets = new Map();
  for (const e of entries) {
    const key = (e.meal_type || 'other').toLowerCase();
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(e);
  }
  // Within each meal, sort by created_at ascending (logged-first first).
  for (const list of buckets.values()) {
    list.sort((a, b) => (a.created_at || '').localeCompare(b.created_at || ''));
  }
  return [...buckets.entries()]
    .sort((a, b) => mealRank(a[0]) - mealRank(b[0]))
    .map(([meal, items]) => ({ meal, items }));
}

export default function History() {
  const [params, setParams] = useSearchParams();
  const initialTab = params.get('tab') === 'edit' ? 'edit' : 'view';
  const [tab, setTab] = useState(initialTab);
  const today = useMemo(localToday, []);
  const monthStart = useMemo(firstOfMonth, []);

  return (
    <div className="page">
      <h1>History</h1>

      <div className="range-toggle history-tabs">
        <button type="button" className={tab === 'view' ? 'active' : ''} onClick={() => { setTab('view'); setParams({}); }}>
          View History
        </button>
        <button type="button" className={tab === 'edit' ? 'active' : ''} onClick={() => { setTab('edit'); setParams({ tab: 'edit' }); }}>
          Edit History
        </button>
      </div>

      {tab === 'view' ? (
        <ViewHistory dateParam={params.get('date')} setParams={setParams} today={today} monthStart={monthStart} />
      ) : (
        <EditHistory today={today} monthStart={monthStart} initialDate={params.get('date') || today} />
      )}
    </div>
  );
}

function ViewHistory({ dateParam, setParams, today, monthStart }) {
  const defaultStart = useMemo(() => shiftDays(today, -7), [today]);
  const [startDate, setStartDate] = useState(dateParam || defaultStart);
  const [endDate, setEndDate] = useState(dateParam || today);
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');

  const load = useCallback(async (s, e) => {
    setErr('');
    setLoading(true);
    try {
      const tz = new Date().getTimezoneOffset();
      const data = await api(`/logs/history?start=${s}&end=${e}&tz=${tz}`);
      setEntries(data);
    } catch (ex) {
      setErr(ex.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (dateParam) {
      setStartDate(dateParam);
      setEndDate(dateParam);
      load(dateParam, dateParam);
    } else {
      load(startDate, endDate);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dateParam]);

  const byDate = entries.reduce((acc, e) => {
    // created_at is naive UTC; bucket by the viewer's local day, like the API's tz filter does.
    const t = e.created_at ? new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(e.created_at) ? e.created_at : `${e.created_at}Z`) : null;
    const d = t ? `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}` : '?';
    if (!acc[d]) acc[d] = { total: 0, items: [] };
    acc[d].total += e.total_calories;
    acc[d].items.push(e);
    return acc;
  }, {});

  return (
    <>
      <p className="muted">Complete breakdown for the date range you choose.</p>
      <div className="card filter-row">
        <label>
          From
          <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
        </label>
        <label>
          To
          <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        </label>
        <button type="button" className="btn primary" onClick={() => { setParams({}); load(startDate, endDate); }} disabled={loading}>
          {loading ? 'Loading…' : 'Apply'}
        </button>
      </div>
      {err && <div className="error-banner">{err}</div>}

      {Object.keys(byDate)
        .sort()
        .reverse()
        .map((date) => (
          <div key={date} className="card history-day">
            <div className="card-header">
              <h2>
                {fmtDate(date)} <span className="muted">· {byDate[date].total} kcal total</span>
              </h2>
            </div>
            {groupByMeal(byDate[date].items).map(({ meal, items }) => (
              <div key={meal} className="meal-group">
                <h3 className="meal-heading">{MEAL_LABEL[meal] || meal}</h3>
                <ul className="entry-list">
                  {items.map((e) => (
                    <li key={e.id} className="entry-row">
                      <span className="item-name">{e.description_text || e.items?.map((i) => i.name).join(', ')}</span>
                      <span className="item-kcal">{e.total_calories} kcal</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        ))}

      {entries.length === 0 && !loading && !err && <p className="muted">No entries in this range.</p>}
    </>
  );
}

function EditHistory({ today, monthStart, initialDate }) {
  const { user } = useAuth();
  const [selectedDate, setSelectedDate] = useState(initialDate);
  const [weekStart, setWeekStart] = useState(startOfWeek(initialDate));
  const [entries, setEntries] = useState([]);
  const [weights, setWeights] = useState([]); // all weight entries in last 365d
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [confirmEntry, setConfirmEntry] = useState(null); // entry pending deletion
  const [undoItem, setUndoItem] = useState(null); // { entry, date } — most recent delete
  const useMetric = user?.use_metric ?? false;

  const weekDays = useMemo(
    () => Array.from({ length: 7 }, (_, i) => shiftDays(weekStart, i)),
    [weekStart]
  );
  const weekEnd = weekDays[6];

  const load = useCallback(async (iso) => {
    setErr('');
    setLoading(true);
    try {
      const tz = new Date().getTimezoneOffset();
      const data = await api(`/logs/history?start=${iso}&end=${iso}&tz=${tz}`);
      setEntries(data);
    } catch (ex) {
      setErr(ex.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(selectedDate); }, [selectedDate, load]);

  // Load weight entries once (server returns up to 365 days) and filter per day.
  useEffect(() => {
    api('/weight?days=365').then(setWeights).catch(() => {});
  }, []);

  const dayWeight = weights.find((w) => w.recorded_for === selectedDate);

  async function performDelete(entry) {
    setConfirmEntry(null);
    try {
      await api(`/logs/${entry.id}`, { method: 'DELETE' });
      setUndoItem({ entry, date: selectedDate, at: Date.now() });
      load(selectedDate);
    } catch (ex) {
      setErr(ex.message);
    }
  }

  async function undoDelete() {
    if (!undoItem) return;
    const { entry, date } = undoItem;
    const tzOffset = new Date().getTimezoneOffset();
    setUndoItem(null);
    try {
      await api('/logs', {
        method: 'POST',
        body: JSON.stringify({
          meal_type: entry.meal_type,
          description_text: entry.description_text,
          items: entry.items || [],
          parse_confidence: entry.parse_confidence,
          confirmed: true,
          for_date: date,
          tz_offset: tzOffset,
        }),
      });
      load(selectedDate);
    } catch (ex) {
      setErr(`Undo failed: ${ex.message}`);
    }
  }

  useEffect(() => {
    if (!confirmEntry) return undefined;
    const onKey = (e) => e.key === 'Escape' && setConfirmEntry(null);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [confirmEntry]);

  // Auto-dismiss undo toast after 10 seconds
  useEffect(() => {
    if (!undoItem) return;
    const id = setTimeout(() => setUndoItem(null), 10000);
    return () => clearTimeout(id);
  }, [undoItem]);

  const totalKcal = entries.reduce((s, e) => s + e.total_calories, 0);
  const canEdit = selectedDate >= monthStart && selectedDate <= today;
  const canGoNextWeek = weekDays[0] < today;

  return (
    <>
      <div className="date-header-row">
        <p className="muted" style={{ margin: 0 }}>Edit one day at a time. Use the arrows to switch weeks.</p>
        <UnitToggle />
      </div>

      <div className="card">
        <div className="week-nav">
          <button
            type="button"
            className="btn ghost small week-nav-btn"
            aria-label="Previous week"
            onClick={() => setWeekStart(shiftDays(weekStart, -7))}
          >
            ‹
          </button>
          <strong className="week-nav-label">{fmtShort(weekStart)} – {fmtShort(weekEnd)}</strong>
          <button
            type="button"
            className="btn ghost small week-nav-btn"
            aria-label="Next week"
            disabled={!canGoNextWeek}
            onClick={() => setWeekStart(shiftDays(weekStart, 7))}
          >
            ›
          </button>
        </div>

        <div className="week-strip">
          {weekDays.map((iso, i) => {
            const isFuture = iso > today;
            const isSelected = iso === selectedDate;
            return (
              <button
                key={iso}
                type="button"
                className={`week-day ${isSelected ? 'selected' : ''} ${isFuture ? 'future' : ''}`}
                disabled={isFuture}
                onClick={() => setSelectedDate(iso)}
              >
                <div className="week-day-name">{DOW[i]}</div>
                <div className="week-day-num">{parseISO(iso).getDate()}</div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="card edit-day-card">
        <div className="card-header">
          <h2>{fmtDate(selectedDate)} <span className="muted">· {totalKcal} kcal total</span></h2>
        </div>
        <DayWeight
          date={selectedDate}
          canEdit={selectedDate >= monthStart && selectedDate <= today}
          existing={dayWeight}
          useMetric={useMetric}
          onChange={() => api('/weight?days=365').then(setWeights).catch(() => {})}
        />
        {!canEdit && (
          <p className="notice">You can only add new entries for dates within the current month.</p>
        )}
        {err && <div className="error-banner">{err}</div>}
        {loading && <p className="muted">Loading…</p>}
        {!loading && entries.length === 0 && <p className="muted">No entries logged.</p>}
        {groupByMeal(entries).map(({ meal, items }) => (
          <div key={meal} className="meal-group">
            <h3 className="meal-heading">{MEAL_LABEL[meal] || meal}</h3>
            <ul className="entry-list">
              {items.map((e) => (
                <li key={e.id} className="entry-row">
                  <span className="item-name">{e.description_text || e.items?.map((i) => i.name).join(', ')}</span>
                  <span className="item-kcal">{e.total_calories} kcal</span>
                  <button type="button" className="btn danger ghost small" onClick={() => setConfirmEntry(e)}>
                    Delete
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
        {canEdit && (
          <div className="edit-day-actions">
            <Link to={`/log?date=${selectedDate}`} className="btn primary">
              + Add food
            </Link>
          </div>
        )}
      </div>

      {confirmEntry && (
        <div
          className="bc-backdrop" role="dialog" aria-modal="true" aria-label="Delete entry"
          onClick={(e) => e.target === e.currentTarget && setConfirmEntry(null)}
        >
          <div className="confirm-panel">
            <h2>Delete this entry?</h2>
            <p className="muted small" style={{ margin: '0 0 0.75rem' }}>
              From {fmtDate(selectedDate)}
            </p>
            <div className="confirm-entry">
              <strong>{MEAL_LABEL[confirmEntry.meal_type] || confirmEntry.meal_type}</strong> · {confirmEntry.total_calories} kcal
              <p className="small muted" style={{ margin: '0.25rem 0 0' }}>
                {confirmEntry.description_text
                  || confirmEntry.items?.map((i) => i.name).join(', ')
                  || '(no description)'}
              </p>
            </div>
            <p className="muted small" style={{ marginTop: '0.75rem' }}>
              You'll have 10 seconds to undo.
            </p>
            <div className="btn-row">
              <button type="button" className="btn ghost" autoFocus onClick={() => setConfirmEntry(null)}>
                Cancel
              </button>
              <button type="button" className="btn danger" onClick={() => performDelete(confirmEntry)}>
                Delete entry
              </button>
            </div>
          </div>
        </div>
      )}

      {undoItem && (
        <div className="undo-toast" role="status" aria-live="polite">
          <span>
            Deleted <strong>{MEAL_LABEL[undoItem.entry.meal_type] || undoItem.entry.meal_type}</strong> from {fmtDate(undoItem.date)}
          </span>
          <button type="button" className="btn linkish" onClick={undoDelete}>Undo</button>
          <button type="button" className="btn linkish" aria-label="Dismiss" onClick={() => setUndoItem(null)}><Icon name="x" size={16} /></button>
        </div>
      )}
    </>
  );
}

function DayWeight({ date, canEdit, existing, useMetric, onChange }) {
  const unit = useMetric ? 'kg' : 'lb';
  const existingDisplay = existing
    ? (useMetric ? existing.weight_kg : existing.weight_kg * 2.20462)
    : null;
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState(existingDisplay != null ? existingDisplay.toFixed(1) : '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    setVal(existingDisplay != null ? existingDisplay.toFixed(1) : '');
    setEditing(false);
    setErr('');
  }, [date, existing?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Units flipped: convert what is in the field (saved or mid-edit) instead of reinterpreting it.
  const prevMetric = useRef(useMetric);
  useEffect(() => {
    if (prevMetric.current === useMetric) return;
    prevMetric.current = useMetric;
    setVal((v) => (v === '' || Number.isNaN(parseFloat(v)) ? v : (useMetric ? parseFloat(v) / 2.20462 : parseFloat(v) * 2.20462).toFixed(1)));
  }, [useMetric]);

  async function save() {
    const n = parseFloat(val);
    if (Number.isNaN(n) || n <= 0) { setErr('Enter a valid weight.'); return; }
    const kg = useMetric ? n : n / 2.20462;
    setBusy(true); setErr('');
    try {
      await api('/weight', {
        method: 'POST',
        body: JSON.stringify({ weight_kg: kg, for_date: date, tz_offset: new Date().getTimezoneOffset() }),
      });
      setEditing(false);
      onChange && onChange();
    } catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  }

  async function remove() {
    if (!existing) return;
    if (!window.confirm(`Remove weight entry for ${date}?`)) return;
    setBusy(true); setErr('');
    try {
      await api(`/weight/${existing.id}`, { method: 'DELETE' });
      onChange && onChange();
    } catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  }

  if (!canEdit && !existing) return null;

  if (!editing) {
    return (
      <div className="day-weight-row">
        <span className="muted small day-weight-label"><Icon name="scale" size={16} /> Weight</span>
        {existing ? (
          <>
            <strong>{existingDisplay.toFixed(1)} {unit}</strong>
            {canEdit && (
              <>
                <button type="button" className="btn linkish" onClick={() => setEditing(true)}>Edit</button>
                <button type="button" className="btn linkish danger" onClick={remove}>Remove</button>
              </>
            )}
          </>
        ) : (
          canEdit && (
            <button type="button" className="btn linkish" onClick={() => setEditing(true)}>
              + Add weight for this day
            </button>
          )
        )}
      </div>
    );
  }

  return (
    <div className="day-weight-row">
      <span className="muted small day-weight-label"><Icon name="scale" size={16} /> Weight</span>
      <input
        type="number" step="0.1" min="0"
        value={val} onChange={(e) => setVal(e.target.value)}
        style={{ width: '6rem' }}
        aria-label={`Weight in ${unit}`}
      />
      <span className="muted small">{unit}</span>
      <button type="button" className="btn primary small" disabled={busy} onClick={save}>
        {busy ? 'Saving…' : 'Save'}
      </button>
      <button type="button" className="btn ghost small" onClick={() => { setEditing(false); setErr(''); }}>
        Cancel
      </button>
      {err && <span className="error-banner" style={{ margin: 0 }}>{err}</span>}
    </div>
  );
}
