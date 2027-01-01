'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { formatCurrency } from '@fintrack/shared';
import {
  getCachedProfile,
  invalidateDashboardCache,
  setCachedProfile,
  type CachedUserProfile,
} from '@/lib/cache';

interface ToastItem {
  id: string;
  title: string;
  variant: 'success' | 'error' | 'info';
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface AppContextValue {
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  hideBalances: boolean;
  toggleHideBalances: () => void;
  displayMoney: (amount: string | number, currency?: string) => string;
  canInstallApp: boolean;
  isAppInstalled: boolean;
  isIosDevice: boolean;
  promptInstallApp: () => Promise<'accepted' | 'dismissed' | 'unavailable'>;
  toast: (title: string, variant?: ToastItem['variant']) => void;
  refreshTick: number;
  triggerRefresh: () => void;
  profile: CachedUserProfile | null;
  updateProfile: (next: CachedUserProfile | null) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [hideBalances, setHideBalances] = useState(false);
  const [deferredInstallPrompt, setDeferredInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isAppInstalled, setIsAppInstalled] = useState(false);
  const [isIosDevice, setIsIosDevice] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [refreshTick, setRefreshTick] = useState(0);
  const [profile, setProfileState] = useState<CachedUserProfile | null>(null);

  useEffect(() => {
    const saved = window.localStorage.getItem('fintrack_theme_v2');
    const initial = saved === 'dark' || saved === 'light' ? saved : 'light';
    setTheme(initial);
    document.documentElement.classList.toggle('dark', initial === 'dark');
    document
      .querySelectorAll('meta[name="theme-color"]')
      .forEach((m) => m.setAttribute('content', initial === 'dark' ? '#070912' : '#F1F3F9'));

    const savedPrivacy = window.localStorage.getItem('fintrack_hide_balances_v1');
    if (savedPrivacy === '1') {
      setHideBalances(true);
    }

    const cached = getCachedProfile();
    if (cached) {
      setProfileState(cached);
    }

    // Detect standalone PWA / Capacitor APK install state & iOS device
    const isCapacitorNative = Boolean(
      (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.(),
    );
    const standalone =
      isCapacitorNative ||
      window.matchMedia('(display-mode: standalone)').matches ||
      Boolean((window.navigator as unknown as { standalone?: boolean }).standalone);
    setIsAppInstalled(standalone);
    setIsIosDevice(/iPhone|iPad|iPod/i.test(window.navigator.userAgent));

    // Register lightweight PWA Service Worker
    if ('serviceWorker' in navigator && window.isSecureContext) {
      navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setIsAppInstalled(true);
      setDeferredInstallPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  const promptInstallApp = useCallback(async (): Promise<
    'accepted' | 'dismissed' | 'unavailable'
  > => {
    if (!deferredInstallPrompt) return 'unavailable';
    try {
      await deferredInstallPrompt.prompt();
      const choice = await deferredInstallPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setIsAppInstalled(true);
        setDeferredInstallPrompt(null);
      }
      return choice.outcome;
    } catch {
      return 'unavailable';
    }
  }, [deferredInstallPrompt]);

  const toggleHideBalances = useCallback(() => {
    setHideBalances((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('fintrack_hide_balances_v1', next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const displayMoney = useCallback(
    (amount: string | number, currency: string = 'IDR') => {
      if (hideBalances) {
        return currency.toUpperCase() === 'IDR' ? 'Rp. •••••••' : `${currency.toUpperCase()} •••••`;
      }
      return formatCurrency(amount, currency);
    },
    [hideBalances],
  );

  const updateProfile = useCallback((next: CachedUserProfile | null) => {
    setProfileState(next);
    setCachedProfile(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      document.documentElement.classList.toggle('dark', next === 'dark');
      window.localStorage.setItem('fintrack_theme_v2', next);
      document
        .querySelectorAll('meta[name="theme-color"]')
        .forEach((m) => m.setAttribute('content', next === 'dark' ? '#070912' : '#F1F3F9'));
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

  const triggerRefresh = useCallback(() => {
    invalidateDashboardCache();
    setRefreshTick((n) => n + 1);
  }, []);

  return (
    <AppContext.Provider
      value={{
        theme,
        toggleTheme,
        hideBalances,
        toggleHideBalances,
        displayMoney,
        canInstallApp: Boolean(deferredInstallPrompt),
        isAppInstalled,
        isIosDevice,
        promptInstallApp,
        toast,
        refreshTick,
        triggerRefresh,
        profile,
        updateProfile,
      }}
    >
      {children}
      <div
        aria-live="polite"
        className="fixed right-4 top-4 z-50 flex flex-col gap-2.5 max-w-sm w-full pointer-events-none"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className="pointer-events-auto ios-glass-strong ui-fade-up flex items-center gap-2.5 rounded-2xl px-4 py-3 text-sm font-medium text-[var(--text-primary)] transition-all"
          >
            <span
              className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                t.variant === 'error'
                  ? 'bg-expense shadow-[0_0_10px_rgba(255,69,58,0.8)]'
                  : t.variant === 'success'
                    ? 'bg-income shadow-[0_0_10px_rgba(48,209,88,0.8)]'
                    : 'bg-primary shadow-[0_0_10px_rgba(10,132,255,0.8)]'
              }`}
            />
            <span>{t.title}</span>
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
