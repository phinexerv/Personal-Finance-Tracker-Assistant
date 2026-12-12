import { Injectable, NotFoundException } from '@nestjs/common';
import { RecurrenceFrequency } from '@fintrack/db';
import { z } from 'zod';
import { toFixedMoneyString } from '@fintrack/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { TransactionsService } from '../transactions/transactions.service';

export const createRecurringRuleSchema = z.object({
  accountId: z.string().uuid('Dompet tidak valid'),
  categoryId: z.string().uuid('Kategori tidak valid'),
  type: z.enum(['INCOME', 'EXPENSE']),
  amount: z
    .union([z.string(), z.number()])
    .transform((v) => String(v).trim())
    .refine((v) => /^\d+(\.\d{1,2})?$/.test(v) && Number(v) > 0, 'Nominal harus > 0'),
  currency: z.string().length(3).toUpperCase().default('IDR'),
  merchant: z.string().trim().max(150).optional(),
  note: z.string().trim().max(500).optional(),
  frequency: z.enum(['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY']),
  interval: z.coerce.number().int().min(1).max(365).default(1),
  dayOfMonth: z.coerce.number().int().min(1).max(31).optional(),
  startDate: z.coerce.date(),
  endDate: z.coerce.date().nullable().optional(),
  autoCreate: z.boolean().default(true),
});

export type CreateRecurringRuleInput = z.infer<typeof createRecurringRuleSchema>;

export function computeNextRunDate(
  current: Date,
  frequency: RecurrenceFrequency,
  interval: number,
): Date {
  const next = new Date(current.getTime());
  switch (frequency) {
    case 'DAILY':
      next.setUTCDate(next.getUTCDate() + interval);
      break;
    case 'WEEKLY':
      next.setUTCDate(next.getUTCDate() + 7 * interval);
      break;
    case 'MONTHLY':
      next.setUTCMonth(next.getUTCMonth() + interval);
      break;
    case 'YEARLY':
      next.setUTCFullYear(next.getUTCFullYear() + interval);
      break;
  }
  return next;
}

@Injectable()
export class RecurringService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly transactionsService: TransactionsService,
  ) {}

  async findAll(userId: string) {
    const rules = await this.prisma.recurringRule.findMany({
      where: { userId, deletedAt: null },
      include: {
        account: { select: { id: true, name: true, currency: true } },
        category: { select: { id: true, name: true, icon: true, color: true } },
      },
      orderBy: [{ isActive: 'desc' }, { nextRunAt: 'asc' }],
    });
    return rules.map((r) => ({ ...r, amount: r.amount.toString() }));
  }

  async create(userId: string, input: CreateRecurringRuleInput) {
    const created = await this.prisma.recurringRule.create({
      data: {
        userId,
        accountId: input.accountId,
        categoryId: input.categoryId,
        type: input.type,
        amount: toFixedMoneyString(input.amount),
        currency: input.currency,
        merchant: input.merchant,
        note: input.note,
        frequency: input.frequency,
        interval: input.interval,
        dayOfMonth: input.dayOfMonth ?? input.startDate.getUTCDate(),
        startDate: input.startDate,
        endDate: input.endDate ?? null,
        nextRunAt: input.startDate,
        autoCreate: input.autoCreate,
        isActive: true,
      },
    });
    return { ...created, amount: created.amount.toString() };
  }

  async toggleActive(userId: string, id: string, isActive: boolean) {
    const existing = await this.prisma.recurringRule.findFirst({
      where: { id, userId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'RECURRING_NOT_FOUND',
        message: 'Aturan transaksi berulang tidak ditemukan',
      });
    }
    const updated = await this.prisma.recurringRule.update({
      where: { id: existing.id },
      data: { isActive },
    });
    return { ...updated, amount: updated.amount.toString() };
  }

  async remove(userId: string, id: string) {
    const existing = await this.prisma.recurringRule.findFirst({
      where: { id, userId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'RECURRING_NOT_FOUND',
        message: 'Aturan transaksi berulang tidak ditemukan',
      });
    }
    await this.prisma.recurringRule.update({
      where: { id: existing.id },
      data: { deletedAt: new Date(), isActive: false },
    });
    return { deleted: true, id: existing.id };
  }

  async processDueRules(userId?: string, now: Date = new Date()) {
    const dueRules = await this.prisma.recurringRule.findMany({
      where: {
        ...(userId ? { userId } : {}),
        isActive: true,
        autoCreate: true,
        deletedAt: null,
        nextRunAt: { lte: now },
      },
    });

    let createdCount = 0;
    for (const rule of dueRules) {
      if (!rule.categoryId || (rule.type !== 'INCOME' && rule.type !== 'EXPENSE')) continue;

      await this.transactionsService.create(
        rule.userId,
        {
          accountId: rule.accountId,
          categoryId: rule.categoryId,
          type: rule.type,
          amount: rule.amount.toString(),
          currency: rule.currency,
          exchangeRate: '1',
          date: rule.nextRunAt,
          merchant: rule.merchant ?? undefined,
          note: rule.note ?? undefined,
        },
        'RECURRING',
      );

      const nextRunAt = computeNextRunDate(rule.nextRunAt, rule.frequency, rule.interval);
      const shouldDeactivate = rule.endDate ? nextRunAt > rule.endDate : false;

      await this.prisma.recurringRule.update({
        where: { id: rule.id },
        data: {
          lastRunAt: rule.nextRunAt,
          nextRunAt,
          isActive: !shouldDeactivate,
        },
      });
      createdCount += 1;
    }

    return { processedRules: dueRules.length, createdTransactions: createdCount };
  }
}
