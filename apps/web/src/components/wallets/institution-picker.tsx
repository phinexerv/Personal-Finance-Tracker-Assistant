'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ALL_INDONESIAN_INSTITUTIONS,
  BANK_CATEGORIES,
  EWALLET_CATEGORIES,
  INDONESIAN_BANKS,
  INDONESIAN_EWALLETS,
  searchIndonesianInstitutions,
  type IndonesianInstitution,
  type InstitutionCategory,
  type InstitutionType,
} from '@fintrack/shared';
import { Check, ChevronDown, CreditCard, Landmark, Search, Smartphone, X } from 'lucide-react';
import { cn } from '@/lib/cn';

export type WalletAccountType =
  | 'CASH'
  | 'BANK'
  | 'EWALLET'
  | 'CREDIT_CARD'
  | 'SAVINGS'
  | 'INVESTMENT';

interface InstitutionPickerProps {
  walletType: WalletAccountType;
  selected: IndonesianInstitution | null;
  onSelect: (institution: IndonesianInstitution | null) => void;
}

function InstitutionIcon({
  icon,
  className,
}: {
  icon: IndonesianInstitution['icon'];
  className?: string;
}) {
  if (icon === 'landmark') return <Landmark className={className} />;
  if (icon === 'credit-card') return <CreditCard className={className} />;
  return <Smartphone className={className} />;
}

