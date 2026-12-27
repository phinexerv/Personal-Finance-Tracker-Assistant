'use client';

import React, { useState } from 'react';

export type SubscriptionCycle = 'MONTHLY' | 'YEARLY' | 'WEEKLY' | 'CUSTOM';

export type SubscriptionCategory =
  | 'Streaming & Hiburan'
  | 'Produktivitas'
  | 'Desain & Kreatif'
  | 'Dev & Cloud'
  | 'Musik & Game'
  | 'Lainnya';

export interface SubscriptionPreset {
  id: string;
  name: string;
  category: SubscriptionCategory;
  color: string;
  domain?: string;
  suggestedPriceIdr?: number;
  keywords: readonly string[];
}

export const SUBSCRIPTION_CATEGORIES: readonly SubscriptionCategory[] = [
  'Streaming & Hiburan',
  'Produktivitas',
  'Desain & Kreatif',
  'Dev & Cloud',
  'Musik & Game',
  'Lainnya',
] as const;

export const POPULAR_SUBSCRIPTIONS: readonly SubscriptionPreset[] = [
  // Streaming & Hiburan
  {
    id: 'netflix',
    name: 'Netflix',
    category: 'Streaming & Hiburan',
    color: '#E50914',
    domain: 'netflix.com',
    suggestedPriceIdr: 120000,
    keywords: ['netflix', 'film', 'movie', 'series', 'streaming'],
  },
  {
    id: 'youtube-premium',
    name: 'YouTube Premium',
    category: 'Streaming & Hiburan',
    color: '#FF0033',
    domain: 'youtube.com',
    suggestedPriceIdr: 69000,
    keywords: ['youtube', 'yt', 'youtube music', 'google'],
  },
  {
    id: 'disney-hotstar',
    name: 'Disney+ Hotstar',
    category: 'Streaming & Hiburan',
    color: '#0F2A71',
    domain: 'hotstar.com',
    suggestedPriceIdr: 119000,
    keywords: ['disney', 'hotstar', 'marvel'],
  },
  {
    id: 'vidio',
    name: 'Vidio Platinum',
    category: 'Streaming & Hiburan',
    color: '#ED1C24',
    domain: 'vidio.com',
    suggestedPriceIdr: 49000,
    keywords: ['vidio', 'bola', 'premier league', 'liga'],
  },
  {
    id: 'prime-video',
    name: 'Prime Video',
    category: 'Streaming & Hiburan',
    color: '#00A8E1',
    domain: 'primevideo.com',
    suggestedPriceIdr: 59000,
    keywords: ['amazon', 'prime', 'prime video'],
  },
  {
    id: 'hbo-max',
    name: 'Max (HBO)',
    category: 'Streaming & Hiburan',
    color: '#002BE7',
    domain: 'max.com',
    suggestedPriceIdr: 79000,
    keywords: ['hbo', 'max', 'hbo go'],
  },
  {
    id: 'viu',
    name: 'VIU Premium',
    category: 'Streaming & Hiburan',
    color: '#FFB800',
    domain: 'viu.com',
    suggestedPriceIdr: 33000,
    keywords: ['viu', 'drakor'],
  },
  {
    id: 'crunchyroll',
    name: 'Crunchyroll',
    category: 'Streaming & Hiburan',
    color: '#F47521',
    domain: 'crunchyroll.com',
    suggestedPriceIdr: 29000,
    keywords: ['crunchyroll', 'anime'],
  },

  // Musik & Game
  {
    id: 'spotify',
    name: 'Spotify Premium',
    category: 'Musik & Game',
    color: '#1DB954',
    domain: 'spotify.com',
    suggestedPriceIdr: 54990,
    keywords: ['spotify', 'musik', 'music', 'podcast'],
  },
  {
    id: 'apple-music',
    name: 'Apple Music',
    category: 'Musik & Game',
    color: '#FA243C',
    domain: 'music.apple.com',
    suggestedPriceIdr: 55000,
    keywords: ['apple music', 'itunes', 'musik'],
  },
  {
    id: 'discord-nitro',
    name: 'Discord Nitro',
    category: 'Musik & Game',
    color: '#5865F2',
    domain: 'discord.com',
    suggestedPriceIdr: 75000,
    keywords: ['discord', 'nitro', 'game'],
  },
  {
    id: 'pc-game-pass',
    name: 'Xbox / PC Game Pass',
    category: 'Musik & Game',
    color: '#107C10',
    domain: 'xbox.com',
    suggestedPriceIdr: 65000,
    keywords: ['xbox', 'game pass', 'microsoft', 'game'],
  },
  {
    id: 'ps-plus',
    name: 'PlayStation Plus',
    category: 'Musik & Game',
    color: '#00439C',
    domain: 'playstation.com',
    suggestedPriceIdr: 120000,
    keywords: ['ps plus', 'playstation', 'sony', 'game'],
  },

  // Desain & Kreatif
  {
    id: 'canva-pro',
    name: 'Canva Pro',
    category: 'Desain & Kreatif',
    color: '#7D2AE8',
    domain: 'canva.com',
    suggestedPriceIdr: 95000,
    keywords: ['canva', 'design', 'desain'],
  },
  {
    id: 'capcut-pro',
    name: 'CapCut Pro',
    category: 'Desain & Kreatif',
    color: '#111318',
    domain: 'capcut.com',
    suggestedPriceIdr: 129000,
    keywords: ['capcut', 'video', 'editor', 'tiktok'],
  },
  {
    id: 'figma',
    name: 'Figma Professional',
    category: 'Desain & Kreatif',
    color: '#F24E1E',
    domain: 'figma.com',
    suggestedPriceIdr: 240000,
    keywords: ['figma', 'ui', 'ux', 'design'],
  },
  {
    id: 'adobe-cc',
    name: 'Adobe Creative Cloud',
    category: 'Desain & Kreatif',
    color: '#FF0000',
    domain: 'adobe.com',
    suggestedPriceIdr: 350000,
    keywords: ['adobe', 'photoshop', 'premiere', 'illustrator', 'lightroom'],
  },
  {
    id: 'framer',
    name: 'Framer',
    category: 'Desain & Kreatif',
    color: '#0055FF',
    domain: 'framer.com',
    suggestedPriceIdr: 240000,
    keywords: ['framer', 'web design'],
  },
  {
    id: 'midjourney',
    name: 'Midjourney',
    category: 'Desain & Kreatif',
    color: '#1E293B',
    domain: 'midjourney.com',
    suggestedPriceIdr: 160000,
    keywords: ['midjourney', 'image'],
  },

  // Dev & Cloud
  {
    id: 'cursor',
    name: 'Cursor',
    category: 'Dev & Cloud',
    color: '#111318',
    domain: 'cursor.com',
    suggestedPriceIdr: 320000,
    keywords: ['cursor', 'ide', 'code', 'editor'],
  },
  {
    id: 'vercel',
    name: 'Vercel',
    category: 'Dev & Cloud',
    color: '#0B0D14',
    domain: 'vercel.com',
    suggestedPriceIdr: 320000,
    keywords: ['vercel', 'hosting', 'nextjs', 'cloud'],
  },
  {
    id: 'digitalocean',
    name: 'Digital Ocean',
    category: 'Dev & Cloud',
    color: '#0080FF',
    domain: 'digitalocean.com',
    suggestedPriceIdr: 480000,
    keywords: ['digitalocean', 'digital ocean', 'droplet', 'vps', 'server'],
  },
  {
    id: 'mongodb',
    name: 'MongoDB',
    category: 'Dev & Cloud',
    color: '#00684A',
    domain: 'mongodb.com',
    suggestedPriceIdr: 145000,
    keywords: ['mongodb', 'atlas', 'database'],
  },
  {
    id: 'github-copilot',
    name: 'GitHub Copilot',
    category: 'Dev & Cloud',
    color: '#24292F',
    domain: 'github.com',
    suggestedPriceIdr: 160000,
    keywords: ['github', 'copilot', 'git', 'code'],
  },
  {
    id: 'supabase',
    name: 'Supabase',
    category: 'Dev & Cloud',
    color: '#10B981',
    domain: 'supabase.com',
    suggestedPriceIdr: 400000,
    keywords: ['supabase', 'postgres', 'database'],
  },
  {
    id: 'cloudflare',
    name: 'Cloudflare',
    category: 'Dev & Cloud',
    color: '#F38020',
    domain: 'cloudflare.com',
    suggestedPriceIdr: 320000,
    keywords: ['cloudflare', 'dns', 'workers', 'domain'],
  },
  {
    id: 'jetbrains',
    name: 'JetBrains',
    category: 'Dev & Cloud',
    color: '#FE315D',
    domain: 'jetbrains.com',
    suggestedPriceIdr: 250000,
    keywords: ['jetbrains', 'intellij', 'webstorm', 'pycharm'],
  },

  // Produktivitas
  {
    id: 'chatgpt',
    name: 'ChatGPT Plus',
    category: 'Produktivitas',
    color: '#10A37F',
    domain: 'openai.com',
    suggestedPriceIdr: 330000,
    keywords: ['chatgpt', 'openai', 'gpt'],
  },
  {
    id: 'claude',
    name: 'Claude Pro',
    category: 'Produktivitas',
    color: '#D97757',
    domain: 'claude.ai',
    suggestedPriceIdr: 330000,
    keywords: ['claude', 'anthropic'],
  },
  {
    id: 'perplexity',
    name: 'Perplexity Pro',
    category: 'Produktivitas',
    color: '#20808D',
    domain: 'perplexity.ai',
    suggestedPriceIdr: 320000,
    keywords: ['perplexity', 'search'],
  },
  {
    id: 'google-one',
    name: 'Google One',
    category: 'Produktivitas',
    color: '#4285F4',
    domain: 'one.google.com',
    suggestedPriceIdr: 26900,
    keywords: ['google one', 'gdrive', 'drive', 'cloud', 'gemini'],
  },
  {
    id: 'icloud',
    name: 'iCloud+',
    category: 'Produktivitas',
    color: '#007AFF',
    domain: 'icloud.com',
    suggestedPriceIdr: 15000,
    keywords: ['icloud', 'apple', 'storage'],
  },
  {
    id: 'notion',
    name: 'Notion Plus',
    category: 'Produktivitas',
    color: '#191919',
    domain: 'notion.so',
    suggestedPriceIdr: 160000,
    keywords: ['notion', 'notes', 'workspace'],
  },
  {
    id: 'microsoft-365',
    name: 'Microsoft 365',
    category: 'Produktivitas',
    color: '#0078D4',
    domain: 'microsoft.com',
    suggestedPriceIdr: 95999,
    keywords: ['microsoft', 'office', '365', 'onedrive', 'word', 'excel'],
  },
  {
    id: 'zoom',
    name: 'Zoom Workplace',
    category: 'Produktivitas',
    color: '#0B5CFF',
    domain: 'zoom.us',
    suggestedPriceIdr: 250000,
    keywords: ['zoom', 'meeting'],
  },
  {
    id: 'grammarly',
    name: 'Grammarly',
    category: 'Produktivitas',
    color: '#15C39A',
    domain: 'grammarly.com',
    suggestedPriceIdr: 190000,
    keywords: ['grammarly', 'writing'],
  },
  {
    id: 'duolingo',
    name: 'Super Duolingo',
    category: 'Produktivitas',
    color: '#58CC02',
    domain: 'duolingo.com',
    suggestedPriceIdr: 89000,
    keywords: ['duolingo', 'bahasa'],
  },
  {
    id: 'linkedin-premium',
    name: 'LinkedIn Premium',
    category: 'Produktivitas',
    color: '#0A66C2',
    domain: 'linkedin.com',
    suggestedPriceIdr: 290000,
    keywords: ['linkedin', 'karir'],
  },
  {
    id: 'x-premium',
    name: 'X Premium',
    category: 'Produktivitas',
    color: '#0F1419',
    domain: 'x.com',
    suggestedPriceIdr: 120000,
    keywords: ['x', 'twitter', 'grok'],
  },
] as const;

