import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { isDemo } from '../api';
import { useAuth } from '../context/AuthContext';
import Icon from './Icon';

const LINKS = [
  { to: '/dashboard', label: 'Today', icon: 'home' },
  { to: '/log', label: 'Log food', icon: 'plus' },
  { to: '/history', label: 'History', icon: 'history' },
  { to: '/settings', label: 'Settings', icon: 'settings' },
];

export default function AppLayout() {
  const { logout, user, startDemo } = useAuth();
  const isAdmin = user && (user.role === 'admin' || user.role === 'super_admin');
  const nav = useNavigate();
  const demo = isDemo();
  const links = isAdmin ? [...LINKS, { to: '/admin', label: 'Admin', icon: 'shield' }] : LINKS;

  async function handleLogout() {
    await logout();
    nav('/login', { replace: true });
  }

  async function handleReset() {
    await startDemo();
    nav('/dashboard', { replace: true });
    window.location.reload();
  }

  return (
    <div className="shell">
      <header className="top-nav">
        <NavLink to="/dashboard" className="brand">
          <img src="/logo192.png" alt="" className="brand-logo" />
          <span>NutriBoo AI</span>
        </NavLink>
        <nav className="nav-links" aria-label="Main">
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.to === '/dashboard'}>
              <Icon name={l.icon} />
              <span>{l.label}</span>
            </NavLink>
          ))}
        </nav>
        <button type="button" className="btn linkish nav-logout" onClick={handleLogout}>
          <Icon name="logout" />
          <span>{demo ? 'Exit demo' : 'Log out'}</span>
        </button>
      </header>
      {demo && (
        <div className="demo-bar" role="status">
          <span>
            <strong>Demo data, stored in your browser.</strong> Explore and log freely; nothing is sent to a server.
          </span>
          <button type="button" className="btn linkish small" onClick={handleReset}>
            <Icon name="reset" size={16} /> Reset demo
          </button>
        </div>
      )}
      <main className="main-content">
        <Outlet />
      </main>
      <nav className="tab-bar" aria-label="Main">
        {links.map((l) => (
          <NavLink key={l.to} to={l.to} end={l.to === '/dashboard'}>
            <Icon name={l.icon} size={22} />
            <span>{l.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
