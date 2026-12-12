import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api, isDemo } from '../api';
import Icon from '../components/Icon';

function localToday() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function firstOfMonth() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

// Parse a leading numeric quantity out of whatever the parser returned.
// "3 eggs" -> 3, "1 cup rice" -> 1, "1/2 banana" -> 0.5, null/garbage -> 1.
function qtyCount(q) {
  if (q == null) return 1;
  const s = String(q).trim();
  if (!s) return 1;
  // A bare weight like "156g" is the API's default single serving, not 156 servings.
  if (/^\d+(?:\.\d+)?\s*g$/i.test(s)) return 1;
  const frac = s.match(/^(\d+)\s*\/\s*(\d+)/);
  if (frac) { const b = Number(frac[2]); return b ? Number(frac[1]) / b : 1; }
  const num = s.match(/^(\d+(?:\.\d+)?)/);
  if (num) return Number(num[1]);
  if (/^(a|an|one)\b/i.test(s)) return 1;
  if (/^half\b/i.test(s)) return 0.5;
  return 1;
}

// Swap the count in a parsed quantity and keep its unit: ("5 oz Salmon", 6) -> "6 oz Salmon".
function withCount(q, n) {
  const s = String(q ?? '').trim();
  const g = s.match(/^(\d+(?:\.\d+)?)\s*g$/i); // bare weight = one serving
  if (g) return `${Math.round(n * Number(g[1]))}g`;
  const lead = s.match(/^(?:\d+\s*\/\s*\d+|\d+(?:\.\d+)?|(?:a|an|one|half)\b)\s*(.*)$/i);
  return lead ? `${n} ${lead[1]}`.trim() : String(n);
}

const EXAMPLES = ['2 eggs, toast and black coffee', '5 oz salmon with 1 cup brown rice and broccoli', 'greek yogurt with blueberries and granola'];

const MEALS = [
  { value: 'breakfast', label: 'Breakfast' },
  { value: 'lunch', label: 'Lunch' },
  { value: 'dinner', label: 'Dinner' },
  { value: 'snack', label: 'Snack' },
];

