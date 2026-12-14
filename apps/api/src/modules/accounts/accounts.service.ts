import { Injectable, NotFoundException } from '@nestjs/common';
import Decimal from 'decimal.js';
import type { CreateAccountInput, UpdateAccountInput } from '@fintrack/shared';
import { toFixedMoneyString } from '@fintrack/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class AccountsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async findAll(userId: string, includeArchived = false) {
    const accounts = await this.prisma.account.findMany({
      where: {
        userId,
        deletedAt: null,
        ...(includeArchived ? {} : { isArchived: false }),
      },
      orderBy: [{ isArchived: 'asc' }, { createdAt: 'asc' }],
    });

    const totalsByCurrency: Record<string, Decimal> = {};
    for (const acc of accounts) {
      if (!acc.includeInNetWorth) continue;
      const prev = totalsByCurrency[acc.currency] ?? new Decimal(0);
      totalsByCurrency[acc.currency] = prev.plus(acc.currentBalance.toString());
    }

    return {
      accounts: accounts.map((a) => ({
        ...a,
        initialBalance: a.initialBalance.toString(),
        currentBalance: a.currentBalance.toString(),
      })),
      totalsByCurrency: Object.fromEntries(
        Object.entries(totalsByCurrency).map(([cur, dec]) => [cur, toFixedMoneyString(dec)]),
      ),
    };
  }

  async findOne(userId: string, id: string) {
    const account = await this.prisma.account.findFirst({
      where: { id, userId, deletedAt: null },
    });
    if (!account) {
      throw new NotFoundException({ code: 'ACCOUNT_NOT_FOUND', message: 'Dompet tidak ditemukan' });
    }
    return {
      ...account,
      initialBalance: account.initialBalance.toString(),
      currentBalance: account.currentBalance.toString(),
    };
  }

  async create(userId: string, input: CreateAccountInput) {
    const initial = toFixedMoneyString(input.initialBalance);
    const created = await this.prisma.account.create({
      data: {
        userId,
        name: input.name,
        type: input.type,
        currency: input.currency,
        initialBalance: initial,
        currentBalance: initial,
        institutionName: input.institutionName,
        color: input.color,
        icon: input.icon,
        includeInNetWorth: input.includeInNetWorth,
      },
    });

    await this.audit.log({
      userId,
      action: 'ACCOUNT_CREATED',
      entityType: 'account',
      entityId: created.id,
      metadata: { type: created.type, currency: created.currency },
    });

    return {
      ...created,
      initialBalance: created.initialBalance.toString(),
      currentBalance: created.currentBalance.toString(),
    };
  }

  async update(userId: string, id: string, input: UpdateAccountInput) {
    const existing = await this.prisma.account.findFirst({
      where: { id, userId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({ code: 'ACCOUNT_NOT_FOUND', message: 'Dompet tidak ditemukan' });
    }

    // Jika currentBalance diubah langsung, sesuaikan initialBalance dengan selisih yang sama agar rekonsiliasi saldo tetap konsisten
    let nextCurrentBalance = existing.currentBalance.toString();
    let nextInitialBalance = existing.initialBalance.toString();
    if (input.currentBalance !== undefined) {
      const oldCurrent = new Decimal(existing.currentBalance.toString());
      const newCurrent = new Decimal(input.currentBalance);
      const diff = newCurrent.minus(oldCurrent);
      nextCurrentBalance = toFixedMoneyString(newCurrent);
      nextInitialBalance = toFixedMoneyString(
        new Decimal(existing.initialBalance.toString()).plus(diff),
      );
    } else if (input.initialBalance !== undefined) {
      const oldInitial = new Decimal(existing.initialBalance.toString());
      const newInitial = new Decimal(input.initialBalance);
      const diff = newInitial.minus(oldInitial);
      nextInitialBalance = toFixedMoneyString(newInitial);
      nextCurrentBalance = toFixedMoneyString(
        new Decimal(existing.currentBalance.toString()).plus(diff),
      );
    }

    const updated = await this.prisma.account.update({
      where: { id: existing.id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.type !== undefined ? { type: input.type } : {}),
        ...(input.currency !== undefined ? { currency: input.currency } : {}),
        ...(input.institutionName !== undefined ? { institutionName: input.institutionName } : {}),
        ...(input.color !== undefined ? { color: input.color } : {}),
        ...(input.icon !== undefined ? { icon: input.icon } : {}),
        ...(input.includeInNetWorth !== undefined
          ? { includeInNetWorth: input.includeInNetWorth }
          : {}),
        ...(input.isArchived !== undefined ? { isArchived: input.isArchived } : {}),
        initialBalance: nextInitialBalance,
        currentBalance: nextCurrentBalance,
      },
    });

    return {
      ...updated,
      initialBalance: updated.initialBalance.toString(),
      currentBalance: updated.currentBalance.toString(),
    };
  }

  async remove(userId: string, id: string) {
    const existing = await this.prisma.account.findFirst({
      where: { id, userId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({ code: 'ACCOUNT_NOT_FOUND', message: 'Dompet tidak ditemukan' });
    }

    await this.prisma.account.update({
      where: { id: existing.id },
      data: { deletedAt: new Date(), isArchived: true },
    });

    await this.audit.log({
      userId,
      action: 'ACCOUNT_DELETED',
      entityType: 'account',
      entityId: existing.id,
    });

    return { deleted: true, id: existing.id };
  }
}
