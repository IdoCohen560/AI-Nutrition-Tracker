import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Icon from './Icon';

const POINTS = [
  ['bowl', 'Type a meal in plain English', 'An LLM parser splits it into foods and portions, with a local parser as fallback.'],
  ['sparkle', 'Full label, not just calories', 'Macros plus 16 vitamins and minerals from USDA FoodData Central.'],
  ['flame', 'Suggestions that fit your day', 'Next-meal ideas from your own history, filtered by allergies and diet.'],
];

export function DemoButton({ className = 'btn primary demo-cta' }) {
  const { startDemo } = useAuth();
  const nav = useNavigate();
  const [busy, setBusy] = useState(false);
  async function go() {
    setBusy(true);
    await startDemo();
    nav('/dashboard', { replace: true });
  }
  return (
    <button type="button" className={className} onClick={go} disabled={busy}>
      {busy ? 'Opening demo…' : 'Try the demo'}
    </button>
  );
}

export default function AuthShell({ children }) {
  return (
    <main className="auth-page">
      <section className="auth-pitch" aria-labelledby="pitch-title">
        <img src="/logo512.png" alt="NutriBoo AI mascot holding a salad bowl" className="auth-mascot" width="120" height="120" />
        <h1 id="pitch-title">Know what&apos;s on your plate, down to the zinc.</h1>
        <ul className="pitch-points">
          {POINTS.map(([icon, title, body]) => (
            <li key={title}>
              <span className="pitch-icon"><Icon name={icon} size={20} /></span>
              <div>
                <strong>{title}</strong>
                <p>{body}</p>
              </div>
            </li>
          ))}
        </ul>
        <div className="pitch-cta">
          <DemoButton />
          <span className="muted small">No sign-up. Two weeks of sample meals, ready to explore.</span>
        </div>
      </section>
      <div className="auth-card">{children}</div>
    </main>
  );
}
