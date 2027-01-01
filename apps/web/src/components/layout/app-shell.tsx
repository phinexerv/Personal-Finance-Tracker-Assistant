'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ArrowLeftRight,
  BarChart3,
  Calculator,
  CalendarClock,
  Eye,
  EyeOff,
  Globe,
  Home,
  Layers,
  LayoutGrid,
  LogOut,
  Mail,
  Moon,
  PieChart,
  Plane,
  Plus,
  Settings,
  Sun,
  Target,
  Wallet,
  X,
} from 'lucide-react';
import { apiClient, hasStoredSession } from '@/lib/api';
import { clearClientCache, extractUserProfile } from '@/lib/cache';
import { isLoginGmailGisEnabled, requestLoginGmailReadToken } from '@/lib/gmail-gis';
import { useAppContext } from '@/components/providers';
import { BrandLogo } from '@/components/ui/brand-logo';
import { QuickAddTransactionModal } from '@/components/transactions/quick-add-modal';
import { MobileLiquidDock, type DockNavItem } from '@/components/layout/mobile-liquid-dock';

const NAV_ITEMS = [
  { href: '/dashboard', label: 'Beranda', icon: Home },
  { href: '/transactions', label: 'Transaksi', icon: ArrowLeftRight },
  { href: '/email-sync', label: 'Email Bank', icon: Mail },
  { href: '/wallets', label: 'Dompet', icon: Wallet },
  { href: '/subscriptions', label: 'Langganan', icon: Layers },
  { href: '/budgets', label: 'Anggaran', icon: PieChart },
  { href: '/travel', label: 'Travel Budget', icon: Plane },
  { href: '/goals', label: 'Target', icon: Target },
  { href: '/bills', label: 'Tagihan', icon: CalendarClock },
  { href: '/reports', label: 'Analitik', icon: BarChart3 },
  { href: '/calculators', label: 'Kalkulator', icon: Calculator },
  { href: '/currency', label: 'Konversi Kurs', icon: Globe },
  { href: '/settings', label: 'Pengaturan', icon: Settings },
];

