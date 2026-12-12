'use client';

import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { apiClient } from '@/lib/api';
import { useAppContext } from '@/components/providers';
import { Button } from '@/components/ui/primitives';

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

  if (!open) return null;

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
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Tambah Transaksi Cepat"
    >
      <div className="w-full max-w-md rounded-t-2xl sm:rounded-2xl border border-border bg-surface p-5 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">Tambah Transaksi</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="rounded-lg p-1.5 hover:bg-surface-muted"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-2 rounded-lg bg-surface-muted p-1">
            {(['EXPENSE', 'INCOME'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setType(t);
                  const match = categories.find((c) => c.type === t);
                  if (match) setCategoryId(match.id);
                }}
                className={`rounded-md py-2 text-sm font-semibold transition-colors ${
                  type === t
                    ? t === 'EXPENSE'
                      ? 'bg-red-600 text-white'
                      : 'bg-emerald-600 text-white'
                    : 'text-[var(--text-secondary)]'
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
            <input
              type="number"
              min="1"
              step="1"
              required
              autoFocus
              placeholder="35000"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-xl font-bold tabular-nums focus:border-primary focus:outline-none"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {['15000', '25000', '50000', '100000'].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setAmount(preset)}
                  className="rounded-full border border-border px-2.5 py-0.5 text-xs hover:bg-surface-muted"
                >
                  Rp {Number(preset).toLocaleString('id-ID')}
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
                  className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                    categoryId === cat.id
                      ? 'border-primary bg-primary text-primary-foreground'
                      : 'border-border bg-background hover:bg-surface-muted'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)]">Dompet</label>
              <select
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-border bg-background px-2.5 py-2 text-sm"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.currency})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)]">Tanggal</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-border bg-background px-2.5 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              placeholder="Merchant (opsional)"
              value={merchant}
              onChange={(e) => setMerchant(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
            />
            <input
              type="text"
              placeholder="Catatan (opsional)"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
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
