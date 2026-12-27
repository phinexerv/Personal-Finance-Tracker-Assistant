import { stripHtmlToText } from './imap-client.util';

export interface GmailOAuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: number; // epoch ms
}

export interface FetchedGmailMessage {
  messageId: string;
  from: string;
  subject: string;
  date: Date;
  body: string;
}

const GMAIL_SCOPE = 'https://www.googleapis.com/auth/gmail.readonly';

export function buildGmailOAuthUrl(params: {
  clientId: string;
  redirectUri: string;
  state: string;
}): string {
  const sp = new URLSearchParams({
    client_id: params.clientId,
    redirect_uri: params.redirectUri,
    response_type: 'code',
    scope: GMAIL_SCOPE,
    access_type: 'offline',
    // Penting: prompt select_account agar pengguna bisa memilih akun Gmail m-banking yang BERBEDA dari akun login
    prompt: 'select_account consent',
    state: params.state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${sp.toString()}`;
}

export async function exchangeGmailAuthCode(params: {
  code: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}): Promise<GmailOAuthTokens> {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code: params.code,
      client_id: params.clientId,
      client_secret: params.clientSecret,
      redirect_uri: params.redirectUri,
      grant_type: 'authorization_code',
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Gagal menukar kode OAuth Gmail: ${errText.slice(0, 180)}`);
  }

  const json = (await res.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in?: number;
  };

  return {
    accessToken: json.access_token,
    refreshToken: json.refresh_token ?? '',
    expiresAt: Date.now() + (json.expires_in ?? 3500) * 1000,
  };
}

export async function refreshGmailToken(params: {
  refreshToken: string;
  clientId: string;
  clientSecret: string;
}): Promise<GmailOAuthTokens> {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      refresh_token: params.refreshToken,
      client_id: params.clientId,
      client_secret: params.clientSecret,
      grant_type: 'refresh_token',
    }),
  });

  if (!res.ok) {
    throw new Error('Sesi akses Gmail kedaluwarsa. Silakan hubungkan ulang akun email Anda.');
  }

  const json = (await res.json()) as {
    access_token: string;
    expires_in?: number;
  };

  return {
    accessToken: json.access_token,
    refreshToken: params.refreshToken,
    expiresAt: Date.now() + (json.expires_in ?? 3500) * 1000,
  };
}

export async function fetchGmailProfileEmail(accessToken: string): Promise<string> {
  const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/profile', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new Error('Gagal membaca profil email Gmail');
  }
  const json = (await res.json()) as { emailAddress?: string };
  if (!json.emailAddress) {
    throw new Error('Alamat email Gmail tidak ditemukan');
  }
  return json.emailAddress.toLowerCase();
}

interface GmailPayloadPart {
  mimeType?: string;
  body?: { data?: string };
  parts?: GmailPayloadPart[];
}

function decodeBase64Url(data: string): string {
  const normalized = data.replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(normalized, 'base64').toString('utf8');
}

function extractGmailBody(payload?: GmailPayloadPart): string {
  if (!payload) return '';
  if (payload.body?.data) {
    const text = decodeBase64Url(payload.body.data);
    return payload.mimeType === 'text/html' ? stripHtmlToText(text) : text;
  }
  if (Array.isArray(payload.parts)) {
    const plain = payload.parts.find((p) => p.mimeType === 'text/plain' && p.body?.data);
    if (plain?.body?.data) return decodeBase64Url(plain.body.data);
    for (const part of payload.parts) {
      const nested = extractGmailBody(part);
      if (nested.trim()) return nested;
    }
  }
  return '';
}

export async function fetchRecentGmailBankMessages(
  accessToken: string,
  daysBack = 14,
  maxMessages = 35,
): Promise<FetchedGmailMessage[]> {
  const query = `newer_than:${Math.max(1, Math.min(90, daysBack))}d (bca OR mandiri OR livin OR bni OR wondr OR bri OR brimo OR bsi OR jago OR seabank OR cimb OR jenius OR permata OR danamon OR ocbc OR gopay OR ovo OR dana OR shopeepay OR flip OR qris OR transaksi OR transfer OR pembayaran OR "dana masuk" OR "uang masuk")`;
  const listUrl = `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=${Math.min(50, maxMessages)}&q=${encodeURIComponent(query)}`;

  const listRes = await fetch(listUrl, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!listRes.ok) {
    throw new Error('Gagal membaca daftar pesan Gmail');
  }
  const listJson = (await listRes.json()) as { messages?: Array<{ id: string }> };
  const refs = listJson.messages ?? [];
  if (refs.length === 0) return [];

  const results: FetchedGmailMessage[] = [];
  for (const ref of refs) {
    try {
      const msgRes = await fetch(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${ref.id}?format=full`,
        { headers: { Authorization: `Bearer ${accessToken}` } },
      );
      if (!msgRes.ok) continue;
      const msg = (await msgRes.json()) as {
        id: string;
        internalDate?: string;
        snippet?: string;
        payload?: GmailPayloadPart & {
          headers?: Array<{ name: string; value: string }>;
        };
      };
      const headers = msg.payload?.headers ?? [];
      const getHeader = (name: string) =>
        headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value ?? '';

      const body = extractGmailBody(msg.payload) || msg.snippet || '';
      const dateMs = msg.internalDate ? Number(msg.internalDate) : Date.now();

      results.push({
        messageId: getHeader('Message-ID') || `gmail-${msg.id}`,
        from: getHeader('From'),
        subject: getHeader('Subject') || '(Tanpa Subjek)',
        date: Number.isFinite(dateMs) ? new Date(dateMs) : new Date(),
        body: body.slice(0, 15_000),
      });
    } catch {
      // skip single message errors
    }
  }

  return results;
}
