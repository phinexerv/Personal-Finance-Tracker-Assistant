import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
} from '@nestjs/common';
import { categorizeIndonesianMerchant } from '@fintrack/shared';
import { getEnv } from '../../config/env';
import { PrismaService } from '../../prisma/prisma.service';
import { ReceiptLlmClient, type LlmUsage } from './receipt-llm.client';

// =========================================================
// Types
// =========================================================
export interface ReceiptLineItem {
  name: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

export interface ParsedReceipt {
  isReceipt: boolean;
  merchant: string;
  merchantAddress: string | null;
  date: string | null;
  time: string | null;
  currency: string;
  items: ReceiptLineItem[];
  subtotal: number | null;
  tax: number | null;
  serviceCharge: number | null;
  discount: number | null;
  rounding: number | null;
  total: number | null;
  paymentMethod: string | null;
  receiptNumber: string | null;
  suggestedCategoryId: string | null;
  categoryReason: string | null;
  confidence: number;
}

export type AgentStepStatus = 'done' | 'warning' | 'skipped';

export interface AgentStep {
  id: 'extract' | 'verify' | 'reflect' | 'memory' | 'categorize' | 'wallet' | 'duplicate';
  label: string;
  status: AgentStepStatus;
  detail: string;
  durationMs: number;
}

export interface ReceiptScanResult {
  receipt: ParsedReceipt;
  validation: {
    itemsSum: number;
    computedTotal: number;
    declaredTotal: number | null;
    difference: number;
    consistent: boolean;
    correctedByAgent: boolean;
  };
  suggestion: {
    type: 'EXPENSE';
    amount: string;
    currency: string;
    date: string;
    merchant: string;
    note: string;
    categoryId: string | null;
    categoryName: string | null;
    categorySource: 'memory' | 'ai' | 'keyword' | 'fallback';
    accountId: string | null;
    accountName: string | null;
    accountSource: 'payment-method' | 'most-used' | 'fallback';
  };
  duplicates: Array<{ id: string; date: string; amount: string; merchant: string | null }>;
  warnings: string[];
  agent: {
    mode: 'ai' | 'demo';
    provider: string;
    model: string;
    steps: AgentStep[];
    usage: LlmUsage;
    durationMs: number;
  };
}

interface CategoryRow {
  id: string;
  name: string;
}

interface AccountRow {
  id: string;
  name: string;
  type: string;
  institutionName: string | null;
  currency: string;
}

const ALLOWED_MIME = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

const MAX_FILE_BYTES = 8 * 1024 * 1024;

// =========================================================
// Structured output schema (Gemini responseSchema / OpenAPI subset)
// =========================================================
const RECEIPT_SCHEMA: Record<string, unknown> = {
  type: 'OBJECT',
  properties: {
    isReceipt: { type: 'BOOLEAN', description: 'true jika gambar adalah nota/struk/invoice belanja' },
    merchant: { type: 'STRING', description: 'Nama toko/merchant, rapi tanpa kode cabang' },
    merchantAddress: { type: 'STRING', nullable: true },
    date: { type: 'STRING', nullable: true, description: 'Tanggal transaksi format YYYY-MM-DD' },
    time: { type: 'STRING', nullable: true, description: 'Jam transaksi format HH:mm' },
    currency: { type: 'STRING', description: 'Kode ISO 4217, default IDR' },
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING' },
          quantity: { type: 'NUMBER' },
          unitPrice: { type: 'NUMBER' },
          total: { type: 'NUMBER' },
        },
        required: ['name', 'quantity', 'unitPrice', 'total'],
      },
    },
    subtotal: { type: 'NUMBER', nullable: true },
    tax: { type: 'NUMBER', nullable: true, description: 'PPN/PB1/pajak restoran' },
    serviceCharge: { type: 'NUMBER', nullable: true },
    discount: { type: 'NUMBER', nullable: true, description: 'Total potongan/diskon/voucher (angka positif)' },
    rounding: { type: 'NUMBER', nullable: true, description: 'Pembulatan (bisa negatif)' },
    total: { type: 'NUMBER', nullable: true, description: 'Grand total yang dibayar' },
    paymentMethod: {
      type: 'STRING',
      nullable: true,
      description: 'Metode bayar: Tunai/Cash, Debit BCA, QRIS, GoPay, OVO, DANA, ShopeePay, Kartu Kredit, dll',
    },
    receiptNumber: { type: 'STRING', nullable: true },
    suggestedCategoryId: {
      type: 'STRING',
      nullable: true,
      description: 'ID kategori pengeluaran pengguna yang paling cocok (dari daftar yang diberikan)',
    },
    categoryReason: { type: 'STRING', nullable: true },
    confidence: { type: 'NUMBER', description: 'Keyakinan pembacaan 0-1' },
  },
  required: ['isReceipt', 'merchant', 'currency', 'items', 'total', 'confidence'],
};

