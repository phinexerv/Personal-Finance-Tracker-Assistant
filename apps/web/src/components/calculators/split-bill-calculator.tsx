'use client';

import React, { useMemo, useState } from 'react';
import { Check, Copy, Plus, Receipt, Trash2, Users } from 'lucide-react';
import { calculateSplitBill, formatRp, type SplitBillPerson } from '@/lib/calculators-math';
import { useAppContext } from '@/components/providers';
import { Button, Card } from '@/components/ui/primitives';

export function SplitBillCalculator() {
  const { toast } = useAppContext();
  const [title, setTitle] = useState('Makan Malam Bareng');
  const [mode, setMode] = useState<'itemized' | 'equal'>('itemized');
  const [equalSubtotal, setEqualSubtotal] = useState(450000);
  const [peopleCount, setPeopleCount] = useState(4);
  const [servicePercent, setServicePercent] = useState(5);
  const [taxPercent, setTaxPercent] = useState(10);
  const [discountAmount, setDiscountAmount] = useState(0);
  const [taxAfterService, setTaxAfterService] = useState(true);
  const [copied, setCopied] = useState(false);

  const [people, setPeople] = useState<SplitBillPerson[]>([
    { id: '1', name: 'Budi', subtotal: 125000 },
    { id: '2', name: 'Sinta', subtotal: 98000 },
    { id: '3', name: 'Raka', subtotal: 142000 },
  ]);

  const result = useMemo(
    () =>
      calculateSplitBill({
        title,
        mode,
        equalSubtotal,
        peopleCount,
        people,
        servicePercent,
        taxPercent,
        discountAmount,
        taxAfterService,
      }),
    [title, mode, equalSubtotal, peopleCount, people, servicePercent, taxPercent, discountAmount, taxAfterService],
  );

  function addPerson() {
    setPeople((prev) => [
      ...prev,
      { id: `${Date.now()}`, name: `Teman ${prev.length + 1}`, subtotal: 75000 },
    ]);
  }

  function updatePerson(id: string, patch: Partial<SplitBillPerson>) {
    setPeople((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  }

  function removePerson(id: string) {
    setPeople((prev) => (prev.length > 1 ? prev.filter((p) => p.id !== id) : prev));
  }

  async function copyWhatsApp() {
    try {
      await navigator.clipboard.writeText(result.whatsappText);
      setCopied(true);
      toast('Rincian split bill disalin! Siap paste ke WhatsApp.', 'success');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast('Gagal menyalin ke clipboard', 'error');
    }
  }

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
      <Card className="lg:col-span-7 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="ios-title text-lg">Detail Tagihan Resto</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Hitung pajak PB1, service charge, dan diskon secara proporsional.
            </p>
          </div>
          <div className="ios-glass-pill inline-flex rounded-full p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setMode('itemized')}
              className={`rounded-full px-3.5 py-1.5 transition-all ${
                mode === 'itemized'
                  ? 'bg-[#0B0D14] dark:bg-gradient-to-r dark:from-[#2528D0] dark:to-[#7C3AED] text-white shadow-sm'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              Per Menu
            </button>
            <button
              type="button"
              onClick={() => setMode('equal')}
              className={`rounded-full px-3.5 py-1.5 transition-all ${
                mode === 'equal'
                  ? 'bg-[#0B0D14] dark:bg-gradient-to-r dark:from-[#2528D0] dark:to-[#7C3AED] text-white shadow-sm'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              Bagi Rata
            </button>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[var(--text-secondary)]">
            Nama Acara / Resto
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Mis. Makan Siang Tim"
            className="mt-1.5 w-full border border-border px-3.5 py-2.5 text-sm"
          />
        </div>

        {mode === 'equal' ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                Total Subtotal Sebelum Pajak (Rp)
              </label>
              <input
                type="number"
                min={0}
                step={1000}
                value={equalSubtotal}
                onChange={(e) => setEqualSubtotal(Number(e.target.value))}
                className="mt-1.5 w-full border border-border px-3.5 py-2.5 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--text-secondary)]">
                Jumlah Orang
              </label>
              <div className="mt-1.5 flex items-center gap-2">
                <Users className="h-4 w-4 text-[var(--text-secondary)] shrink-0" />
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={peopleCount}
                  onChange={(e) => setPeopleCount(Number(e.target.value))}
                  className="w-full border border-border px-3.5 py-2.5 text-sm tabular-nums"
                />
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--text-secondary)]">
                Daftar Pesanan Per Orang ({people.length})
              </span>
              <Button type="button" variant="secondary" size="sm" onClick={addPerson}>
                <Plus className="h-3.5 w-3.5" />
                Tambah Orang
              </Button>
            </div>
            <div className="space-y-2.5">
              {people.map((person) => (
                <div
                  key={person.id}
                  className="grid grid-cols-12 items-center gap-2 rounded-2xl bg-surface-muted/45 p-2.5 border border-[var(--hairline)]"
                >
                  <input
                    type="text"
                    value={person.name}
                    onChange={(e) => updatePerson(person.id, { name: e.target.value })}
                    placeholder="Nama"
                    className="col-span-5 border border-border px-3 py-2 text-sm"
                  />
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    value={person.subtotal}
                    onChange={(e) => updatePerson(person.id, { subtotal: Number(e.target.value) })}
                    placeholder="Subtotal (Rp)"
                    className="col-span-6 border border-border px-3 py-2 text-sm tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => removePerson(person.id)}
                    aria-label="Hapus orang"
                    className="col-span-1 flex h-9 items-center justify-center rounded-xl text-[var(--text-secondary)] hover:bg-expense/15 hover:text-expense transition-colors"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 pt-1">
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)]">
              Service Charge (%)
            </label>
            <input
              type="number"
              min={0}
              max={30}
              step={0.5}
              value={servicePercent}
              onChange={(e) => setServicePercent(Number(e.target.value))}
              className="mt-1.5 w-full border border-border px-3.5 py-2.5 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)]">
              Pajak Resto PB1 (%)
            </label>
            <input
              type="number"
              min={0}
              max={30}
              step={0.5}
              value={taxPercent}
              onChange={(e) => setTaxPercent(Number(e.target.value))}
              className="mt-1.5 w-full border border-border px-3.5 py-2.5 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[var(--text-secondary)]">
              Diskon / Voucher (Rp)
            </label>
            <input
              type="number"
              min={0}
              step={5000}
              value={discountAmount}
              onChange={(e) => setDiscountAmount(Number(e.target.value))}
              className="mt-1.5 w-full border border-border px-3.5 py-2.5 text-sm tabular-nums"
            />
          </div>
        </div>

        <label className="inline-flex items-center gap-2.5 text-xs text-[var(--text-secondary)] cursor-pointer select-none">
          <input
            type="checkbox"
            checked={taxAfterService}
            onChange={(e) => setTaxAfterService(e.target.checked)}
            className="h-4 w-4 rounded accent-[#2528D0]"
          />
          Pajak PB1 dihitung setelah service charge (standar mayoritas resto di Indonesia)
        </label>
      </Card>

      <div className="lg:col-span-5 space-y-5">
        <Card className="ios-indigo-glass text-white space-y-4">
          <div className="relative z-10 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-white/75">
              Total Tagihan
            </span>
            <Receipt className="h-4 w-4 text-white/80" />
          </div>
          <p className="relative z-10 text-3xl font-bold tabular-nums tracking-tight">
            {formatRp(result.grandTotal)}
          </p>
          <div className="relative z-10 grid grid-cols-2 gap-2.5 border-t border-white/15 pt-3 text-xs tabular-nums">
            <div>
              <span className="text-white/70">Subtotal</span>
              <p className="font-semibold">{formatRp(result.subtotal)}</p>
            </div>
            <div>
              <span className="text-white/70">Service ({servicePercent}%)</span>
              <p className="font-semibold">{formatRp(result.serviceAmount)}</p>
            </div>
            <div>
              <span className="text-white/70">Pajak PB1 ({taxPercent}%)</span>
              <p className="font-semibold">{formatRp(result.taxAmount)}</p>
            </div>
            <div>
              <span className="text-white/70">Diskon</span>
              <p className="font-semibold">-{formatRp(result.discountAmount)}</p>
            </div>
          </div>
        </Card>

        <Card className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="ios-title text-base">Rincian Bayar Per Orang</h3>
            <Button type="button" size="sm" variant="indigo" onClick={copyWhatsApp}>
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Tersalin' : 'Salin ke WhatsApp'}
            </Button>
          </div>

          <div className="space-y-2.5">
            {result.breakdown.map((row) => (
              <div
                key={row.id}
                className="flex items-center justify-between gap-3 rounded-2xl bg-surface-muted/50 px-3.5 py-2.5 border border-[var(--hairline)]"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{row.name}</p>
                  <p className="text-[11px] text-[var(--text-secondary)] tabular-nums">
                    Menu {formatRp(row.subtotal)} + Pajak &amp; Service{' '}
                    {formatRp(row.serviceShare + row.taxShare)}
                  </p>
                </div>
                <p className="shrink-0 text-sm font-bold text-primary tabular-nums">
                  {formatRp(row.total)}
                </p>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
