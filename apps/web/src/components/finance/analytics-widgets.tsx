'use client';

import React, { useId } from 'react';
import Link from 'next/link';
import { ChevronRight, PieChart, PiggyBank } from 'lucide-react';
import { formatCurrency } from '@fintrack/shared';
import { useAppContext } from '@/components/providers';
import { Card } from '@/components/ui/primitives';

export function computeFinancialScore(savingsRate: number, exceededBudgets: number): number {
  const base = Math.max(25, Math.min(96, Math.round(58 + savingsRate * 0.9 - exceededBudgets * 10)));
  return base;
}

export function getScoreLabel(score: number): string {
  if (score >= 80) return 'Sangat Baik!';
  if (score >= 65) return 'Baik!';
  if (score >= 50) return 'Cukup Baik';
  return 'Perlu Perhatian';
}

/**
 * Semi-Circular Financial Score Gauge Card (inspired by reference Analytics screen)
 */
export function FinancialScoreCard({
  score,
  deltaPercent,
}: {
  score: number;
  deltaPercent: number;
}) {
  const { displayMoney } = useAppContext();
  const uid = useId().replace(/:/g, '');
  const clamped = Math.max(5, Math.min(100, score));
  const radius = 104;
  const cx = 140;
  const cy = 126;
  const circumference = Math.PI * radius;
  const dashOffset = circumference * (1 - clamped / 100);
  const statusLabel = getScoreLabel(clamped);

  return (
    <Card className="flex flex-col items-center text-center">
      <div className="relative w-full max-w-[280px] pt-1">
        <svg viewBox="0 0 280 148" className="w-full h-auto overflow-visible">
          <defs>
            <linearGradient id={`scoreGrad-${uid}`} x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#0A0F4D" />
              <stop offset="52%" stopColor="#2528D0" />
              <stop offset="100%" stopColor="#7C3AED" />
            </linearGradient>
            <pattern
              id={`hatch-${uid}`}
              width="7"
              height="7"
              patternTransform="rotate(42 0 0)"
              patternUnits="userSpaceOnUse"
            >
              <line
                x1="0"
                y1="0"
                x2="0"
                y2="7"
                stroke="currentColor"
                strokeOpacity="0.16"
                strokeWidth="2.5"
              />
            </pattern>
          </defs>

          {/* Hatched Background Track Arc */}
          <path
            d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`}
            fill="none"
            stroke={`url(#hatch-${uid})`}
            strokeWidth="26"
            strokeLinecap="round"
            className="text-slate-500 dark:text-white"
          />

          {/* Subtle Glass Inner Track */}
          <path
            d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`}
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.06"
            strokeWidth="26"
            strokeLinecap="round"
            className="text-slate-900 dark:text-white"
          />

          {/* Active Indigo-Violet Gradient Arc */}
          <path
            d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`}
            fill="none"
            stroke={`url(#scoreGrad-${uid})`}
            strokeWidth="26"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            style={{ transition: 'stroke-dashoffset 0.8s cubic-bezier(0.22, 1, 0.36, 1)' }}
          />
        </svg>

        <div className="absolute inset-x-0 bottom-1 flex flex-col items-center">
          <p className="text-xs font-medium text-[var(--text-secondary)]">Skor Keuangan</p>
          <p className="mt-0.5 text-2xl sm:text-[26px] font-bold tracking-tight text-[var(--text-primary)]">
            {statusLabel}
          </p>
          <span
            className={`mt-1.5 inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold text-white ${
              deltaPercent >= 0 ? 'bg-income' : 'bg-expense'
            }`}
          >
            {deltaPercent >= 0 ? '+' : ''}
            {deltaPercent}%
          </span>
        </div>
      </div>

      <Link
        href="/budgets"
        className="ios-glass-pill mt-5 flex w-full items-center justify-between gap-3 rounded-2xl px-3.5 py-3 text-left transition-all hover:border-primary/40 hover:scale-[1.01]"
      >
        <div className="flex items-center gap-3 min-w-0">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0B0D14] dark:bg-white text-white dark:text-[#0B0D14] shadow-sm">
            <PieChart className="h-4 w-4" />
          </span>
          <span className="text-xs font-medium leading-snug text-[var(--text-primary)]">
            Atur batas anggaran bulanan agar pengeluaran tetap optimal
          </span>
        </div>
        <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
      </Link>
    </Card>
  );
}

/**
 * Vivid Royal Indigo-Violet Frosted Performance Banner
 */
