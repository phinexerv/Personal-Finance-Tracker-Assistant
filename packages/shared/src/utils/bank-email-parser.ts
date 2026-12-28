import { toFixedMoneyString } from './money';

export interface BankEmailSignature {
  institutionId: string;
  bankName: string;
  institutionType: 'BANK' | 'EWALLET';
  color: string;
  senderDomains: readonly string[];
  keywords: readonly string[];
}

export const INDONESIAN_BANK_EMAIL_SIGNATURES: readonly BankEmailSignature[] = [
  {
    institutionId: 'bank-bca',
    bankName: 'BCA',
    institutionType: 'BANK',
    color: '#005FAF',
    senderDomains: ['bca.co.id', 'klikbca.com', 'mybca.bca.co.id'],
    keywords: ['bank central asia', 'mybca', 'klikbca', 'm-bca', 'kartu kredit bca', 'bca mobile', 'halo bca'],
  },
  {
    institutionId: 'bank-mandiri',
    bankName: 'Bank Mandiri',
    institutionType: 'BANK',
    color: '#003D79',
    senderDomains: ['bankmandiri.co.id', 'mandirikartukredit.com'],
    keywords: ["livin' by mandiri", 'livin by mandiri', 'bank mandiri', 'mandiri online', 'kartu kredit mandiri'],
  },
  {
    institutionId: 'bank-bri',
    bankName: 'BRI',
    institutionType: 'BANK',
    color: '#00529C',
    senderDomains: ['bri.co.id'],
    keywords: ['brimo', 'bank rakyat indonesia', 'bri mobile', 'kartu kredit bri', 'ib bri'],
  },
  {
    institutionId: 'bank-bni',
    bankName: 'BNI',
    institutionType: 'BANK',
    color: '#F15A23',
    senderDomains: ['bni.co.id'],
    keywords: ['wondr by bni', 'bni mobile', 'bank negara indonesia', 'kartu kredit bni', 'bni direct'],
  },
  {
    institutionId: 'bank-bsi',
    bankName: 'BSI',
    institutionType: 'BANK',
    color: '#00A39D',
    senderDomains: ['bankbsi.co.id'],
    keywords: ['byond by bsi', 'bsi mobile', 'bank syariah indonesia'],
  },
  {
    institutionId: 'bank-jago',
    bankName: 'Bank Jago',
    institutionType: 'BANK',
    color: '#F59E0B',
    senderDomains: ['jago.com'],
    keywords: ['bank jago', 'kantong jago', 'jago syariah'],
  },
  {
    institutionId: 'bank-seabank',
    bankName: 'SeaBank',
    institutionType: 'BANK',
    color: '#FF5722',
    senderDomains: ['seabank.co.id'],
    keywords: ['seabank', 'sea bank indonesia'],
  },
  {
    institutionId: 'bank-blu',
    bankName: 'blu by BCA Digital',
    institutionType: 'BANK',
    color: '#00B5AD',
    senderDomains: ['bcadigital.co.id', 'blubybcadigital.id'],
    keywords: ['blu by bca', 'bca digital', 'blusaving', 'bludeposit'],
  },
  {
    institutionId: 'bank-cimb',
    bankName: 'CIMB Niaga',
    institutionType: 'BANK',
    color: '#790008',
    senderDomains: ['cimbniaga.co.id'],
    keywords: ['octo mobile', 'octo clicks', 'cimb niaga'],
  },
  {
    institutionId: 'bank-jenius',
    bankName: 'Jenius (SMBC)',
    institutionType: 'BANK',
    color: '#00A8E8',
    senderDomains: ['jenius.com', 'btpn.com', 'smbci.com'],
    keywords: ['jenius', 'bank btpn', 'smbc indonesia'],
  },
  {
    institutionId: 'bank-permata',
    bankName: 'PermataBank',
    institutionType: 'BANK',
    color: '#007A33',
    senderDomains: ['permatabank.co.id'],
    keywords: ['permatame', 'permatabank', 'permata bank', 'permata mobile'],
  },
  {
    institutionId: 'bank-danamon',
    bankName: 'Bank Danamon',
    institutionType: 'BANK',
    color: '#F37021',
    senderDomains: ['danamon.co.id'],
    keywords: ['d-bank pro', 'bank danamon'],
  },
  {
    institutionId: 'bank-ocbc',
    bankName: 'OCBC Indonesia',
    institutionType: 'BANK',
    color: '#D71920',
    senderDomains: ['ocbc.id', 'ocbcnisp.com'],
    keywords: ['ocbc mobile', 'ocbc nisp', 'ocbc indonesia'],
  },
  {
    institutionId: 'bank-btn',
    bankName: 'BTN',
    institutionType: 'BANK',
    color: '#0055A5',
    senderDomains: ['btn.co.id'],
    keywords: ['bale by btn', 'btn mobile', 'bank tabungan negara'],
  },
  {
    institutionId: 'bank-mega',
    bankName: 'Bank Mega',
    institutionType: 'BANK',
    color: '#F58220',
    senderDomains: ['bankmega.com'],
    keywords: ['m-smile', 'bank mega'],
  },
  {
    institutionId: 'bank-bnc',
    bankName: 'Bank Neo Commerce',
    institutionType: 'BANK',
    color: '#FFD100',
    senderDomains: ['bankneo.co.id'],
    keywords: ['neobank', 'bank neo commerce'],
  },
  {
    institutionId: 'bank-superbank',
    bankName: 'Superbank',
    institutionType: 'BANK',
    color: '#6D28D9',
    senderDomains: ['superbank.id'],
    keywords: ['superbank'],
  },
  {
    institutionId: 'ewallet-gopay',
    bankName: 'GoPay',
    institutionType: 'EWALLET',
    color: '#00AED6',
    senderDomains: ['gopay.co.id', 'gojek.com'],
    keywords: ['gopay', 'go-pay', 'gojek'],
  },
  {
    institutionId: 'ewallet-ovo',
    bankName: 'OVO',
    institutionType: 'EWALLET',
    color: '#4C3494',
    senderDomains: ['ovo.id'],
    keywords: ['ovo cash', 'transaksi ovo', 'ovo indonesia'],
  },
  {
    institutionId: 'ewallet-dana',
    bankName: 'DANA',
    institutionType: 'EWALLET',
    color: '#118EEA',
    senderDomains: ['dana.id'],
    keywords: ['dana indonesia', 'dompet digital dana', 'transaksi dana'],
  },
  {
    institutionId: 'ewallet-shopeepay',
    bankName: 'ShopeePay',
    institutionType: 'EWALLET',
    color: '#EE4D2D',
    senderDomains: ['shopee.co.id', 'shopeepay.co.id'],
    keywords: ['shopeepay', 'shopee pay'],
  },
  {
    institutionId: 'ewallet-flip',
    bankName: 'Flip',
    institutionType: 'EWALLET',
    color: '#FD6542',
    senderDomains: ['flip.id'],
    keywords: ['flip.id', 'transaksi flip'],
  },
  {
    institutionId: 'ewallet-linkaja',
    bankName: 'LinkAja',
    institutionType: 'EWALLET',
    color: '#E82529',
    senderDomains: ['linkaja.id'],
    keywords: ['linkaja'],
  },
  {
    institutionId: 'ewallet-paypal',
    bankName: 'PayPal',
    institutionType: 'EWALLET',
    color: '#003087',
    senderDomains: ['paypal.com'],
    keywords: ['paypal'],
  },
  {
    institutionId: 'bank-wise',
    bankName: 'Wise',
    institutionType: 'BANK',
    color: '#9FE870',
    senderDomains: ['wise.com', 'transferwise.com'],
    keywords: ['wise transfer', 'transferwise'],
  },
] as const;

