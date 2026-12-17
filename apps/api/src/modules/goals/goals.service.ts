import { Injectable, NotFoundException } from '@nestjs/common';
import Decimal from 'decimal.js';
import {
  calculateGoalMonthlySuggestion,
  formatCurrency,
  toFixedMoneyString,
  type CreateGoalContributionInput,
  type CreateGoalInput,
} from '@fintrack/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class GoalsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  async findAll(userId: string) {
    const goals = await this.prisma.goal.findMany({
      where: { userId, deletedAt: null },
      include: {
        linkedAccount: { select: { id: true, name: true, currency: true } },
        contributions: { orderBy: { date: 'desc' }, take: 5 },
      },
      orderBy: [{ status: 'asc' }, { deadline: 'asc' }, { createdAt: 'desc' }],
    });

    return goals.map((g) => this.serializeGoal(g));
  }

  async create(userId: string, input: CreateGoalInput) {
    if (input.linkedAccountId) {
      const acc = await this.prisma.account.findFirst({
        where: { id: input.linkedAccountId, userId, deletedAt: null },
      });
      if (!acc) {
        throw new NotFoundException({ code: 'ACCOUNT_NOT_FOUND', message: 'Dompet tidak ditemukan' });
      }
    }

    const target = toFixedMoneyString(input.targetAmount);
    const current = toFixedMoneyString(input.currentAmount);
    const status = new Decimal(current).greaterThanOrEqualTo(target) ? 'COMPLETED' : 'ACTIVE';

    const created = await this.prisma.goal.create({
      data: {
        userId,
        name: input.name,
        targetAmount: target,
        currentAmount: current,
        currency: input.currency,
        deadline: input.deadline ?? null,
        linkedAccountId: input.linkedAccountId ?? null,
        status,
        icon: input.icon,
        color: input.color,
        note: input.note,
      },
    });

    return this.serializeGoal({ ...created, contributions: [] });
  }

  async update(
    userId: string,
    id: string,
    input: Partial<CreateGoalInput> & { status?: 'ACTIVE' | 'COMPLETED' | 'PAUSED' | 'CANCELLED' },
  ) {
    const existing = await this.prisma.goal.findFirst({
      where: { id, userId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({ code: 'GOAL_NOT_FOUND', message: 'Target tabungan tidak ditemukan' });
    }

    const nextTarget =
      input.targetAmount !== undefined
        ? toFixedMoneyString(input.targetAmount)
        : existing.targetAmount.toString();
    const nextCurrent =
      input.currentAmount !== undefined
        ? toFixedMoneyString(input.currentAmount)
        : existing.currentAmount.toString();

    const nextStatus =
      input.status ??
      (new Decimal(nextCurrent).greaterThanOrEqualTo(nextTarget) ? 'COMPLETED' : 'ACTIVE');

    const updated = await this.prisma.goal.update({
      where: { id: existing.id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.targetAmount !== undefined ? { targetAmount: nextTarget } : {}),
        ...(input.currentAmount !== undefined ? { currentAmount: nextCurrent } : {}),
        ...(input.deadline !== undefined ? { deadline: input.deadline } : {}),
        ...(input.linkedAccountId !== undefined ? { linkedAccountId: input.linkedAccountId } : {}),
        ...(input.icon !== undefined ? { icon: input.icon } : {}),
        ...(input.color !== undefined ? { color: input.color } : {}),
        ...(input.note !== undefined ? { note: input.note } : {}),
        status: nextStatus,
      },
    });

    return this.serializeGoal({ ...updated, contributions: [] });
  }

  async addContribution(userId: string, goalId: string, input: CreateGoalContributionInput) {
    const goal = await this.prisma.goal.findFirst({
      where: { id: goalId, userId, deletedAt: null },
    });
    if (!goal) {
      throw new NotFoundException({ code: 'GOAL_NOT_FOUND', message: 'Target tabungan tidak ditemukan' });
    }

    const amountStr = toFixedMoneyString(input.amount);
    const nextCurrent = new Decimal(goal.currentAmount.toString()).plus(amountStr);
    const reachedTarget = nextCurrent.greaterThanOrEqualTo(goal.targetAmount.toString());

    const result = await this.prisma.$transaction(async (tx) => {
      const contribution = await tx.goalContribution.create({
        data: {
          userId,
          goalId: goal.id,
          accountId: input.accountId ?? goal.linkedAccountId,
          amount: amountStr,
          date: input.date,
          note: input.note,
        },
      });

      const updatedGoal = await tx.goal.update({
        where: { id: goal.id },
        data: {
          currentAmount: toFixedMoneyString(nextCurrent),
          status: reachedTarget ? 'COMPLETED' : goal.status,
        },
      });

      return { contribution, updatedGoal };
    });

    if (reachedTarget && goal.status !== 'COMPLETED') {
      await this.notifications.create({
        userId,
        type: 'GOAL_MILESTONE',
        title: `Target "${goal.name}" tercapai!`,
        body: `Selamat! Tabungan Anda sudah mencapai ${formatCurrency(result.updatedGoal.currentAmount.toString(), goal.currency)}.`,
        metadata: { goalId: goal.id },
      });
    }

    return {
      contribution: {
        ...result.contribution,
        amount: result.contribution.amount.toString(),
      },
      goal: this.serializeGoal({ ...result.updatedGoal, contributions: [] }),
    };
  }

  async remove(userId: string, id: string) {
    const existing = await this.prisma.goal.findFirst({
      where: { id, userId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({ code: 'GOAL_NOT_FOUND', message: 'Target tabungan tidak ditemukan' });
    }
    await this.prisma.goal.update({
      where: { id: existing.id },
      data: { deletedAt: new Date() },
    });
    return { deleted: true, id: existing.id };
  }

  private serializeGoal(goal: {
    id: string;
    name: string;
    targetAmount: { toString(): string };
    currentAmount: { toString(): string };
    currency: string;
    deadline: Date | null;
    status: string;
    icon: string;
    color: string;
    note: string | null;
    linkedAccountId: string | null;
    linkedAccount?: unknown;
    contributions?: Array<{ id: string; amount: { toString(): string }; date: Date; note: string | null }>;
  }) {
    const suggestion = calculateGoalMonthlySuggestion(
      goal.targetAmount.toString(),
      goal.currentAmount.toString(),
      goal.deadline,
    );

    return {
      id: goal.id,
      name: goal.name,
      targetAmount: goal.targetAmount.toString(),
      currentAmount: goal.currentAmount.toString(),
      currency: goal.currency,
      deadline: goal.deadline,
      status: goal.status,
      icon: goal.icon,
      color: goal.color,
      note: goal.note,
      linkedAccountId: goal.linkedAccountId,
      linkedAccount: goal.linkedAccount,
      ...suggestion,
      recentContributions: (goal.contributions ?? []).map((c) => ({
        id: c.id,
        amount: c.amount.toString(),
        date: c.date,
        note: c.note,
      })),
    };
  }
}
