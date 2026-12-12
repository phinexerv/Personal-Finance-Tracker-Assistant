'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Sparkles } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatCurrency } from '@fintrack/shared';
import { apiClient } from '@/lib/api';
import { useAppContext } from '@/components/providers';
import { Card, EmptyState, Skeleton } from '@/components/ui/primitives';

interface DashboardData {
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
  sixMonthTrend: Array<{ period: string; label: string; income: string; expense: string; net: string }>;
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
  upcomingBills: Array<{ id: string; name: string; amount: string; currency: string; dueDate: string }>;
}

const CHART_TOOLTIP_STYLE: React.CSSProperties = {
  backgroundColor: 'rgba(5, 19, 60, 0.92)',
  border: '1px solid rgba(0, 216, 255, 0.45)',
  borderRadius: '12px',
  color: '#F2FAFF',
  backdropFilter: 'blur(12px)',
  boxShadow: '0 10px 28px rgba(0, 8, 30, 0.55)',
};

export default function DashboardPage() {
  const { refreshTick } = useAppContext();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    apiClient
      .getDashboard()
      .then((res) => setData(res as unknown as DashboardData))
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, [refreshTick]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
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

  const pieData = data.expenseByCategory.map((c) => ({
    name: c.name,
    value: Number(c.amount),
    color: c.color,
    percentage: c.percentage,
  }));

  const trendData = data.sixMonthTrend.map((t) => ({
    label: t.label,
    Pemasukan: Number(t.income),
    Pengeluaran: Number(t.expense),
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.26em] text-primary">
            Personal Finance Command
          </p>
          <h1 className="p3-title text-2xl sm:text-3xl mt-0.5">Dashboard Keuangan</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Ringkasan saldo, arus kas, dan status anggaran bulan ini
          </p>
        </div>
        <Link
          href="/assistant"
          className="inline-flex items-center gap-2 rounded-xl border border-primary/40 bg-primary/15 px-4 py-2.5 text-sm font-bold italic uppercase tracking-wide text-primary shadow-p3-glow backdrop-blur-md transition-all hover:bg-primary hover:text-[#031233]"
        >
          <Sparkles className="h-4 w-4" />
          Tanya Asisten AI
        </Link>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p3-wallet-card border-primary/40">
          <div className="inline-block -skew-x-12 bg-white px-2 py-0.5 text-[10px] font-black uppercase tracking-widest text-[#041336] shadow-sm">
            <span className="inline-block skew-x-12">Current Wallet</span>
          </div>
          <p className="mt-2.5 text-2xl font-extrabold tabular-nums tracking-tight">
            {formatCurrency(data.totalBalance, data.currency)}
          </p>
          <p className="mt-1 text-[11px] font-medium text-[var(--text-secondary)]">Total seluruh dompet aktif</p>
        </Card>
        <Card>
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            Pemasukan Bulan Ini
          </p>
          <p className="mt-2.5 text-2xl font-extrabold tabular-nums text-income">
            {formatCurrency(data.cashflow.income, data.currency)}
          </p>
        </Card>
        <Card>
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            Pengeluaran Bulan Ini
          </p>
          <p className="mt-2.5 text-2xl font-extrabold tabular-nums text-expense">
            {formatCurrency(data.cashflow.expense, data.currency)}
          </p>
        </Card>
        <Card>
          <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            Arus Kas Bersih
          </p>
          <p className="mt-2.5 text-2xl font-extrabold tabular-nums text-primary">
            {formatCurrency(data.cashflow.net, data.currency)}
          </p>
          <p className="mt-1 text-xs font-semibold text-[var(--text-secondary)]">
            Rasio tabungan: <span className="text-warning">{data.cashflow.savingsRate}%</span>
          </p>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="p3-title text-base">Pengeluaran per Kategori</h2>
          {pieData.length === 0 ? (
            <p className="py-12 text-center text-sm text-[var(--text-secondary)]">
              Belum ada pengeluaran bulan ini.
            </p>
          ) : (
            <div className="mt-4 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={56}
                    outerRadius={88}
                    paddingAngle={3}
                    stroke="rgba(4, 13, 43, 0.55)"
                    strokeWidth={2}
                  >
                    {pieData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={CHART_TOOLTIP_STYLE}
                    itemStyle={{ color: '#F2FAFF' }}
                    formatter={(val: number) => formatCurrency(val, data.currency)}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
          <div className="mt-2 flex flex-wrap gap-2">
            {pieData.slice(0, 6).map((item) => (
              <span
                key={item.name}
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-muted/50 px-2.5 py-0.5 text-xs font-medium"
              >
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: item.color }} />
                {item.name} ({item.percentage}%)
              </span>
            ))}
          </div>
        </Card>

        <Card>
          <h2 className="p3-title text-base">Tren Arus Kas 6 Bulan</h2>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trendData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(120, 210, 255, 0.18)" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#98D4FF' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#98D4FF' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={CHART_TOOLTIP_STYLE}
                  itemStyle={{ color: '#F2FAFF' }}
                  formatter={(val: number) => formatCurrency(val, data.currency)}
                />
                <Bar dataKey="Pemasukan" fill="#00D8FF" radius={[6, 6, 0, 0]} />
                <Bar dataKey="Pengeluaran" fill="#FF3B6B" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Budgets & Recent Transactions */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <div className="flex items-center justify-between">
            <h2 className="p3-title text-base">Status Anggaran</h2>
            <Link href="/budgets" className="text-xs font-bold uppercase tracking-wider text-primary hover:underline">
              Kelola
            </Link>
          </div>
          {data.budgets.length === 0 ? (
            <p className="py-8 text-center text-sm text-[var(--text-secondary)]">
              Belum ada anggaran bulan ini.
            </p>
          ) : (
            <div className="mt-4 space-y-4">
              {data.budgets.map((b) => (
                <div key={b.id}>
                  <div className="flex justify-between text-sm">
                    <span className="font-semibold">{b.category.name}</span>
                    <span className="tabular-nums text-xs text-[var(--text-secondary)]">
                      {formatCurrency(b.spent, b.currency)} / {formatCurrency(b.limit, b.currency)} (
                      <strong className="text-[var(--text-primary)]">{b.percentage}%</strong>)
                    </span>
                  </div>
                  <div className="p3-gauge-track mt-2 h-2.5 w-full">
                    <div
                      className={`p3-gauge-fill ${
                        b.level === 'EXCEEDED_100'
                          ? 'bg-gradient-to-r from-[#FF1F53] to-[#FF6B8B]'
                          : b.level === 'WARNING_80'
                            ? 'bg-gradient-to-r from-[#F59E0B] to-[#FDE047]'
                            : 'bg-gradient-to-r from-[#00A3FF] to-[#00E5FF]'
                      }`}
                      style={{ width: `${Math.min(100, b.percentage)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <h2 className="p3-title text-base">Transaksi Terbaru</h2>
            <Link
              href="/transactions"
              className="text-xs font-bold uppercase tracking-wider text-primary hover:underline"
            >
              Lihat semua
            </Link>
          </div>
          {data.recentTransactions.length === 0 ? (
            <p className="py-8 text-center text-sm text-[var(--text-secondary)]">
              Belum ada transaksi tercatat.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-border">
              {data.recentTransactions.slice(0, 6).map((tx) => (
                <li
                  key={tx.id}
                  className="flex items-center justify-between py-2.5 px-2 -mx-2 rounded-lg text-sm transition-colors hover:bg-surface-muted/40"
                >
                  <div>
                    <p className="font-semibold">{tx.merchant || tx.category?.name || tx.type}</p>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {tx.account.name} • {tx.date.slice(0, 10)}
                    </p>
                  </div>
                  <span
                    className={`font-bold tabular-nums ${
                      tx.type === 'INCOME'
                        ? 'text-income'
                        : tx.type === 'EXPENSE'
                          ? 'text-expense'
                          : 'text-transfer'
                    }`}
                  >
                    {tx.type === 'INCOME' ? '+' : tx.type === 'EXPENSE' ? '-' : ''}
                    {formatCurrency(tx.amount, tx.currency)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