export interface RawBankEmailInput {
  from: string;
  subject: string;
  body: string;
  receivedAt?: Date | string | null;
}

export interface ParsedBankEmailResult {
  isTransaction: boolean;
  reason?: string;
  detectedBank: string;
  institutionId: string | null;
  institutionType: 'BANK' | 'EWALLET';
  bankColor: string;
  bankMatchedBy: 'sender-domain' | 'keyword' | 'fallback';
  type: 'INCOME' | 'EXPENSE';
  amount: string; // fixed 2-decimal money string
  currency: string;
  transactionDate: string; // YYYY-MM-DD
  merchant: string;
  referenceNumber: string | null;
  accountMask: string | null;
  categoryHint: string;
  confidence: number; // 0..100
  note: string;
}

const NOISE_PATTERNS: readonly RegExp[] = [
  /\b(kode\s*otp|one[\s-]*time\s*password|kode\s*verifikasi|verification\s*code)\b/i,
  /\b(reset\s*password|ubah\s*password|login\s*baru|perangkat\s*baru|new\s*login|aktivasi\s*perangkat)\b/i,
  /\b(transaksi\s*gagal|pembayaran\s*gagal|gagal\s*diproses|dibatalkan|failed\s*transaction|declined)\b/i,
  /\b(e[\s-]*statement\s*bulanan|laporan\s*bulanan|ringkasan\s*tagihan\s*bulanan|promo\s*spesial|diskon\s*hingga)\b/i,
];

