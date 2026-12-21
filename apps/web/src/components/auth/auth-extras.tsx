'use client';

import React, { useEffect, useRef, useState } from 'react';
import { apiClient } from '@/lib/api';
import { useAppContext } from '@/components/providers';

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (cfg: {
            client_id: string;
            callback: (resp: { credential?: string }) => void;
            use_fedcm_for_prompt?: boolean;
          }) => void;
          prompt: () => void;
          renderButton: (el: HTMLElement, opts: Record<string, unknown>) => void;
        };
      };
    };
    FB?: {
      init: (cfg: { appId: string; cookie: boolean; xfbml: boolean; version: string }) => void;
      login: (
        cb: (resp: { authResponse?: { accessToken?: string } }) => void,
        opts: { scope: string },
      ) => void;
    };
  }
}

export function OtpCodeInput({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
}) {
  const inputsRef = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] ?? '');

  function handleChange(idx: number, raw: string) {
    const clean = raw.replace(/\D/g, '');
    if (!clean) {
      const next = digits.map((d, i) => (i === idx ? '' : d)).join('');
      onChange(next);
      return;
    }
    if (clean.length > 1) {
      const merged = clean.slice(0, 6);
      onChange(merged);
      const focusIdx = Math.min(5, merged.length - 1);
      inputsRef.current[focusIdx]?.focus();
      return;
    }
    const nextArr = [...digits];
    nextArr[idx] = clean[0];
    onChange(nextArr.join(''));
    if (idx < 5) {
      inputsRef.current[idx + 1]?.focus();
    }
  }

  function handleKeyDown(idx: number, e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Backspace' && !digits[idx] && idx > 0) {
      inputsRef.current[idx - 1]?.focus();
    }
  }

  return (
    <div className="grid grid-cols-6 gap-2">
      {digits.map((digit, idx) => (
        <input
          key={idx}
          ref={(el) => {
            inputsRef.current[idx] = el;
          }}
          type="text"
          inputMode="numeric"
          maxLength={6}
          disabled={disabled}
          value={digit}
          aria-label={`Digit OTP ke-${idx + 1}`}
          onChange={(e) => handleChange(idx, e.target.value)}
          onKeyDown={(e) => handleKeyDown(idx, e)}
          className="h-12 w-full rounded-2xl border border-border text-center text-lg font-bold tabular-nums focus:border-primary"
        />
      ))}
    </div>
  );
}

function loadScriptOnce(src: string, id: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.getElementById(id) as HTMLScriptElement | null;
    if (existing) {
      if (existing.dataset.loaded === '1') {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error(`Gagal memuat SDK: ${id}`)), {
        once: true,
      });
      return;
    }
    const script = document.createElement('script');
    script.id = id;
    script.src = src;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      script.dataset.loaded = '1';
      resolve();
    };
    script.onerror = () => reject(new Error(`Gagal memuat SDK: ${id}`));
    document.head.appendChild(script);
  });
}

