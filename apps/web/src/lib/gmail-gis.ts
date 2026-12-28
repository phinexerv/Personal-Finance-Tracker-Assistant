'use client';

interface GoogleTokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

interface GoogleOAuth2Client {
  requestAccessToken: (overrideConfig?: { prompt?: string; hint?: string }) => void;
}

interface GoogleOAuth2Namespace {
  initTokenClient: (config: {
    client_id: string;
    scope: string;
    hint?: string;
    prompt?: string;
    callback: (resp: GoogleTokenResponse) => void;
    error_callback?: (err: { type?: string; message?: string }) => void;
  }) => GoogleOAuth2Client;
}

const GMAIL_GIS_FLAG_KEY = 'fintrack_login_gmail_gis_v1';
const GMAIL_READONLY_SCOPE = 'https://www.googleapis.com/auth/gmail.readonly';

export function isLoginGmailGisEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(GMAIL_GIS_FLAG_KEY) === '1';
  } catch {
    return false;
  }
}

export function setLoginGmailGisEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (enabled) window.localStorage.setItem(GMAIL_GIS_FLAG_KEY, '1');
    else window.localStorage.removeItem(GMAIL_GIS_FLAG_KEY);
  } catch {
    // ignore storage errors
  }
}

function getGoogleOAuth2(): GoogleOAuth2Namespace | null {
  if (typeof window === 'undefined') return null;
  return (
    (window as unknown as { google?: { accounts?: { oauth2?: GoogleOAuth2Namespace } } }).google
      ?.accounts?.oauth2 ?? null
  );
}

export function preloadGoogleGsiScript(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (getGoogleOAuth2()) return Promise.resolve();

  return new Promise((resolve, reject) => {
    const id = 'google-gsi-sdk';
    const existing = document.getElementById(id) as HTMLScriptElement | null;
    if (existing) {
      if (existing.dataset.loaded === '1' || getGoogleOAuth2()) {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Gagal memuat Google SDK')), {
        once: true,
      });
      return;
    }

    const script = document.createElement('script');
    script.id = id;
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => {
      script.dataset.loaded = '1';
      resolve();
    };
    script.onerror = () => reject(new Error('Gagal memuat Google SDK'));
    document.head.appendChild(script);
  });
}

function openTokenRequest(
  oauth2: GoogleOAuth2Namespace,
  clientId: string,
  loginEmail: string | null | undefined,
  silent: boolean,
): Promise<{ accessToken: string; expiresInSeconds: number }> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(
        new Error(
          'Permintaan izin Gmail timeout atau popup diblokir browser. Izinkan popup atau gunakan metode App Password.',
        ),
      );
    }, silent ? 8_000 : 90_000);

    const promptMode = silent ? 'none' : 'consent';
    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: GMAIL_READONLY_SCOPE,
      hint: loginEmail || undefined,
      prompt: promptMode,
      callback: (resp) => {
        window.clearTimeout(timer);
        if (resp.error || !resp.access_token) {
          const errDetail = resp.error_description || resp.error || 'Izin baca email Gmail ditolak.';
          reject(new Error(`Google menolak akses baca email (${errDetail}).`));
          return;
        }
        setLoginGmailGisEnabled(true);
        resolve({
          accessToken: resp.access_token,
          expiresInSeconds: Number(resp.expires_in) || 3500,
        });
      },
      error_callback: (err) => {
        window.clearTimeout(timer);
        if (err.type === 'popup_failed_to_open') {
          reject(
            new Error(
              'Popup izin Google diblokir oleh browser Anda. Izinkan popup untuk situs ini atau gunakan tombol "Pakai App Password".',
            ),
          );
          return;
        }
        if (err.type === 'popup_closed') {
          reject(new Error('Jendela izin Google ditutup sebelum Anda menekan Izinkan.'));
          return;
        }
        reject(new Error(err.message || err.type || 'Gagal membuka jendela izin Google.'));
      },
    });

    // Dipanggil sinkron pada user-click agar browser mobile & Safari tidak memblokir popup
    client.requestAccessToken({
      prompt: promptMode,
      hint: loginEmail || undefined,
    });
  });
}

/**
 * Meminta izin baca-saja Gmail (gmail.readonly) langsung untuk email yang sedang login.
 * Bila SDK Google sudah di-preload, jendela izin dibuka secara SINKRON pada klik tombol.
 */
export function requestLoginGmailReadToken(
  loginEmail: string | null | undefined,
  options: { silent?: boolean } = {},
): Promise<{ accessToken: string; expiresInSeconds: number }> {
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? '';
  if (!clientId) {
    return Promise.reject(new Error('Google Client ID belum tersedia di konfigurasi web.'));
  }

  const silent = Boolean(options.silent);
  const existingOAuth2 = getGoogleOAuth2();
  if (existingOAuth2) {
    return openTokenRequest(existingOAuth2, clientId, loginEmail, silent);
  }

  return preloadGoogleGsiScript().then(() => {
    const oauth2 = getGoogleOAuth2();
    if (!oauth2) {
      throw new Error('Layanan otorisasi Google belum siap. Muat ulang halaman lalu coba lagi.');
    }
    return openTokenRequest(oauth2, clientId, loginEmail, silent);
  });
}
