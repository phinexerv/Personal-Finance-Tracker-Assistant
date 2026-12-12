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
      {/* Desktop Glassmorphism Sidebar — Persona 3 Reload Edition */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 p3-glass-strong border-y-0 border-l-0 p-4 z-30">
        <div className="flex items-center justify-between px-1 py-1">
          <Link href="/dashboard" className="group flex items-center gap-3">
            <span className="relative inline-flex h-9 w-9 -skew-x-12 items-center justify-center rounded-lg bg-gradient-to-br from-[#00D8FF] via-[#1C88FF] to-[#0832A8] text-white font-black text-sm shadow-p3-glow border border-white/40">
              <span className="skew-x-12">FT</span>
              <span className="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full bg-[#FF1F53]" />
            </span>
            <div className="leading-none">
              <span className="p3-title block text-lg text-[var(--text-primary)] group-hover:text-primary transition-colors">
                FINTRACK
              </span>
              <span className="text-[10px] font-semibold tracking-[0.22em] uppercase text-primary/80">
                Velvet Glass
              </span>
            </div>
          </Link>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Ubah tema terang/gelap"
            className="p3-glass rounded-xl p-2 text-primary hover:scale-105 transition-transform"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>

        <button
          type="button"
          onClick={() => setQuickAddOpen(true)}
          className="group relative mt-5 flex w-full items-center justify-center gap-2 overflow-hidden rounded-xl bg-gradient-to-r from-[#00D8FF] via-[#2CE6FF] to-[#68F3FF] px-4 py-2.5 text-sm font-extrabold italic uppercase tracking-wide text-[#031233] shadow-p3-glow transition-all hover:brightness-110 active:scale-[0.98]"
        >
          <span className="absolute left-0 top-0 h-full w-1.5 bg-[#FF1F53]" />
          <Plus className="h-4 w-4 stroke-[2.8]" />
          <span>Transaksi</span>
        </button>

        <nav className="mt-6 flex-1 space-y-1.5 overflow-y-auto px-1" aria-label="Navigasi Utama">
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`relative z-10 flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm italic uppercase tracking-wide transition-all duration-200 ${
                  active
                    ? 'p3-nav-active translate-x-1'
                    : 'font-bold text-[var(--text-secondary)] hover:translate-x-1 hover:bg-surface-muted/70 hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="mt-4 border-t border-border pt-3 px-2 flex items-center justify-between text-[10px] font-bold uppercase tracking-widest text-[var(--text-secondary)]/80">
          <span className="flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse" />
            AI READY
          </span>
          <span className="text-primary">P3R • UI</span>
        </div>
      </aside>

      {/* Mobile Top Glass Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between p3-glass-strong border-x-0 border-t-0 px-4 py-3 md:hidden">
        <Link href="/dashboard" className="flex items-center gap-2.5">
          <span className="inline-flex h-8 w-8 -skew-x-12 items-center justify-center rounded-lg bg-gradient-to-br from-[#00D8FF] to-[#0B45C8] text-white font-black text-xs shadow-p3-glow border border-white/30">
            <span className="skew-x-12">FT</span>
          </span>
          <span className="p3-title text-base">FINTRACK</span>
        </Link>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Ubah tema"
            className="p3-glass rounded-xl p-2 text-primary"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          <Link href="/settings" aria-label="Pengaturan" className="p3-glass rounded-xl p-2 text-[var(--text-primary)]">
            <Settings className="h-4 w-4" />
          </Link>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 md:pl-64 pb-24 md:pb-10">
        <div className="mx-auto max-w-6xl p-4 sm:p-6">{children}</div>
      </main>

      {/* Persistent Floating Action Button "+ Transaksi" on Mobile */}
      <button
        type="button"
        onClick={() => setQuickAddOpen(true)}
        aria-label="Tambah Transaksi Cepat"
        className="fixed bottom-20 right-4 z-40 flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#00D8FF] to-[#56EEFF] px-4 py-3 text-sm font-extrabold italic uppercase text-[#031233] shadow-p3-glow border border-white/50 hover:brightness-110 md:hidden"
      >
        <Plus className="h-5 w-5 stroke-[2.8]" />
        <span>Transaksi</span>
      </button>

      {/* Mobile Bottom Glass Navigation */}
      <nav
        aria-label="Navigasi Bawah"
        className="fixed bottom-0 inset-x-0 z-30 grid grid-cols-5 p3-glass-strong border-x-0 border-b-0 py-1.5 md:hidden"
      >
        {[NAV_ITEMS[0], NAV_ITEMS[1], NAV_ITEMS[3], NAV_ITEMS[7], NAV_ITEMS[6]].map((item) => {
          const active = pathname === item.href;
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center gap-0.5 py-1 text-[10px] font-bold uppercase tracking-wide transition-colors ${
                active ? 'text-primary' : 'text-[var(--text-secondary)]'
              }`}
            >
              <span
                className={`rounded-lg px-2.5 py-1 transition-all ${
                  active ? 'bg-primary/20 shadow-p3-glow' : ''
                }`}
              >
                <Icon className="h-4 w-4" />
              </span>
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <QuickAddTransactionModal open={quickAddOpen} onClose={() => setQuickAddOpen(false)} />
    </div>
  );
}
