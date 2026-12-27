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

function loadGoogleGsiScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    const id = 'google-gsi-sdk';
    const existing = document.getElementById(id) as HTMLScriptElement | null;
    if (existing) {
      if (existing.dataset.loaded === '1' || (window as unknown as { google?: unknown }).google) {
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

/**
 * Meminta izin baca-saja Gmail (gmail.readonly) langsung untuk email yang sedang login
 * menggunakan Google Identity Services (tanpa perlu login ulang akun lain / tanpa App Password).
 */
export async function requestLoginGmailReadToken(
  loginEmail: string | null | undefined,
  options: { silent?: boolean } = {},
): Promise<{ accessToken: string; expiresInSeconds: number }> {
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? '';
  if (!clientId) {
    throw new Error('Google Client ID belum tersedia di konfigurasi web');
  }

  await loadGoogleGsiScript();

  const oauth2 = (
    window as unknown as { google?: { accounts?: { oauth2?: GoogleOAuth2Namespace } } }
  ).google?.accounts?.oauth2;

  if (!oauth2) {
    throw new Error('Layanan otorisasi Google belum siap. Coba muat ulang halaman.');
  }

  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error('Permintaan izin Gmail dibatalkan atau timeout.'));
    }, options.silent ? 8_000 : 90_000);

    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: GMAIL_READONLY_SCOPE,
      hint: loginEmail || undefined,
      prompt: options.silent ? 'none' : '',
      callback: (resp) => {
        window.clearTimeout(timer);
        if (resp.error || !resp.access_token) {
          reject(
            new Error(
              resp.error_description ||
                resp.error ||
                'Izin baca email Gmail tidak disetujui.',
            ),
          );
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
        reject(new Error(err.message || 'Popup izin Google ditutup sebelum selesai.'));
      },
    });

    client.requestAccessToken({
      prompt: options.silent ? 'none' : '',
      hint: loginEmail || undefined,
    });
  });
}
