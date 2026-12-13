'use client';

import React, { useMemo, useState } from 'react';
import { CalendarClock, CircleDot, Grip, LayoutGrid, Pencil, RotateCw, Trash2 } from 'lucide-react';
import { formatCurrency } from '@fintrack/shared';
import {
  hexToRgba,
  SubscriptionBrandIcon,
  type ParsedSubscription,
} from '@/lib/subscriptions-catalog';

export type VisualizerMode = 'bubbles' | 'swarm' | 'grid';

interface PackedNode {
  sub: ParsedSubscription;
  x: number;
  y: number;
  r: number;
}

function formatCompactMoney(amount: number, currency: string): string {
  if (currency === 'IDR') {
    if (amount >= 1_000_000) {
      const jt = amount / 1_000_000;
      return `Rp ${jt % 1 === 0 ? jt.toFixed(0) : jt.toFixed(1)}jt`;
    }
    if (amount >= 1_000) {
      return `Rp ${Math.round(amount / 1_000)}rb`;
    }
  }
  return formatCurrency(amount, currency);
}

function formatDateId(dateStr: string): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date(`${dateStr}T00:00:00Z`));
  } catch {
    return dateStr;
  }
}

/**
 * Deterministic golden-spiral circle-packing layout:
 * Places largest monthly cost subscriptions near the center and nestles smaller
 * bubbles organically around them without overlap, scaled cleanly to fit stage.
 */
function packSubscriptionBubbles(
  subs: ParsedSubscription[],
  stageWidth = 560,
  stageHeight = 380,
): PackedNode[] {
  if (subs.length === 0) return [];

  const sorted = [...subs].sort((a, b) => b.monthlyEquivalent - a.monthlyEquivalent);
  const maxVal = Math.max(...sorted.map((s) => s.monthlyEquivalent), 1);
  const minVal = Math.min(...sorted.map((s) => s.monthlyEquivalent), maxVal);

  const radii = sorted.map((s) => {
    if (maxVal === minVal) return 68;
    const norm = Math.sqrt(s.monthlyEquivalent / maxVal);
    return Math.round(46 + norm * 46); // 46px .. 92px radius
  });

  const placed: Array<{ x: number; y: number; r: number }> = [];
  const GAP = 8;

  for (let i = 0; i < sorted.length; i++) {
    const r = radii[i];
    if (i === 0) {
      placed.push({ x: 0, y: 0, r });
      continue;
    }

    let bestX = 0;
    let bestY = 0;
    let bestDistSq = Number.POSITIVE_INFINITY;

    // Test candidate positions tangent to existing bubbles across 48 angles
    for (let j = 0; j < placed.length; j++) {
      const anchor = placed[j];
      const dist = anchor.r + r + GAP;
      for (let step = 0; step < 48; step++) {
        const angle = (step / 48) * Math.PI * 2 + i * 0.37;
        const cx = anchor.x + Math.cos(angle) * dist;
        const cy = anchor.y + Math.sin(angle) * dist * 0.92;

        let overlaps = false;
        for (let k = 0; k < placed.length; k++) {
          const other = placed[k];
          const minSep = other.r + r + GAP - 0.5;
          const dx = cx - other.x;
          const dy = cy - other.y;
          if (dx * dx + dy * dy < minSep * minSep) {
            overlaps = true;
            break;
          }
        }

        if (!overlaps) {
          const originDistSq = cx * cx + cy * cy * 1.15;
          if (originDistSq < bestDistSq) {
            bestDistSq = originDistSq;
            bestX = cx;
            bestY = cy;
          }
        }
      }
    }

    placed.push({ x: bestX, y: bestY, r });
  }

  // Normalize bounding box & fit inside stage
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of placed) {
    minX = Math.min(minX, p.x - p.r);
    maxX = Math.max(maxX, p.x + p.r);
    minY = Math.min(minY, p.y - p.r);
    maxY = Math.max(maxY, p.y + p.r);
  }

  const spanX = Math.max(1, maxX - minX);
  const spanY = Math.max(1, maxY - minY);
  const pad = 20;
  const scale = Math.min(
    1,
    (stageWidth - pad * 2) / spanX,
    (stageHeight - pad * 2) / spanY,
  );
  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;

  return sorted.map((sub, idx) => ({
    sub,
    x: stageWidth / 2 + (placed[idx].x - centerX) * scale,
    y: stageHeight / 2 + (placed[idx].y - centerY) * scale,
    r: Math.max(36, placed[idx].r * scale),
  }));
}