// Aturan kata kunci untuk fallback kategori (tanpa LLM)
const KEYWORD_RULES: Array<{ pattern: RegExp; categoryHints: string[] }> = [
  {
    pattern:
      /resto|restaurant|rumah makan|warung|warteg|cafe|caf[eé]|kopi|coffee|bakso|mie|nasi|ayam|sate|pizza|burger|kfc|mcd|mcdonald|starbucks|janji jiwa|kenangan|chatime|solaria|hokben|bakery|roti|es teh|makan|minum|food|dimsum|seafood/i,
    categoryHints: ['makan', 'minum', 'food', 'kuliner'],
  },
  {
    pattern: /indomaret|alfamart|alfamidi|superindo|hypermart|transmart|lottemart|giant|hero|ranch|carrefour|supermarket|minimarket|grocery|sayur|pasar|lawson|family ?mart|circle ?k/i,
    categoryHints: ['belanja kebutuhan', 'kebutuhan', 'belanja', 'groceries'],
  },
  {
    pattern: /pertamina|shell|bp |vivo|spbu|bensin|pertalite|pertamax|solar|parkir|parking|tol |e-?toll|grab|gojek|maxim|taxi|taksi|bluebird|kereta|krl|mrt|lrt|transjakarta|tiket/i,
    categoryHints: ['transport', 'bensin', 'kendaraan'],
  },
  {
    pattern: /apotek|apotik|pharmacy|kimia farma|guardian|century|watsons|klinik|rumah sakit|hospital|dokter|obat|lab/i,
    categoryHints: ['kesehatan', 'health', 'obat'],
  },
  {
    pattern: /pln|listrik|token|pdam|air |telkom|indihome|wifi|internet|pulsa|paket data|tagihan|bpjs/i,
    categoryHints: ['tagihan', 'utilitas', 'listrik'],
  },
  {
    pattern: /cinema|xxi|cgv|cinepolis|bioskop|netflix|spotify|game|steam|timezone|karaoke|hiburan/i,
    categoryHints: ['hiburan', 'langganan', 'entertainment'],
  },
  {
    pattern: /uniqlo|h&m|zara|matahari|fashion|pakaian|baju|sepatu|shoes|ace hardware|ikea|informa|gramedia|elektronik|erafone|ibox/i,
    categoryHints: ['belanja', 'shopping', 'fashion', 'gaya hidup'],
  },
  {
    pattern: /sekolah|kursus|buku|pendidikan|universitas|kampus|les /i,
    categoryHints: ['pendidikan', 'edukasi'],
  },
];

const PAYMENT_TOKENS: Array<{ pattern: RegExp; tokens: string[]; cash?: boolean }> = [
  { pattern: /tunai|cash|kontan/i, tokens: ['tunai', 'cash', 'dompet'], cash: true },
  { pattern: /gopay|go-pay/i, tokens: ['gopay'] },
  { pattern: /\bovo\b/i, tokens: ['ovo'] },
  { pattern: /\bdana\b/i, tokens: ['dana'] },
  { pattern: /shopee ?pay|spay/i, tokens: ['shopeepay', 'shopee'] },
  { pattern: /link ?aja/i, tokens: ['linkaja'] },
  { pattern: /\bbca\b/i, tokens: ['bca'] },
  { pattern: /mandiri|livin/i, tokens: ['mandiri'] },
  { pattern: /\bbri\b|brimo/i, tokens: ['bri'] },
  { pattern: /\bbni\b/i, tokens: ['bni'] },
  { pattern: /\bbsi\b/i, tokens: ['bsi'] },
  { pattern: /cimb/i, tokens: ['cimb'] },
  { pattern: /jago/i, tokens: ['jago'] },
  { pattern: /seabank/i, tokens: ['seabank'] },
  { pattern: /permata/i, tokens: ['permata'] },
  { pattern: /\bbtn\b/i, tokens: ['btn'] },
  { pattern: /blu\b|bca digital/i, tokens: ['blu'] },
  { pattern: /kartu kredit|credit card|visa|master ?card|jcb/i, tokens: ['kredit', 'credit', 'kartu'] },
];

@Injectable()
export class ReceiptAgentService {
  private readonly logger = new Logger(ReceiptAgentService.name);

  constructor(private readonly prisma: PrismaService) {}

