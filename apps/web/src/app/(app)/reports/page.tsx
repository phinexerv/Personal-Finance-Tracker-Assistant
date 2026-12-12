'use client';

import React, { useEffect, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { apiClient } from '@/lib/api';
import { useAppContext } from '@/components/providers';
import { Button, Card } from '@/components/ui/primitives';

export default function ReportsPage() {
  const { toast, triggerRefresh } = useAppContext();
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [accounts, setAccounts] = useState<Array<{ id: string; name: string }>>([]);
  const [accountId, setAccountId] = useState('');
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [dateCol, setDateCol] = useState('');
  const [descCol, setDescCol] = useState('');
  const [amountCol, setAmountCol] = useState('');
  const [typeCol, setTypeCol] = useState('');
  const [importSummary, setImportSummary] = useState<Record<string, unknown> | null>(null);

  useEffect(() => {
    apiClient
      .getAccounts()
      .then((res) => {
        const list = res.accounts as unknown as Array<{ id: string; name: string }>;
        setAccounts(list);
        if (list[0]) setAccountId(list[0].id);
      })
      .catch(() => undefined);
  }, []);

  async function handleDownload(format: 'csv' | 'pdf') {
    try {
      const tokens = window.localStorage.getItem('fintrack_tokens_v1');
      const accessToken = tokens ? (JSON.parse(tokens) as { accessToken?: string }).accessToken : '';
      const url = apiClient.getExportUrl(format, {
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      });
      const res = await fetch(url, {
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      });
      if (!res.ok) throw new Error('Gagal mengunduh laporan');
      const blob = await res.blob();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `fintrack-laporan.${format}`;
      a.click();
      URL.revokeObjectURL(a.href);
      toast(`Laporan ${format.toUpperCase()} berhasil diunduh`, 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal ekspor', 'error');
    }
  }

  async function handlePreviewCsv(file: File) {
    setCsvFile(file);
    const fd = new FormData();
    fd.append('file', file);
    try {
      const res = (await apiClient.previewCsvImport(fd)) as { headers?: string[] };
      const cols = res.headers ?? [];
      setHeaders(cols);
      if (cols[0]) setDateCol(cols[0]);
      if (cols[1]) setDescCol(cols[1]);
      if (cols[2]) setAmountCol(cols[2]);
      toast(`Terbaca ${cols.length} kolom dari CSV`, 'info');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal membaca CSV', 'error');
    }
  }

  async function handleCommitCsv(e: React.FormEvent) {
    e.preventDefault();
    if (!csvFile || !accountId) return;
    const fd = new FormData();
    fd.append('file', csvFile);
    fd.append('accountId', accountId);
    fd.append(
      'mapping',
      JSON.stringify({
        dateColumn: dateCol,
        descriptionColumn: descCol,
        amountColumn: amountCol,
        ...(typeCol ? { typeColumn: typeCol } : {}),
      }),
    );
    try {
      const job = await apiClient.commitCsvImport(fd);
      setImportSummary(job);
      toast('Import CSV mutasi bank selesai!', 'success');
      triggerRefresh();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Import CSV gagal', 'error');
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="p3-title text-2xl sm:text-3xl">Laporan & Import Mutasi Bank</h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Ekspor laporan keuangan ke CSV/PDF atau impor mutasi rekening CSV dengan deteksi duplikat
        </p>
      </div>

      <Card>
        <h2 className="p3-title text-base">Ekspor Laporan Keuangan</h2>
        <div className="mt-4 flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-xs text-[var(--text-secondary)]">Dari Tanggal</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="mt-1 rounded-lg border border-border bg-background px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs text-[var(--text-secondary)]">Sampai Tanggal</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="mt-1 rounded-lg border border-border bg-background px-3 py-2 text-sm"
            />
          </div>
          <Button variant="secondary" onClick={() => handleDownload('csv')}>
            <Download className="h-4 w-4" /> Unduh CSV
          </Button>
          <Button onClick={() => handleDownload('pdf')}>
            <Download className="h-4 w-4" /> Unduh PDF
          </Button>
        </div>
      </Card>

      <Card>
        <h2 className="p3-title text-base">Import CSV Mutasi Bank</h2>
        <p className="mt-1 text-xs text-[var(--text-secondary)]">
          Unggah mutasi bank (.csv), petakan kolomnya, dan transaksi yang sudah pernah masuk akan otomatis dilewati.
        </p>

        <div className="mt-4 space-y-4">
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-border p-6 text-sm hover:bg-surface-muted/50">
            <Upload className="h-4 w-4" />
            <span>{csvFile ? csvFile.name : 'Pilih file CSV mutasi bank'}</span>
            <input
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handlePreviewCsv(f);
              }}
            />
          </label>

          {headers.length > 0 && (
            <form onSubmit={handleCommitCsv} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <select
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    Dompet: {a.name}
                  </option>
                ))}
              </select>
              <select
                value={dateCol}
                onChange={(e) => setDateCol(e.target.value)}
                className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
              >
                {headers.map((h) => (
                  <option key={h} value={h}>
                    Tanggal: {h}
                  </option>
                ))}
              </select>
              <select
                value={descCol}
                onChange={(e) => setDescCol(e.target.value)}
                className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
              >
                {headers.map((h) => (
                  <option key={h} value={h}>
                    Keterangan: {h}
                  </option>
                ))}
              </select>
              <select
                value={amountCol}
                onChange={(e) => setAmountCol(e.target.value)}
                className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
              >
                {headers.map((h) => (
                  <option key={h} value={h}>
                    Nominal: {h}
                  </option>
                ))}
              </select>
              <select
                value={typeCol}
                onChange={(e) => setTypeCol(e.target.value)}
                className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
              >
                <option value="">Tipe (Otomatis +/-)</option>
                {headers.map((h) => (
                  <option key={h} value={h}>
                    Kolom Tipe: {h}
                  </option>
                ))}
              </select>
              <div className="sm:col-span-2 lg:col-span-5">
                <Button type="submit">Impor Sekarang</Button>
              </div>
            </form>
          )}

          {importSummary && (
            <div className="rounded-xl border border-income/40 bg-income/10 p-4 text-sm">
              Berhasil mengimpor <strong>{String(importSummary.importedRows ?? 0)}</strong> transaksi baru,
              melewati <strong>{String(importSummary.duplicateRows ?? 0)}</strong> duplikat, dan{' '}
              <strong>{String(importSummary.failedRows ?? 0)}</strong> baris gagal.
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
