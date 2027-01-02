'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Check, ChevronDown, Eye, EyeOff, Search } from 'lucide-react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatCurrency } from '@fintrack/shared';
import { apiClient } from '@/lib/api';
import {
  extractUserProfile,
  fetchDashboardDeduplicated,
  getCachedDashboard,
} from '@/lib/cache';
import { useAppContext } from '@/components/providers';
import { Card, EmptyState, Skeleton } from '@/components/ui/primitives';
import {
  computeFinancialScore,
  FinancialPerformanceBanner,
  FinancialScoreCard,
  MonthlyExpensesCard,
} from '@/components/finance/analytics-widgets';

interface TrendPoint {
  period: string;
  label: string;
  income: string;
  expense: string;
  initialAdded?: string;
  net: string;
  balance?: string;
}

interface DashboardData {
  historyMeta?: {
    firstActiveDate: string;
    firstActiveLabel: string;
    activeMonthsCount: number;
  };
  user?: {
    fullName: string;
    email: string;
    avatarUrl: string | null;
  };
  currency: string;
  totalBalance: string;
  cashflow: { income: string; expense: string; net: string; savingsRate: number };
  expenseByCategory: Array<{
    categoryId: string | null;
    name: string;
    color: string;
    amount: string;
    percentage: number;
  }>;
  expensePeriodLabel?: string;
  oneMonthTrend?: TrendPoint[];
  sixMonthTrend: TrendPoint[];
  twelveMonthTrend?: TrendPoint[];
  budgets: Array<{
    id: string;
    category: { name: string; color: string };
    spent: string;
    limit: string;
    percentage: number;
    level: 'OK' | 'WARNING_80' | 'EXCEEDED_100';
    currency: string;
  }>;
  recentTransactions: Array<{
    id: string;
    type: string;
    amount: string;
    currency: string;
    date: string;
    merchant: string | null;
    note: string | null;
    category: { name: string; color: string } | null;
    account: { name: string };
  }>;
  upcomingBills: Array<{
    id: string;
    name: string;
    amount: string;
    currency: string;
    dueDate: string;
  }>;
}

interface ChartDatum {
  label: string;
  Saldo: number;
  BarSaldo: number;
  Pemasukan: number;
  Pengeluaran: number;
  SaldoAwalBank: number;
}

const MONTH_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;

function formatShortDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' }).format(
      new Date(iso),
    );
  } catch {
    return iso.slice(0, 10);
  }
}

