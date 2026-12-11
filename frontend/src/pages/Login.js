import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AuthShell from '../components/AuthShell';
import { useAuth } from '../context/AuthContext';

export default function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');

  async function submit(e) {
    e.preventDefault();
    setErr('');
    try {
      const u = await login(email, password);
      nav(u.onboarding_completed ? '/dashboard' : '/onboarding', { replace: true });
    } catch (ex) {
      setErr(ex.message || 'Login failed');
    }
  }

  return (
    <AuthShell>
        <h2>Sign in</h2>
        <p className="muted">Welcome back. Pick up where you left off.</p>
        <form onSubmit={submit}>
          {err && <div className="error-banner">{err}</div>}
          <label>
            Email
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
            />
          </label>
          <label>
            Password
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
            />
          </label>
          <button type="submit" className="btn primary block">
            Log in
          </button>
        </form>
        <p className="auth-footer">
          New here? <Link to="/register">Create an account</Link>
        </p>
    </AuthShell>
  );
}
