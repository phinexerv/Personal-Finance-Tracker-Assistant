'use client';

import React, { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Download,
  FileJson,
  Loader2,
  Upload,
} from 'lucide-react';
import {
  accountBackupPayloadSchema,
  type AccountBackupPayload,
} from '@fintrack/shared';
import { apiClient } from '@/lib/api';
import { invalidateDashboardCache } from '@/lib/cache';
import { useAppContext } from '@/components/providers';
import { Button, Card } from '@/components/ui/primitives';

export function AccountMigrationCard() {
  const router = useRouter();
  const { toast, triggerRefresh } = useAppContext();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [parsedBackup, setParsedBackup] = useState<AccountBackupPayload | null>(null);
  const [importMode, setImportMode] = useState<'REPLACE' | 'MERGE'>('REPLACE');
  const [restorePreferences, setRestorePreferences] = useState(true);
  const [importResult, setImportResult] = useState<{
    mode: 'REPLACE' | 'MERGE';
    accounts: number;
    categories: number;
    transactions: number;
    budgets: number;
    goals: number;
    bills: number;
    travelTrips: number;
  } | null>(null);

  async function handleExportBackup() {
    setExporting(true);
    try {
      const tokens = window.localStorage.getItem('fintrack_tokens_v1');
      const accessToken = tokens
        ? (JSON.parse(tokens) as { accessToken?: string }).accessToken
        : '';
      const base = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';
      const res = await fetch(`${base}/settings/export-data`, {
        method: 'POST',
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      });
      if (!res.ok) {
        throw new Error('Gagal mengunduh data backup. Silakan coba login ulang lalu ulangi.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `finance-fleur-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast('Backup lengkap (.json) berhasil diunduh! Siap dipindahkan ke akun lain.', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal mengekspor data', 'error');
    } finally {
      setExporting(false);
    }
  }

  function handleSelectBackupFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportResult(null);

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const rawJson = JSON.parse(String(reader.result || '{}'));
        const validated = accountBackupPayloadSchema.safeParse(rawJson);
        if (!validated.success) {
          toast(
            'Format file JSON tidak dikenali sebagai backup Finance Fleur yang valid.',
            'error',
          );
          setParsedBackup(null);
          setSelectedFileName(null);
          return;
        }
        setParsedBackup(validated.data);
        setSelectedFileName(file.name);
        toast('File backup terbaca! Periksa ringkasan lalu klik Pulihkan Data.', 'info');
      } catch {
        toast('File bukan JSON yang valid. Pastikan memilih file .json hasil ekspor.', 'error');
        setParsedBackup(null);
        setSelectedFileName(null);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  async function handleRunImport() {
    if (!parsedBackup) return;
    setImporting(true);
    try {
      const res = await apiClient.importAccountBackup({
        mode: importMode,
        restorePreferences,
        backup: parsedBackup,
      });
      setImportResult(res.restored);
      setParsedBackup(null);
      setSelectedFileName(null);
      invalidateDashboardCache();
      triggerRefresh();
      toast('Seluruh data keuangan berhasil dipulihkan ke akun ini!', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal mengimpor file backup', 'error');
    } finally {
      setImporting(false);
    }
  }

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="ios-glass-pill flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-primary">
            <ArrowRightLeft className="h-4 w-4" />
          </span>
          <div>
            <h2 className="ios-title text-base sm:text-lg">
              Pindah Akun &amp; Backup Data (Ekspor / Impor)
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Pindahkan seluruh Dompet, Kategori, Transaksi, Transfer, Anggaran, Target Tabungan,
              Tagihan/Langganan, dan Travel Budget ke akun Finance Fleur lain agar langsung bisa
              diteruskan.
            </p>
          </div>
        </div>
      </div>

      {/* 3-Step Migration Guide */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
        <div className="rounded-2xl border border-[var(--hairline)] bg-surface-muted/40 p-3">
          <span className="font-bold text-primary">1. Ekspor dari Akun Lama</span>
          <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
            Unduh file backup <code>.json</code> dari akun Anda saat ini.
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--hairline)] bg-surface-muted/40 p-3">
          <span className="font-bold text-primary">2. Login ke Akun Baru</span>
          <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
            Logout lalu masuk menggunakan email akun tujuan yang baru.
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--hairline)] bg-surface-muted/40 p-3">
          <span className="font-bold text-primary">3. Impor &amp; Lanjutkan</span>
          <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
            Unggah file backup di bawah — semua saldo &amp; riwayat langsung pulih.
          </p>
        </div>
      </div>

      {/* Action Buttons: Export & Choose Import File */}
      <div className="flex flex-wrap items-center gap-2.5">
        <Button
          type="button"
          variant="indigo"
          disabled={exporting}
          onClick={() => void handleExportBackup()}
        >
          {exporting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Menyiapkan Backup...
            </>
          ) : (
            <>
              <Download className="h-4 w-4" />
              Unduh Backup Lengkap (.json)
            </>
          )}
        </Button>

        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          onChange={handleSelectBackupFile}
          className="hidden"
        />
        <Button
          type="button"
          variant="secondary"
          disabled={importing}
          onClick={() => fileInputRef.current?.click()}
        >
          <Upload className="h-4 w-4" />
          Impor File Backup (.json)
        </Button>
      </div>

      {/* Preview & Import Confirmation Box */}
      {parsedBackup && (
        <div className="rounded-2xl border border-primary/30 bg-primary/5 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FileJson className="h-4 w-4 text-primary shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-bold truncate">{selectedFileName}</p>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Asal: {parsedBackup.profile?.email || 'Backup Finance Fleur'}
                  {parsedBackup.exportedAt
                    ? ` • Diekspor ${parsedBackup.exportedAt.slice(0, 10)}`
                    : ''}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setParsedBackup(null);
                setSelectedFileName(null);
              }}
              className="text-xs font-semibold text-[var(--text-secondary)] hover:text-expense"
            >
              Batal
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs tabular-nums">
            <div className="rounded-xl bg-surface/80 border border-[var(--hairline)] p-2.5">
              <span className="text-[10px] text-[var(--text-secondary)] block">Dompet</span>
              <strong>{parsedBackup.accounts.length}</strong>
            </div>
            <div className="rounded-xl bg-surface/80 border border-[var(--hairline)] p-2.5">
              <span className="text-[10px] text-[var(--text-secondary)] block">Transaksi</span>
              <strong>{parsedBackup.transactions.length}</strong>
            </div>
            <div className="rounded-xl bg-surface/80 border border-[var(--hairline)] p-2.5">
              <span className="text-[10px] text-[var(--text-secondary)] block">
                Anggaran &amp; Target
              </span>
              <strong>
                {parsedBackup.budgets.length} / {parsedBackup.goals.length}
              </strong>
            </div>
            <div className="rounded-xl bg-surface/80 border border-[var(--hairline)] p-2.5">
              <span className="text-[10px] text-[var(--text-secondary)] block">
                Tagihan &amp; Travel
              </span>
              <strong>
                {parsedBackup.bills.length} / {parsedBackup.travelTrips?.length ?? 0}
              </strong>
            </div>
          </div>

          {/* Import Mode Selector */}
          <div className="space-y-2">
            <p className="text-xs font-bold">Pilih Mode Impor:</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label
                className={`rounded-2xl border p-3 cursor-pointer transition-colors ${
                  importMode === 'REPLACE'
                    ? 'border-primary bg-primary/10'
                    : 'border-[var(--hairline)] bg-surface/60'
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-bold">
                  <input
                    type="radio"
                    name="importMode"
                    checked={importMode === 'REPLACE'}
                    onChange={() => setImportMode('REPLACE')}
                    className="accent-[#2528D0]"
                  />
                  <span>Ganti Semua Data Akun Ini</span>
                </div>
                <p className="mt-1 pl-5 text-[11px] text-[var(--text-secondary)]">
                  Disarankan untuk pindah ke akun baru. Mengganti data bawaan akun ini agar 100%
                  identik dengan backup.
                </p>
              </label>

              <label
                className={`rounded-2xl border p-3 cursor-pointer transition-colors ${
                  importMode === 'MERGE'
                    ? 'border-primary bg-primary/10'
                    : 'border-[var(--hairline)] bg-surface/60'
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-bold">
                  <input
                    type="radio"
                    name="importMode"
                    checked={importMode === 'MERGE'}
                    onChange={() => setImportMode('MERGE')}
                    className="accent-[#2528D0]"
                  />
                  <span>Gabungkan dengan Data Ada</span>
                </div>
                <p className="mt-1 pl-5 text-[11px] text-[var(--text-secondary)]">
                  Menambahkan data backup tanpa menghapus dompet &amp; transaksi yang sudah ada di
                  akun ini.
                </p>
              </label>
            </div>
          </div>

          {importMode === 'REPLACE' && (
            <div className="flex items-start gap-2 rounded-xl border border-warning/35 bg-warning/10 px-3 py-2 text-[11px] text-warning">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              <span>
                Mode <strong>Ganti Semua</strong> akan mengganti data keuangan yang ada di akun
                tujuan saat ini dengan isi file backup.
              </span>
            </div>
          )}

          <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={restorePreferences}
              onChange={(e) => setRestorePreferences(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#2528D0]"
            />
            <span>Pulihkan juga preferensi mata uang &amp; siklus anggaran</span>
          </label>

          <div className="flex justify-end">
            <Button
              type="button"
              variant="indigo"
              disabled={importing}
              onClick={() => void handleRunImport()}
            >
              {importing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Memulihkan Data...
                </>
              ) : (
                <>
                  <Upload className="h-4 w-4" />
                  Mulai Impor &amp; Pulihkan Data
                </>
              )}
            </Button>
          </div>
        </div>
      )}

      {/* Success Summary */}
      {importResult && (
        <div className="rounded-2xl border border-income/35 bg-income/10 p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-bold text-income">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>Data Keuangan Berhasil Dipulihkan!</span>
          </div>
          <p className="text-xs text-[var(--text-primary)] tabular-nums">
            Berhasil memulihkan <strong>{importResult.accounts}</strong> dompet,{' '}
            <strong>{importResult.transactions}</strong> transaksi,{' '}
            <strong>{importResult.budgets}</strong> anggaran,{' '}
            <strong>{importResult.goals}</strong> target,{' '}
            <strong>{importResult.bills}</strong> tagihan/langganan, dan{' '}
            <strong>{importResult.travelTrips}</strong> travel budget.
          </p>
          <Button
            type="button"
            size="sm"
            variant="indigo"
            onClick={() => router.push('/dashboard')}
          >
            Buka Beranda &amp; Cek Saldo →
          </Button>
        </div>
      )}
    </Card>
  );
}
