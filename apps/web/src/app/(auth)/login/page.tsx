'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Moon, Sun } from 'lucide-react';
import { apiClient } from '@/lib/api';
import { useAppContext } from '@/components/providers';
import { Button, Card } from '@/components/ui/primitives';

export default function LoginPage() {
  const router = useRouter();
  const { toast, theme, toggleTheme } = useAppContext();
  const [email, setEmail] = useState('demo@fintrack.id');
  const [password, setPassword] = useState('Demo1234!');
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      await apiClient.login({ email, password, deviceName: 'Web Browser' });
      toast('Selamat datang kembali di FinTrack!', 'success');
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
        className="p3-glass fixed right-5 top-5 rounded-xl p-2.5 text-primary hover:scale-105 transition-transform"
      >
        {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      </button>

      <Card className="p3-glass-strong w-full max-w-md relative overflow-hidden">
        <div className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-[#FF1F53] via-[#00D8FF] to-[#52EBFF]" />
        <div className="mb-6 pt-2 text-center">
          <div className="mx-auto mb-3.5 flex h-14 w-14 -skew-x-12 items-center justify-center rounded-xl bg-gradient-to-br from-[#00D8FF] via-[#1C88FF] to-[#0832A8] text-white text-xl font-black shadow-p3-glow border border-white/40">
            <span className="skew-x-12">FT</span>
          </div>
          <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-primary">
            Personal Finance Assistant
          </p>
          <h1 className="p3-title text-2xl mt-1">Masuk ke FinTrack</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Kelola keuangan pribadi & tanya asisten AI Anda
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

          <Button type="submit" disabled={loading} className="w-full uppercase italic tracking-wide" size="lg">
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