export const SUB_NOTE_PREFIX = '__SUB__:';

export interface SubscriptionMeta {
  appId: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  cycle: SubscriptionCycle;
  color: string;
  domain?: string;
  category: SubscriptionCategory;
  plan?: string;
}

export interface RawBillItem {
  id: string;
  name: string;
  amount: string;
  currency: string;
  dueDate: string;
  isRecurring: boolean;
  frequency?: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY' | null;
  reminderDaysBefore?: number;
  status: 'UPCOMING' | 'PAID' | 'OVERDUE' | 'SKIPPED';
  note?: string | null;
  accountId?: string | null;
  account?: { id: string; name: string; currency: string } | null;
}

export interface ParsedSubscription {
  id: string;
  name: string;
  amount: number;
  currency: string;
  startDate: string;
  endDate: string;
  cycle: SubscriptionCycle;
  monthlyEquivalent: number;
  color: string;
  domain?: string;
  appId: string;
  category: SubscriptionCategory;
  plan?: string;
  accountId?: string | null;
  accountName?: string | null;
  daysLeft: number;
  totalDays: number;
  elapsedPct: number;
  expiryStatus: 'ACTIVE' | 'EXPIRING_SOON' | 'EXPIRED';
}

export function isSubscriptionBillNote(note?: string | null): boolean {
  return Boolean(note && note.startsWith(SUB_NOTE_PREFIX));
}

