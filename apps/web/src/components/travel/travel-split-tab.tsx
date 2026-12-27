'use client';

import React, { useState } from 'react';
import { ArrowRight, Check, CheckCircle2, Copy, HandCoins, Trash2, Users } from 'lucide-react';
import {
  formatCurrency,
  type CreateTravelSettlementInput,
  type SimplifiedTransfer,
  type TravelTripAnalytics,
  type TravelTripRecord,
} from '@fintrack/shared';
import { useAppContext } from '@/components/providers';
import { Button, Card } from '@/components/ui/primitives';
import { CurrencyInput } from '@/components/ui/currency-input';

export function TravelSplitTab({
  trip,
  analytics,
  onAddSettlement,
  onDeleteSettlement,
}: {
  trip: TravelTripRecord;
  analytics: TravelTripAnalytics;
  onAddSettlement: (input: CreateTravelSettlementInput) => Promise<void>;
  onDeleteSettlement: (settlementId: string) => Promise<void>;
}) {
  const { toast, displayMoney } = useAppContext();
  const [copied, setCopied] = useState(false);

  const [fromId, setFromId] = useState(trip.participants[1]?.id ?? trip.participants[0]?.id ?? 'self');
  const [toId, setToId] = useState(trip.participants[0]?.id ?? 'self');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const nameMap = new Map(trip.participants.map((p) => [p.id, p.name]));

  async function copyWhatsApp() {
    try {
      await navigator.clipboard.writeText(analytics.whatsappSplitSummary);
      setCopied(true);
      toast('Ringkasan patungan disalin! Siap kirim ke grup WhatsApp.', 'success');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast('Gagal menyalin ke clipboard', 'error');
    }
  }

  async function quickSettle(transfer: SimplifiedTransfer) {
    setSaving(true);
    try {
      await onAddSettlement({
        fromParticipantId: transfer.fromParticipantId,
        toParticipantId: transfer.toParticipantId,
        amount: String(transfer.amount),
        date: new Date(),
        note: `Pelunasan otomatis (${transfer.fromName} → ${transfer.toName})`,
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleManualSettle(e: React.FormEvent) {
    e.preventDefault();
    if (!amount || Number(amount) <= 0 || fromId === toId) {
      toast('Pilih pembayar & penerima yang berbeda serta nominal valid', 'error');
      return;
    }
    setSaving(true);
    try {
      await onAddSettlement({
        fromParticipantId: fromId,
        toParticipantId: toId,
        amount,
        date: new Date(),
        note: note.trim() || undefined,
      });
      setAmount('');
      setNote('');
    } finally {
      setSaving(false);
    }
  }

  if (trip.participants.length <= 1) {
    return (
      <Card className="py-10 text-center space-y-2">
        <Users className="h-8 w-8 mx-auto text-primary opacity-80" />
        <h3 className="ios-title text-base">Mode Perjalanan Solo</h3>
        <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto">
          Tambahkan peserta perjalanan lewat tombol <strong>Edit Trip</strong> di atas untuk
          mengaktifkan fitur Split Bill Fleksibel (Tricount) &amp; Subgroup + Pelunasan (Splitwise).
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      {/* Simplified Minimum Transfers (Tricount Debt Simplification) */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="ios-title text-base sm:text-lg">
              Rekomendasi Pelunasan (Minimal Transfer)
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              Algoritma penyederhanaan utang otomatis agar jumlah transfer antar teman paling sedikit
            </p>
          </div>
          <Button type="button" size="sm" variant="indigo" onClick={copyWhatsApp}>
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Tersalin' : 'Salin ke WhatsApp'}
          </Button>
        </div>

        {analytics.simplifiedTransfers.length === 0 ? (
          <div className="rounded-2xl border border-income/30 bg-income/10 px-4 py-3.5 flex items-center gap-2.5 text-sm font-semibold text-income">
            <CheckCircle2 className="h-5 w-5 shrink-0" />
            <span>Semua patungan grup sudah lunas &amp; seimbang!</span>
          </div>
        ) : (
          <div className="space-y-2.5">
            {analytics.simplifiedTransfers.map((tr) => (
              <div
                key={`${tr.fromParticipantId}-${tr.toParticipantId}`}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--hairline)] bg-surface-muted/50 px-4 py-3"
              >
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <span className="rounded-full bg-expense/15 text-expense px-2.5 py-0.5 text-xs font-bold">
                    {tr.fromName}
                  </span>
                  <ArrowRight className="h-4 w-4 text-[var(--text-secondary)]" />
                  <span className="rounded-full bg-income/15 text-income px-2.5 py-0.5 text-xs font-bold">
                    {tr.toName}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm font-bold tabular-nums text-primary">
                    {displayMoney(tr.amount, trip.homeCurrency)}
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={saving}
                    onClick={() => void quickSettle(tr)}
                  >
                    <Check className="h-3.5 w-3.5" />
                    Tandai Lunas
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Per-Participant Net Balance Cards (Splitwise) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {analytics.participantBalances.map((b) => {
          const isPositive = b.netBalance > 0.01;
          const isNegative = b.netBalance < -0.01;
          return (
            <Card key={b.participantId} className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-sm">
                  {b.name}{' '}
                  {b.isSelf && <span className="text-xs font-semibold text-primary">(Anda)</span>}
                </h4>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    isPositive
                      ? 'bg-income/15 text-income'
                      : isNegative
                        ? 'bg-expense/15 text-expense'
                        : 'bg-surface-muted text-[var(--text-secondary)]'
                  }`}
                >
                  {isPositive ? 'Menerima' : isNegative ? 'Bayar' : 'Lunas'}
                </span>
              </div>

              <p
                className={`text-xl font-bold tabular-nums ${
                  isPositive
                    ? 'text-income'
                    : isNegative
                      ? 'text-expense'
                      : 'text-[var(--text-primary)]'
                }`}
              >
                {b.netBalance > 0 ? '+' : ''}
                {displayMoney(b.netBalance, trip.homeCurrency)}
              </p>

              <div className="grid grid-cols-2 gap-1.5 border-t border-[var(--hairline)] pt-2 text-[11px] text-[var(--text-secondary)] tabular-nums">
                <div>
                  Talangi: <strong className="text-[var(--text-primary)]">{formatCurrency(b.totalPaid, trip.homeCurrency)}</strong>
                </div>
                <div>
                  Porsi: <strong className="text-[var(--text-primary)]">{formatCurrency(b.totalOwed, trip.homeCurrency)}</strong>
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Manual Settlement + Settlement Ledger (Splitwise Persistent Ledger) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-5 space-y-3">
          <div className="flex items-center gap-2">
            <HandCoins className="h-4 w-4 text-primary" />
            <h3 className="ios-title text-base">Catat Pelunasan Manual</h3>
          </div>
          <form onSubmit={handleManualSettle} className="space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                  Yang Membayar
                </label>
                <select
                  value={fromId}
                  onChange={(e) => setFromId(e.target.value)}
                  className="mt-1 w-full rounded-2xl border border-border bg-surface px-3 py-2 text-xs"
                >
                  {trip.participants.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                  Penerima
                </label>
                <select
                  value={toId}
                  onChange={(e) => setToId(e.target.value)}
                  className="mt-1 w-full rounded-2xl border border-border bg-surface px-3 py-2 text-xs"
                >
                  {trip.participants.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                Nominal ({trip.homeCurrency})
              </label>
              <CurrencyInput
                required
                currency={trip.homeCurrency}
                placeholder="Nominal transfer"
                value={amount}
                onValueChange={(canonical) => setAmount(canonical)}
                className="mt-1"
                inputClassName="py-2"
              />
            </div>

            <input
              type="text"
              placeholder="Catatan (mis. Transfer BCA / Cash)"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full rounded-2xl border border-border px-3 py-2 text-xs"
            />

            <Button type="submit" variant="indigo" className="w-full" disabled={saving}>
              Catat Pelunasan
            </Button>
          </form>
        </Card>

        <Card className="lg:col-span-7 space-y-3">
          <h3 className="ios-title text-base">
            Riwayat Pelunasan ({trip.settlements.length})
          </h3>
          {trip.settlements.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)] py-6 text-center">
              Belum ada pelunasan tercatat. Klik &ldquo;Tandai Lunas&rdquo; pada rekomendasi di atas
              atau catat pelunasan sebagian di samping.
            </p>
          ) : (
            <div className="space-y-2">
              {trip.settlements.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--hairline)] bg-surface-muted/45 px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold">
                      {nameMap.get(s.fromParticipantId) ?? s.fromParticipantId} →{' '}
                      {nameMap.get(s.toParticipantId) ?? s.toParticipantId}
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      {s.date} {s.note ? `• ${s.note}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-bold text-income tabular-nums">
                      {displayMoney(s.amount, trip.homeCurrency)}
                    </span>
                    <button
                      type="button"
                      onClick={() => void onDeleteSettlement(s.id)}
                      aria-label="Hapus riwayat pelunasan"
                      className="rounded-full p-1 text-[var(--text-secondary)] hover:bg-expense/15 hover:text-expense"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