  // =========================================================
  // Main agent loop
  // =========================================================
  async scan(userId: string, file: Express.Multer.File | undefined): Promise<ReceiptScanResult> {
    if (!file || !file.buffer?.length) {
      throw new BadRequestException({ code: 'FILE_REQUIRED', message: 'Foto nota wajib diunggah' });
    }
    const mimeType = (file.mimetype || '').toLowerCase();
    if (!ALLOWED_MIME.has(mimeType)) {
      throw new BadRequestException({
        code: 'UNSUPPORTED_FILE',
        message: 'Format foto tidak didukung. Gunakan JPG, PNG, WEBP, atau HEIC.',
      });
    }
    if (file.size > MAX_FILE_BYTES) {
      throw new BadRequestException({
        code: 'FILE_TOO_LARGE',
        message: 'Ukuran foto maksimal 8 MB',
      });
    }

    await this.enforceRateLimit(userId);

    const startedAt = Date.now();
    const llm = new ReceiptLlmClient();
    const steps: AgentStep[] = [];
    const warnings: string[] = [];
    const usage: LlmUsage = { promptTokens: 0, completionTokens: 0, totalTokens: 0 };
    const image = { buffer: file.buffer, mimeType: mimeType === 'image/jpg' ? 'image/jpeg' : mimeType };

    const [categories, accounts] = await Promise.all([
      this.prisma.category.findMany({
        where: { userId, type: 'EXPENSE', deletedAt: null },
        select: { id: true, name: true },
        orderBy: { sortOrder: 'asc' },
      }),
      this.prisma.account.findMany({
        where: { userId, deletedAt: null, isArchived: false },
        select: { id: true, name: true, type: true, institutionName: true, currency: true },
        orderBy: { createdAt: 'asc' },
      }),
    ]);

    // ---------- STEP 1: Vision extraction ----------
    let receipt: ParsedReceipt;
    let t0 = Date.now();
    if (llm.available) {
      try {
        const res = await this.withTimeout(
          llm.generate<Partial<ParsedReceipt>>({
            prompt: this.buildExtractionPrompt(categories),
            schema: RECEIPT_SCHEMA,
            image,
            temperature: 0.1,
          }),
          40_000,
        );
        addUsage(usage, res.usage);
        receipt = this.normalizeReceipt(res.data);
      } catch (err) {
        const msg = (err as Error).message || '';
        this.logger.warn(`Receipt extraction failed: ${msg}`);
        const isQuota = /\(429\)/.test(msg);
        const isBusy = /\(503\)|\(502\)|\(504\)|AbortError|timeout/i.test(msg);
        throw new HttpException(
          {
            code: isQuota ? 'AI_QUOTA_EXCEEDED' : isBusy ? 'AI_TEMPORARILY_BUSY' : 'RECEIPT_AI_FAILED',
            message: isQuota
              ? 'Kuota sementara AI Gemini sedang penuh. Tunggu 1 menit lalu coba lagi.'
              : isBusy
                ? 'Server AI Gemini sedang padat. Silakan coba lagi beberapa detik lagi.'
                : 'AI gagal membaca nota. Pastikan foto jelas, tidak buram, dan coba lagi.',
          },
          isQuota ? HttpStatus.TOO_MANY_REQUESTS : HttpStatus.BAD_GATEWAY,
        );
      }
      if (!receipt.isReceipt) {
        throw new BadRequestException({
          code: 'NOT_A_RECEIPT',
          message: 'Gambar tidak terdeteksi sebagai nota/struk belanja. Coba foto ulang notanya.',
        });
      }
      steps.push({
        id: 'extract',
        label: 'Membaca nota dengan AI Vision',
        status: 'done',
        detail: `${receipt.merchant} • ${receipt.items.length} item terbaca • keyakinan ${Math.round(receipt.confidence * 100)}%`,
        durationMs: Date.now() - t0,
      });
    } else {
      receipt = this.buildDemoReceipt(file.originalname);
      warnings.push(
        'Mode demo: AI Vision belum aktif di server. Pasang GEMINI_API_KEY agar nota asli dapat dibaca otomatis.',
      );
      steps.push({
        id: 'extract',
        label: 'Membaca nota (mode demo)',
        status: 'warning',
        detail: 'GEMINI_API_KEY belum disetel — menampilkan contoh hasil scan',
        durationMs: Date.now() - t0,
      });
    }

    // ---------- STEP 2: Arithmetic verification ----------
    t0 = Date.now();
    let validation = this.verifyTotals(receipt);
    let correctedByAgent = false;
    steps.push({
      id: 'verify',
      label: 'Memvalidasi total & perhitungan',
      status: validation.consistent ? 'done' : 'warning',
      detail: validation.consistent
        ? `Jumlah item, pajak & diskon cocok dengan total ${fmtIdr(validation.declaredTotal ?? validation.computedTotal)}`
        : `Selisih ${fmtIdr(validation.difference)} antara rincian item dan total nota`,
      durationMs: Date.now() - t0,
    });

    // ---------- STEP 3: Self-correction (reflection loop) ----------
    if (!validation.consistent && llm.available && receipt.items.length > 0) {
      t0 = Date.now();
      try {
        const res = await this.withTimeout(
          llm.generate<Partial<ParsedReceipt>>({
            prompt: this.buildReflectionPrompt(categories, receipt, validation),
            schema: RECEIPT_SCHEMA,
            image,
            temperature: 0,
          }),
          35_000,
        );
        addUsage(usage, res.usage);
        const revised = this.normalizeReceipt(res.data);
        const revisedValidation = this.verifyTotals(revised);
        const improved =
          revised.isReceipt &&
          (revisedValidation.consistent || revisedValidation.difference < validation.difference);
        if (improved) {
          receipt = {
            ...revised,
            suggestedCategoryId: revised.suggestedCategoryId ?? receipt.suggestedCategoryId,
          };
          validation = revisedValidation;
          correctedByAgent = true;
        }
        steps.push({
          id: 'reflect',
          label: 'Membaca ulang & mengoreksi diri',
          status: improved && revisedValidation.consistent ? 'done' : 'warning',
          detail: improved
            ? revisedValidation.consistent
              ? 'Koreksi berhasil — rincian kini cocok dengan total'
              : `Selisih dikurangi menjadi ${fmtIdr(revisedValidation.difference)}`
            : 'Pembacaan ulang tidak menemukan perbaikan — total nota tetap dipakai',
          durationMs: Date.now() - t0,
        });
      } catch (err) {
        this.logger.warn(`Receipt reflection failed: ${(err as Error).message}`);
        steps.push({
          id: 'reflect',
          label: 'Membaca ulang & mengoreksi diri',
          status: 'skipped',
          detail: 'Koreksi otomatis dilewati (timeout AI)',
          durationMs: Date.now() - t0,
        });
      }
    }
    if (!validation.consistent) {
      warnings.push('Rincian item tidak sepenuhnya cocok dengan total — periksa nominal sebelum menyimpan.');
    }

    const finalAmount = Math.round(
      validation.declaredTotal && validation.declaredTotal > 0
        ? validation.declaredTotal
        : validation.computedTotal,
    );
    if (finalAmount <= 0) {
      warnings.push('Total nota tidak terbaca. Isi nominal secara manual.');
    }

    // ---------- STEP 4: Merchant memory ----------
    t0 = Date.now();
    const memory = await this.lookupMerchantMemory(userId, receipt.merchant);
    steps.push({
      id: 'memory',
      label: 'Mencocokkan riwayat merchant',
      status: memory ? 'done' : 'skipped',
      detail: memory
        ? `Pernah ${memory.count}x belanja di merchant ini → kategori "${memory.categoryName}"`
        : 'Merchant baru — belum ada riwayat',
      durationMs: Date.now() - t0,
    });

    // ---------- STEP 5: Category decision ----------
    t0 = Date.now();
    const category = this.decideCategory(categories, receipt, memory);
    steps.push({
      id: 'categorize',
      label: 'Menentukan kategori',
      status: category.id ? 'done' : 'warning',
      detail: category.id
        ? `${category.name} (${CATEGORY_SOURCE_LABEL[category.source]})${
            category.source === 'ai' && receipt.categoryReason ? ` — ${receipt.categoryReason}` : ''
          }`
        : 'Belum ada kategori pengeluaran — buat kategori terlebih dahulu',
      durationMs: Date.now() - t0,
    });

    // ---------- STEP 6: Wallet matching ----------
    t0 = Date.now();
    const wallet = await this.matchWallet(userId, accounts, receipt.paymentMethod);
    steps.push({
      id: 'wallet',
      label: 'Mencocokkan dompet pembayaran',
      status: wallet.id ? 'done' : 'warning',
      detail: wallet.id
        ? `${wallet.name}${receipt.paymentMethod ? ` (nota: ${receipt.paymentMethod})` : ''}`
        : 'Belum ada dompet — tambahkan dompet terlebih dahulu',
      durationMs: Date.now() - t0,
    });

    // ---------- STEP 7: Duplicate detection ----------
    t0 = Date.now();
    const finalDate = this.resolveDate(receipt.date, warnings);
    const duplicates = finalAmount > 0 ? await this.findDuplicates(userId, finalAmount, finalDate) : [];
    if (duplicates.length > 0) {
      warnings.push('Transaksi dengan nominal & tanggal yang sama sudah ada — kemungkinan nota ini sudah dicatat.');
    }
    steps.push({
      id: 'duplicate',
      label: 'Mengecek transaksi ganda',
      status: duplicates.length > 0 ? 'warning' : 'done',
      detail:
        duplicates.length > 0
          ? `${duplicates.length} transaksi serupa ditemukan`
          : 'Tidak ada transaksi ganda',
      durationMs: Date.now() - t0,
    });

    if (receipt.confidence < 0.6 && llm.available) {
      warnings.push('Keyakinan AI rendah — foto mungkin buram atau terpotong.');
    }

    const durationMs = Date.now() - startedAt;
    if (llm.available) {
      await this.prisma.aiUsageLog
        .create({
          data: {
            userId,
            provider: llm.provider,
            model: llm.model,
            promptTokens: usage.promptTokens,
            completionTokens: usage.completionTokens,
            totalTokens: usage.totalTokens,
            latencyMs: durationMs,
          },
        })
        .catch(() => undefined);
    }

    return {
      receipt,
      validation: { ...validation, correctedByAgent },
      suggestion: {
        type: 'EXPENSE',
        amount: finalAmount > 0 ? finalAmount.toFixed(2) : '',
        currency: receipt.currency || 'IDR',
        date: finalDate,
        merchant: receipt.merchant.slice(0, 150),
        note: this.buildNote(receipt),
        categoryId: category.id,
        categoryName: category.name,
        categorySource: category.source,
        accountId: wallet.id,
        accountName: wallet.name,
        accountSource: wallet.source,
      },
      duplicates,
      warnings,
      agent: {
        mode: llm.available ? 'ai' : 'demo',
        provider: llm.provider,
        model: llm.model,
        steps,
        usage,
        durationMs,
      },
    };
  }

