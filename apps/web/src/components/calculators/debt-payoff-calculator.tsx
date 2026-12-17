'use client';

import React, { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  calculateDebtPayoff,
  formatCompactRp,
  formatRp,
  type DebtItemInput,
} from '@/lib/calculators-math';
import { useAppContext } from '@/components/providers';
import { Button, Card } from '@/components/ui/primitives';

export function DebtPayoffCalculator() {
  const { theme } = useAppContext();
  const [extraBudget, setExtraBudget] = useState(1_500_000);
  const [debts, setDebts] = useState<DebtItemInput[]>([
    { id: '1', name: 'Kartu Kredit', balance: 12_000_000, annualRatePercent: 21, minPayment: 600_000 },
    { id: '2', name: 'Paylater', balance: 4_500_000, annualRatePercent: 28, minPayment: 450_000 },
    { id: '3', name: 'Cicilan Motor', balance: 18_000_000, annualRatePercent: 12, minPayment: 1_100_000 },
  ]);

  const result = useMemo(
    () => calculateDebtPayoff(debts, extraBudget),
    [debts, extraBudget],
  );

  function addDebt() {
    setDebts((prev) => [
      ...prev,
      {
        id: `${Date.now()}`,
        name: `Utang ${prev.length + 1}`,
        balance: 5_000_000,
        annualRatePercent: 18,
        minPayment: 350_000,
      },
    ]);
  }

  function updateDebt(id: string, patch: Partial<DebtItemInput>) {
    setDebts((prev) => prev.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  }

  function removeDebt(id: string) {
    setDebts((prev) => (prev.length > 1 ? prev.filter((d) => d.id !== id) : prev));
  }

  const gridStroke = theme === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)';
  const axisColor = theme === 'dark' ? 'rgba(203,213,225,0.72)' : '#64748B';

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
        <Card className="lg:col-span-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="ios-title text-lg">Daftar Utang &amp; Cicilan</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Bandingkan metode Avalanche (bunga terbesar) vs Snowball (saldo terkecil).
              </p>
            </div>
            <Button type="button" variant="secondary" size="sm" onClick={addDebt}>
              <Plus className="h-3.5 w-3.5" />
              Tambah
            </Button>
          </div>

          <div className="space-y-3">
            {debts.map((debt) => (
              <div
                key={debt.id}
                className="rounded-2xl bg-surface-muted/45 p-3 border border-[var(--hairline)] space-y-2.5"
              >
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={debt.name}
                    onChange={(e) => updateDebt(debt.id, { name: e.target.value })}
                    placeholder="Nama utang"
                    className="flex-1 border border-border px-3 py-2 text-sm font-medium"
                  />
                  <button
                    type="button"
                    onClick={() => removeDebt(debt.id)}
                    aria-label="Hapus utang"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-expense/15 hover:text-expense transition-colors"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[10px] font-semibold uppercase text-[var(--text-secondary)]">
                      Sisa Saldo (Rp)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={500000}
                      value={debt.balance}
                      onChange={(e) => updateDebt(debt.id, { balance: Number(e.target.value) })}
                      className="mt-1 w-full border border-border px-2.5 py-2 text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold uppercase text-[var(--text-secondary)]">
                      Bunga / Thn (%)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={120}
                      step={0.5}
                      value={debt.annualRatePercent}
                      onChange={(e) =>
                        updateDebt(debt.id, { annualRatePercent: Number(e.target.value) })
                      }
                      className="mt-1 w-full border border-border px-2.5 py-2 text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold uppercase text-[var(--text-secondary)]">
                      Min. Bayar / Bln
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={50000}
                      value={debt.minPayment}
                      onChange={(e) => updateDebt(debt.id, { minPayment: Number(e.target.value) })}
                      className="mt-1 w-full border border-border px-2.5 py-2 text-xs tabular-nums"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)]">
              Dana Ekstra Pelunasan / Bulan (di luar cicilan minimum)
            </label>
            <input
              type="number"
              min={0}
              step={100000}
              value={extraBudget}
              onChange={(e) => setExtraBudget(Number(e.target.value))}
              className="mt-1.5 w-full border border-border px-3.5 py-2.5 text-sm tabular-nums"
            />
            <p className="mt-1 text-[11px] text-[var(--text-secondary)] tabular-nums">
              Total angsuran bulanan: {formatRp(result.totalMinPayment + extraBudget)} (Total utang:{' '}
              {formatRp(result.totalDebt)})
            </p>
          </div>
        </Card>

        <div className="lg:col-span-6 space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Card className="ios-indigo-glass text-white space-y-2">
              <div className="relative z-10 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-white/80">
                  Avalanche (Hemat Bunga)
                </span>
                <span className="rounded-full bg-emerald-400/25 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
                  Optimal
                </span>
              </div>
              <p className="relative z-10 text-2xl font-bold tabular-nums">
                {result.avalanche.months} bulan
              </p>
              <p className="relative z-10 text-xs text-white/80 tabular-nums">
                Total bunga: <strong>{formatRp(result.avalanche.totalInterest)}</strong>
              </p>
              {result.interestSavedByAvalanche > 0 && (
                <p className="relative z-10 text-xs text-emerald-200 font-semibold tabular-nums">
                  Hemat {formatRp(result.interestSavedByAvalanche)} dibanding Snowball
                </p>
              )}
            </Card>

            <Card className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  Snowball (Cepat Menang)
                </span>
                <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-500">
                  Psikologis
                </span>
              </div>
              <p className="text-2xl font-bold tabular-nums">{result.snowball.months} bulan</p>
              <p className="text-xs text-[var(--text-secondary)] tabular-nums">
                Total bunga: <strong className="text-expense">{formatRp(result.snowball.totalInterest)}</strong>
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                Lunas utang terkecil dulu untuk motivasi cepat.
              </p>
            </Card>
          </div>

          <Card className="space-y-3">
            <h3 className="ios-title text-base">Grafik Penurunan Saldo Utang</h3>
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={result.chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis
                    tickFormatter={(v) => formatCompactRp(Number(v))}
                    tick={{ fill: axisColor, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={68}
                  />
                  <Tooltip
                    formatter={(val: number, name: string) => [formatRp(val), name]}
                    contentStyle={{
                      borderRadius: '16px',
                      border: '1px solid var(--border)',
                      background: 'var(--option-bg)',
                      color: 'var(--option-fg)',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Line type="monotone" dataKey="Avalanche" stroke="#2528D0" strokeWidth={2.5} dot={false} />
                  <Line type="monotone" dataKey="Snowball" stroke="#F43F5E" strokeWidth={2.2} strokeDasharray="5 4" dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-primary mb-2">
                Urutan Lunas — Avalanche
              </h4>
              <ol className="space-y-1.5 text-xs">
                {result.avalanche.payoffOrder.map((p, i) => (
                  <li key={`${p.name}-${i}`} className="flex justify-between">
                    <span>
                      {i + 1}. {p.name}
                    </span>
                    <span className="font-semibold tabular-nums">Bulan ke-{p.payoffMonth}</span>
                  </li>
                ))}
              </ol>
            </div>
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-rose-500 mb-2">
                Urutan Lunas — Snowball
              </h4>
              <ol className="space-y-1.5 text-xs">
                {result.snowball.payoffOrder.map((p, i) => (
                  <li key={`${p.name}-${i}`} className="flex justify-between">
                    <span>
                      {i + 1}. {p.name}
                    </span>
                    <span className="font-semibold tabular-nums">Bulan ke-{p.payoffMonth}</span>
                  </li>
                ))}
              </ol>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
