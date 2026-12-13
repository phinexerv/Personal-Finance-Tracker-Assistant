'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { formatCurrency } from '@fintrack/shared';
import { apiClient } from '@/lib/api';
import { isSubscriptionBillNote } from '@/lib/subscriptions-catalog';
import { useAppContext } from '@/components/providers';
import { Button, Card, EmptyState } from '@/components/ui/primitives';

interface BillItem {
  id: string;
  name: string;
  amount: string;
  currency: string;
  dueDate: string;
  status: 'UPCOMING' | 'PAID' | 'OVERDUE' | 'SKIPPED';
  isRecurring: boolean;
  note?: string | null;
}

export default function BillsPage() {
  const { toast, refreshTick, triggerRefresh } = useAppContext();
  const [bills, setBills] = useState<BillItem[]>([]);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [dueDate, setDueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [isRecurring, setIsRecurring] = useState(true);

  useEffect(() => {
    apiClient
      .getBills()
      .then((res) => {
        const all = res as unknown as BillItem[];
        setBills(all.filter((b) => !isSubscriptionBillNote(b.note)));
      })
      .catch(() => undefined);
  }, [refreshTick]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiClient.createBill({
        name,
        amount,
        currency: 'IDR',
        dueDate: new Date(`${dueDate}T00:00:00Z`),
        isRecurring,
        frequency: isRecurring ? 'MONTHLY' : undefined,
        reminderDaysBefore: 3,
      });
      toast('Tagihan berhasil ditambahkan', 'success');
      setName('');
      setAmount('');
      triggerRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal menambah tagihan', 'error');
    }
  }

  async function handlePay(id: string) {
    try {
      await apiClient.payBill(id);
      toast('Tagihan ditandai lunas!', 'success');
      triggerRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal melunasi tagihan', 'error');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="ios-title text-2xl sm:text-3xl">Tagihan &amp; Pengingat</h1>
        <Link
          href="/subscriptions"
          className="ios-glass-pill rounded-full px-3.5 py-1.5 text-xs font-semibold text-primary hover:border-primary/45"
        >
          Langganan Aplikasi &amp; Software →
        </Link>
      </div>

      <Card>
        <h2 className="p3-title text-base">Tambah Tagihan Rutin</h2>
        <form onSubmit={handleCreate} className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-4">
          <input
            type="text"
            required
            placeholder="Nama tagihan (Listrik, WiFi)"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
          />
          <input
            type="number"
            required
            min="1"
            placeholder="Nominal (IDR)"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="rounded-lg border border-border bg-background px-3 py-2 text-sm tabular-nums"
          />
          <input
            type="date"
            required
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
          />
          <div className="flex items-center justify-between gap-2">
            <label className="flex items-center gap-1.5 text-xs">
              <input
                type="checkbox"
                checked={isRecurring}
                onChange={(e) => setIsRecurring(e.target.checked)}
              />
              Bulanan
            </label>
            <Button type="submit">Simpan</Button>
          </div>
        </form>
      </Card>

      {bills.length === 0 ? (
        <EmptyState title="Belum ada tagihan" description="Catat tagihan rutin agar tidak telat bayar." />
      ) : (
        <div className="space-y-3">
          {bills.map((b) => (
            <Card key={b.id} className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-semibold">{b.name}</p>
                <p className="text-xs text-[var(--text-secondary)]">
                  Jatuh tempo: {b.dueDate.slice(0, 10)} {b.isRecurring ? '• Rutin Bulanan' : ''}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-bold tabular-nums">{formatCurrency(b.amount, b.currency)}</span>
                {b.status !== 'PAID' ? (
                  <Button size="sm" onClick={() => handlePay(b.id)}>
                    Tandai Lunas
                  </Button>
                ) : (
                  <span className="rounded-full border border-income/40 bg-income/15 px-2.5 py-0.5 text-xs font-bold text-income">
                    Lunas
                  </span>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
