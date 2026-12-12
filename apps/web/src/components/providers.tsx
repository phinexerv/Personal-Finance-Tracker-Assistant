'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

interface ToastItem {
  id: string;
  title: string;
  variant: 'success' | 'error' | 'info';
}

interface AppContextValue {
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  toast: (title: string, variant?: ToastItem['variant']) => void;
  refreshTick: number;
  triggerRefresh: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    const saved = window.localStorage.getItem('fintrack_theme');
    const initial =
      saved === 'dark' || saved === 'light'
        ? saved
        : window.matchMedia('(prefers-color-scheme: dark)').matches
          ? 'dark'
          : 'light';
    setTheme(initial);
    document.documentElement.classList.toggle('dark', initial === 'dark');
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      document.documentElement.classList.toggle('dark', next === 'dark');
      window.localStorage.setItem('fintrack_theme', next);
      return next;
    });
  }, []);

  const toast = useCallback((title: string, variant: ToastItem['variant'] = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, title, variant }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
  }, []);

  const triggerRefresh = useCallback(() => setRefreshTick((n) => n + 1), []);

  return (
    <AppContext.Provider value={{ theme, toggleTheme, toast, refreshTick, triggerRefresh }}>
      {children}
      <div
        aria-live="polite"
        className="fixed right-4 top-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto rounded-xl border px-4 py-3 text-sm font-medium shadow-lg transition-all ${
              t.variant === 'error'
                ? 'border-red-500/30 bg-red-600 text-white'
                : t.variant === 'success'
                  ? 'border-emerald-500/30 bg-emerald-700 text-white'
                  : 'border-border bg-surface text-[var(--text-primary)]'
            }`}
          >
            {t.title}
          </div>
        ))}
      </div>
    </AppContext.Provider>
  );
}

export function useAppContext(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useAppContext harus dipakai di dalam AppProviders');
  return ctx;
}
