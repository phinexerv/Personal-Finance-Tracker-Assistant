import { categorizeIndonesianMerchant } from '@fintrack/shared';
import type {
  LlmChatMessage,
  LlmCompletionResult,
  LlmProviderAdapter,
  LlmToolCall,
  LlmToolDefinition,
  ReceiptOcrExtraction,
} from './llm-provider.interface';

/**
 * Ekstraktor nominal bahasa Indonesia: "35 ribu", "35rb", "1,5 juta", "Rp 45.000", "25k"
 */
export function parseIndonesianNaturalAmount(text: string): string | null {
  const lower = text.toLowerCase();

  const jtMatch = /(\d+(?:[.,]\d+)?)\s*(juta|jt)\b/.exec(lower);
  if (jtMatch) {
    const num = Number(jtMatch[1].replace(',', '.')) * 1_000_000;
    return Number.isFinite(num) && num > 0 ? num.toFixed(2) : null;
  }

  const rbMatch = /(\d+(?:[.,]\d+)?)\s*(ribu|rb|k)\b/.exec(lower);
  if (rbMatch) {
    const num = Number(rbMatch[1].replace(',', '.')) * 1_000;
    return Number.isFinite(num) && num > 0 ? num.toFixed(2) : null;
  }

  const rpMatch = /(?:rp\.?\s*)?(\d{1,3}(?:\.\d{3})+|\d{4,9})\b/.exec(lower);
  if (rpMatch) {
    const digits = rpMatch[1].replace(/\./g, '');
    const num = Number(digits);
    return Number.isFinite(num) && num > 0 ? num.toFixed(2) : null;
  }

  return null;
}

export class MockLlmAdapter implements LlmProviderAdapter {
  readonly providerName = 'mock';
  readonly modelName = 'fintrack-local-v1';