export function encodeSubscriptionNote(meta: SubscriptionMeta): string {
  return `${SUB_NOTE_PREFIX}${JSON.stringify(meta)}`;
}

export function computeDefaultEndDate(startDateStr: string, cycle: SubscriptionCycle): string {
  const parts = startDateStr.split('-').map(Number);
  const d =
    parts.length === 3
      ? new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]))
      : new Date();

  if (cycle === 'WEEKLY') {
    d.setUTCDate(d.getUTCDate() + 7);
  } else if (cycle === 'YEARLY') {
    d.setUTCFullYear(d.getUTCFullYear() + 1);
  } else {
    // MONTHLY or CUSTOM default (+1 month)
    d.setUTCMonth(d.getUTCMonth() + 1);
  }
  return d.toISOString().slice(0, 10);
}

export function computeMonthlyEquivalent(
  amount: number,
  cycle: SubscriptionCycle,
  startDateStr: string,
  endDateStr: string,
): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  if (cycle === 'MONTHLY') return amount;
  if (cycle === 'YEARLY') return amount / 12;
  if (cycle === 'WEEKLY') return amount * (52 / 12);

  // CUSTOM: prorate based on days between startDate and endDate
  const startMs = new Date(`${startDateStr}T00:00:00Z`).getTime();
  const endMs = new Date(`${endDateStr}T00:00:00Z`).getTime();
  const days = Math.max(1, Math.round((endMs - startMs) / (24 * 60 * 60 * 1000)));
  return (amount / days) * 30;
}

