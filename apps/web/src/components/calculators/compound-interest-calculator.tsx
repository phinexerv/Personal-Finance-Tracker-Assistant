'use client';

import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { calculateCompoundInterest, formatCompactRp, formatRp } from '@/lib/calculators-math';
import { useAppContext } from '@/components/providers';
import { Card } from '@/components/ui/primitives';

export function CompoundInterestCalculator() {
  const { theme } = useAppContext();
  const [initialPrincipal, setInitialPrincipal] = useState(10_000_000);
  const [monthlyContribution, setMonthlyContribution] = useState(2_000_000);
  const [annualReturnPercent, setAnnualReturnPercent] = useState(10);
  const [years, setYears] = useState(10);

  const result = useMemo(
    () =>
      calculateCompoundInterest({
        initialPrincipal,
        monthlyContribution,
        annualReturnPercent,
        years,
      }),
    [initialPrincipal, monthlyContribution, annualReturnPercent, years],
  );

  const gridStroke = theme === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)';
  const axisColor = theme === 'dark' ? 'rgba(203,213,225,0.72)' : '#64748B';

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
        <Card className="lg:col-span-5 space-y-4">
          <div>
            <h2 className="ios-title text-lg">Parameter Investasi</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Atur modal awal, setoran rutin bulanan, dan estimasi imbal hasil tahunan.
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)]">
              Modal Awal (Rp)
            </label>
            <input
              type="number"
              min={0}
              step={500000}
              value={initialPrincipal}
              onChange={(e) => setInitialPrincipal(Number(e.target.value))}
              className="mt-1.5 w-full border border-border px-3.5 py-2.5 text-sm tabular-nums"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)]">
              Investasi Rutin per Bulan (Rp)
            </label>
            <input
              type="number"
              min={0}
              step={100000}
              value={monthlyContribution}
              onChange={(e) => setMonthlyContribution(Number(e.target.value))}
              className="mt-1.5 w-full border border-border px-3.5 py-2.5 text-sm tabular-nums"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs font-semibold">
              <span className="text-[var(--text-secondary)]">Estimasi Return / Tahun</span>
              <span className="text-primary tabular-nums">{annualReturnPercent}% / tahun</span>
            </div>
            <input
              type="range"
              min={1}
              max={30}
              step={0.5}
              value={annualReturnPercent}
              onChange={(e) => setAnnualReturnPercent(Number(e.target.value))}
              className="mt-2 w-full accent-[#2528D0]"
            />
            <div className="mt-1 flex justify-between text-[11px] text-[var(--text-secondary)]">
              <span>RDPU ~5%</span>
              <span>SBN/Obligasi ~7%</span>
              <span>Saham/ETF ~12%</span>
            </div>
          </div>

          <div>
            <div className="flex justify-between text-xs font-semibold">
              <span className="text-[var(--text-secondary)]">Durasi Investasi</span>
              <span className="text-primary tabular-nums">{years} tahun</span>
            </div>
            <input
              type="range"
              min={1}
              max={40}
              step={1}
              value={years}
              onChange={(e) => setYears(Number(e.target.value))}
              className="mt-2 w-full accent-[#2528D0]"
            />
          </div>
        </Card>

        <div className="lg:col-span-7 space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Card className="ios-indigo-glass text-white sm:col-span-1">
              <p className="relative z-10 text-xs text-white/75">Nilai Akhir ({years} Thn)</p>
              <p className="relative z-10 mt-1.5 text-xl font-bold tabular-nums">
                {formatRp(result.finalBalance)}
              </p>
              <p className="relative z-10 mt-1 text-[11px] text-white/80 tabular-nums">
                {result.returnMultiple.toFixed(2)}× total modal disetor
              </p>
            </Card>
            <Card>
              <p className="text-xs text-[var(--text-secondary)]">Total Modal Disetor</p>
              <p className="mt-1.5 text-xl font-bold tabular-nums">
                {formatRp(result.totalPrincipal)}
              </p>
              <p className="mt-1 text-[11px] text-[var(--text-secondary)]">Pokok + setoran rutin</p>
            </Card>
            <Card>
              <p className="text-xs text-[var(--text-secondary)]">Total Bunga Berbunga</p>
              <p className="mt-1.5 text-xl font-bold text-income tabular-nums">
                +{formatRp(result.totalInterest)}
              </p>
              <p className="mt-1 text-[11px] text-income tabular-nums">
                {result.finalBalance > 0
                  ? `${Math.round((result.totalInterest / result.finalBalance) * 100)}% dari saldo akhir`
                  : '0%'}
              </p>
            </Card>
          </div>

          <Card className="space-y-3">
            <h3 className="ios-title text-base">Grafik Pertumbuhan Saldo</h3>
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={result.schedule} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="compBalGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#10B981" stopOpacity={0.42} />
                      <stop offset="100%" stopColor="#10B981" stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="compPrinGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#6366F1" stopOpacity={0.35} />
                      <stop offset="100%" stopColor="#6366F1" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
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
                      name === 'balance' ? 'Total Saldo' : 'Total Modal',
                    ]}
                    contentStyle={{
                      borderRadius: '16px',
                      border: '1px solid var(--border)',
                      background: 'var(--option-bg)',
                      color: 'var(--option-fg)',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="balance"
                    stroke="#10B981"
                    strokeWidth={2.5}
                    fill="url(#compBalGrad)"
                  />
                  <Area
                    type="monotone"
                    dataKey="totalPrincipal"
                    stroke="#6366F1"
                    strokeWidth={2}
                    fill="url(#compPrinGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </div>
      </div>

      <Card className="overflow-x-auto">
        <h3 className="ios-title text-base mb-3">Tabel Proyeksi Saldo per Tahun</h3>
        <table className="w-full text-left text-xs sm:text-sm">
          <thead className="border-b border-[var(--hairline)] text-[11px] uppercase tracking-wider text-[var(--text-secondary)]">
            <tr>
              <th className="py-2.5 pr-3">Tahun</th>
              <th className="py-2.5 px-3 text-right">Total Modal</th>
              <th className="py-2.5 px-3 text-right">Bunga Tahun Ini</th>
              <th className="py-2.5 px-3 text-right">Akumulasi Bunga</th>
              <th className="py-2.5 pl-3 text-right">Saldo Akhir</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--hairline)] tabular-nums">
            {result.schedule.map((row) => (
              <tr key={row.year} className="hover:bg-surface-muted/40">
                <td className="py-2.5 pr-3 font-semibold">{row.label}</td>
                <td className="py-2.5 px-3 text-right">{formatRp(row.totalPrincipal)}</td>
                <td className="py-2.5 px-3 text-right text-income">+{formatRp(row.yearlyGain)}</td>
                <td className="py-2.5 px-3 text-right text-income">+{formatRp(row.totalInterest)}</td>
                <td className="py-2.5 pl-3 text-right font-bold">{formatRp(row.balance)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
