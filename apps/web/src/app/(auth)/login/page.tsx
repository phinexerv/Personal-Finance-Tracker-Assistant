'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Fingerprint, Moon, Sun } from 'lucide-react';
import type { AuthTokens } from '@fintrack/api-client';
import { apiClient, hasStoredSession, saveWebTokens } from '@/lib/api';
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
import { SocialLoginButtons } from '@/components/auth/auth-extras';
import { Button, Card } from '@/components/ui/primitives';

export default function LoginPage() {
  const router = useRouter();
  const { toast, theme, toggleTheme, updateProfile } = useAppContext();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  // Biometric state
  const [biometricSupported, setBiometricSupported] = useState(false);
  const [biometricHintEmail, setBiometricHintEmail] = useState<string | null>(null);
  const [biometricLoading, setBiometricLoading] = useState(false);
  const [nativeGoogleBridge, setNativeGoogleBridge] = useState(false);
  const [nativeReturnUrl, setNativeReturnUrl] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const isBridge = params.get('native_google') === '1';
    setNativeGoogleBridge(isBridge);

    // Terima token hasil login Google dari Chrome Custom Tabs kembali ke APK Android
    // Mendukung baik query param (?native_callback=1&...) maupun hash (#native_callback=1&...)
    const consumeNativeCallback = (): boolean => {
      const searchParams = new URLSearchParams(window.location.search);
      const rawHash = window.location.hash.replace(/^#/, '');
      const hashParams = new URLSearchParams(rawHash);

      const isCallback =
        searchParams.get('native_callback') === '1' || hashParams.get('native_callback') === '1';
      if (!isCallback) return false;

      const accessToken = searchParams.get('access_token') || hashParams.get('access_token');
      const refreshToken = searchParams.get('refresh_token') || hashParams.get('refresh_token');
      window.history.replaceState(null, '', '/login');

      if (!accessToken || !refreshToken) return false;

      clearClientCache();
      saveWebTokens({ accessToken, refreshToken });
      try {
        window.sessionStorage.setItem('fintrack_auto_email_sync', '1');
      } catch {
        // ignore storage errors
      }
      apiClient
        .getMe()
        .then((userObj) => {
          const parsed = extractUserProfile(userObj);
          if (parsed) updateProfile(parsed);
        })
        .catch(() => undefined)
        .finally(() => {
          void fetchDashboardDeduplicated(() => apiClient.getDashboard()).catch(() => undefined);
          toast('Berhasil masuk dengan akun Google!', 'success');
          router.replace('/dashboard');
        });
      return true;
    };

    if (consumeNativeCallback()) return undefined;

    const onHashChange = () => {
      consumeNativeCallback();
    };
    window.addEventListener('hashchange', onHashChange);

    if (!isBridge && hasStoredSession()) {
      apiClient
        .ensureSession()
        .then((ok) => {
          if (ok) {
            router.replace('/dashboard');
          }
        })
        .catch(() => undefined);
    }

    const hint = getStoredBiometricHint();
    if (hint?.email) {
      setBiometricHintEmail(hint.email);
      setEmail(hint.email);
    }
    void isPlatformBiometricAvailable().then(setBiometricSupported);

    return () => {
      window.removeEventListener('hashchange', onHashChange);
    };
  }, [router, toast, updateProfile]);

  function finishLogin(userObj: Record<string, unknown>, tokens?: AuthTokens) {
    const isBridgeNow =
      nativeGoogleBridge ||
      (typeof window !== 'undefined' &&
        new URLSearchParams(window.location.search).get('native_google') === '1');

    // Jika halaman ini dibuka dari APK Android via Chrome Custom Tabs, kembalikan token ke APK
    if (isBridgeNow && tokens?.accessToken && tokens?.refreshToken) {
      const callbackUrl =
        `id.financefleur.app://auth-callback?native_callback=1` +
        `&access_token=${encodeURIComponent(tokens.accessToken)}` +
        `&refresh_token=${encodeURIComponent(tokens.refreshToken)}`;
      setNativeReturnUrl(callbackUrl);
      toast('Login berhasil! Mengalihkan kembali ke aplikasi Finance Fleur...', 'success');
      window.location.href = callbackUrl;
      return;
    }

    const parsed = extractUserProfile(userObj);
    if (parsed) updateProfile(parsed);
    void fetchDashboardDeduplicated(() => apiClient.getDashboard()).catch(() => undefined);
    try {
      window.sessionStorage.setItem('fintrack_post_login_intro', '1');
      window.sessionStorage.setItem('fintrack_auto_email_sync', '1');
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
      const res = await apiClient.login({ email: email.trim(), password, deviceName: 'Web Browser' });
      finishLogin(res.user, res.tokens);
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Login gagal', 'error');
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
      finishLogin(res.user, res.tokens);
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
          <h1 className="ios-title text-2xl mt-1">
            {nativeGoogleBridge ? 'Login Google untuk Aplikasi' : 'Masuk ke Finance Fleur'}
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            {nativeGoogleBridge
              ? 'Pilih akun Google yang ada di perangkat Anda, lalu otomatis kembali ke aplikasi Finance Fleur'
              : 'Kelola rekening bank, e-wallet, anggaran & target tabungan Anda'}
          </p>
        </div>

        {nativeReturnUrl && (
          <div className="rounded-2xl border border-income/30 bg-income/10 p-4 text-center space-y-3">
            <p className="text-sm font-bold text-income">Login Google Berhasil!</p>
            <p className="text-xs text-[var(--text-secondary)]">
              Tekan tombol di bawah jika aplikasi Finance Fleur belum terbuka otomatis.
            </p>
            <a
              href={nativeReturnUrl}
              className="inline-flex w-full items-center justify-center rounded-full bg-gradient-to-r from-[#2528D0] to-[#6366F1] px-4 py-3 text-sm font-bold text-white shadow-md"
            >
              Buka Aplikasi Finance Fleur
            </a>
          </div>
        )}

        {nativeGoogleBridge ? (
          !nativeReturnUrl && (
            <SocialLoginButtons
              disabled={loading || biometricLoading}
              nativeBridgeMode
              onAuthSuccess={finishLogin}
              onNotify={toast}
            />
          )
        ) : (
          <>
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
                  autoComplete="email"
                  placeholder="nama@email.com"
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
                  autoComplete="current-password"
                  placeholder="Masukkan password Anda"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-border px-3.5 py-2.5 text-sm"
                />
              </div>

              <Button type="submit" disabled={loading} className="w-full" size="lg">
                {loading ? 'Memproses...' : 'Masuk'}
              </Button>
            </form>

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
          </>
        )}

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