export function SocialLoginButtons({
  onAuthSuccess,
  onNotify,
  disabled,
}: {
  onAuthSuccess: (user: Record<string, unknown>) => void;
  onNotify: (msg: string, variant: 'success' | 'error' | 'info') => void;
  disabled?: boolean;
}) {
  const { theme } = useAppContext();
  const googleBtnRef = useRef<HTMLDivElement>(null);
  const onAuthSuccessRef = useRef(onAuthSuccess);
  const onNotifyRef = useRef(onNotify);
  onAuthSuccessRef.current = onAuthSuccess;
  onNotifyRef.current = onNotify;

  const [busyProvider, setBusyProvider] = useState<'google' | 'facebook' | null>(null);
  const [googleRendered, setGoogleRendered] = useState(false);
  const fbReadyRef = useRef(false);

  const googleClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? '';
  const facebookAppId = process.env.NEXT_PUBLIC_FACEBOOK_APP_ID ?? '';

  // Preload & initialize Facebook SDK so FB.login() runs synchronously on click (avoids popup blockers)
  useEffect(() => {
    if (!facebookAppId) return;
    let active = true;

    loadScriptOnce('https://connect.facebook.net/id_ID/sdk.js', 'facebook-jssdk')
      .then(() => {
        if (!active || !window.FB || fbReadyRef.current) return;
        window.FB.init({
          appId: facebookAppId,
          cookie: true,
          xfbml: false,
          version: 'v20.0',
        });
        fbReadyRef.current = true;
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, [facebookAppId]);

  // Render official Google Identity Services popup button when Client ID is configured
  // (works reliably on Brave, Safari, Chrome, Edge, and mobile without One Tap suppression)
  useEffect(() => {
    if (!googleClientId || !googleBtnRef.current) return;
    let active = true;

    loadScriptOnce('https://accounts.google.com/gsi/client', 'google-gsi-sdk')
      .then(() => {
        if (!active || !googleBtnRef.current || !window.google?.accounts?.id) return;

        window.google.accounts.id.initialize({
          client_id: googleClientId,
          use_fedcm_for_prompt: false,
          callback: async (resp) => {
            if (!resp.credential) return;
            setBusyProvider('google');
            try {
              const res = await apiClient.googleLogin(resp.credential, 'Web Google');
              onAuthSuccessRef.current(res.user);
            } catch (err) {
              onNotifyRef.current(
                err instanceof Error ? err.message : 'Login Google gagal',
                'error',
              );
            } finally {
              setBusyProvider(null);
            }
          },
        });

        googleBtnRef.current.innerHTML = '';
        const btnWidth = Math.min(360, Math.max(240, googleBtnRef.current.offsetWidth || 320));
        window.google.accounts.id.renderButton(googleBtnRef.current, {
          type: 'standard',
          theme: theme === 'dark' ? 'filled_black' : 'outline',
          size: 'large',
          shape: 'pill',
          text: 'continue_with',
          locale: 'id',
          width: btnWidth,
        });
        setGoogleRendered(true);
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, [googleClientId, theme]);

  async function handleGoogleFallbackClick() {
    if (!googleClientId) {
      onNotify(
        'Login Google siap aktif setelah NEXT_PUBLIC_GOOGLE_CLIENT_ID & GOOGLE_CLIENT_ID ditambahkan di Vercel.',
        'info',
      );
      return;
    }
    if (window.google?.accounts?.id) {
      window.google.accounts.id.prompt();
    }
  }

  function triggerFacebookLogin() {
    if (!window.FB) {
      onNotify('Facebook SDK belum siap. Silakan coba lagi.', 'error');
      setBusyProvider(null);
      return;
    }
    if (!fbReadyRef.current) {
      window.FB.init({
        appId: facebookAppId,
        cookie: true,
        xfbml: false,
        version: 'v20.0',
      });
      fbReadyRef.current = true;
    }
    window.FB.login(
      (resp) => {
        const token = resp.authResponse?.accessToken;
        if (!token) {
          setBusyProvider(null);
          return;
        }
        apiClient
          .facebookLogin(token, 'Web Facebook')
          .then((res) => onAuthSuccessRef.current(res.user))
          .catch((err) =>
            onNotifyRef.current(
              err instanceof Error ? err.message : 'Login Facebook gagal',
              'error',
            ),
          )
          .finally(() => setBusyProvider(null));
      },
      { scope: 'public_profile,email' },
    );
  }

  async function handleFacebookClick() {
    if (!facebookAppId) {
      onNotify(
        'Login Facebook siap aktif setelah Facebook App ID dipasang di Vercel.',
        'info',
      );
      return;
    }
    setBusyProvider('facebook');
    if (window.FB) {
      triggerFacebookLogin();
      return;
    }
    try {
      await loadScriptOnce('https://connect.facebook.net/id_ID/sdk.js', 'facebook-jssdk');
      triggerFacebookLogin();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal membuka Facebook Login', 'error');
      setBusyProvider(null);
    }
  }

  return (
    <div className="space-y-3">
      <div className="relative flex items-center justify-center">
        <div className="h-px flex-1 bg-[var(--hairline)]" />
        <span className="px-3 text-[11px] font-medium text-[var(--text-secondary)]">
          atau lanjutkan dengan
        </span>
        <div className="h-px flex-1 bg-[var(--hairline)]" />
      </div>

      <div className="space-y-2.5">
        {googleClientId ? (
          <div className="flex flex-col items-center">
            <div
              ref={googleBtnRef}
              className={`w-full flex justify-center min-h-[42px] ${
                disabled || busyProvider !== null ? 'opacity-60 pointer-events-none' : ''
              }`}
            />
            {busyProvider === 'google' && (
              <p className="mt-1 text-xs font-medium text-primary">Memverifikasi akun Google...</p>
            )}
            {!googleRendered && (
              <button
                type="button"
                disabled={disabled}
                onClick={() => void handleGoogleFallbackClick()}
                className="ios-glass-pill w-full flex items-center justify-center gap-2 rounded-full px-4 py-2.5 text-xs sm:text-sm font-semibold text-[var(--text-primary)]"
              >
                <span>Memuat Google Sign-In...</span>
              </button>
            )}
          </div>
        ) : (
          <button
            type="button"
            disabled={disabled || busyProvider !== null}
            onClick={() => void handleGoogleFallbackClick()}
            className="ios-glass-pill w-full flex items-center justify-center gap-2 rounded-full px-4 py-2.5 text-xs sm:text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] active:scale-[0.98] transition-all disabled:opacity-50"
          >
            <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45c-.28 1.48-1.12 2.74-2.38 3.58v2.98h3.85c2.25-2.07 3.57-5.12 3.57-8.59z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.96-1.07 7.95-2.91l-3.85-2.98c-1.07.72-2.44 1.15-4.1 1.15-3.15 0-5.82-2.13-6.77-4.99H1.25v3.08C3.22 21.29 7.29 24 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.23 14.27A7.24 7.24 0 0 1 4.85 12c0-.79.14-1.56.38-2.27V6.65H1.25A11.98 11.98 0 0 0 0 12c0 1.94.46 3.77 1.25 5.35l3.98-3.08z"
              />
              <path
                fill="#EA4335"
                d="M12 4.74c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0 7.29 0 3.22 2.71 1.25 6.65l3.98 3.08c.95-2.86 3.62-4.99 6.77-4.99z"
              />
            </svg>
            <span>Lanjutkan dengan Google</span>
          </button>
        )}

        <button
          type="button"
          disabled={disabled || busyProvider !== null}
          onClick={() => void handleFacebookClick()}
          className="ios-glass-pill w-full flex items-center justify-center gap-2 rounded-full px-4 py-2.5 text-xs sm:text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] active:scale-[0.98] transition-all disabled:opacity-50"
        >
          <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#1877F2"
              d="M24 12.07C24 5.41 18.63 0 12 0S0 5.4 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.04V9.41c0-3.02 1.8-4.7 4.54-4.7 1.31 0 2.69.24 2.69.24v2.97h-1.52c-1.5 0-1.96.93-1.96 1.89v2.26h3.33l-.53 3.49h-2.8V24C19.61 23.1 24 18.1 24 12.07z"
            />
          </svg>
          <span>{busyProvider === 'facebook' ? 'Memproses...' : 'Lanjutkan dengan Facebook'}</span>
        </button>
      </div>
    </div>
  );
}
