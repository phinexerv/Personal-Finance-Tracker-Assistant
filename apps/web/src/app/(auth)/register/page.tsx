'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { apiClient, hasStoredSession } from '@/lib/api';
import {
  clearClientCache,
  extractUserProfile,
  fetchDashboardDeduplicated,
} from '@/lib/cache';
import { useAppContext } from '@/components/providers';
import { BrandLogo } from '@/components/ui/brand-logo';
import { OtpCodeInput, SocialLoginButtons } from '@/components/auth/auth-extras';
import { Button, Card } from '@/components/ui/primitives';

export default function RegisterPage() {
  const router = useRouter();
  const { toast, updateProfile } = useAppContext();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  // Post-register 6-digit OTP verification step
  const [step, setStep] = useState<'form' | 'otp'>('form');
  const [otpCode, setOtpCode] = useState('');
  const [otpPreview, setOtpPreview] = useState<string | null>(null);
  const [registeredUser, setRegisteredUser] = useState<Record<string, unknown> | null>(null);

  useEffect(() => {
    if (step === 'form' && hasStoredSession()) {
      apiClient
        .ensureSession()
        .then((ok) => {
          if (ok) router.replace('/dashboard');
        })
        .catch(() => undefined);
    }
  }, [router, step]);

  function enterDashboard(userObj: Record<string, unknown>) {
    const parsed = extractUserProfile(userObj);
    if (parsed) updateProfile(parsed);
    void fetchDashboardDeduplicated(() => apiClient.getDashboard()).catch(() => undefined);
    try {
      window.sessionStorage.setItem('fintrack_post_login_intro', '1');
    } catch {
      // ignore storage errors
    }
    router.replace('/dashboard');
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      clearClientCache();
      const res = await apiClient.register({ fullName, email, password, defaultCurrency: 'IDR' });
      setRegisteredUser(res.user);
      const otpRes = await apiClient.requestEmailOtp(email.trim(), 'REGISTER');
      if (otpRes.deliveryMode === 'preview' && otpRes.previewOtp) {
        setOtpPreview(otpRes.previewOtp);
      } else {
        setOtpPreview(null);
      }
      toast('Akun dibuat! Masukkan kode OTP 6 digit untuk verifikasi email.', 'success');
      setStep('otp');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Registrasi gagal', 'error');
    } finally {
      setLoading(false);
    }
  }

  async function onVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    if (otpCode.length !== 6) {
      toast('Masukkan 6 digit kode OTP', 'error');
      return;
    }
    setLoading(true);
    try {
      const res = await apiClient.verifyEmailOtp(email.trim(), otpCode);
      toast('Email berhasil diverifikasi! Selamat datang di Finance Fleur.', 'success');
      enterDashboard(res.user);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Kode OTP salah atau kedaluwarsa', 'error');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-transparent p-4">
      <Card className="ios-glass-strong ui-fade-up w-full max-w-md relative overflow-hidden space-y-5">
        <div className="pt-1 text-center">
          <div className="mb-3.5 flex justify-center">
            <BrandLogo size="lg" />
          </div>
          <p className="text-xs font-semibold text-primary">
            {step === 'form' ? 'Buat Akun Baru' : 'Verifikasi Email (OTP)'}
          </p>
          <h1 className="ios-title text-2xl mt-1">
            {step === 'form' ? 'Daftar Finance Fleur' : 'Masukkan Kode OTP'}
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            {step === 'form'
              ? 'Mulai catat keuangan dalam hitungan detik'
              : `Kode verifikasi 6 digit telah dikirim ke ${email}`}
          </p>
        </div>

        {step === 'form' ? (
          <>
            <form onSubmit={onSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="fullName"
                  className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]"
                >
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
                <label
                  htmlFor="email"
                  className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]"
                >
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
                <label
                  htmlFor="password"
                  className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]"
                >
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
                {loading ? 'Mendaftarkan...' : 'Daftar & Kirim OTP'}
              </Button>
            </form>

            <SocialLoginButtons
              disabled={loading}
              onAuthSuccess={(user) => {
                toast('Akun berhasil terhubung!', 'success');
                enterDashboard(user);
              }}
              onNotify={toast}
            />
          </>
        ) : (
          <form onSubmit={onVerifyOtp} className="space-y-4">
            <OtpCodeInput value={otpCode} onChange={setOtpCode} disabled={loading} />

            {otpPreview && (
              <div className="rounded-2xl border border-primary/30 bg-primary/10 px-3.5 py-2.5 text-xs">
                <p className="font-semibold text-primary">
                  Kode OTP Uji Coba: <span className="tracking-widest font-mono">{otpPreview}</span>
                </p>
                <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                  Tambahkan <code>RESEND_API_KEY</code> di Vercel API agar kode otomatis dikirim ke inbox.
                </p>
              </div>
            )}

            <Button type="submit" disabled={loading} className="w-full" size="lg">
              {loading ? 'Memverifikasi...' : 'Verifikasi & Masuk'}
            </Button>

            {registeredUser && (
              <button
                type="button"
                onClick={() => enterDashboard(registeredUser)}
                className="w-full text-center text-xs font-semibold text-[var(--text-secondary)] hover:text-primary"
              >
                Verifikasi nanti, masuk ke Beranda →
              </button>
            )}
          </form>
        )}

        <p className="text-center text-sm text-[var(--text-secondary)]">
          Sudah punya akun?{' '}
          <Link href="/login" className="font-bold text-primary hover:underline">
            Masuk
          </Link>
        </p>
      </Card>
    </div>
  );
}
