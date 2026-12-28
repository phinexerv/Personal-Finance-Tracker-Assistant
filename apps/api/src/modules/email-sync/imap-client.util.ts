import net from 'node:net';
import tls from 'node:tls';

export interface ImapConfig {
  host: string;
  port: number;
  secure: boolean;
  email: string;
  password: string;
}

export interface FetchedImapMessage {
  uid: string;
  messageId: string;
  from: string;
  subject: string;
  date: Date;
  body: string;
}

const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatImapDate(date: Date): string {
  const day = String(date.getUTCDate()).padStart(2, '0');
  const mon = MONTHS_EN[date.getUTCMonth()] ?? 'Jan';
  const year = date.getUTCFullYear();
  return `${day}-${mon}-${year}`;
}

function escapeImapString(val: string): string {
  return `"${val.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

function decodeQuotedPrintable(input: string): string {
  const joined = input.replace(/=\r?\n/g, '');
  const bytes: number[] = [];
  for (let i = 0; i < joined.length; i += 1) {
    if (joined[i] === '=' && /^[0-9A-Fa-f]{2}$/.test(joined.slice(i + 1, i + 3))) {
      bytes.push(parseInt(joined.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      bytes.push(joined.charCodeAt(i) & 0xff);
    }
  }
  return Buffer.from(bytes).toString('utf8');
}

function decodeRfc2047(value: string): string {
  return value.replace(
    /=\?([^?]+)\?([BQ])\?([^?]+)\?=/gi,
    (_m, _charset: string, encoding: string, text: string) => {
      try {
        if (encoding.toUpperCase() === 'B') {
          return Buffer.from(text, 'base64').toString('utf8');
        }
        return decodeQuotedPrintable(text.replace(/_/g, ' '));
      } catch {
        return text;
      }
    },
  );
}

export function stripHtmlToText(raw: string): string {
  return raw
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<\/t[dh]>\s*<t[dh][^>]*>/gi, ' : ')
    .replace(/<(br|\/p|\/div|\/tr|\/li|\/h[1-6])[^>]*>/gi, '\n')
    .replace(/<t[dh][^>]*>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function extractReadableBody(rawMime: string): string {
  // Cek boundary multipart (termasuk dari top-level header jika full RFC822)
  const boundaryMatches = Array.from(rawMime.matchAll(/boundary="?([^";\r\n]+)"?/gi)).map(
    (m) => m[1],
  );
  if (boundaryMatches.length > 0) {
    const plainParts: string[] = [];
    const htmlParts: string[] = [];

    for (const boundary of boundaryMatches) {
      const parts = rawMime.split(`--${boundary}`);
      for (const part of parts) {
        const splitIdx = part.search(/\r?\n\r?\n/);
        if (splitIdx === -1) continue;
        const partHeaders = part.slice(0, splitIdx);
        let partBody = part.slice(splitIdx).trim();
        if (!partBody || partBody.startsWith('--')) continue;
        // Skip nested multipart container wrapper itself
        if (/content-type:\s*multipart\//i.test(partHeaders)) continue;

        if (/content-transfer-encoding:\s*base64/i.test(partHeaders)) {
          try {
            partBody = Buffer.from(partBody.replace(/\s+/g, ''), 'base64').toString('utf8');
          } catch {
            // keep raw
          }
        } else if (/content-transfer-encoding:\s*quoted-printable/i.test(partHeaders)) {
          partBody = decodeQuotedPrintable(partBody);
        }

        if (/content-type:\s*text\/plain/i.test(partHeaders)) {
          plainParts.push(partBody.trim());
        } else if (/content-type:\s*text\/html/i.test(partHeaders)) {
          htmlParts.push(stripHtmlToText(partBody));
        }
      }
    }

    const plainText = plainParts.join('\n').trim();
    const htmlText = htmlParts.join('\n').trim();
    // Banyak bank Indonesia mengirim text/plain kosong/stub lalu detail lengkap di text/html
    const combined =
      htmlText.length > plainText.length ? `${htmlText}\n${plainText}`.trim() : `${plainText}\n${htmlText}`.trim();
    if (combined.length > 15) return combined.slice(0, 15_000);
  }

  // Strip top-level RFC822 headers jika ada
  const bodyStart = rawMime.search(/\r?\n\r?\n/);
  const headersBlock = bodyStart > 0 ? rawMime.slice(0, bodyStart) : '';
  let body = bodyStart > 0 ? rawMime.slice(bodyStart).trim() : rawMime;

  if (/content-transfer-encoding:\s*base64/i.test(headersBlock) || /^[A-Za-z0-9+/=\r\n]{80,}$/.test(body.trim())) {
    try {
      body = Buffer.from(body.replace(/\s+/g, ''), 'base64').toString('utf8');
    } catch {
      // ignore
    }
  } else if (/content-transfer-encoding:\s*quoted-printable/i.test(headersBlock) || /=[0-9A-F]{2}/i.test(body)) {
    body = decodeQuotedPrintable(body);
  }
  return stripHtmlToText(body).slice(0, 15_000);
}

class LightweightImapSession {
  private socket: tls.TLSSocket | net.Socket | null = null;
  private buffer = '';
  private tagCounter = 0;

  async connect(cfg: ImapConfig, timeoutMs = 12_000): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.close();
        reject(new Error('Koneksi ke server email (IMAP) timeout. Periksa host dan port.'));
      }, timeoutMs);

      const onError = (err: Error) => {
        clearTimeout(timer);
        this.close();
        reject(new Error(`Gagal terhubung ke server IMAP: ${err.message}`));
      };

      const sock = cfg.secure
        ? tls.connect({
            host: cfg.host,
            port: cfg.port,
            servername: cfg.host,
            rejectUnauthorized: true,
          })
        : net.connect({ host: cfg.host, port: cfg.port });

      this.socket = sock;
      sock.setEncoding('utf8');
      sock.once('error', onError);

      const onData = (chunk: string) => {
        this.buffer += chunk;
        if (/\r\n/.test(this.buffer)) {
          const lineEnd = this.buffer.indexOf('\r\n');
          const greeting = this.buffer.slice(0, lineEnd);
          this.buffer = this.buffer.slice(lineEnd + 2);
          sock.off('data', onData);
          sock.off('error', onError);
          clearTimeout(timer);
          if (!greeting.startsWith('* OK')) {
            reject(new Error(`Respon server IMAP tidak valid: ${greeting.slice(0, 120)}`));
            return;
          }
          resolve();
        }
      };

      sock.on('data', onData);
    });
  }

  async command(cmd: string, timeoutMs = 15_000): Promise<string> {
    const sock = this.socket;
    if (!sock || sock.destroyed) {
      throw new Error('Sesi IMAP sudah terputus');
    }

    this.tagCounter += 1;
    const tag = `A${String(this.tagCounter).padStart(4, '0')}`;

    return new Promise<string>((resolve, reject) => {
      let response = this.buffer;
      this.buffer = '';

      const timer = setTimeout(() => {
        cleanup();
        reject(new Error(`Perintah IMAP timeout (${cmd.split(' ')[0]})`));
      }, timeoutMs);

      const doneRegex = new RegExp(`(?:^|\\r\\n)${tag} (OK|NO|BAD)([^\\r\\n]*)\\r\\n`);

      const checkDone = () => {
        const match = doneRegex.exec(response);
        if (!match) return false;
        cleanup();
        const status = match[1];
        const msg = (match[2] || '').trim();
        const endIdx = match.index + match[0].length;
        this.buffer = response.slice(endIdx);
        const payload = response.slice(0, match.index);
        if (status !== 'OK') {
          reject(new Error(msg || `Server IMAP menolak perintah (${status})`));
        } else {
          resolve(payload);
        }
        return true;
      };

      const onData = (chunk: string) => {
        response += chunk;
        checkDone();
      };

      const onError = (err: Error) => {
        cleanup();
        reject(err);
      };

      const onClose = () => {
        cleanup();
        reject(new Error('Koneksi IMAP ditutup oleh server'));
      };

      const cleanup = () => {
        clearTimeout(timer);
        sock.off('data', onData);
        sock.off('error', onError);
        sock.off('close', onClose);
      };

      sock.on('data', onData);
      sock.once('error', onError);
      sock.once('close', onClose);

      sock.write(`${tag} ${cmd}\r\n`);
      checkDone();
    });
  }

  close(): void {
    if (this.socket && !this.socket.destroyed) {
      try {
        this.socket.write('ZZZZ LOGOUT\r\n');
      } catch {
        // ignore
      }
      this.socket.destroy();
    }
    this.socket = null;
  }
}

export async function verifyImapCredentials(cfg: ImapConfig): Promise<void> {
  const session = new LightweightImapSession();
  try {
    await session.connect(cfg);
    try {
      await session.command(`LOGIN ${escapeImapString(cfg.email)} ${escapeImapString(cfg.password)}`);
    } catch {
      throw new Error(
        'Autentikasi email gagal. Pastikan alamat email benar dan gunakan App Password (bukan password login biasa untuk Gmail/Outlook/Yahoo).',
      );
    }
    await session.command('SELECT INBOX');
  } finally {
    session.close();
  }
}

function parseHeaderField(headerBlock: string, fieldName: string): string {
  const unfolded = headerBlock.replace(/\r?\n[ \t]+/g, ' ');
  const rx = new RegExp(`^${fieldName}:\\s*(.+)$`, 'im');
  const match = unfolded.match(rx);
  return match ? decodeRfc2047(match[1].trim()) : '';
}

export async function fetchRecentImapMessages(
  cfg: ImapConfig,
  daysBack = 14,
  maxMessages = 35,
): Promise<FetchedImapMessage[]> {
  const session = new LightweightImapSession();
  try {
    await session.connect(cfg);
    await session.command(`LOGIN ${escapeImapString(cfg.email)} ${escapeImapString(cfg.password)}`);
    await session.command('SELECT INBOX');

    const sinceDate = new Date();
    sinceDate.setUTCDate(sinceDate.getUTCDate() - Math.max(1, Math.min(90, daysBack)));
    const searchRes = await session.command(`UID SEARCH SINCE ${formatImapDate(sinceDate)}`);
    const uidLine = searchRes
      .split(/\r?\n/)
      .find((l) => l.startsWith('* SEARCH'));

    if (!uidLine) return [];
    const uids = uidLine
      .replace('* SEARCH', '')
      .trim()
      .split(/\s+/)
      .filter((u) => /^\d+$/.test(u));

    if (uids.length === 0) return [];

    // Ambil email terbaru terlebih dahulu (maks maxMessages)
    const targetUids = uids.slice(-Math.min(50, maxMessages)).reverse();
    const results: FetchedImapMessage[] = [];

    for (const uid of targetUids) {
      try {
        const headerRaw = await session.command(
          `UID FETCH ${uid} (BODY.PEEK[HEADER.FIELDS (FROM SUBJECT DATE MESSAGE-ID)])`,
          10_000,
        );
        const from = parseHeaderField(headerRaw, 'From');
        const subject = parseHeaderField(headerRaw, 'Subject');
        const dateStr = parseHeaderField(headerRaw, 'Date');
        const messageId = parseHeaderField(headerRaw, 'Message-ID') || `imap-uid-${uid}`;

        // Prefilter cepat: hanya unduh body jika pengirim/subjek berpotensi notifikasi bank/e-wallet/transaksi
        const hint = `${from} ${subject}`.toLowerCase();
        const looksFinancial =
          /(bca|mandiri|livin|bni|wondr|bri|brimo|bsi|byond|jago|seabank|blu|cimb|octo|jenius|permata|danamon|ocbc|btn|mega|neo|superbank|gopay|gojek|grab|ovo|dana|shopee|tokopedia|flip|linkaja|paypal|wise|bank|transaksi|transfer|pembayaran|pembelian|bayar|qris|bi-?fast|debit|kredit|mutasi|tagihan|dana masuk|uang masuk|uang keluar|bukti|struk|notifikasi|receipt|payment|invoice|top ?up)/i.test(
            hint,
          );

        if (!looksFinancial) continue;

        // Ambil RFC822 lengkap (header Content-Type + boundary + body) hingga 40 KB agar decoding multipart akurat
        const bodyRaw = await session.command(`UID FETCH ${uid} (BODY.PEEK[]<0.40000>)`, 12_000);
        const parsedDate = dateStr ? new Date(dateStr) : new Date();

        results.push({
          uid,
          messageId,
          from,
          subject: subject || '(Tanpa Subjek)',
          date: Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate,
          body: extractReadableBody(bodyRaw),
        });
      } catch {
        // Lewati pesan bermasalah agar sinkronisasi tetap lanjut
      }
    }

    return results;
  } finally {
    session.close();
  }
}
