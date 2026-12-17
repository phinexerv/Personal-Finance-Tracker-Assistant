'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Moon, Sun } from 'lucide-react';
import { apiClient } from '@/lib/api';
import {
  clearClientCache,
  extractUserProfile,
  fetchDashboardDeduplicated,
} from '@/lib/cache';
import { useAppContext } from '@/components/providers';
import { BrandLogo } from '@/components/ui/brand-logo';
import { Button, Card } from '@/components/ui/primitives';

export default function LoginPage() {
  const router = useRouter();
  const { toast, theme, toggleTheme, updateProfile } = useAppContext();
  const [email, setEmail] = useState('demo@fintrack.id');
  const [password, setPassword] = useState('Demo1234!');
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      clearClientCache();
      const res = await apiClient.login({ email, password, deviceName: 'Web Browser' });
      const parsed = extractUserProfile(res.user);
      if (parsed) updateProfile(parsed);
      // Warm dashboard data immediately during route transition
      void fetchDashboardDeduplicated(() => apiClient.getDashboard()).catch(() => undefined);
      try {
        window.sessionStorage.setItem('fintrack_post_login_intro', '1');
      } catch {
        // ignore storage errors
      }
      toast('Selamat datang kembali di Finance Fleur!', 'success');
      router.replace('/dashboard');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Login gagal', 'error');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-transparent p-4 relative">
      <button
        type="button"
        onClick={toggleTheme}
        aria-label="Ubah tema"
        className="ios-glass-pill fixed right-5 top-5 rounded-full p-2.5 text-[var(--text-primary)] hover:scale-105 transition-transform"
      >
        {theme === 'dark' ? <Sun className="h-4 w-4 text-amber-300" /> : <Moon className="h-4 w-4 text-primary" />}
      </button>

      <Card className="ios-glass-strong ui-fade-up w-full max-w-md relative overflow-hidden">
        <div className="mb-6 pt-1 text-center">
          <div className="mb-3.5 flex justify-center">
            <BrandLogo size="lg" />
          </div>
          <p className="text-xs font-semibold text-primary">
            Personal Finance Assistant
          </p>
          <h1 className="ios-title text-2xl mt-1">Masuk ke Finance Fleur</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Kelola rekening bank, e-wallet, anggaran & target tabungan Anda
          </p>
        </div>

        <form onSubmit={onSubmit} className="space-y-4">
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
            <div className="flex items-center justify-between">
              <label htmlFor="password" className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Password
              </label>
              <Link href="/forgot-password" className="text-xs font-semibold text-primary hover:underline">
                Lupa password?
              </Link>
            </div>
            <input
              id="password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-border px-3.5 py-2.5 text-sm"
            />
          </div>

          <Button type="submit" disabled={loading} className="w-full" size="lg">
            {loading ? 'Memproses...' : 'Masuk'}
          </Button>
        </form>

        <p className="mt-5 text-center text-sm text-[var(--text-secondary)]">
          Belum punya akun?{' '}
          <Link href="/register" className="font-bold text-primary hover:underline">
            Daftar sekarang
          </Link>
        </p>
      </Card>
    </div>
  );
}
