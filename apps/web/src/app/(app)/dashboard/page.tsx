'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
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
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">Dashboard Keuangan</h1>
          <p className="text-sm text-[var(--text-secondary)]">Ringkasan saldo, arus kas, dan anggaran bulan ini</p>
        </div>
        <Link
          href="/assistant"
          className="rounded-lg bg-primary/10 px-3.5 py-2 text-sm font-semibold text-primary hover:bg-primary/20"
        >
          Tanya Asisten AI
        </Link>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <p className="text-xs font-medium text-[var(--text-secondary)]">Total Saldo</p>
          <p className="mt-2 text-2xl font-bold tabular-nums">
            {formatCurrency(data.totalBalance, data.currency)}
          </p>
        </Card>
        <Card>
          <p className="text-xs font-medium text-[var(--text-secondary)]">Pemasukan Bulan Ini</p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-income">
            {formatCurrency(data.cashflow.income, data.currency)}
          </p>
        </Card>
        <Card>
          <p className="text-xs font-medium text-[var(--text-secondary)]">Pengeluaran Bulan Ini</p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-expense">
            {formatCurrency(data.cashflow.expense, data.currency)}
          </p>
        </Card>
        <Card>
          <p className="text-xs font-medium text-[var(--text-secondary)]">Arus Kas Bersih</p>
          <p className="mt-2 text-2xl font-bold tabular-nums">
            {formatCurrency(data.cashflow.net, data.currency)}
          </p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Rasio tabungan: {data.cashflow.savingsRate}%
          </p>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="text-base font-semibold">Pengeluaran per Kategori</h2>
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
                    innerRadius={55}
                    outerRadius={88}
                    paddingAngle={2}
                  >
                    {pieData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val: number) => formatCurrency(val, data.currency)} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
          <div className="mt-2 flex flex-wrap gap-2">
            {pieData.slice(0, 6).map((item) => (
              <span key={item.name} className="inline-flex items-center gap-1.5 text-xs">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                {item.name} ({item.percentage}%)
              </span>
            ))}
          </div>
        </Card>

        <Card>
          <h2 className="text-base font-semibold">Tren Arus Kas 6 Bulan</h2>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trendData}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(val: number) => formatCurrency(val, data.currency)} />
                <Bar dataKey="Pemasukan" fill="#16A34A" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Pengeluaran" fill="#DC2626" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Budgets & Recent Transactions */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">Status Anggaran</h2>
            <Link href="/budgets" className="text-xs font-medium text-primary hover:underline">
              Kelola
            </Link>
          </div>
          {data.budgets.length === 0 ? (
            <p className="py-8 text-center text-sm text-[var(--text-secondary)]">
              Belum ada anggaran bulan ini.
            </p>
          ) : (
            <div className="mt-4 space-y-3">
              {data.budgets.map((b) => (
                <div key={b.id}>
                  <div className="flex justify-between text-sm">
                    <span className="font-medium">{b.category.name}</span>
                    <span className="tabular-nums text-xs">
                      {formatCurrency(b.spent, b.currency)} / {formatCurrency(b.limit, b.currency)} (
                      {b.percentage}%)
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-surface-muted">
                    <div
                      className={`h-full rounded-full ${
                        b.level === 'EXCEEDED_100'
                          ? 'bg-red-600'
                          : b.level === 'WARNING_80'
                            ? 'bg-amber-500'
                            : 'bg-primary'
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
            <h2 className="text-base font-semibold">Transaksi Terbaru</h2>
            <Link href="/transactions" className="text-xs font-medium text-primary hover:underline">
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
                <li key={tx.id} className="flex items-center justify-between py-2.5 text-sm">
                  <div>
                    <p className="font-medium">{tx.merchant || tx.category?.name || tx.type}</p>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {tx.account.name} • {tx.date.slice(0, 10)}
                    </p>
                  </div>
                  <span
                    className={`font-semibold tabular-nums ${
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