  async complete(input: {
    systemPrompt: string;
    messages: LlmChatMessage[];
    tools: LlmToolDefinition[];
  }): Promise<LlmCompletionResult> {
    const lastMsg = input.messages[input.messages.length - 1];
    const lastUserMsg = [...input.messages].reverse().find((m) => m.role === 'user');
    const userText = (lastUserMsg?.content ?? '').trim();
    const lower = userText.toLowerCase();

    // Jika pesan terakhir adalah hasil tool, susun jawaban final dari data tool
    if (lastMsg?.role === 'tool') {
      return this.formatToolResponse(lastMsg.toolName ?? '', lastMsg.content, userText);
    }

    // Tolak permintaan jelas di luar topik keuangan pribadi
    if (
      /\b(resep|politik|cuaca|kode python|buatkan puisi|lirik lagu|skor bola)\b/.test(lower)
    ) {
      return this.wrapText(
        'Maaf, saya adalah FinTrack yang khusus membantu pengelolaan keuangan pribadi Anda (pencatatan transaksi, anggaran, target tabungan, dan laporan). Ada hal keuangan yang bisa saya bantu hari ini?',
        userText,
      );
    }

    // 1. Input transaksi natural: "tadi makan siang 35 ribu pakai gopay" / "habis isi bensin spbu 100rb" / "warteg 20rb"
    const extractedAmount = parseIndonesianNaturalAmount(userText);
    const looksLikeNewTransaction =
      Boolean(extractedAmount) &&
      /\b(beli|makan|bayar|jajan|kopi|ongkir|bensin|spbu|pertamina|shell|warteg|warung|burjo|warmindo|warkop|parkir|belanja|ngopi|grab|gojek|terima|gaji|dapat|pemasukan|transfer|catat)\b/.test(
        lower,
      ) &&
      !/\b(berapa|banding|total|ringkasan|anggaran|budget|target|goal|50\/30\/20|rencana)\b/.test(
        lower,
      );

    // 1b. Pertanyaan klasifikasi merchant: "warteg / burjo / spbu masuk kategori apa?"
    const asksMerchantCategory =
      !looksLikeNewTransaction &&
      /\b(kategori|kategorikan|masuk\s*kategori|jenis\s*pengeluaran)\b/.test(lower) &&
      !/\b(anggaran|budget|semua\s*kategori)\b/.test(lower);

    if (asksMerchantCategory) {
      return this.wrapToolCalls(
        [
          {
            id: 'mock_call_classify_1',
            name: 'classifyMerchant',
            arguments: {
              merchant: this.extractMerchant(userText),
              context: userText,
              type: /\b(gaji|pemasukan|bonus|thr|cashback|refund)\b/.test(lower)
                ? 'INCOME'
                : 'EXPENSE',
            },
          },
        ],
        userText,
      );
    }

    if (looksLikeNewTransaction && extractedAmount) {
      const isIncome = /\b(gaji|terima|dapat|pemasukan|bonus|freelance|honor)\b/.test(lower);
      const accountHint = this.detectWalletHint(lower);
      const categoryHint = this.detectCategoryHint(lower, isIncome);
      const toolCalls: LlmToolCall[] = [
        {
          id: 'mock_call_tx_1',
          name: 'proposeCreateTransaction',
          arguments: {
            type: isIncome ? 'INCOME' : 'EXPENSE',
            amount: extractedAmount,
            accountNameHint: accountHint,
            categoryNameHint: categoryHint,
            merchant: this.extractMerchant(userText),
            note: userText,
            date: new Date().toISOString().slice(0, 10),
          },
        },
      ];
      return this.wrapToolCalls(toolCalls, userText);
    }

    // 2. Perencanaan 50/30/20
    if (/50\s*\/\s*30\s*\/\s*20|susun anggaran|bagi gaji/.test(lower)) {
      const income = extractedAmount ?? '10000000.00';
      return this.wrapToolCalls(
        [{ id: 'mock_call_plan', name: 'get503020Plan', arguments: { monthlyIncome: income } }],
        userText,
      );
    }

    // 3. Buat target tabungan
    if (/\b(buat|tambah|pasang)\b.*\b(target|goal|tabungan)\b/.test(lower) && extractedAmount) {
      return this.wrapToolCalls(
        [
          {
            id: 'mock_call_goal',
            name: 'proposeCreateGoal',
            arguments: {
              name: userText.slice(0, 60),
              targetAmount: extractedAmount,
            },
          },
        ],
        userText,
      );
    }

    // 4. Cek status anggaran
    if (/\b(anggaran|budget|sisa budget|batas)\b/.test(lower)) {
      return this.wrapToolCalls(
        [{ id: 'mock_call_budget', name: 'getBudgetStatus', arguments: {} }],
        userText,
      );
    }

    // 5. Cek saldo dompet
    if (/\b(saldo|dompet|rekening|uang saya)\b/.test(lower)) {
      return this.wrapToolCalls(
        [{ id: 'mock_call_acc', name: 'getAccountBalances', arguments: {} }],
        userText,
      );
    }

    // 6. Cek target tabungan
    if (/\b(target|goal|tabungan|dana darurat)\b/.test(lower)) {
      return this.wrapToolCalls(
        [{ id: 'mock_call_goals', name: 'getGoalsProgress', arguments: {} }],
        userText,
      );
    }

    // 7. Cek tagihan jatuh tempo
    if (/\b(tagihan|bill|jatuh tempo|langganan)\b/.test(lower)) {
      return this.wrapToolCalls(
        [{ id: 'mock_call_bills', name: 'getUpcomingBills', arguments: {} }],
        userText,
      );
    }

    // 8. Tanya jawab pengeluaran / perbandingan bulan lalu
    if (/\b(pengeluaran|belanja|makan|berapa|banding|bulan ini|bulan lalu|ringkasan|boros)\b/.test(lower)) {
      const categoryHint = this.detectCategoryHint(lower, false);
      return this.wrapToolCalls(
        [
          {
            id: 'mock_call_summary',
            name: 'getSpendingSummary',
            arguments: {
              categoryNameHint: /\b(makan|transport|tagihan|hiburan|belanja|kesehatan)\b/.test(lower)
                ? categoryHint
                : undefined,
              comparePreviousMonth: /\b(banding|bulan lalu|naik|turun)\b/.test(lower),
            },
          },
        ],
        userText,
      );
    }

    return this.wrapText(
      'Halo! Saya FinTrack, asisten keuangan pribadi Anda. Anda bisa mencatat transaksi langsung lewat chat (contoh: "tadi makan siang 35 ribu pakai gopay"), menanyakan pengeluaran bulan ini, mengecek saldo/anggaran, atau menyusun rencana anggaran 50/30/20.',
      userText,
    );
  }

