import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  calculateBudgetStatus,
  formatCurrency,
  toFixedMoneyString,
  type UpsertBudgetInput,
} from '@fintrack/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class BudgetsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  async findForPeriod(userId: string, month: number, year: number) {
    const start = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0));
    const end = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));

    const [budgets, spentByCategory] = await Promise.all([
      this.prisma.budget.findMany({
        where: { userId, month, year, deletedAt: null },
        include: {
          category: { select: { id: true, name: true, icon: true, color: true, type: true } },
        },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.transaction.groupBy({
        by: ['categoryId'],
        where: {
          userId,
          type: 'EXPENSE',
          deletedAt: null,
          date: { gte: start, lte: end },
          categoryId: { not: null },
        },
        _sum: { baseAmount: true },
      }),
    ]);

    const spentMap = new Map<string, string>();
    for (const row of spentByCategory) {
      if (row.categoryId) {
        spentMap.set(row.categoryId, row._sum.baseAmount?.toString() ?? '0.00');
      }
    }

    return budgets.map((b) => {
      const spent = spentMap.get(b.categoryId) ?? '0.00';
      const status = calculateBudgetStatus(spent, b.limitAmount.toString());
      return {
        id: b.id,
        categoryId: b.categoryId,
        category: b.category,
        month: b.month,
        year: b.year,
        currency: b.currency,
        rolloverUnused: b.rolloverUnused,
        alertAt80Sent: b.alertAt80Sent,
        alertAt100Sent: b.alertAt100Sent,
        ...status,
      };
    });
  }

  async upsert(userId: string, input: UpsertBudgetInput) {
    const category = await this.prisma.category.findFirst({
      where: { id: input.categoryId, userId, deletedAt: null },
    });
    if (!category || category.type !== 'EXPENSE') {
      throw new BadRequestException({
        code: 'INVALID_BUDGET_CATEGORY',
        message: 'Anggaran hanya dapat dibuat untuk kategori pengeluaran yang valid',
      });
    }

    const limitStr = toFixedMoneyString(input.limitAmount);
    const budget = await this.prisma.budget.upsert({
      where: {
        userId_categoryId_month_year: {
          userId,
          categoryId: input.categoryId,
          month: input.month,
          year: input.year,
        },
      },
      update: {
        limitAmount: limitStr,
        currency: input.currency,
        rolloverUnused: input.rolloverUnused,
        deletedAt: null,
        // Reset flag alert saat batas anggaran diperbarui
        alertAt80Sent: false,
        alertAt100Sent: false,
      },
      create: {
        userId,
        categoryId: input.categoryId,
        month: input.month,
        year: input.year,
        limitAmount: limitStr,
        currency: input.currency,
        rolloverUnused: input.rolloverUnused,
      },
      include: {
        category: { select: { id: true, name: true, icon: true, color: true } },
      },
    });

    await this.evaluateThresholds(
      userId,
      budget.categoryId,
      new Date(Date.UTC(input.year, input.month - 1, 15)),
    );

    return {
      ...budget,
      limitAmount: budget.limitAmount.toString(),
    };
  }

  async updateLimit(userId: string, id: string, limitAmount: string, rolloverUnused?: boolean) {
    const existing = await this.prisma.budget.findFirst({
      where: { id, userId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({ code: 'BUDGET_NOT_FOUND', message: 'Anggaran tidak ditemukan' });
    }

    const updated = await this.prisma.budget.update({
      where: { id: existing.id },
      data: {
        limitAmount: toFixedMoneyString(limitAmount),
        ...(rolloverUnused !== undefined ? { rolloverUnused } : {}),
        alertAt80Sent: false,
        alertAt100Sent: false,
      },
    });

    await this.evaluateThresholds(
      userId,
      updated.categoryId,
      new Date(Date.UTC(updated.year, updated.month - 1, 15)),
    );

    return { ...updated, limitAmount: updated.limitAmount.toString() };
  }

  async remove(userId: string, id: string) {
    const existing = await this.prisma.budget.findFirst({
      where: { id, userId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({ code: 'BUDGET_NOT_FOUND', message: 'Anggaran tidak ditemukan' });
    }
    await this.prisma.budget.update({
      where: { id: existing.id },
      data: { deletedAt: new Date() },
    });
    return { deleted: true, id: existing.id };
  }

  /**
   * Mengevaluasi ambang batas anggaran 80% dan 100% dan mengirim notifikasi bila melewati batas.
   */
  async evaluateThresholds(userId: string, categoryId: string, txDate: Date): Promise<void> {
    const year = txDate.getUTCFullYear();
    const month = txDate.getUTCMonth() + 1;

    const budget = await this.prisma.budget.findFirst({
      where: { userId, categoryId, month, year, deletedAt: null },
      include: {
        category: { select: { name: true } },
        user: { select: { notifyBudgetAlerts: true } },
      },
    });
    if (!budget) return;

    const start = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0));
    const end = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));

    const agg = await this.prisma.transaction.aggregate({
      where: {
        userId,
        categoryId,
        type: 'EXPENSE',
        deletedAt: null,
        date: { gte: start, lte: end },
      },
      _sum: { baseAmount: true },
    });

    const spent = agg._sum.baseAmount?.toString() ?? '0.00';
    const status = calculateBudgetStatus(spent, budget.limitAmount.toString());

    if (status.level === 'EXCEEDED_100' && !budget.alertAt100Sent) {
      await this.prisma.budget.update({
        where: { id: budget.id },
        data: { alertAt100Sent: true, alertAt80Sent: true },
      });
      if (budget.user.notifyBudgetAlerts) {
        await this.notifications.create({
          userId,
          type: 'BUDGET_EXCEEDED_100',
          title: `Anggaran ${budget.category.name} terlampaui (${status.percentage}%)`,
          body: `Pengeluaran ${budget.category.name} bulan ini mencapai ${formatCurrency(status.spent, budget.currency)} dari batas ${formatCurrency(status.limit, budget.currency)}.`,
          metadata: { budgetId: budget.id, categoryId, percentage: status.percentage },
        });
      }
    } else if (status.level === 'WARNING_80' && !budget.alertAt80Sent) {
      await this.prisma.budget.update({
        where: { id: budget.id },
        data: { alertAt80Sent: true },
      });
      if (budget.user.notifyBudgetAlerts) {
        await this.notifications.create({
          userId,
          type: 'BUDGET_WARNING_80',
          title: `Anggaran ${budget.category.name} mencapai ${status.percentage}%`,
          body: `Pengeluaran ${budget.category.name} sudah ${formatCurrency(status.spent, budget.currency)} dari batas ${formatCurrency(status.limit, budget.currency)}. Sisa ${formatCurrency(status.remaining, budget.currency)}.`,
          metadata: { budgetId: budget.id, categoryId, percentage: status.percentage },
        });
      }
    }
  }
}
