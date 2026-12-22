'use client';

import React, { useEffect, useState } from 'react';
import { ScanLine, Sparkles, Trash2 } from 'lucide-react';
import { formatCurrency } from '@fintrack/shared';
import { apiClient } from '@/lib/api';
import { useAppContext } from '@/components/providers';
import { Button, Card, EmptyState, Skeleton } from '@/components/ui/primitives';
import { ReceiptScannerModal } from '@/components/receipts/receipt-scanner-modal';

interface TxRow {
  id: string;
  type: 'INCOME' | 'EXPENSE' | 'TRANSFER';
  amount: string;
  currency: string;
  date: string;
  merchant: string | null;
  note: string | null;
  account: { id: string; name: string };
  category: { id: string; name: string } | null;
}

export default function TransactionsPage() {
  const { toast, refreshTick, triggerRefresh } = useAppContext();
  const [rows, setRows] = useState<TxRow[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [scannerOpen, setScannerOpen] = useState(false);

  useEffect(() => {
    setLoading(true);
    apiClient
      .getTransactions({ page, limit: 15, search: search || undefined, type: typeFilter || undefined })
      .then((res) => {
        setRows(res.data as unknown as TxRow[]);
        setTotalPages(res.meta?.totalPages ?? 1);
      })
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, [page, search, typeFilter, refreshTick]);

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
          <h1 className="p3-title text-2xl sm:text-3xl">Riwayat Transaksi</h1>
          <p className="text-sm text-[var(--text-secondary)]">Cari, filter, dan kelola seluruh transaksi Anda</p>
        </div>
        <Button type="button" variant="indigo" onClick={() => setScannerOpen(true)}>
          <ScanLine className="h-4 w-4" />
          <span>Scan Nota AI</span>
          <Sparkles className="h-3.5 w-3.5 opacity-85" />
        </Button>
      </div>

      <ReceiptScannerModal open={scannerOpen} onClose={() => setScannerOpen(false)} />

      <Card className="flex flex-wrap gap-3">
        <input
          type="search"
          placeholder="Cari merchant atau catatan..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          className="flex-1 min-w-[200px] rounded-lg border border-border bg-background px-3 py-2 text-sm"
        />
        <select
          value={typeFilter}
          onChange={(e) => {
            setTypeFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
        >
          <option value="">Semua Tipe</option>
          <option value="EXPENSE">Pengeluaran</option>
          <option value="INCOME">Pemasukan</option>
          <option value="TRANSFER">Transfer</option>
        </select>
      </Card>

      {loading ? (
        <Skeleton className="h-64" />
      ) : rows.length === 0 ? (
        <EmptyState
          title="Belum ada transaksi"
          description="Gunakan tombol + Transaksi Baru untuk mulai mencatat pemasukan dan pengeluaran Anda."
        />
      ) : (
        <Card className="ui-fade-up p-0 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-surface-muted/60 text-xs font-bold uppercase tracking-wider text-primary">
              <tr>
                <th className="px-4 py-3">Tanggal</th>
                <th className="px-4 py-3">Keterangan</th>
                <th className="px-4 py-3">Kategori</th>
                <th className="px-4 py-3">Dompet</th>
                <th className="px-4 py-3 text-right">Nominal</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((tx) => (
                <tr key={tx.id} className="hover:bg-surface-muted/40">
                  <td className="px-4 py-3 tabular-nums whitespace-nowrap">{tx.date.slice(0, 10)}</td>
                  <td className="px-4 py-3">
                    <p className="font-medium">{tx.merchant || '-'}</p>
                    {tx.note && <p className="text-xs text-[var(--text-secondary)]">{tx.note}</p>}
                  </td>
                  <td className="px-4 py-3">{tx.category?.name ?? 'Transfer'}</td>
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
                      onClick={() => handleDelete(tx.id)}
                      aria-label="Hapus transaksi"
                      className="rounded p-1.5 text-[var(--text-secondary)] hover:bg-red-500/10 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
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
