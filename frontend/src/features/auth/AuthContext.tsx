import { ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api, setUnauthorizedHandler, tokenStore } from '../../services/apiClient';
import type { AuthResult, User } from '../../types/api';

interface AuthValue {
  user: User | null;
  token: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (name: string, email: string, password: string) => Promise<User>;
  logout: (expired?: boolean) => void;
}
const Ctx = createContext<AuthValue | null>(null);
export const EXPIRED_KEY = 'sessionExpired';

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [token, setToken] = useState<string | null>(() => tokenStore.get());
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(() => !!tokenStore.get());

  const logout = useCallback((expired = false) => {
    tokenStore.clear();
    setToken(null);
    setUser(null);
    qc.clear();
    if (expired) sessionStorage.setItem(EXPIRED_KEY, '1');
  }, [qc]);

  useEffect(() => { setUnauthorizedHandler(() => logout(true)); }, [logout]);

  useEffect(() => {
    if (!token) { setLoading(false); return; }
    api<{ user: User }>('/api/auth/me')
      .then((r) => setUser(r.user))
      .catch(() => { /* 401 handler clears the session */ })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const finish = (r: AuthResult) => { tokenStore.set(r.token); setToken(r.token); setUser(r.user); return r.user; };
  const value = useMemo<AuthValue>(() => ({
    user, token, loading, logout,
    login: async (email, password) => finish(await api<AuthResult>('/api/auth/login', { method: 'POST', body: { email, password } })),
    register: async (name, email, password) => finish(await api<AuthResult>('/api/auth/register', { method: 'POST', body: { name, email, password } })),
  }), [user, token, loading, logout]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth outside AuthProvider');
  return v;
}
