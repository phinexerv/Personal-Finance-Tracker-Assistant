'use client';

import React, { useEffect, useState } from 'react';
import { ArrowRightCircle, CheckCircle2, Circle, MapPin, Plus, Trash2 } from 'lucide-react';
import {
  TRAVEL_CATEGORY_LIST,
  TRAVEL_CATEGORY_MAP,
  formatCurrency,
  type CreateTravelItineraryItemInput,
  type TravelExpenseCategory,
  type TravelItineraryRecord,
  type TravelTripAnalytics,
  type TravelTripRecord,
} from '@fintrack/shared';
import { WORLD_CURRENCIES, computeCrossRate, fetchLiveUsdRates } from '@/lib/currency-rates';
import { useAppContext } from '@/components/providers';
import { Button, Card } from '@/components/ui/primitives';
import { CurrencyInput } from '@/components/ui/currency-input';

export function TravelItineraryTab({
  trip,
  analytics,
  onAddItem,
  onToggleRealized,
  onDeleteItem,
  onRealizeToExpense,
}: {
  trip: TravelTripRecord;
  analytics: TravelTripAnalytics;
  onAddItem: (input: CreateTravelItineraryItemInput) => Promise<void>;
  onToggleRealized: (itemId: string, nextVal: boolean) => Promise<void>;
  onDeleteItem: (itemId: string) => Promise<void>;
  onRealizeToExpense: (item: TravelItineraryRecord) => void;
}) {
  const { displayMoney } = useAppContext();

  const [dayNumber, setDayNumber] = useState(1);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<TravelExpenseCategory>('ACTIVITIES');
  const [location, setLocation] = useState('');
  const [plannedAmount, setPlannedAmount] = useState('');
  const [currency, setCurrency] = useState(trip.defaultLocalCurrency || trip.homeCurrency);
  const [usdRates, setUsdRates] = useState<Record<string, number> | null>(null);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setCurrency(trip.defaultLocalCurrency || trip.homeCurrency);
    fetchLiveUsdRates()
      .then((snap) => setUsdRates(snap.rates))
      .catch(() => undefined);
  }, [trip.id, trip.defaultLocalCurrency, trip.homeCurrency]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      const rate =
        currency.toUpperCase() === trip.homeCurrency.toUpperCase()
          ? 1
          : usdRates
            ? computeCrossRate(usdRates, currency, trip.homeCurrency)
            : 1;
      const dayEntry = analytics.itineraryByDay.find((d) => d.dayNumber === dayNumber);
      await onAddItem({
        dayNumber,
        date: dayEntry?.isoDate ? new Date(`${dayEntry.isoDate}T00:00:00Z`) : null,
        title: title.trim(),
        category,
        location: location.trim() || undefined,
        plannedAmount: plannedAmount || '0',
        currency,
        exchangeRate: rate >= 10 ? rate.toFixed(2) : rate.toFixed(4),
        note: note.trim() || undefined,
        isRealized: false,
      });
      setTitle('');
      setLocation('');
      setPlannedAmount('');
      setNote('');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Summary Strip: Planned vs Actual (Wanderlog) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <Card className="p-4">
          <span className="text-xs text-[var(--text-secondary)]">Total Rencana Itinerary</span>
          <p className="mt-1 text-xl font-bold tabular-nums">
            {displayMoney(analytics.totalPlannedItinerary, trip.homeCurrency)}
          </p>
        </Card>
        <Card className="p-4">
          <span className="text-xs text-[var(--text-secondary)]">Total Pengeluaran Aktual</span>
          <p className="mt-1 text-xl font-bold tabular-nums text-primary">
            {displayMoney(analytics.totalSpent, trip.homeCurrency)}
          </p>
        </Card>
        <Card className="p-4">
          <span className="text-xs text-[var(--text-secondary)]">Selisih (Rencana − Aktual)</span>
          <p
            className={`mt-1 text-xl font-bold tabular-nums ${
              analytics.itineraryVariance >= 0 ? 'text-income' : 'text-expense'
            }`}
          >
            {analytics.itineraryVariance >= 0 ? '+' : ''}
            {displayMoney(analytics.itineraryVariance, trip.homeCurrency)}
          </p>
        </Card>
      </div>

      {/* Add Planned Itinerary Budget Form */}
      <Card className="space-y-3">
        <div>
          <h3 className="ios-title text-base">Tambah Rencana Biaya per Hari</h3>
          <p className="text-xs text-[var(--text-secondary)]">
            Susun itinerary + estimasi biayanya, lalu klik &ldquo;Realisasikan&rdquo; saat sudah
            terbayar.
          </p>
        </div>

        <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Hari Ke-
            </label>
            <select
              value={dayNumber}
              onChange={(e) => setDayNumber(Number(e.target.value))}
              className="mt-1 w-full rounded-2xl border border-border bg-surface px-3 py-2 text-sm"
            >
              {Array.from({ length: Math.max(1, analytics.totalDays) }, (_, i) => i + 1).map(
                (d) => (
                  <option key={d} value={d}>
                    Hari {d}
                  </option>
                ),
              )}
            </select>
          </div>
          <div className="sm:col-span-4">
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Aktivitas / Pos Biaya *
            </label>
            <input
              type="text"
              required
              placeholder="Mis. Tiket Universal Studios / Shinkansen"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 w-full rounded-2xl border border-border px-3 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Kategori
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as TravelExpenseCategory)}
              className="mt-1 w-full rounded-2xl border border-border bg-surface px-3 py-2 text-sm"
            >
              {TRAVEL_CATEGORY_LIST.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.emoji} {c.label}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-3">
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Lokasi (opsional)
            </label>
            <input
              type="text"
              placeholder="Mis. Osaka"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="mt-1 w-full rounded-2xl border border-border px-3 py-2 text-sm"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Mata Uang
            </label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="mt-1 w-full rounded-2xl border border-border bg-surface px-3 py-2 text-sm"
            >
              {WORLD_CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.flag} {c.code}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-4">
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Estimasi Biaya ({currency})
            </label>
            <CurrencyInput
              currency={currency}
              placeholder="0"
              value={plannedAmount}
              onValueChange={(canonical) => setPlannedAmount(canonical)}
              className="mt-1"
              inputClassName="py-2"
            />
          </div>
          <div className="sm:col-span-4">
            <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
              Catatan
            </label>
            <input
              type="text"
              placeholder="Catatan singkat..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="mt-1 w-full rounded-2xl border border-border px-3 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <Button type="submit" variant="indigo" className="w-full" disabled={saving}>
              <Plus className="h-4 w-4" />
              Tambah
            </Button>
          </div>
        </form>
      </Card>

      {/* Day-by-Day Board */}
      <div className="space-y-3.5">
        {analytics.itineraryByDay.map((day) => (
          <Card key={day.dayNumber} className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--hairline)] pb-2.5">
              <div>
                <h4 className="font-bold text-sm sm:text-base">
                  Hari {day.dayNumber}{' '}
                  <span className="font-normal text-xs text-[var(--text-secondary)]">
                    • {day.isoDate}
                  </span>
                </h4>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
                <span className="ios-glass-pill rounded-full px-2.5 py-1">
                  Rencana: <strong>{displayMoney(day.plannedHome, trip.homeCurrency)}</strong>
                </span>
                <span className="ios-glass-pill rounded-full px-2.5 py-1">
                  Aktual: <strong>{displayMoney(day.actualHome, trip.homeCurrency)}</strong>
                </span>
                {(day.plannedHome > 0 || day.actualHome > 0) && (
                  <span
                    className={`rounded-full px-2.5 py-1 font-bold ${
                      day.varianceHome >= 0
                        ? 'bg-income/15 text-income'
                        : 'bg-expense/15 text-expense'
                    }`}
                  >
                    {day.varianceHome >= 0 ? 'Hemat ' : 'Lebih '}
                    {formatCurrency(Math.abs(day.varianceHome), trip.homeCurrency)}
                  </span>
                )}
              </div>
            </div>

            {day.items.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)] italic">
                Belum ada rencana pos biaya untuk Hari {day.dayNumber}.
              </p>
            ) : (
              <div className="space-y-2">
                {day.items.map((item) => {
                  const meta = TRAVEL_CATEGORY_MAP[item.category];
                  return (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--hairline)] bg-surface-muted/45 px-3.5 py-2.5"
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <button
                          type="button"
                          onClick={() => void onToggleRealized(item.id, !item.isRealized)}
                          aria-label="Tandai terealisasi"
                          className="mt-0.5 text-primary shrink-0"
                        >
                          {item.isRealized ? (
                            <CheckCircle2 className="h-4 w-4 text-income" />
                          ) : (
                            <Circle className="h-4 w-4 text-[var(--text-secondary)]" />
                          )}
                        </button>
                        <div className="min-w-0">
                          <p
                            className={`text-sm font-semibold ${
                              item.isRealized ? 'line-through opacity-70' : ''
                            }`}
                          >
                            {meta.emoji} {item.title}
                          </p>
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-secondary)]">
                            <span>{meta.label}</span>
                            {item.location && (
                              <span className="inline-flex items-center gap-0.5">
                                <MapPin className="h-3 w-3" />
                                {item.location}
                              </span>
                            )}
                            {item.note && <span>• {item.note}</span>}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <div className="text-right tabular-nums">
                          <p className="text-xs font-bold">
                            {displayMoney(item.plannedHomeAmount, trip.homeCurrency)}
                          </p>
                          {item.currency !== trip.homeCurrency && (
                            <p className="text-[10px] text-[var(--text-secondary)]">
                              {formatCurrency(item.plannedAmount, item.currency)}
                            </p>
                          )}
                          {item.actualLinkedHome > 0 && (
                            <p className="text-[10px] font-semibold text-income">
                              Aktual: {formatCurrency(item.actualLinkedHome, trip.homeCurrency)}
                            </p>
                          )}
                        </div>
                        {!item.isRealized && (
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() => onRealizeToExpense(item)}
                          >
                            <ArrowRightCircle className="h-3.5 w-3.5" />
                            Realisasikan
                          </Button>
                        )}
                        <button
                          type="button"
                          onClick={() => void onDeleteItem(item.id)}
                          aria-label="Hapus item itinerary"
                          className="rounded-full p-1.5 text-[var(--text-secondary)] hover:bg-expense/15 hover:text-expense"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}