export function InstitutionPicker({ walletType, selected, onSelect }: InstitutionPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeTab, setActiveTab] = useState<InstitutionType | 'ALL'>(
    walletType === 'EWALLET'
      ? 'EWALLET'
      : walletType === 'BANK' || walletType === 'CREDIT_CARD' || walletType === 'SAVINGS'
        ? 'BANK'
        : 'ALL',
  );
  const [activeCategory, setActiveCategory] = useState<InstitutionCategory | 'ALL'>('ALL');
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Sync default tab when walletType changes
  useEffect(() => {
    if (walletType === 'EWALLET') {
      setActiveTab('EWALLET');
    } else if (walletType === 'BANK' || walletType === 'CREDIT_CARD' || walletType === 'SAVINGS') {
      setActiveTab('BANK');
    } else {
      setActiveTab('ALL');
    }
    setActiveCategory('ALL');
  }, [walletType]);

  // Focus search input when opening
  useEffect(() => {
    if (open) {
      const id = window.setTimeout(() => searchInputRef.current?.focus(), 20);
      return () => window.clearTimeout(id);
    }
  }, [open]);

  // Close on click outside or Escape
  useEffect(() => {
    if (!open) return;

    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const categoriesForTab = useMemo(() => {
    if (activeTab === 'BANK') return BANK_CATEGORIES;
    if (activeTab === 'EWALLET') return EWALLET_CATEGORIES;
    return [] as readonly InstitutionCategory[];
  }, [activeTab]);

  // If user searches something not found in activeTab (e.g., types "BRI" while on E-Wallet tab),
  // automatically fall back to cross-searching all institutions so they never hit a dead end.
  const { items, isCrossTypeFallback } = useMemo(() => {
    const direct = searchIndonesianInstitutions(query, activeTab, activeCategory);
    if (direct.length > 0 || !query.trim() || activeTab === 'ALL') {
      return { items: direct, isCrossTypeFallback: false };
    }
    const fallback = searchIndonesianInstitutions(query, 'ALL', 'ALL');
    return { items: fallback, isCrossTypeFallback: fallback.length > 0 };
  }, [query, activeTab, activeCategory]);

  const groupedItems = useMemo(() => {
    const map = new Map<string, IndonesianInstitution[]>();
    for (const item of items) {
      const list = map.get(item.category);
      if (list) {
        list.push(item);
      } else {
        map.set(item.category, [item]);
      }
    }
    return Array.from(map.entries());
  }, [items]);

  function handleSelectItem(item: IndonesianInstitution) {
    onSelect(item);
    setOpen(false);
    setQuery('');
  }

  function handleClear(e: React.MouseEvent) {
    e.stopPropagation();
    onSelect(null);
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="listbox"
        className={cn(
          'flex w-full items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-left text-sm transition-all',
          'bg-[var(--input-bg)] border-[var(--border)] text-[var(--text-primary)] backdrop-blur-lg',
          'shadow-[inset_0_1px_2px_rgba(0,0,0,0.08),inset_0_-1px_0_rgba(255,255,255,0.16)]',
          'hover:border-[var(--border-strong)] focus:outline-none focus:border-[var(--primary)]',
          open && 'border-[var(--primary)] ring-2 ring-primary/25',
        )}
      >
        {selected ? (
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-white shadow-sm"
              style={{ backgroundColor: selected.color }}
            >
              <InstitutionIcon icon={selected.icon} className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="truncate font-semibold">{selected.name}</span>
                {selected.code && (
                  <span className="shrink-0 rounded bg-primary/15 px-1.5 py-0.5 text-[10px] font-bold text-primary">
                    {selected.code}
                  </span>
                )}
              </div>
              <p className="truncate text-[11px] text-[var(--text-secondary)]">
                {selected.category}
              </p>
            </div>
          </div>
        ) : (
          <div className="flex min-w-0 items-center gap-2 text-[var(--text-secondary)]">
            <Search className="h-4 w-4 shrink-0 opacity-75" />
            <span className="truncate">
              Pilih Bank Indonesia ({INDONESIAN_BANKS.length}) atau E-Wallet (
              {INDONESIAN_EWALLETS.length})...
            </span>
          </div>
        )}

        <div className="flex shrink-0 items-center gap-1">
          {selected && (
            <span
              role="button"
              tabIndex={0}
              onClick={handleClear}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelect(null);
                }
              }}
              aria-label="Hapus pilihan bank atau e-wallet"
              className="rounded-md p-1 text-[var(--text-secondary)] hover:bg-surface-muted hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" />
            </span>
          )}
          <ChevronDown
            className={cn(
              'h-4 w-4 text-[var(--text-secondary)] transition-transform duration-200',
              open && 'rotate-180 text-primary',
            )}
          />
        </div>
      </button>

      {open && (
        <div
          role="listbox"
          className="ios-glass-strong absolute left-0 right-0 z-50 mt-2 overflow-hidden rounded-2xl shadow-2xl"
        >
          {/* Search Bar */}
          <div className="border-b border-[var(--border)] p-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari BRI, BCA, Mandiri, SeaBank, BPD, GoPay, DANA, atau kode bank..."
                className="w-full rounded-lg border border-border py-2 pl-9 pr-8 text-xs sm:text-sm"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Type Tabs */}
            <div className="mt-2 grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'ALL', label: `Semua (${ALL_INDONESIAN_INSTITUTIONS.length})` },
                  { id: 'BANK', label: `Bank (${INDONESIAN_BANKS.length})` },
                  { id: 'EWALLET', label: `E-Wallet (${INDONESIAN_EWALLETS.length})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id);
                    setActiveCategory('ALL');
                  }}
                  className={cn(
                    'rounded-xl px-2 py-1.5 text-xs font-semibold transition-all',
                    activeTab === tab.id
                      ? 'bg-primary text-white shadow-ios-glow'
                      : 'bg-surface-muted/70 text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Sub-category filter chips */}
            {categoriesForTab.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => setActiveCategory('ALL')}
                  className={cn(
                    'rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors',
                    activeCategory === 'ALL'
                      ? 'border-primary bg-primary/20 text-primary'
                      : 'border-[var(--border)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]',
                  )}
                >
                  Semua Kategori
                </button>
                {categoriesForTab.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setActiveCategory(cat)}
                    className={cn(
                      'rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors',
                      activeCategory === cat
                        ? 'border-primary bg-primary/20 text-primary'
                        : 'border-[var(--border)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]',
                    )}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            )}

            {isCrossTypeFallback && (
              <p className="mt-2 text-[11px] text-primary">
                Menampilkan hasil dari seluruh daftar Bank &amp; E-Wallet Indonesia (tipe dompet
                akan otomatis disesuaikan saat dipilih).
              </p>
            )}
          </div>

          {/* Options List */}
          <div className="max-h-72 overflow-y-auto p-1.5">
            {groupedItems.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <p className="text-sm font-semibold text-[var(--text-primary)]">
                  Tidak ditemukan &ldquo;{query}&rdquo;
                </p>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Anda tetap dapat mengetik nama dompet secara manual di kolom nama dompet.
                </p>
              </div>
            ) : (
              groupedItems.map(([category, group]) => (
                <div key={category} className="mb-2 last:mb-0">
                  <div className="sticky top-0 z-10 flex items-center justify-between rounded-md bg-[var(--option-bg)]/95 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-primary backdrop-blur-sm">
                    <span>{category}</span>
                    <span className="opacity-75">{group.length}</span>
                  </div>
                  <div className="mt-1 space-y-0.5">
                    {group.map((item) => {
                      const isSelected = selected?.id === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => handleSelectItem(item)}
                          className={cn(
                            'flex w-full items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors',
                            isSelected
                              ? 'bg-primary/20 text-[var(--text-primary)] ring-1 ring-primary/50'
                              : 'hover:bg-surface-muted/70 text-[var(--text-primary)]',
                          )}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white shadow-sm"
                              style={{ backgroundColor: item.color }}
                            >
                              <InstitutionIcon icon={item.icon} className="h-3.5 w-3.5" />
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate text-xs font-bold sm:text-sm">
                                  {item.name}
                                </span>
                                {item.code && (
                                  <span className="shrink-0 rounded bg-surface-muted px-1.5 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)] tabular-nums">
                                    {item.code}
                                  </span>
                                )}
                              </div>
                              <p className="truncate text-[11px] text-[var(--text-secondary)]">
                                {item.fullName}
                              </p>
                            </div>
                          </div>
                          {isSelected && <Check className="h-4 w-4 shrink-0 text-primary" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between border-t border-[var(--border)] bg-[var(--option-bg)]/60 px-3 py-2 text-[11px] text-[var(--text-secondary)]">
            <span>Menampilkan {items.length} pilihan</span>
            <button
              type="button"
              onClick={() => {
                onSelect(null);
                setOpen(false);
              }}
              className="font-semibold text-primary hover:underline"
            >
              Input manual / lainnya
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
