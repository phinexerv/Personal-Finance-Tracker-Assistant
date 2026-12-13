'use client';

import React, { useEffect, useState } from 'react';
import { formatCurrency, type IndonesianInstitution } from '@fintrack/shared';
import { apiClient } from '@/lib/api';
import { useAppContext } from '@/components/providers';
import { Button, Card, EmptyState } from '@/components/ui/primitives';
import {
  InstitutionPicker,
  type WalletAccountType,
} from '@/components/wallets/institution-picker';

interface WalletItem {
  id: string;
  name: string;
  type: string;
  currency: string;
  currentBalance: string;
  institutionName?: string | null;
  color: string;
}

const ACCOUNT_TYPE_LABELS: Record<string, string> = {
  CASH: 'Tunai',
  BANK: 'Rekening Bank',
  EWALLET: 'E-Wallet',
  CREDIT_CARD: 'Kartu Kredit',
  SAVINGS: 'Tabungan',
  INVESTMENT: 'Investasi',
};

const DEFAULT_TYPE_COLOR: Record<WalletAccountType, string> = {
  CASH: '#10B981',
  BANK: '#00529C',
  EWALLET: '#00D8FF',
  CREDIT_CARD: '#F59E0B',
  SAVINGS: '#6366F1',
  INVESTMENT: '#8B5CF6',
};

const DEFAULT_TYPE_ICON: Record<WalletAccountType, string> = {
  CASH: 'banknote',
  BANK: 'landmark',
  EWALLET: 'smartphone',
  CREDIT_CARD: 'credit-card',
  SAVINGS: 'piggy-bank',
  INVESTMENT: 'trending-up',
};

export default function WalletsPage() {
  const { toast, refreshTick, triggerRefresh } = useAppContext();
  const [wallets, setWallets] = useState<WalletItem[]>([]);
  const [selectedInstitution, setSelectedInstitution] = useState<IndonesianInstitution | null>(
    null,
  );
  const [name, setName] = useState('');
  const [type, setType] = useState<WalletAccountType>('BANK');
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

  function handleSelectInstitution(inst: IndonesianInstitution | null) {
    const prevName = selectedInstitution?.name;
    setSelectedInstitution(inst);

    if (!inst) {
      if (prevName && name === prevName) {
        setName('');
      }
      return;
    }

    // Auto-fill wallet name if empty or still matching previous institution selection
    if (!name.trim() || (prevName && name === prevName)) {
      setName(inst.name);
    }

    // Auto-sync wallet type so selecting BRI never stays stuck on E-Wallet (and vice versa)
    if (inst.type === 'EWALLET') {
      setType('EWALLET');
    } else if (inst.type === 'BANK' && type !== 'CREDIT_CARD' && type !== 'SAVINGS') {
      setType('BANK');
    }
  }

  function handleTypeChange(nextType: WalletAccountType) {
    setType(nextType);
    if (nextType === 'CASH' || nextType === 'INVESTMENT') {
      if (selectedInstitution && name === selectedInstitution.name) {
        setName('');
      }
      setSelectedInstitution(null);
    } else if (
      selectedInstitution &&
      ((nextType === 'EWALLET' && selectedInstitution.type !== 'EWALLET') ||
        ((nextType === 'BANK' || nextType === 'CREDIT_CARD' || nextType === 'SAVINGS') &&
          selectedInstitution.type !== 'BANK'))
    ) {
      if (name === selectedInstitution.name) {
        setName('');
      }
      setSelectedInstitution(null);
    }
  }

  async function handleAddWallet(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiClient.createAccount({
        name: name.trim(),
        type,
        currency: 'IDR',
        initialBalance,
        institutionName: selectedInstitution?.name,
        color: selectedInstitution?.color ?? DEFAULT_TYPE_COLOR[type],
        icon: selectedInstitution?.icon ?? DEFAULT_TYPE_ICON[type],
        includeInNetWorth: true,
      });
      toast('Dompet baru berhasil ditambahkan', 'success');
      setSelectedInstitution(null);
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
      <h1 className="p3-title text-2xl sm:text-3xl">Dompet & Rekening</h1>

      {wallets.length === 0 ? (
        <EmptyState title="Belum ada dompet" description="Tambahkan rekening bank, e-wallet, atau kas Anda." />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {wallets.map((w) => (
            <Card key={w.id} className="ios-wallet-card">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-12 -right-12 h-36 w-36 rounded-full opacity-25 blur-2xl"
                style={{ backgroundColor: w.color }}
              />
              <div className="relative flex items-center justify-between">
                <span className="ios-glass-pill inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-primary)]">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: w.color }} />
                  {ACCOUNT_TYPE_LABELS[w.type] ?? w.type}
                </span>
                <span
                  className="h-3 w-3 rounded-full ring-2 ring-white/40 shadow-sm"
                  style={{ backgroundColor: w.color }}
                />
              </div>
              <h2 className="relative mt-3 text-lg font-bold tracking-tight">{w.name}</h2>
              {w.institutionName && w.institutionName.toLowerCase() !== w.name.toLowerCase() && (
                <p className="relative text-xs text-[var(--text-secondary)]">{w.institutionName}</p>
              )}
              <p className="relative mt-3 text-2xl font-bold tabular-nums tracking-tight">
                {formatCurrency(w.currentBalance, w.currency)}
              </p>
            </Card>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="relative z-20">
          <h2 className="p3-title text-base">Tambah Dompet Baru</h2>
          <form onSubmit={handleAddWallet} className="mt-4 space-y-3">
            {type !== 'CASH' && (
              <InstitutionPicker
                walletType={type}
                selected={selectedInstitution}
                onSelect={handleSelectInstitution}
              />
            )}
            <input
              type="text"
              required
              placeholder={
                type === 'CASH'
                  ? 'Nama dompet tunai (mis. Dompet Utama, Kas Kecil)'
                  : 'Nama dompet / label (mis. BCA Utama, GoPay Harian)'
              }
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-2xl border border-border bg-background px-3.5 py-2.5 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={type}
                onChange={(e) => handleTypeChange(e.target.value as WalletAccountType)}
                className="rounded-2xl border border-border bg-background px-3.5 py-2.5 text-sm"
              >
                <option value="BANK">Rekening Bank</option>
                <option value="EWALLET">E-Wallet</option>
                <option value="CASH">Tunai</option>
                <option value="CREDIT_CARD">Kartu Kredit</option>
                <option value="SAVINGS">Tabungan</option>
                <option value="INVESTMENT">Investasi</option>
              </select>
              <input
                type="number"
                min="0"
                placeholder="Saldo awal"
                value={initialBalance}
                onChange={(e) => setInitialBalance(e.target.value)}
                className="rounded-2xl border border-border bg-background px-3.5 py-2.5 text-sm tabular-nums"
              />
            </div>
            <Button type="submit">Simpan Dompet</Button>
          </form>
        </Card>

        <Card className="relative z-10">
          <h2 className="p3-title text-base">Transfer Antar Dompet</h2>
          <form onSubmit={handleTransfer} className="mt-4 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <select
                value={fromId}
                onChange={(e) => setFromId(e.target.value)}
                className="rounded-2xl border border-border bg-background px-3.5 py-2.5 text-sm"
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
                className="rounded-2xl border border-border bg-background px-3.5 py-2.5 text-sm"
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
              className="w-full rounded-2xl border border-border bg-background px-3.5 py-2.5 text-sm tabular-nums"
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
