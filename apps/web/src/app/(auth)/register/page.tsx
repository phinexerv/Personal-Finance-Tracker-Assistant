'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { apiClient } from '@/lib/api';
import {
  clearClientCache,
  extractUserProfile,
  fetchDashboardDeduplicated,
} from '@/lib/cache';
import { useAppContext } from '@/components/providers';
import { BrandLogo } from '@/components/ui/brand-logo';
import { Button, Card } from '@/components/ui/primitives';

export default function RegisterPage() {
  const router = useRouter();
  const { toast, updateProfile } = useAppContext();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      clearClientCache();
      const res = await apiClient.register({ fullName, email, password, defaultCurrency: 'IDR' });
      const parsed = extractUserProfile(res.user);
      if (parsed) updateProfile(parsed);
      void fetchDashboardDeduplicated(() => apiClient.getDashboard()).catch(() => undefined);
      try {
        window.sessionStorage.setItem('fintrack_post_login_intro', '1');
      } catch {
        // ignore storage errors
      }
      toast('Akun berhasil dibuat! Kategori bawaan telah disiapkan.', 'success');
      router.replace('/dashboard');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Registrasi gagal', 'error');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-transparent p-4">
      <Card className="ios-glass-strong ui-fade-up w-full max-w-md relative overflow-hidden">
        <div className="pt-1 text-center">
          <div className="mb-3.5 flex justify-center">
            <BrandLogo size="lg" />
          </div>
          <p className="text-xs font-semibold text-primary">Buat Akun Baru</p>
          <h1 className="ios-title text-2xl mt-1">Daftar Finance Fleur</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Mulai catat keuangan dalam hitungan detik
          </p>
        </div>

        <form onSubmit={onSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="fullName" className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              Nama Lengkap
            </label>
            <input
              id="fullName"
              type="text"
              required
              minLength={2}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-border px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label htmlFor="email" className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              Email
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-border px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label htmlFor="password" className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              Password
            </label>
            <input
              id="password"
              type="password"
              required
              minLength={8}
              placeholder="Min. 8 karakter, huruf besar, kecil & angka"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-border px-3.5 py-2.5 text-sm"
            />
          </div>

          <Button type="submit" disabled={loading} className="w-full" size="lg">
            {loading ? 'Mendaftarkan...' : 'Daftar'}
          </Button>
        </form>

        <p className="mt-5 text-center text-sm text-[var(--text-secondary)]">
          Sudah punya akun?{' '}
          <Link href="/login" className="font-bold text-primary hover:underline">
            Masuk
          </Link>
        </p>
      </Card>
    </div>
  );
}
