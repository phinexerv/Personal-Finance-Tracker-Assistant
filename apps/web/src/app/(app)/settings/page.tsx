'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { SUPPORTED_CURRENCIES } from '@fintrack/shared';
import { apiClient } from '@/lib/api';
import { useAppContext } from '@/components/providers';
import { Button, Card } from '@/components/ui/primitives';

export default function SettingsPage() {
  const router = useRouter();
  const { theme, toggleTheme, toast } = useAppContext();
  const [fullName, setFullName] = useState('');
  const [defaultCurrency, setDefaultCurrency] = useState('IDR');
  const [notifyBudgetAlerts, setNotifyBudgetAlerts] = useState(true);
  const [notifyBillReminders, setNotifyBillReminders] = useState(true);
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [deletePassword, setDeletePassword] = useState('');

  useEffect(() => {
    apiClient
      .getSettings()
      .then((res) => {
        setFullName(String(res.fullName ?? ''));
        setDefaultCurrency(String(res.defaultCurrency ?? 'IDR'));
        setNotifyBudgetAlerts(Boolean(res.notifyBudgetAlerts ?? true));
        setNotifyBillReminders(Boolean(res.notifyBillReminders ?? true));
      })
      .catch(() => undefined);
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiClient.updateSettings({
        fullName,
        defaultCurrency,
        notifyBudgetAlerts,
        notifyBillReminders,
      });
      toast('Pengaturan berhasil disimpan', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan', 'error');
    }
  }

  async function handleLogoutAll() {
    await apiClient.logoutAll();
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
    a.download = 'fintrack-data-pribadi.json';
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
      <h1 className="p3-title text-2xl sm:text-3xl">Pengaturan & Privasi (UU PDP)</h1>

      <Card>
        <h2 className="p3-title text-base">Profil & Preferensi</h2>
        <form onSubmit={handleSave} className="mt-4 space-y-4">
          <div>
            <label className="block text-xs text-[var(--text-secondary)]">Nama Lengkap</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[var(--text-secondary)]">Mata Uang Default</label>
              <select
                value={defaultCurrency}
                onChange={(e) => setDefaultCurrency(e.target.value)}
                className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
              >
                {SUPPORTED_CURRENCIES.map((cur) => (
                  <option key={cur} value={cur}>
                    {cur}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[var(--text-secondary)]">Tema Tampilan</label>
              <Button type="button" variant="secondary" onClick={toggleTheme} className="mt-1 w-full">
                Tema: {theme === 'dark' ? 'Dark Hour (Gelap)' : 'Iwatodai (Terang)'}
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
          <Button type="submit">Simpan Perubahan</Button>
        </form>
      </Card>

      <Card className="space-y-3">
        <h2 className="p3-title text-base">Keamanan & Hak Data (UU PDP)</h2>
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" onClick={handleExportUuPdp}>
            Ekspor Semua Data (JSON)
          </Button>
          <Button variant="secondary" onClick={handleLogoutAll}>
            Logout Semua Perangkat
          </Button>
        </div>
      </Card>

      <Card className="border-[#FF1F53]/50 border-l-4 border-l-[#FF1F53]">
        <h2 className="p3-title text-base text-[#FF3B6B]">Zona Berbahaya — Hapus Akun Permanen</h2>
        <p className="mt-1 text-xs text-[var(--text-secondary)]">
          Seluruh transaksi, dompet, anggaran, target, dan riwayat AI Anda akan dihapus permanen sesuai hak penghapusan UU PDP.
        </p>
        <form onSubmit={handleDeleteAccount} className="mt-4 space-y-3">
          <input
            type="text"
            placeholder='Ketik "HAPUS AKUN" untuk konfirmasi'
            value={deleteConfirm}
            onChange={(e) => setDeleteConfirm(e.target.value)}
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
          />
          <input
            type="password"
            placeholder="Masukkan password akun Anda"
            value={deletePassword}
            onChange={(e) => setDeletePassword(e.target.value)}
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
          />
          <Button type="submit" variant="danger">
            Hapus Akun Permanen
          </Button>
        </form>
      </Card>
    </div>
  );
}