  async extractReceipt(input: {
    buffer: Buffer;
    mimeType: string;
    fileName: string;
  }): Promise<ReceiptOcrExtraction> {
    const cleanName = input.fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
    const detectedAmt = parseIndonesianNaturalAmount(cleanName) ?? '45000.00';
    return {
      merchant: cleanName ? cleanName.slice(0, 60) : 'Merchant Struk',
      amount: detectedAmt,
      currency: 'IDR',
      date: new Date().toISOString().slice(0, 10),
      categoryHint: 'Makan & Minum',
      items: [{ name: 'Item dari struk', price: detectedAmt }],
      confidence: 0.72,
    };
  }

  private formatToolResponse(
    toolName: string,
    rawContent: string,
    userText: string,
  ): LlmCompletionResult {
    try {
      const data = JSON.parse(rawContent) as Record<string, unknown>;
      if (data.requiresConfirmation && typeof data.previewSummary === 'string') {
        return this.wrapText(
          `Saya sudah menyiapkan data berikut untuk Anda:\n\n${data.previewSummary}\n\nSilakan tekan tombol **Konfirmasi** pada kartu di bawah untuk menyimpannya, atau **Tolak** jika ingin membatalkan.`,
          userText,
        );
      }
      if (toolName === 'getSpendingSummary' && typeof data.summaryText === 'string') {
        return this.wrapText(data.summaryText, userText);
      }
      if (toolName === 'getBudgetStatus' && typeof data.summaryText === 'string') {
        return this.wrapText(data.summaryText, userText);
      }
      if (toolName === 'getAccountBalances' && typeof data.summaryText === 'string') {
        return this.wrapText(data.summaryText, userText);
      }
      if (toolName === 'getGoalsProgress' && typeof data.summaryText === 'string') {
        return this.wrapText(data.summaryText, userText);
      }
      if (toolName === 'getUpcomingBills' && typeof data.summaryText === 'string') {
        return this.wrapText(data.summaryText, userText);
      }
      if (toolName === 'classifyMerchant' && typeof data.summaryText === 'string') {
        return this.wrapText(data.summaryText, userText);
      }
      if (toolName === 'get503020Plan' && typeof data.summaryText === 'string') {
        return this.wrapText(
          `${data.summaryText}\n\n*Catatan: Ini merupakan edukasi perencanaan keuangan umum, bukan nasihat investasi, hukum, atau pajak profesional.*`,
          userText,
        );
      }
      return this.wrapText(
        `Berikut informasi berdasarkan data keuangan Anda: ${JSON.stringify(data)}`,
        userText,
      );
    } catch {
      return this.wrapText(rawContent, userText);
    }
  }

  private detectWalletHint(lower: string): string | undefined {
    const wallets = ['gopay', 'ovo', 'dana', 'shopeepay', 'bca', 'mandiri', 'bri', 'bni', 'jago', 'tunai', 'cash', 'kartu kredit'];
    return wallets.find((w) => lower.includes(w));
  }

  private detectCategoryHint(lower: string, isIncome: boolean): string {
    return categorizeIndonesianMerchant({
      merchant: lower,
      text: lower,
      type: isIncome ? 'INCOME' : 'EXPENSE',
    }).categoryName;
  }

  private extractMerchant(text: string): string {
    const cleaned = text
      .replace(/\b(tadi|barusan|saya|aku|beli|bayar|pakai|via|dengan|sebesar|rp\.?)\b/gi, '')
      .replace(/\d+(?:[.,]\d+)?\s*(juta|jt|ribu|rb|k)?/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
    return cleaned.slice(0, 80) || 'Transaksi via Chat';
  }

  private wrapText(text: string, prompt: string): LlmCompletionResult {
    const promptTokens = Math.max(10, Math.ceil(prompt.length / 4));
    const completionTokens = Math.max(10, Math.ceil(text.length / 4));
    return {
      text,
      toolCalls: [],
      usage: { promptTokens, completionTokens, totalTokens: promptTokens + completionTokens },
      provider: this.providerName,
      model: this.modelName,
    };
  }

  private wrapToolCalls(toolCalls: LlmToolCall[], prompt: string): LlmCompletionResult {
    const promptTokens = Math.max(15, Math.ceil(prompt.length / 4));
    return {
      text: '',
      toolCalls,
      usage: { promptTokens, completionTokens: 20, totalTokens: promptTokens + 20 },
      provider: this.providerName,
      model: this.modelName,
    };
  }
}
