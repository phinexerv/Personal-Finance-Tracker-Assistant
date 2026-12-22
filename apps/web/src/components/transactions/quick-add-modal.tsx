'use client';

import React, { useEffect, useState } from 'react';
import { ScanLine, Sparkles, X } from 'lucide-react';
import { apiClient } from '@/lib/api';
import { useAppContext } from '@/components/providers';
import { Button } from '@/components/ui/primitives';
import { CurrencyInput } from '@/components/ui/currency-input';
import { ReceiptScannerModal } from '@/components/receipts/receipt-scanner-modal';

interface AccountOption {
  id: string;
  name: string;
  currency: string;
}

interface CategoryOption {
  id: string;
  name: string;
  type: 'INCOME' | 'EXPENSE';
  color: string;
}

/**
 * Modal Input Cepat <= 3 Ketukan:
 * 1) Isi nominal (atau pilih preset cepat)
 * 2) Pilih chip kategori
 * 3) Tekan Simpan (dompet pertama & tanggal hari ini terisi otomatis)
 */
export function QuickAddTransactionModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { toast, triggerRefresh } = useAppContext();
  const [type, setType] = useState<'EXPENSE' | 'INCOME'>('EXPENSE');
  const [amount, setAmount] = useState('');
  const [accountId, setAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [merchant, setMerchant] = useState('');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [accounts, setAccounts] = useState<AccountOption[]>([]);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [saving, setSaving] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    Promise.all([apiClient.getAccounts(), apiClient.getCategories()])
      .then(([accRes, catRes]) => {
        const accs = accRes.accounts as unknown as AccountOption[];
        const cats = catRes as unknown as CategoryOption[];
        setAccounts(accs);
        setCategories(cats);
        if (accs[0] && !accountId) setAccountId(accs[0].id);
        const firstCat = cats.find((c) => c.type === type);
        if (firstCat) setCategoryId(firstCat.id);
      })
      .catch(() => undefined);
  }, [open, type]);

  if (!open && !scannerOpen) return null;

  if (scannerOpen) {
    return (
      <ReceiptScannerModal
        open={scannerOpen}
        onClose={() => {
          setScannerOpen(false);
          onClose();
        }}
      />
    );
  }

  const filteredCategories = categories.filter((c) => c.type === type);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!amount || !accountId || !categoryId) {
      toast('Nominal, dompet, dan kategori wajib dipilih', 'error');
      return;
    }
    setSaving(true);
    try {
      await apiClient.createTransaction({
        accountId,
        categoryId,
        type,
        amount,
        currency: 'IDR',
        exchangeRate: '1',
        date: new Date(`${date}T12:00:00Z`),
        merchant: merchant || undefined,
        note: note || undefined,
      });
      toast('Transaksi berhasil disimpan', 'success');
      setAmount('');
      setMerchant('');
      setNote('');
      triggerRefresh();
      onClose();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal menyimpan transaksi', 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-md p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Tambah Transaksi Cepat"
    >
      <div className="ios-glass-strong ios-glass-card w-full max-w-md rounded-t-[30px] sm:rounded-[28px] p-5 relative overflow-hidden">
        {/* iOS Sheet Grab Handle on mobile */}
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/30 sm:hidden" />

        <div className="flex items-center justify-between gap-2">
          <h2 className="ios-title text-lg">Tambah Transaksi</h2>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#2528D0] to-[#7C3AED] px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:opacity-90 active:scale-95 transition-all"
            >
              <ScanLine className="h-3.5 w-3.5" />
              <span>Scan Nota AI</span>
              <Sparkles className="h-3 w-3 opacity-85" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup modal"
              className="ios-glass-pill rounded-full p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {/* iOS Segmented Control */}
          <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-black/10 dark:bg-white/10 p-1 border border-[var(--border)]">
            {(['EXPENSE', 'INCOME'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setType(t);
                  const match = categories.find((c) => c.type === t);
                  if (match) setCategoryId(match.id);
                }}
                className={`rounded-xl py-2 text-sm font-semibold transition-all ${
                  type === t
                    ? t === 'EXPENSE'
                      ? 'bg-gradient-to-b from-[#FF5E57] to-[#FF3B30] text-white shadow-ios-crimson'
                      : 'bg-gradient-to-b from-[#34D399] to-[#22C55E] text-white shadow-[0_8px_20px_-6px_rgba(48,209,88,0.55)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {t === 'EXPENSE' ? 'Pengeluaran' : 'Pemasukan'}
              </button>
            ))}
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)]">
              Nominal (IDR)
            </label>
            <CurrencyInput
              required
              autoFocus
              currency="IDR"
              placeholder="35.000"
              value={amount}
              onValueChange={(canonical) => setAmount(canonical)}
              className="mt-1.5"
              inputClassName="text-xl font-bold"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {['15000', '25000', '50000', '100000'].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setAmount(preset)}
                  className="ios-glass-pill rounded-full px-3 py-1 text-xs font-medium text-[var(--text-primary)] hover:border-primary/60 transition-all"
                >
                  Rp. {Number(preset).toLocaleString('id-ID')}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)]">
              Kategori Cepat
            </label>
            <div className="mt-1.5 flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
              {filteredCategories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategoryId(cat.id)}
                  className={`rounded-full border px-3 py-1 text-xs font-semibold transition-all ${
                    categoryId === cat.id
                      ? 'border-white/40 bg-primary text-white shadow-ios-glow'
                      : 'ios-glass-pill text-[var(--text-primary)] hover:border-primary/50'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)]">
                Dompet
              </label>
              <select
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-border px-2.5 py-2 text-sm"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.currency})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)]">
                Tanggal
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1 w-full rounded-xl border border-border px-2.5 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              placeholder="Merchant (opsional)"
              value={merchant}
              onChange={(e) => setMerchant(e.target.value)}
              className="w-full rounded-xl border border-border px-3 py-2 text-sm"
            />
            <input
              type="text"
              placeholder="Catatan (opsional)"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full rounded-xl border border-border px-3 py-2 text-sm"
            />
          </div>

          <Button type="submit" disabled={saving} className="w-full" size="lg">
            {saving ? 'Menyimpan...' : 'Simpan Transaksi'}
          </Button>
        </form>
      </div>
    </div>
  );
}
