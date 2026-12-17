'use client';

import React, { useState } from 'react';
import dynamic from 'next/dynamic';
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Banknote,
  Check,
  Flame,
  Home,
  Hourglass,
  Receipt,
  Scale,
  ShieldCheck,
  TrendingUp,
} from 'lucide-react';
import {
  CALCULATOR_CATALOG,
  type CalculatorId,
  type CalculatorMeta,
} from '@/components/calculators/calculator-catalog';
import { Skeleton } from '@/components/ui/primitives';

function CalculatorLoadingFallback() {
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <Skeleton className="h-[360px] lg:col-span-5" />
      <Skeleton className="h-[360px] lg:col-span-7" />
    </div>
  );
}

const CurrencyConverterCalculator = dynamic(
  () =>
    import('@/components/calculators/currency-converter-calculator').then(
      (m) => m.CurrencyConverterCalculator,
    ),
  { loading: CalculatorLoadingFallback },
);
const SplitBillCalculator = dynamic(
  () => import('@/components/calculators/split-bill-calculator').then((m) => m.SplitBillCalculator),
  { loading: CalculatorLoadingFallback },
);
const CompoundInterestCalculator = dynamic(
  () =>
    import('@/components/calculators/compound-interest-calculator').then(
      (m) => m.CompoundInterestCalculator,
    ),
  { loading: CalculatorLoadingFallback },
);
const EmergencyFundCalculator = dynamic(
  () =>
    import('@/components/calculators/emergency-fund-calculator').then(
      (m) => m.EmergencyFundCalculator,
    ),
  { loading: CalculatorLoadingFallback },
);
const KprCalculator = dynamic(
  () => import('@/components/calculators/kpr-calculator').then((m) => m.KprCalculator),
  { loading: CalculatorLoadingFallback },
);
const DebtPayoffCalculator = dynamic(
  () =>
    import('@/components/calculators/debt-payoff-calculator').then((m) => m.DebtPayoffCalculator),
  { loading: CalculatorLoadingFallback },
);
const InflationCalculator = dynamic(
  () =>
    import('@/components/calculators/inflation-zakat-fire-calculators').then(
      (m) => m.InflationCalculator,
    ),
  { loading: CalculatorLoadingFallback },
);
const ZakatCalculator = dynamic(
  () =>
    import('@/components/calculators/inflation-zakat-fire-calculators').then(
      (m) => m.ZakatCalculator,
    ),
  { loading: CalculatorLoadingFallback },
);
const FireCalculator = dynamic(
  () =>
    import('@/components/calculators/inflation-zakat-fire-calculators').then(
      (m) => m.FireCalculator,
    ),
  { loading: CalculatorLoadingFallback },
);

function ToolIcon({ id, className }: { id: CalculatorId; className?: string }) {
  switch (id) {
    case 'currency-converter':
      return <ArrowLeftRight className={className} />;
    case 'split-bill':
      return <Receipt className={className} />;
    case 'compound-interest':
      return <TrendingUp className={className} />;
    case 'emergency-fund':
      return <ShieldCheck className={className} />;
    case 'kpr':
      return <Home className={className} />;
    case 'debt-payoff':
      return <Banknote className={className} />;
    case 'inflation':
      return <Hourglass className={className} />;
    case 'zakat':
      return <Scale className={className} />;
    case 'fire':
      return <Flame className={className} />;
  }
}

function ActiveCalculatorView({ id }: { id: CalculatorId }) {
  switch (id) {
    case 'currency-converter':
      return <CurrencyConverterCalculator />;
    case 'split-bill':
      return <SplitBillCalculator />;
    case 'compound-interest':
      return <CompoundInterestCalculator />;
    case 'emergency-fund':
      return <EmergencyFundCalculator />;
    case 'kpr':
      return <KprCalculator />;
    case 'debt-payoff':
      return <DebtPayoffCalculator />;
    case 'inflation':
      return <InflationCalculator />;
    case 'zakat':
      return <ZakatCalculator />;
    case 'fire':
      return <FireCalculator />;
  }
}