  getStatus() {
    const llm = new ReceiptLlmClient();
    return {
      aiEnabled: llm.available,
      provider: llm.provider,
      model: llm.model,
    };
  }

  // =========================================================
  // Prompts
  // =========================================================
  private buildExtractionPrompt(categories: CategoryRow[]): string {
    const categoryList = categories.length
      ? categories.map((c) => `- ${c.id} | ${c.name}`).join('\n')
      : '(pengguna belum punya kategori)';
    return [
      'Anda adalah agen akuntansi ahli membaca nota/struk belanja Indonesia (minimarket, restoran, SPBU, apotek, e-commerce, invoice, struk EDC/QRIS).',
      'Tugas: ekstrak isi nota pada gambar menjadi JSON sesuai skema.',
      '',
      'ATURAN PENTING:',
      '1. Di nota Indonesia titik (.) adalah pemisah ribuan dan koma (,) desimal. "35.000" = 35000, "1.250.500" = 1250500, "12.500,00" = 12500.',
      '2. Semua nominal ditulis sebagai ANGKA murni dalam satuan rupiah (bukan string, tanpa "Rp", tanpa pemisah).',
      '3. total = GRAND TOTAL yang benar-benar dibayar (cari kata TOTAL, GRAND TOTAL, TOTAL BAYAR, JUMLAH, TAGIHAN). Jangan pakai angka TUNAI/CASH/KEMBALI/CHANGE sebagai total.',
      '4. items = setiap baris barang/menu. Jika ada qty (mis. "2 x 12.500"), isi quantity=2, unitPrice=12500, total=25000. Jangan masukkan baris pajak, diskon, subtotal, tunai, atau kembalian sebagai item.',
      '5. discount ditulis sebagai angka positif. tax = PPN/PB1/pajak restoran. serviceCharge = service/layanan.',
      '6. date format YYYY-MM-DD (nota biasanya DD/MM/YY atau DD-MM-YYYY). Jika tahun 2 digit, anggap 20xx. Jika tidak ada tanggal, isi null.',
      '7. merchant = nama toko yang rapi (mis. "Indomaret", "Kopi Kenangan"), bukan alamat atau nomor cabang.',
      '8. paymentMethod = metode pembayaran tertulis (Tunai, Debit BCA, QRIS, GoPay, OVO, DANA, ShopeePay, Kartu Kredit). null jika tidak ada.',
      '9. Perbaiki salah baca OCR yang jelas (O→0, l→1, S→5) berdasarkan konteks harga.',
      '10. Jika gambar BUKAN nota/struk, isi isReceipt=false dan items kosong.',
      '11. confidence = seberapa yakin Anda terhadap angka total (0-1).',
      '',
      'Pilih juga suggestedCategoryId dari daftar kategori pengeluaran pengguna berikut (wajib salah satu ID di daftar, atau null), dan beri categoryReason singkat:',
      categoryList,
    ].join('\n');
  }

