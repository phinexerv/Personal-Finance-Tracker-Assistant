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
    let detail = '';
    try {
      const errJson = (await res.json()) as { error?: { message?: string; status?: string } };
      detail = errJson.error?.message || errJson.error?.status || '';
    } catch {
      detail = await res.text().catch(() => '');
    }
    if (/gmail api has not been used|disabled/i.test(detail)) {
      throw new Error(
        'Gmail API belum diaktifkan di Google Cloud Console untuk proyek OAuth Anda. Aktifkan Gmail API atau gunakan metode App Password.',
      );
    }
    throw new Error(
      detail ? `Gagal membaca profil Gmail: ${detail.slice(0, 180)}` : 'Gagal membaca profil email Gmail',
    );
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

function collectGmailBodies(
  payload: GmailPayloadPart | undefined,
  out: { plain: string[]; html: string[] },
): void {
  if (!payload) return;
  if (payload.body?.data) {
    const decoded = decodeBase64Url(payload.body.data);
    if (payload.mimeType === 'text/html') {
      out.html.push(stripHtmlToText(decoded));
    } else if (payload.mimeType === 'text/plain' || !payload.mimeType) {
      out.plain.push(decoded);
    }
  }
  if (Array.isArray(payload.parts)) {
    for (const part of payload.parts) {
      collectGmailBodies(part, out);
    }
  }
}

function extractGmailBody(payload?: GmailPayloadPart): string {
  const collected = { plain: [] as string[], html: [] as string[] };
  collectGmailBodies(payload, collected);
  const plainText = collected.plain.join('\n').trim();
  const htmlText = collected.html.join('\n').trim();
  // Banyak email bank Indonesia menaruh detail tabel transaksi di text/html sementara text/plain hanya placeholder
  if (htmlText.length > plainText.length) {
    return `${htmlText}\n${plainText}`.trim();
  }
  return `${plainText}\n${htmlText}`.trim();
}

export async function fetchRecentGmailBankMessages(
  accessToken: string,
  daysBack = 14,
  maxMessages = 35,
): Promise<FetchedGmailMessage[]> {
  const query = `newer_than:${Math.max(1, Math.min(90, daysBack))}d (bca OR mandiri OR livin OR bni OR wondr OR bri OR brimo OR bsi OR jago OR seabank OR blu OR cimb OR octo OR jenius OR permata OR danamon OR ocbc OR gopay OR ovo OR dana OR shopeepay OR flip OR qris OR transaksi OR transfer OR pembayaran OR pembelian OR mutasi OR "bukti transaksi" OR "dana masuk" OR "uang masuk" OR "uang keluar" OR Rp OR IDR)`;
  const listUrl = `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=${Math.min(50, maxMessages)}&q=${encodeURIComponent(query)}`;

  const listRes = await fetch(listUrl, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!listRes.ok) {
    let detail = '';
    try {
      const errJson = (await listRes.json()) as { error?: { message?: string } };
      detail = errJson.error?.message || '';
    } catch {
      detail = await listRes.text().catch(() => '');
    }
    throw new Error(
      detail ? `Gagal membaca pesan Gmail: ${detail.slice(0, 180)}` : 'Gagal membaca daftar pesan Gmail',
    );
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