const INCOME_PHRASES: readonly { pattern: RegExp; weight: number }[] = [
  { pattern: /\b(dana\s*masuk|uang\s*masuk|transfer\s*masuk|mutasi\s*kredit|kredit\s*rekening)\b/i, weight: 5 },
  { pattern: /\b(telah\s*diterima|berhasil\s*diterima|terima\s*transfer|menerima\s*(dana|transfer|pembayaran))\b/i, weight: 5 },
  { pattern: /\b(masuk\s*ke\s*rekening|dikreditkan\s*ke|credited\s*to|you\s*received|incoming\s*transfer)\b/i, weight: 5 },
  { pattern: /\b(transfer\s*dari|pengirim\s*:|dari\s*rekening)\b/i, weight: 3 },
  { pattern: /\b(cashback|refund|pengembalian\s*dana|bunga\s*tabungan|gaji|payroll|dividen|komisi)\b/i, weight: 4 },
  { pattern: /\b(top[\s-]*up\s*berhasil\s*diterima|isi\s*saldo\s*berhasil\s*masuk|saldo\s*bertambah)\b/i, weight: 4 },
];

const EXPENSE_PHRASES: readonly { pattern: RegExp; weight: number }[] = [
  { pattern: /\b(pembayaran\s*qris|transaksi\s*qris|qris\s*berhasil|bayar\s*qris)\b/i, weight: 5 },
  { pattern: /\b(transfer\s*keluar|mutasi\s*debit|debit\s*rekening|didebet|didebit|debited)\b/i, weight: 5 },
  { pattern: /\b(pembayaran\s*berhasil|pembelian\s*berhasil|transaksi\s*pembelian|you\s*paid|payment\s*sent)\b/i, weight: 4 },
  { pattern: /\b(tarik\s*tunai|auto[\s-]*debit|biaya\s*admin|bayar\s*tagihan|virtual\s*account)\b/i, weight: 4 },
  { pattern: /\b(transfer\s*ke\b|penerima\s*:|nama\s*penerima|rekening\s*tujuan|merchant\s*:|nama\s*merchant)\b/i, weight: 3 },
  { pattern: /\b(kartu\s*kredit|pemakaian\s*kartu|transaksi\s*kartu|transaksi\s*keluar|uang\s*keluar)\b/i, weight: 4 },
];

const INDONESIAN_MONTHS: Record<string, number> = {
  jan: 1, januari: 1, january: 1,
  feb: 2, februari: 2, february: 2,
  mar: 3, maret: 3, march: 3,
  apr: 4, april: 4,
  mei: 5, may: 5,
  jun: 6, juni: 6, june: 6,
  jul: 7, juli: 7, july: 7,
  agu: 8, agt: 8, agustus: 8, aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  okt: 10, oktober: 10, oct: 10, october: 10,
  nov: 11, november: 11,
  des: 12, desember: 12, dec: 12, december: 12,
};

