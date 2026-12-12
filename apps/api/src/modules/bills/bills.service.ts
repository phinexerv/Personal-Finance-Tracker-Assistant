import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { BillStatus } from '@fintrack/db';
import { formatCurrency, toFixedMoneyString, type CreateBillInput } from '@fintrack/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { computeNextRunDate } from '../recurring/recurring.service';
import { TransactionsService } from '../transactions/transactions.service';

@Injectable()
export class BillsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly transactionsService: TransactionsService,
    private readonly notifications: NotificationsService,
  ) {}

  async findAll(userId: string, status?: BillStatus) {
    const bills = await this.prisma.bill.findMany({
      where: {
        userId,
        deletedAt: null,
        ...(status ? { status } : {}),
      },
      include: {
        account: { select: { id: true, name: true, currency: true } },
        category: { select: { id: true, name: true, icon: true, color: true } },
      },
      orderBy: [{ status: 'asc' }, { dueDate: 'asc' }],
    });

    const now = new Date();
    return bills.map((b) => {
      const effectiveStatus =
        b.status === 'UPCOMING' && b.dueDate < now ? ('OVERDUE' as const) : b.status;
      return {
        ...b,
        status: effectiveStatus,
        amount: b.amount.toString(),
      };
    });
  }

  async create(userId: string, input: CreateBillInput) {
    const created = await this.prisma.bill.create({
      data: {
        userId,
        name: input.name,
        amount: toFixedMoneyString(input.amount),
        currency: input.currency,
        dueDate: input.dueDate,
        accountId: input.accountId ?? null,
        categoryId: input.categoryId ?? null,
        isRecurring: input.isRecurring,
        frequency: input.isRecurring ? (input.frequency ?? 'MONTHLY') : null,
        reminderDaysBefore: input.reminderDaysBefore,
        note: input.note,
      },
    });
    return { ...created, amount: created.amount.toString() };
  }

  async update(userId: string, id: string, input: Partial<CreateBillInput>) {
    const existing = await this.prisma.bill.findFirst({
      where: { id, userId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({ code: 'BILL_NOT_FOUND', message: 'Tagihan tidak ditemukan' });
    }

    const updated = await this.prisma.bill.update({
      where: { id: existing.id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.amount !== undefined ? { amount: toFixedMoneyString(input.amount) } : {}),
        ...(input.dueDate !== undefined ? { dueDate: input.dueDate } : {}),
        ...(input.accountId !== undefined ? { accountId: input.accountId } : {}),
        ...(input.categoryId !== undefined ? { categoryId: input.categoryId } : {}),
        ...(input.isRecurring !== undefined ? { isRecurring: input.isRecurring } : {}),
        ...(input.frequency !== undefined ? { frequency: input.frequency } : {}),
        ...(input.reminderDaysBefore !== undefined
          ? { reminderDaysBefore: input.reminderDaysBefore }
          : {}),
        ...(input.note !== undefined ? { note: input.note } : {}),
      },
    });
    return { ...updated, amount: updated.amount.toString() };
  }

  async markPaid(
    userId: string,
    id: string,
    options?: { accountId?: string; categoryId?: string; paidAt?: Date },
  ) {
    const bill = await this.prisma.bill.findFirst({
      where: { id, userId, deletedAt: null },
    });
    if (!bill) {
      throw new NotFoundException({ code: 'BILL_NOT_FOUND', message: 'Tagihan tidak ditemukan' });
    }
    if (bill.status === 'PAID') {
      throw new BadRequestException({ code: 'BILL_ALREADY_PAID', message: 'Tagihan sudah lunas' });
    }

    const paidAt = options?.paidAt ?? new Date();
    const accountId = options?.accountId ?? bill.accountId;
    const categoryId = options?.categoryId ?? bill.categoryId;

    let createdTx = null;
    if (accountId && categoryId) {
      createdTx = await this.transactionsService.create(
        userId,
        {
          accountId,
          categoryId,
          type: 'EXPENSE',
          amount: bill.amount.toString(),
          currency: bill.currency,
          exchangeRate: '1',
          date: paidAt,
          merchant: bill.name,
          note: bill.note ?? `Pembayaran tagihan ${bill.name}`,
        },
        'RECURRING',
      );
    }

    const updatedBill = await this.prisma.bill.update({
      where: { id: bill.id },
      data: { status: 'PAID', paidAt },
    });

    // Jika tagihan berulang, jadwalkan tagihan periode berikutnya otomatis
    let nextBill = null;
    if (bill.isRecurring && bill.frequency) {
      const nextDueDate = computeNextRunDate(bill.dueDate, bill.frequency, 1);
      nextBill = await this.prisma.bill.create({
        data: {
          userId,
          name: bill.name,
          amount: bill.amount,
          currency: bill.currency,
          dueDate: nextDueDate,
          accountId: bill.accountId,
          categoryId: bill.categoryId,
          isRecurring: true,
          frequency: bill.frequency,
          reminderDaysBefore: bill.reminderDaysBefore,
          status: 'UPCOMING',
          note: bill.note,
        },
      });
    }

    return {
      bill: { ...updatedBill, amount: updatedBill.amount.toString() },
      transaction: createdTx,
      nextBill: nextBill ? { ...nextBill, amount: nextBill.amount.toString() } : null,
    };
  }

  async sendUpcomingReminders(userId: string, now: Date = new Date()) {
    const bills = await this.prisma.bill.findMany({
      where: { userId, status: 'UPCOMING', deletedAt: null },
      include: { user: { select: { notifyBillReminders: true } } },
    });

    let sent = 0;
    for (const bill of bills) {
      if (!bill.user.notifyBillReminders) continue;
      const diffDays = Math.ceil((bill.dueDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
      if (diffDays <= bill.reminderDaysBefore && diffDays >= -7) {
        await this.notifications.create({
          userId,
          type: 'BILL_REMINDER',
          title:
            diffDays < 0
              ? `Tagihan "${bill.name}" terlambat ${Math.abs(diffDays)} hari`
              : `Pengingat tagihan "${bill.name}" jatuh tempo ${diffDays === 0 ? 'hari ini' : `dalam ${diffDays} hari`}`,
          body: `Nominal tagihan sebesar ${formatCurrency(bill.amount.toString(), bill.currency)}.`,
          metadata: { billId: bill.id, dueDate: bill.dueDate.toISOString() },
        });
        sent += 1;
      }
    }
    return { remindersSent: sent };
  }

  async remove(userId: string, id: string) {
    const existing = await this.prisma.bill.findFirst({
      where: { id, userId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({ code: 'BILL_NOT_FOUND', message: 'Tagihan tidak ditemukan' });
    }
    await this.prisma.bill.update({
      where: { id: existing.id },
      data: { deletedAt: new Date() },
    });
    return { deleted: true, id: existing.id };
  }
}