function CustomChartTooltip({
  active,
  payload,
  label,
  currency,
}: {
  active?: boolean;
  payload?: Array<{ payload: ChartDatum }>;
  label?: string;
  currency: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0].payload;

  return (
    <div className="ios-glass-strong rounded-2xl px-3.5 py-2.5 text-xs shadow-xl min-w-[175px]">
      <p className="font-bold text-[var(--text-primary)] mb-1.5">{label}</p>
      <div className="space-y-1 tabular-nums">
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
            <span className="h-2 w-2 rounded-full bg-[#2528D0]" />
            Saldo
          </span>
          <span className="font-bold text-[var(--text-primary)]">
            {formatCurrency(row.Saldo, currency)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
            <span className="h-2 w-2 rounded-full bg-income" />
            Pemasukan
          </span>
          <span className="font-semibold text-income">
            {formatCurrency(row.Pemasukan, currency)}
          </span>
        </div>
        {row.SaldoAwalBank > 0 && (
          <div className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
              <span className="h-2 w-2 rounded-full bg-[#7C3AED]" />
              Saldo Awal Bank
            </span>
            <span className="font-semibold text-primary">
              +{formatCurrency(row.SaldoAwalBank, currency)}
            </span>
          </div>
        )}
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-[var(--text-secondary)]">
            <span className="h-2 w-2 rounded-full bg-expense" />
            Pengeluaran
          </span>
          <span className="font-semibold text-expense">
            {formatCurrency(row.Pengeluaran, currency)}
          </span>
        </div>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { refreshTick, theme, hideBalances, toggleHideBalances, displayMoney, profile, updateProfile } =
    useAppContext();
  const [data, setData] = useState<DashboardData | null>(() =>
    getCachedDashboard<DashboardData>(),
  );
  const [loading, setLoading] = useState<boolean>(() => !getCachedDashboard<DashboardData>());
  const [userPickedMonths, setUserPickedMonths] = useState<number | null>(null);
  const [rangeMenuOpen, setRangeMenuOpen] = useState(false);
  const rangeMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    const cached = getCachedDashboard<DashboardData>();
    if (cached && !data) {
      setData(cached);
      setLoading(false);
    } else if (!cached && !data) {
      setLoading(true);
    }

    const now = new Date();
    fetchDashboardDeduplicated(() => apiClient.getDashboard(now.getMonth() + 1, now.getFullYear()))
      .then((dashRes) => {
        if (!active) return;
        const typed = dashRes as unknown as DashboardData;
        setData(typed);
        if (typed.user) {
          const parsed = extractUserProfile(typed.user as unknown as Record<string, unknown>);
          if (parsed) updateProfile(parsed);
        } else if (!profile) {
          apiClient
            .getMe()
            .then((me) => {
              const parsed = extractUserProfile(me);
              if (parsed) updateProfile(parsed);
            })
            .catch(() => undefined);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [refreshTick]);

  // Close month range dropdown on click outside or Escape
  useEffect(() => {
    if (!rangeMenuOpen) return;
    function handleOutside(e: MouseEvent) {
      if (rangeMenuRef.current && !rangeMenuRef.current.contains(e.target as Node)) {
        setRangeMenuOpen(false);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setRangeMenuOpen(false);
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [rangeMenuOpen]);

  const activeMonthsCount = Math.max(1, Math.min(12, data?.historyMeta?.activeMonthsCount ?? 1));
  const firstActiveLabel = data?.historyMeta?.firstActiveLabel ?? 'Bulan ini';
  const selectedMonths = userPickedMonths ?? activeMonthsCount;

  const { chartData, periodIncome, periodExpense, periodNet, periodSavingsRate } = useMemo(() => {
    if (!data) {
      return {
        chartData: [] as ChartDatum[],
        periodIncome: 0,
        periodExpense: 0,
        periodNet: 0,
        periodSavingsRate: 0,
      };
    }

    let rawSeries: TrendPoint[];
    if (selectedMonths === 1 && data.oneMonthTrend && data.oneMonthTrend.length > 0) {
      rawSeries = data.oneMonthTrend;
    } else if (data.twelveMonthTrend && data.twelveMonthTrend.length > 0) {
      rawSeries = data.twelveMonthTrend.slice(-selectedMonths);
    } else {
      rawSeries = data.sixMonthTrend.slice(-Math.min(6, selectedMonths));
    }

    const mapped: ChartDatum[] = rawSeries.map((pt) => {
      const inc = Number(pt.income || 0);
      const exp = Number(pt.expense || 0);
      const initAdd = Number(pt.initialAdded || 0);
      const bal = pt.balance !== undefined ? Number(pt.balance) : Math.max(0, inc - exp);
      return {
        label: pt.label,
        Saldo: bal,
        BarSaldo: bal,
        Pemasukan: inc,
        Pengeluaran: exp,
        SaldoAwalBank: initAdd,
      };
    });

    if (selectedMonths === 1) {
      const inc = Number(data.cashflow.income);
      const exp = Number(data.cashflow.expense);
      return {
        chartData: mapped,
        periodIncome: inc,
        periodExpense: exp,
        periodNet: Number(data.cashflow.net),
        periodSavingsRate: data.cashflow.savingsRate,
      };
    }

    const monthSlice = (data.twelveMonthTrend ?? data.sixMonthTrend).slice(-selectedMonths);
    const sumInc = monthSlice.reduce((acc, m) => acc + Number(m.income || 0), 0);
    const sumExp = monthSlice.reduce((acc, m) => acc + Number(m.expense || 0), 0);
    const sumNet = sumInc - sumExp;
    const rate = sumInc > 0 ? Math.round(((sumNet / sumInc) * 100) * 10) / 10 : 0;

    return {
      chartData: mapped,
      periodIncome: sumInc,
      periodExpense: sumExp,
      periodNet: sumNet,
      periodSavingsRate: rate,
    };
  }, [data, selectedMonths]);

  const userName = profile?.fullName ?? data?.user?.fullName ?? '';
  const avatarUrl = profile?.avatarUrl ?? data?.user?.avatarUrl ?? null;

  const todayFormatted = new Intl.DateTimeFormat('id-ID', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date());

  const firstName = userName ? userName.split(' ')[0] : '';
  const initials = userName
    ? userName
        .split(' ')
        .map((p) => p[0])
        .slice(0, 2)
        .join('')
        .toUpperCase()
    : 'U';

  if (loading) {
    return (
      <div key="dashboard-loading" className="space-y-5">
        <Skeleton className="h-16" />
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-5">
            <Skeleton className="h-[380px]" />
            <Skeleton className="h-64" />
          </div>
          <div className="lg:col-span-5 space-y-5">
            <Skeleton className="h-64" />
            <Skeleton className="h-28" />
            <Skeleton className="h-44" />
          </div>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <EmptyState
        title="Gagal memuat dashboard"
        description="Pastikan server API berjalan dan Anda sudah login."
      />
    );
  }

  const exceededBudgets = data.budgets.filter((b) => b.level === 'EXCEEDED_100').length;
  const financialScore = computeFinancialScore(data.cashflow.savingsRate, exceededBudgets);
  const periodLabelText =
    selectedMonths === 1 ? 'bulan berjalan' : `${selectedMonths} bulan terakhir`;

  return (
    <div key="dashboard-content" className="ui-content-reveal space-y-5">
      {/* Greeting Header */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-[var(--text-secondary)]">{todayFormatted}</p>
          <h1 className="ios-title mt-0.5 text-2xl sm:text-3xl">
            Halo{firstName ? `, ${firstName}` : ''} 👋
          </h1>
        </div>
        <div className="flex items-center gap-2.5">
          <Link
            href="/transactions"
            aria-label="Cari transaksi"
            className="ios-glass-pill flex h-10 w-10 items-center justify-center rounded-full text-[var(--text-primary)] hover:scale-105 transition-transform"
          >
            <Search className="h-4 w-4" />
          </Link>
          <Link
            href="/settings"
            aria-label="Profil"
            className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-[#0A0F4D] via-[#2528D0] to-[#7C3AED] text-xs font-bold text-white shadow-ios-glow ring-2 ring-white/80 dark:ring-white/25 hover:scale-105 transition-transform"
          >
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={userName || 'Profil'}
                className="h-full w-full object-cover"
              />
            ) : (
              initials
            )}
          </Link>
        </div>
      </div>

      {/* Main Bento Layout */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
        {/* Left Primary Column: Hero Balance + Chart + Income/Outcome + Recent Transactions */}
        <div className="ui-stagger-children lg:col-span-7 space-y-5">
          <Card className="relative z-20 space-y-5">
            {/* Total Balance Header + 1..12 Month Selector */}
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-xs font-medium text-[var(--text-secondary)]">Total Saldo</p>
                  <button
                    type="button"
                    onClick={toggleHideBalances}
                    title={hideBalances ? 'Tampilkan saldo' : 'Sembunyikan saldo'}
                    aria-label={hideBalances ? 'Tampilkan saldo' : 'Sembunyikan saldo'}
                    className="inline-flex items-center gap-1 rounded-full bg-surface-muted px-2 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)] hover:text-primary transition-colors"
                  >
                    {hideBalances ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                    <span>{hideBalances ? 'Tersembunyi' : 'Sembunyikan'}</span>
                  </button>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2.5">
                  <p className="text-3xl sm:text-4xl font-bold tabular-nums tracking-tight">
                    {displayMoney(data.totalBalance, data.currency)}
                  </p>
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold text-white ${
                      periodSavingsRate >= 0 ? 'bg-income' : 'bg-expense'
                    }`}
                  >
                    {periodSavingsRate >= 0 ? '+' : ''}
                    {periodSavingsRate}%
                  </span>
                </div>
                <p className="mt-1 text-xs text-[var(--text-secondary)] tabular-nums">
                  <span className="font-semibold text-[var(--text-primary)]">
                    {hideBalances
                      ? displayMoney(periodNet, data.currency)
                      : `${periodNet >= 0 ? '+' : ''}${formatCurrency(periodNet, data.currency)}`}
                  </span>{' '}
                  arus kas bersih {periodLabelText}
                </p>
              </div>

              {/* 1 Bulan – 12 Bulan Liquid Glass Selector */}
              <div ref={rangeMenuRef} className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setRangeMenuOpen((o) => !o)}
                  aria-haspopup="listbox"
                  aria-expanded={rangeMenuOpen}
                  className="ios-glass-pill inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-primary/45 transition-all"
                >
                  <span>{selectedMonths} Bulan</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 text-[var(--text-secondary)] transition-transform duration-200 ${
                      rangeMenuOpen ? 'rotate-180 text-primary' : ''
                    }`}
                  />
                </button>

                {rangeMenuOpen && (
                  <div
                    role="listbox"
                    aria-label="Pilih rentang bulan grafik"
                    className="ios-glass-strong absolute right-0 z-50 mt-2 w-64 rounded-2xl p-2.5 shadow-2xl"
                  >
                    <div className="mb-2 flex items-center justify-between gap-2 border-b border-[var(--hairline)] px-1.5 pb-2">
                      <div>
                        <p className="text-[11px] font-bold text-[var(--text-primary)]">
                          Rentang Grafik (1–12 Bulan)
                        </p>
                        <p className="text-[10px] text-[var(--text-secondary)]">
                          Data aktif sejak {firstActiveLabel} ({activeMonthsCount} bln)
                        </p>
                      </div>
                      {selectedMonths !== activeMonthsCount && (
                        <button
                          type="button"
                          onClick={() => {
                            setUserPickedMonths(null);
                            setRangeMenuOpen(false);
                          }}
                          className="shrink-0 rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-bold text-primary hover:bg-primary/25"
                        >
                          Awal Data
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-1">
                      {MONTH_OPTIONS.map((m) => {
                        const isSelected = selectedMonths === m;
                        const isWithinActiveHistory = m <= activeMonthsCount;
                        const isExactStartSpan = m === activeMonthsCount;
                        return (
                          <button
                            key={m}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            onClick={() => {
                              setUserPickedMonths(m);
                              setRangeMenuOpen(false);
                            }}
                            className={`flex items-center justify-between gap-1 rounded-xl px-2.5 py-1.5 text-left text-xs transition-all ${
                              isSelected
                                ? 'bg-primary text-white font-bold shadow-ios-glow'
                                : isWithinActiveHistory
                                  ? 'font-semibold text-[var(--text-primary)] hover:bg-surface-muted'
                                  : 'font-medium text-[var(--text-secondary)] opacity-75 hover:opacity-100 hover:bg-surface-muted'
                            }`}
                          >
                            <span className="flex items-center gap-1.5">
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  isSelected
                                    ? 'bg-white'
                                    : isWithinActiveHistory
                                      ? 'bg-income'
                                      : 'bg-slate-400/50'
                                }`}
                              />
                              <span>{m} Bulan</span>
                            </span>
                            {isSelected ? (
                              <Check className="h-3.5 w-3.5 shrink-0" />
                            ) : isExactStartSpan ? (
                              <span className="rounded bg-primary/15 px-1 py-0.5 text-[9px] font-bold text-primary">
                                Awal
                              </span>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Adaptive Hybrid Balance + Cashflow Chart */}
            <div className="h-56 w-full pt-1">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartData} margin={{ top: 8, right: 6, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="indigoColGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#2528D0" stopOpacity={0.78} />
                      <stop offset="60%" stopColor="#6366F1" stopOpacity={0.25} />
                      <stop offset="100%" stopColor="#6366F1" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    vertical={false}
                    strokeDasharray="3 4"
                    stroke={theme === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.06)'}
                  />
                  <XAxis
                    dataKey="label"
                    interval="preserveStartEnd"
                    tick={{ fontSize: 11, fill: theme === 'dark' ? '#94A3B8' : '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 10, fill: theme === 'dark' ? '#94A3B8' : '#64748B' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) =>
                      v >= 1_000_000
                        ? `${(v / 1_000_000).toFixed(1)}jt`
                        : v >= 1_000
                          ? `${Math.round(v / 1_000)}rb`
                          : String(v)
                    }
                  />
                  <Tooltip content={<CustomChartTooltip currency={data.currency} />} />
                  <Bar
                    dataKey="BarSaldo"
                    fill="url(#indigoColGrad)"
                    barSize={selectedMonths > 8 ? 10 : 16}
                    radius={[8, 8, 2, 2]}
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="Saldo"
                    stroke={theme === 'dark' ? '#6366F1' : '#2528D0'}
                    strokeWidth={2.5}
                    isAnimationActive={false}
                    dot={{ r: 3, fill: theme === 'dark' ? '#818CF8' : '#2528D0', strokeWidth: 0 }}
                    activeDot={{
                      r: 6,
                      fill: '#2528D0',
                      stroke: '#FFFFFF',
                      strokeWidth: 3,
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="Pengeluaran"
                    stroke="#F87171"
                    strokeWidth={1.75}
                    strokeDasharray="4 4"
                    dot={false}
                    isAnimationActive={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>

            {/* Income / Outcome Split Footer (dynamically reflects selected 1..12 month range) */}
            <div className="grid grid-cols-2 gap-4 border-t border-[var(--hairline)] pt-4">
              <div>
                <p className="text-xs font-medium text-[var(--text-secondary)]">Pemasukan</p>
                <p className="mt-1 text-lg sm:text-xl font-bold tabular-nums text-[var(--text-primary)]">
                  {displayMoney(periodIncome, data.currency)}
                </p>
                <p className="mt-0.5 text-[11px] font-medium text-income capitalize">
                  {periodLabelText}
                </p>
              </div>
              <div className="border-l border-[var(--hairline)] pl-4">
                <p className="text-xs font-medium text-[var(--text-secondary)]">Pengeluaran</p>
                <p className="mt-1 text-lg sm:text-xl font-bold tabular-nums text-[var(--text-primary)]">
                  {displayMoney(periodExpense, data.currency)}
                </p>
                <p className="mt-0.5 text-[11px] font-medium text-expense capitalize">
                  {periodLabelText}
                </p>
              </div>
            </div>
          </Card>

          {/* Recent Transactions Reference Table Card */}
          <Card className="relative z-10">
            <div className="flex items-center justify-between">
              <h2 className="ios-title text-base">Transaksi Terbaru</h2>
              <Link
                href="/transactions"
                className="text-xs font-semibold text-primary hover:underline"
              >
                Lihat semua
              </Link>
            </div>

            {data.recentTransactions.length === 0 ? (
              <p className="py-8 text-center text-sm text-[var(--text-secondary)]">
                Belum ada transaksi tercatat.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-[var(--hairline)] text-[11px] font-medium text-[var(--text-secondary)]">
                      <th className="pb-2.5 pr-3 font-medium">Transaksi</th>
                      <th className="pb-2.5 px-2 font-medium whitespace-nowrap">Tanggal</th>
                      <th className="pb-2.5 px-2 text-right font-medium whitespace-nowrap">
                        Nominal
                      </th>
                      <th className="pb-2.5 pl-2 text-right font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--hairline)]">
                    {data.recentTransactions.slice(0, 6).map((tx) => (
                      <tr
                        key={tx.id}
                        className="transition-colors hover:bg-surface-muted/60"
                      >
                        <td className="py-3 pr-3">
                          <p className="font-semibold text-[var(--text-primary)] truncate max-w-[160px] sm:max-w-[220px]">
                            {tx.merchant || tx.category?.name || tx.type}
                          </p>
                          <p className="text-[11px] text-[var(--text-secondary)]">
                            {tx.account.name}
                          </p>
                        </td>
                        <td className="py-3 px-2 text-xs text-[var(--text-secondary)] whitespace-nowrap">
                          {formatShortDate(tx.date)}
                        </td>
                        <td className="py-3 px-2 text-right font-bold tabular-nums whitespace-nowrap text-[var(--text-primary)]">
                          {hideBalances
                            ? displayMoney(tx.amount, tx.currency)
                            : `${tx.type === 'INCOME' ? '+' : tx.type === 'EXPENSE' ? '-' : ''}${formatCurrency(tx.amount, tx.currency)}`}
                        </td>
                        <td className="py-3 pl-2 text-right">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-white ${
                              tx.type === 'INCOME'
                                ? 'bg-income'
                                : tx.type === 'EXPENSE'
                                  ? 'bg-expense'
                                  : 'bg-primary'
                            }`}
                          >
                            {tx.type === 'INCOME'
                              ? 'Masuk'
                              : tx.type === 'EXPENSE'
                                ? 'Keluar'
                                : 'Transfer'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>

        {/* Right Analytics Column */}
        <div className="ui-stagger-children lg:col-span-5 space-y-5">
          <FinancialScoreCard
            score={financialScore}
            deltaPercent={data.cashflow.savingsRate}
          />

          <FinancialPerformanceBanner percentage={financialScore} />

          <MonthlyExpensesCard
            categories={data.expenseByCategory}
            currency={data.currency}
            periodLabel={data.expensePeriodLabel}
          />

          {data.budgets.length > 0 && (
            <Card>
              <div className="flex items-center justify-between">
                <h2 className="ios-title text-base">Status Anggaran</h2>
                <Link
                  href="/budgets"
                  className="text-xs font-semibold text-primary hover:underline"
                >
                  Kelola
                </Link>
              </div>
              <div className="mt-4 space-y-3.5">
                {data.budgets.slice(0, 4).map((b) => (
                  <div key={b.id}>
                    <div className="flex justify-between text-xs sm:text-sm">
                      <span className="font-semibold">{b.category.name}</span>
                      <span className="tabular-nums text-xs text-[var(--text-secondary)]">
                        {displayMoney(b.spent, b.currency)} / {displayMoney(b.limit, b.currency)}
                      </span>
                    </div>
                    <div className="ios-gauge-track mt-1.5 h-2 w-full">
                      <div
                        className={`ios-gauge-fill ${
                          b.level === 'EXCEEDED_100'
                            ? 'bg-expense'
                            : b.level === 'WARNING_80'
                              ? 'bg-warning'
                              : 'bg-gradient-to-r from-[#0A0F4D] via-[#2528D0] to-[#7C3AED]'
                        }`}
                        style={{ width: `${Math.min(100, b.percentage)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
