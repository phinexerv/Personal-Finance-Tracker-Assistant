'use client';

import React, { useEffect, useState } from 'react';
import { Loader2, Mail, ScanLine, Tag, Trash2 } from 'lucide-react';
import { formatCurrency } from '@fintrack/shared';
import { apiClient } from '@/lib/api';
import { useAppContext } from '@/components/providers';
import { Button, Card, EmptyState, Skeleton } from '@/components/ui/primitives';
import { ReceiptScannerModal } from '@/components/receipts/receipt-scanner-modal';

interface CategoryOption {
  id: string;
  name: string;
  type: 'INCOME' | 'EXPENSE';
  color?: string;
}

interface TxRow {
  id: string;
  type: 'INCOME' | 'EXPENSE' | 'TRANSFER';
  amount: string;
  currency: string;
  date: string;
  merchant: string | null;
  note: string | null;
  source?: string;
  account: { id: string; name: string };
  category: { id: string; name: string; color?: string } | null;
}

export default function TransactionsPage() {
  const { toast, refreshTick, triggerRefresh, displayMoney } = useAppContext();
  const [rows, setRows] = useState<TxRow[]>([]);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);

  useEffect(() => {
    apiClient
      .getCategories()
      .then((res) => setCategories(res as unknown as CategoryOption[]))
      .catch(() => undefined);
  }, [refreshTick]);

  useEffect(() => {
    setLoading(true);
    apiClient
      .getTransactions({
        page,
        limit: 15,
        search: search || undefined,
        type: typeFilter || undefined,
        categoryId: categoryFilter || undefined,
      })
      .then((res) => {
        setRows(res.data as unknown as TxRow[]);
        setTotalPages(res.meta?.totalPages ?? 1);
      })
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, [page, search, typeFilter, categoryFilter, refreshTick]);

  async function handleChangeCategory(tx: TxRow, nextCategoryId: string) {
    if (!nextCategoryId || nextCategoryId === tx.category?.id) return;
    const picked = categories.find((c) => c.id === nextCategoryId);
    setUpdatingId(tx.id);
    try {
      await apiClient.updateTransaction(tx.id, { categoryId: nextCategoryId });
      setRows((prev) =>
        prev.map((row) =>
          row.id === tx.id
            ? {
                ...row,
                category: picked
                  ? { id: picked.id, name: picked.name, color: picked.color }
                  : row.category,
              }
            : row,
        ),
      );
      toast(`Kategori diubah ke ${picked?.name ?? 'pilihan baru'}`, 'success');
      triggerRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal mengubah kategori', 'error');
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleDelete(id: string) {
    try {
      await apiClient.deleteTransaction(id);
      toast('Transaksi dihapus dan saldo dikembalikan', 'success');
      triggerRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal menghapus', 'error');
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="ios-title text-2xl sm:text-3xl">Riwayat Transaksi</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Cari, filter, ubah kategori langsung, dan kelola seluruh transaksi Anda
          </p>
        </div>
        <Button type="button" variant="indigo" onClick={() => setScannerOpen(true)}>
          <ScanLine className="h-4 w-4" />
          <span>Scan Nota</span>
        </Button>
      </div>

      <ReceiptScannerModal open={scannerOpen} onClose={() => setScannerOpen(false)} />

      <Card className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 p-4">
        <input
          type="search"
          placeholder="Cari merchant atau catatan (mis. SPBU, Kopi)..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          className="sm:col-span-6 rounded-2xl border border-border bg-background px-3.5 py-2 text-sm"
        />
        <select
          value={typeFilter}
          onChange={(e) => {
            setTypeFilter(e.target.value);
            setPage(1);
          }}
          className="sm:col-span-3 rounded-2xl border border-border bg-background px-3 py-2 text-sm"
        >
          <option value="">Semua Tipe</option>
          <option value="EXPENSE">Pengeluaran</option>
          <option value="INCOME">Pemasukan</option>
          <option value="TRANSFER">Transfer</option>
        </select>
        <select
          value={categoryFilter}
          onChange={(e) => {
            setCategoryFilter(e.target.value);
            setPage(1);
          }}
          className="sm:col-span-3 rounded-2xl border border-border bg-background px-3 py-2 text-sm"
        >
          <option value="">Semua Kategori</option>
          {categories.map((cat) => (
            <option key={cat.id} value={cat.id}>
              {cat.name}
            </option>
          ))}
        </select>
      </Card>

      {loading ? (
        <Skeleton className="h-64" />
      ) : rows.length === 0 ? (
        <EmptyState
          title="Belum ada transaksi"
          description="Gunakan tombol + Transaksi Baru atau pindai Email Bank untuk mulai mencatat pemasukan dan pengeluaran Anda."
        />
      ) : (
        <Card className="ui-fade-up p-0 overflow-hidden">
          {/* Mobile Card List (smooth & easy 1-tap category edit on phones) */}
          <div className="divide-y divide-[var(--hairline)] md:hidden">
            {rows.map((tx) => {
              const eligibleCats = categories.filter((c) => c.type === tx.type);
              const isSaving = updatingId === tx.id;
              return (
                <div key={tx.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="font-semibold text-sm truncate">{tx.merchant || '-'}</p>
                        {tx.source === 'EMAIL_SYNC' && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-primary/10 text-primary px-1.5 py-0.5 text-[10px] font-semibold">
                            <Mail className="h-2.5 w-2.5" />
                            Email
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        {tx.date.slice(0, 10)} • {tx.account.name}
                      </p>
                      {tx.note && (
                        <p className="text-[11px] text-[var(--text-secondary)] line-clamp-1 mt-0.5">
                          {tx.note}
                        </p>
                      )}
                    </div>
                    <p
                      className={`shrink-0 text-sm font-bold tabular-nums ${
                        tx.type === 'INCOME'
                          ? 'text-income'
                          : tx.type === 'EXPENSE'
                            ? 'text-expense'
                            : 'text-transfer'
                      }`}
                    >
                      {tx.type === 'INCOME' ? '+' : tx.type === 'EXPENSE' ? '-' : ''}
                      {displayMoney(tx.amount, tx.currency)}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    {tx.type === 'TRANSFER' ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-surface-muted px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)]">
                        <Tag className="h-3 w-3" />
                        Transfer
                      </span>
                    ) : (
                      <div className="flex items-center gap-1.5 flex-1 max-w-[240px]">
                        {isSaving ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-primary shrink-0" />
                        ) : (
                          <span
                            className="h-2.5 w-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: tx.category?.color || '#6366F1' }}
                          />
                        )}
                        <select
                          aria-label={`Ubah kategori ${tx.merchant || 'transaksi'}`}
                          disabled={isSaving}
                          value={tx.category?.id ?? ''}
                          onChange={(e) => void handleChangeCategory(tx, e.target.value)}
                          className="w-full rounded-xl border border-border bg-surface px-2.5 py-1 text-xs font-semibold"
                        >
                          {!tx.category && <option value="">Pilih Kategori</option>}
                          {eligibleCats.map((cat) => (
                            <option key={cat.id} value={cat.id}>
                              {cat.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => void handleDelete(tx.id)}
                      aria-label="Hapus transaksi"
                      className="rounded-full p-1.5 text-[var(--text-secondary)] hover:bg-expense/10 hover:text-expense"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table with Inline 1-Click Category Dropdown */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-surface-muted/60 text-xs font-bold uppercase tracking-wider text-primary">
                <tr>
                  <th className="px-4 py-3">Tanggal</th>
                  <th className="px-4 py-3">Keterangan</th>
                  <th className="px-4 py-3">Kategori (Klik untuk Ubah)</th>
                  <th className="px-4 py-3">Dompet</th>
                  <th className="px-4 py-3 text-right">Nominal</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((tx) => {
                  const eligibleCats = categories.filter((c) => c.type === tx.type);
                  const isSaving = updatingId === tx.id;

                  return (
                    <tr key={tx.id} className="hover:bg-surface-muted/40">
                      <td className="px-4 py-3 tabular-nums whitespace-nowrap">
                        {tx.date.slice(0, 10)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <p className="font-medium">{tx.merchant || '-'}</p>
                          {tx.source === 'EMAIL_SYNC' && (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-primary/10 text-primary px-2 py-0.5 text-[10px] font-semibold">
                              <Mail className="h-2.5 w-2.5" />
                              Email
                            </span>
                          )}
                        </div>
                        {tx.note && (
                          <p className="text-xs text-[var(--text-secondary)] max-w-md truncate">
                            {tx.note}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {tx.type === 'TRANSFER' ? (
                          <span className="text-xs font-medium text-[var(--text-secondary)]">
                            Transfer
                          </span>
                        ) : (
                          <div className="inline-flex items-center gap-2">
                            {isSaving ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin text-primary shrink-0" />
                            ) : (
                              <span
                                className="h-2.5 w-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: tx.category?.color || '#6366F1' }}
                              />
                            )}
                            <select
                              aria-label={`Ubah kategori ${tx.merchant || 'transaksi'}`}
                              disabled={isSaving}
                              value={tx.category?.id ?? ''}
                              onChange={(e) => void handleChangeCategory(tx, e.target.value)}
                              className="rounded-xl border border-border bg-surface px-2.5 py-1 text-xs font-semibold cursor-pointer hover:border-primary/50"
                            >
                              {!tx.category && <option value="">Pilih Kategori</option>}
                              {eligibleCats.map((cat) => (
                                <option key={cat.id} value={cat.id}>
                                  {cat.name}
                                </option>
                              ))}
                            </select>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">{tx.account.name}</td>
                      <td
                        className={`px-4 py-3 text-right font-semibold tabular-nums whitespace-nowrap ${
                          tx.type === 'INCOME'
                            ? 'text-income'
                            : tx.type === 'EXPENSE'
                              ? 'text-expense'
                              : 'text-transfer'
                        }`}
                      >
                        {tx.type === 'INCOME' ? '+' : tx.type === 'EXPENSE' ? '-' : ''}
                        {formatCurrency(tx.amount, tx.currency)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => void handleDelete(tx.id)}
                          aria-label="Hapus transaksi"
                          className="rounded p-1.5 text-[var(--text-secondary)] hover:bg-red-500/10 hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs">
            <span>
              Halaman {page} dari {totalPages}
            </span>
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                Sebelumnya
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={page >= totalPages}
                onClick={() => setPage(page + 1)}
              >
                Berikutnya
              </Button>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
