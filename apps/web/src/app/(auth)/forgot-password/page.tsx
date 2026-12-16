'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { apiClient } from '@/lib/api';
import { useAppContext } from '@/components/providers';
import { BrandLogo } from '@/components/ui/brand-logo';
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
    <div className="min-h-screen flex items-center justify-center bg-transparent p-4">
      <Card className="ios-glass-strong ui-fade-up w-full max-w-md relative overflow-hidden">
        <div className="pt-1 text-center">
          <div className="mb-3 flex justify-center">
            <BrandLogo size="md" />
          </div>
          <h1 className="ios-title text-xl">Lupa Password</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Masukkan email akun Anda untuk menerima tautan reset password.
          </p>
        </div>

        {sent ? (
          <div className="mt-4 rounded-xl border border-income/40 bg-income/10 p-4 text-sm text-income">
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
              className="w-full rounded-xl border border-border px-3.5 py-2.5 text-sm"
            />
            <Button type="submit" disabled={loading} className="w-full">
              {loading ? 'Mengirim...' : 'Kirim Tautan Reset'}
            </Button>
          </form>
        )}

        <p className="mt-4 text-center text-sm">
          <Link href="/login" className="font-semibold text-primary hover:underline">
            Kembali ke halaman masuk
          </Link>
        </p>
      </Card>
    </div>
  );
}
