'use client';

export interface CachedUserProfile {
  fullName: string;
  email: string;
  avatarUrl: string | null;
}

const DASHBOARD_CACHE_KEY = 'fintrack_dashboard_swr_v1';
const PROFILE_CACHE_KEY = 'fintrack_profile_swr_v1';

let memoryDashboard: unknown = null;
let memoryProfile: CachedUserProfile | null = null;
let inflightDashboard: Promise<unknown> | null = null;

export function getCachedDashboard<T>(): T | null {
  if (memoryDashboard) return memoryDashboard as T;
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(DASHBOARD_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as T;
    memoryDashboard = parsed;
    return parsed;
  } catch {
    return null;
  }
}

export function setCachedDashboard(data: unknown): void {
  memoryDashboard = data;
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(DASHBOARD_CACHE_KEY, JSON.stringify(data));
  } catch {
    // ignore storage quota errors
  }
}

export function fetchDashboardDeduplicated<T>(fetcher: () => Promise<T>): Promise<T> {
  if (inflightDashboard) {
    return inflightDashboard as Promise<T>;
  }
  const p = fetcher()
    .then((res) => {
      setCachedDashboard(res);
      return res;
    })
    .finally(() => {
      inflightDashboard = null;
    });
  inflightDashboard = p;
  return p;
}

export function getCachedProfile(): CachedUserProfile | null {
  if (memoryProfile) return memoryProfile;
  if (typeof window === 'undefined') return null;
  try {
    const raw =
      window.localStorage.getItem(PROFILE_CACHE_KEY) ??
      window.sessionStorage.getItem(PROFILE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedUserProfile;
    memoryProfile = parsed;
    return parsed;
  } catch {
    return null;
  }
}

export function setCachedProfile(profile: CachedUserProfile | null): void {
  memoryProfile = profile;
  if (typeof window === 'undefined') return;
  try {
    if (!profile) {
      window.localStorage.removeItem(PROFILE_CACHE_KEY);
      window.sessionStorage.removeItem(PROFILE_CACHE_KEY);
    } else {
      const serialized = JSON.stringify(profile);
      window.localStorage.setItem(PROFILE_CACHE_KEY, serialized);
      window.sessionStorage.setItem(PROFILE_CACHE_KEY, serialized);
    }
  } catch {
    // ignore storage errors
  }
}

export function extractUserProfile(raw: Record<string, unknown> | null | undefined): CachedUserProfile | null {
  if (!raw || typeof raw.fullName !== 'string') return null;
  return {
    fullName: raw.fullName.trim(),
    email: typeof raw.email === 'string' ? raw.email : '',
    avatarUrl: typeof raw.avatarUrl === 'string' && raw.avatarUrl ? raw.avatarUrl : null,
  };
}

export function invalidateDashboardCache(): void {
  memoryDashboard = null;
  inflightDashboard = null;
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(DASHBOARD_CACHE_KEY);
  } catch {
    // ignore
  }
}

export function clearClientCache(): void {
  memoryDashboard = null;
  memoryProfile = null;
  inflightDashboard = null;
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(DASHBOARD_CACHE_KEY);
    window.sessionStorage.removeItem(PROFILE_CACHE_KEY);
    window.localStorage.removeItem(PROFILE_CACHE_KEY);
  } catch {
    // ignore
  }
}
