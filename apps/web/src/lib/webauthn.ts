'use client';

const BIOMETRIC_HINT_KEY = 'fintrack_biometric_hint_v1';

export interface BiometricDeviceHint {
  email: string;
  credentialId: string;
  label: string;
  enabledAt: string;
}

export function isWebAuthnSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.isSecureContext &&
    typeof window.PublicKeyCredential !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.credentials?.create) &&
    Boolean(navigator.credentials?.get)
  );
}

export async function isPlatformBiometricAvailable(): Promise<boolean> {
  if (!isWebAuthnSupported()) return false;
  try {
    if (typeof window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === 'function') {
      return await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    }
    return true;
  } catch {
    return false;
  }
}

export function getStoredBiometricHint(): BiometricDeviceHint | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(BIOMETRIC_HINT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as BiometricDeviceHint;
    return parsed?.credentialId ? parsed : null;
  } catch {
    return null;
  }
}

export function setStoredBiometricHint(hint: BiometricDeviceHint | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!hint) {
      window.localStorage.removeItem(BIOMETRIC_HINT_KEY);
    } else {
      window.localStorage.setItem(BIOMETRIC_HINT_KEY, JSON.stringify(hint));
    }
  } catch {
    // ignore storage errors
  }
}

function bufferToBase64Url(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function bufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64UrlToBuffer(base64url: string): ArrayBuffer {
  const base64 = base64url.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

export function detectDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Perangkat Ini';
  const ua = navigator.userAgent;
  if (/iPhone/i.test(ua)) return 'iPhone (Face ID / Touch ID)';
  if (/iPad/i.test(ua)) return 'iPad (Biometrik)';
  if (/Android/i.test(ua)) return 'Android (Sidik Jari)';
  if (/Macintosh/i.test(ua)) return 'Mac (Touch ID)';
  if (/Windows/i.test(ua)) return 'Windows Hello';
  return 'Browser Biometrik';
}

export async function createBrowserPasskey(options: {
  challenge: string;
  user: { id: string; email: string; fullName: string };
}): Promise<{
  credentialId: string;
  publicKeySpki: string;
  clientDataJSON: string;
  label: string;
}> {
  if (!isWebAuthnSupported()) {
    throw new Error('Browser ini belum mendukung WebAuthn / sidik jari biometrik.');
  }

  const encoder = new TextEncoder();
  const credential = (await navigator.credentials.create({
    publicKey: {
      challenge: base64UrlToBuffer(options.challenge),
      rp: {
        name: 'Finance Fleur',
        id: window.location.hostname,
      },
      user: {
        id: encoder.encode(options.user.id),
        name: options.user.email,
        displayName: options.user.fullName || options.user.email,
      },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }], // ES256 (ECDSA P-256)
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        userVerification: 'required',
        residentKey: 'preferred',
      },
      timeout: 60000,
      attestation: 'none',
    },
  })) as PublicKeyCredential | null;

  if (!credential) {
    throw new Error('Pendaftaran biometrik dibatalkan.');
  }

  const response = credential.response as AuthenticatorAttestationResponse;
  const spkiBuffer =
    typeof response.getPublicKey === 'function' ? response.getPublicKey() : null;

  if (!spkiBuffer) {
    throw new Error(
      'Browser ini tidak mengekspos kunci publik Passkey. Gunakan Chrome, Safari, atau Edge terbaru.',
    );
  }

  return {
    credentialId: bufferToBase64Url(credential.rawId),
    publicKeySpki: bufferToBase64(spkiBuffer),
    clientDataJSON: bufferToBase64Url(response.clientDataJSON),
    label: detectDeviceLabel(),
  };
}

export async function assertBrowserPasskey(options: {
  challenge: string;
  allowCredentialIds: string[];
}): Promise<{
  credentialId: string;
  clientDataJSON: string;
  authenticatorData: string;
  signature: string;
  deviceName: string;
}> {
  if (!isWebAuthnSupported()) {
    throw new Error('Browser ini tidak mendukung login biometrik.');
  }

  const allowCredentials: PublicKeyCredentialDescriptor[] = options.allowCredentialIds.map(
    (id) => ({
      type: 'public-key',
      id: base64UrlToBuffer(id),
    }),
  );

  const assertion = (await navigator.credentials.get({
    publicKey: {
      challenge: base64UrlToBuffer(options.challenge),
      rpId: window.location.hostname,
      userVerification: 'required',
      timeout: 60000,
      ...(allowCredentials.length > 0 ? { allowCredentials } : {}),
    },
  })) as PublicKeyCredential | null;

  if (!assertion) {
    throw new Error('Verifikasi biometrik dibatalkan.');
  }

  const response = assertion.response as AuthenticatorAssertionResponse;
  return {
    credentialId: bufferToBase64Url(assertion.rawId),
    clientDataJSON: bufferToBase64Url(response.clientDataJSON),
    authenticatorData: bufferToBase64Url(response.authenticatorData),
    signature: bufferToBase64Url(response.signature),
    deviceName: detectDeviceLabel(),
  };
}
