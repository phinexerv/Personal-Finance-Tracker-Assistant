'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Banknote, Check, CreditCard, Landmark, Pencil, Plus, Smartphone, Trash2, X } from 'lucide-react';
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
  BANK: '#2528D0',
  EWALLET: '#0EA5E9',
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
  const addFormRef = useRef<HTMLDivElement>(null);
  const [wallets, setWallets] = useState<WalletItem[]>([]);
  const [selectedInstitution, setSelectedInstitution] = useState<IndonesianInstitution | null>(
    null,
  );
  const [name, setName] = useState('');
  const [type, setType] = useState<WalletAccountType>('BANK');
  const [initialBalance, setInitialBalance] = useState('0');
  const [saving, setSaving] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [editingBalanceId, setEditingBalanceId] = useState<string | null>(null);
  const [editBalanceValue, setEditBalanceValue] = useState('');
  const [updatingBalanceId, setUpdatingBalanceId] = useState<string | null>(null);

  const [fromId, setFromId] = useState('');
  const [toId, setToId] = useState('');
  const [transferAmount, setTransferAmount] = useState('');

  useEffect(() => {
    apiClient
      .getAccounts()
      .then((res) => {
        const list = res.accounts as unknown as WalletItem[];
        setWallets(list);
        if (list.length >= 2) {
          setFromId((prev) => (list.some((w) => w.id === prev) ? prev : list[0].id));
          setToId((prev) =>
            list.some((w) => w.id === prev && prev !== list[0].id) ? prev : list[1].id,
          );
        } else if (list.length === 1) {
          setFromId(list[0].id);
          setToId('');
        } else {
          setFromId('');
          setToId('');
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

    if (!name.trim() || (prevName && name === prevName)) {
      setName(inst.name);
    }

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

  function jumpToAddType(targetType: WalletAccountType) {
    handleTypeChange(targetType);
    addFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  async function handleAddWallet(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      toast('Nama dompet atau rekening wajib diisi', 'error');
      return;
    }
    setSaving(true);
    try {
      await apiClient.createAccount({
        name: name.trim(),
        type,
        currency: 'IDR',
        initialBalance: initialBalance || '0',
        institutionName: selectedInstitution?.name,
        color: selectedInstitution?.color ?? DEFAULT_TYPE_COLOR[type],
        icon: selectedInstitution?.icon ?? DEFAULT_TYPE_ICON[type],
        includeInNetWorth: true,
      });
      toast(
        type === 'EWALLET'
          ? 'E-Wallet baru berhasil ditambahkan'
          : type === 'BANK'
            ? 'Rekening bank baru berhasil ditambahkan'
            : 'Dompet baru berhasil ditambahkan',
        'success',
      );
      setSelectedInstitution(null);
      setName('');
      setInitialBalance('0');
      triggerRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal menambah dompet', 'error');
    } finally {
      setSaving(false);
    }
  }

  function openEditBalance(wallet: WalletItem) {
    setConfirmDeleteId(null);
    if (editingBalanceId === wallet.id) {
      setEditingBalanceId(null);
      return;
    }
    const num = Number(wallet.currentBalance || 0);
    setEditBalanceValue(Number.isInteger(num) ? String(num) : String(num));
    setEditingBalanceId(wallet.id);
  }

  async function handleSaveBalance(e: React.FormEvent, wallet: WalletItem) {
    e.preventDefault();
    const cleaned = editBalanceValue.trim();
    if (cleaned === '' || Number.isNaN(Number(cleaned)) || Number(cleaned) < 0) {
      toast('Nominal saldo harus berupa angka 0 atau lebih', 'error');
      return;
    }
    setUpdatingBalanceId(wallet.id);
    try {
      const updated = (await apiClient.updateAccount(wallet.id, {
        currentBalance: cleaned,
      })) as unknown as WalletItem;
      setWallets((prev) =>
        prev.map((item) =>
          item.id === wallet.id
            ? { ...item, currentBalance: updated.currentBalance ?? cleaned }
            : item,
        ),
      );
      setEditingBalanceId(null);
      toast(`Saldo "${wallet.name}" berhasil diperbarui`, 'success');
      triggerRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal mengubah saldo', 'error');
    } finally {
      setUpdatingBalanceId(null);
    }
  }

  async function handleDeleteWallet(wallet: WalletItem) {
    setDeletingId(wallet.id);
    try {
      await apiClient.deleteAccount(wallet.id);
      setWallets((prev) => prev.filter((item) => item.id !== wallet.id));
      setConfirmDeleteId(null);
      toast(`"${wallet.name}" berhasil dihapus`, 'success');
      triggerRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal menghapus dompet', 'error');
    } finally {
      setDeletingId(null);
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
      {/* Page Header with Quick Add Shortcuts */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="ios-title text-2xl sm:text-3xl">Dompet & Rekening</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Kelola rekening bank, e-wallet, dan dompet tunai Anda
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => jumpToAddType('EWALLET')}
          >
            <Plus className="h-3.5 w-3.5" />
            Tambah E-Wallet
          </Button>
          <Button type="button" size="sm" onClick={() => jumpToAddType('BANK')}>
            <Plus className="h-3.5 w-3.5" />
            Tambah Bank
          </Button>
        </div>
      </div>

      {/* Wallet Cards Grid with Delete Action */}
      {wallets.length === 0 ? (
        <EmptyState
          title="Belum ada dompet atau rekening"
          description="Tambahkan rekening bank, e-wallet, atau kas Anda menggunakan formulir di bawah."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {wallets.map((w) => {
            const isConfirming = confirmDeleteId === w.id;
            const isDeleting = deletingId === w.id;
            const isEditingBalance = editingBalanceId === w.id;
            const isUpdatingBalance = updatingBalanceId === w.id;
            const parsedEditNum = Number(editBalanceValue);
            const editDiff =
              isEditingBalance && editBalanceValue.trim() !== '' && !Number.isNaN(parsedEditNum)
                ? parsedEditNum - Number(w.currentBalance || 0)
                : 0;

            return (
              <Card key={w.id} className="ios-wallet-card flex flex-col justify-between">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-12 -right-12 h-36 w-36 rounded-full opacity-25 blur-2xl"
                  style={{ backgroundColor: w.color }}
                />

                <div>
                  <div className="relative flex items-center justify-between gap-2">
                    <span className="ios-glass-pill inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-primary)]">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: w.color }}
                      />
                      {ACCOUNT_TYPE_LABELS[w.type] ?? w.type}
                    </span>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditBalance(w)}
                        aria-label={`Ubah saldo ${w.name}`}
                        title={`Ubah saldo ${w.name}`}
                        className={`ios-glass-pill flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
                          isEditingBalance
                            ? 'border-primary/60 text-primary'
                            : 'text-[var(--text-secondary)] hover:text-primary'
                        }`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingBalanceId(null);
                          setConfirmDeleteId((prev) => (prev === w.id ? null : w.id));
                        }}
                        aria-label={`Hapus ${w.name}`}
                        title={`Hapus ${w.name}`}
                        className={`ios-glass-pill flex h-8 w-8 items-center justify-center rounded-full transition-colors ${
                          isConfirming
                            ? 'border-expense/50 text-expense'
                            : 'text-[var(--text-secondary)] hover:text-expense'
                        }`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <h2 className="relative mt-3 text-lg font-bold tracking-tight">{w.name}</h2>
                  {w.institutionName &&
                    w.institutionName.toLowerCase() !== w.name.toLowerCase() && (
                      <p className="relative text-xs text-[var(--text-secondary)]">
                        {w.institutionName}
                      </p>
                    )}

                  {isEditingBalance ? (
                    <form
                      onSubmit={(e) => handleSaveBalance(e, w)}
                      className="relative mt-3 space-y-2 rounded-2xl border border-primary/30 bg-[var(--input-bg)] p-2.5 backdrop-blur-md"
                    >
                      <label className="block text-[11px] font-semibold text-[var(--text-secondary)]">
                        Saldo Baru ({w.currency})
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        autoFocus
                        required
                        value={editBalanceValue}
                        onChange={(e) => setEditBalanceValue(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') setEditingBalanceId(null);
                        }}
                        className="w-full rounded-xl border border-border px-3 py-1.5 text-base font-bold tabular-nums"
                      />
                      {editBalanceValue.trim() !== '' && !Number.isNaN(parsedEditNum) && parsedEditNum >= 0 && (
                        <div className="flex items-center justify-between text-[11px] tabular-nums">
                          <span className="font-semibold text-[var(--text-primary)]">
                            {formatCurrency(parsedEditNum, w.currency)}
                          </span>
                          {editDiff !== 0 && (
                            <span
                              className={`font-bold ${editDiff > 0 ? 'text-income' : 'text-expense'}`}
                            >
                              {editDiff > 0 ? '+' : ''}
                              {formatCurrency(editDiff, w.currency)}
                            </span>
                          )}
                        </div>
                      )}
                      <div className="flex items-center justify-end gap-1.5 pt-1">
                        <button
                          type="button"
                          disabled={isUpdatingBalance}
                          onClick={() => setEditingBalanceId(null)}
                          className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold text-[var(--text-secondary)] hover:bg-surface-muted"
                        >
                          <X className="h-3 w-3" /> Batal
                        </button>
                        <button
                          type="submit"
                          disabled={isUpdatingBalance}
                          className="inline-flex items-center gap-1 rounded-full bg-[#0B0D14] dark:bg-primary px-3 py-1 text-xs font-semibold text-white shadow-sm hover:opacity-90 disabled:opacity-50"
                        >
                          <Check className="h-3 w-3" />
                          {isUpdatingBalance ? 'Menyimpan...' : 'Simpan'}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openEditBalance(w)}
                      title="Klik untuk mengubah saldo"
                      className="group relative mt-3 flex items-center gap-2 text-left"
                    >
                      <span className="text-2xl font-bold tabular-nums tracking-tight group-hover:text-primary transition-colors">
                        {formatCurrency(w.currentBalance, w.currency)}
                      </span>
                      <Pencil className="h-3.5 w-3.5 text-[var(--text-secondary)] opacity-0 group-hover:opacity-100 transition-opacity" />
                    </button>
                  )}
                </div>

                {isConfirming && (
                  <div className="relative mt-4 flex items-center justify-between gap-2 rounded-2xl border border-expense/35 bg-expense/10 px-3 py-2 text-xs">
                    <span className="font-medium text-[var(--text-primary)]">
                      Hapus <strong>{w.name}</strong>?
                    </span>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={() => setConfirmDeleteId(null)}
                        className="rounded-full px-2.5 py-1 font-semibold text-[var(--text-secondary)] hover:bg-surface-muted"
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={() => handleDeleteWallet(w)}
                        className="rounded-full bg-expense px-3 py-1 font-semibold text-white shadow-sm hover:brightness-110 disabled:opacity-50"
                      >
                        {isDeleting ? 'Menghapus...' : 'Hapus'}
                      </button>
                    </div>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* Add Wallet / Bank / E-Wallet & Transfer Forms */}
      <div ref={addFormRef} className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="relative z-20">
          <h2 className="ios-title text-base">Tambah Rekening Bank / E-Wallet Baru</h2>

          {/* Quick Category Segmented Tabs */}
          <div className="mt-3 grid grid-cols-4 gap-1.5 rounded-2xl bg-surface-muted p-1 border border-[var(--hairline)]">
            {(
              [
                { id: 'BANK', label: 'Bank', icon: Landmark },
                { id: 'EWALLET', label: 'E-Wallet', icon: Smartphone },
                { id: 'CASH', label: 'Tunai', icon: Banknote },
                { id: 'CREDIT_CARD', label: 'Lainnya', icon: CreditCard },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const isTabActive =
                tab.id === 'CREDIT_CARD'
                  ? type === 'CREDIT_CARD' || type === 'SAVINGS' || type === 'INVESTMENT'
                  : type === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleTypeChange(tab.id)}
                  className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition-all ${
                    isTabActive
                      ? 'bg-[#0B0D14] text-white dark:bg-primary shadow-sm'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>

          <form onSubmit={handleAddWallet} className="mt-3.5 space-y-3">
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
                  : type === 'EWALLET'
                    ? 'Nama e-wallet (mis. GoPay Utama, DANA, ShopeePay)'
                    : 'Nama rekening (mis. BCA Utama, BRI Tabungan)'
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
                placeholder="Saldo awal (IDR)"
                value={initialBalance}
                onChange={(e) => setInitialBalance(e.target.value)}
                className="rounded-2xl border border-border bg-background px-3.5 py-2.5 text-sm tabular-nums"
              />
            </div>

            <Button type="submit" disabled={saving}>
              <Plus className="h-4 w-4" />
              {saving ? 'Menyimpan...' : 'Simpan Dompet'}
            </Button>
          </form>
        </Card>

        <Card className="relative z-10">
          <h2 className="ios-title text-base">Transfer Antar Dompet</h2>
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
