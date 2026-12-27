'use client';

import React, { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Banknote, CreditCard, Globe2, PieChart as PieIcon, Smartphone, Wallet } from 'lucide-react';
import { formatCurrency, type TravelPaymentMethod, type TravelTripAnalytics } from '@fintrack/shared';
import { useAppContext } from '@/components/providers';
import { Card } from '@/components/ui/primitives';

const POCKET_ICONS: Record<TravelPaymentMethod, React.ComponentType<{ className?: string }>> = {
  CASH: Banknote,
  CARD: CreditCard,
  EWALLET: Smartphone,
  TRANSFER: Wallet,
};

export function TravelAnalyticsTab({
  analytics,
  homeCurrency,
}: {
  analytics: TravelTripAnalytics;
  homeCurrency: string;
}) {
  const { displayMoney } = useAppContext();
  const [chartMode, setChartMode] = useState<'spread' | 'raw'>('spread');

  const cashPocket = analytics.paymentPockets.find((p) => p.method === 'CASH')?.cashPocket;

  return (
    <div className="space-y-5">
      {/* Daily Spending Trend Chart with Multi-Day Spread toggle (TravelSpend) */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="ios-title text-base sm:text-lg">Tren Pengeluaran Harian</h3>
            <p className="text-xs text-[var(--text-secondary)]">
              {chartMode === 'spread'
                ? 'Mode Sebar Hari aktif: biaya hotel/tiket lintas hari diratakan agar tren harian realistis.'
                : 'Mode Aktual: menampilkan total penuh pada tanggal transaksi dilakukan.'}
            </p>
          </div>
          <div className="ios-glass-pill inline-flex rounded-full p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setChartMode('spread')}
              className={`rounded-full px-3 py-1 transition-all ${
                chartMode === 'spread'
                  ? 'bg-[#0B0D14] dark:bg-gradient-to-r dark:from-[#2528D0] dark:to-[#7C3AED] text-white'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              Sebar Hari
            </button>
            <button
              type="button"
              onClick={() => setChartMode('raw')}
              className={`rounded-full px-3 py-1 transition-all ${
                chartMode === 'raw'
                  ? 'bg-[#0B0D14] dark:bg-gradient-to-r dark:from-[#2528D0] dark:to-[#7C3AED] text-white'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              Aktual
            </button>
          </div>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={analytics.dailySeries} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--hairline)" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: 'var(--text-secondary)' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 11, fill: 'var(--text-secondary)' }}
                axisLine={false}
                tickLine={false}
                width={64}
                tickFormatter={(v: number) =>
                  v >= 1_000_000
                    ? `${(v / 1_000_000).toFixed(1)}jt`
                    : v >= 1_000
                      ? `${Math.round(v / 1_000)}rb`
                      : String(v)
                }
              />
              <Tooltip
                cursor={{ fill: 'rgba(37, 40, 208, 0.06)' }}
                contentStyle={{
                  borderRadius: 16,
                  border: '1px solid var(--hairline)',
                  background: 'var(--surface-solid, #111827)',
                  color: '#fff',
                  fontSize: 12,
                }}
                formatter={(value: unknown) => [
                  formatCurrency(Number(value) || 0, homeCurrency),
                  chartMode === 'spread' ? 'Belanja (Sebar Hari)' : 'Belanja Aktual',
                ]}
                labelFormatter={(label, payload) => {
                  const row = payload?.[0]?.payload as { isoDate?: string } | undefined;
                  return row?.isoDate ? `${label} (${row.isoDate})` : String(label);
                }}
              />
              {analytics.plannedDailyBudget > 0 && (
                <ReferenceLine
                  y={analytics.plannedDailyBudget}
                  stroke="#F59E0B"
                  strokeDasharray="5 5"
                  label={{
                    value: 'Target/Hari',
                    position: 'insideTopRight',
                    fill: '#F59E0B',
                    fontSize: 10,
                  }}
                />
              )}
              <Bar
                dataKey={chartMode === 'spread' ? 'spreadAmount' : 'rawAmount'}
                radius={[8, 8, 2, 2]}
                maxBarSize={42}
              >
                {analytics.dailySeries.map((entry) => {
                  const val = chartMode === 'spread' ? entry.spreadAmount : entry.rawAmount;
                  const isOver =
                    analytics.plannedDailyBudget > 0 && val > analytics.plannedDailyBudget;
                  return (
                    <Cell
                      key={entry.isoDate}
                      fill={isOver ? '#EF4444' : '#2528D0'}
                      fillOpacity={0.9}
                    />
                  );
                })}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* Payment Pockets & Cash Pocket Balance (Trabee Pocket) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="ios-title text-base">Kantong Pembayaran (Cash vs Card)</h3>
              <p className="text-xs text-[var(--text-secondary)]">
                Rekonsiliasi pengeluaran tunai, kartu, e-wallet, dan transfer
              </p>
            </div>
            <Banknote className="h-5 w-5 text-income" />
          </div>

          {cashPocket && (
            <div className="rounded-2xl border border-income/30 bg-income/10 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-income">Kantong Uang Tunai ({cashPocket.currency})</span>
                <span className="tabular-nums text-[var(--text-primary)]">
                  Terpakai {cashPocket.percentageUsed}%
                </span>
              </div>
              <div className="ios-gauge-track h-2.5 w-full">
                <div
                  className={`ios-gauge-fill ${
                    cashPocket.remainingLocal < 0
                      ? 'bg-gradient-to-r from-[#FF453A] to-[#FF6961]'
                      : 'bg-gradient-to-r from-[#10B981] to-[#34D399]'
                  }`}
                  style={{ width: `${Math.min(100, cashPocket.percentageUsed)}%` }}
                />
              </div>
              <div className="grid grid-cols-3 gap-2 text-[11px] tabular-nums">
                <div>
                  <span className="text-[var(--text-secondary)] block">Tukar Awal</span>
                  <strong>{formatCurrency(cashPocket.initialLocal, cashPocket.currency)}</strong>
                </div>
                <div>
                  <span className="text-[var(--text-secondary)] block">Terpakai</span>
                  <strong>{formatCurrency(cashPocket.spentLocal, cashPocket.currency)}</strong>
                </div>
                <div>
                  <span className="text-[var(--text-secondary)] block">Sisa Cash</span>
                  <strong
                    className={cashPocket.remainingLocal < 0 ? 'text-expense' : 'text-income'}
                  >
                    {formatCurrency(cashPocket.remainingLocal, cashPocket.currency)}
                  </strong>
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            {analytics.paymentPockets.map((p) => {
              const Icon = POCKET_ICONS[p.method];
              return (
                <div
                  key={p.method}
                  className="rounded-2xl border border-[var(--hairline)] bg-surface-muted/45 p-3 space-y-1"
                >
                  <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
                      <Icon className="h-3.5 w-3.5 text-primary" />
                      {p.label.split(' ')[0]}
                    </span>
                    <span className="tabular-nums">{p.percentage}%</span>
                  </div>
                  <p className="text-sm font-bold tabular-nums">
                    {displayMoney(p.spentHome, homeCurrency)}
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)]">{p.count} transaksi</p>
                </div>
              );
            })}
          </div>
        </Card>

        {/* Country Breakdown (TravelSpend) */}
        <Card className="lg:col-span-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="ios-title text-base">Pengeluaran per Negara</h3>
              <p className="text-xs text-[var(--text-secondary)]">
                Lacak total biaya di setiap destinasi untuk perjalanan lintas negara
              </p>
            </div>
            <Globe2 className="h-5 w-5 text-primary" />
          </div>

          {analytics.countryBreakdown.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)] py-6 text-center">
              Belum ada pengeluaran tercatat.
            </p>
          ) : (
            <div className="space-y-3">
              {analytics.countryBreakdown.map((c) => (
                <div key={c.country} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold">
                      {c.country}{' '}
                      <span className="font-normal text-[var(--text-secondary)]">
                        ({c.count} transaksi)
                      </span>
                    </span>
                    <span className="font-bold tabular-nums">
                      {displayMoney(c.spent, homeCurrency)} ({c.percentage}%)
                    </span>
                  </div>
                  <div className="ios-gauge-track h-2 w-full">
                    <div
                      className="ios-gauge-fill bg-gradient-to-r from-[#0EA5E9] to-[#2528D0]"
                      style={{ width: `${Math.min(100, c.percentage)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Category Breakdown with Planned vs Actual comparison */}
      <Card className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="ios-title text-base">Porsi Kategori &amp; Rencana vs Aktual</h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Distribusi pengeluaran per pos wisata dibandingkan estimasi itinerary
            </p>
          </div>
          <PieIcon className="h-5 w-5 text-primary" />
        </div>

        {analytics.categoryBreakdown.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)] py-6 text-center">
            Tambahkan pengeluaran atau rencana itinerary untuk melihat rincian kategori.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {analytics.categoryBreakdown.map((cat) => {
              const overPlanned = cat.planned > 0 && cat.spent > cat.planned;
              return (
                <div
                  key={cat.category}
                  className="rounded-2xl border border-[var(--hairline)] bg-surface-muted/40 p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-sm font-semibold">
                      <span>{cat.emoji}</span>
                      <span>{cat.label}</span>
                    </span>
                    <span className="text-xs font-bold tabular-nums">
                      {displayMoney(cat.spent, homeCurrency)}{' '}
                      <span className="text-[var(--text-secondary)] font-normal">
                        ({cat.percentage}%)
                      </span>
                    </span>
                  </div>
                  <div className="ios-gauge-track h-2 w-full">
                    <div
                      className="ios-gauge-fill"
                      style={{
                        width: `${Math.min(100, cat.percentage)}%`,
                        backgroundColor: cat.color,
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[var(--text-secondary)] tabular-nums">
                    <span>{cat.count} pengeluaran</span>
                    {cat.planned > 0 && (
                      <span className={overPlanned ? 'text-expense font-semibold' : 'text-income'}>
                        Rencana: {displayMoney(cat.planned, homeCurrency)}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
