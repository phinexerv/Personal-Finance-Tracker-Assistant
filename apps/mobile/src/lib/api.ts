import * as SecureStore from 'expo-secure-store';
import { FinTrackApiClient, type AuthTokens, type TokenStorage } from '@fintrack/api-client';

const SECURE_TOKEN_KEY = 'fintrack_secure_tokens_v1';

const mobileTokenStorage: TokenStorage = {
  async getTokens(): Promise<AuthTokens | null> {
    const raw = await SecureStore.getItemAsync(SECURE_TOKEN_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as AuthTokens;
    } catch {
      return null;
    }
  },
  async setTokens(tokens: AuthTokens | null): Promise<void> {
    if (!tokens) {
      await SecureStore.deleteItemAsync(SECURE_TOKEN_KEY);
    } else {
      await SecureStore.setItemAsync(SECURE_TOKEN_KEY, JSON.stringify(tokens));
    }
  },
};

export const mobileApi = new FinTrackApiClient({
  baseUrl: process.env.EXPO_PUBLIC_API_URL ?? 'http://10.0.2.2:4000/api/v1',
  tokenStorage: mobileTokenStorage,
});

export async function isLoggedIn(): Promise<boolean> {
  const tokens = await mobileTokenStorage.getTokens();
  return Boolean(tokens?.accessToken);
}
