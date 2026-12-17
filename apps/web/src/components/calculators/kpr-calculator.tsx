'use client';

import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { calculateKprAmortization, formatCompactRp, formatRp } from '@/lib/calculators-math';
import { useAppContext } from '@/components/providers';
import { Card } from '@/components/ui/primitives';

export function KprCalculator() {
  const { theme } = useAppContext();
  const [propertyPrice, setPropertyPrice] = useState(850_000_000);
  const [downPaymentPercent, setDownPaymentPercent] = useState(20);
  const [tenorYears, setTenorYears] = useState(15);
  const [fixedRatePercent, setFixedRatePercent] = useState(5.5);
  const [fixedYears, setFixedYears] = useState(3);
  const [floatingRatePercent, setFloatingRatePercent] = useState(11.0);

  const result = useMemo(
    () =>
      calculateKprAmortization({
        propertyPrice,
        downPaymentPercent,
        tenorYears,
        fixedRatePercent,
        fixedYears,
        floatingRatePercent,
      }),
    [propertyPrice, downPaymentPercent, tenorYears, fixedRatePercent, fixedYears, floatingRatePercent],
  );

  const gridStroke = theme === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)';
  const axisColor = theme === 'dark' ? 'rgba(203,213,225,0.72)' : '#64748B';

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
        <Card className="lg:col-span-5 space-y-4">
          <div>
            <h2 className="ios-title text-lg">Simulasi KPR Bank</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Bandingkan cicilan masa bunga fixed dan perkiraan lonjakan saat masuk floating.
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)]">
              Harga Properti (Rp)
            </label>
            <input
              type="number"
              min={50_000_000}
              step={25_000_000}
              value={propertyPrice}
              onChange={(e) => setPropertyPrice(Number(e.target.value))}
              className="mt-1.5 w-full border border-border px-3.5 py-2.5 text-sm tabular-nums"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                Uang Muka / DP (%)
              </label>
              <input
                type="number"
                min={0}
                max={90}
                step={5}
                value={downPaymentPercent}
                onChange={(e) => setDownPaymentPercent(Number(e.target.value))}
                className="mt-1.5 w-full border border-border px-3.5 py-2.5 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                Tenor (Tahun)
              </label>
              <input
                type="number"
                min={1}
                max={30}
                value={tenorYears}
                onChange={(e) => setTenorYears(Number(e.target.value))}
                className="mt-1.5 w-full border border-border px-3.5 py-2.5 text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                Bunga Fixed (%)
              </label>
              <input
                type="number"
                min={0}
                max={25}
                step={0.25}
                value={fixedRatePercent}
                onChange={(e) => setFixedRatePercent(Number(e.target.value))}
                className="mt-1.5 w-full border border-border px-3 py-2.5 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                Masa Fixed (Thn)
              </label>
              <input
                type="number"
                min={0}
                max={tenorYears}
                value={fixedYears}
                onChange={(e) => setFixedYears(Number(e.target.value))}
                className="mt-1.5 w-full border border-border px-3 py-2.5 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                Floating (%)
              </label>
              <input
                type="number"
                min={0}
                max={25}
                step={0.25}
                value={floatingRatePercent}
                onChange={(e) => setFloatingRatePercent(Number(e.target.value))}
                className="mt-1.5 w-full border border-border px-3 py-2.5 text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="rounded-2xl bg-surface-muted/50 p-3.5 border border-[var(--hairline)] text-xs space-y-1.5 tabular-nums">
            <div className="flex justify-between">
              <span className="text-[var(--text-secondary)]">Nominal DP ({downPaymentPercent}%)</span>
              <span className="font-semibold">{formatRp(result.downPaymentAmount)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-secondary)]">Plafon Pinjaman KPR</span>
              <span className="font-bold text-primary">{formatRp(result.loanAmount)}</span>
            </div>
          </div>
        </Card>

        <div className="lg:col-span-7 space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Card className="ios-indigo-glass text-white">
              <p className="relative z-10 text-xs text-white/75">
                Cicilan Fixed (Thn 1–{fixedYears})
              </p>
              <p className="relative z-10 mt-1.5 text-xl font-bold tabular-nums">
                {formatRp(result.fixedMonthlyPayment)}
              </p>
              <p className="relative z-10 mt-1 text-[11px] text-white/75">per bulan</p>
            </Card>
            <Card>
              <p className="text-xs text-[var(--text-secondary)]">
                Est. Cicilan Floating ({floatingRatePercent}%)
              </p>
              <p className="mt-1.5 text-xl font-bold text-warning tabular-nums">
                {formatRp(result.floatingMonthlyPayment)}
              </p>
              <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                {fixedYears < tenorYears ? `mulai tahun ke-${fixedYears + 1}` : 'full fixed'}
              </p>
            </Card>
            <Card>
              <p className="text-xs text-[var(--text-secondary)]">Total Bunga KPR</p>
              <p className="mt-1.5 text-xl font-bold text-expense tabular-nums">
                {formatRp(result.totalInterest)}
              </p>
              <p className="mt-1 text-[11px] text-[var(--text-secondary)] tabular-nums">
                {result.interestRatioPercent}% dari total bayar
              </p>
            </Card>
          </div>

          <Card className="space-y-3">
            <h3 className="ios-title text-base">Komposisi Pokok vs Bunga per Tahun</h3>
            <div className="h-[250px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={result.schedule} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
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
                    formatter={(val: number, name: string) => [
                      formatRp(val),
                      name === 'principalPaidYear' ? 'Pokok Dibayar' : 'Bunga Dibayar',
                    ]}
                    contentStyle={{
                      borderRadius: '16px',
                      border: '1px solid var(--border)',
                      background: 'var(--option-bg)',
                      color: 'var(--option-fg)',
                      fontSize: '12px',
                    }}
                  />
                  <Legend
                    formatter={(val) =>
                      val === 'principalPaidYear' ? 'Pokok Dibayar' : 'Bunga Dibayar'
                    }
                    wrapperStyle={{ fontSize: '12px' }}
                  />
                  <Bar dataKey="principalPaidYear" stackId="a" fill="#2528D0" radius={[0, 0, 4, 4]} />
                  <Bar dataKey="interestPaidYear" stackId="a" fill="#A78BFA" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </div>
      </div>

      <Card className="overflow-x-auto">
        <h3 className="ios-title text-base mb-3">Tabel Amortisasi Tahunan</h3>
        <table className="w-full text-left text-xs sm:text-sm">
          <thead className="border-b border-[var(--hairline)] text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
            <tr>
              <th className="py-2.5 pr-3">Tahun</th>
              <th className="py-2.5 px-3">Fase</th>
              <th className="py-2.5 px-3 text-right">Cicilan / Bln</th>
              <th className="py-2.5 px-3 text-right">Pokok / Thn</th>
              <th className="py-2.5 px-3 text-right">Bunga / Thn</th>
              <th className="py-2.5 pl-3 text-right">Sisa Pokok</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--hairline)] tabular-nums">
            {result.schedule.map((row) => (
              <tr key={row.year} className="hover:bg-surface-muted/40">
                <td className="py-2.5 pr-3 font-semibold">{row.label}</td>
                <td className="py-2.5 px-3">
                  <span
                    className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      row.phase === 'Fixed'
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                        : 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                    }`}
                  >
                    {row.phase}
                  </span>
                </td>
                <td className="py-2.5 px-3 text-right font-semibold">{formatRp(row.monthlyInstallment)}</td>
                <td className="py-2.5 px-3 text-right">{formatRp(row.principalPaidYear)}</td>
                <td className="py-2.5 px-3 text-right text-expense">{formatRp(row.interestPaidYear)}</td>
                <td className="py-2.5 pl-3 text-right font-bold">{formatRp(row.remainingBalance)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
