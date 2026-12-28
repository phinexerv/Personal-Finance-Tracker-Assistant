'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  Check,
  CheckCheck,
  CheckCircle2,
  FileText,
  Inbox,
  KeyRound,
  Mail,
  MailCheck,
  MailPlus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import {
  formatCurrency,
  type ConnectImapEmailAccountInput,
} from '@fintrack/shared';
import type {
  EmailAccountDto,
  EmailParsedTransactionDto,
  EmailSyncResultDto,
} from '@fintrack/api-client';
import { apiClient } from '@/lib/api';
import { preloadGoogleGsiScript, requestLoginGmailReadToken } from '@/lib/gmail-gis';
import { useAppContext } from '@/components/providers';
import { Button, Card, EmptyState } from '@/components/ui/primitives';
import { ConnectEmailModal } from '@/components/email-sync/connect-email-modal';

interface WalletOption {
  id: string;
  name: string;
  currency: string;
  institutionName?: string | null;
}

interface CategoryOption {
  id: string;
  name: string;
  type: 'INCOME' | 'EXPENSE';
}

const SAMPLE_BANK_EMAILS = [
  {
    label: 'BCA QRIS (Keluar)',
    from: 'BCA <bca@bca.co.id>',
    subject: 'Notifikasi Transaksi Pembayaran QRIS Berhasil',
    body: `Halo Nasabah BCA,\nTransaksi pembayaran QRIS Anda telah berhasil.\nTanggal: ${new Date().toISOString().slice(0, 10)}\nNama Merchant: KOPI KENANGAN PACIFIC PLACE\nNominal: Rp 54.000,00\nNo. Referensi: BCA${Date.now().toString().slice(-8)}\nSaldo Akhir: Rp 6.450.000,00`,
  },
  {
    label: 'Mandiri Transfer (Masuk)',
    from: "Livin' by Mandiri <noreply@bankmandiri.co.id>",
    subject: 'Dana Masuk ke Rekening Mandiri Anda',
    body: `Transfer masuk telah berhasil diterima pada rekening Anda.\nTanggal: ${new Date().toISOString().slice(0, 10)}\nPengirim: PT KARYA DIGITAL INDONESIA\nNominal: IDR 7.500.000,00\nKeterangan: Gaji & Tunjangan Bulanan\nNo. Ref: MDR${Date.now().toString().slice(-8)}`,
  },
  {
    label: 'Bank Jago (Keluar)',
    from: 'Bank Jago <no-reply@jago.com>',
    subject: 'Uang keluar dari Kantong Utama',
    body: `Pembayaran berhasil di TOKOPEDIA\nTanggal: ${new Date().toISOString().slice(0, 10)}\nJumlah: Rp 289.000\nNo. Referensi: JGO${Date.now().toString().slice(-8)}`,
  },
  {
    label: 'GoPay Cashback (Masuk)',
    from: 'GoPay <no-reply@gopay.co.id>',
    subject: 'Cashback GoPay Berhasil Diterima!',
    body: `Selamat! Cashback sebesar Rp 25.000 telah diterima di saldo GoPay Anda.\nTanggal: ${new Date().toISOString().slice(0, 10)}\nID Transaksi: GPY${Date.now().toString().slice(-8)}`,
  },
] as const;

