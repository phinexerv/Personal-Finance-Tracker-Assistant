'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Banknote, Calendar, Globe, Plus, Trash2, Users, X } from 'lucide-react';
import {
  diffDaysInclusive,
  formatCurrency,
  type CreateTravelTripInput,
  type TravelParticipant,
  type TravelTripRecord,
  type TravelTripStatus,
} from '@fintrack/shared';
import { WORLD_CURRENCIES } from '@/lib/currency-rates';
import { Button } from '@/components/ui/primitives';
import { CurrencyInput } from '@/components/ui/currency-input';

const EMOJI_PRESETS = ['✈️', '🇯🇵', '🏖️', '🇸🇬', '🇰🇷', '🏔️', '🇪🇺', '🕋', '🚗', '🎒'] as const;
const COLOR_PRESETS = ['#2528D0', '#7C3AED', '#0EA5E9', '#10B981', '#F59E0B', '#EC4899'] as const;

export function TripFormModal({
  open,
  editingTrip,
  onClose,
  onSubmit,
}: {
  open: boolean;
  editingTrip: TravelTripRecord | null;
  onClose: () => void;
  onSubmit: (input: CreateTravelTripInput, editingId: string | null) => Promise<void>;
}) {
  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const defaultEndIso = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 4);
    return d.toISOString().slice(0, 10);
  }, []);

  const [name, setName] = useState('');
  const [destination, setDestination] = useState('');
  const [countriesInput, setCountriesInput] = useState('Indonesia');
  const [startDate, setStartDate] = useState(todayIso);
  const [endDate, setEndDate] = useState(defaultEndIso);
  const [homeCurrency, setHomeCurrency] = useState('IDR');
  const [defaultLocalCurrency, setDefaultLocalCurrency] = useState('IDR');
  const [totalBudget, setTotalBudget] = useState('');
  const [dailyBudget, setDailyBudget] = useState('');
  const [cashPocketInitial, setCashPocketInitial] = useState('');
  const [cashPocketCurrency, setCashPocketCurrency] = useState('IDR');
  const [status, setStatus] = useState<TravelTripStatus>('PLANNING');
  const [coverEmoji, setCoverEmoji] = useState('✈️');
  const [color, setColor] = useState('#2528D0');
  const [note, setNote] = useState('');
  const [participants, setParticipants] = useState<TravelParticipant[]>([
    { id: 'self', name: 'Saya', isSelf: true },
  ]);
  const [newBuddyName, setNewBuddyName] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingTrip) {
      setName(editingTrip.name);
      setDestination(editingTrip.destination);
      setCountriesInput(editingTrip.countries.join(', '));
      setStartDate(editingTrip.startDate.slice(0, 10));
      setEndDate(editingTrip.endDate.slice(0, 10));
      setHomeCurrency(editingTrip.homeCurrency);
      setDefaultLocalCurrency(editingTrip.defaultLocalCurrency);
      setTotalBudget(String(Math.round(Number(editingTrip.totalBudget) || 0)));
      setDailyBudget(
        editingTrip.dailyBudget ? String(Math.round(Number(editingTrip.dailyBudget) || 0)) : '',
      );
      setCashPocketInitial(
        Number(editingTrip.cashPocketInitial) > 0
          ? String(Math.round(Number(editingTrip.cashPocketInitial)))
          : '',
      );
      setCashPocketCurrency(editingTrip.cashPocketCurrency || editingTrip.defaultLocalCurrency);
      setStatus(editingTrip.status);
      setCoverEmoji(editingTrip.coverEmoji || '✈️');
      setColor(editingTrip.color || '#2528D0');
      setNote(editingTrip.note ?? '');
      setParticipants(
        editingTrip.participants.length > 0
          ? editingTrip.participants
          : [{ id: 'self', name: 'Saya', isSelf: true }],
      );
    } else {
      setName('');
      setDestination('');
      setCountriesInput('Indonesia');
      setStartDate(todayIso);
      setEndDate(defaultEndIso);
      setHomeCurrency('IDR');
      setDefaultLocalCurrency('IDR');
      setTotalBudget('');
      setDailyBudget('');
      setCashPocketInitial('');
      setCashPocketCurrency('IDR');
      setStatus('PLANNING');
      setCoverEmoji('✈️');
      setColor('#2528D0');
      setNote('');
      setParticipants([{ id: 'self', name: 'Saya', isSelf: true }]);
    }
    setNewBuddyName('');
  }, [open, editingTrip, todayIso, defaultEndIso]);

  if (!open) return null;

  const totalDays = diffDaysInclusive(startDate, endDate);
  const autoDaily = Number(totalBudget) > 0 ? Number(totalBudget) / totalDays : 0;

  function addBuddy() {
    const clean = newBuddyName.trim();
    if (!clean) return;
    setParticipants((prev) => [
      ...prev,
      { id: `p-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, name: clean },
    ]);
    setNewBuddyName('');
  }

  function removeBuddy(id: string) {
    setParticipants((prev) => {
      if (prev.length <= 1) return prev;
      return prev.filter((p) => p.id !== id);
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !destination.trim() || !totalBudget) return;
    setSaving(true);
    try {
      const countries = countriesInput
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean);

      await onSubmit(
        {
          name: name.trim(),
          destination: destination.trim(),
          countries: countries.length > 0 ? countries : [destination.trim()],
          startDate: new Date(`${startDate}T00:00:00Z`),
          endDate: new Date(`${endDate}T00:00:00Z`),
          homeCurrency,
          defaultLocalCurrency,
          totalBudget,
          dailyBudget: dailyBudget.trim() ? dailyBudget.trim() : undefined,
          cashPocketInitial: cashPocketInitial.trim() ? cashPocketInitial.trim() : '0',
          cashPocketCurrency: cashPocketCurrency || defaultLocalCurrency,
          status,
          participants,
          coverEmoji,
          color,
          note: note.trim() || undefined,
        },
        editingTrip?.id ?? null,
      );
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={editingTrip ? 'Edit Perjalanan' : 'Buat Perjalanan Baru'}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="ios-glass-strong ui-fade-up w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-t-[30px] sm:rounded-[30px] p-5 sm:p-6 space-y-5"
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="ios-title text-lg sm:text-xl">
              {editingTrip ? 'Edit Perjalanan' : 'Rencanakan Perjalanan Baru'}
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Atur total budget, kurs tujuan, kantong uang tunai, dan peserta perjalanan
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="ios-glass-pill rounded-full p-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Emoji & Color */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {EMOJI_PRESETS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => setCoverEmoji(em)}
                  className={`h-9 w-9 rounded-full text-base flex items-center justify-center transition-all ${
                    coverEmoji === em
                      ? 'bg-primary/15 ring-2 ring-primary scale-105'
                      : 'ios-glass-pill opacity-80 hover:opacity-100'
                  }`}
                >
                  {em}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              {COLOR_PRESETS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  aria-label={`Pilih warna ${c}`}
                  className={`h-6 w-6 rounded-full transition-transform ${
                    color === c ? 'ring-2 ring-offset-2 ring-primary scale-110' : 'opacity-75'
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                Nama Perjalanan *
              </label>
              <input
                type="text"
                required
                placeholder="Mis. Liburan Tokyo & Kyoto"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full rounded-2xl border border-border px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                Destinasi Utama *
              </label>
              <input
                type="text"
                required
                placeholder="Mis. Jepang / Bali / Eropa"
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                className="mt-1 w-full rounded-2xl border border-border px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="flex items-center gap-1 text-xs font-semibold text-[var(--text-secondary)]">
                <Globe className="h-3.5 w-3.5" />
                Daftar Negara (pisahkan koma untuk multi-negara)
              </label>
              <input
                type="text"
                placeholder="Mis. Singapura, Malaysia, Thailand"
                value={countriesInput}
                onChange={(e) => setCountriesInput(e.target.value)}
                className="mt-1 w-full rounded-2xl border border-border px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                Status Trip
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as TravelTripStatus)}
                className="mt-1 w-full rounded-2xl border border-border bg-surface px-3 py-2 text-sm"
              >
                <option value="PLANNING">Direncanakan</option>
                <option value="ACTIVE">Sedang Berlangsung</option>
                <option value="COMPLETED">Selesai</option>
              </select>
            </div>
          </div>

          {/* Dates */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="flex items-center gap-1 text-xs font-semibold text-[var(--text-secondary)]">
                <Calendar className="h-3.5 w-3.5" />
                Tanggal Berangkat
              </label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  if (e.target.value > endDate) setEndDate(e.target.value);
                }}
                className="mt-1 w-full rounded-2xl border border-border px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="flex items-center gap-1 text-xs font-semibold text-[var(--text-secondary)]">
                <Calendar className="h-3.5 w-3.5" />
                Tanggal Pulang ({totalDays} hari)
              </label>
              <input
                type="date"
                required
                min={startDate}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="mt-1 w-full rounded-2xl border border-border px-3.5 py-2 text-sm"
              />
            </div>
          </div>

          {/* Currencies & Budget */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                Mata Uang Asal (Home Currency)
              </label>
              <select
                value={homeCurrency}
                onChange={(e) => setHomeCurrency(e.target.value)}
                className="mt-1 w-full rounded-2xl border border-border bg-surface px-3 py-2 text-sm"
              >
                {WORLD_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.flag} {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                Mata Uang Tujuan Default
              </label>
              <select
                value={defaultLocalCurrency}
                onChange={(e) => {
                  setDefaultLocalCurrency(e.target.value);
                  if (!cashPocketInitial) setCashPocketCurrency(e.target.value);
                }}
                className="mt-1 w-full rounded-2xl border border-border bg-surface px-3 py-2 text-sm"
              >
                {WORLD_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.flag} {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                Total Anggaran Trip ({homeCurrency}) *
              </label>
              <CurrencyInput
                required
                currency={homeCurrency}
                placeholder="Mis. 15.000.000"
                value={totalBudget}
                onValueChange={(canonical) => setTotalBudget(canonical)}
                className="mt-1"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                Target Harian Kustom (opsional)
              </label>
              <CurrencyInput
                currency={homeCurrency}
                placeholder={
                  autoDaily > 0
                    ? `Otomatis: ${formatCurrency(autoDaily, homeCurrency)}/hari`
                    : 'Kosongkan untuk otomatis'
                }
                value={dailyBudget}
                onValueChange={(canonical) => setDailyBudget(canonical)}
                className="mt-1"
              />
            </div>
          </div>

          {/* Cash Pocket (Trabee Pocket) */}
          <div className="rounded-2xl border border-[var(--hairline)] bg-surface-muted/40 p-3.5 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
              <Banknote className="h-4 w-4 text-income" />
              <span>Kantong Uang Tunai / Money Changer (Opsional)</span>
            </div>
            <p className="text-[11px] text-[var(--text-secondary)]">
              Catat uang tunai yang Anda tukar agar sisa cash di dompet terlacak terpisah dari
              transaksi kartu.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <select
                value={cashPocketCurrency}
                onChange={(e) => setCashPocketCurrency(e.target.value)}
                className="rounded-2xl border border-border bg-surface px-3 py-2 text-sm"
              >
                {WORLD_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.flag} {c.code}
                  </option>
                ))}
              </select>
              <div className="sm:col-span-2">
                <CurrencyInput
                  currency={cashPocketCurrency}
                  placeholder={`Nominal tunai awal (${cashPocketCurrency})`}
                  value={cashPocketInitial}
                  onValueChange={(canonical) => setCashPocketInitial(canonical)}
                />
              </div>
            </div>
          </div>

          {/* Group Participants (Tricount + Splitwise) */}
          <div className="rounded-2xl border border-[var(--hairline)] bg-surface-muted/40 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
                <Users className="h-4 w-4 text-primary" />
                <span>Peserta Perjalanan ({participants.length} orang)</span>
              </div>
              <span className="text-[11px] text-[var(--text-secondary)]">
                Untuk split bill &amp; subgroup
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {participants.map((p) => (
                <span
                  key={p.id}
                  className="ios-glass-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold"
                >
                  <span>{p.name}</span>
                  {p.isSelf && (
                    <span className="text-[10px] text-primary font-bold">(Anda)</span>
                  )}
                  {!p.isSelf && (
                    <button
                      type="button"
                      onClick={() => removeBuddy(p.id)}
                      className="text-[var(--text-secondary)] hover:text-expense"
                      aria-label={`Hapus ${p.name}`}
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Tambah teman perjalanan (mis. Budi, Sinta)..."
                value={newBuddyName}
                onChange={(e) => setNewBuddyName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addBuddy();
                  }
                }}
                className="flex-1 rounded-2xl border border-border px-3 py-2 text-xs"
              />
              <Button type="button" variant="secondary" size="sm" onClick={addBuddy}>
                <Plus className="h-3.5 w-3.5" />
                Tambah
              </Button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)]">
              Catatan Perjalanan (Opsional)
            </label>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Catatan penerbangan, nomor asuransi, atau tips hemat..."
              className="mt-1 w-full rounded-2xl border border-border px-3.5 py-2 text-sm"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              Batal
            </Button>
            <Button type="submit" variant="indigo" disabled={saving}>
              {saving
                ? 'Menyimpan...'
                : editingTrip
                  ? 'Simpan Perubahan'
                  : 'Buat Perjalanan'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
