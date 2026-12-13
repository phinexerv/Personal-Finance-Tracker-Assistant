'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ArrowLeftRight,
  BarChart3,
  Bot,
  CalendarClock,
  Home,
  Moon,
  PieChart,
  Plus,
  Settings,
  Sun,
  Target,
  Wallet,
} from 'lucide-react';
import { apiClient, hasStoredSession } from '@/lib/api';
import { useAppContext } from '@/components/providers';
import { QuickAddTransactionModal } from '@/components/transactions/quick-add-modal';

const NAV_ITEMS = [
  { href: '/dashboard', label: 'Beranda', icon: Home },
  { href: '/transactions', label: 'Transaksi', icon: ArrowLeftRight },
  { href: '/wallets', label: 'Dompet', icon: Wallet },
  { href: '/budgets', label: 'Anggaran', icon: PieChart },
  { href: '/goals', label: 'Target', icon: Target },
  { href: '/bills', label: 'Tagihan', icon: CalendarClock },
  { href: '/reports', label: 'Analitik', icon: BarChart3 },
  { href: '/assistant', label: 'Asisten AI', icon: Bot },
  { href: '/settings', label: 'Pengaturan', icon: Settings },
];

const MOBILE_DOCK_ITEMS = [
  NAV_ITEMS[0], // Beranda
  NAV_ITEMS[6], // Analitik
  NAV_ITEMS[4], // Target
  NAV_ITEMS[2], // Dompet
  NAV_ITEMS[7], // Asisten AI
];

interface UserProfileSummary {
  fullName: string;
  email: string;
  avatarUrl: string | null;
}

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
  const { theme, toggleTheme, refreshTick } = useAppContext();
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [profile, setProfile] = useState<UserProfileSummary | null>(null);

  useEffect(() => {
    if (!hasStoredSession()) {
      router.replace('/login');
      return;
    }
    apiClient
      .getMe()
      .then((res) => {
        setProfile({
          fullName: typeof res.fullName === 'string' ? res.fullName : 'Pengguna',
          email: typeof res.email === 'string' ? res.email : '',
          avatarUrl: typeof res.avatarUrl === 'string' && res.avatarUrl ? res.avatarUrl : null,
        });
      })
      .catch(() => undefined);
  }, [router, refreshTick]);

  const displayName = profile?.fullName || 'Memuat Profil...';
  const displaySub = profile?.email || 'Edit profil';
  const initials = getInitials(profile?.fullName || 'FT');

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-transparent">
      {/* Desktop Floating Pearl Glass Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-4 md:left-4 ios-glass-strong rounded-[28px] p-4 z-30">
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

        <div className="mt-4 border-t border-[var(--hairline)] pt-3 px-2 flex items-center justify-between text-[11px] font-medium text-[var(--text-secondary)]">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-income" />
            AI Aktif
          </span>
          <span className="opacity-75">FinTrack AI</span>
        </div>
      </aside>

      {/* Mobile Floating Top Bar with User Photo & Name */}
      <header className="sticky top-0 z-30 mx-3 mt-3 flex items-center justify-between gap-2 ios-glass-strong rounded-full px-3.5 py-2 md:hidden">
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
        <div className="flex shrink-0 items-center gap-2">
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
          <Link
            href="/settings"
            aria-label="Pengaturan"
            className="ios-glass-pill rounded-full p-2 text-[var(--text-primary)]"
          >
            <Settings className="h-4 w-4" />
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 md:pl-[17.5rem] pb-28 md:pb-10">
        <div className="mx-auto max-w-6xl p-4 sm:p-6">{children}</div>
      </main>

      {/* Mobile Reference-Style Floating Glass Pill Dock + Separate Obsidian Black Circle FAB */}
      <div className="fixed bottom-4 inset-x-4 z-40 flex items-center justify-between gap-3 md:hidden pointer-events-none">
        <nav
          aria-label="Navigasi Bawah"
          className="pointer-events-auto ios-glass-strong flex flex-1 items-center justify-around rounded-full px-2 py-2"
        >
          {MOBILE_DOCK_ITEMS.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-label={item.label}
                className={`flex h-10 w-10 items-center justify-center rounded-full transition-all ${
                  active
                    ? 'bg-primary/15 text-primary dark:bg-primary/35 dark:text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.65)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="h-[19px] w-[19px]" />
              </Link>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={() => setQuickAddOpen(true)}
          aria-label="Tambah Transaksi Cepat"
          className="pointer-events-auto flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#0B0D14] dark:bg-gradient-to-br dark:from-[#2528D0] dark:to-[#7C3AED] text-white shadow-ios-obsidian border border-white/20 hover:scale-105 active:scale-95 transition-transform"
        >
          <Plus className="h-6 w-6 stroke-[2.4]" />
        </button>
      </div>

      <QuickAddTransactionModal open={quickAddOpen} onClose={() => setQuickAddOpen(false)} />
    </div>
  );
}