function CalculatorHubCard({
  tool,
  onSelect,
}: {
  tool: CalculatorMeta;
  onSelect: (id: CalculatorId) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(tool.id)}
      className="group ios-glass ios-glass-card relative flex h-full flex-col justify-between overflow-hidden rounded-[28px] p-5 sm:p-6 text-left transition-all duration-300 hover:-translate-y-0.5 hover:border-[var(--border-strong)] hover:shadow-xl active:scale-[0.99]"
    >
      {/* Subtle Top Colored Aura matching reference aesthetic */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b ${tool.accentBg}`}
      />

      <div className="relative z-10 flex flex-col">
        {/* Top Row: Squircle Icon + Category Badge */}
        <div className="flex items-start justify-between gap-3">
          <span
            className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border backdrop-blur-md transition-transform duration-300 group-hover:scale-105 ${tool.iconClass}`}
          >
            <ToolIcon id={tool.id} className="h-5 w-5" />
          </span>
          <span
            className={`inline-flex items-center rounded-full border px-3 py-1 text-[11px] font-semibold tracking-tight ${tool.badgeClass}`}
          >
            {tool.badge}
          </span>
        </div>

        {/* Title & Description */}
        <h2 className="ios-title mt-5 text-lg leading-snug text-[var(--text-primary)] group-hover:text-primary transition-colors">
          {tool.title}
        </h2>
        <p className="mt-2 text-xs sm:text-[13px] leading-relaxed text-[var(--text-secondary)]">
          {tool.description}
        </p>

        {/* Feature Checklist Chips */}
        <div className="mt-4 flex flex-wrap gap-1.5">
          {tool.features.map((feat) => (
            <span
              key={feat}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--hairline)] bg-surface-muted/60 px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)]"
            >
              <Check className="h-3 w-3 text-primary shrink-0" />
              <span>{feat}</span>
            </span>
          ))}
        </div>
      </div>

      {/* Footer CTA Row */}
      <div className="relative z-10 mt-6 flex items-center justify-between border-t border-[var(--hairline)] pt-3.5 text-xs">
        <span className="inline-flex items-center gap-1.5 font-bold text-primary">
          <span>Buka Kalkulator</span>
          <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1" />
        </span>
        <span className="font-semibold text-[var(--text-secondary)]">Gratis</span>
      </div>
    </button>
  );
}

export default function CalculatorsPage() {
  const [activeId, setActiveId] = useState<CalculatorId | null>(null);
  const activeMeta = activeId
    ? CALCULATOR_CATALOG.find((c) => c.id === activeId) ?? null
    : null;

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-primary">Alat Finansial Interaktif</p>
          <h1 className="ios-title mt-0.5 text-2xl sm:text-3xl">
            {activeMeta ? activeMeta.title : 'Kalkulator Keuangan'}
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)] max-w-2xl">
            {activeMeta
              ? activeMeta.description
              : 'Kumpulan kalkulator praktis untuk menghitung split bill resto, bunga berbunga, dana darurat, cicilan KPR, pelunasan utang, inflasi, zakat, hingga target FIRE.'}
          </p>
        </div>

        {activeMeta && (
          <button
            type="button"
            onClick={() => setActiveId(null)}
            className="ios-glass-pill inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-all"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Semua Tools
          </button>
        )}
      </div>

      {/* Quick Tool Switcher Pills (mirrors sidebar tool list cleanly) */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setActiveId(null)}
          className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all ${
            activeId === null
              ? 'bg-[#0B0D14] dark:bg-gradient-to-r dark:from-[#2528D0] dark:to-[#7C3AED] text-white shadow-sm'
              : 'ios-glass-pill text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          Semua Tools ({CALCULATOR_CATALOG.length})
        </button>
        {CALCULATOR_CATALOG.map((tool) => {
          const isSelected = activeId === tool.id;
          return (
            <button
              key={tool.id}
              type="button"
              onClick={() => setActiveId(tool.id)}
              className={`shrink-0 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all ${
                isSelected
                  ? 'bg-[#0B0D14] dark:bg-gradient-to-r dark:from-[#2528D0] dark:to-[#7C3AED] text-white shadow-sm'
                  : 'ios-glass-pill text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <ToolIcon id={tool.id} className="h-3.5 w-3.5" />
              <span>{tool.shortTitle}</span>
            </button>
          );
        })}
      </div>

      {/* Main View: Hub Bento Grid OR Selected Calculator */}
      {activeId === null ? (
        <div
          key="hub-grid"
          className="ui-stagger-children grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3"
        >
          {CALCULATOR_CATALOG.map((tool) => (
            <CalculatorHubCard key={tool.id} tool={tool} onSelect={setActiveId} />
          ))}
        </div>
      ) : (
        <div key={activeId} className="ui-content-reveal">
          <ActiveCalculatorView id={activeId} />
        </div>
      )}
    </div>
  );
}
