'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Camera,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  Fingerprint,
  LogOut,
  Share,
  ShieldCheck,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { SUPPORTED_CURRENCIES } from '@fintrack/shared';
import { apiClient } from '@/lib/api';
import { clearClientCache } from '@/lib/cache';
import {
  createBrowserPasskey,
  isPlatformBiometricAvailable,
  setStoredBiometricHint,
} from '@/lib/webauthn';
import { useAppContext } from '@/components/providers';
import { BrandLogo } from '@/components/ui/brand-logo';
import { Button, Card } from '@/components/ui/primitives';

function resizeImageToDataUrl(file: File, size = 256): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak didukung'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Gagal memproses gambar'));
          return;
        }
        // Center-crop square
        const side = Math.min(img.width, img.height);
        const sx = (img.width - side) / 2;
        const sy = (img.height - side) / 2;
        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  return parts
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

export default function SettingsPage() {
  const router = useRouter();
  const {
    theme,
    toggleTheme,
    hideBalances,
    toggleHideBalances,
    canInstallApp,
    isAppInstalled,
    isIosDevice,
    promptInstallApp,
    toast,
    triggerRefresh,
    updateProfile,
  } = useAppContext();
  const [showManualInstallGuide, setShowManualInstallGuide] = useState(false);
  const [installingApp, setInstallingApp] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [defaultCurrency, setDefaultCurrency] = useState('IDR');
  const [notifyBudgetAlerts, setNotifyBudgetAlerts] = useState(true);
  const [notifyBillReminders, setNotifyBillReminders] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [deletePassword, setDeletePassword] = useState('');

  // Biometric Passkey management state
  const [biometricSupported, setBiometricSupported] = useState(false);
  const [passkeys, setPasskeys] = useState<
    Array<{ id: string; credentialId: string; label: string; createdAt: string }>
  >([]);
  const [enrollingBiometric, setEnrollingBiometric] = useState(false);

  useEffect(() => {
    void isPlatformBiometricAvailable().then(setBiometricSupported);
    apiClient
      .passkeyList()
      .then(setPasskeys)
      .catch(() => undefined);
    apiClient
      .getSettings()
      .then((res) => {
        setFullName(String(res.fullName ?? ''));
        setEmail(String(res.email ?? ''));
        setAvatarUrl(typeof res.avatarUrl === 'string' && res.avatarUrl ? res.avatarUrl : null);
        setDefaultCurrency(String(res.defaultCurrency ?? 'IDR'));
        setNotifyBudgetAlerts(Boolean(res.notifyBudgetAlerts ?? true));
        setNotifyBillReminders(Boolean(res.notifyBillReminders ?? true));
      })
      .catch(() => undefined);
  }, []);

  async function handleEnableBiometric() {
    setEnrollingBiometric(true);
    try {
      const options = await apiClient.passkeyRegisterOptions();
      const created = await createBrowserPasskey({
        challenge: options.challenge,
        user: options.user,
      });
      await apiClient.passkeyRegisterVerify({
        challengeToken: options.challengeToken,
        credentialId: created.credentialId,
        publicKeySpki: created.publicKeySpki,
        clientDataJSON: created.clientDataJSON,
        label: created.label,
      });
      setStoredBiometricHint({
        email: options.user.email,
        credentialId: created.credentialId,
        label: created.label,
        enabledAt: new Date().toISOString(),
      });
      const updated = await apiClient.passkeyList();
      setPasskeys(updated);
      toast('Login Sidik Jari / Face ID berhasil diaktifkan untuk perangkat ini!', 'success');
    } catch (err) {
      toast(
        err instanceof Error ? err.message : 'Gagal mengaktifkan login biometrik',
        'error',
      );
    } finally {
      setEnrollingBiometric(false);
    }
  }

  async function handleRevokePasskey(id: string) {
    try {
      await apiClient.passkeyRevoke(id);
      const next = passkeys.filter((p) => p.id !== id);
      setPasskeys(next);
      if (next.length === 0) {
        setStoredBiometricHint(null);
      }
      toast('Perangkat biometrik berhasil dicabut.', 'info');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal mencabut biometrik', 'error');
    }
  }

  async function handleAvatarSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast('Pilih file gambar (JPG, PNG, atau WebP)', 'error');
      return;
    }
    try {
      const dataUrl = await resizeImageToDataUrl(file, 256);
      setAvatarUrl(dataUrl);
      toast('Foto siap disimpan — klik Simpan Perubahan', 'info');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal memproses foto', 'error');
    } finally {
      e.target.value = '';
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiClient.updateSettings({
        fullName,
        avatarUrl,
        defaultCurrency,
        notifyBudgetAlerts,
        notifyBillReminders,
      });
      updateProfile({ fullName: fullName.trim(), email, avatarUrl });
      triggerRefresh();
      toast('Profil & pengaturan berhasil disimpan', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleInstallApp() {
    if (isAppInstalled) {
      toast('Finance Fleur sudah terpasang sebagai aplikasi di perangkat ini.', 'info');
      return;
    }
    if (!canInstallApp) {
      setShowManualInstallGuide((v) => !v);
      return;
    }
    setInstallingApp(true);
    try {
      const outcome = await promptInstallApp();
      if (outcome === 'accepted') {
        toast('Finance Fleur berhasil dipasang di perangkat Anda!', 'success');
      } else if (outcome === 'dismissed') {
        toast('Instalasi aplikasi dibatalkan.', 'info');
      } else {
        setShowManualInstallGuide(true);
      }
    } finally {
      setInstallingApp(false);
    }
  }

  async function handleLogout() {
    await apiClient.logout();
    clearClientCache();
    toast('Berhasil logout dari perangkat ini', 'info');
    router.replace('/login');
  }

  async function handleLogoutAll() {
    await apiClient.logoutAll();
    clearClientCache();
    toast('Berhasil logout dari semua perangkat', 'info');
    router.replace('/login');
  }

  async function handleExportUuPdp() {
    const tokens = window.localStorage.getItem('fintrack_tokens_v1');
    const accessToken = tokens ? (JSON.parse(tokens) as { accessToken?: string }).accessToken : '';
    const base = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';
    const res = await fetch(`${base}/settings/export-data`, {
      method: 'POST',
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
    });
    const blob = await res.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'finance-fleur-data-pribadi.json';
    a.click();
    toast('Seluruh data akun berhasil diekspor (UU PDP)', 'success');
  }

  async function handleDeleteAccount(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiClient.deleteAccountPermanently(deleteConfirm, deletePassword || undefined);
      window.localStorage.removeItem('fintrack_tokens_v1');
      toast('Akun dan seluruh data berhasil dihapus permanen', 'info');
      router.replace('/login');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal menghapus akun', 'error');
    }
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <h1 className="ios-title text-2xl sm:text-3xl">Pengaturan & Profil</h1>

      <Card>
        <h2 className="ios-title text-base">Profil & Preferensi</h2>
        <form onSubmit={handleSave} className="mt-4 space-y-5">
          {/* Profile Photo Picker */}
          <div className="flex flex-wrap items-center gap-4 pb-2 border-b border-[var(--hairline)]">
            <div className="relative">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={fullName || 'Foto Profil'}
                  className="h-20 w-20 rounded-full object-cover ring-2 ring-white/85 dark:ring-white/25 shadow-md"
                />
              ) : (
                <div className="flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-[#0A0F4D] via-[#2528D0] to-[#7C3AED] text-xl font-bold text-white shadow-ios-glow ring-2 ring-white/80 dark:ring-white/25">
                  {getInitials(fullName || 'U')}
                </div>
              )}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                aria-label="Ubah foto profil"
                className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full bg-[#0B0D14] dark:bg-white text-white dark:text-[#0B0D14] shadow-md hover:scale-105 transition-transform"
              >
                <Camera className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="space-y-1.5">
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                {fullName || 'Foto Profil Anda'}
              </p>
              {email && <p className="text-xs text-[var(--text-secondary)]">{email}</p>}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Camera className="h-3.5 w-3.5" />
                  Pilih Foto
                </Button>
                {avatarUrl && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setAvatarUrl(null)}
                    className="text-expense hover:text-expense"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Hapus Foto
                  </Button>
                )}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleAvatarSelect}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)]">
              Nama Lengkap (ditampilkan di pojok kiri atas sidebar)
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="mt-1.5 w-full rounded-2xl border border-border bg-background px-3.5 py-2.5 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)]">
                Mata Uang Default
              </label>
              <select
                value={defaultCurrency}
                onChange={(e) => setDefaultCurrency(e.target.value)}
                className="mt-1.5 w-full rounded-2xl border border-border bg-background px-3.5 py-2.5 text-sm"
              >
                {SUPPORTED_CURRENCIES.map((cur) => (
                  <option key={cur} value={cur}>
                    {cur}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)]">
                Tema Tampilan
              </label>
              <Button
                type="button"
                variant="secondary"
                onClick={toggleTheme}
                className="mt-1.5 w-full"
              >
                Tema: {theme === 'dark' ? 'Dark Glass (Gelap)' : 'Pearl Glass (Terang)'}
              </Button>
            </div>
          </div>

          <div className="space-y-2 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={notifyBudgetAlerts}
                onChange={(e) => setNotifyBudgetAlerts(e.target.checked)}
              />
              Peringatan anggaran di 80% dan 100%
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={notifyBillReminders}
                onChange={(e) => setNotifyBillReminders(e.target.checked)}
              />
              Pengingat tagihan jatuh tempo
            </label>
          </div>

          <Button type="submit" disabled={saving}>
            {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
          </Button>
        </form>
      </Card>

      <Card className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="ios-title text-base flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-primary" />
              Privasi Saldo &amp; Login Biometrik
            </h2>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Sembunyikan angka saldo di tempat umum atau aktifkan masuk cepat memakai Sidik Jari /
              Face ID / Windows Hello.
            </p>
          </div>
        </div>

        {/* Hide Balance Privacy Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--hairline)] bg-surface-muted/45 px-4 py-3">
          <div className="flex items-center gap-3">
            <span className="ios-glass-pill flex h-9 w-9 items-center justify-center rounded-full text-primary">
              {hideBalances ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </span>
            <div>
              <p className="text-sm font-semibold">Mode Sembunyikan Saldo</p>
              <p className="text-xs text-[var(--text-secondary)]">
                {hideBalances
                  ? 'Aktif — semua saldo & nominal ditampilkan sebagai Rp. •••••••'
                  : 'Nonaktif — saldo tampil normal'}
              </p>
            </div>
          </div>
          <Button type="button" variant="secondary" size="sm" onClick={toggleHideBalances}>
            {hideBalances ? 'Tampilkan Saldo' : 'Sembunyikan Saldo'}
          </Button>
        </div>

        {/* Biometric Passkey Enrollment */}
        <div className="space-y-3 rounded-2xl border border-[var(--hairline)] bg-surface-muted/45 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="ios-glass-pill flex h-9 w-9 items-center justify-center rounded-full text-primary">
                <Fingerprint className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-semibold">Login Biometrik (Sidik Jari / Face ID)</p>
                <p className="text-xs text-[var(--text-secondary)]">
                  {biometricSupported
                    ? 'Perangkat ini mendukung WebAuthn Passkey biometrik.'
                    : 'Gunakan browser Chrome/Safari/Edge di perangkat dengan sensor sidik jari atau Face ID.'}
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="indigo"
              size="sm"
              disabled={!biometricSupported || enrollingBiometric}
              onClick={() => void handleEnableBiometric()}
            >
              <Fingerprint className="h-3.5 w-3.5" />
              {enrollingBiometric ? 'Mendaftarkan...' : 'Aktifkan Sidik Jari / Face ID'}
            </Button>
          </div>

          {passkeys.length > 0 && (
            <div className="space-y-2 border-t border-[var(--hairline)] pt-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Perangkat Biometrik Terdaftar ({passkeys.length})
              </p>
              {passkeys.map((pk) => (
                <div
                  key={pk.id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-background/60 px-3 py-2 text-xs"
                >
                  <div>
                    <p className="font-semibold text-[var(--text-primary)]">{pk.label}</p>
                    <p className="text-[11px] text-[var(--text-secondary)]">
                      Terdaftar {pk.createdAt.slice(0, 10)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleRevokePasskey(pk.id)}
                    className="rounded-full px-2.5 py-1 text-[11px] font-semibold text-expense hover:bg-expense/10"
                  >
                    Cabut
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </Card>

      {/* Install App (PWA) Card */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <BrandLogo size="sm" />
            <div>
              <div className="flex items-center gap-2">
                <h2 className="ios-title text-base">Install Aplikasi Finance Fleur</h2>
                {isAppInstalled && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-income/15 px-2.5 py-0.5 text-[11px] font-bold text-income">
                    <CheckCircle2 className="h-3 w-3" />
                    Terpasang
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                {isAppInstalled
                  ? 'Finance Fleur sudah berjalan dalam mode aplikasi layar penuh di perangkat ini.'
                  : 'Pasang di layar utama HP atau desktop agar terbuka cepat layaknya aplikasi native tanpa address bar.'}
              </p>
            </div>
          </div>

          {!isAppInstalled && (
            <Button
              type="button"
              variant="indigo"
              size="sm"
              disabled={installingApp}
              onClick={() => void handleInstallApp()}
            >
              <Download className="h-3.5 w-3.5" />
              {installingApp
                ? 'Memasang...'
                : canInstallApp
                  ? 'Install Aplikasi'
                  : 'Cara Install Aplikasi'}
            </Button>
          )}
        </div>

        {!isAppInstalled && (showManualInstallGuide || isIosDevice) && (
          <div className="rounded-2xl border border-[var(--hairline)] bg-surface-muted/45 p-3.5 text-xs text-[var(--text-secondary)] space-y-2">
            {isIosDevice ? (
              <>
                <p className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                  <Smartphone className="h-3.5 w-3.5 text-primary" />
                  Cara Install di iPhone / iPad (Safari):
                </p>
                <ol className="list-decimal pl-4 space-y-1">
                  <li>
                    Ketuk ikon <strong className="text-[var(--text-primary)]">Bagikan (Share)</strong>{' '}
                    <Share className="inline h-3 w-3 text-primary" /> di bagian bawah Safari.
                  </li>
                  <li>
                    Gulir lalu pilih{' '}
                    <strong className="text-[var(--text-primary)]">
                      &ldquo;Tambahkan ke Layar Utama&rdquo;
                    </strong>{' '}
                    (<em>Add to Home Screen</em>).
                  </li>
                  <li>
                    Ketuk <strong className="text-[var(--text-primary)]">Tambah</strong> — ikon
                    Finance Fleur langsung muncul di Home Screen Anda.
                  </li>
                </ol>
              </>
            ) : (
              <>
                <p className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                  <Smartphone className="h-3.5 w-3.5 text-primary" />
                  Cara Install di Chrome / Edge / Brave (HP &amp; Desktop):
                </p>
                <ol className="list-decimal pl-4 space-y-1">
                  <li>
                    Di <strong className="text-[var(--text-primary)]">Desktop</strong>: klik ikon{' '}
                    <strong className="text-[var(--text-primary)]">Install (komputer/+)</strong> di
                    ujung kanan address bar browser.
                  </li>
                  <li>
                    Di <strong className="text-[var(--text-primary)]">Android</strong>: ketuk menu{' '}
                    <strong className="text-[var(--text-primary)]">⋮</strong> di pojok kanan atas
                    → pilih <strong className="text-[var(--text-primary)]">Install app</strong> /{' '}
                    <em>Tambahkan ke layar utama</em>.
                  </li>
                </ol>
              </>
            )}
          </div>
        )}
      </Card>

      <Card className="space-y-3">
        <h2 className="ios-title text-base">Keamanan &amp; Hak Data (UU PDP)</h2>
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" onClick={() => void handleLogout()}>
            <LogOut className="h-4 w-4" />
            Logout
          </Button>
          <Button variant="secondary" onClick={() => void handleLogoutAll()}>
            Logout Semua Perangkat
          </Button>
          <Button variant="secondary" onClick={handleExportUuPdp}>
            Ekspor Semua Data (JSON)
          </Button>
        </div>
      </Card>

      <Card className="border-expense/40">
        <h2 className="ios-title text-base text-expense">Zona Berbahaya — Hapus Akun Permanen</h2>
        <p className="mt-1 text-xs text-[var(--text-secondary)]">
          Seluruh transaksi, dompet, anggaran, dan target tabungan Anda akan dihapus permanen sesuai hak penghapusan UU PDP.
        </p>
        <form onSubmit={handleDeleteAccount} className="mt-4 space-y-3">
          <input
            type="text"
            placeholder='Ketik "HAPUS AKUN" untuk konfirmasi'
            value={deleteConfirm}
            onChange={(e) => setDeleteConfirm(e.target.value)}
            className="w-full rounded-2xl border border-border bg-background px-3.5 py-2.5 text-sm"
          />
          <input
            type="password"
            placeholder="Masukkan password akun Anda"
            value={deletePassword}
            onChange={(e) => setDeletePassword(e.target.value)}
            className="w-full rounded-2xl border border-border bg-background px-3.5 py-2.5 text-sm"
          />
          <Button type="submit" variant="danger">
            Hapus Akun Permanen
          </Button>
        </form>
      </Card>
    </div>
  );
}
