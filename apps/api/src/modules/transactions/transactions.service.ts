import { BadRequestException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { Prisma } from '@fintrack/db';
import {
  addMoney,
  multiplyMoney,
  toFixedMoneyString,
  type CreateTransactionInput,
  type CreateTransferInput,
  type TransactionQueryInput,
  type UpdateTransactionInput,
} from '@fintrack/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { BudgetsService } from '../budgets/budgets.service';

@Injectable()
export class TransactionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    @Optional() private readonly budgetsService?: BudgetsService,
  ) {}

  async findAll(userId: string, query: TransactionQueryInput) {
    const where: Prisma.TransactionWhereInput = {
      userId,
      deletedAt: null,
      ...(query.type ? { type: query.type } : {}),
      ...(query.accountId ? { accountId: query.accountId } : {}),
      ...(query.categoryId ? { categoryId: query.categoryId } : {}),
      ...(query.tagId ? { tags: { some: { tagId: query.tagId } } } : {}),
      ...(query.startDate || query.endDate
        ? {
            date: {
              ...(query.startDate ? { gte: query.startDate } : {}),
              ...(query.endDate ? { lte: query.endDate } : {}),
            },
          }
        : {}),
      ...(query.minAmount || query.maxAmount
        ? {
            amount: {
              ...(query.minAmount ? { gte: query.minAmount } : {}),
              ...(query.maxAmount ? { lte: query.maxAmount } : {}),
            },
          }
        : {}),
      ...(query.search
        ? {
            OR: [
              { merchant: { contains: query.search, mode: 'insensitive' } },
              { note: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const skip = (query.page - 1) * query.limit;
    const [total, rows] = await Promise.all([
      this.prisma.transaction.count({ where }),
      this.prisma.transaction.findMany({
        where,
        include: {
          account: { select: { id: true, name: true, type: true, currency: true, color: true, icon: true } },
          category: { select: { id: true, name: true, type: true, color: true, icon: true } },
          tags: { include: { tag: { select: { id: true, name: true, color: true } } } },
          attachments: {
            where: { deletedAt: null },
            select: { id: true, fileName: true, mimeType: true, sizeBytes: true },
          },
        },
        orderBy: { [query.sortBy]: query.sortOrder },
        skip,
        take: query.limit,
      }),
    ]);

    return {
      items: rows.map((row) => this.serializeTransaction(row)),
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  async findOne(userId: string, id: string) {
    const row = await this.prisma.transaction.findFirst({
      where: { id, userId, deletedAt: null },
      include: {
        account: { select: { id: true, name: true, type: true, currency: true, color: true, icon: true } },
        category: { select: { id: true, name: true, type: true, color: true, icon: true } },
        tags: { include: { tag: { select: { id: true, name: true, color: true } } } },
        attachments: {
          where: { deletedAt: null },
          select: { id: true, fileName: true, mimeType: true, sizeBytes: true },
        },
      },
    });
    if (!row) {
      throw new NotFoundException({
        code: 'TRANSACTION_NOT_FOUND',
        message: 'Transaksi tidak ditemukan',
      });
    }
    return this.serializeTransaction(row);
  }

  async create(
    userId: string,
    input: CreateTransactionInput,
    source: 'MANUAL' | 'RECURRING' | 'CSV_IMPORT' | 'AI_CHAT' | 'AI_OCR' | 'EMAIL_SYNC' = 'MANUAL',
  ) {
    const [account, category] = await Promise.all([
      this.prisma.account.findFirst({
        where: { id: input.accountId, userId, deletedAt: null },
      }),
      this.prisma.category.findFirst({
        where: { id: input.categoryId, userId, deletedAt: null },
      }),
    ]);

    if (!account) {
      throw new NotFoundException({ code: 'ACCOUNT_NOT_FOUND', message: 'Dompet tidak ditemukan' });
    }
    if (!category) {
      throw new NotFoundException({ code: 'CATEGORY_NOT_FOUND', message: 'Kategori tidak ditemukan' });
    }
    if (category.type !== input.type) {
      throw new BadRequestException({
        code: 'CATEGORY_TYPE_MISMATCH',
        message: 'Tipe kategori tidak sesuai dengan tipe transaksi',
      });
    }

    const amountStr = toFixedMoneyString(input.amount);
    const baseAmountStr = multiplyMoney(amountStr, input.exchangeRate);

    const created = await this.prisma.$transaction(async (tx) => {
      const record = await tx.transaction.create({
        data: {
          userId,
          accountId: account.id,
          categoryId: category.id,
          type: input.type,
          amount: amountStr,
          currency: input.currency ?? account.currency,
          exchangeRate: input.exchangeRate,
          baseAmount: baseAmountStr,
          date: input.date,
          merchant: input.merchant,
          note: input.note,
          source,
          ...(input.tagIds?.length
            ? {
                tags: {
                  createMany: {
                    data: input.tagIds.map((tagId) => ({ tagId })),
                    skipDuplicates: true,
                  },
                },
              }
            : {}),
        },
        include: {
          account: { select: { id: true, name: true, type: true, currency: true, color: true, icon: true } },
          category: { select: { id: true, name: true, type: true, color: true, icon: true } },
          tags: { include: { tag: { select: { id: true, name: true, color: true } } } },
          attachments: {
            where: { deletedAt: null },
            select: { id: true, fileName: true, mimeType: true, sizeBytes: true },
          },
        },
      });

      await tx.account.update({
        where: { id: account.id },
        data: {
          currentBalance:
            input.type === 'INCOME' ? { increment: amountStr } : { decrement: amountStr },
        },
      });

      if (input.attachmentIds?.length) {
        await tx.attachment.updateMany({
          where: { id: { in: input.attachmentIds }, userId, deletedAt: null },
          data: { transactionId: record.id },
        });
      }

      return record;
    });

    await this.audit.log({
      userId,
      action: 'TRANSACTION_CREATED',
      entityType: 'transaction',
      entityId: created.id,
      metadata: { type: created.type, source },
    });

    if (created.type === 'EXPENSE' && created.categoryId && this.budgetsService) {
      await this.budgetsService.evaluateThresholds(userId, created.categoryId, created.date);
    }

    return this.serializeTransaction(created);
  }

  async update(userId: string, id: string, input: UpdateTransactionInput) {
    const existing = await this.prisma.transaction.findFirst({
      where: { id, userId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'TRANSACTION_NOT_FOUND',
        message: 'Transaksi tidak ditemukan',
      });
    }
    if (existing.type === 'TRANSFER') {
      throw new BadRequestException({
        code: 'TRANSFER_EDIT_UNSUPPORTED',
        message: 'Transaksi transfer tidak dapat diubah langsung; silakan hapus dan buat ulang',
      });
    }

    const nextAccountId = input.accountId ?? existing.accountId;
    const nextCategoryId = input.categoryId ?? existing.categoryId;
    const nextType = input.type ?? (existing.type as 'INCOME' | 'EXPENSE');
    const nextAmount = input.amount ? toFixedMoneyString(input.amount) : existing.amount.toString();
    const nextRate = input.exchangeRate ?? existing.exchangeRate.toString();
    const nextBaseAmount = multiplyMoney(nextAmount, nextRate);

    if (input.accountId && input.accountId !== existing.accountId) {
      const targetAcc = await this.prisma.account.findFirst({
        where: { id: input.accountId, userId, deletedAt: null },
      });
      if (!targetAcc) {
        throw new NotFoundException({ code: 'ACCOUNT_NOT_FOUND', message: 'Dompet tidak ditemukan' });
      }
    }

    if (nextCategoryId) {
      const targetCat = await this.prisma.category.findFirst({
        where: { id: nextCategoryId, userId, deletedAt: null },
      });
      if (!targetCat || targetCat.type !== nextType) {
        throw new BadRequestException({
          code: 'CATEGORY_TYPE_MISMATCH',
          message: 'Kategori tidak ditemukan atau tipe tidak cocok',
        });
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      // 1. Kembalikan saldo akun lama
      await tx.account.update({
        where: { id: existing.accountId },
        data: {
          currentBalance:
            existing.type === 'INCOME'
              ? { decrement: existing.amount.toString() }
              : { increment: existing.amount.toString() },
        },
      });

      // 2. Terapkan saldo akun baru
      await tx.account.update({
        where: { id: nextAccountId },
        data: {
          currentBalance:
            nextType === 'INCOME' ? { increment: nextAmount } : { decrement: nextAmount },
        },
      });

      if (input.tagIds) {
        await tx.transactionTag.deleteMany({ where: { transactionId: existing.id } });
        if (input.tagIds.length > 0) {
          await tx.transactionTag.createMany({
            data: input.tagIds.map((tagId) => ({ transactionId: existing.id, tagId })),
            skipDuplicates: true,
          });
        }
      }

      return tx.transaction.update({
        where: { id: existing.id },
        data: {
          accountId: nextAccountId,
          categoryId: nextCategoryId,
          type: nextType,
          amount: nextAmount,
          currency: input.currency ?? existing.currency,
          exchangeRate: nextRate,
          baseAmount: nextBaseAmount,
          date: input.date ?? existing.date,
          merchant: input.merchant !== undefined ? input.merchant : existing.merchant,
          note: input.note !== undefined ? input.note : existing.note,
        },
        include: {
          account: { select: { id: true, name: true, type: true, currency: true, color: true, icon: true } },
          category: { select: { id: true, name: true, type: true, color: true, icon: true } },
          tags: { include: { tag: { select: { id: true, name: true, color: true } } } },
          attachments: {
            where: { deletedAt: null },
            select: { id: true, fileName: true, mimeType: true, sizeBytes: true },
          },
        },
      });
    });

    await this.audit.log({
      userId,
      action: 'TRANSACTION_UPDATED',
      entityType: 'transaction',
      entityId: updated.id,
    });

    if (updated.type === 'EXPENSE' && updated.categoryId && this.budgetsService) {
      await this.budgetsService.evaluateThresholds(userId, updated.categoryId, updated.date);
    }

    return this.serializeTransaction(updated);
  }

  async remove(userId: string, id: string) {
    const existing = await this.prisma.transaction.findFirst({
      where: { id, userId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'TRANSACTION_NOT_FOUND',
        message: 'Transaksi tidak ditemukan',
      });
    }

    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      if (existing.type === 'TRANSFER' && existing.transferId) {
        const transfer = await tx.transfer.findFirst({
          where: { id: existing.transferId, userId, deletedAt: null },
        });
        if (transfer) {
          const totalOut = addMoney(transfer.amount.toString(), transfer.feeAmount.toString());
          await tx.account.update({
            where: { id: transfer.fromAccountId },
            data: { currentBalance: { increment: totalOut } },
          });
          await tx.account.update({
            where: { id: transfer.toAccountId },
            data: { currentBalance: { decrement: transfer.targetAmount.toString() } },
          });
          await tx.transfer.update({
            where: { id: transfer.id },
            data: { deletedAt: now },
          });
          await tx.transaction.updateMany({
            where: { transferId: transfer.id, userId },
            data: { deletedAt: now },
          });
        }
        return;
      }

      await tx.transaction.update({
        where: { id: existing.id },
        data: { deletedAt: now },
      });

      await tx.account.update({
        where: { id: existing.accountId },
        data: {
          currentBalance:
            existing.type === 'INCOME'
              ? { decrement: existing.amount.toString() }
              : { increment: existing.amount.toString() },
        },
      });
    });

    await this.audit.log({
      userId,
      action: 'TRANSACTION_DELETED',
      entityType: 'transaction',
      entityId: existing.id,
    });

    return { deleted: true, id: existing.id };
  }

  async createTransfer(userId: string, input: CreateTransferInput) {
    const [fromAccount, toAccount] = await Promise.all([
      this.prisma.account.findFirst({
        where: { id: input.fromAccountId, userId, deletedAt: null },
      }),
      this.prisma.account.findFirst({
        where: { id: input.toAccountId, userId, deletedAt: null },
      }),
    ]);

    if (!fromAccount || !toAccount) {
      throw new NotFoundException({
        code: 'ACCOUNT_NOT_FOUND',
        message: 'Akun sumber atau akun tujuan tidak ditemukan',
      });
    }

    const amountStr = toFixedMoneyString(input.amount);
    const feeStr = toFixedMoneyString(input.feeAmount);
    const totalOutStr = addMoney(amountStr, feeStr);
    const targetAmountStr = multiplyMoney(amountStr, input.exchangeRate);

    const transfer = await this.prisma.$transaction(async (tx) => {
      const createdTransfer = await tx.transfer.create({
        data: {
          userId,
          fromAccountId: fromAccount.id,
          toAccountId: toAccount.id,
          amount: amountStr,
          feeAmount: feeStr,
          fromCurrency: fromAccount.currency,
          toCurrency: toAccount.currency,
          exchangeRate: input.exchangeRate,
          targetAmount: targetAmountStr,
          date: input.date,
          note: input.note,
        },
      });

      await tx.transaction.createMany({
        data: [
          {
            userId,
            accountId: fromAccount.id,
            transferId: createdTransfer.id,
            type: 'TRANSFER',
            amount: totalOutStr,
            currency: fromAccount.currency,
            exchangeRate: '1',
            baseAmount: totalOutStr,
            date: input.date,
            merchant: `Transfer ke ${toAccount.name}`,
            note: input.note,
            source: 'MANUAL',
          },
          {
            userId,
            accountId: toAccount.id,
            transferId: createdTransfer.id,
            type: 'TRANSFER',
            amount: targetAmountStr,
            currency: toAccount.currency,
            exchangeRate: input.exchangeRate,
            baseAmount: targetAmountStr,
            date: input.date,
            merchant: `Transfer dari ${fromAccount.name}`,
            note: input.note,
            source: 'MANUAL',
          },
        ],
      });

      await tx.account.update({
        where: { id: fromAccount.id },
        data: { currentBalance: { decrement: totalOutStr } },
      });
      await tx.account.update({
        where: { id: toAccount.id },
        data: { currentBalance: { increment: targetAmountStr } },
      });

      return createdTransfer;
    });

    await this.audit.log({
      userId,
      action: 'TRANSFER_CREATED',
      entityType: 'transfer',
      entityId: transfer.id,
    });

    return {
      ...transfer,
      amount: transfer.amount.toString(),
      feeAmount: transfer.feeAmount.toString(),
      exchangeRate: transfer.exchangeRate.toString(),
      targetAmount: transfer.targetAmount.toString(),
    };
  }

  private serializeTransaction(row: {
    id: string;
    userId: string;
    accountId: string;
    categoryId: string | null;
    transferId: string | null;
    type: string;
    amount: Prisma.Decimal;
    currency: string;
    exchangeRate: Prisma.Decimal;
    baseAmount: Prisma.Decimal;
    date: Date;
    merchant: string | null;
    note: string | null;
    source: string;
    createdAt: Date;
    updatedAt: Date;
    account?: unknown;
    category?: unknown;
    tags?: Array<{ tag: unknown }>;
    attachments?: unknown[];
  }) {
    return {
      id: row.id,
      accountId: row.accountId,
      categoryId: row.categoryId,
      transferId: row.transferId,
      type: row.type,
      amount: row.amount.toString(),
      currency: row.currency,
      exchangeRate: row.exchangeRate.toString(),
      baseAmount: row.baseAmount.toString(),
      date: row.date,
      merchant: row.merchant,
      note: row.note,
      source: row.source,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      account: row.account,
      category: row.category,
      tags: row.tags?.map((t) => t.tag) ?? [],
      attachments: row.attachments ?? [],
    };
  }
}