export default function LogFood() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const today = useMemo(localToday, []);
  const minDate = useMemo(firstOfMonth, []);
  const initialDate = (() => {
    const q = params.get('date');
    if (q && q >= minDate && q <= today) return q;
    return today;
  })();
  const initialMeal = ['breakfast', 'lunch', 'dinner', 'snack'].includes(params.get('meal'))
    ? params.get('meal')
    : 'lunch';
  const [forDate, setForDate] = useState(initialDate);
  const [mealType, setMealType] = useState(initialMeal);
  const [text, setText] = useState(() => params.get('text') || '');
  const [items, setItems] = useState([]);
  const [parseConfidence, setParseConfidence] = useState(null);
  const [requiresConfirmation, setRequiresConfirmation] = useState(false);
  const [nutritionWarnings, setNutritionWarnings] = useState([]);
  const [nlpError, setNlpError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [recent, setRecent] = useState([]);
  const [favorites, setFavorites] = useState([]);
  const [listening, setListening] = useState(false);
  const [recipeUrl, setRecipeUrl] = useState('');
  const [recipeTitle, setRecipeTitle] = useState('');
  const recogRef = useRef(null);
  const reviewRef = useRef(null);

  // The review table (and its Save button) renders below the fold; bring it into view once items arrive.
  useEffect(() => {
    if (items.length) reviewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [items.length]);

  useEffect(() => {
    api('/stats?tz=' + new Date().getTimezoneOffset()).then((s) => setRecent(s.recent_foods || [])).catch(() => {});
    api('/favorites').then(setFavorites).catch(() => {});
  }, []);

  function appendToText(s) {
    setText((cur) => (cur ? `${cur}, ${s}` : s));
  }

  async function toggleFavorite(name) {
    const exists = favorites.some((f) => f.toLowerCase() === name.toLowerCase());
    const next = exists ? favorites.filter((f) => f.toLowerCase() !== name.toLowerCase()) : [...favorites, name];
    setFavorites(next);
    try { await api('/favorites', { method: 'PUT', body: JSON.stringify({ foods: next }) }); } catch { /* ignore */ }
  }

  function startVoice() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { setErr('Voice not supported in this browser. Use Chrome or Edge.'); return; }
    if (listening) { recogRef.current?.stop(); return; }
    const r = new SR();
    r.continuous = false;
    r.interimResults = false;
    r.lang = 'en-US';
    r.onresult = (ev) => {
      const t = Array.from(ev.results).map((res) => res[0].transcript).join(' ');
      setText((cur) => (cur ? `${cur} ${t}` : t));
    };
    r.onend = () => setListening(false);
    r.onerror = (e) => { setErr(`Voice error: ${e.error || 'unknown'}`); setListening(false); };
    recogRef.current = r;
    setListening(true);
    setErr('');
    r.start();
  }

  async function parseMeal() {
    setErr('');
    setNlpError(null);
    setBusy(true);
    try {
      const res = await api('/logs/parse', {
        method: 'POST',
        body: JSON.stringify({ text, meal_type: mealType }),
      });
      if (res.nlp_error) {
        setNlpError(res.nlp_error);
        setItems([]);
        setParseConfidence(null);
        setRequiresConfirmation(false);
        setNutritionWarnings([]);
        return;
      }
      setItems(res.items || []);
      setParseConfidence(res.parse_confidence);
      setRequiresConfirmation(res.requires_confirmation);
      setNutritionWarnings(res.nutrition_warnings || []);
    } catch (ex) {
      setErr(ex.message);
    } finally {
      setBusy(false);
    }
  }

  async function importRecipe() {
    if (!recipeUrl.trim()) return;
    setErr(''); setBusy(true);
    try {
      const res = await api('/logs/import-recipe', {
        method: 'POST',
        body: JSON.stringify({ url: recipeUrl.trim() }),
      });
      if (!res.found) {
        setErr(res.error || 'No recipe data found at that URL.');
        return;
      }
      setItems(res.items || []);
      setRecipeTitle(res.title || '');
      if (res.title) setText(res.title);
      setNutritionWarnings(res.nutrition_warnings || []);
      setParseConfidence(1.0);
      setRequiresConfirmation(false);
    } catch (ex) { setErr(ex.message); }
    finally { setBusy(false); }
  }

  function updateItem(idx, field, value) {
    setItems((prev) => {
      const next = [...prev];
      next[idx] = { ...next[idx], [field]: value };
      return next;
    });
  }

  // Apply a pending Qty edit: same item if unchanged/invalid, else the server's rescaled item (unit kept).
  async function applyDraft({ qtyDraft, ...it }) {
    const n = Number(qtyDraft);
    if (qtyDraft == null || !(n > 0) || n === qtyCount(it.quantity)) return it;
    return api('/logs/rescale', {
      method: 'POST',
      body: JSON.stringify({ name: it.name, quantity: withCount(it.quantity, n) }),
    });
  }

  async function rescaleItem(idx) {
    const it = items[idx];
    if (!it || it.qtyDraft == null) return;
    let next;
    try { next = await applyDraft(it); } catch (ex) { setErr(ex.message); next = { ...it, qtyDraft: undefined }; }
    setItems((prev) => prev.map((p, i) => (i === idx && p === it ? next : p))); // drop if the row changed meanwhile
  }

  async function saveEntry() {
    setErr('');
    if (!items.length) {
      setErr('Parse a meal first or add items manually after parse.');
      return;
    }
    setBusy(true);
    try {
      const tzOffset = new Date().getTimezoneOffset();
      // Save can be clicked straight from a Qty field, before its blur rescale lands; apply drafts here too.
      const finalItems = await Promise.all(items.map(applyDraft));
      // One log entry per parsed item — keeps History rows granular.
      for (const item of finalItems) {
        await api('/logs', {
          method: 'POST',
          body: JSON.stringify({
            meal_type: mealType,
            description_text: item.name,
            items: [item],
            parse_confidence: parseConfidence,
            confirmed: true,
            for_date: forDate,
            tz_offset: tzOffset,
          }),
        });
      }
      nav(forDate === today ? '/dashboard' : `/history?tab=edit&date=${forDate}`);
    } catch (ex) {
      setErr(ex.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <p className="eyebrow">Log food</p>
          <h1>What did you eat?</h1>
          <p className="muted lede">Describe it in plain English. We split it into foods and portions, then look up the nutrition.</p>
        </div>
      </div>

      <div className="card log-card">
        <label className="meal-text">
          Your meal
          <textarea
            rows={3}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="e.g. 2 eggs, toast with butter, and black coffee"
          />
        </label>
        {!text && (
          <div className="quick-row">
            <span className="muted small">Try:</span>
            {EXAMPLES.map((ex) => (
              <button key={ex} type="button" className="chip" onClick={() => setText(ex)}>{ex}</button>
            ))}
          </div>
        )}
        <div className="log-meta">
        <label>
          Date
          <input
            type="date"
            value={forDate}
            min={minDate}
            max={today}
            onChange={(e) => setForDate(e.target.value)}
          />
        </label>
        <label>
          Meal type
          <select value={mealType} onChange={(e) => setMealType(e.target.value)}>
            {MEALS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
        </div>
        {favorites.length > 0 && (
          <div className="quick-row">
            <span className="muted small">Favorites:</span>
            {favorites.map((f) => (
              <button key={f} type="button" className="chip" onClick={() => appendToText(f)}>{f}</button>
            ))}
          </div>
        )}
        {recent.length > 0 && (
          <div className="quick-row">
            <span className="muted small">Recent:</span>
            {recent.slice(0, 8).map((f) => {
              const fav = favorites.some((x) => x.toLowerCase() === f.toLowerCase());
              return (
                <span key={f} className="chip-recent">
                  <button type="button" className="chip" onClick={() => appendToText(f)}>{f}</button>
                  <button type="button" className={`star ${fav ? 'on' : ''}`} aria-pressed={fav} aria-label={fav ? `Remove ${f} from favorites` : `Add ${f} to favorites`} onClick={() => toggleFavorite(f)}>
                    <Icon name="star" size={16} filled={fav} />
                  </button>
                </span>
              );
            })}
          </div>
        )}
        <div className="btn-row">
          <button type="button" className="btn primary" disabled={busy || !text.trim()} onClick={parseMeal}>
            {busy ? 'Working…' : 'Parse & preview'}
          </button>
          <button type="button" className={`btn ghost ${listening ? 'active' : ''}`} onClick={startVoice}>
            <Icon name="mic" size={18} /> {listening ? 'Listening…' : 'Voice'}
          </button>
        </div>
        {!isDemo() && <details className="recipe-import">
          <summary className="muted small"><Icon name="link" size={16} /> Import from a recipe URL</summary>
          <div className="btn-row" style={{ marginTop: '0.75rem' }}>
            <input
              type="url"
              value={recipeUrl}
              onChange={(e) => setRecipeUrl(e.target.value)}
              placeholder="https://example.com/chicken-stir-fry"
              style={{ flex: '2 1 280px' }}
            />
            <button type="button" className="btn primary" disabled={busy || !recipeUrl.trim()} onClick={importRecipe}>
              {busy ? 'Importing…' : 'Import'}
            </button>
          </div>
          {recipeTitle && <p className="muted small">Loaded: {recipeTitle}</p>}
        </details>}
        {nlpError && <div className="error-banner">{nlpError}</div>}
        {err && <div className="error-banner">{err}</div>}
      </div>

      {nutritionWarnings.length > 0 && (
        <div className="notice">
          We estimated nutrition for {nutritionWarnings.join(', ')}. Check the numbers below before saving.
        </div>
      )}

      {items.length > 0 && (
        <div className="card" ref={reviewRef} style={{ scrollMarginTop: '5rem' }}>
          <h2>Review items</h2>
          {requiresConfirmation && (
            <p className="notice">
              Parse confidence is below 80%. Check the items before saving.
            </p>
          )}
          <p className="muted small" style={{ marginTop: 0 }}>
            <em>Qty</em> is the number of servings of this food. Change it and nutrition auto-rescales.
          </p>
          <div className="table-scroll">
          <table className="data-table review-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Qty</th>
                <th>kcal</th>
                <th><abbr title="Protein (g)">P</abbr></th>
                <th><abbr title="Carbs (g)">C</abbr></th>
                <th><abbr title="Fat (g)">F</abbr></th>
              </tr>
            </thead>
            <tbody>
              {items.map((it, i) => (
                <tr key={i}>
                  <td>
                    <input
                      className="table-input"
                      value={it.name}
                      aria-label={`Food name for ${it.name}`}
                      onChange={(e) => updateItem(i, 'name', e.target.value)}
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      min="0"
                      step="0.5"
                      className="table-input narrow"
                      value={it.qtyDraft ?? qtyCount(it.quantity)}
                      aria-label={`Servings for ${it.name}`}
                      onChange={(e) => updateItem(i, 'qtyDraft', e.target.value)}
                      onBlur={() => rescaleItem(i)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); }
                      }}
                      title="Number of servings — Tab or Enter to rescale"
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      className="table-input narrow"
                      value={it.calories}
                      aria-label={`Calories for ${it.name}`}
                      onChange={(e) => updateItem(i, 'calories', Number(e.target.value))}
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      step="0.1"
                      className="table-input narrow"
                      value={it.protein_g}
                      aria-label={`Protein grams for ${it.name}`}
                      onChange={(e) => updateItem(i, 'protein_g', Number(e.target.value))}
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      step="0.1"
                      className="table-input narrow"
                      value={it.carbs_g}
                      aria-label={`Carbs grams for ${it.name}`}
                      onChange={(e) => updateItem(i, 'carbs_g', Number(e.target.value))}
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      step="0.1"
                      className="table-input narrow"
                      value={it.fat_g}
                      aria-label={`Fat grams for ${it.name}`}
                      onChange={(e) => updateItem(i, 'fat_g', Number(e.target.value))}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">Total</th>
                <td />
                <td>{Math.round(items.reduce((a, it) => a + (Number(it.calories) || 0), 0))}</td>
                {['protein_g', 'carbs_g', 'fat_g'].map((k) => (
                  <td key={k}>{Math.round(items.reduce((a, it) => a + (Number(it[k]) || 0), 0) * 10) / 10}</td>
                ))}
              </tr>
            </tfoot>
          </table>
          </div>
          <div className="btn-row">
            <button type="button" className="btn primary" disabled={busy} onClick={saveEntry}>
              Save log entry
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
