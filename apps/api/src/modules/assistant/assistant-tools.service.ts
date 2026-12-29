import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@fintrack/db';
import Decimal from 'decimal.js';
import {
  calculate503020Plan,
  categorizeIndonesianMerchant,
  formatCurrency,
  toFixedMoneyString,
} from '@fintrack/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { BudgetsService } from '../budgets/budgets.service';
import { GoalsService } from '../goals/goals.service';
import { TransactionsService } from '../transactions/transactions.service';
import type { LlmToolDefinition } from './adapters/llm-provider.interface';

export interface ToolExecutionResult {
  data: Record<string, unknown>;
  pendingAction?: {
    id: string;
    actionType: string;
    previewSummary: string;
    payload: Record<string, unknown>;
    expiresAt: Date;
  };
}

@Injectable()
export class AssistantToolsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly transactionsService: TransactionsService,
    private readonly budgetsService: BudgetsService,
    private readonly goalsService: GoalsService,
  ) {}

  getToolDefinitions(): LlmToolDefinition[] {
    return [
      {
        name: 'getAccountBalances',
        description: 'Ambil daftar dompet/akun dan total saldo terkini milik pengguna.',
        parameters: { type: 'object', properties: {} },
      },
      {
        name: 'queryTransactions',
        description: 'Cari daftar transaksi milik pengguna dengan filter tanggal, kategori, atau kata kunci.',
        parameters: {
          type: 'object',
          properties: {
            startDate: { type: 'string', description: 'YYYY-MM-DD' },
            endDate: { type: 'string', description: 'YYYY-MM-DD' },
            categoryNameHint: { type: 'string' },
            search: { type: 'string' },
            limit: { type: 'number' },
          },
        },
      },
      {
        name: 'getSpendingSummary',
        description:
          'Hitung total pengeluaran/pemasukan bulan ini dan opsional perbandingan dengan bulan lalu melalui SQL.',
        parameters: {
          type: 'object',
          properties: {
            month: { type: 'number' },
            year: { type: 'number' },
            categoryNameHint: { type: 'string' },
            comparePreviousMonth: { type: 'boolean' },
          },
        },
      },
      {
        name: 'getBudgetStatus',
        description: 'Ambil status anggaran bulanan beserta progres dan peringatan 80%/100%.',
        parameters: {
          type: 'object',
          properties: {
            month: { type: 'number' },
            year: { type: 'number' },
          },
        },
      },
      {
        name: 'getGoalsProgress',
        description: 'Ambil progres seluruh target tabungan dan saran setoran bulanan.',
        parameters: { type: 'object', properties: {} },
      },
      {
        name: 'getUpcomingBills',
        description: 'Ambil daftar tagihan mendatang atau yang terlambat.',
        parameters: { type: 'object', properties: {} },
      },
      {
        name: 'get503020Plan',
        description: 'Hitung alokasi anggaran metode 50/30/20 berdasarkan penghasilan bulanan.',
        parameters: {
          type: 'object',
          properties: {
            monthlyIncome: { type: 'string', description: 'Angka pemasukan bulanan' },
          },
          required: ['monthlyIncome'],
        },
      },
      {
        name: 'classifyMerchant',
        description:
          'Skill pembaca & pengkategorian merchant/notifikasi transaksi Indonesia (SPBU, warung makan, warteg, burjo, warmindo, kafe, apotek, PLN, minimarket, dll) ke kategori milik pengguna.',
        parameters: {
          type: 'object',
          properties: {
            merchant: { type: 'string', description: 'Nama merchant atau tempat transaksi' },
            context: { type: 'string', description: 'Teks notifikasi atau keterangan tambahan (opsional)' },
            type: { type: 'string', enum: ['INCOME', 'EXPENSE'] },
          },
          required: ['merchant'],
        },
      },
      {
        name: 'proposeCreateTransaction',
        description:
          'Usulkan pembuatan transaksi baru (wajib konfirmasi pengguna sebelum tersimpan ke database).',
        parameters: {
          type: 'object',
          properties: {
            type: { type: 'string', enum: ['INCOME', 'EXPENSE'] },
            amount: { type: 'string' },
            accountNameHint: { type: 'string' },
            categoryNameHint: { type: 'string' },
            merchant: { type: 'string' },
            note: { type: 'string' },
            date: { type: 'string', description: 'YYYY-MM-DD' },
          },
          required: ['type', 'amount'],
        },
      },
      {
        name: 'proposeCreateBudget',
        description: 'Usulkan pembuatan batas anggaran bulanan untuk suatu kategori (wajib konfirmasi).',
        parameters: {
          type: 'object',
          properties: {
            categoryNameHint: { type: 'string' },
            limitAmount: { type: 'string' },
            month: { type: 'number' },
            year: { type: 'number' },
          },
          required: ['categoryNameHint', 'limitAmount'],
        },
      },
      {
        name: 'proposeCreateGoal',
        description: 'Usulkan pembuatan target tabungan baru (wajib konfirmasi pengguna).',
        parameters: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            targetAmount: { type: 'string' },
            deadline: { type: 'string', description: 'YYYY-MM-DD (opsional)' },
          },
          required: ['name', 'targetAmount'],
        },
      },
    ];
  }

  /**
   * Eksekusi tool secara aman. `userId` selalu berasal dari JWT terverifikasi, bukan dari LLM.
   */
  async executeTool(
    userId: string,
    conversationId: string,
    toolName: string,
    args: Record<string, unknown>,
  ): Promise<ToolExecutionResult> {
    switch (toolName) {
      case 'getAccountBalances':
        return { data: await this.handleGetAccountBalances(userId) };
      case 'queryTransactions':
        return { data: await this.handleQueryTransactions(userId, args) };
      case 'getSpendingSummary':
        return { data: await this.handleGetSpendingSummary(userId, args) };
      case 'getBudgetStatus':
        return { data: await this.handleGetBudgetStatus(userId, args) };
      case 'getGoalsProgress':
        return { data: await this.handleGetGoalsProgress(userId) };
      case 'getUpcomingBills':
        return { data: await this.handleGetUpcomingBills(userId) };
      case 'get503020Plan':
        return { data: this.handle503020Plan(args) };
      case 'classifyMerchant':
        return { data: await this.handleClassifyMerchant(userId, args) };
      case 'proposeCreateTransaction':
        return this.handleProposeCreateTransaction(userId, conversationId, args, 'AI_CHAT');
      case 'proposeCreateBudget':
        return this.handleProposeCreateBudget(userId, conversationId, args);
      case 'proposeCreateGoal':
        return this.handleProposeCreateGoal(userId, conversationId, args);
      default:
        return { data: { error: `Tool ${toolName} tidak dikenal` } };
    }
  }

  async createReceiptPendingAction(
    userId: string,
    conversationId: string,
    extracted: {
      merchant: string;
      amount: string;
      currency: string;
      date: string;
      categoryHint: string;
    },
  ) {
    return this.handleProposeCreateTransaction(
      userId,
      conversationId,
      {
        type: 'EXPENSE',
        amount: extracted.amount,
        categoryNameHint: extracted.categoryHint,
        merchant: extracted.merchant,
        note: `Hasil scan struk: ${extracted.merchant}`,
        date: extracted.date,
      },
      'AI_OCR',
    );
  }

  async confirmPendingAction(userId: string, actionId: string) {
    const action = await this.prisma.aiPendingAction.findFirst({
      where: { id: actionId, userId },
    });
    if (!action) {
      throw new NotFoundException({
        code: 'ACTION_NOT_FOUND',
        message: 'Aksi konfirmasi tidak ditemukan',
      });
    }
    if (action.status !== 'PENDING') {
      throw new BadRequestException({
        code: 'ACTION_ALREADY_RESOLVED',
        message: `Aksi ini sudah berstatus ${action.status}`,
      });
    }
    if (action.expiresAt <= new Date()) {
      await this.prisma.aiPendingAction.update({
        where: { id: action.id },
        data: { status: 'EXPIRED', resolvedAt: new Date() },
      });
      throw new BadRequestException({
        code: 'ACTION_EXPIRED',
        message: 'Waktu konfirmasi aksi sudah habis. Silakan ulangi permintaan.',
      });
    }

    const payload = action.payload as Record<string, unknown>;
    let executionResult: unknown;

    if (action.actionType === 'CREATE_TRANSACTION') {
      const source = payload.source === 'AI_OCR' ? 'AI_OCR' : 'AI_CHAT';
      executionResult = await this.transactionsService.create(
        userId,
        {
          accountId: String(payload.accountId),
          categoryId: String(payload.categoryId),
          type: payload.type as 'INCOME' | 'EXPENSE',
          amount: String(payload.amount),
          currency: String(payload.currency ?? 'IDR'),
          exchangeRate: '1',
          date: new Date(String(payload.date)),
          merchant: payload.merchant ? String(payload.merchant) : undefined,
          note: payload.note ? String(payload.note) : undefined,
        },
        source,
      );
    } else if (action.actionType === 'CREATE_BUDGET') {
      executionResult = await this.budgetsService.upsert(userId, {
        categoryId: String(payload.categoryId),
        month: Number(payload.month),
        year: Number(payload.year),
        limitAmount: String(payload.limitAmount),
        currency: String(payload.currency ?? 'IDR'),
        rolloverUnused: false,
      });
    } else if (action.actionType === 'CREATE_GOAL') {
      executionResult = await this.goalsService.create(userId, {
        name: String(payload.name),
        targetAmount: String(payload.targetAmount),
        currentAmount: '0',
        currency: String(payload.currency ?? 'IDR'),
        deadline: payload.deadline ? new Date(String(payload.deadline)) : null,
        icon: 'target',
        color: '#0EA5E9',
      });
    } else {
      throw new BadRequestException({
        code: 'UNSUPPORTED_ACTION',
        message: 'Tipe aksi tidak didukung',
      });
    }

    await this.prisma.aiPendingAction.update({
      where: { id: action.id },
      data: { status: 'CONFIRMED', resolvedAt: new Date() },
    });

    return {
      actionId: action.id,
      status: 'CONFIRMED',
      actionType: action.actionType,
      result: executionResult,
    };
  }

  async rejectPendingAction(userId: string, actionId: string) {
    const action = await this.prisma.aiPendingAction.findFirst({
      where: { id: actionId, userId },
    });
    if (!action) {
      throw new NotFoundException({
        code: 'ACTION_NOT_FOUND',
        message: 'Aksi konfirmasi tidak ditemukan',
      });
    }
    if (action.status !== 'PENDING') {
      return { actionId: action.id, status: action.status };
    }
    await this.prisma.aiPendingAction.update({
      where: { id: action.id },
      data: { status: 'REJECTED', resolvedAt: new Date() },
    });
    return { actionId: action.id, status: 'REJECTED' };
  }

  private async handleGetAccountBalances(userId: string) {
    const accounts = await this.prisma.account.findMany({
      where: { userId, deletedAt: null, isArchived: false },
      select: { id: true, name: true, type: true, currency: true, currentBalance: true },
    });
    if (accounts.length === 0) {
      return {
        accounts: [],
        summaryText: 'Anda belum memiliki dompet aktif. Silakan tambah dompet terlebih dahulu.',
      };
    }

    let totalIdr = new Decimal(0);
    const lines = accounts.map((a) => {
      if (a.currency === 'IDR') totalIdr = totalIdr.plus(a.currentBalance.toString());
      return `• ${a.name} (${a.type}): ${formatCurrency(a.currentBalance.toString(), a.currency)}`;
    });

    return {
      accounts: accounts.map((a) => ({
        name: a.name,
        type: a.type,
        currency: a.currency,
        balance: a.currentBalance.toString(),
      })),
      totalIdr: toFixedMoneyString(totalIdr),
      summaryText: `Saldo dompet Anda saat ini:\n${lines.join('\n')}\n\nTotal saldo IDR: **${formatCurrency(totalIdr, 'IDR')}**.`,
    };
  }

  private async handleQueryTransactions(userId: string, args: Record<string, unknown>) {
    const limit = Math.min(20, Math.max(1, Number(args.limit ?? 10)));
    const rows = await this.prisma.transaction.findMany({
      where: {
        userId,
        deletedAt: null,
        ...(args.startDate || args.endDate
          ? {
              date: {
                ...(args.startDate ? { gte: new Date(String(args.startDate)) } : {}),
                ...(args.endDate ? { lte: new Date(String(args.endDate)) } : {}),
              },
            }
          : {}),
        ...(args.search
          ? {
              OR: [
                { merchant: { contains: String(args.search), mode: 'insensitive' } },
                { note: { contains: String(args.search), mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        category: { select: { name: true } },
        account: { select: { name: true } },
      },
      orderBy: { date: 'desc' },
      take: limit,
    });

    return {
      count: rows.length,
      transactions: rows.map((r) => ({
        date: r.date.toISOString().slice(0, 10),
        type: r.type,
        amount: r.amount.toString(),
        currency: r.currency,
        category: r.category?.name ?? '-',
        account: r.account.name,
        merchant: r.merchant,
      })),
    };
  }

  private async handleGetSpendingSummary(userId: string, args: Record<string, unknown>) {
    const now = new Date();
    const month = Number(args.month ?? now.getMonth() + 1);
    const year = Number(args.year ?? now.getFullYear());
    const start = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0));
    const end = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));

    let matchedCategory: { id: string; name: string } | null = null;
    if (args.categoryNameHint) {
      matchedCategory = await this.prisma.category.findFirst({
        where: {
          userId,
          deletedAt: null,
          name: { contains: String(args.categoryNameHint), mode: 'insensitive' },
        },
        select: { id: true, name: true },
      });
    }

    const currentAgg = await this.prisma.transaction.aggregate({
      where: {
        userId,
        type: 'EXPENSE',
        deletedAt: null,
        date: { gte: start, lte: end },
        ...(matchedCategory ? { categoryId: matchedCategory.id } : {}),
      },
      _sum: { baseAmount: true },
      _count: { id: true },
    });

    const currentTotal = new Decimal(currentAgg._sum.baseAmount?.toString() ?? '0');
    const label = matchedCategory ? `kategori **${matchedCategory.name}**` : 'total pengeluaran';

    let comparisonText = '';
    let previousTotalStr: string | undefined;

    if (args.comparePreviousMonth) {
      const prevStart = new Date(Date.UTC(year, month - 2, 1, 0, 0, 0));
      const prevEnd = new Date(Date.UTC(year, month - 1, 0, 23, 59, 59, 999));
      const prevAgg = await this.prisma.transaction.aggregate({
        where: {
          userId,
          type: 'EXPENSE',
          deletedAt: null,
          date: { gte: prevStart, lte: prevEnd },
          ...(matchedCategory ? { categoryId: matchedCategory.id } : {}),
        },
        _sum: { baseAmount: true },
      });
      const prevTotal = new Decimal(prevAgg._sum.baseAmount?.toString() ?? '0');
      previousTotalStr = toFixedMoneyString(prevTotal);
      const diff = currentTotal.minus(prevTotal);
      if (prevTotal.isZero()) {
        comparisonText = ' Belum ada catatan pengeluaran pada bulan sebelumnya untuk dibandingkan.';
      } else {
        const pct = diff.dividedBy(prevTotal).times(100).toDecimalPlaces(1).toNumber();
        const dir = diff.isPositive() ? 'naik' : 'turun';
        comparisonText = ` Dibanding bulan lalu (${formatCurrency(prevTotal, 'IDR')}), angka ini ${dir} ${Math.abs(pct)}% (${formatCurrency(diff.abs(), 'IDR')}).`;
      }
    }

    return {
      month,
      year,
      category: matchedCategory?.name ?? 'Semua Kategori',
      totalExpense: toFixedMoneyString(currentTotal),
      transactionCount: currentAgg._count.id,
      previousMonthExpense: previousTotalStr,
      summaryText: `Pada periode ${month}/${year}, ${label} Anda sebesar **${formatCurrency(currentTotal, 'IDR')}** (${currentAgg._count.id} transaksi).${comparisonText}`,
    };
  }

  private async handleGetBudgetStatus(userId: string, args: Record<string, unknown>) {
    const now = new Date();
    const month = Number(args.month ?? now.getMonth() + 1);
    const year = Number(args.year ?? now.getFullYear());
    const budgets = await this.budgetsService.findForPeriod(userId, month, year);
    if (budgets.length === 0) {
      return {
        budgets: [],
        summaryText: `Anda belum mengatur anggaran untuk periode ${month}/${year}. Mau saya bantu menyusunnya?`,
      };
    }

    const lines = budgets.map((b) => {
      const badge =
        b.level === 'EXCEEDED_100'
          ? '⚠️ Terlampaui'
          : b.level === 'WARNING_80'
            ? '⚡ Mendekati batas'
            : '✅ Aman';
      return `• ${b.category.name}: ${formatCurrency(b.spent, b.currency)} / ${formatCurrency(b.limit, b.currency)} (${b.percentage}% — ${badge})`;
    });

    return {
      budgets,
      summaryText: `Status anggaran Anda (${month}/${year}):\n${lines.join('\n')}`,
    };
  }

  private async handleGetGoalsProgress(userId: string) {
    const goals = await this.goalsService.findAll(userId);
    if (goals.length === 0) {
      return {
        goals: [],
        summaryText: 'Anda belum memiliki target tabungan aktif.',
      };
    }
    const lines = goals.map(
      (g) =>
        `• ${g.name}: ${formatCurrency(g.currentAmount, g.currency)} / ${formatCurrency(g.targetAmount, g.currency)} (${g.progressPercentage}%)` +
        (g.monthsLeft > 0
          ? ` — saran setoran ${formatCurrency(g.suggestedMonthlyDeposit, g.currency)}/bulan`
          : ''),
    );
    return {
      goals,
      summaryText: `Progres target tabungan Anda:\n${lines.join('\n')}`,
    };
  }

  private async handleGetUpcomingBills(userId: string) {
    const bills = await this.prisma.bill.findMany({
      where: { userId, deletedAt: null, status: { in: ['UPCOMING', 'OVERDUE'] } },
      orderBy: { dueDate: 'asc' },
      take: 10,
    });
    if (bills.length === 0) {
      return { bills: [], summaryText: 'Tidak ada tagihan mendatang yang belum dibayar.' };
    }
    const lines = bills.map(
      (b) =>
        `• ${b.name}: ${formatCurrency(b.amount.toString(), b.currency)} (jatuh tempo ${b.dueDate.toISOString().slice(0, 10)})`,
    );
    return {
      bills: bills.map((b) => ({
        name: b.name,
        amount: b.amount.toString(),
        dueDate: b.dueDate.toISOString().slice(0, 10),
      })),
      summaryText: `Daftar tagihan yang perlu diperhatikan:\n${lines.join('\n')}`,
    };
  }

  private handle503020Plan(args: Record<string, unknown>) {
    const plan = calculate503020Plan(String(args.monthlyIncome ?? '5000000'));
    return {
      plan,
      summaryText:
        `Rekomendasi alokasi anggaran 50/30/20 dari pemasukan ${formatCurrency(plan.monthlyIncome, 'IDR')}:\n` +
        `• **50% Kebutuhan Pokok:** ${formatCurrency(plan.needs50, 'IDR')}\n` +
        `• **30% Keinginan / Gaya Hidup:** ${formatCurrency(plan.wants30, 'IDR')}\n` +
        `• **20% Tabungan & Dana Darurat:** ${formatCurrency(plan.savings20, 'IDR')}`,
    };
  }

  private async handleProposeCreateTransaction(
    userId: string,
    conversationId: string,
    args: Record<string, unknown>,
    source: 'AI_CHAT' | 'AI_OCR',
  ): Promise<ToolExecutionResult> {
    const type = args.type === 'INCOME' ? 'INCOME' : 'EXPENSE';
    const amount = toFixedMoneyString(String(args.amount ?? '0'));
    if (new Decimal(amount).lessThanOrEqualTo(0)) {
      return { data: { error: 'Nominal transaksi belum jelas. Mohon sebutkan nominalnya.' } };
    }

    const accountHint = args.accountNameHint ? String(args.accountNameHint) : undefined;
    const categoryHint = args.categoryNameHint ? String(args.categoryNameHint) : undefined;

    const accounts = await this.prisma.account.findMany({
      where: { userId, deletedAt: null, isArchived: false },
      orderBy: { createdAt: 'asc' },
    });
    const matchedAccount =
      (accountHint
        ? accounts.find((a) => a.name.toLowerCase().includes(accountHint.toLowerCase()))
        : undefined) ?? accounts[0];

    if (!matchedAccount) {
      return { data: { error: 'Anda belum memiliki dompet aktif untuk mencatat transaksi.' } };
    }

    const categories = await this.prisma.category.findMany({
      where: { userId, type, deletedAt: null },
      orderBy: { sortOrder: 'asc' },
    });

    const rawMerchant = args.merchant ? String(args.merchant) : '';
    const rawNote = args.note ? String(args.note) : '';
    let matchedCategory = categoryHint
      ? categories.find((c) => c.name.toLowerCase().includes(categoryHint.toLowerCase()))
      : undefined;

    if (!matchedCategory) {
      const classified = await this.resolveMerchantCategory(userId, categories, {
        merchant: rawMerchant,
        context: rawNote,
        type,
      });
      matchedCategory = classified.category ?? categories[0];
    }

    if (!matchedCategory) {
      return { data: { error: `Belum ada kategori ${type} yang tersedia.` } };
    }

    const dateStr = args.date ? String(args.date) : new Date().toISOString().slice(0, 10);
    const merchant = rawMerchant || matchedCategory.name;
    const note = rawNote || undefined;

    const payload = {
      type,
      amount,
      currency: matchedAccount.currency,
      accountId: matchedAccount.id,
      accountName: matchedAccount.name,
      categoryId: matchedCategory.id,
      categoryName: matchedCategory.name,
      merchant,
      note,
      date: dateStr,
      source,
    };

    const previewSummary =
      `• **Tipe:** ${type === 'INCOME' ? 'Pemasukan' : 'Pengeluaran'}\n` +
      `• **Nominal:** ${formatCurrency(amount, matchedAccount.currency)}\n` +
      `• **Dompet:** ${matchedAccount.name}\n` +
      `• **Kategori:** ${matchedCategory.name}\n` +
      `• **Keterangan:** ${merchant}\n` +
      `• **Tanggal:** ${dateStr}`;

    const pending = await this.prisma.aiPendingAction.create({
      data: {
        userId,
        conversationId,
        actionType: 'CREATE_TRANSACTION',
        payload: payload as unknown as Prisma.InputJsonValue,
        previewSummary,
        status: 'PENDING',
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      },
    });

    return {
      data: { requiresConfirmation: true, actionId: pending.id, previewSummary, payload },
      pendingAction: {
        id: pending.id,
        actionType: pending.actionType,
        previewSummary: pending.previewSummary,
        payload,
        expiresAt: pending.expiresAt,
      },
    };
  }

  private async handleProposeCreateBudget(
    userId: string,
    conversationId: string,
    args: Record<string, unknown>,
  ): Promise<ToolExecutionResult> {
    const now = new Date();
    const month = Number(args.month ?? now.getMonth() + 1);
    const year = Number(args.year ?? now.getFullYear());
    const limitAmount = toFixedMoneyString(String(args.limitAmount ?? '0'));
    const categoryHint = String(args.categoryNameHint ?? '');

    const category = await this.prisma.category.findFirst({
      where: {
        userId,
        type: 'EXPENSE',
        deletedAt: null,
        name: { contains: categoryHint, mode: 'insensitive' },
      },
    });
    if (!category) {
      return { data: { error: `Kategori pengeluaran "${categoryHint}" tidak ditemukan.` } };
    }

    const payload = {
      categoryId: category.id,
      categoryName: category.name,
      month,
      year,
      limitAmount,
      currency: 'IDR',
    };

    const previewSummary = `• **Anggaran Kategori:** ${category.name}\n• **Periode:** ${month}/${year}\n• **Batas:** ${formatCurrency(limitAmount, 'IDR')}`;
    const pending = await this.prisma.aiPendingAction.create({
      data: {
        userId,
        conversationId,
        actionType: 'CREATE_BUDGET',
        payload: payload as unknown as Prisma.InputJsonValue,
        previewSummary,
        status: 'PENDING',
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      },
    });

    return {
      data: { requiresConfirmation: true, actionId: pending.id, previewSummary, payload },
      pendingAction: {
        id: pending.id,
        actionType: pending.actionType,
        previewSummary,
        payload,
        expiresAt: pending.expiresAt,
      },
    };
  }

  private async handleProposeCreateGoal(
    userId: string,
    conversationId: string,
    args: Record<string, unknown>,
  ): Promise<ToolExecutionResult> {
    const name = String(args.name ?? 'Target Tabungan').slice(0, 120);
    const targetAmount = toFixedMoneyString(String(args.targetAmount ?? '0'));
    const deadline = args.deadline ? String(args.deadline) : null;

    const payload = { name, targetAmount, currency: 'IDR', deadline };
    const previewSummary =
      `• **Target Tabungan:** ${name}\n` +
      `• **Nominal Target:** ${formatCurrency(targetAmount, 'IDR')}` +
      (deadline ? `\n• **Tenggat:** ${deadline}` : '');

    const pending = await this.prisma.aiPendingAction.create({
      data: {
        userId,
        conversationId,
        actionType: 'CREATE_GOAL',
        payload: payload as unknown as Prisma.InputJsonValue,
        previewSummary,
        status: 'PENDING',
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      },
    });

    return {
      data: { requiresConfirmation: true, actionId: pending.id, previewSummary, payload },
      pendingAction: {
        id: pending.id,
        actionType: pending.actionType,
        previewSummary,
        payload,
        expiresAt: pending.expiresAt,
      },
    };
  }

  /**
   * Skill agen: membaca nama merchant / notifikasi lalu mengkategorikannya
   * menggunakan riwayat edit pengguna + skill klasifikasi merchant Indonesia.
   */
  private async handleClassifyMerchant(userId: string, args: Record<string, unknown>) {
    const merchant = String(args.merchant ?? '').trim();
    const context = args.context ? String(args.context).trim() : '';
    const type: 'INCOME' | 'EXPENSE' = args.type === 'INCOME' ? 'INCOME' : 'EXPENSE';

    const categories = await this.prisma.category.findMany({
      where: { userId, type, deletedAt: null },
      orderBy: { sortOrder: 'asc' },
    });

    const resolved = await this.resolveMerchantCategory(userId, categories, {
      merchant,
      context,
      type,
    });

    const categoryName = resolved.category?.name ?? resolved.skillResult.categoryName;
    const sourceLabel =
      resolved.source === 'USER_HISTORY'
        ? 'riwayat kategori yang pernah Anda pilih sebelumnya'
        : resolved.skillResult.reason;

    return {
      merchant: merchant || context,
      type,
      categoryId: resolved.category?.id ?? null,
      categoryName,
      confidence: resolved.confidence,
      source: resolved.source,
      reason: sourceLabel,
      summaryText: `Merchant **${merchant || context || 'tersebut'}** cocok masuk ke kategori **${categoryName}** (${sourceLabel}).`,
    };
  }

  private async resolveMerchantCategory<T extends { id: string; name: string }>(
    userId: string,
    categories: T[],
    input: { merchant: string; context?: string; type: 'INCOME' | 'EXPENSE' },
  ): Promise<{
    category: T | undefined;
    source: 'USER_HISTORY' | 'MERCHANT_SKILL' | 'DEFAULT';
    confidence: number;
    skillResult: ReturnType<typeof categorizeIndonesianMerchant>;
  }> {
    const skillResult = categorizeIndonesianMerchant({
      merchant: input.merchant,
      text: input.context,
      type: input.type,
    });

    // 1. Cek riwayat kategori transaksi yang pernah diedit/simpan user untuk merchant yang sama
    const cleaned = input.merchant.trim();
    if (cleaned.length >= 3 && this.prisma.transaction?.findFirst) {
      try {
        const learned = await this.prisma.transaction.findFirst({
          where: {
            userId,
            deletedAt: null,
            type: input.type,
            categoryId: { not: null },
            merchant: { equals: cleaned, mode: 'insensitive' },
          },
          orderBy: { updatedAt: 'desc' },
          select: { categoryId: true },
        });
        if (learned?.categoryId) {
          const hit = categories.find((c) => c.id === learned.categoryId);
          if (hit) {
            return { category: hit, source: 'USER_HISTORY', confidence: 98, skillResult };
          }
        }
      } catch {
        // Fallback ke skill deterministik
      }
    }

    // 2. Cocokkan hasil skill ke kategori milik pengguna
    const hintLower = skillResult.categoryName.toLowerCase();
    const matched =
      categories.find((c) => c.name.toLowerCase() === hintLower) ??
      categories.find(
        (c) => c.name.toLowerCase().includes(hintLower) || hintLower.includes(c.name.toLowerCase()),
      ) ??
      categories.find((c) => {
        const tokens = hintLower.split(/[\s&/]+/).filter((t) => t.length >= 3);
        const catLower = c.name.toLowerCase();
        return tokens.some((t) => catLower.includes(t));
      });

    if (matched) {
      return {
        category: matched,
        source: skillResult.matchedKeyword ? 'MERCHANT_SKILL' : 'DEFAULT',
        confidence: skillResult.confidence,
        skillResult,
      };
    }

    return {
      category: categories.find((c) => /lain/i.test(c.name)) ?? categories[0],
      source: 'DEFAULT',
      confidence: 45,
      skillResult,
    };
  }
}
