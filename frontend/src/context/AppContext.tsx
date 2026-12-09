import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { translate, type Language, type TranslationKey } from '../i18n/translations';
import type { User } from '../types';

const API_BASE = import.meta.env.VITE_API_URL ?? '';

interface AppContextValue {
  user: User | null;
  token: string | null;
  lang: Language;
  setLang: (lang: Language) => void;
  t: (key: TranslationKey) => string;
  setAuth: (token: string, user: User) => void;
  logout: () => void;
  apiFetch: <T = unknown>(path: string, init?: RequestInit) => Promise<T>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('tsb_token'));
  const [user, setUser] = useState<User | null>(() => {
    const raw = localStorage.getItem('tsb_user');
    if (!raw) return null;
    try {
      return JSON.parse(raw) as User;
    } catch {
      return null;
    }
  });
  const [lang, setLangState] = useState<Language>(
    () => (localStorage.getItem('tsb_lang') as Language) || 'en',
  );

  const setLang = useCallback((next: Language) => {
    setLangState(next);
    localStorage.setItem('tsb_lang', next);
  }, []);

  const setAuth = useCallback((newToken: string, newUser: User) => {
    setToken(newToken);
    setUser(newUser);
    localStorage.setItem('tsb_token', newToken);
    localStorage.setItem('tsb_user', JSON.stringify(newUser));
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
    localStorage.removeItem('tsb_token');
    localStorage.removeItem('tsb_user');
  }, []);

  const t = useCallback((key: TranslationKey) => translate(lang, key), [lang]);

  const apiFetch = useCallback(
    async <T = unknown>(path: string, init: RequestInit = {}): Promise<T> => {
      const headers = new Headers(init.headers);
      if (!headers.has('Content-Type') && init.body) {
        headers.set('Content-Type', 'application/json');
      }
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      const res = await fetch(`${API_BASE}${path}`, { ...init, headers });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 401 && token) {
          logout();
        }
        const message = (data as { error?: string }).error || `Request failed (${res.status})`;
        throw new Error(message);
      }
      return data as T;
    },
    [token, logout],
  );

  useEffect(() => {
    if (!token) return;
    apiFetch<{ user: User }>('/api/auth/me')
      .then((res) => {
        setUser(res.user);
        localStorage.setItem('tsb_user', JSON.stringify(res.user));
      })
      .catch(() => {
        // Handled by apiFetch 401 logout
      });
  }, [token, apiFetch]);

  return (
    <AppContext.Provider value={{ user, token, lang, setLang, t, setAuth, logout, apiFetch }}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
