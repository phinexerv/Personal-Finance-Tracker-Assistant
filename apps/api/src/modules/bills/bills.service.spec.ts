import { Prisma } from '@fintrack/db';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BillsService } from './bills.service';

describe('BillsService', () => {
  const prismaMock = {
    bill: { findFirst: vi.fn(), update: vi.fn(), create: vi.fn(), findMany: vi.fn() },
  };
  const txMock = { create: vi.fn() };
  const notifMock = { create: vi.fn().mockResolvedValue(undefined) };

  let service: BillsService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new BillsService(prismaMock as never, txMock as never, notifMock as never);
  });

  it('marks recurring bill paid, records expense transaction, and schedules next period bill', async () => {
    const due = new Date('2026-05-20T00:00:00Z');
    prismaMock.bill.findFirst.mockResolvedValue({
      id: 'bill-1',
      userId: 'user-1',
      name: 'Internet Rumah',
      amount: new Prisma.Decimal('350000.00'),
      currency: 'IDR',
      dueDate: due,
      accountId: 'acc-bca',
      categoryId: 'cat-bills',
      isRecurring: true,
      frequency: 'MONTHLY',
      reminderDaysBefore: 3,
      status: 'UPCOMING',
      note: null,
    });
    txMock.create.mockResolvedValue({ id: 'tx-bill-1' });
    prismaMock.bill.update.mockResolvedValue({
      id: 'bill-1',
      status: 'PAID',
      amount: new Prisma.Decimal('350000.00'),
    });
    prismaMock.bill.create.mockResolvedValue({
      id: 'bill-2',
      dueDate: new Date('2026-06-20T00:00:00Z'),
      amount: new Prisma.Decimal('350000.00'),
      status: 'UPCOMING',
    });

    const res = await service.markPaid('user-1', 'bill-1');
    expect(res.bill.status).toBe('PAID');
    expect(txMock.create).toHaveBeenCalledTimes(1);
    expect(res.nextBill?.id).toBe('bill-2');
  });
});