export function SubscriptionVisualizer({
  subscriptions,
  currency = 'IDR',
  onRenew,
  onEdit,
  onDelete,
}: {
  subscriptions: ParsedSubscription[];
  currency?: string;
  onRenew: (sub: ParsedSubscription) => void;
  onEdit: (sub: ParsedSubscription) => void;
  onDelete: (sub: ParsedSubscription) => void;
}) {
  const [mode, setMode] = useState<VisualizerMode>('bubbles');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const totalMonthly = useMemo(
    () => subscriptions.reduce((sum, s) => sum + s.monthlyEquivalent, 0),
    [subscriptions],
  );
  const yearlyProjection = totalMonthly * 12;

  const packedNodes = useMemo(
    () => packSubscriptionBubbles(subscriptions, 560, 370),
    [subscriptions],
  );

  const selectedSub = useMemo(
    () => subscriptions.find((s) => s.id === selectedId) ?? null,
    [subscriptions, selectedId],
  );

  const swarmGroups = useMemo(() => {
    const urgent = subscriptions.filter((s) => s.daysLeft <= 7);
    const thisMonth = subscriptions.filter((s) => s.daysLeft > 7 && s.daysLeft <= 30);
    const longTerm = subscriptions.filter((s) => s.daysLeft > 30);
    return [
      {
        id: 'urgent',
        title: 'Segera Habis (≤ 7 Hari)',
        badgeClass: 'bg-expense/15 text-expense border-expense/30',
        items: urgent,
      },
      {
        id: 'month',
        title: 'Aktif Bulan Ini (8–30 Hari)',
        badgeClass: 'bg-primary/15 text-primary border-primary/30',
        items: thisMonth,
      },
      {
        id: 'long',
        title: 'Jangka Panjang (> 30 Hari)',
        badgeClass: 'bg-income/15 text-income border-income/30',
        items: longTerm,
      },
    ];
  }, [subscriptions]);

  return (
    <div className="space-y-4">
      {/* Centered Mode Switcher: Grid | Swarm | Bubbles (matches reference UI) */}
      <div className="flex justify-center">
        <div
          role="tablist"
          aria-label="Mode visualisasi langganan"
          className="ios-glass-pill inline-flex items-center gap-1 rounded-full p-1"
        >
          {(
            [
              { id: 'grid', label: 'Grid', icon: LayoutGrid },
              { id: 'swarm', label: 'Swarm', icon: Grip },
              { id: 'bubbles', label: 'Bubbles', icon: CircleDot },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = mode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setMode(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-all duration-200 ${
                  active
                    ? 'bg-[#0B0D14] text-white dark:bg-primary shadow-md'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Frosted Glass Visualizer Canvas */}
      <div className="ios-glass ios-glass-card rounded-[32px] p-5 sm:p-7">
        {subscriptions.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <div className="ios-glass-pill mb-3 flex h-14 w-14 items-center justify-center rounded-full text-primary">
              <CircleDot className="h-7 w-7" />
            </div>
            <p className="ios-title text-base sm:text-lg">Belum Ada Langganan Aktif</p>
            <p className="mt-1 max-w-md text-xs sm:text-sm text-[var(--text-secondary)]">
              Tambahkan aplikasi atau software langganan Anda (mis. Netflix, Spotify, Cursor, Canva
              Pro, Vercel, iCloud+) di bawah untuk melihat visualisasi Bubbles &amp; pengingat
              tanggal habisnya.
            </p>
          </div>
        ) : mode === 'bubbles' ? (
          /* ================= BUBBLES MODE ================= */
          <div>
            <div className="relative mx-auto w-full max-w-[560px] aspect-[560/370] select-none">
              {packedNodes.map((node) => {
                const { sub, x, y, r } = node;
                const diameterPctW = ((r * 2) / 560) * 100;
                const diameterPctH = ((r * 2) / 370) * 100;
                const leftPct = ((x - r) / 560) * 100;
                const topPct = ((y - r) / 370) * 100;
                const isSelected = selectedId === sub.id;
                const iconSize = r >= 74 ? 'lg' : r >= 54 ? 'md' : 'sm';

                const ringStyle =
                  sub.expiryStatus === 'EXPIRED'
                    ? 'ring-2 ring-expense/70'
                    : sub.expiryStatus === 'EXPIRING_SOON'
                      ? 'ring-2 ring-warning/80'
                      : isSelected
                        ? 'ring-2 ring-primary'
                        : '';

                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setSelectedId((prev) => (prev === sub.id ? null : sub.id))}
                    title={`${sub.name} • Mulai ${formatDateId(sub.startDate)} • Habis ${formatDateId(sub.endDate)}`}
                    style={{
                      left: `${leftPct}%`,
                      top: `${topPct}%`,
                      width: `${diameterPctW}%`,
                      height: `${diameterPctH}%`,
                      background: `radial-gradient(120% 120% at 30% 22%, rgba(255,255,255,0.88) 0%, ${hexToRgba(
                        sub.color,
                        0.16,
                      )} 68%, ${hexToRgba(sub.color, 0.25)} 100%)`,
                      boxShadow: `0 16px 34px -10px ${hexToRgba(
                        sub.color,
                        0.28,
                      )}, inset 0 2px 3px rgba(255,255,255,0.92), inset 0 -2px 4px ${hexToRgba(
                        sub.color,
                        0.18,
                      )}`,
                    }}
                    className={`group absolute flex flex-col items-center justify-center rounded-full border border-white/85 dark:border-white/30 backdrop-blur-xl p-2 text-center transition-transform duration-300 hover:z-20 hover:scale-105 focus:outline-none ${ringStyle}`}
                  >
                    <SubscriptionBrandIcon
                      appId={sub.appId}
                      name={sub.name}
                      color={sub.color}
                      domain={sub.domain}
                      size={iconSize}
                    />
                    <span
                      className={`mt-1 max-w-[88%] truncate font-semibold text-[#0B0D14] dark:text-white leading-tight ${
                        r >= 70 ? 'text-xs sm:text-sm' : 'text-[10px] sm:text-[11px]'
                      }`}
                    >
                      {sub.name}
                    </span>
                    <span
                      className={`font-bold tabular-nums text-[#0B0D14]/85 dark:text-white/90 ${
                        r >= 70 ? 'text-xs sm:text-sm' : 'text-[10px] sm:text-xs'
                      }`}
                    >
                      {formatCompactMoney(sub.monthlyEquivalent, sub.currency)}
                    </span>
                    {r >= 62 && (
                      <span
                        className={`mt-0.5 rounded-full px-1.5 py-0.2 text-[9px] font-bold ${
                          sub.expiryStatus === 'EXPIRED'
                            ? 'bg-expense text-white'
                            : sub.expiryStatus === 'EXPIRING_SOON'
                              ? 'bg-warning text-[#0B0D14]'
                              : 'bg-black/10 text-[#0B0D14]/75 dark:bg-white/15 dark:text-white/85'
                        }`}
                      >
                        {sub.daysLeft < 0
                          ? 'Habis'
                          : sub.daysLeft === 0
                            ? 'Hari ini'
                            : `${sub.daysLeft} hr`}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Selected Bubble Inspector Drawer */}
            {selectedSub && (
              <div className="ios-glass-pill mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3.5 text-xs">
                <div className="flex items-center gap-3 min-w-0">
                  <SubscriptionBrandIcon
                    appId={selectedSub.appId}
                    name={selectedSub.name}
                    color={selectedSub.color}
                    domain={selectedSub.domain}
                    size="md"
                  />
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-[var(--text-primary)] truncate">
                      {selectedSub.name}{' '}
                      {selectedSub.plan ? (
                        <span className="font-normal text-xs text-[var(--text-secondary)]">
                          ({selectedSub.plan})
                        </span>
                      ) : null}
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      Subscribe: <strong>{formatDateId(selectedSub.startDate)}</strong> • Habis:{' '}
                      <strong>{formatDateId(selectedSub.endDate)}</strong> (
                      {selectedSub.daysLeft < 0
                        ? `Terlewat ${Math.abs(selectedSub.daysLeft)} hari`
                        : selectedSub.daysLeft === 0
                          ? 'Habis hari ini'
                          : `Sisa ${selectedSub.daysLeft} hari`}
                      )
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onRenew(selectedSub)}
                    className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1.5 font-semibold text-white hover:brightness-110"
                  >
                    <RotateCw className="h-3 w-3" /> Perpanjang
                  </button>
                  <button
                    type="button"
                    onClick={() => onEdit(selectedSub)}
                    className="ios-glass-pill inline-flex items-center gap-1 rounded-full px-3 py-1.5 font-semibold text-[var(--text-primary)]"
                  >
                    <Pencil className="h-3 w-3" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onDelete(selectedSub);
                      setSelectedId(null);
                    }}
                    className="inline-flex items-center gap-1 rounded-full bg-expense/15 px-3 py-1.5 font-semibold text-expense hover:bg-expense hover:text-white transition-colors"
                  >
                    <Trash2 className="h-3 w-3" /> Hapus
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : mode === 'swarm' ? (
          /* ================= SWARM MODE (Expiry Gravity Clusters) ================= */
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3 py-2">
            {swarmGroups.map((grp) => (
              <div
                key={grp.id}
                className="ios-glass-pill flex flex-col rounded-3xl p-4 min-h-[220px]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${grp.badgeClass}`}
                  >
                    {grp.title}
                  </span>
                  <span className="text-xs font-bold text-[var(--text-secondary)]">
                    {grp.items.length}
                  </span>
                </div>

                {grp.items.length === 0 ? (
                  <p className="my-auto py-8 text-center text-xs text-[var(--text-secondary)]">
                    Tidak ada aplikasi di zona ini
                  </p>
                ) : (
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-3 my-auto">
                    {grp.items.map((sub) => (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => onEdit(sub)}
                        style={{
                          background: `radial-gradient(circle at 30% 25%, rgba(255,255,255,0.9), ${hexToRgba(
                            sub.color,
                            0.2,
                          )})`,
                        }}
                        className="flex flex-col items-center justify-center rounded-full border border-white/80 dark:border-white/25 p-3 w-24 h-24 text-center shadow-md transition-transform hover:scale-105"
                      >
                        <SubscriptionBrandIcon
                          appId={sub.appId}
                          name={sub.name}
                          color={sub.color}
                          domain={sub.domain}
                          size="sm"
                        />
                        <span className="mt-1 max-w-full truncate text-[11px] font-bold text-[#0B0D14] dark:text-white">
                          {sub.name}
                        </span>
                        <span className="text-[10px] font-semibold text-[#0B0D14]/75 dark:text-white/80">
                          {sub.daysLeft < 0
                            ? 'Sudah habis'
                            : sub.daysLeft === 0
                              ? 'Hari ini!'
                              : `H-${sub.daysLeft}`}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          /* ================= GRID MODE ================= */
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 py-1">
            {subscriptions.map((sub) => (
              <div
                key={sub.id}
                onClick={() => onEdit(sub)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') onEdit(sub);
                }}
                className="ios-glass-pill cursor-pointer rounded-2xl p-3.5 transition-all hover:border-primary/45 hover:scale-[1.01]"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <SubscriptionBrandIcon
                      appId={sub.appId}
                      name={sub.name}
                      color={sub.color}
                      domain={sub.domain}
                      size="md"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[var(--text-primary)]">
                        {sub.name}
                      </p>
                      <p className="truncate text-[11px] text-[var(--text-secondary)]">
                        {sub.category}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 text-sm font-bold tabular-nums">
                    {formatCompactMoney(sub.amount, sub.currency)}
                  </span>
                </div>

                <div className="mt-3 flex items-center justify-between text-[11px] text-[var(--text-secondary)]">
                  <span className="inline-flex items-center gap-1">
                    <CalendarClock className="h-3 w-3 text-primary" />
                    Habis: <strong className="text-[var(--text-primary)]">{formatDateId(sub.endDate)}</strong>
                  </span>
                  <span
                    className={`font-bold ${
                      sub.expiryStatus === 'EXPIRED'
                        ? 'text-expense'
                        : sub.expiryStatus === 'EXPIRING_SOON'
                          ? 'text-warning'
                          : 'text-income'
                    }`}
                  >
                    {sub.daysLeft < 0
                      ? 'Habis'
                      : sub.daysLeft === 0
                        ? 'Hari ini'
                        : `${sub.daysLeft} hari lagi`}
                  </span>
                </div>
                <div className="ios-gauge-track mt-1.5 h-1.5 w-full">
                  <div
                    className="ios-gauge-fill"
                    style={{
                      width: `${sub.elapsedPct}%`,
                      backgroundColor:
                        sub.expiryStatus === 'EXPIRED'
                          ? '#EF4444'
                          : sub.expiryStatus === 'EXPIRING_SOON'
                            ? '#F59E0B'
                            : sub.color,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Bottom Summary Strip: TOTAL / BULAN & PROYEKSI TAHUNAN (Exact Reference Layout) */}
        <div className="mt-6 flex flex-wrap items-end justify-between gap-4 border-t border-[var(--hairline)] pt-5">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              Total / Bulan
            </p>
            <p className="mt-0.5 text-2xl sm:text-3xl font-extrabold tabular-nums tracking-tight text-[var(--text-primary)]">
              {formatCurrency(Math.round(totalMonthly), currency)}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              Proyeksi Tahunan
            </p>
            <p className="mt-0.5 text-xl sm:text-2xl font-bold tabular-nums tracking-tight text-primary">
              {formatCurrency(Math.round(yearlyProjection), currency)}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
