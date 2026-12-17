'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Fingerprint, KeyRound, Mail, Moon, Sun } from 'lucide-react';
import { apiClient } from '@/lib/api';
import {
  clearClientCache,
  extractUserProfile,
  fetchDashboardDeduplicated,
} from '@/lib/cache';
import {
  assertBrowserPasskey,
  getStoredBiometricHint,
  isPlatformBiometricAvailable,
} from '@/lib/webauthn';
import { useAppContext } from '@/components/providers';
import { BrandLogo } from '@/components/ui/brand-logo';
import { OtpCodeInput, SocialLoginButtons } from '@/components/auth/auth-extras';
import { Button, Card } from '@/components/ui/primitives';

export default function LoginPage() {
  const router = useRouter();
  const { toast, theme, toggleTheme, updateProfile } = useAppContext();

  const [mode, setMode] = useState<'password' | 'otp'>('password');
  const [email, setEmail] = useState('demo@fintrack.id');
  const [password, setPassword] = useState('Demo1234!');
  const [loading, setLoading] = useState(false);

  // OTP state
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpPreview, setOtpPreview] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  // Biometric state
  const [biometricSupported, setBiometricSupported] = useState(false);
  const [biometricHintEmail, setBiometricHintEmail] = useState<string | null>(null);
  const [biometricLoading, setBiometricLoading] = useState(false);

  useEffect(() => {
    const hint = getStoredBiometricHint();
    if (hint?.email) {
      setBiometricHintEmail(hint.email);
      setEmail(hint.email);
    }
    void isPlatformBiometricAvailable().then(setBiometricSupported);
  }, []);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = window.setTimeout(() => setResendCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [resendCooldown]);

  function finishLogin(userObj: Record<string, unknown>) {
    const parsed = extractUserProfile(userObj);
    if (parsed) updateProfile(parsed);
    void fetchDashboardDeduplicated(() => apiClient.getDashboard()).catch(() => undefined);
    try {
      window.sessionStorage.setItem('fintrack_post_login_intro', '1');
    } catch {
      // ignore storage errors
    }
    toast('Selamat datang kembali di Finance Fleur!', 'success');
    router.replace('/dashboard');
  }

  async function onSubmitPassword(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      clearClientCache();
      const res = await apiClient.login({ email, password, deviceName: 'Web Browser' });
      finishLogin(res.user);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Login gagal', 'error');
    } finally {
      setLoading(false);
    }
  }

  async function handleSendOtp() {
    if (!email.trim()) {
      toast('Masukkan email Anda terlebih dahulu', 'error');
      return;
    }
    setLoading(true);
    try {
      const res = await apiClient.requestEmailOtp(email.trim(), 'LOGIN');
      setOtpSent(true);
      setOtpCode('');
      setResendCooldown(60);
      if (res.deliveryMode === 'preview' && res.previewOtp) {
        setOtpPreview(res.previewOtp);
        toast('Kode OTP siap (mode uji coba — email provider belum disetel)', 'info');
      } else {
        setOtpPreview(null);
        toast(`Kode OTP 6 digit telah dikirim ke ${res.email}`, 'success');
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Gagal mengirim kode OTP', 'error');
    } finally {
      setLoading(false);
    }
  }

  async function onSubmitOtp(e: React.FormEvent) {
    e.preventDefault();
    if (!otpSent) {
      await handleSendOtp();
      return;
    }
    if (otpCode.length !== 6) {
      toast('Masukkan 6 digit kode OTP', 'error');
      return;
    }
    setLoading(true);
    try {
      clearClientCache();
      const res = await apiClient.verifyEmailOtp(email.trim(), otpCode);
      finishLogin(res.user);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Verifikasi OTP gagal', 'error');
    } finally {
      setLoading(false);
    }
  }

  async function handleBiometricLogin() {
    setBiometricLoading(true);
    try {
      clearClientCache();
      const targetEmail = biometricHintEmail || email.trim() || undefined;
      const options = await apiClient.passkeyLoginOptions(targetEmail);
      const hint = getStoredBiometricHint();
      const allowIds =
        options.allowCredentialIds.length > 0
          ? options.allowCredentialIds
          : hint?.credentialId
            ? [hint.credentialId]
            : [];

      const assertion = await assertBrowserPasskey({
        challenge: options.challenge,
        allowCredentialIds: allowIds,
      });

      const res = await apiClient.passkeyLoginVerify({
        challengeToken: options.challengeToken,
        credentialId: assertion.credentialId,
        clientDataJSON: assertion.clientDataJSON,
        authenticatorData: assertion.authenticatorData,
        signature: assertion.signature,
        deviceName: assertion.deviceName,
      });
      finishLogin(res.user);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Gagal login biometrik. Pastikan sidik jari sudah diaktifkan di Pengaturan.';
      toast(msg, 'error');
    } finally {
      setBiometricLoading(false);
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
        {theme === 'dark' ? (
          <Sun className="h-4 w-4 text-amber-300" />
        ) : (
          <Moon className="h-4 w-4 text-primary" />
        )}
      </button>

      <Card className="ios-glass-strong ui-fade-up w-full max-w-md relative overflow-hidden space-y-5">
        <div className="pt-1 text-center">
          <div className="mb-3.5 flex justify-center">
            <BrandLogo size="lg" />
          </div>
          <p className="text-xs font-semibold text-primary">Personal Finance Assistant</p>
          <h1 className="ios-title text-2xl mt-1">Masuk ke Finance Fleur</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Kelola rekening bank, e-wallet, anggaran &amp; target tabungan Anda
          </p>
        </div>

        {/* Auth Mode Switcher: Password vs Email OTP */}
        <div className="grid grid-cols-2 gap-1.5 rounded-full bg-surface-muted p-1 border border-[var(--hairline)] text-xs font-semibold">
          <button
            type="button"
            onClick={() => setMode('password')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-full py-2 transition-all ${
              mode === 'password'
                ? 'bg-[#0B0D14] dark:bg-gradient-to-r dark:from-[#2528D0] dark:to-[#7C3AED] text-white shadow-sm'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <KeyRound className="h-3.5 w-3.5" />
            <span>Password</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('otp')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-full py-2 transition-all ${
              mode === 'otp'
                ? 'bg-[#0B0D14] dark:bg-gradient-to-r dark:from-[#2528D0] dark:to-[#7C3AED] text-white shadow-sm'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Mail className="h-3.5 w-3.5" />
            <span>Kode OTP Email</span>
          </button>
        </div>

        {mode === 'password' ? (
          <form onSubmit={onSubmitPassword} className="space-y-4">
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
              <div className="flex items-center justify-between">
                <label
                  htmlFor="password"
                  className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]"
                >
                  Password
                </label>
                <Link
                  href="/forgot-password"
                  className="text-xs font-semibold text-primary hover:underline"
                >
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
        ) : (
          <form onSubmit={onSubmitOtp} className="space-y-4">
            <div>
              <label
                htmlFor="otp-email"
                className="block text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]"
              >
                Email Terdaftar
              </label>
              <input
                id="otp-email"
                type="email"
                required
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setOtpSent(false);
                }}
                placeholder="nama@email.com"
                className="mt-1.5 w-full rounded-xl border border-border px-3.5 py-2.5 text-sm"
              />
            </div>

            {otpSent && (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--text-secondary)]">
                    Masukkan 6 Digit Kode OTP
                  </span>
                  <button
                    type="button"
                    disabled={resendCooldown > 0 || loading}
                    onClick={() => void handleSendOtp()}
                    className="font-semibold text-primary hover:underline disabled:opacity-50"
                  >
                    {resendCooldown > 0 ? `Kirim ulang (${resendCooldown}d)` : 'Kirim ulang'}
                  </button>
                </div>

                <OtpCodeInput value={otpCode} onChange={setOtpCode} disabled={loading} />

                {otpPreview && (
                  <div className="rounded-2xl border border-primary/30 bg-primary/10 px-3.5 py-2.5 text-xs">
                    <p className="font-semibold text-primary">
                      Kode OTP Uji Coba: <span className="tracking-widest font-mono">{otpPreview}</span>
                    </p>
                    <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
                      Pasang <code>RESEND_API_KEY</code> di Vercel API agar kode dikirim langsung ke inbox email.
                    </p>
                  </div>
                )}
              </div>
            )}

            <Button type="submit" disabled={loading} className="w-full" size="lg">
              {loading
                ? 'Memproses...'
                : otpSent
                  ? 'Verifikasi OTP & Masuk'
                  : 'Kirim Kode OTP ke Email'}
            </Button>
          </form>
        )}

        {/* Biometric Fingerprint / Face ID Quick Login */}
        {biometricSupported && (
          <Button
            type="button"
            variant="secondary"
            size="lg"
            disabled={biometricLoading || loading}
            onClick={() => void handleBiometricLogin()}
            className="w-full"
          >
            <Fingerprint className="h-4 w-4 text-primary" />
            <span>
              {biometricLoading
                ? 'Memverifikasi biometrik...'
                : 'Masuk dengan Sidik Jari / Face ID'}
            </span>
          </Button>
        )}

        {/* Google & Facebook Social Login */}
        <SocialLoginButtons
          disabled={loading || biometricLoading}
          onAuthSuccess={finishLogin}
          onNotify={toast}
        />

        <div className="space-y-1.5 pt-1 text-center text-sm text-[var(--text-secondary)]">
          <p>
            Belum punya akun?{' '}
            <Link href="/register" className="font-bold text-primary hover:underline">
              Daftar sekarang
            </Link>
          </p>
          <p className="text-[11px]">
            <Link href="/privacy" className="hover:underline">
              Kebijakan Privasi
            </Link>
          </p>
        </div>
      </Card>
    </div>
  );
}