function extractSenderDomain(from: string): string {
  const emailMatch = from.match(/[a-zA-Z0-9._%+-]+@([a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
  return emailMatch ? emailMatch[1].toLowerCase() : '';
}

export function detectBankFromEmail(from: string, subject: string, body: string): {
  institutionId: string | null;
  bankName: string;
  institutionType: 'BANK' | 'EWALLET';
  color: string;
  matchedBy: 'sender-domain' | 'keyword' | 'fallback';
} {
  const domain = extractSenderDomain(from);
  if (domain) {
    for (const sig of INDONESIAN_BANK_EMAIL_SIGNATURES) {
      if (sig.senderDomains.some((d) => domain === d || domain.endsWith(`.${d}`))) {
        return {
          institutionId: sig.institutionId,
          bankName: sig.bankName,
          institutionType: sig.institutionType,
          color: sig.color,
          matchedBy: 'sender-domain',
        };
      }
    }
  }

  const combined = `${from} ${subject} ${body.slice(0, 1200)}`.toLowerCase();
  for (const sig of INDONESIAN_BANK_EMAIL_SIGNATURES) {
    if (sig.keywords.some((kw) => combined.includes(kw))) {
      return {
        institutionId: sig.institutionId,
        bankName: sig.bankName,
        institutionType: sig.institutionType,
        color: sig.color,
        matchedBy: 'keyword',
      };
    }
  }

  // Fallback: ambil nama pengirim sebelum '@' atau '<'
  const senderLabel = from.replace(/<[^>]+>/g, '').replace(/"/g, '').trim();
  return {
    institutionId: null,
    bankName: senderLabel.slice(0, 40) || 'Bank / E-Wallet',
    institutionType: 'BANK',
    color: '#2528D0',
    matchedBy: 'fallback',
  };
}

function parseLocalizedNumber(raw: string): number | null {
  const cleaned = raw.replace(/\s+/g, '').trim();
  if (!cleaned) return null;

  // Format Indonesia: 1.250.000,00 atau 1.250.000
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(cleaned)) {
    const normalized = cleaned.replace(/\./g, '').replace(',', '.');
    const n = Number(normalized);
    return Number.isFinite(n) && n > 0 ? n : null;
  }

  // Format Inggris/US: 1,250,000.00 atau 1,250,000
  if (/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(cleaned)) {
    const normalized = cleaned.replace(/,/g, '');
    const n = Number(normalized);
    return Number.isFinite(n) && n > 0 ? n : null;
  }

  // Format desimal koma sederhana: 45000,50
  if (/^\d+,\d{1,2}$/.test(cleaned)) {
    const n = Number(cleaned.replace(',', '.'));
    return Number.isFinite(n) && n > 0 ? n : null;
  }

  // Format desimal titik sederhana: 45000.50 atau 45000
  if (/^\d+(\.\d{1,2})?$/.test(cleaned)) {
    const n = Number(cleaned);
    return Number.isFinite(n) && n > 0 ? n : null;
  }

  return null;
}

function extractAmountAndCurrency(subject: string, body: string): {
  amount: number;
  currency: string;
} | null {
  const text = `${subject}\n${body}`;
  const lines = text.split(/\r?\n/);

  const amountRegex = /(Rp\.?|IDR|USD|SGD|MYR|EUR|JPY|AUD|GBP|\$)\s*([0-9][0-9.,]*)/gi;

  const candidates: Array<{ amount: number; currency: string; priority: number }> = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (!line) continue;
    const prevLine = i > 0 ? lines[i - 1].trim().toLowerCase() : '';
    const lower = line.toLowerCase();
    const context = `${prevLine} ${lower}`;

    // Hindari baris saldo akhir / sisa saldo / biaya admin / limit
    const isBalanceLine =
      /(saldo\s*(akhir|tersedia|sekarang)|sisa\s*(saldo|limit)|available\s*balance|biaya\s*(admin|transaksi|transfer|layanan)|admin\s*fee)/i.test(
        context,
      );

    const isPrimaryAmountLine =
      /(nominal|jumlah(\s*transaksi|\s*transfer|\s*pembayaran)?|total(\s*bayar|\s*transaksi|\s*pembayaran|\s*transfer|\s*pembelian|\s*tagihan)?|sebesar|amount|nilai\s*transaksi|dana\s*(masuk|keluar)|uang\s*(masuk|keluar))/i.test(
        context,
      );

    let match: RegExpExecArray | null;
    amountRegex.lastIndex = 0;
    while ((match = amountRegex.exec(line)) !== null) {
      const sym = match[1].toUpperCase().replace('.', '');
      const currency = sym === 'RP' ? 'IDR' : sym === '$' ? 'USD' : sym;
      const num = parseLocalizedNumber(match[2]);
      if (!num || num <= 0) continue;
      // Untuk IDR, abaikan angka terlalu kecil (< 100) yang biasanya kode/poin
      if (currency === 'IDR' && num < 100) continue;

      let priority = 1;
      if (isPrimaryAmountLine) priority += 6;
      if (isBalanceLine) priority -= 5;
      candidates.push({ amount: num, currency, priority });
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.priority - a.priority);
  return { amount: candidates[0].amount, currency: candidates[0].currency };
}

function extractTransactionDate(text: string, fallbackDate?: Date | string | null): string {
  // Format ISO: 2026-12-27
  const isoMatch = text.match(/\b(20\d{2})[-/](0?[1-9]|1[0-2])[-/](0?[1-9]|[12]\d|3[01])\b/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
  }

  // Format DD/MM/YYYY atau DD-MM-YYYY
  const dmyMatch = text.match(/\b(0?[1-9]|[12]\d|3[01])[-/](0?[1-9]|1[0-2])[-/](20\d{2})\b/);
  if (dmyMatch) {
    return `${dmyMatch[3]}-${dmyMatch[2].padStart(2, '0')}-${dmyMatch[1].padStart(2, '0')}`;
  }

  // Format DD MMM YYYY (Indonesia / English), mis. 27 Des 2026 / 15 Mei 2026
  const namedMonthMatch = text.match(
    /\b(0?[1-9]|[12]\d|3[01])\s+([A-Za-z]{3,10})\s+(20\d{2})\b/,
  );
  if (namedMonthMatch) {
    const m = INDONESIAN_MONTHS[namedMonthMatch[2].toLowerCase()];
    if (m) {
      return `${namedMonthMatch[3]}-${String(m).padStart(2, '0')}-${namedMonthMatch[1].padStart(2, '0')}`;
    }
  }

  if (fallbackDate) {
    const dt = fallbackDate instanceof Date ? fallbackDate : new Date(fallbackDate);
    if (!Number.isNaN(dt.getTime())) return dt.toISOString().slice(0, 10);
  }
  return new Date().toISOString().slice(0, 10);
}

function extractMerchant(subject: string, body: string, type: 'INCOME' | 'EXPENSE', bankName: string): string {
  const labeledPatterns =
    type === 'INCOME'
      ? [
          /(?:nama\s*pengirim|pengirim|dari\s*rekening|dari|sender)\s*(?:[:\-|]|\r?\n)\s*([^\r\n|]+)/i,
          /(?:keterangan|berita|catatan|remark)\s*(?:[:\-|]|\r?\n)\s*([^\r\n|]+)/i,
          /transfer\s+dari\s+([A-Za-z0-9 .,'&_-]{2,60})/i,
        ]
      : [
          /(?:nama\s*merchant|merchant|toko|lokasi|penyedia\s*jasa|nama\s*toko)\s*(?:[:\-|]|\r?\n)\s*([^\r\n|]+)/i,
          /(?:nama\s*penerima|penerima|kepada|tujuan|beneficiary|recipient)\s*(?:[:\-|]|\r?\n)\s*([^\r\n|]+)/i,
          /(?:pembayaran\s*(?:qris\s*)?(?:ke|di)|transfer\s*ke)\s+([A-Za-z0-9 .,'&_-]{2,60})/i,
          /(?:keterangan|berita|catatan)\s*(?:[:\-|]|\r?\n)\s*([^\r\n|]+)/i,
        ];

  const text = `${body}\n${subject}`;
  for (const rx of labeledPatterns) {
    const m = text.match(rx);
    if (m && m[1]) {
      const cleaned = m[1]
        .replace(/\b(rp\.?|idr)\s*[0-9.,]+.*$/i, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 120);
      if (cleaned.length >= 2 && !/^\d{6,}$/.test(cleaned)) {
        return cleaned;
      }
    }
  }

  return type === 'INCOME' ? `Pemasukan ${bankName}` : `Transaksi ${bankName}`;
}

function extractReferenceNumber(text: string): string | null {
  const m = text.match(
    /(?:no\.?\s*ref(?:erensi)?|ref(?:erence)?\s*(?:no|id|#)|id\s*transaksi|transaction\s*id)\s*[:\-#]?\s*([A-Za-z0-9_-]{6,48})/i,
  );
  return m ? m[1] : null;
}

function extractAccountMask(text: string): string | null {
  const m = text.match(/(?:rekening|kartu|account|card)\s*(?:no\.?|nomor)?\s*[:\-]?\s*([*xX\d\s-]{4,24}\d{3,4})/i);
  return m ? m[1].replace(/\s+/g, ' ').trim().slice(0, 32) : null;
}

function inferCategoryHint(merchant: string, body: string, type: 'INCOME' | 'EXPENSE'): string {
  const txt = `${merchant} ${body}`.toLowerCase();
  if (type === 'INCOME') {
    if (/gaji|payroll|salary|tunjangan/.test(txt)) return 'Gaji';
    if (/cashback|reward|bunga|dividen|investasi/.test(txt)) return 'Investasi';
    if (/bonus|komisi|insentif/.test(txt)) return 'Bonus';
    return 'Pemasukan Lainnya';
  }
  if (/kopi|coffee|starbucks|kenangan|fore|resto|cafe|kafe|makan|food|gofood|grabfood|shopeefood|warung|bakmi|sushi|ramen|mcd|kfc|hokben|indomaret|alfamart/.test(txt)) {
    return 'Makanan & Minuman';
  }
  if (/grab|gojek|bluebird|kai|kereta|mrt|transjakarta|bensin|pertamina|shell|parkir|tol|tiket|garuda|airasia|traveloka|tiket\.com/.test(txt)) {
    return 'Transportasi';
  }
  if (/pln|listrik|pdam|indihome|telkomsel|xl|indosat|byu|biznet|firstmedia|bpjs|internet|pulsa|tagihan/.test(txt)) {
    return 'Tagihan & Utilitas';
  }
  if (/tokopedia|shopee|blibli|lazada|uniqlo|zara|mall|belanja|supermarket|superindo|hypermart/.test(txt)) {
    return 'Belanja';
  }
  if (/netflix|spotify|youtube|bioskop|xxi|cgv|steam|playstation|apple\.com|google\s*play/.test(txt)) {
    return 'Hiburan';
  }
  if (/apotek|kimia\s*farma|halodoc|rumah\s*sakit|klinik|dokter/.test(txt)) {
    return 'Kesehatan';
  }
  return 'Lainnya';
}

/**
 * Agen pembaca email transaksi bank & e-wallet Indonesia.
 * Mendeteksi nama bank/institusi, arah transaksi (Pemasukan vs Pengeluaran),
 * nominal, mata uang, merchant, tanggal, dan nomor referensi secara deterministik.
 */
export function parseBankEmail(input: RawBankEmailInput): ParsedBankEmailResult {
  const from = (input.from || '').trim();
  const subject = (input.subject || '').trim();
  const body = (input.body || '').trim();
  const combined = `${subject}\n${body}`;

  const bank = detectBankFromEmail(from, subject, body);

  // 1. Tolak email OTP, login alert, promo, atau transaksi gagal
  for (const noiseRx of NOISE_PATTERNS) {
    if (noiseRx.test(combined)) {
      return {
        isTransaction: false,
        reason: 'Email terdeteksi bukan transaksi (OTP / login / gagal / promo)',
        detectedBank: bank.bankName,
        institutionId: bank.institutionId,
        institutionType: bank.institutionType,
        bankColor: bank.color,
        bankMatchedBy: bank.matchedBy,
        type: 'EXPENSE',
        amount: '0.00',
        currency: 'IDR',
        transactionDate: extractTransactionDate(combined, input.receivedAt),
        merchant: '',
        referenceNumber: null,
        accountMask: null,
        categoryHint: 'Lainnya',
        confidence: 0,
        note: '',
      };
    }
  }

  // 2. Ekstrak nominal & mata uang
  const money = extractAmountAndCurrency(subject, body);
  if (!money) {
    return {
      isTransaction: false,
      reason: 'Tidak ditemukan nominal transaksi valid pada email',
      detectedBank: bank.bankName,
      institutionId: bank.institutionId,
      institutionType: bank.institutionType,
      bankColor: bank.color,
      bankMatchedBy: bank.matchedBy,
      type: 'EXPENSE',
      amount: '0.00',
      currency: 'IDR',
      transactionDate: extractTransactionDate(combined, input.receivedAt),
      merchant: '',
      referenceNumber: null,
      accountMask: null,
      categoryHint: 'Lainnya',
      confidence: 0,
      note: '',
    };
  }

  // 3. Klasifikasi INCOME vs EXPENSE
  let incomeScore = 0;
  let expenseScore = 0;
  for (const p of INCOME_PHRASES) {
    if (p.pattern.test(combined)) incomeScore += p.weight;
  }
  for (const p of EXPENSE_PHRASES) {
    if (p.pattern.test(combined)) expenseScore += p.weight;
  }

  // Harus ada sinyal transaksi finansial jika bank tidak teridentifikasi dari domain/keyword
  if (bank.matchedBy === 'fallback' && incomeScore === 0 && expenseScore === 0) {
    return {
      isTransaction: false,
      reason: 'Email tidak memiliki indikasi notifikasi bank atau transaksi finansial',
      detectedBank: bank.bankName,
      institutionId: null,
      institutionType: 'BANK',
      bankColor: bank.color,
      bankMatchedBy: 'fallback',
      type: 'EXPENSE',
      amount: '0.00',
      currency: money.currency,
      transactionDate: extractTransactionDate(combined, input.receivedAt),
      merchant: '',
      referenceNumber: null,
      accountMask: null,
      categoryHint: 'Lainnya',
      confidence: 0,
      note: '',
    };
  }

  const type: 'INCOME' | 'EXPENSE' = incomeScore > expenseScore ? 'INCOME' : 'EXPENSE';
  const transactionDate = extractTransactionDate(combined, input.receivedAt);
  const merchant = extractMerchant(subject, body, type, bank.bankName);
  const referenceNumber = extractReferenceNumber(combined);
  const accountMask = extractAccountMask(combined);
  const categoryHint = inferCategoryHint(merchant, body, type);

  let confidence = 55;
  if (bank.matchedBy === 'sender-domain') confidence += 25;
  else if (bank.matchedBy === 'keyword') confidence += 18;
  if (Math.abs(incomeScore - expenseScore) >= 3) confidence += 10;
  if (referenceNumber) confidence += 5;
  if (merchant && !merchant.startsWith('Transaksi ') && !merchant.startsWith('Pemasukan ')) {
    confidence += 5;
  }
  confidence = Math.min(99, confidence);

  const noteParts = [`[${bank.bankName}] ${subject}`];
  if (referenceNumber) noteParts.push(`Ref: ${referenceNumber}`);
  if (accountMask) noteParts.push(`Rek: ${accountMask}`);

  return {
    isTransaction: true,
    detectedBank: bank.bankName,
    institutionId: bank.institutionId,
    institutionType: bank.institutionType,
    bankColor: bank.color,
    bankMatchedBy: bank.matchedBy,
    type,
    amount: toFixedMoneyString(money.amount),
    currency: money.currency,
    transactionDate,
    merchant,
    referenceNumber,
    accountMask,
    categoryHint,
    confidence,
    note: noteParts.join(' • ').slice(0, 500),
  };
}

export interface ImapProviderPreset {
  provider: 'IMAP_GMAIL' | 'IMAP_OUTLOOK' | 'IMAP_YAHOO' | 'IMAP_ICLOUD' | 'IMAP_CUSTOM';
  label: string;
  imapHost: string;
  imapPort: number;
  imapSecure: boolean;
  guide: string;
}

export const IMAP_PROVIDER_PRESETS: readonly ImapProviderPreset[] = [
  {
    provider: 'IMAP_GMAIL',
    label: 'Gmail (App Password)',
    imapHost: 'imap.gmail.com',
    imapPort: 993,
    imapSecure: true,
    guide: 'Aktifkan 2-Step Verification di myaccount.google.com lalu buat App Password (16 karakter).',
  },
  {
    provider: 'IMAP_OUTLOOK',
    label: 'Outlook / Hotmail / Live',
    imapHost: 'outlook.office365.com',
    imapPort: 993,
    imapSecure: true,
    guide: 'Gunakan App Password dari keamanan akun Microsoft (account.microsoft.com/security).',
  },
  {
    provider: 'IMAP_YAHOO',
    label: 'Yahoo Mail',
    imapHost: 'imap.mail.yahoo.com',
    imapPort: 993,
    imapSecure: true,
    guide: 'Buat App Password khusus di pengaturan keamanan Yahoo Mail.',
  },
  {
    provider: 'IMAP_ICLOUD',
    label: 'iCloud Mail',
    imapHost: 'imap.mail.me.com',
    imapPort: 993,
    imapSecure: true,
    guide: 'Buat App-Specific Password di appleid.apple.com.',
  },
  {
    provider: 'IMAP_CUSTOM',
    label: 'Domain / Server IMAP Lainnya',
    imapHost: '',
    imapPort: 993,
    imapSecure: true,
    guide: 'Masukkan alamat host IMAP server email Anda (umumnya port 993 SSL/TLS).',
  },
] as const;
