'use client';

import { FinTrackApiClient, type AuthTokens, type TokenStorage } from '@fintrack/api-client';
import { clearClientCache } from '@/lib/cache';

const STORAGE_KEY = 'fintrack_tokens_v1';

function getWebTokensSync(): AuthTokens | null {
  if (typeof window === 'undefined') return null;
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthTokens;
  } catch {
    return null;
  }
}

const webTokenStorage: TokenStorage = {
  getTokens: getWebTokensSync,
  setTokens(tokens: AuthTokens | null): void {
    if (typeof window === 'undefined') return;
    if (!tokens) {
      window.localStorage.removeItem(STORAGE_KEY);
      clearClientCache();
    } else {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(tokens));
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
  return Boolean(getWebTokensSync()?.accessToken);
}
