import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, getToken, isDemo, setToken } from '../api';
import { clearDemo, DEMO_TOKEN, resetDemo } from '../demo/demoApi';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    const token = getToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const u = await api('/users/me');
      setUser(u);
    } catch {
      setToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = async (email, password) => {
    const { access_token } = await api('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setToken(access_token);
    const u = await api('/users/me');
    setUser(u);
    setLoading(false);
    return u;
  };

  const register = async (email, password) => {
    const { access_token } = await api('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setToken(access_token);
    const u = await api('/users/me');
    setUser(u);
    setLoading(false);
    return u;
  };

  // Public demo: a fresh, browser-local copy of the seeded account on every start.
  const startDemo = async () => {
    resetDemo();
    setToken(DEMO_TOKEN);
    const u = await api('/users/me');
    setUser(u);
    setLoading(false);
    return u;
  };

  const logout = async () => {
    if (isDemo()) clearDemo();
    try {
      await api('/auth/logout', { method: 'POST' });
    } catch {
      /* still clear local session */
    }
    setToken(null);
    setUser(null);
  };

  const value = useMemo(
    () => ({
      user,
      loading,
      login,
      register,
      startDemo,
      logout,
      refreshUser,
      setUser,
      isAuthenticated: !!user,
    }),
    [user, loading, refreshUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth outside AuthProvider');
  return ctx;
}
