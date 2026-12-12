import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@fintrack/db';
import Decimal from 'decimal.js';
import {
  FINTRACK_ASSISTANT_SYSTEM_PROMPT,
  formatCurrency,
  toFixedMoneyString,
  type AssistantSseEvent,
} from '@fintrack/shared';
import { getEnv } from '../../config/env';
import { PrismaService } from '../../prisma/prisma.service';
import { LlmAdapterFactory } from './adapters/llm-adapter.factory';
import type { LlmChatMessage } from './adapters/llm-provider.interface';
import { AssistantToolsService } from './assistant-tools.service';

@Injectable()
export class AssistantService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly adapterFactory: LlmAdapterFactory,
    private readonly toolsService: AssistantToolsService,
  ) {}

  async listConversations(userId: string) {
    return this.prisma.conversation.findMany({
      where: { userId, deletedAt: null },
      orderBy: { lastMessageAt: 'desc' },
      take: 30,
    });
  }

  async createConversation(userId: string, title?: string) {
    return this.prisma.conversation.create({
      data: {
        userId,
        title: title?.trim().slice(0, 160) || 'Obrolan Baru',
        lastMessageAt: new Date(),
      },
    });
  }

  async getMessages(userId: string, conversationId: string) {
    const conv = await this.prisma.conversation.findFirst({
      where: { id: conversationId, userId, deletedAt: null },
    });
    if (!conv) {
      throw new NotFoundException({
        code: 'CONVERSATION_NOT_FOUND',
        message: 'Percakapan tidak ditemukan',
      });
    }

    const [messages, pendingActions] = await Promise.all([
      this.prisma.message.findMany({
        where: { conversationId: conv.id, userId },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.aiPendingAction.findMany({
        where: { conversationId: conv.id, userId, status: 'PENDING' },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    return { conversation: conv, messages, pendingActions };
  }

  async deleteConversation(userId: string, conversationId: string) {
    const conv = await this.prisma.conversation.findFirst({
      where: { id: conversationId, userId, deletedAt: null },
    });
    if (!conv) {
      throw new NotFoundException({
        code: 'CONVERSATION_NOT_FOUND',
        message: 'Percakapan tidak ditemukan',
      });
    }
    await this.prisma.conversation.update({
      where: { id: conv.id },
      data: { deletedAt: new Date() },
    });
    return { deleted: true, id: conv.id };
  }

  async streamChat(
    userId: string,
    input: { conversationId?: string; message: string },
    emit: (event: AssistantSseEvent) => void,
  ): Promise<void> {
    await this.enforceHourlyRateLimit(userId);

    const env = getEnv();
    let conversation = input.conversationId
      ? await this.prisma.conversation.findFirst({
          where: { id: input.conversationId, userId, deletedAt: null },
        })
      : null;

    if (!conversation) {
      conversation = await this.prisma.conversation.create({
        data: {
          userId,
          title: input.message.slice(0, 60),
          lastMessageAt: new Date(),
        },
      });
    }

    const userMsg = await this.prisma.message.create({
      data: {
        userId,
        conversationId: conversation.id,
        role: 'USER',
        content: input.message,
      },
    });

    emit({ type: 'meta', conversationId: conversation.id, messageId: userMsg.id });

    // Ambil konteks terbatas (AI_MAX_CONTEXT_MESSAGES terakhir)
    const history = await this.prisma.message.findMany({
      where: { conversationId: conversation.id, userId },
      orderBy: { createdAt: 'desc' },
      take: env.AI_MAX_CONTEXT_MESSAGES,
    });
    const orderedHistory = history.reverse();

    const llmMessages: LlmChatMessage[] = orderedHistory.map((m) => ({
      role: m.role.toLowerCase() as LlmChatMessage['role'],
      content: m.content,
      toolName: m.toolName ?? undefined,
    }));

    const adapter = this.adapterFactory.create();
    const tools = this.toolsService.getToolDefinitions();
    const startMs = Date.now();

    let totalPromptTokens = 0;
    let totalCompletionTokens = 0;
    let finalText = '';

    // Maksimal 2 putaran tool calling agar aman dari loop tak berujung
    for (let turn = 0; turn < 2; turn += 1) {
      const completion = await adapter.complete({
        systemPrompt: FINTRACK_ASSISTANT_SYSTEM_PROMPT,
        messages: llmMessages,
        tools,
      });

      totalPromptTokens += completion.usage.promptTokens;
      totalCompletionTokens += completion.usage.completionTokens;

      if (completion.toolCalls.length === 0) {
        finalText = completion.text;
        break;
      }

      for (const call of completion.toolCalls) {
        emit({ type: 'tool_start', toolName: call.name });
        const toolResult = await this.toolsService.executeTool(
          userId,
          conversation.id,
          call.name,
          call.arguments,
        );
        emit({ type: 'tool_end', toolName: call.name });

        const serializedResult = JSON.stringify(toolResult.data);
        await this.prisma.message.create({
          data: {
            userId,
            conversationId: conversation.id,
            role: 'TOOL',
            content: serializedResult,
            toolName: call.name,
            toolPayload: call.arguments as Prisma.InputJsonValue,
          },
        });

        if (toolResult.pendingAction) {
          emit({
            type: 'action_required',
            actionId: toolResult.pendingAction.id,
            actionType: toolResult.pendingAction.actionType,
            previewSummary: toolResult.pendingAction.previewSummary,
            payload: toolResult.pendingAction.payload,
            expiresAt: toolResult.pendingAction.expiresAt.toISOString(),
          });
        }

        llmMessages.push({
          role: 'tool',
          toolName: call.name,
          toolCallId: call.id,
          content: serializedResult,
        });
      }
    }

    if (!finalText) {
      finalText = 'Permintaan telah diproses. Silakan cek detail di atas.';
    }

    // Stream token bertahap via SSE
    const chunks = finalText.match(/.{1,24}(\s|$)/g) ?? [finalText];
    for (const chunk of chunks) {
      emit({ type: 'token', delta: chunk });
    }

    const assistantMsg = await this.prisma.message.create({
      data: {
        userId,
        conversationId: conversation.id,
        role: 'ASSISTANT',
        content: finalText,
        tokenCount: totalCompletionTokens,
      },
    });

    await Promise.all([
      this.prisma.conversation.update({
        where: { id: conversation.id },
        data: { lastMessageAt: new Date() },
      }),
      this.prisma.aiUsageLog.create({
        data: {
          userId,
          conversationId: conversation.id,
          provider: adapter.providerName,
          model: adapter.modelName,
          promptTokens: totalPromptTokens,
          completionTokens: totalCompletionTokens,
          totalTokens: totalPromptTokens + totalCompletionTokens,
          latencyMs: Date.now() - startMs,
        },
      }),
    ]);

    emit({
      type: 'done',
      messageId: assistantMsg.id,
      usage: {
        promptTokens: totalPromptTokens,
        completionTokens: totalCompletionTokens,
        totalTokens: totalPromptTokens + totalCompletionTokens,
      },
    });
  }

  async ocrReceipt(
    userId: string,
    file: Express.Multer.File | undefined,
    conversationId?: string,
  ) {
    if (!file) {
      throw new BadRequestException({ code: 'FILE_REQUIRED', message: 'Foto struk wajib diunggah' });
    }
    await this.enforceHourlyRateLimit(userId);

    const conv =
      conversationId
        ? await this.prisma.conversation.findFirst({
            where: { id: conversationId, userId, deletedAt: null },
          })
        : null;
    const targetConv =
      conv ??
      (await this.prisma.conversation.create({
        data: { userId, title: `Scan Struk: ${file.originalname.slice(0, 40)}`, lastMessageAt: new Date() },
      }));

    const adapter = this.adapterFactory.create();
    const extracted = await adapter.extractReceipt({
      buffer: file.buffer,
      mimeType: file.mimetype,
      fileName: file.originalname,
    });

    const proposed = await this.toolsService.createReceiptPendingAction(
      userId,
      targetConv.id,
      extracted,
    );

    return {
      conversationId: targetConv.id,
      extracted,
      pendingAction: proposed.pendingAction,
    };
  }

  /**
   * Insight proaktif berbasis SQL & kalkulasi backend (tanpa mengarang angka oleh LLM):
   * - Prediksi total pengeluaran akhir bulan
   * - Deteksi lonjakan pengeluaran tidak biasa (>1.5x rata-rata 3 bulan)
   * - Deteksi langganan berulang berdasarkan merchant & nominal yang berulang
   */
  async getProactiveInsights(userId: string) {
    const now = new Date();
    const year = now.getUTCFullYear();
    const month = now.getUTCMonth() + 1;
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const dayOfMonth = Math.max(1, now.getUTCDate());

    const thisMonthStart = new Date(Date.UTC(year, month - 1, 1));
    const threeMonthsAgo = new Date(Date.UTC(year, month - 4, 1));

    const [thisMonthExpenses, pastExpenses] = await Promise.all([
      this.prisma.transaction.findMany({
        where: {
          userId,
          type: 'EXPENSE',
          deletedAt: null,
          date: { gte: thisMonthStart, lte: now },
        },
        include: { category: { select: { name: true } } },
      }),
      this.prisma.transaction.findMany({
        where: {
          userId,
          type: 'EXPENSE',
          deletedAt: null,
          date: { gte: threeMonthsAgo, lt: thisMonthStart },
        },
        include: { category: { select: { name: true } } },
      }),
    ]);

    const insights: Array<{
      type: 'FORECAST' | 'ANOMALY' | 'SUBSCRIPTION' | 'TIP';
      severity: 'info' | 'warning';
      title: string;
      description: string;
    }> = [];

    // 1. Prediksi pengeluaran akhir bulan
    const currentTotal = thisMonthExpenses.reduce(
      (acc, t) => acc.plus(t.baseAmount.toString()),
      new Decimal(0),
    );
    const dailyAvg = currentTotal.dividedBy(dayOfMonth);
    const projectedEndOfMonth = dailyAvg.times(daysInMonth);

    insights.push({
      type: 'FORECAST',
      severity: 'info',
      title: 'Proyeksi Pengeluaran Akhir Bulan',
      description: `Dengan rata-rata ${formatCurrency(dailyAvg, 'IDR')}/hari (${dayOfMonth}/${daysInMonth} hari), estimasi total pengeluaran akhir bulan sekitar ${formatCurrency(projectedEndOfMonth, 'IDR')}.`,
    });

    // 2. Deteksi anomali per kategori vs rata-rata bulanan 3 bulan lalu
    const currentByCat = new Map<string, Decimal>();
    for (const tx of thisMonthExpenses) {
      const name = tx.category?.name ?? 'Lainnya';
      currentByCat.set(name, (currentByCat.get(name) ?? new Decimal(0)).plus(tx.baseAmount.toString()));
    }
    const pastByCat = new Map<string, Decimal>();
    for (const tx of pastExpenses) {
      const name = tx.category?.name ?? 'Lainnya';
      pastByCat.set(name, (pastByCat.get(name) ?? new Decimal(0)).plus(tx.baseAmount.toString()));
    }

    for (const [catName, curAmt] of currentByCat.entries()) {
      const pastAvg = (pastByCat.get(catName) ?? new Decimal(0)).dividedBy(3);
      if (pastAvg.greaterThan(0) && curAmt.greaterThan(pastAvg.times('1.5'))) {
        insights.push({
          type: 'ANOMALY',
          severity: 'warning',
          title: `Lonjakan pengeluaran pada ${catName}`,
          description: `Pengeluaran ${catName} bulan ini (${formatCurrency(curAmt, 'IDR')}) lebih dari 1,5x rata-rata 3 bulan terakhir (${formatCurrency(pastAvg, 'IDR')}).`,
        });
      }
    }

    // 3. Deteksi potensi langganan berulang (merchant sama + nominal sama >= 2 bulan berbeda)
    const merchantMonths = new Map<string, { merchant: string; amount: string; months: Set<string> }>();
    for (const tx of [...pastExpenses, ...thisMonthExpenses]) {
      if (!tx.merchant) continue;
      const key = `${tx.merchant.toLowerCase().trim()}|${toFixedMoneyString(tx.baseAmount.toString())}`;
      const mKey = `${tx.date.getUTCFullYear()}-${tx.date.getUTCMonth() + 1}`;
      const entry = merchantMonths.get(key) ?? {
        merchant: tx.merchant,
        amount: toFixedMoneyString(tx.baseAmount.toString()),
        months: new Set<string>(),
      };
      entry.months.add(mKey);
      merchantMonths.set(key, entry);
    }

    for (const sub of merchantMonths.values()) {
      if (sub.months.size >= 2) {
        insights.push({
          type: 'SUBSCRIPTION',
          severity: 'info',
          title: `Potensi langganan berulang: ${sub.merchant}`,
          description: `Terdeteksi pembayaran rutin sebesar ${formatCurrency(sub.amount, 'IDR')} di ${sub.months.size} bulan berbeda. Cek apakah langganan ini masih aktif dipakai.`,
        });
      }
    }

    return {
      generatedAt: now.toISOString(),
      projectedEndOfMonth: toFixedMoneyString(projectedEndOfMonth),
      insights,
    };
  }

  private async enforceHourlyRateLimit(userId: string): Promise<void> {
    const limit = getEnv().AI_RATE_LIMIT_PER_HOUR;
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    const count = await this.prisma.aiUsageLog.count({
      where: { userId, createdAt: { gte: oneHourAgo } },
    });
    if (count >= limit) {
      throw new HttpException(
        {
          code: 'AI_RATE_LIMITED',
          message: `Batas penggunaan asisten AI (${limit} pesan/jam) tercapai. Silakan coba lagi nanti.`,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }
}
