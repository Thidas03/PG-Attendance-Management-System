import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);

  const checkAuth = useCallback(async () => {
    try {
      const setupRes = await api.get('/auth/setup-status');
      if (setupRes.data.needsSetup) {
        setNeedsSetup(true);
        setUser(null);
        setLoading(false);
        return;
      }
      setNeedsSetup(false);

      const token = localStorage.getItem('pg_token');
      if (!token) {
        setUser(null);
        setLoading(false);
        return;
      }

      const meRes = await api.get('/auth/me');
      setUser(meRes.data.user);
    } catch {
      localStorage.removeItem('pg_token');
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  const login = async (username, password) => {
    const res = await api.post('/auth/login', { username, password });
    localStorage.setItem('pg_token', res.data.token);
    setUser(res.data.user);
    setNeedsSetup(false);
    return res.data.user;
  };

  const setupAdmin = async (name, username, password) => {
    const res = await api.post('/auth/setup', { name, username, password });
    localStorage.setItem('pg_token', res.data.token);
    setUser(res.data.user);
    setNeedsSetup(false);
    return res.data.user;
  };

  const register = async (name, username, password, role = 'ADMIN') => {
    const res = await api.post('/auth/register', { name, username, password, role });
    localStorage.setItem('pg_token', res.data.token);
    setUser(res.data.user);
    setNeedsSetup(false);
    return res.data.user;
  };

  const logout = () => {
    localStorage.removeItem('pg_token');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, needsSetup, login, setupAdmin, register, logout, checkAuth }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