export default function EmailSyncPage() {
  const { toast, profile, displayMoney, triggerRefresh } = useAppContext();

  const [accounts, setAccounts] = useState<EmailAccountDto[]>([]);
  const [items, setItems] = useState<EmailParsedTransactionDto[]>([]);
  const [wallets, setWallets] = useState<WalletOption[]>([]);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [gmailOAuthEnabled, setGmailOAuthEnabled] = useState(false);
  const [gmailGisEnabled, setGmailGisEnabled] = useState(false);
  const [loginEmail, setLoginEmail] = useState<string | null>(null);
  const [primaryNeedsReauth, setPrimaryNeedsReauth] = useState(false);
  const [loading, setLoading] = useState(true);

  const [activatingLoginEmail, setActivatingLoginEmail] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [lastScanReport, setLastScanReport] = useState<EmailSyncResultDto | null>(null);
  const [connectModalOpen, setConnectModalOpen] = useState(false);
  const [modalPrefillEmail, setModalPrefillEmail] = useState<string | null>(null);
  const [modalPrefillLabel, setModalPrefillLabel] = useState<string | null>(null);

  const [syncingAccountId, setSyncingAccountId] = useState<string | null>(null);
  const [syncDaysBack, setSyncDaysBack] = useState(14);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [confirmingAll, setConfirmingAll] = useState(false);

  const [selectedWalletMap, setSelectedWalletMap] = useState<Record<string, string>>({});
  const [selectedCategoryMap, setSelectedCategoryMap] = useState<Record<string, string>>({});

  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'IMPORTED' | 'IGNORED' | 'DUPLICATE'>('PENDING');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'INCOME' | 'EXPENSE'>('ALL');
  const [bankFilter, setBankFilter] = useState('ALL');
  const [emailAccountFilter, setEmailAccountFilter] = useState('ALL');

  const [manualOpen, setManualOpen] = useState(false);
  const [manualFrom, setManualFrom] = useState('');
  const [manualSubject, setManualSubject] = useState('');
  const [manualBody, setManualBody] = useState('');
  const [parsingManual, setParsingManual] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cap, accList, itemList, walletRes, catList] = await Promise.all([
        apiClient.getEmailSyncCapabilities().catch(() => ({
          gmailOAuthEnabled: false,
          gmailGisEnabled: false,
          imapEnabled: true,
          loginEmail: null,
          authProvider: 'LOCAL',
          primaryAccountId: null,
          primaryConnected: false,
          primaryNeedsReauth: false,
          presets: [],
        })),
        apiClient.getEmailAccounts().catch(() => []),
        apiClient.getEmailParsedItems({ limit: 150 }).catch(() => []),
        apiClient.getAccounts().catch(() => ({ accounts: [] })),
        apiClient.getCategories().catch(() => []),
      ]);
      setGmailOAuthEnabled(cap.gmailOAuthEnabled);
      setGmailGisEnabled(cap.gmailGisEnabled || Boolean(process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID));
      setLoginEmail(cap.loginEmail || profile?.email || null);
      setPrimaryNeedsReauth(cap.primaryNeedsReauth);
      setAccounts(accList);
      setItems(itemList);
      setWallets((walletRes.accounts as unknown as WalletOption[]) ?? []);
      setCategories((catList as unknown as CategoryOption[]) ?? []);
    } finally {
      setLoading(false);
    }
  }, [profile?.email]);

  useEffect(() => {
    void loadAll();
    // Preload Google SDK sejak awal agar popup izin baca Gmail tidak diblokir browser mobile/Safari
    void preloadGoogleGsiScript().catch(() => undefined);
  }, [loadAll]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sp = new URLSearchParams(window.location.search);
    const connected = sp.get('connected');
    const err = sp.get('error');
    if (connected) {
      toast(`Akun email ${connected} berhasil diaktifkan untuk pembacaan otomatis!`, 'success');
      window.history.replaceState({}, '', '/email-sync');
    } else if (err) {
      toast(err, 'error');
      window.history.replaceState({}, '', '/email-sync');
    }
  }, [toast]);

  const effectiveLoginEmail = loginEmail || profile?.email || '';
  const primaryAccount = useMemo(
    () =>
      accounts.find(
        (a) =>
          a.isLoginEmail ||
          (effectiveLoginEmail && a.email.toLowerCase() === effectiveLoginEmail.toLowerCase()),
      ) ?? null,
    [accounts, effectiveLoginEmail],
  );
  const secondaryAccounts = useMemo(
    () => accounts.filter((a) => a.id !== primaryAccount?.id),
    [accounts, primaryAccount],
  );

  const detectedBanks = useMemo(() => {
    const set = new Set<string>();
    items.forEach((i) => {
      if (i.detectedBank) set.add(i.detectedBank);
    });
    return Array.from(set).sort();
  }, [items]);

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      if (typeFilter !== 'ALL' && item.type !== typeFilter) return false;
      if (bankFilter !== 'ALL' && item.detectedBank !== bankFilter) return false;
      if (emailAccountFilter !== 'ALL' && item.emailAccountId !== emailAccountFilter) return false;
      return true;
    });
  }, [items, statusFilter, typeFilter, bankFilter, emailAccountFilter]);

  const summary = useMemo(() => {
    let pendingCount = 0;
    let importedCount = 0;
    let totalIncome = 0;
    let totalExpense = 0;
    for (const item of items) {
      if (item.status === 'PENDING') {
        pendingCount += 1;
        if (item.type === 'INCOME') totalIncome += Number(item.amount) || 0;
        else totalExpense += Number(item.amount) || 0;
      } else if (item.status === 'IMPORTED') {
        importedCount += 1;
      }
    }
    return { pendingCount, importedCount, totalIncome, totalExpense };
  }, [items]);

  // Aktivasi 1-klik langsung pada email akun yang sedang login (Google Identity Services atau OAuth)
  async function handleActivateLoginEmail() {
    setActionError(null);
    if (gmailOAuthEnabled) {
      setActivatingLoginEmail(true);
      try {
        const { url } = await apiClient.getGmailOAuthUrl('Email Login Utama');
        window.location.href = url;
        return;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Gagal membuka otorisasi Gmail';
        setActionError(msg);
        toast(msg, 'error');
        setActivatingLoginEmail(false);
        return;
      }
    }

    if (gmailGisEnabled) {
      setActivatingLoginEmail(true);
      try {
        const tokenRes = await requestLoginGmailReadToken(effectiveLoginEmail, { silent: false });
        const result = await apiClient.connectGmailAccessToken({
          accessToken: tokenRes.accessToken,
          expiresInSeconds: tokenRes.expiresInSeconds,
          label: 'Email Login Utama',
          syncImmediately: true,
          daysBack: syncDaysBack,
        });
        if (result.syncResult) setLastScanReport(result.syncResult);
        const detected = result.syncResult?.detectedCount ?? 0;
        const scanned = result.syncResult?.scannedMessages ?? 0;
        toast(
          `Email login ${result.account.email} aktif! Dipindai ${scanned} email, ${detected} transaksi baru terdeteksi.`,
          'success',
        );
        if ((result.syncResult?.autoImportedCount ?? 0) > 0) triggerRefresh();
        await loadAll();
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Gagal mengaktifkan baca email Google. Anda bisa memakai App Password sebagai alternatif.';
        setActionError(msg);
        toast(msg, 'error');
      } finally {
        setActivatingLoginEmail(false);
      }
      return;
    }

    // Fallback: buka modal App Password langsung terisi email login
    setModalPrefillEmail(effectiveLoginEmail);
    setModalPrefillLabel('Email Login Utama');
    setConnectModalOpen(true);
  }

  async function handleConnectImap(input: ConnectImapEmailAccountInput) {
    try {
      const acc = await apiClient.connectImapEmailAccount(input);
      toast(`Akun email ${acc.email} aktif & akan terbaca otomatis saat login!`, 'success');
      await loadAll();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal menghubungkan email', 'error');
      throw err;
    }
  }

  async function handleConnectGmailOAuth(label: string) {
    try {
      const { url } = await apiClient.getGmailOAuthUrl(label);
      window.location.href = url;
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal memulai otorisasi Gmail', 'error');
    }
  }

  async function handleSyncAccount(acc: EmailAccountDto) {
    setActionError(null);
    setSyncingAccountId(acc.id);
    try {
      // Jika ini akun Gmail login & token GIS habis, otomatis segarkan token terlebih dahulu
      if (acc.id === primaryAccount?.id && primaryNeedsReauth && acc.provider === 'GMAIL_OAUTH') {
        const tokenRes = await requestLoginGmailReadToken(acc.email, { silent: false });
        const result = await apiClient.connectGmailAccessToken({
          accessToken: tokenRes.accessToken,
          expiresInSeconds: tokenRes.expiresInSeconds,
          syncImmediately: true,
          daysBack: syncDaysBack,
        });
        if (result.syncResult) setLastScanReport(result.syncResult);
        toast(
          `Selesai pindai ${result.syncResult?.scannedMessages ?? 0} email dari ${acc.email}: ${result.syncResult?.detectedCount ?? 0} transaksi baru terdeteksi.`,
          'success',
        );
        if ((result.syncResult?.autoImportedCount ?? 0) > 0) triggerRefresh();
        await loadAll();
        return;
      }

      const res = await apiClient.syncEmailAccount(acc.id, {
        daysBack: syncDaysBack,
        maxMessages: 35,
      });
      setLastScanReport(res);
      toast(
        `Selesai pindai ${res.scannedMessages} email dari ${res.email}: ${res.detectedCount} transaksi baru terdeteksi.`,
        'success',
      );
      if (res.autoImportedCount > 0) triggerRefresh();
      await loadAll();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyinkronkan email';
      setActionError(msg);
      toast(msg, 'error');
      await loadAll();
    } finally {
      setSyncingAccountId(null);
    }
  }

  async function handleToggleAutoImport(acc: EmailAccountDto) {
    try {
      await apiClient.updateEmailAccount(acc.id, { autoImport: !acc.autoImport });
      toast(
        !acc.autoImport
          ? `Auto-catat aktif untuk ${acc.email} (otomatis masuk dompet saat login)`
          : `Auto-catat dimatikan (masuk antrean review dulu) untuk ${acc.email}`,
        'info',
      );
      await loadAll();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal mengubah pengaturan', 'error');
    }
  }

  async function handleDeleteAccount(acc: EmailAccountDto) {
    try {
      await apiClient.deleteEmailAccount(acc.id);
      toast(`Koneksi baca email untuk ${acc.email} diputuskan.`, 'info');
      await loadAll();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal memutuskan akun email', 'error');
    }
  }

  function resolveWalletId(item: EmailParsedTransactionDto): string {
    return selectedWalletMap[item.id] || item.suggestedAccountId || wallets[0]?.id || '';
  }

  function resolveCategoryId(item: EmailParsedTransactionDto): string {
    if (selectedCategoryMap[item.id]) return selectedCategoryMap[item.id];
    if (item.suggestedCategoryId) return item.suggestedCategoryId;
    return categories.find((c) => c.type === item.type)?.id || '';
  }

  async function handleConfirmItem(item: EmailParsedTransactionDto) {
    const accountId = resolveWalletId(item);
    const categoryId = resolveCategoryId(item);
    if (!accountId || !categoryId) {
      toast('Pilih Dompet dan Kategori terlebih dahulu sebelum mencatat.', 'error');
      return;
    }
    setConfirmingId(item.id);
    try {
      await apiClient.confirmEmailParsedItem(item.id, {
        accountId,
        categoryId,
        type: item.type,
        amount: item.amount,
        currency: item.currency,
        date: new Date(`${item.transactionDate}T00:00:00Z`),
        merchant: item.merchant,
        note: item.note ?? undefined,
      });
      toast(`Transaksi ${item.detectedBank} berhasil dicatat ke Dompet!`, 'success');
      triggerRefresh();
      await loadAll();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal mencatat transaksi', 'error');
    } finally {
      setConfirmingId(null);
    }
  }

  async function handleConfirmAll() {
    setConfirmingAll(true);
    try {
      const res = await apiClient.confirmAllEmailParsedItems();
      toast(
        `${res.importedCount} transaksi berhasil dicatat ke Dompet${res.skippedCount > 0 ? ` (${res.skippedCount} dilewati)` : ''}.`,
        'success',
      );
      triggerRefresh();
      await loadAll();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal mencatat semua transaksi', 'error');
    } finally {
      setConfirmingAll(false);
    }
  }

  async function handleIgnoreItem(id: string) {
    try {
      await apiClient.ignoreEmailParsedItem(id);
      toast('Email diabaikan.', 'info');
      await loadAll();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal mengabaikan item', 'error');
    }
  }

  async function handleDeleteItem(id: string) {
    try {
      await apiClient.deleteEmailParsedItem(id);
      toast('Item dihapus.', 'info');
      await loadAll();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal menghapus item', 'error');
    }
  }

  async function handleParseManual(e: React.FormEvent) {
    e.preventDefault();
    if (!manualFrom.trim() || !manualSubject.trim() || !manualBody.trim()) return;
    setParsingManual(true);
    try {
      const res = await apiClient.parseManualBankEmail({
        from: manualFrom.trim(),
        subject: manualSubject.trim(),
        body: manualBody.trim(),
        saveToQueue: true,
      });
      if (!res.parsed.isTransaction) {
        toast(res.parsed.reason || 'Email ini bukan notifikasi transaksi bank.', 'info');
      } else {
        toast(
          `Terdeteksi ${res.parsed.detectedBank} (${res.parsed.type === 'INCOME' ? 'Pemasukan' : 'Pengeluaran'}) sebesar ${formatCurrency(res.parsed.amount, res.parsed.currency)}!`,
          'success',
        );
        setStatusFilter('PENDING');
        setManualFrom('');
        setManualSubject('');
        setManualBody('');
        await loadAll();
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal membaca teks email', 'error');
    } finally {
      setParsingManual(false);
    }
  }

  function handleUploadEml(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result || '');
      const fromMatch = raw.match(/^From:\s*(.+)$/im);
      const subMatch = raw.match(/^Subject:\s*(.+)$/im);
      const bodySplit = raw.split(/\r?\n\r?\n/);
      setManualFrom(fromMatch ? fromMatch[1].trim() : 'notifikasi@bank.co.id');
      setManualSubject(subMatch ? subMatch[1].trim() : file.name);
      setManualBody(bodySplit.slice(1).join('\n\n').trim().slice(0, 12_000) || raw.slice(0, 12_000));
      setManualOpen(true);
      toast('File .eml dimuat! Klik "Baca & Deteksi Transaksi".', 'info');
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="ios-title text-2xl sm:text-3xl">Email Bank</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Membaca otomatis notifikasi pemasukan &amp; pengeluaran bank langsung dari akun email
            yang Anda gunakan untuk login ke Finance Fleur.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="secondary" onClick={() => setManualOpen((v) => !v)}>
            <FileText className="h-4 w-4" />
            {manualOpen ? 'Tutup Uji Email' : 'Tempel / Uji Email'}
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              setModalPrefillEmail(null);
              setModalPrefillLabel('Email Bank Tambahan');
              setConnectModalOpen(true);
            }}
          >
            <MailPlus className="h-4 w-4" />
            Email Tambahan
          </Button>
        </div>
      </div>

      {/* HERO CARD: Primary Login Email Auto-Reader */}
      <Card className="ios-indigo-glass text-white space-y-4">
        <div className="relative z-10 flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/15 backdrop-blur-md">
              {primaryAccount ? (
                <MailCheck className="h-6 w-6 text-emerald-300" />
              ) : (
                <Mail className="h-6 w-6 text-white" />
              )}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg sm:text-xl font-bold tracking-tight">
                  Email Akun Login Anda
                </h2>
                {primaryAccount ? (
                  primaryNeedsReauth ? (
                    <span className="rounded-full bg-amber-400/25 border border-amber-300/40 px-2.5 py-0.5 text-[11px] font-bold text-amber-100">
                      Perlu Segarkan Izin
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/25 border border-emerald-300/40 px-2.5 py-0.5 text-[11px] font-bold text-emerald-100">
                      <CheckCircle2 className="h-3 w-3" />
                      Otomatis Dibaca Saat Login
                    </span>
                  )
                ) : (
                  <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold text-white/90">
                    Belum Diaktifkan
                  </span>
                )}
              </div>
              <p className="mt-1 text-sm font-semibold text-white/95 truncate">
                {effectiveLoginEmail || 'Memuat akun login...'}
              </p>
              <p className="mt-0.5 text-xs text-white/80 leading-relaxed max-w-xl">
                {primaryAccount
                  ? 'Setiap kali Anda login ke Finance Fleur, sistem otomatis memindai email notifikasi bank (BCA, Mandiri, BRI, BNI, Jago, SeaBank, GoPay, OVO, DANA, dll) pada akun ini.'
                  : 'Aktifkan sekali saja untuk akun login ini — tanpa perlu daftar email lain. Setiap Anda login, transaksi pemasukan & pengeluaran dari email bank langsung terbaca otomatis.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {primaryAccount ? (
              <>
                <Button
                  type="button"
                  size="sm"
                  className="bg-white text-[#0B0D14] hover:bg-white/90 border-0"
                  disabled={syncingAccountId === primaryAccount.id}
                  onClick={() => void handleSyncAccount(primaryAccount)}
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${syncingAccountId === primaryAccount.id ? 'animate-spin' : ''}`}
                  />
                  {syncingAccountId === primaryAccount.id
                    ? 'Memindai...'
                    : primaryNeedsReauth
                      ? 'Segarkan & Pindai'
                      : 'Pindai Sekarang'}
                </Button>
                <button
                  type="button"
                  onClick={() => void handleDeleteAccount(primaryAccount)}
                  title="Nonaktifkan pembacaan email login"
                  className="rounded-full bg-white/15 hover:bg-expense/80 p-2 transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </>
            ) : (
              <>
                <Button
                  type="button"
                  className="bg-white text-[#0B0D14] hover:bg-white/90 border-0"
                  disabled={activatingLoginEmail || !effectiveLoginEmail}
                  onClick={() => void handleActivateLoginEmail()}
                >
                  <ShieldCheck className="h-4 w-4 text-primary" />
                  {activatingLoginEmail
                    ? 'Mengaktifkan...'
                    : 'Aktifkan Baca Email Login'}
                </Button>
                <button
                  type="button"
                  onClick={() => {
                    setModalPrefillEmail(effectiveLoginEmail);
                    setModalPrefillLabel('Email Login Utama');
                    setConnectModalOpen(true);
                  }}
                  className="rounded-full bg-white/15 hover:bg-white/25 px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  Pakai App Password
                </button>
              </>
            )}
          </div>
        </div>

        {/* Status Bar inside Primary Login Card */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-t border-white/15 pt-3 text-xs text-white/85">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <span>Rentang pindai:</span>
              <select
                value={syncDaysBack}
                onChange={(e) => setSyncDaysBack(Number(e.target.value))}
                className="rounded-xl bg-white/15 border border-white/25 px-2 py-1 text-xs font-semibold text-white [&>option]:text-slate-900"
              >
                <option value={1}>Hari ini (1 hari)</option>
                <option value={3}>3 hari</option>
                <option value={7}>7 hari</option>
                <option value={14}>14 hari</option>
                <option value={30}>30 hari</option>
                <option value={60}>60 hari</option>
              </select>
            </span>
            {primaryAccount && (
              <span>
                Terakhir pindai:{' '}
                <strong>
                  {primaryAccount.lastSyncedAt
                    ? new Intl.DateTimeFormat('id-ID', {
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      }).format(new Date(primaryAccount.lastSyncedAt))
                    : 'Baru aktif'}
                </strong>
              </span>
            )}
          </div>

          {primaryAccount && (
            <label className="inline-flex items-center gap-2 cursor-pointer font-semibold">
              <input
                type="checkbox"
                checked={primaryAccount.autoImport}
                onChange={() => void handleToggleAutoImport(primaryAccount)}
                className="h-4 w-4 accent-emerald-400"
              />
              <span>Auto-Catat ke Dompet Saat Login</span>
            </label>
          )}
        </div>

        {primaryAccount?.lastSyncError && (
          <div className="relative z-10 flex items-start gap-2 rounded-2xl bg-black/30 border border-rose-300/40 px-3.5 py-2 text-xs text-rose-100">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{primaryAccount.lastSyncError}</span>
          </div>
        )}
      </Card>

      {/* Persistent Action Error Diagnostic Banner (with instant App Password fallback) */}
      {actionError && (
        <Card className="border-expense/40 bg-expense/5 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2 text-xs text-expense">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-bold">Kendala Koneksi / Pemindaian Email</p>
                <p className="text-[var(--text-primary)]">{actionError}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActionError(null)}
              className="text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              Tutup
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2 pl-6">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => {
                setActionError(null);
                setModalPrefillEmail(effectiveLoginEmail);
                setModalPrefillLabel('Email Login Utama');
                setConnectModalOpen(true);
              }}
            >
              <KeyRound className="h-3.5 w-3.5" />
              Hubungkan via App Password (Langsung Jalan)
            </Button>
          </div>
        </Card>
      )}

      {/* Last Scan Diagnostic Summary */}
      {lastScanReport && (
        <Card className="border-primary/25 bg-primary/5 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <p className="font-bold text-primary">
              Hasil Pemindaian Terakhir ({lastScanReport.email})
            </p>
            <button
              type="button"
              onClick={() => setLastScanReport(null)}
              className="text-[11px] font-semibold text-[var(--text-secondary)]"
            >
              Tutup
            </button>
          </div>
          <p className="text-[var(--text-primary)]">
            Dipindai <strong>{lastScanReport.scannedMessages}</strong> email →{' '}
            <strong className="text-income">{lastScanReport.detectedCount}</strong> transaksi baru
            terdeteksi, <strong>{lastScanReport.duplicateCount}</strong> sudah tercatat sebelumnya,{' '}
            <strong>{lastScanReport.skippedNoiseCount}</strong> bukan transaksi bank.
          </p>
          {lastScanReport.scannedMessages === 0 && (
            <p className="text-[11px] text-[var(--text-secondary)]">
              Tidak ada email notifikasi bank ditemukan pada rentang{' '}
              {syncDaysBack === 1 ? 'hari ini (1 hari terakhir)' : `${syncDaysBack} hari terakhir`}.
              Coba perluas rentang pindai (mis. 7, 14, atau 30 hari) lalu klik Pindai Sekarang.
            </p>
          )}
          {lastScanReport.scannedMessages > 0 &&
            lastScanReport.detectedCount === 0 &&
            lastScanReport.sampleScanned &&
            lastScanReport.sampleScanned.length > 0 && (
              <div className="rounded-xl bg-surface/75 border border-[var(--hairline)] p-2.5 space-y-1">
                <p className="font-semibold text-[11px] text-[var(--text-secondary)]">
                  Contoh email yang dipindai (belum cocok format transaksi):
                </p>
                {lastScanReport.sampleScanned.map((s, idx) => (
                  <p key={idx} className="text-[11px] truncate">
                    • <strong>{s.from}</strong> — {s.subject}
                  </p>
                ))}
              </div>
            )}
        </Card>
      )}

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="p-4">
          <span className="text-xs text-[var(--text-secondary)]">Menunggu Konfirmasi</span>
          <p className="mt-1 text-xl font-bold tabular-nums text-primary">{summary.pendingCount}</p>
        </Card>
        <Card className="p-4">
          <span className="text-xs text-[var(--text-secondary)]">Pemasukan Terdeteksi</span>
          <p className="mt-1 text-lg sm:text-xl font-bold tabular-nums text-income">
            {displayMoney(summary.totalIncome, 'IDR')}
          </p>
        </Card>
        <Card className="p-4">
          <span className="text-xs text-[var(--text-secondary)]">Pengeluaran Terdeteksi</span>
          <p className="mt-1 text-lg sm:text-xl font-bold tabular-nums text-expense">
            {displayMoney(summary.totalExpense, 'IDR')}
          </p>
        </Card>
        <Card className="p-4">
          <span className="text-xs text-[var(--text-secondary)]">Sudah Tercatat</span>
          <p className="mt-1 text-xl font-bold tabular-nums">{summary.importedCount}</p>
        </Card>
      </div>

      {/* Optional Secondary Connected Email Accounts (only shown if user added extra emails) */}
      {secondaryAccounts.length > 0 && (
        <Card className="space-y-3">
          <h2 className="ios-title text-base">
            Akun Email Tambahan ({secondaryAccounts.length})
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {secondaryAccounts.map((acc) => {
              const isSyncing = syncingAccountId === acc.id;
              return (
                <div
                  key={acc.id}
                  className="rounded-2xl border border-[var(--hairline)] bg-surface-muted/45 p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold text-sm truncate">{acc.label}</p>
                      <p className="text-xs text-[var(--text-secondary)] truncate">{acc.email}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteAccount(acc)}
                      aria-label={`Putuskan ${acc.email}`}
                      className="ios-glass-pill rounded-full p-1.5 text-[var(--text-secondary)] hover:text-expense"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold">
                      <input
                        type="checkbox"
                        checked={acc.autoImport}
                        onChange={() => void handleToggleAutoImport(acc)}
                        className="h-3.5 w-3.5 accent-[#2528D0]"
                      />
                      Auto-Catat
                    </label>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={isSyncing}
                      onClick={() => void handleSyncAccount(acc)}
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                      {isSyncing ? 'Memindai...' : 'Pindai'}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* Manual Email Tester / .eml Importer */}
      {manualOpen && (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="ios-title text-base">Tempel Teks Email Bank atau Unggah File .eml</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Uji deteksi bank otomatis &amp; masukkan ke antrean transaksi kapan saja.
              </p>
            </div>
            <label className="ios-glass-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold cursor-pointer hover:border-[var(--border-strong)]">
              <Upload className="h-3.5 w-3.5 text-primary" />
              <span>Muat File .eml</span>
              <input type="file" accept=".eml,.txt" onChange={handleUploadEml} className="hidden" />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
              Isi Contoh Cepat:
            </span>
            {SAMPLE_BANK_EMAILS.map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => {
                  setManualFrom(s.from);
                  setManualSubject(s.subject);
                  setManualBody(s.body);
                }}
                className="ios-glass-pill rounded-full px-2.5 py-1 text-[11px] font-semibold text-primary hover:border-primary/40"
              >
                {s.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleParseManual} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                placeholder="Pengirim (mis. BCA <bca@bca.co.id>)"
                value={manualFrom}
                onChange={(e) => setManualFrom(e.target.value)}
                className="w-full rounded-2xl border border-border px-3.5 py-2.5 text-sm"
              />
              <input
                type="text"
                required
                placeholder="Subjek email notifikasi bank"
                value={manualSubject}
                onChange={(e) => setManualSubject(e.target.value)}
                className="w-full rounded-2xl border border-border px-3.5 py-2.5 text-sm"
              />
            </div>
            <textarea
              rows={4}
              required
              placeholder="Tempel isi email notifikasi transaksi dari m-Banking atau e-wallet di sini..."
              value={manualBody}
              onChange={(e) => setManualBody(e.target.value)}
              className="w-full rounded-2xl border border-border px-3.5 py-2.5 text-sm"
            />
            <div className="flex justify-end">
              <Button type="submit" variant="indigo" disabled={parsingManual}>
                <Inbox className="h-4 w-4" />
                {parsingManual ? 'Membaca Email...' : 'Baca & Deteksi Transaksi'}
              </Button>
            </div>
          </form>
        </Card>
      )}

      {/* Detected Transactions Review Queue */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="ios-title text-base sm:text-lg">
              Transaksi Terdeteksi dari Email ({filteredItems.length})
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Bank/e-wallet dan dompet tujuan dicocokkan otomatis — periksa lalu klik konfirmasi.
            </p>
          </div>
          {summary.pendingCount > 0 && (
            <Button
              type="button"
              size="sm"
              variant="indigo"
              disabled={confirmingAll}
              onClick={() => void handleConfirmAll()}
            >
              <CheckCheck className="h-4 w-4" />
              {confirmingAll
                ? 'Mencatat...'
                : `Konfirmasi Semua (${summary.pendingCount})`}
            </Button>
          )}
        </div>

        {/* Filter Bar */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className="rounded-2xl border border-border bg-surface px-3 py-2 text-xs font-semibold"
          >
            <option value="PENDING">Menunggu Konfirmasi</option>
            <option value="IMPORTED">Sudah Tercatat</option>
            <option value="DUPLICATE">Duplikat</option>
            <option value="IGNORED">Diabaikan</option>
            <option value="ALL">Semua Status</option>
          </select>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)}
            className="rounded-2xl border border-border bg-surface px-3 py-2 text-xs font-semibold"
          >
            <option value="ALL">Pemasukan &amp; Pengeluaran</option>
            <option value="INCOME">Hanya Pemasukan</option>
            <option value="EXPENSE">Hanya Pengeluaran</option>
          </select>

          <select
            value={bankFilter}
            onChange={(e) => setBankFilter(e.target.value)}
            className="rounded-2xl border border-border bg-surface px-3 py-2 text-xs font-semibold"
          >
            <option value="ALL">Semua Bank / E-Wallet</option>
            {detectedBanks.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>

          <select
            value={emailAccountFilter}
            onChange={(e) => setEmailAccountFilter(e.target.value)}
            className="rounded-2xl border border-border bg-surface px-3 py-2 text-xs font-semibold"
          >
            <option value="ALL">Semua Akun Email</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label} ({a.email})
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <p className="py-8 text-center text-xs text-[var(--text-secondary)]">
            Memuat transaksi email...
          </p>
        ) : filteredItems.length === 0 ? (
          <EmptyState
            title="Belum ada transaksi di filter ini"
            description="Aktifkan baca email akun login Anda di atas lalu klik Pindai Sekarang, atau gunakan tombol Tempel / Uji Email untuk mencoba."
          />
        ) : (
          <div className="space-y-3">
            {filteredItems.map((item) => {
              const isIncome = item.type === 'INCOME';
              const matchingCategories = categories.filter((c) => c.type === item.type);
              const chosenWallet = resolveWalletId(item);
              const chosenCategory = resolveCategoryId(item);

              return (
                <div
                  key={item.id}
                  className="rounded-2xl border border-[var(--hairline)] bg-surface-muted/45 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <span
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-white shadow-sm"
                        style={{ backgroundColor: item.bankColor || '#2528D0' }}
                      >
                        <Building2 className="h-5 w-5" />
                      </span>
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className="rounded-full px-2.5 py-0.5 text-[11px] font-bold text-white"
                            style={{ backgroundColor: item.bankColor || '#2528D0' }}
                          >
                            {item.detectedBank}
                          </span>
                          <span
                            className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                              isIncome
                                ? 'bg-income/15 text-income'
                                : 'bg-expense/15 text-expense'
                            }`}
                          >
                            {isIncome ? (
                              <ArrowDownLeft className="h-3 w-3" />
                            ) : (
                              <ArrowUpRight className="h-3 w-3" />
                            )}
                            {isIncome ? 'Pemasukan' : 'Pengeluaran'}
                          </span>
                          <span className="rounded-full bg-surface px-2 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)] border border-[var(--hairline)]">
                            Akurasi {item.confidence}%
                          </span>
                        </div>

                        <p className="font-bold text-sm leading-snug">{item.merchant}</p>
                        <p className="text-[11px] text-[var(--text-secondary)] truncate max-w-xl">
                          {item.transactionDate} • {item.subject}
                          {item.referenceNumber ? ` • Ref: ${item.referenceNumber}` : ''}
                        </p>
                        {item.emailAccount && (
                          <p className="text-[10px] text-primary font-medium">
                            Sumber email: {item.emailAccount.label} ({item.emailAccount.email})
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p
                        className={`text-base sm:text-lg font-bold tabular-nums ${
                          isIncome ? 'text-income' : 'text-expense'
                        }`}
                      >
                        {isIncome ? '+' : '-'}
                        {displayMoney(item.amount, item.currency)}
                      </p>
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                        {item.status === 'PENDING'
                          ? 'Menunggu'
                          : item.status === 'IMPORTED'
                            ? 'Tercatat'
                            : item.status === 'DUPLICATE'
                              ? 'Duplikat'
                              : 'Diabaikan'}
                      </span>
                    </div>
                  </div>

                  {item.status === 'PENDING' || item.status === 'DUPLICATE' ? (
                    <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[var(--hairline)] pt-3">
                      <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
                        <select
                          value={chosenWallet}
                          onChange={(e) =>
                            setSelectedWalletMap((prev) => ({ ...prev, [item.id]: e.target.value }))
                          }
                          aria-label="Dompet tujuan"
                          className="rounded-xl border border-border bg-surface px-2.5 py-1.5 text-xs font-medium"
                        >
                          {wallets.map((w) => (
                            <option key={w.id} value={w.id}>
                              Dompet: {w.name}
                            </option>
                          ))}
                        </select>
                        <select
                          value={chosenCategory}
                          onChange={(e) =>
                            setSelectedCategoryMap((prev) => ({
                              ...prev,
                              [item.id]: e.target.value,
                            }))
                          }
                          aria-label="Kategori transaksi"
                          className="rounded-xl border border-border bg-surface px-2.5 py-1.5 text-xs font-medium"
                        >
                          {matchingCategories.map((c) => (
                            <option key={c.id} value={c.id}>
                              Kategori: {c.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={() => void handleIgnoreItem(item.id)}
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Abaikan
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="indigo"
                          disabled={confirmingId === item.id}
                          onClick={() => void handleConfirmItem(item)}
                        >
                          <Check className="h-3.5 w-3.5" />
                          {confirmingId === item.id ? 'Mencatat...' : 'Konfirmasi & Catat'}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex justify-end border-t border-[var(--hairline)] pt-2">
                      <button
                        type="button"
                        onClick={() => void handleDeleteItem(item.id)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--text-secondary)] hover:text-expense"
                      >
                        <Trash2 className="h-3 w-3" />
                        Hapus dari daftar
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <ConnectEmailModal
        open={connectModalOpen}
        loginEmail={effectiveLoginEmail}
        prefillEmail={modalPrefillEmail}
        prefillLabel={modalPrefillLabel}
        gmailOAuthEnabled={gmailOAuthEnabled}
        wallets={wallets}
        onClose={() => setConnectModalOpen(false)}
        onConnectImap={handleConnectImap}
        onConnectGmailOAuth={handleConnectGmailOAuth}
      />
    </div>
  );
}
