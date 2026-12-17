export interface WorldCurrency {
  code: string;
  name: string;
  country: string;
  flag: string;
  symbol: string;
}

export const WORLD_CURRENCIES: WorldCurrency[] = [
  { code: 'IDR', name: 'Rupiah Indonesia', country: 'Indonesia', flag: '🇮🇩', symbol: 'Rp.' },
  { code: 'USD', name: 'Dolar Amerika Serikat', country: 'Amerika Serikat', flag: '🇺🇸', symbol: '$' },
  { code: 'SGD', name: 'Dolar Singapura', country: 'Singapura', flag: '🇸🇬', symbol: 'S$' },
  { code: 'MYR', name: 'Ringgit Malaysia', country: 'Malaysia', flag: '🇲🇾', symbol: 'RM' },
  { code: 'EUR', name: 'Euro', country: 'Uni Eropa', flag: '🇪🇺', symbol: '€' },
  { code: 'JPY', name: 'Yen Jepang', country: 'Jepang', flag: '🇯🇵', symbol: '¥' },
  { code: 'GBP', name: 'Poundsterling', country: 'Inggris', flag: '🇬🇧', symbol: '£' },
  { code: 'AUD', name: 'Dolar Australia', country: 'Australia', flag: '🇦🇺', symbol: 'A$' },
  { code: 'SAR', name: 'Riyal Arab Saudi', country: 'Arab Saudi', flag: '🇸🇦', symbol: 'SAR' },
  { code: 'CNY', name: 'Yuan Tiongkok', country: 'Tiongkok', flag: '🇨🇳', symbol: '¥' },
  { code: 'KRW', name: 'Won Korea Selatan', country: 'Korea Selatan', flag: '🇰🇷', symbol: '₩' },
  { code: 'THB', name: 'Baht Thailand', country: 'Thailand', flag: '🇹🇭', symbol: '฿' },
  { code: 'AED', name: 'Dirham UEA', country: 'Uni Emirat Arab', flag: '🇦🇪', symbol: 'AED' },
  { code: 'CHF', name: 'Franc Swiss', country: 'Swiss', flag: '🇨🇭', symbol: 'CHF' },
  { code: 'CAD', name: 'Dolar Kanada', country: 'Kanada', flag: '🇨🇦', symbol: 'C$' },
  { code: 'HKD', name: 'Dolar Hong Kong', country: 'Hong Kong', flag: '🇭🇰', symbol: 'HK$' },
  { code: 'NZD', name: 'Dolar Selandia Baru', country: 'Selandia Baru', flag: '🇳🇿', symbol: 'NZ$' },
  { code: 'TWD', name: 'Dolar Taiwan Baru', country: 'Taiwan', flag: '🇹🇼', symbol: 'NT$' },
  { code: 'PHP', name: 'Peso Filipina', country: 'Filipina', flag: '🇵🇭', symbol: '₱' },
  { code: 'VND', name: 'Dong Vietnam', country: 'Vietnam', flag: '🇻🇳', symbol: '₫' },
  { code: 'INR', name: 'Rupee India', country: 'India', flag: '🇮🇳', symbol: '₹' },
  { code: 'TRY', name: 'Lira Turki', country: 'Turki', flag: '🇹🇷', symbol: '₺' },
  { code: 'BND', name: 'Dolar Brunei', country: 'Brunei', flag: '🇧🇳', symbol: 'B$' },
  { code: 'QAR', name: 'Riyal Qatar', country: 'Qatar', flag: '🇶🇦', symbol: 'QAR' },
];

export const CURRENCY_MAP: Record<string, WorldCurrency> = Object.fromEntries(
  WORLD_CURRENCIES.map((c) => [c.code, c]),
);

// Offline fallback rates anchored to 1 USD (used only if live network fails)
const FALLBACK_USD_RATES: Record<string, number> = {
  USD: 1,
  IDR: 16250,
  SGD: 1.34,
  MYR: 4.45,
  EUR: 0.92,
  JPY: 154.5,
  GBP: 0.79,
  AUD: 1.54,
  SAR: 3.75,
  CNY: 7.24,
  KRW: 1395,
  THB: 34.4,
  AED: 3.6725,
  CHF: 0.88,
  CAD: 1.39,
  HKD: 7.78,
  NZD: 1.69,
  TWD: 32.4,
  PHP: 58.6,
  VND: 25400,
  INR: 84.4,
  TRY: 34.5,
  BND: 1.34,
  QAR: 3.64,
};

// Fixed USD-pegged ratios so historical charts work seamlessly even for currencies outside ECB list
const USD_PEGGED_RATIO: Record<string, number> = {
  SAR: 3.75,
  AED: 3.6725,
  QAR: 3.64,
  HKD: 7.78,
};

const ECB_SUPPORTED = new Set([
  'AUD', 'BGN', 'BRL', 'CAD', 'CHF', 'CNY', 'CZK', 'DKK', 'EUR', 'GBP', 'HKD', 'HUF',
  'IDR', 'ILS', 'INR', 'ISK', 'JPY', 'KRW', 'MXN', 'MYR', 'NOK', 'NZD', 'PHP', 'PLN',
  'RON', 'SEK', 'SGD', 'THB', 'TRY', 'USD', 'ZAR',
]);

