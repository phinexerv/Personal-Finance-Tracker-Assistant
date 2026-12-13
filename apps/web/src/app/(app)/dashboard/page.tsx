'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Search, Sparkles } from 'lucide-react';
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

interface DashboardData {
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
  sixMonthTrend: Array<{
    period: string;
    label: string;
    income: string;
    expense: string;
    net: string;
  }>;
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

function formatShortDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' }).format(
      new Date(iso),
    );
  } catch {
    return iso.slice(0, 10);
  }
}

export default function DashboardPage() {
  const { refreshTick, theme, profile, updateProfile } = useAppContext();
  const [data, setData] = useState<DashboardData | null>(() =>
    getCachedDashboard<DashboardData>(),
  );
  const [loading, setLoading] = useState<boolean>(() => !getCachedDashboard<DashboardData>());

  useEffect(() => {
    let active = true;
    const cached = getCachedDashboard<DashboardData>();
    if (cached && !data) {
      setData(cached);
      setLoading(false);
    } else if (!cached && !data) {
      setLoading(true);
    }

    fetchDashboardDeduplicated(() => apiClient.getDashboard())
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
    : 'FT';

  if (loading) {
    return (
      <div className="space-y-5">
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

  const trendData = data.sixMonthTrend.map((t) => ({
    label: t.label,
    Pemasukan: Number(t.income),
    Pengeluaran: Number(t.expense),
    SaldoBersih: Math.max(0, Number(t.income)),
  }));

  const exceededBudgets = data.budgets.filter((b) => b.level === 'EXCEEDED_100').length;
  const financialScore = computeFinancialScore(data.cashflow.savingsRate, exceededBudgets);
  const netNum = Number(data.cashflow.net);

  const tooltipStyle: React.CSSProperties =
    theme === 'dark'
      ? {
          backgroundColor: 'rgba(18, 22, 42, 0.88)',
          border: '1px solid rgba(255, 255, 255, 0.2)',
          borderRadius: '18px',
          color: '#F8FAFC',
          backdropFilter: 'blur(20px)',
          boxShadow: '0 14px 32px rgba(0, 0, 0, 0.45)',
          fontSize: '12px',
        }
      : {
          backgroundColor: 'rgba(255, 255, 255, 0.92)',
          border: '1px solid rgba(255, 255, 255, 0.95)',
          borderRadius: '18px',
          color: '#0B0D14',
          backdropFilter: 'blur(20px)',
          boxShadow: '0 14px 32px rgba(24, 30, 75, 0.14)',
          fontSize: '12px',
        };

  return (
    <div className="space-y-5">
      {/* Greeting Header matching Reference */}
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
            href="/assistant"
            aria-label="Tanya Asisten AI"
            className="ios-glass-pill hidden sm:inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold text-primary hover:scale-[1.02] transition-transform"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Asisten AI</span>
          </Link>
          <Link
            href="/settings"
            aria-label="Profil"
            className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-[#0A0F4D] via-[#2528D0] to-[#7C3AED] text-xs font-bold text-white shadow-ios-glow ring-2 ring-white/80 dark:ring-white/25 hover:scale-105 transition-transform"
          >
            {avatarUrl ? (
              <img src={avatarUrl} alt={userName || 'Profil'} className="h-full w-full object-cover" />
            ) : (
              initials
            )}
          </Link>
        </div>
      </div>

      {/* Main Bento Layout */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
        {/* Left Primary Column: Hero Balance + Chart + Income/Outcome + Recent Transactions */}
        <div className="lg:col-span-7 space-y-5">
          <Card className="space-y-5">
            {/* Total Balance Header */}
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[var(--text-secondary)]">Total Saldo</p>
                <div className="mt-1 flex flex-wrap items-center gap-2.5">
                  <p className="text-3xl sm:text-4xl font-bold tabular-nums tracking-tight">
                    {formatCurrency(data.totalBalance, data.currency)}
                  </p>
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold text-white ${
                      data.cashflow.savingsRate >= 0 ? 'bg-income' : 'bg-expense'
                    }`}
                  >
                    {data.cashflow.savingsRate >= 0 ? '+' : ''}
                    {data.cashflow.savingsRate}%
                  </span>
                </div>
                <p className="mt-1 text-xs text-[var(--text-secondary)] tabular-nums">
                  <span className="font-semibold text-[var(--text-primary)]">
                    {netNum >= 0 ? '+' : ''}
                    {formatCurrency(data.cashflow.net, data.currency)}
                  </span>{' '}
                  arus kas bersih bulan ini
                </p>
              </div>
              <Link
                href="/reports"
                className="ios-glass-pill shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-primary/40"
              >
                6 Bulan ▾
              </Link>
            </div>

            {/* Hybrid Vertical Gradient Bar + Smooth Indigo Line Chart */}
            <div className="h-56 w-full pt-1">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={trendData} margin={{ top: 8, right: 6, left: -18, bottom: 0 }}>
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
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(val: number) => formatCurrency(val, data.currency)}
                  />
                  <Bar
                    dataKey="Pemasukan"
                    fill="url(#indigoColGrad)"
                    barSize={14}
                    radius={[8, 8, 2, 2]}
                  />
                  <Line
                    type="monotone"
                    dataKey="Pemasukan"
                    stroke="#2528D0"
                    strokeWidth={2.5}
                    dot={{ r: 3, fill: '#2528D0', strokeWidth: 0 }}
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
                    stroke="#94A3B8"
                    strokeWidth={1.75}
                    strokeDasharray="4 4"
                    dot={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>

            {/* Income / Outcome Split Footer (inside Total Balance Card like reference) */}
            <div className="grid grid-cols-2 gap-4 border-t border-[var(--hairline)] pt-4">
              <div>
                <p className="text-xs font-medium text-[var(--text-secondary)]">Pemasukan</p>
                <p className="mt-1 text-lg sm:text-xl font-bold tabular-nums text-[var(--text-primary)]">
                  {formatCurrency(data.cashflow.income, data.currency)}
                </p>
                <p className="mt-0.5 text-[11px] font-medium text-income">
                  Bulan berjalan
                </p>
              </div>
              <div className="border-l border-[var(--hairline)] pl-4">
                <p className="text-xs font-medium text-[var(--text-secondary)]">Pengeluaran</p>
                <p className="mt-1 text-lg sm:text-xl font-bold tabular-nums text-[var(--text-primary)]">
                  {formatCurrency(data.cashflow.expense, data.currency)}
                </p>
                <p className="mt-0.5 text-[11px] font-medium text-expense">
                  Bulan berjalan
                </p>
              </div>
            </div>
          </Card>

          {/* Recent Transactions Reference Table Card */}
          <Card>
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
                          {tx.type === 'INCOME' ? '+' : tx.type === 'EXPENSE' ? '-' : ''}
                          {formatCurrency(tx.amount, tx.currency)}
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

        {/* Right Analytics Column: Financial Score Arc + Indigo Performance Banner + Monthly Expenses + Budgets */}
        <div className="lg:col-span-5 space-y-5">
          <FinancialScoreCard
            score={financialScore}
            deltaPercent={data.cashflow.savingsRate}
          />

          <FinancialPerformanceBanner percentage={financialScore} />

          <MonthlyExpensesCard
            categories={data.expenseByCategory}
            currency={data.currency}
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
                        {formatCurrency(b.spent, b.currency)} / {formatCurrency(b.limit, b.currency)}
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
