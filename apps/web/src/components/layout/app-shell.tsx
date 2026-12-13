'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  ArrowLeftRight,
  BarChart3,
  Bot,
  CalendarClock,
  LayoutDashboard,
  Moon,
  PieChart,
  Plus,
  Settings,
  Sun,
  Target,
  Wallet,
} from 'lucide-react';
import { hasStoredSession } from '@/lib/api';
import { useAppContext } from '@/components/providers';
import { QuickAddTransactionModal } from '@/components/transactions/quick-add-modal';

const NAV_ITEMS = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/transactions', label: 'Transaksi', icon: ArrowLeftRight },
  { href: '/wallets', label: 'Dompet', icon: Wallet },
  { href: '/budgets', label: 'Anggaran', icon: PieChart },
  { href: '/goals', label: 'Target', icon: Target },
  { href: '/bills', label: 'Tagihan', icon: CalendarClock },
  { href: '/reports', label: 'Laporan', icon: BarChart3 },
  { href: '/assistant', label: 'Asisten AI', icon: Bot },
  { href: '/settings', label: 'Pengaturan', icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useAppContext();
  const [quickAddOpen, setQuickAddOpen] = useState(false);

  useEffect(() => {
    if (!hasStoredSession()) {
      router.replace('/login');
    }
  }, [router]);

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-transparent">
      {/* Desktop Floating iOS / iPadOS Liquid Glass Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-4 md:left-4 ios-glass-strong rounded-[28px] p-4 z-30">
        <div className="flex items-center justify-between px-1 py-1">
          <Link href="/dashboard" className="group flex items-center gap-3">
            <span className="relative inline-flex h-10 w-10 items-center justify-center rounded-[14px] bg-gradient-to-br from-[#5AC8FA] via-[#0A84FF] to-[#5856D6] text-white font-bold text-sm shadow-ios-glow border border-white/40">
              <span>FT</span>
            </span>
            <div className="leading-tight">
              <span className="ios-title block text-base text-[var(--text-primary)] group-hover:text-primary transition-colors">
                FinTrack
              </span>
              <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                Finance Assistant
              </span>
            </div>
          </Link>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Ubah tema terang/gelap"
            className="ios-glass-pill rounded-full p-2 text-[var(--text-primary)] hover:scale-105 transition-transform"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4 text-amber-300" /> : <Moon className="h-4 w-4 text-primary" />}
          </button>
        </div>

        <button
          type="button"
          onClick={() => setQuickAddOpen(true)}
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-b from-[#2B95FF] via-[#0A84FF] to-[#0066E6] border border-white/35 px-4 py-2.5 text-sm font-semibold text-white shadow-ios-glow transition-all hover:brightness-110 active:scale-[0.98]"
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
                    : 'font-medium text-[var(--text-secondary)] hover:bg-white/10 hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-primary dark:text-white' : ''}`} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="mt-4 border-t border-[var(--hairline)] pt-3 px-2 flex items-center justify-between text-[11px] font-medium text-[var(--text-secondary)]">
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-income shadow-[0_0_8px_rgba(48,209,88,0.7)]" />
            AI Siap
          </span>
          <span className="opacity-75">iOS Glass</span>
        </div>
      </aside>

      {/* Mobile Floating Frosted Top Header */}
      <header className="sticky top-0 z-30 mx-3 mt-3 flex items-center justify-between ios-glass-strong rounded-2xl px-4 py-2.5 md:hidden">
        <Link href="/dashboard" className="flex items-center gap-2.5">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-[11px] bg-gradient-to-br from-[#5AC8FA] via-[#0A84FF] to-[#5856D6] text-white font-bold text-xs shadow-ios-glow border border-white/35">
            FT
          </span>
          <span className="ios-title text-base">FinTrack</span>
        </Link>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Ubah tema"
            className="ios-glass-pill rounded-full p-2 text-[var(--text-primary)]"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4 text-amber-300" /> : <Moon className="h-4 w-4 text-primary" />}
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

      {/* Persistent Floating Action Pill "+ Transaksi" on Mobile */}
      <button
        type="button"
        onClick={() => setQuickAddOpen(true)}
        aria-label="Tambah Transaksi Cepat"
        className="fixed bottom-24 right-4 z-40 flex items-center gap-1.5 rounded-full bg-gradient-to-b from-[#2B95FF] via-[#0A84FF] to-[#0066E6] px-4 py-3 text-sm font-semibold text-white shadow-ios-glow border border-white/40 hover:brightness-110 active:scale-95 md:hidden"
      >
        <Plus className="h-4 w-4 stroke-[2.6]" />
        <span>Transaksi</span>
      </button>

      {/* Mobile iOS Liquid Glass Floating Tab Dock */}
      <nav
        aria-label="Navigasi Bawah"
        className="fixed bottom-3 inset-x-3 z-30 grid grid-cols-5 ios-glass-strong rounded-[26px] p-1.5 md:hidden"
      >
        {[NAV_ITEMS[0], NAV_ITEMS[1], NAV_ITEMS[2], NAV_ITEMS[7], NAV_ITEMS[6]].map((item) => {
          const active = pathname === item.href;
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center gap-0.5 rounded-[20px] py-1.5 text-[10px] font-semibold transition-all ${
                active
                  ? 'bg-primary/20 text-primary dark:bg-white/15 dark:text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.3)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <QuickAddTransactionModal open={quickAddOpen} onClose={() => setQuickAddOpen(false)} />
    </div>
  );
}