export interface LiveRatesSnapshot {
  base: string;
  rates: Record<string, number>;
  updatedAt: string;
  nextUpdateAt: string | null;
  source: 'live' | 'cache' | 'fallback';
  fetchedAtMs: number;
}

export interface RateHistoryPoint {
  isoDate: string;
  label: string;
  rate: number;
}

export interface RateHistoryResult {
  points: RateHistoryPoint[];
  startRate: number;
  endRate: number;
  changeAmount: number;
  changePercent: number;
  high: number;
  low: number;
  average: number;
  isLiveHistory: boolean;
}

const RATES_CACHE_KEY = 'fintrack_fx_rates_usd_v1';
const CACHE_TTL_MS = 60 * 60 * 1000; // Re-check live market every 1 hour (or immediately on manual refresh)

export function formatConvertedMoney(amount: number, code: string): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const info = CURRENCY_MAP[code] ?? { symbol: code };
  const isZeroDecimal = code === 'IDR' || code === 'JPY' || code === 'KRW' || code === 'VND';
  const abs = Math.abs(safe);
  const digits =
    abs > 0 && abs < 0.01 ? 6 : abs > 0 && abs < 1 ? 4 : isZeroDecimal && Number.isInteger(Math.round(abs * 100) / 100) ? 0 : 2;

  const formatted = new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: digits === 0 ? 0 : Math.min(2, digits),
    maximumFractionDigits: digits,
  }).format(abs);

  const sign = safe < 0 ? '-' : '';
  return `${sign}${info.symbol} ${formatted}`;
}

export function formatExchangeRateNumber(rate: number): string {
  if (!Number.isFinite(rate) || rate <= 0) return '0';
  const digits = rate >= 100 ? 2 : rate >= 1 ? 4 : 6;
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 2,
    maximumFractionDigits: digits,
  }).format(rate);
}

export function computeCrossRate(
  usdRates: Record<string, number>,
  from: string,
  to: string,
): number {
  if (from === to) return 1;
  const fromUsd = usdRates[from] ?? FALLBACK_USD_RATES[from];
  const toUsd = usdRates[to] ?? FALLBACK_USD_RATES[to];
  if (!fromUsd || !toUsd) return 1;
  return toUsd / fromUsd;
}