  private buildReflectionPrompt(
    categories: CategoryRow[],
    previous: ParsedReceipt,
    validation: ReturnType<ReceiptAgentService['verifyTotals']>,
  ): string {
    const prev = {
      merchant: previous.merchant,
      items: previous.items,
      subtotal: previous.subtotal,
      tax: previous.tax,
      serviceCharge: previous.serviceCharge,
      discount: previous.discount,
      rounding: previous.rounding,
      total: previous.total,
    };
    return [
      this.buildExtractionPrompt(categories),
      '',
      '=== PEMERIKSAAN ULANG (SELF-CORRECTION) ===',
      'Pembacaan Anda sebelumnya menghasilkan data berikut:',
      JSON.stringify(prev),
      '',
      `Masalah: jumlah item = ${validation.itemsSum}, perhitungan (subtotal + pajak + service - diskon + pembulatan) = ${validation.computedTotal}, tetapi total tertulis = ${validation.declaredTotal ?? 'tidak terbaca'} (selisih ${validation.difference}).`,
      'Baca ulang nota dengan sangat teliti: periksa setiap harga, qty, item yang terlewat atau terhitung ganda, baris diskon/promo, pajak, dan angka TOTAL.',
      'Kembalikan JSON LENGKAP yang sudah dikoreksi sesuai skema. Jika nota memang menampilkan harga sudah termasuk pajak, biarkan tax berisi nilai informasinya namun pastikan total benar.',
    ].join('\n');
  }

