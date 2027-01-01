'use client';

import { FinTrackApiClient, type AuthTokens, type TokenStorage } from '@fintrack/api-client';
import { clearClientCache } from '@/lib/cache';

const STORAGE_KEY = 'fintrack_tokens_v1';
const COOKIE_KEY = 'fintrack_session_v1';
const COOKIE_MAX_AGE_SECONDS = 90 * 24 * 60 * 60; // 90 hari

function parseTokensJson(raw: string | null): AuthTokens | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<AuthTokens>;
    if (typeof parsed?.accessToken === 'string' || typeof parsed?.refreshToken === 'string') {
      return {
        accessToken: typeof parsed.accessToken === 'string' ? parsed.accessToken : '',
        refreshToken: typeof parsed.refreshToken === 'string' ? parsed.refreshToken : '',
        expiresIn: parsed.expiresIn,
      };
    }
    return null;
  } catch {
    return null;
  }
}

function readSessionCookie(): AuthTokens | null {
  if (typeof document === 'undefined') return null;
  try {
    const prefix = `${COOKIE_KEY}=`;
    const parts = document.cookie.split(';');
    for (const part of parts) {
      const trimmed = part.trim();
      if (trimmed.startsWith(prefix)) {
        const value = decodeURIComponent(trimmed.slice(prefix.length));
        return parseTokensJson(value);
      }
    }
  } catch {
    // ignore cookie errors
  }
  return null;
}

function writeSessionCookie(tokens: AuthTokens | null): void {
  if (typeof document === 'undefined') return;
  try {
    const secure =
      typeof window !== 'undefined' && window.location.protocol === 'https:' ? '; Secure' : '';
    if (!tokens) {
      document.cookie = `${COOKIE_KEY}=; Path=/; Max-Age=0; SameSite=Lax${secure}`;
      return;
    }
    const encoded = encodeURIComponent(JSON.stringify(tokens));
    document.cookie = `${COOKIE_KEY}=${encoded}; Path=/; Max-Age=${COOKIE_MAX_AGE_SECONDS}; SameSite=Lax${secure}`;
  } catch {
    // ignore cookie errors
  }
}

function getWebTokensSync(): AuthTokens | null {
  if (typeof window === 'undefined') return null;
  try {
    const fromStorage = parseTokensJson(window.localStorage.getItem(STORAGE_KEY));
    if (fromStorage) return fromStorage;
  } catch {
    // fallback to cookie if localStorage is blocked/cleared
  }

  const fromCookie = readSessionCookie();
  if (fromCookie) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(fromCookie));
    } catch {
      // ignore storage errors
    }
    return fromCookie;
  }
  return null;
}

const webTokenStorage: TokenStorage = {
  getTokens: getWebTokensSync,
  setTokens(tokens: AuthTokens | null): void {
    if (typeof window === 'undefined') return;
    if (!tokens) {
      try {
        window.localStorage.removeItem(STORAGE_KEY);
      } catch {
        // ignore
      }
      writeSessionCookie(null);
      clearClientCache();
    } else {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(tokens));
      } catch {
        // ignore
      }
      writeSessionCookie(tokens);
    }
  },
};

export const apiClient = new FinTrackApiClient({
  baseUrl: (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1').replace(/\/+$/, ''),
  tokenStorage: webTokenStorage,
  onUnauthorized: () => {
    if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
      window.location.href = '/login';
    }
  },
});

export function hasStoredSession(): boolean {
  const tokens = getWebTokensSync();
  return Boolean(tokens?.accessToken || tokens?.refreshToken);
}

export function saveWebTokens(tokens: AuthTokens): void {
  webTokenStorage.setTokens(tokens);
}