export function FinancialPerformanceBanner({ percentage }: { percentage: number }) {
  const clamped = Math.max(0, Math.min(100, Math.round(percentage)));
  return (
    <div className="ios-indigo-glass rounded-[26px] px-6 py-5 text-white flex items-center justify-between gap-4">
      <div className="relative z-10">
        <p className="text-sm font-medium text-white/85 leading-snug">Performa</p>
        <p className="text-sm font-medium text-white/85 leading-snug">Keuangan</p>
      </div>
      <div className="relative z-10 flex items-baseline gap-0.5 tabular-nums">
        <span className="text-4xl sm:text-5xl font-light tracking-tight">{clamped}</span>
        <span className="text-lg font-medium text-white/75">%</span>
      </div>
    </div>
  );
}

/**
 * Monthly Expenses 3-column visual block widget
 */
export function MonthlyExpensesCard({
  categories,
  currency,
  periodLabel,
}: {
  categories: Array<{ name: string; amount: string; percentage: number; color: string }>;
  currency: string;
  periodLabel?: string;
}) {
  const { displayMoney } = useAppContext();
  const top3 = categories.slice(0, 3);
  const barStyles = [
    'bg-gradient-to-r from-[#0A0F4D] via-[#2528D0] to-[#7C3AED]',
    'bg-[#0B0D14] dark:bg-white/85',
    'bg-slate-200/80 dark:bg-white/20',
  ];
  const dotColors = ['#2528D0', '#0B0D14', '#94A3B8'];

  return (
    <Card>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="ios-title text-base truncate">Pengeluaran Bulanan</h2>
          {periodLabel && (
            <span className="shrink-0 rounded-full bg-surface-muted px-2 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)]">
              {periodLabel}
            </span>
          )}
        </div>
        <Link href="/transactions" className="shrink-0 text-xs font-semibold text-primary hover:underline">
          Detail
        </Link>
      </div>

      {top3.length === 0 ? (
        <p className="py-8 text-center text-sm text-[var(--text-secondary)]">
          Belum ada pengeluaran tercatat.
        </p>
      ) : (
        <div
          className={`mt-4 grid gap-3 items-end ${
            top3.length === 1 ? 'grid-cols-1' : top3.length === 2 ? 'grid-cols-2' : 'grid-cols-3'
          }`}
        >
          {top3.map((cat, idx) => {
            const heightPx = Math.max(26, Math.min(72, Math.round((cat.percentage / 100) * 85 + 22)));
            return (
              <div key={`${cat.name}-${idx}`} className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: dotColors[idx] ?? cat.color }}
                  />
                  <span className="truncate text-[11px] font-medium text-[var(--text-primary)]">
                    {cat.name}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-xs font-semibold text-[var(--text-secondary)] tabular-nums">
                  {displayMoney(cat.amount, currency)}
                </p>
                <div
                  className={`mt-2.5 w-full rounded-2xl transition-all duration-500 ${barStyles[idx] ?? barStyles[2]}`}
                  style={{ height: `${heightPx}px` }}
                />
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}

/**
 * Concentric Dual Radial Arc Goals Progress Card (inspired by My Goals reference screen)
 */
export function GoalsConcentricCard({
  goals,
  currency = 'IDR',
}: {
  goals: Array<{
    id: string;
    name: string;
    currentAmount: string;
    targetAmount: string;
    progressPercentage: number;
    currency: string;
  }>;
  currency?: string;
}) {
  const { displayMoney } = useAppContext();
  const uid = useId().replace(/:/g, '');
  const totalCurrent = goals.reduce((sum, g) => sum + Number(g.currentAmount || 0), 0);
  const totalTarget = goals.reduce((sum, g) => sum + Number(g.targetAmount || 0), 0);
  const overallPct =
    totalTarget > 0 ? Math.min(100, Math.round((totalCurrent / totalTarget) * 100)) : 0;

  const primaryGoal = goals[0];
  const secondaryGoal = goals[1];

  const outerR = 68;
  const innerR = 46;
  const outerCirc = 2 * Math.PI * outerR;
  const innerCirc = 2 * Math.PI * innerR;
  const outerPct = primaryGoal ? Math.min(100, Math.max(6, primaryGoal.progressPercentage)) : overallPct;
  const innerPct = secondaryGoal ? Math.min(100, Math.max(6, secondaryGoal.progressPercentage)) : Math.max(0, overallPct - 18);

  return (
    <Card className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-[var(--text-secondary)]">Progres Target</p>
          <p className="mt-1 text-4xl sm:text-5xl font-bold tracking-tight tabular-nums">
            {overallPct}%
          </p>

          {goals.length > 0 && (
            <div className="mt-5 space-y-2.5">
              {goals.slice(0, 2).map((g, idx) => (
                <div key={g.id} className="flex items-center gap-2 text-xs">
                  <span
                    className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                      idx === 0 ? 'bg-[#2528D0]' : 'bg-[#0B0D14] dark:bg-white/80'
                    }`}
                  />
                  <span className="font-semibold text-[var(--text-primary)]">{g.name}</span>
                  <span className="text-[var(--text-secondary)] tabular-nums">
                    ({g.progressPercentage}%)
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Concentric Radial Arcs */}
        <div className="relative mx-auto sm:mx-0 flex h-[178px] w-[178px] shrink-0 items-center justify-center">
          <svg viewBox="0 0 176 176" className="h-full w-full -rotate-90">
            <defs>
              <linearGradient id={`goalArc-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#0A0F4D" />
                <stop offset="55%" stopColor="#2528D0" />
                <stop offset="100%" stopColor="#7C3AED" />
              </linearGradient>
              <pattern
                id={`goalHatch-${uid}`}
                width="6"
                height="6"
                patternTransform="rotate(45 0 0)"
                patternUnits="userSpaceOnUse"
              >
                <line
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="6"
                  stroke="currentColor"
                  strokeOpacity="0.16"
                  strokeWidth="2"
                />
              </pattern>
            </defs>

            {/* Outer Hatched Track */}
            <circle
              cx="88"
              cy="88"
              r={outerR}
              fill="none"
              stroke={`url(#goalHatch-${uid})`}
              strokeWidth="15"
              className="text-slate-500 dark:text-white"
            />
            {/* Outer Royal Indigo Progress */}
            <circle
              cx="88"
              cy="88"
              r={outerR}
              fill="none"
              stroke={`url(#goalArc-${uid})`}
              strokeWidth="15"
              strokeLinecap="round"
              strokeDasharray={outerCirc}
              strokeDashoffset={outerCirc * (1 - outerPct / 100)}
              style={{ transition: 'stroke-dashoffset 0.8s cubic-bezier(0.22, 1, 0.36, 1)' }}
            />

            {/* Inner Track */}
            <circle
              cx="88"
              cy="88"
              r={innerR}
              fill="none"
              stroke="currentColor"
              strokeOpacity="0.08"
              strokeWidth="13"
              className="text-slate-900 dark:text-white"
            />
            {/* Inner Obsidian Progress */}
            <circle
              cx="88"
              cy="88"
              r={innerR}
              fill="none"
              stroke="currentColor"
              strokeWidth="13"
              strokeLinecap="round"
              strokeDasharray={innerCirc}
              strokeDashoffset={innerCirc * (1 - innerPct / 100)}
              className="text-[#0B0D14] dark:text-white/90"
              style={{ transition: 'stroke-dashoffset 0.8s cubic-bezier(0.22, 1, 0.36, 1)' }}
            />
          </svg>

          {primaryGoal && (
            <div className="ios-glass-strong absolute -bottom-1 right-0 rounded-2xl px-3 py-1.5 text-center shadow-lg">
              <p className="text-xs font-bold tabular-nums text-[var(--text-primary)]">
                {displayMoney(primaryGoal.currentAmount, primaryGoal.currency)}
              </p>
              <p className="text-[10px] tabular-nums text-[var(--text-secondary)]">
                / {displayMoney(primaryGoal.targetAmount, primaryGoal.currency)}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Total Savings Summary Glass Strip */}
      <div className="ios-glass-pill flex items-center justify-between gap-3 rounded-2xl px-4 py-3.5">
        <div>
          <p className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
            <PiggyBank className="h-3.5 w-3.5 text-primary" />
            Total Tabungan Target
          </p>
          <p className="mt-1 text-xl font-bold tabular-nums text-[var(--text-primary)]">
            {displayMoney(totalCurrent, currency)}
          </p>
          <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
            Target total {displayMoney(totalTarget, currency)}
          </p>
        </div>
        <span className="inline-flex items-center rounded-full bg-income px-2.5 py-1 text-xs font-bold text-white">
          {overallPct}%
        </span>
      </div>
    </Card>
  );
}