  // =========================================================
  // Normalization & validation
  // =========================================================
  private normalizeReceipt(raw: Partial<ParsedReceipt>): ParsedReceipt {
    const num = (v: unknown): number | null => {
      if (v === null || v === undefined || v === '') return null;
      if (typeof v === 'number') return Number.isFinite(v) ? v : null;
      const cleaned = String(v)
        .replace(/[^\d,.-]/g, '')
        .replace(/\.(?=\d{3}(\D|$))/g, '')
        .replace(',', '.');
      const n = Number(cleaned);
      return Number.isFinite(n) ? n : null;
    };

    const currency = (typeof raw.currency === 'string' && /^[A-Za-z]{3}$/.test(raw.currency)
      ? raw.currency.toUpperCase()
      : 'IDR');

    let items: ReceiptLineItem[] = (Array.isArray(raw.items) ? raw.items : [])
      .map((it) => {
        const quantity = Math.max(1, num((it as ReceiptLineItem).quantity) ?? 1);
        let unitPrice = num((it as ReceiptLineItem).unitPrice) ?? 0;
        let total = num((it as ReceiptLineItem).total) ?? 0;
        if (!total && unitPrice) total = unitPrice * quantity;
        if (!unitPrice && total) unitPrice = total / quantity;
        return {
          name: String((it as ReceiptLineItem).name ?? 'Item').trim().slice(0, 120) || 'Item',
          quantity,
          unitPrice: Math.abs(unitPrice),
          total: Math.abs(total),
        };
      })
      .filter((it) => it.total > 0 || it.unitPrice > 0)
      .slice(0, 80);

    let subtotal = num(raw.subtotal);
    let tax = num(raw.tax);
    let serviceCharge = num(raw.serviceCharge);
    let discount = num(raw.discount);
    let rounding = num(raw.rounding);
    let total = num(raw.total);

    // Heuristik: AI kadang membaca "35.000" sebagai 35 → skala ulang ke ribuan untuk IDR
    if (currency === 'IDR') {
      const maxVal = Math.max(total ?? 0, subtotal ?? 0, ...items.map((i) => i.total));
      if (maxVal > 0 && maxVal < 500) {
        const scale = (v: number | null) => (v === null ? null : v * 1000);
        items = items.map((i) => ({ ...i, unitPrice: i.unitPrice * 1000, total: i.total * 1000 }));
        subtotal = scale(subtotal);
        tax = scale(tax);
        serviceCharge = scale(serviceCharge);
        discount = scale(discount);
        rounding = scale(rounding);
        total = scale(total);
      }
    }

    const merchant =
      typeof raw.merchant === 'string' && raw.merchant.trim()
        ? raw.merchant.trim().replace(/\s+/g, ' ').slice(0, 150)
        : 'Merchant Nota';

    const confidenceRaw = num(raw.confidence) ?? 0.8;
    return {
      isReceipt: raw.isReceipt !== false,
      merchant,
      merchantAddress: typeof raw.merchantAddress === 'string' ? raw.merchantAddress.slice(0, 240) : null,
      date: typeof raw.date === 'string' ? raw.date : null,
      time: typeof raw.time === 'string' ? raw.time.slice(0, 5) : null,
      currency,
      items,
      subtotal,
      tax,
      serviceCharge,
      discount: discount === null ? null : Math.abs(discount),
      rounding,
      total: total === null ? null : Math.abs(total),
      paymentMethod: typeof raw.paymentMethod === 'string' ? raw.paymentMethod.slice(0, 60) : null,
      receiptNumber: typeof raw.receiptNumber === 'string' ? raw.receiptNumber.slice(0, 60) : null,
      suggestedCategoryId:
        typeof raw.suggestedCategoryId === 'string' ? raw.suggestedCategoryId : null,
      categoryReason: typeof raw.categoryReason === 'string' ? raw.categoryReason.slice(0, 160) : null,
      confidence: Math.min(1, Math.max(0, confidenceRaw > 1 ? confidenceRaw / 100 : confidenceRaw)),
    };
  }

  private verifyTotals(r: ParsedReceipt) {
    const itemsSum = round2(r.items.reduce((s, i) => s + i.total, 0));
    const base = r.subtotal ?? itemsSum;
    const computedTotal = round2(
      base + (r.tax ?? 0) + (r.serviceCharge ?? 0) - (r.discount ?? 0) + (r.rounding ?? 0),
    );
    const declaredTotal = r.total && r.total > 0 ? r.total : null;

    if (declaredTotal === null) {
      return {
        itemsSum,
        computedTotal,
        declaredTotal,
        difference: 0,
        consistent: computedTotal > 0,
      };
    }

    const tolerance = Math.max(200, declaredTotal * 0.01);
    const candidates = [
      computedTotal,
      itemsSum,
      r.subtotal ?? Number.NaN,
      round2(itemsSum - (r.discount ?? 0)),
      round2(itemsSum - (r.discount ?? 0) + (r.rounding ?? 0)),
    ].filter((v) => Number.isFinite(v) && v > 0);

    const difference = candidates.length
      ? Math.min(...candidates.map((c) => Math.abs(c - declaredTotal)))
      : declaredTotal;

    return {
      itemsSum,
      computedTotal,
      declaredTotal,
      difference: round2(difference),
      consistent: r.items.length === 0 ? true : difference <= tolerance,
    };
  }

