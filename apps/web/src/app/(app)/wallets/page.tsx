'use client';

import React, { useEffect, useState } from 'react';
import { formatCurrency } from '@fintrack/shared';
import { apiClient } from '@/lib/api';
import { useAppContext } from '@/components/providers';
import { Button, Card, EmptyState } from '@/components/ui/primitives';

interface WalletItem {
  id: string;
  name: string;
  type: string;
  currency: string;
  currentBalance: string;
  color: string;
}

export default function WalletsPage() {
  const { toast, refreshTick, triggerRefresh } = useAppContext();
  const [wallets, setWallets] = useState<WalletItem[]>([]);
  const [name, setName] = useState('');
  const [type, setType] = useState<'CASH' | 'BANK' | 'EWALLET' | 'CREDIT_CARD'>('EWALLET');
  const [initialBalance, setInitialBalance] = useState('0');
  const [fromId, setFromId] = useState('');
  const [toId, setToId] = useState('');
  const [transferAmount, setTransferAmount] = useState('');

  useEffect(() => {
    apiClient
      .getAccounts()
      .then((res) => {
        const list = res.accounts as unknown as WalletItem[];
        setWallets(list);
        if (list.length >= 2 && !fromId) {
          setFromId(list[0].id);
          setToId(list[1].id);
        }
      })
      .catch(() => undefined);
  }, [refreshTick]);

  async function handleAddWallet(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiClient.createAccount({
        name,
        type,
        currency: 'IDR',
        initialBalance,
        color: '#0F766E',
        icon: 'wallet',
        includeInNetWorth: true,
      });
      toast('Dompet baru berhasil ditambahkan', 'success');
      setName('');
      setInitialBalance('0');
      triggerRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal menambah dompet', 'error');
    }
  }

  async function handleTransfer(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiClient.createTransfer({
        fromAccountId: fromId,
        toAccountId: toId,
        amount: transferAmount,
        feeAmount: '0',
        exchangeRate: '1',
        date: new Date(),
      });
      toast('Transfer antar dompet berhasil', 'success');
      setTransferAmount('');
      triggerRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Transfer gagal', 'error');
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Dompet & Rekening</h1>

      {wallets.length === 0 ? (
        <EmptyState title="Belum ada dompet" description="Tambahkan rekening bank, e-wallet, atau kas Anda." />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {wallets.map((w) => (
            <Card key={w.id}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                  {w.type}
                </span>
                <span className="h-3 w-3 rounded-full" style={{ backgroundColor: w.color }} />
              </div>
              <h2 className="mt-1 text-lg font-bold">{w.name}</h2>
              <p className="mt-3 text-2xl font-bold tabular-nums">
                {formatCurrency(w.currentBalance, w.currency)}
              </p>
            </Card>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="text-base font-semibold">Tambah Dompet Baru</h2>
          <form onSubmit={handleAddWallet} className="mt-4 space-y-3">
            <input
              type="text"
              required
              placeholder="Nama dompet (mis. GoPay, BCA)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={type}
                onChange={(e) => setType(e.target.value as typeof type)}
                className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
              >
                <option value="CASH">Tunai</option>
                <option value="BANK">Rekening Bank</option>
                <option value="EWALLET">E-Wallet</option>
                <option value="CREDIT_CARD">Kartu Kredit</option>
              </select>
              <input
                type="number"
                min="0"
                placeholder="Saldo awal"
                value={initialBalance}
                onChange={(e) => setInitialBalance(e.target.value)}
                className="rounded-lg border border-border bg-background px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <Button type="submit">Simpan Dompet</Button>
          </form>
        </Card>

        <Card>
          <h2 className="text-base font-semibold">Transfer Antar Dompet</h2>
          <form onSubmit={handleTransfer} className="mt-4 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <select
                value={fromId}
                onChange={(e) => setFromId(e.target.value)}
                className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
              >
                {wallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    Dari: {w.name}
                  </option>
                ))}
              </select>
              <select
                value={toId}
                onChange={(e) => setToId(e.target.value)}
                className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
              >
                {wallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    Ke: {w.name}
                  </option>
                ))}
              </select>
            </div>
            <input
              type="number"
              required
              min="1"
              placeholder="Nominal transfer (IDR)"
              value={transferAmount}
              onChange={(e) => setTransferAmount(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm tabular-nums"
            />
            <Button type="submit" disabled={wallets.length < 2}>
              Kirim Transfer
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
