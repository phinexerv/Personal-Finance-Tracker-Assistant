'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  Copy,
  RefreshCw,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  computeCrossRate,
  CURRENCY_MAP,
  fetchLiveUsdRates,
  fetchRateHistory,
  formatConvertedMoney,
  formatExchangeRateNumber,
  WORLD_CURRENCIES,
  type LiveRatesSnapshot,
  type RateHistoryResult,
} from '@/lib/currency-rates';
import { useAppContext } from '@/components/providers';
import { Button, Card } from '@/components/ui/primitives';
import { CurrencyInput } from '@/components/ui/currency-input';

const POPULAR_COMPARE_CODES = [
  'USD',
  'SGD',
  'MYR',
  'EUR',
  'JPY',
  'GBP',
  'AUD',
  'SAR',
  'KRW',
  'THB',
  'CNY',
  'AED',
];

function formatUpdatedTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function CurrencyConverterCalculator() {
  const { theme, toast } = useAppContext();
  const [fromCode, setFromCode] = useState('IDR');
  const [toCode, setToCode] = useState('USD');
  const [amountStr, setAmountStr] = useState('1000000');
  const [amountNum, setAmountNum] = useState(1_000_000);
  const [rangeMonths, setRangeMonths] = useState<1 | 6 | 12>(1);

  const [snapshot, setSnapshot] = useState<LiveRatesSnapshot | null>(null);
  const [loadingRates, setLoadingRates] = useState(true);
  const [history, setHistory] = useState<RateHistoryResult | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [copied, setCopied] = useState(false);

  const loadRates = useCallback(
    async (force: boolean) => {
      setLoadingRates(true);
      try {
        const res = await fetchLiveUsdRates(force);
        setSnapshot(res);
        if (force) {
          toast(
            res.source === 'live'
              ? 'Kurs mata uang terbaru berhasil diperbarui!'
              : 'Menggunakan data kurs tersimpan.',
            res.source === 'live' ? 'success' : 'info',
          );
        }
      } finally {
        setLoadingRates(false);
      }
    },
    [toast],
  );

  useEffect(() => {
    void loadRates(false);
  }, [loadRates]);

  const activeRate = useMemo(() => {
    if (!snapshot) return 0;
    return computeCrossRate(snapshot.rates, fromCode, toCode);
  }, [snapshot, fromCode, toCode]);

  const inverseRate = activeRate > 0 ? 1 / activeRate : 0;
  const convertedValue = amountNum * activeRate;

  // Fetch live monthly/daily historical trend whenever pair or range changes
  useEffect(() => {
    if (!snapshot || activeRate <= 0) return;
    let mounted = true;
    setLoadingHistory(true);
    fetchRateHistory(fromCode, toCode, rangeMonths, activeRate)
      .then((res) => {
        if (mounted) setHistory(res);
      })
      .finally(() => {
        if (mounted) setLoadingHistory(false);
      });
    return () => {
      mounted = false;
    };
  }, [fromCode, toCode, rangeMonths, snapshot, activeRate]);

  function handleSwap() {
    setFromCode(toCode);
    setToCode(fromCode);
  }

  async function handleCopyResult() {
    const text = `${formatConvertedMoney(amountNum, fromCode)} = ${formatConvertedMoney(convertedValue, toCode)} (Kurs: 1 ${fromCode} = ${formatExchangeRateNumber(activeRate)} ${toCode})`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast('Hasil konversi kurs disalin!', 'success');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast('Gagal menyalin hasil', 'error');
    }
  }

  const quickPresets =
    fromCode === 'IDR'
      ? [
          { label: 'Rp. 100.000', value: '100000' },
          { label: 'Rp. 1.000.000', value: '1000000' },
          { label: 'Rp. 5.000.000', value: '5000000' },
          { label: 'Rp. 10.000.000', value: '10000000' },
        ]
      : [
          { label: `${CURRENCY_MAP[fromCode]?.symbol ?? fromCode} 10`, value: '10' },
          { label: `${CURRENCY_MAP[fromCode]?.symbol ?? fromCode} 100`, value: '100' },
          { label: `${CURRENCY_MAP[fromCode]?.symbol ?? fromCode} 500`, value: '500' },
          { label: `${CURRENCY_MAP[fromCode]?.symbol ?? fromCode} 1.000`, value: '1000' },
        ];

  const isRateUp = (history?.changePercent ?? 0) >= 0;
  const chartColor = isRateUp ? '#10B981' : '#EF4444';
  const gridStroke = theme === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)';
  const axisColor = theme === 'dark' ? 'rgba(203,213,225,0.72)' : '#64748B';

  return (
    <div className="space-y-5">
      {/* Live Status & Auto-Update Info Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="ios-glass-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-semibold">
            <span
              className={`h-2 w-2 rounded-full ${
                snapshot?.source === 'fallback' ? 'bg-warning' : 'bg-income'
              }`}
            />
            {snapshot?.source === 'fallback'
              ? 'Kurs Referensi Offline'
              : 'Kurs Pasar Live • Auto-update saat kurs berubah'}
          </span>
          {snapshot && (
            <span className="text-[var(--text-secondary)]">
              Diperbarui: {formatUpdatedTime(snapshot.updatedAt)}
            </span>
          )}
        </div>

        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={loadingRates}
          onClick={() => void loadRates(true)}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loadingRates ? 'animate-spin' : ''}`} />
          {loadingRates ? 'Memperbarui...' : 'Perbarui Kurs'}
        </Button>
      </div>

      {/* Main Converter & Result */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
        <Card className="lg:col-span-6 space-y-4">
          <div>
            <h2 className="ios-title text-lg">Konversi Antar Mata Uang</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Mendukung 24 mata uang utama dunia termasuk IDR, USD, SGD, MYR, EUR, JPY, hingga SAR.
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)]">
              Nominal ({fromCode})
            </label>
            <CurrencyInput
              currency={fromCode}
              value={amountStr}
              onValueChange={(canonical, num) => {
                setAmountStr(canonical);
                setAmountNum(num);
              }}
              className="mt-1.5"
              inputClassName="text-lg font-bold"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {quickPresets.map((p) => (
                <button
                  key={p.value}
                  type="button"
                  onClick={() => {
                    setAmountStr(p.value);
                    setAmountNum(Number(p.value));
                  }}
                  className="ios-glass-pill rounded-full px-3 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:border-primary/50 transition-all"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-end">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                Dari Mata Uang
              </label>
              <select
                value={fromCode}
                onChange={(e) => setFromCode(e.target.value)}
                className="mt-1.5 w-full border border-border px-3 py-2.5 text-sm font-medium"
              >
                {WORLD_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.flag} {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleSwap}
              aria-label="Tukar mata uang"
              title="Tukar mata uang"
              className="ios-glass-pill mx-auto flex h-10 w-10 items-center justify-center rounded-full text-primary hover:scale-105 active:scale-95 transition-transform"
            >
              <ArrowLeftRight className="h-4 w-4" />
            </button>

            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                Ke Mata Uang
              </label>
              <select
                value={toCode}
                onChange={(e) => setToCode(e.target.value)}
                className="mt-1.5 w-full border border-border px-3 py-2.5 text-sm font-medium"
              >
                {WORLD_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.flag} {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </Card>

        {/* Result Hero Card */}
        <Card className="ios-indigo-glass text-white lg:col-span-6 space-y-4">
          <div className="relative z-10 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-white/80">
              Hasil Konversi ({CURRENCY_MAP[fromCode]?.flag} {fromCode} → {CURRENCY_MAP[toCode]?.flag}{' '}
              {toCode})
            </span>
            <button
              type="button"
              onClick={handleCopyResult}
              className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold text-white hover:bg-white/25 transition-colors"
            >
              {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              {copied ? 'Tersalin' : 'Salin'}
            </button>
          </div>

          <div className="relative z-10">
            <p className="text-xs text-white/75 tabular-nums">
              {formatConvertedMoney(amountNum, fromCode)} =
            </p>
            <p className="mt-1 text-3xl sm:text-4xl font-bold tabular-nums tracking-tight break-all">
              {formatConvertedMoney(convertedValue, toCode)}
            </p>
          </div>

          <div className="relative z-10 flex flex-wrap items-center gap-2">
            {history && history.isLiveHistory && (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold tabular-nums ${
                  isRateUp
                    ? 'bg-emerald-400/25 text-emerald-200'
                    : 'bg-rose-400/25 text-rose-200'
                }`}
              >
                {isRateUp ? (
                  <TrendingUp className="h-3.5 w-3.5" />
                ) : (
                  <TrendingDown className="h-3.5 w-3.5" />
                )}
                {isRateUp ? '+' : ''}
                {history.changePercent.toFixed(2).replace('.', ',')}% ({rangeMonths} bln terakhir)
              </span>
            )}
          </div>

          <div className="relative z-10 grid grid-cols-1 gap-2 sm:grid-cols-2 border-t border-white/15 pt-3 text-xs tabular-nums">
            <div>
              <span className="text-white/70">Kurs Dasar</span>
              <p className="font-semibold">
                1 {fromCode} = {formatExchangeRateNumber(activeRate)} {toCode}
              </p>
            </div>
            <div>
              <span className="text-white/70">Kurs Kebalikan</span>
              <p className="font-semibold">
                1 {toCode} = {formatExchangeRateNumber(inverseRate)} {fromCode}
              </p>
            </div>
          </div>
        </Card>
      </div>

      {/* Historical Movement Chart (1M / 6M / 12M) */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="ios-title text-base">
              Tren Pergerakan Kurs {fromCode}/{toCode}
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Pantau kenaikan dan penurunan nilai tukar harian &amp; bulanan secara otomatis.
            </p>
          </div>
          <div className="ios-glass-pill inline-flex rounded-full p-1 text-xs font-semibold">
            {([1, 6, 12] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setRangeMonths(m)}
                className={`rounded-full px-3.5 py-1 transition-all ${
                  rangeMonths === m
                    ? 'bg-[#0B0D14] dark:bg-gradient-to-r dark:from-[#2528D0] dark:to-[#7C3AED] text-white'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                {m} Bulan
              </button>
            ))}
          </div>
        </div>

        {history && (
          <div className="grid grid-cols-3 gap-3 text-xs tabular-nums">
            <div className="rounded-2xl bg-surface-muted/50 px-3.5 py-2.5 border border-[var(--hairline)]">
              <span className="text-[var(--text-secondary)]">Tertinggi ({rangeMonths} Bln)</span>
              <p className="mt-0.5 font-bold text-income">
                {formatExchangeRateNumber(history.high)} {toCode}
              </p>
            </div>
            <div className="rounded-2xl bg-surface-muted/50 px-3.5 py-2.5 border border-[var(--hairline)]">
              <span className="text-[var(--text-secondary)]">Rata-Rata</span>
              <p className="mt-0.5 font-bold">
                {formatExchangeRateNumber(history.average)} {toCode}
              </p>
            </div>
            <div className="rounded-2xl bg-surface-muted/50 px-3.5 py-2.5 border border-[var(--hairline)]">
              <span className="text-[var(--text-secondary)]">Terendah ({rangeMonths} Bln)</span>
              <p className="mt-0.5 font-bold text-expense">
                {formatExchangeRateNumber(history.low)} {toCode}
              </p>
            </div>
          </div>
        )}

        <div className="h-[240px] w-full">
          {loadingHistory || !history ? (
            <div className="ui-skeleton h-full w-full rounded-2xl bg-surface-muted/45" />
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={history.points} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="fxTrendGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={chartColor} stopOpacity={0.38} />
                    <stop offset="100%" stopColor={chartColor} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: axisColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={['auto', 'auto']}
                  tickFormatter={(v) => formatExchangeRateNumber(Number(v))}
                  tick={{ fill: axisColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={76}
                />
                <Tooltip
                  formatter={(val: number) => [
                    `1 ${fromCode} = ${formatExchangeRateNumber(val)} ${toCode}`,
                    'Kurs',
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
                  dataKey="rate"
                  stroke={chartColor}
                  strokeWidth={2.4}
                  fill="url(#fxTrendGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </Card>

      {/* Popular Multi-Currency Quick Comparison Board */}
      <Card className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="ios-title text-base">
              Perbandingan Kurs Populer ({formatConvertedMoney(amountNum, fromCode)})
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Klik salah satu mata uang untuk melihat grafik trennya secara instan.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {POPULAR_COMPARE_CODES.filter((c) => c !== fromCode).map((code) => {
            const info = CURRENCY_MAP[code];
            const rate = snapshot ? computeCrossRate(snapshot.rates, fromCode, code) : 0;
            const converted = amountNum * rate;
            const isSelected = toCode === code;

            return (
              <button
                key={code}
                type="button"
                onClick={() => setToCode(code)}
                className={`flex items-center justify-between gap-3 rounded-2xl border p-3 text-left transition-all ${
                  isSelected
                    ? 'border-primary/50 bg-primary/10'
                    : 'border-[var(--hairline)] bg-surface-muted/45 hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="text-xl leading-none">{info.flag}</span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold">{info.code}</p>
                    <p className="truncate text-[11px] text-[var(--text-secondary)]">{info.name}</p>
                  </div>
                </div>
                <div className="text-right shrink-0 tabular-nums">
                  <p className="text-sm font-bold text-[var(--text-primary)]">
                    {formatConvertedMoney(converted, code)}
                  </p>
                  <p className="text-[10px] text-[var(--text-secondary)]">
                    1 {code} = {formatExchangeRateNumber(rate > 0 ? 1 / rate : 0)} {fromCode}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
