'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { apiClient } from '@/lib/api';
import { useAppContext } from '@/components/providers';
import { Button, Card } from '@/components/ui/primitives';

export default function ForgotPasswordPage() {
  const { toast } = useAppContext();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await apiClient.forgotPassword(email);
      toast(res.message, 'success');
      setSent(true);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal mengirim permintaan', 'error');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md">
        <h1 className="text-xl font-bold">Lupa Password</h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Masukkan email akun Anda untuk menerima tautan reset password.
        </p>

        {sent ? (
          <div className="mt-4 rounded-lg bg-emerald-500/10 p-4 text-sm text-emerald-700 dark:text-emerald-300">
            Jika email terdaftar, tautan reset password telah dikirim. Cek kotak masuk Anda.
          </div>
        ) : (
          <form onSubmit={onSubmit} className="mt-5 space-y-4">
            <input
              type="email"
              required
              placeholder="nama@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
            />
            <Button type="submit" disabled={loading} className="w-full">
              {loading ? 'Mengirim...' : 'Kirim Tautan Reset'}
            </Button>
          </form>
        )}

        <p className="mt-4 text-center text-sm">
          <Link href="/login" className="text-primary hover:underline">
            Kembali ke halaman masuk
          </Link>
        </p>
      </Card>
    </div>
  );
}