  private resolveDate(raw: string | null, warnings: string[]): string {
    const today = new Date();
    const todayStr = today.toISOString().slice(0, 10);
    if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
      if (raw !== null) warnings.push('Tanggal nota tidak terbaca jelas — memakai tanggal hari ini.');
      return todayStr;
    }
    const d = new Date(`${raw}T12:00:00Z`);
    if (Number.isNaN(d.getTime())) return todayStr;
    const diffDays = (d.getTime() - today.getTime()) / 86_400_000;
    if (diffDays > 2 || diffDays < -730) {
      warnings.push(`Tanggal nota (${raw}) tampak tidak wajar — memakai tanggal hari ini.`);
      return todayStr;
    }
    return raw;
  }

  // =========================================================
  // Tools: memory, category, wallet, duplicates
  // =========================================================
  private async lookupMerchantMemory(userId: string, merchant: string) {
    const key = merchant
      .toLowerCase()
      .replace(/[^a-z0-9 ]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !['toko', 'the', 'cabang', 'store', 'pt', 'cv', 'tbk'].includes(w))
      .slice(0, 2)
      .join(' ');
    if (!key || merchant === 'Merchant Nota') return null;

    const rows = await this.prisma.transaction.findMany({
      where: {
        userId,
        type: 'EXPENSE',
        deletedAt: null,
        categoryId: { not: null },
        merchant: { contains: key, mode: 'insensitive' },
      },
      select: { categoryId: true, accountId: true, category: { select: { name: true } } },
      orderBy: { date: 'desc' },
      take: 20,
    });
    if (rows.length === 0) return null;

    const tally = new Map<string, { count: number; name: string }>();
    for (const r of rows) {
      if (!r.categoryId) continue;
      const cur = tally.get(r.categoryId) ?? { count: 0, name: r.category?.name ?? '' };
      cur.count += 1;
      tally.set(r.categoryId, cur);
    }
    const [bestId, best] = [...tally.entries()].sort((a, b) => b[1].count - a[1].count)[0] ?? [];
    if (!bestId || !best) return null;
    return { categoryId: bestId, categoryName: best.name, count: rows.length };
  }

  private decideCategory(
    categories: CategoryRow[],
    receipt: ParsedReceipt,
    memory: { categoryId: string; categoryName: string } | null,
  ): { id: string | null; name: string | null; source: 'memory' | 'ai' | 'keyword' | 'fallback' } {
    if (categories.length === 0) return { id: null, name: null, source: 'fallback' };

    if (memory) {
      const hit = categories.find((c) => c.id === memory.categoryId);
      if (hit) return { id: hit.id, name: hit.name, source: 'memory' };
    }

    if (receipt.suggestedCategoryId) {
      const hit = categories.find((c) => c.id === receipt.suggestedCategoryId);
      if (hit) return { id: hit.id, name: hit.name, source: 'ai' };
    }

    const itemsText = receipt.items.map((i) => i.name).join(' ');
    const skillResult = categorizeIndonesianMerchant({
      merchant: receipt.merchant,
      text: itemsText,
      type: 'EXPENSE',
    });
    if (skillResult.matchedKeyword) {
      const lowerHint = skillResult.categoryName.toLowerCase();
      const skillHit =
        categories.find((c) => c.name.toLowerCase() === lowerHint) ??
        categories.find(
          (c) =>
            c.name.toLowerCase().includes(lowerHint) || lowerHint.includes(c.name.toLowerCase()),
        );
      if (skillHit) return { id: skillHit.id, name: skillHit.name, source: 'keyword' };
    }

    const haystack = `${receipt.merchant} ${itemsText}`;
    for (const rule of KEYWORD_RULES) {
      if (!rule.pattern.test(haystack)) continue;
      const hit = categories.find((c) =>
        rule.categoryHints.some((h) => c.name.toLowerCase().includes(h)),
      );
      if (hit) return { id: hit.id, name: hit.name, source: 'keyword' };
    }

    const other =
      categories.find((c) => /lain/i.test(c.name)) ??
      categories.find((c) => /belanja/i.test(c.name)) ??
      categories[0];
    return { id: other.id, name: other.name, source: 'fallback' };
  }

  private async matchWallet(
    userId: string,
    accounts: AccountRow[],
    paymentMethod: string | null,
  ): Promise<{ id: string | null; name: string | null; source: 'payment-method' | 'most-used' | 'fallback' }> {
    if (accounts.length === 0) return { id: null, name: null, source: 'fallback' };

    if (paymentMethod) {
      for (const rule of PAYMENT_TOKENS) {
        if (!rule.pattern.test(paymentMethod)) continue;
        if (rule.cash) {
          const cash = accounts.find((a) => a.type === 'CASH');
          if (cash) return { id: cash.id, name: cash.name, source: 'payment-method' };
        }
        const hit = accounts.find((a) => {
          const hay = `${a.name} ${a.institutionName ?? ''}`.toLowerCase();
          return rule.tokens.some((t) => hay.includes(t));
        });
        if (hit) return { id: hit.id, name: hit.name, source: 'payment-method' };
        if (rule.tokens.includes('kredit')) {
          const cc = accounts.find((a) => a.type === 'CREDIT_CARD');
          if (cc) return { id: cc.id, name: cc.name, source: 'payment-method' };
        }
      }
    }

    const since = new Date(Date.now() - 60 * 86_400_000);
    const grouped = await this.prisma.transaction
      .groupBy({
        by: ['accountId'],
        where: { userId, type: 'EXPENSE', deletedAt: null, date: { gte: since } },
        _count: { _all: true },
        orderBy: { _count: { accountId: 'desc' } },
        take: 1,
      })
      .catch(() => [] as Array<{ accountId: string }>);
    const top = grouped[0] ? accounts.find((a) => a.id === grouped[0].accountId) : undefined;
    if (top) return { id: top.id, name: top.name, source: 'most-used' };

    return { id: accounts[0].id, name: accounts[0].name, source: 'fallback' };
  }

  private async findDuplicates(userId: string, amount: number, date: string) {
    const center = new Date(`${date}T12:00:00Z`).getTime();
    const rows = await this.prisma.transaction.findMany({
      where: {
        userId,
        type: 'EXPENSE',
        deletedAt: null,
        amount: amount.toFixed(2),
        date: { gte: new Date(center - 1.5 * 86_400_000), lte: new Date(center + 1.5 * 86_400_000) },
      },
      select: { id: true, date: true, amount: true, merchant: true },
      take: 3,
    });
    return rows.map((r) => ({
      id: r.id,
      date: r.date.toISOString().slice(0, 10),
      amount: r.amount.toString(),
      merchant: r.merchant,
    }));
  }

  // =========================================================
  // Helpers
  // =========================================================
  private buildNote(r: ParsedReceipt): string {
    const head = `Scan nota${r.receiptNumber ? ` #${r.receiptNumber}` : ''}`;
    if (r.items.length === 0) return head;
    const lines = r.items.map(
      (i) => `${i.name}${i.quantity > 1 ? ` x${i.quantity}` : ''} (${fmtIdr(i.total)})`,
    );
    const extras: string[] = [];
    if (r.discount) extras.push(`Diskon -${fmtIdr(r.discount)}`);
    if (r.tax) extras.push(`Pajak ${fmtIdr(r.tax)}`);
    if (r.serviceCharge) extras.push(`Service ${fmtIdr(r.serviceCharge)}`);
    return `${head} • ${r.items.length} item: ${lines.join(', ')}${extras.length ? ` • ${extras.join(', ')}` : ''}`.slice(
      0,
      1000,
    );
  }

  private buildDemoReceipt(fileName: string): ParsedReceipt {
    return {
      isReceipt: true,
      merchant: 'Contoh Nota (Mode Demo)',
      merchantAddress: null,
      date: new Date().toISOString().slice(0, 10),
      time: null,
      currency: 'IDR',
      items: [
        { name: 'Nasi Goreng Spesial', quantity: 1, unitPrice: 28000, total: 28000 },
        { name: 'Es Teh Manis', quantity: 2, unitPrice: 6000, total: 12000 },
      ],
      subtotal: 40000,
      tax: 4000,
      serviceCharge: null,
      discount: null,
      rounding: null,
      total: 44000,
      paymentMethod: 'Tunai',
      receiptNumber: fileName ? fileName.slice(0, 20) : null,
      suggestedCategoryId: null,
      categoryReason: null,
      confidence: 0.5,
    };
  }

  private async enforceRateLimit(userId: string): Promise<void> {
    const limit = getEnv().AI_RATE_LIMIT_PER_HOUR;
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    const count = await this.prisma.aiUsageLog.count({
      where: { userId, createdAt: { gte: oneHourAgo } },
    });
    if (count >= limit) {
      throw new HttpException(
        {
          code: 'AI_RATE_LIMITED',
          message: `Batas scan nota AI (${limit}/jam) tercapai. Silakan coba lagi nanti.`,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  private async withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
    let timer: NodeJS.Timeout | undefined;
    try {
      return await Promise.race([
        promise,
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error(`AI timeout setelah ${ms}ms`)), ms);
        }),
      ]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
}

const CATEGORY_SOURCE_LABEL: Record<'memory' | 'ai' | 'keyword' | 'fallback', string> = {
  memory: 'dari riwayat Anda',
  ai: 'saran AI',
  keyword: 'kata kunci',
  fallback: 'default',
};

function addUsage(target: LlmUsage, add: LlmUsage) {
  target.promptTokens += add.promptTokens;
  target.completionTokens += add.completionTokens;
  target.totalTokens += add.totalTokens;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function fmtIdr(n: number): string {
  return `Rp. ${Math.round(n).toLocaleString('id-ID')}`;
}