const MOBILE_DOCK_ITEMS: DockNavItem[] = [
  { href: '/dashboard', label: 'Beranda', icon: Home },
  { href: '/wallets', label: 'Dompet', icon: Wallet },
  { href: '/subscriptions', label: 'Langganan', icon: Layers },
  { href: '/goals', label: 'Target', icon: Target },
  { href: '/reports', label: 'Analitik', icon: BarChart3 },
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  return parts
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    theme,
    toggleTheme,
    hideBalances,
    toggleHideBalances,
    refreshTick,
    triggerRefresh,
    profile,
    updateProfile,
    toast,
  } = useAppContext();
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [introPhase, setIntroPhase] = useState<'hidden' | 'visible' | 'fading'>('hidden');

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await apiClient.logout();
      clearClientCache();
      setMobileMenuOpen(false);
      toast('Berhasil logout dari perangkat ini', 'info');
      router.replace('/login');
    } finally {
      setLoggingOut(false);
    }
  }

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    try {
      if (window.sessionStorage.getItem('fintrack_post_login_intro') === '1') {
        window.sessionStorage.removeItem('fintrack_post_login_intro');
        setIntroPhase('visible');
        const fadeTimer = window.setTimeout(() => setIntroPhase('fading'), 440);
        const doneTimer = window.setTimeout(() => setIntroPhase('hidden'), 820);
        return () => {
          window.clearTimeout(fadeTimer);
          window.clearTimeout(doneTimer);
        };
      }
    } catch {
      // ignore storage errors
    }
    return undefined;
  }, []);

  useEffect(() => {
    if (!hasStoredSession()) {
      router.replace('/login');
      return;
    }

    let active = true;
    const keepSessionAlive = () => {
      if (!hasStoredSession()) return;
      apiClient
        .ensureSession()
        .then((ok) => {
          if (!active) return;
          if (!ok) {
            router.replace('/login');
          }
        })
        .catch(() => undefined);
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        keepSessionAlive();
      }
    };

    keepSessionAlive();
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('focus', keepSessionAlive);

    // On /dashboard, profile is returned inside /reports/dashboard in a single request,
    // avoiding a duplicate cold-start round-trip. Fetch getMe only when needed.
    if ((!profile && pathname !== '/dashboard') || refreshTick > 0) {
      apiClient
        .getMe()
        .then((res) => {
          if (!active) return;
          const parsed = extractUserProfile(res);
          if (parsed) updateProfile(parsed);
        })
        .catch(() => undefined);
    }

    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('focus', keepSessionAlive);
    };
  }, [router, refreshTick, pathname]);

  // Otomatis baca email pemasukan & pengeluaran dari akun yang sedang login (ringan & ter-throttle)
  useEffect(() => {
    if (!hasStoredSession()) return;
    const LAST_RUN_KEY = 'fintrack_last_auto_email_sync_ms';
    const TEN_MINUTES = 10 * 60 * 1000;
    let forceFromLogin = false;

    try {
      if (window.sessionStorage.getItem('fintrack_auto_email_sync') === '1') {
        window.sessionStorage.removeItem('fintrack_auto_email_sync');
        forceFromLogin = true;
      }
      const lastMs = Number(window.sessionStorage.getItem(LAST_RUN_KEY) || 0);
      if (!forceFromLogin && lastMs > 0 && Date.now() - lastMs < TEN_MINUTES) {
        return;
      }
      window.sessionStorage.setItem(LAST_RUN_KEY, String(Date.now()));
    } catch {
      // ignore storage errors
    }

    const timer = window.setTimeout(() => {
      apiClient
        .autoSyncLoginEmail(forceFromLogin)
        .then(async (res) => {
          let newDetected = res.totalNewDetected;
          let autoImported = res.totalAutoImported;

          // Jika akses Gmail akun login perlu penyegaran senyap via Google Identity Services
          if (res.primaryNeedsReauth && res.loginEmail && isLoginGmailGisEnabled()) {
            try {
              const tokenRes = await requestLoginGmailReadToken(res.loginEmail, { silent: true });
              const synced = await apiClient.connectGmailAccessToken({
                accessToken: tokenRes.accessToken,
                expiresInSeconds: tokenRes.expiresInSeconds,
                syncImmediately: true,
                daysBack: 14,
              });
              if (synced.syncResult) {
                newDetected += synced.syncResult.detectedCount;
                autoImported += synced.syncResult.autoImportedCount;
              }
            } catch {
              // Abaikan diam-diam jika browser memblokir silent token refresh
            }
          }

          if (autoImported > 0) {
            triggerRefresh();
            toast(
              `Email Bank: ${autoImported} transaksi dari ${res.loginEmail || 'email login'} otomatis dicatat ke dompet.`,
              'success',
            );
          } else if (newDetected > 0) {
            toast(
              `Email Bank: ${newDetected} transaksi baru terdeteksi dari email login Anda. Buka menu Email Bank untuk konfirmasi.`,
              'info',
            );
          }
        })
        .catch(() => undefined);
    }, 1500);

    return () => window.clearTimeout(timer);
  }, [profile?.email, toast, triggerRefresh]);

  const displayName = profile?.fullName || 'Memuat Profil...';
  const displaySub = profile?.email || 'Edit profil';
  const initials = getInitials(profile?.fullName || '');

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-transparent">
      {/* Subtle Post-Login Frosted Reveal Curtain */}
      {introPhase !== 'hidden' && (
        <div
          aria-hidden="true"
          className={`ui-post-login-curtain fixed inset-0 z-[60] flex flex-col items-center justify-center ${
            introPhase === 'fading' ? 'opacity-0 scale-[1.015] pointer-events-none' : 'opacity-100 scale-100'
          }`}
        >
          <div className="flex flex-col items-center gap-3.5">
            <BrandLogo size="xl" framed={false} className="ui-logo-breathe" />
            <div className="h-[2px] w-28 overflow-hidden rounded-full bg-[var(--hairline)]">
              <div className="ui-hairline-bar h-full w-12 rounded-full bg-gradient-to-r from-sky-400 via-[#2528D0] to-violet-500" />
            </div>
            <p className="text-xs font-medium tracking-wide text-[var(--text-secondary)]">
              Menyiapkan Finance Fleur...
            </p>
          </div>
        </div>
      )}

      {/* Desktop Floating Pearl Glass Sidebar */}
      <aside className="ui-shell-sidebar hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-4 md:left-4 ios-glass-strong rounded-[28px] p-4 z-30">
        {/* User Profile Header (Name + Profile Photo) */}
        <div className="flex items-center justify-between gap-2 px-1 py-1">
          <Link
            href="/settings"
            title="Ubah nama & foto profil di Pengaturan"
            className="group flex min-w-0 items-center gap-3"
          >
            {profile?.avatarUrl ? (
              <img
                src={profile.avatarUrl}
                alt={displayName}
                className="h-11 w-11 shrink-0 rounded-full object-cover ring-2 ring-white/85 dark:ring-white/25 shadow-md transition-transform group-hover:scale-105"
              />
            ) : (
              <span className="relative inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#0A0F4D] via-[#2528D0] to-[#7C3AED] text-white font-bold text-sm shadow-ios-glow ring-2 ring-white/75 dark:ring-white/25 transition-transform group-hover:scale-105">
                <span>{initials}</span>
              </span>
            )}
            <div className="min-w-0 leading-tight">
              <span className="ios-title block truncate text-sm sm:text-[15px] text-[var(--text-primary)] group-hover:text-primary transition-colors">
                {displayName}
              </span>
              <span className="block truncate text-[11px] font-medium text-[var(--text-secondary)]">
                {displaySub}
              </span>
            </div>
          </Link>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={toggleHideBalances}
              title={hideBalances ? 'Tampilkan saldo' : 'Sembunyikan saldo'}
              aria-label={hideBalances ? 'Tampilkan saldo' : 'Sembunyikan saldo'}
              className={`ios-glass-pill shrink-0 rounded-full p-2 hover:scale-105 transition-transform ${
                hideBalances ? 'text-primary border-primary/45' : 'text-[var(--text-primary)]'
              }`}
            >
              {hideBalances ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Ubah tema terang/gelap"
              className="ios-glass-pill shrink-0 rounded-full p-2 text-[var(--text-primary)] hover:scale-105 transition-transform"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 text-amber-300" />
              ) : (
                <Moon className="h-4 w-4 text-[#0B0D14]" />
              )}
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setQuickAddOpen(true)}
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-[#0B0D14] dark:bg-gradient-to-r dark:from-[#2528D0] dark:to-[#7C3AED] border border-white/15 px-4 py-2.5 text-sm font-semibold text-white shadow-ios-obsidian transition-all hover:opacity-90 active:scale-[0.98]"
        >
          <Plus className="h-4 w-4 stroke-[2.5]" />
          <span>Transaksi Baru</span>
        </button>

        <nav className="mt-5 flex-1 space-y-1 overflow-y-auto px-0.5" aria-label="Navigasi Utama">
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`relative z-10 flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm transition-all duration-200 ${
                  active
                    ? 'ios-nav-active'
                    : 'font-medium text-[var(--text-secondary)] hover:bg-surface-muted hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="mt-4 border-t border-[var(--hairline)] pt-3 space-y-2.5">
          <button
            type="button"
            disabled={loggingOut}
            onClick={() => void handleLogout()}
            className="flex w-full items-center gap-3 rounded-2xl px-3.5 py-2 text-sm font-semibold text-expense hover:bg-expense/10 transition-colors disabled:opacity-50"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span>{loggingOut ? 'Keluar...' : 'Logout'}</span>
          </button>

          <div className="px-2 flex items-center justify-between text-[11px] font-medium text-[var(--text-secondary)]">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-income" />
              Sinkron Aktif
            </span>
            <span className="inline-flex items-center gap-1.5 opacity-85">
              <BrandLogo size="xs" framed={false} />
              <span>Finance Fleur</span>
            </span>
          </div>
        </div>
      </aside>

      {/* Mobile Floating Top Bar with User Photo & Name */}
      <header className="ui-shell-header sticky top-[calc(0.5rem+env(safe-area-inset-top))] z-30 mx-3 mt-3 flex items-center justify-between gap-2 ios-glass-strong rounded-full px-3.5 py-2 md:hidden">
        <Link href="/settings" className="flex min-w-0 items-center gap-2.5">
          {profile?.avatarUrl ? (
            <img
              src={profile.avatarUrl}
              alt={displayName}
              className="h-8 w-8 shrink-0 rounded-full object-cover ring-2 ring-white/80 dark:ring-white/25"
            />
          ) : (
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#0A0F4D] via-[#2528D0] to-[#7C3AED] text-white font-bold text-xs shadow-ios-glow">
              {initials}
            </span>
          )}
          <span className="ios-title truncate text-sm">{displayName}</span>
        </Link>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={toggleHideBalances}
            aria-label={hideBalances ? 'Tampilkan saldo' : 'Sembunyikan saldo'}
            className={`ios-glass-pill rounded-full p-2 transition-colors ${
              hideBalances ? 'text-primary border-primary/45' : 'text-[var(--text-primary)]'
            }`}
          >
            {hideBalances ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
          <Link
            href="/calculators"
            aria-label="Kalkulator Keuangan"
            className={`ios-glass-pill rounded-full p-2 transition-colors ${
              pathname === '/calculators'
                ? 'text-primary border-primary/40'
                : 'text-[var(--text-primary)]'
            }`}
          >
            <Calculator className="h-4 w-4" />
          </Link>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Ubah tema"
            className="ios-glass-pill rounded-full p-2 text-[var(--text-primary)]"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4 text-amber-300" />
            ) : (
              <Moon className="h-4 w-4 text-[#0B0D14]" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen((o) => !o)}
            aria-label="Buka semua menu"
            aria-expanded={mobileMenuOpen}
            className={`ios-glass-pill rounded-full p-2 transition-colors ${
              mobileMenuOpen
                ? 'text-primary border-primary/50'
                : 'text-[var(--text-primary)]'
            }`}
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <LayoutGrid className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Mobile Full-Menu Glass Sheet (1-tap access to ALL pages including Transaksi, Anggaran, Tagihan, Konversi Kurs) */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-sm md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Semua Menu Finance Fleur"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="ios-glass-strong ui-fade-up w-full max-w-lg rounded-t-[30px] p-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))]"
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-current opacity-20" />
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <BrandLogo size="xs" framed={false} />
                <h2 className="ios-title text-base">Semua Menu Finance Fleur</h2>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Tutup menu"
                className="ios-glass-pill rounded-full p-1.5 text-[var(--text-secondary)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {NAV_ITEMS.map((item) => {
                const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`flex flex-col items-center justify-center gap-1.5 rounded-2xl p-3 text-center transition-all active:scale-95 ${
                      active
                        ? 'ios-nav-active'
                        : 'bg-surface-muted/55 border border-[var(--hairline)] text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon className="h-5 w-5 shrink-0" />
                    <span className="text-[11px] font-semibold leading-tight">{item.label}</span>
                  </Link>
                );
              })}
              <button
                type="button"
                disabled={loggingOut}
                onClick={() => void handleLogout()}
                className="flex flex-col items-center justify-center gap-1.5 rounded-2xl p-3 text-center transition-all active:scale-95 bg-expense/10 border border-expense/25 text-expense disabled:opacity-50"
              >
                <LogOut className="h-5 w-5 shrink-0" />
                <span className="text-[11px] font-semibold leading-tight">
                  {loggingOut ? 'Keluar...' : 'Logout'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 md:pl-[17.5rem] pb-[calc(7rem+env(safe-area-inset-bottom))] md:pb-10">
        <div key={pathname} className="ui-page-enter mx-auto max-w-6xl p-4 sm:p-6">
          {children}
        </div>
      </main>

      {/* Mobile iOS 26 Interactive Hold & Drag Liquid Glass Bottom Dock */}
      <MobileLiquidDock
        items={MOBILE_DOCK_ITEMS}
        onQuickAdd={() => setQuickAddOpen(true)}
      />

      <QuickAddTransactionModal open={quickAddOpen} onClose={() => setQuickAddOpen(false)} />
    </div>
  );
}