export function computeSubscriptionProgress(startDateStr: string, endDateStr: string) {
  const now = new Date();
  const todayUtcMs = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const startMs = new Date(`${startDateStr}T00:00:00Z`).getTime();
  const endMs = new Date(`${endDateStr}T00:00:00Z`).getTime();
  const DAY_MS = 24 * 60 * 60 * 1000;

  const daysLeft = Math.round((endMs - todayUtcMs) / DAY_MS);
  const totalDays = Math.max(1, Math.round((endMs - startMs) / DAY_MS));
  const elapsedDays = Math.max(0, Math.min(totalDays, Math.round((todayUtcMs - startMs) / DAY_MS)));
  const elapsedPct = Math.min(100, Math.max(0, Math.round((elapsedDays / totalDays) * 100)));

  const expiryStatus: 'ACTIVE' | 'EXPIRING_SOON' | 'EXPIRED' =
    daysLeft < 0 ? 'EXPIRED' : daysLeft <= 5 ? 'EXPIRING_SOON' : 'ACTIVE';

  return { daysLeft, totalDays, elapsedPct, expiryStatus };
}

export function parseSubscriptionBill(bill: RawBillItem): ParsedSubscription | null {
  if (!isSubscriptionBillNote(bill.note)) return null;
  try {
    const jsonStr = bill.note!.slice(SUB_NOTE_PREFIX.length);
    const meta = JSON.parse(jsonStr) as Partial<SubscriptionMeta>;
    const endDate = (meta.endDate || bill.dueDate).slice(0, 10);
    const cycle: SubscriptionCycle = meta.cycle || 'MONTHLY';
    const startDate =
      meta.startDate?.slice(0, 10) ||
      (() => {
        const d = new Date(`${endDate}T00:00:00Z`);
        if (cycle === 'YEARLY') d.setUTCFullYear(d.getUTCFullYear() - 1);
        else if (cycle === 'WEEKLY') d.setUTCDate(d.getUTCDate() - 7);
        else d.setUTCMonth(d.getUTCMonth() - 1);
        return d.toISOString().slice(0, 10);
      })();

    const amount = Number(bill.amount || 0);
    const monthlyEquivalent = computeMonthlyEquivalent(amount, cycle, startDate, endDate);
    const { daysLeft, totalDays, elapsedPct, expiryStatus } = computeSubscriptionProgress(
      startDate,
      endDate,
    );

    return {
      id: bill.id,
      name: bill.name,
      amount,
      currency: bill.currency || 'IDR',
      startDate,
      endDate,
      cycle,
      monthlyEquivalent,
      color: meta.color || '#2528D0',
      domain: meta.domain,
      appId: meta.appId || 'custom',
      category:
        ((meta.category as string) === 'AI & Produktivitas'
          ? 'Produktivitas'
          : meta.category) || 'Lainnya',
      plan: meta.plan,
      accountId: bill.accountId ?? bill.account?.id ?? null,
      accountName: bill.account?.name ?? null,
      daysLeft,
      totalDays,
      elapsedPct,
      expiryStatus,
    };
  } catch {
    return null;
  }
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(37, 40, 208, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * Renders crisp built-in vector brand logos for popular apps,
 * or loads domain favicon with automatic colored squircle monogram fallback.
 */
export function SubscriptionBrandIcon({
  appId,
  name,
  color,
  domain,
  size = 'md',
}: {
  appId: string;
  name: string;
  color: string;
  domain?: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const [imgFailed, setImgFailed] = useState(false);

  const dims =
    size === 'lg'
      ? 'h-11 w-11 rounded-[13px] text-base'
      : size === 'sm'
        ? 'h-7 w-7 rounded-[9px] text-xs'
        : 'h-9 w-9 rounded-[11px] text-sm';

  const svgSize = size === 'lg' ? 'h-6 w-6' : size === 'sm' ? 'h-3.5 w-3.5' : 'h-5 w-5';

  // Crisp built-in vector glyphs for signature apps (matches reference look, zero flicker)
  const renderBuiltinVector = () => {
    switch (appId) {
      case 'vercel':
        return (
          <svg viewBox="0 0 24 24" fill="currentColor" className={svgSize}>
            <path d="M12 4L22 20H2L12 4Z" />
          </svg>
        );
      case 'digitalocean':
        return (
          <svg viewBox="0 0 24 24" fill="currentColor" className={svgSize}>
            <path d="M12 3a9 9 0 0 1 9 9 9 9 0 0 1-9 9v-3.5a5.5 5.5 0 1 0-5.5-5.5H3a9 9 0 0 1 9-9Zm0 14.5V21H8.5v-3.5H12Zm-3.5 0H5.8v-2.7h2.7v2.7Z" />
          </svg>
        );
      case 'cursor':
        return (
          <svg viewBox="0 0 24 24" fill="none" className={svgSize}>
            <path d="M12 2L21 7.2V16.8L12 22L3 16.8V7.2L12 2Z" stroke="currentColor" strokeWidth="2" />
            <path d="M12 22V12M12 12L21 7.2M12 12L3 7.2" stroke="currentColor" strokeWidth="2" />
          </svg>
        );
      case 'capcut-pro':
        return (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className={svgSize}>
            <path d="M4 7l16 10M20 7L4 17" strokeLinecap="round" />
            <rect x="3" y="5" width="18" height="3" rx="1" fill="currentColor" stroke="none" />
            <rect x="3" y="16" width="18" height="3" rx="1" fill="currentColor" stroke="none" />
          </svg>
        );
      case 'mongodb':
        return (
          <svg viewBox="0 0 24 24" fill="#00ED64" className={svgSize}>
            <path d="M12 2C12 2 6.5 7.2 6.5 13.1C6.5 17.4 9.5 20.1 11.4 21V22.5H12.6V21C14.5 20.1 17.5 17.4 17.5 13.1C17.5 7.2 12 2 12 2ZM12 19.2V8.5C12.5 11.2 12.6 15.8 12 19.2Z" />
          </svg>
        );
      case 'netflix':
        return <span className="font-black tracking-tighter text-white">N</span>;
      case 'spotify':
        return (
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" className={svgSize}>
            <path d="M5.5 9.5c4.2-1.3 9.2-1 13 1" strokeLinecap="round" />
            <path d="M6.5 13c3.4-1 7.3-.7 10.5.9" strokeLinecap="round" />
            <path d="M7.5 16.3c2.6-.7 5.5-.5 8 .7" strokeLinecap="round" />
          </svg>
        );
      case 'youtube-premium':
        return (
          <svg viewBox="0 0 24 24" fill="currentColor" className={svgSize}>
            <path d="M9.5 7.5l7 4.5-7 4.5V7.5Z" />
          </svg>
        );
      default:
        return null;
    }
  };

  const builtin = renderBuiltinVector();
  if (builtin) {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center text-white shadow-sm ring-1 ring-white/40 ${dims}`}
        style={{ backgroundColor: color }}
      >
        {builtin}
      </span>
    );
  }

  const cleanDomain = domain?.trim().replace(/^https?:\/\//i, '').split('/')[0];
  if (cleanDomain && !imgFailed) {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center overflow-hidden bg-white shadow-sm ring-1 ring-black/10 dark:ring-white/25 ${dims}`}
      >
        <img
          src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(cleanDomain)}&sz=128`}
          alt={name}
          onError={() => setImgFailed(true)}
          className="h-[72%] w-[72%] object-contain"
        />
      </span>
    );
  }

  const initials =
    name
      .trim()
      .split(/\s+/)
      .map((w) => w[0])
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'S';

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center font-bold text-white shadow-sm ring-1 ring-white/40 ${dims}`}
      style={{ backgroundColor: color }}
    >
      {initials}
    </span>
  );
}
