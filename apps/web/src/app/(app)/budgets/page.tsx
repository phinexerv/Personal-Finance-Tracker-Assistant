'use client';

import React, { useEffect, useState } from 'react';
import { formatCurrency } from '@fintrack/shared';
import { apiClient } from '@/lib/api';
import { useAppContext } from '@/components/providers';
import { Button, Card, EmptyState } from '@/components/ui/primitives';
import { CurrencyInput } from '@/components/ui/currency-input';

interface BudgetRow {
  id: string;
  category: { id: string; name: string; color: string };
  spent: string;
  limit: string;
  remaining: string;
  percentage: number;
  level: 'OK' | 'WARNING_80' | 'EXCEEDED_100';
  currency: string;
}

export default function BudgetsPage() {
  const { toast, refreshTick, triggerRefresh } = useAppContext();
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [budgets, setBudgets] = useState<BudgetRow[]>([]);
  const [categories, setCategories] = useState<Array<{ id: string; name: string }>>([]);
  const [categoryId, setCategoryId] = useState('');
  const [limitAmount, setLimitAmount] = useState('');

  useEffect(() => {
    Promise.all([apiClient.getBudgets(month, year), apiClient.getCategories('EXPENSE')])
      .then(([bRes, cRes]) => {
        setBudgets(bRes as unknown as BudgetRow[]);
        const cats = cRes as unknown as Array<{ id: string; name: string }>;
        setCategories(cats);
        if (cats[0] && !categoryId) setCategoryId(cats[0].id);
      })
      .catch(() => undefined);
  }, [month, year, refreshTick]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiClient.upsertBudget({
        categoryId,
        month,
        year,
        limitAmount,
        currency: 'IDR',
        rolloverUnused: false,
      });
      toast('Anggaran berhasil disimpan', 'success');
      setLimitAmount('');
      triggerRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal menyimpan anggaran', 'error');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="p3-title text-2xl sm:text-3xl">Anggaran Bulanan</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Pantau batas pengeluaran per kategori dengan peringatan di 80% dan 100%
          </p>
        </div>
        <div className="flex gap-2">
          <select
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className="rounded-lg border border-border bg-surface px-3 py-1.5 text-sm"
          >
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
              <option key={m} value={m}>
                Bulan {m}
              </option>
            ))}
          </select>
          <input
            type="number"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="w-24 rounded-lg border border-border bg-surface px-3 py-1.5 text-sm"
          />
        </div>
      </div>

      <Card>
        <h2 className="p3-title text-base">Atur / Perbarui Anggaran</h2>
        <form onSubmit={handleSave} className="mt-3 flex flex-wrap gap-3">
          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="flex-1 min-w-[180px] rounded-lg border border-border bg-background px-3 py-2 text-sm"
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <CurrencyInput
            required
            currency="IDR"
            placeholder="Batas bulanan"
            value={limitAmount}
            onValueChange={(canonical) => setLimitAmount(canonical)}
            className="w-56"
            inputClassName="rounded-lg py-2"
          />
          <Button type="submit">Simpan Anggaran</Button>
        </form>
      </Card>

      {budgets.length === 0 ? (
        <EmptyState
          title="Belum ada anggaran"
          description="Tetapkan batas pengeluaran per kategori untuk periode ini."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {budgets.map((b) => (
            <Card key={b.id}>
              <div className="flex items-center justify-between">
                <h3 className="font-semibold">{b.category.name}</h3>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide ${
                    b.level === 'EXCEEDED_100'
                      ? 'bg-expense/20 text-expense border border-expense/40'
                      : b.level === 'WARNING_80'
                        ? 'bg-warning/20 text-warning border border-warning/40'
                        : 'bg-income/15 text-income border border-income/30'
                  }`}
                >
                  {b.level === 'EXCEEDED_100'
                    ? 'Melebihi 100%'
                    : b.level === 'WARNING_80'
                      ? 'Peringatan ≥ 80%'
                      : 'Aman'}
                </span>
              </div>
              <div className="mt-3 flex justify-between text-sm tabular-nums">
                <span>Terpakai: {formatCurrency(b.spent, b.currency)}</span>
                <span>Batas: {formatCurrency(b.limit, b.currency)}</span>
              </div>
              <div className="p3-gauge-track mt-2.5 h-3 w-full">
                <div
                  className={`ios-gauge-fill ${
                    b.level === 'EXCEEDED_100'
                      ? 'bg-gradient-to-r from-[#FF453A] to-[#FF6961]'
                      : b.level === 'WARNING_80'
                        ? 'bg-gradient-to-r from-[#FF9F0A] to-[#FFD60A]'
                        : 'bg-gradient-to-r from-[#0A0F4D] via-[#2528D0] to-[#7C3AED]'
                  }`}
                  style={{ width: `${Math.min(100, b.percentage)}%` }}
                />
              </div>
              <p className="mt-2 text-xs text-[var(--text-secondary)] tabular-nums">
                Sisa: {formatCurrency(b.remaining, b.currency)} ({b.percentage}%)
              </p>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