function readCachedUsdRates(): LiveRatesSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(RATES_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LiveRatesSnapshot;
    if (!parsed || typeof parsed.rates !== 'object') return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeCachedUsdRates(snapshot: LiveRatesSnapshot): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(RATES_CACHE_KEY, JSON.stringify(snapshot));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Fetches live USD-anchored exchange rates for 160+ world currencies.
 * Automatically revalidates whenever cache expires (>1h) or next market update arrives.
 */
export async function fetchLiveUsdRates(forceRefresh: boolean = false): Promise<LiveRatesSnapshot> {
  const cached = readCachedUsdRates();
  const now = Date.now();

  if (!forceRefresh && cached) {
    const nextUpdateMs = cached.nextUpdateAt ? Date.parse(cached.nextUpdateAt) : 0;
    const cacheFresh = now - cached.fetchedAtMs < CACHE_TTL_MS;
    const beforeNextScheduled = nextUpdateMs > 0 ? now < nextUpdateMs : true;
    if (cacheFresh && beforeNextScheduled) {
      return { ...cached, source: 'cache' };
    }
  }

  // Primary: open.er-api.com (daily live market rates, 160+ currencies including IDR, SAR, VND, BND, QAR)
  try {
    const res = await fetch('https://open.er-api.com/v6/latest/USD', {
      cache: 'no-store',
    });
    if (res.ok) {
      const json = (await res.json()) as {
        result?: string;
        rates?: Record<string, number>;
        time_last_update_utc?: string;
        time_next_update_utc?: string;
      };
      if (json.result === 'success' && json.rates && json.rates.IDR) {
        const snapshot: LiveRatesSnapshot = {
          base: 'USD',
          rates: { ...FALLBACK_USD_RATES, ...json.rates },
          updatedAt: json.time_last_update_utc ?? new Date().toISOString(),
          nextUpdateAt: json.time_next_update_utc ?? null,
          source: 'live',
          fetchedAtMs: now,
        };
        writeCachedUsdRates(snapshot);
        return snapshot;
      }
    }
  } catch {
    // fall through to secondary live source
  }

  // Secondary: Frankfurter (ECB official rates)
  try {
    const res = await fetch('https://api.frankfurter.dev/v1/latest?base=USD', {
      cache: 'no-store',
    });
    if (res.ok) {
      const json = (await res.json()) as {
        date?: string;
        rates?: Record<string, number>;
      };
      if (json.rates && json.rates.IDR) {
        const merged: Record<string, number> = {
          ...FALLBACK_USD_RATES,
          ...json.rates,
          USD: 1,
          BND: json.rates.SGD ?? FALLBACK_USD_RATES.BND,
        };
        const snapshot: LiveRatesSnapshot = {
          base: 'USD',
          rates: merged,
          updatedAt: json.date ? `${json.date}T00:00:00Z` : new Date().toISOString(),
          nextUpdateAt: null,
          source: 'live',
          fetchedAtMs: now,
        };
        writeCachedUsdRates(snapshot);
        return snapshot;
      }
    }
  } catch {
    // fall through to cache/fallback
  }

  if (cached) {
    return { ...cached, source: 'cache' };
  }

  return {
    base: 'USD',
    rates: { ...FALLBACK_USD_RATES },
    updatedAt: new Date().toISOString(),
    nextUpdateAt: null,
    source: 'fallback',
    fetchedAtMs: now,
  };
}

function toIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function formatDateLabel(iso: string, months: number): string {
  try {
    const d = new Date(`${iso}T00:00:00Z`);
    if (months <= 1) {
      return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' }).format(d);
    }
    return new Intl.DateTimeFormat('id-ID', { month: 'short', year: '2-digit' }).format(d);
  } catch {
    return iso;
  }
}

/**
 * Fetches real historical currency rate movements (1M, 6M, or 12M) via Frankfurter ECB API
 * so users can track monthly & daily currency rises/drops accurately.
 */
export async function fetchRateHistory(
  from: string,
  to: string,
  months: 1 | 6 | 12,
  currentRateFallback: number,
): Promise<RateHistoryResult> {
  if (from === to) {
    const today = toIsoDate(new Date());
    return {
      points: [{ isoDate: today, label: 'Hari ini', rate: 1 }],
      startRate: 1,
      endRate: 1,
      changeAmount: 0,
      changePercent: 0,
      high: 1,
      low: 1,
      average: 1,
      isLiveHistory: true,
    };
  }

  const end = new Date();
  const start = new Date();
  start.setMonth(start.getMonth() - months);

  // Map pegged currencies (SAR, AED, QAR, BND) via USD/SGD proxy on ECB
  const proxyFrom =
    ECB_SUPPORTED.has(from)
      ? from
      : from === 'BND'
        ? 'SGD'
        : USD_PEGGED_RATIO[from]
          ? 'USD'
          : null;
  const proxyTo =
    ECB_SUPPORTED.has(to)
      ? to
      : to === 'BND'
        ? 'SGD'
        : USD_PEGGED_RATIO[to]
          ? 'USD'
          : null;

  const multiplier =
    (USD_PEGGED_RATIO[to] ?? 1) / (USD_PEGGED_RATIO[from] ?? 1);

  if (proxyFrom && proxyTo && proxyFrom !== proxyTo) {
    try {
      const url = `https://api.frankfurter.dev/v1/${toIsoDate(start)}..${toIsoDate(end)}?base=${proxyFrom}&symbols=${proxyTo}`;
      const res = await fetch(url);
      if (res.ok) {
        const json = (await res.json()) as {
          rates?: Record<string, Record<string, number>>;
        };
        const entries = Object.entries(json.rates ?? {}).sort(([a], [b]) => a.localeCompare(b));
        if (entries.length >= 2) {
          // For 6M/12M sample smoothly to ~24-30 points while preserving first & last day
          const maxPts = months === 1 ? 31 : 28;
          const step = entries.length > maxPts ? Math.ceil(entries.length / maxPts) : 1;
          const sampled: Array<[string, number]> = [];
          for (let i = 0; i < entries.length; i += step) {
            const val = entries[i][1][proxyTo];
            if (typeof val === 'number') sampled.push([entries[i][0], val * multiplier]);
          }
          const lastEntry = entries[entries.length - 1];
          const lastVal = lastEntry[1][proxyTo];
          if (
            typeof lastVal === 'number' &&
            sampled[sampled.length - 1]?.[0] !== lastEntry[0]
          ) {
            sampled.push([lastEntry[0], lastVal * multiplier]);
          }

          const points: RateHistoryPoint[] = sampled.map(([isoDate, rate]) => ({
            isoDate,
            label: formatDateLabel(isoDate, months),
            rate,
          }));
          const values = points.map((p) => p.rate);
          const startRate = values[0];
          const endRate = values[values.length - 1];
          const changeAmount = endRate - startRate;
          const changePercent = startRate > 0 ? (changeAmount / startRate) * 100 : 0;

          return {
            points,
            startRate,
            endRate,
            changeAmount,
            changePercent,
            high: Math.max(...values),
            low: Math.min(...values),
            average: values.reduce((a, b) => a + b, 0) / values.length,
            isLiveHistory: true,
          };
        }
      }
    } catch {
      // fall through to flat reference point
    }
  }

  const today = toIsoDate(new Date());
  return {
    points: [
      { isoDate: toIsoDate(start), label: formatDateLabel(toIsoDate(start), months), rate: currentRateFallback },
      { isoDate: today, label: 'Hari ini', rate: currentRateFallback },
    ],
    startRate: currentRateFallback,
    endRate: currentRateFallback,
    changeAmount: 0,
    changePercent: 0,
    high: currentRateFallback,
    low: currentRateFallback,
    average: currentRateFallback,
    isLiveHistory: false,
  };
}
