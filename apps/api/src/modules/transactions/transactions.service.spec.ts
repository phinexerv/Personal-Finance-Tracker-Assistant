import { Prisma } from '@fintrack/db';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TransactionsService } from './transactions.service';

describe('TransactionsService', () => {
  const prismaMock = {
    account: {
      findFirst: vi.fn(),
      update: vi.fn(),
    },
    category: {
      findFirst: vi.fn(),
    },
    transaction: {
      create: vi.fn(),
      createMany: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
      count: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    transfer: {
      create: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
    },
    transactionTag: {
      deleteMany: vi.fn(),
      createMany: vi.fn(),
    },
    attachment: {
      updateMany: vi.fn(),
    },
    $transaction: vi.fn(),
  };

  const auditMock = { log: vi.fn().mockResolvedValue(undefined) };

  let service: TransactionsService;

  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.$transaction.mockImplementation(async (fn: (tx: typeof prismaMock) => unknown) =>
      fn(prismaMock),
    );
    service = new TransactionsService(prismaMock as never, auditMock as never);
  });

  it('decrements account balance atomically when creating an EXPENSE transaction', async () => {
    prismaMock.account.findFirst.mockResolvedValue({
      id: 'acc-gopay',
      userId: 'user-1',
      currency: 'IDR',
    });
    prismaMock.category.findFirst.mockResolvedValue({
      id: 'cat-food',
      userId: 'user-1',
      type: 'EXPENSE',
    });
    prismaMock.transaction.create.mockResolvedValue({
      id: 'tx-1',
      userId: 'user-1',
      accountId: 'acc-gopay',
      categoryId: 'cat-food',
      transferId: null,
      type: 'EXPENSE',
      amount: new Prisma.Decimal('35000.00'),
      currency: 'IDR',
      exchangeRate: new Prisma.Decimal('1'),
      baseAmount: new Prisma.Decimal('35000.00'),
      date: new Date('2026-05-01T12:00:00Z'),
      merchant: 'Warteg Bahari',
      note: 'Makan siang',
      source: 'MANUAL',
      createdAt: new Date(),
      updatedAt: new Date(),
      tags: [],
      attachments: [],
    });

    const result = await service.create('user-1', {
      accountId: 'acc-gopay',
      categoryId: 'cat-food',
      type: 'EXPENSE',
      amount: '35000',
      currency: 'IDR',
      exchangeRate: '1',
      date: new Date('2026-05-01T12:00:00Z'),
      merchant: 'Warteg Bahari',
      note: 'Makan siang',
    });

    expect(result.amount).toBe('35000');
    expect(prismaMock.account.update).toHaveBeenCalledWith({
      where: { id: 'acc-gopay' },
      data: { currentBalance: { decrement: '35000.00' } },
    });
  });

  it('rejects creating transaction when category type mismatches transaction type', async () => {
    prismaMock.account.findFirst.mockResolvedValue({ id: 'acc-1', currency: 'IDR' });
    prismaMock.category.findFirst.mockResolvedValue({ id: 'cat-salary', type: 'INCOME' });

    await expect(
      service.create('user-1', {
        accountId: 'acc-1',
        categoryId: 'cat-salary',
        type: 'EXPENSE',
        amount: '50000',
        currency: 'IDR',
        exchangeRate: '1',
        date: new Date(),
      }),
    ).rejects.toThrow();
  });

  it('executes transfer atomically with fee and updates both accounts', async () => {
    prismaMock.account.findFirst
      .mockResolvedValueOnce({ id: 'acc-bca', name: 'BCA', currency: 'IDR' })
      .mockResolvedValueOnce({ id: 'acc-gopay', name: 'GoPay', currency: 'IDR' });

    prismaMock.transfer.create.mockResolvedValue({
      id: 'trf-1',
      userId: 'user-1',
      fromAccountId: 'acc-bca',
      toAccountId: 'acc-gopay',
      amount: new Prisma.Decimal('500000.00'),
      feeAmount: new Prisma.Decimal('2500.00'),
      fromCurrency: 'IDR',
      toCurrency: 'IDR',
      exchangeRate: new Prisma.Decimal('1'),
      targetAmount: new Prisma.Decimal('500000.00'),
      date: new Date('2026-05-01T10:00:00Z'),
      note: 'Top up GoPay',
    });

    const result = await service.createTransfer('user-1', {
      fromAccountId: 'acc-bca',
      toAccountId: 'acc-gopay',
      amount: '500000',
      feeAmount: '2500',
      exchangeRate: '1',
      date: new Date('2026-05-01T10:00:00Z'),
      note: 'Top up GoPay',
    });

    expect(result.targetAmount).toBe('500000');
    expect(prismaMock.transaction.createMany).toHaveBeenCalledWith({
      data: expect.arrayContaining([
        expect.objectContaining({ accountId: 'acc-bca', amount: '502500.00', type: 'TRANSFER' }),
        expect.objectContaining({ accountId: 'acc-gopay', amount: '500000.00', type: 'TRANSFER' }),
      ]),
    });
    expect(prismaMock.account.update).toHaveBeenNthCalledWith(1, {
      where: { id: 'acc-bca' },
      data: { currentBalance: { decrement: '502500.00' } },
    });
    expect(prismaMock.account.update).toHaveBeenNthCalledWith(2, {
      where: { id: 'acc-gopay' },
      data: { currentBalance: { increment: '500000.00' } },
    });
  });

  it('reverses account balance when soft-deleting an EXPENSE transaction', async () => {
    prismaMock.transaction.findFirst.mockResolvedValue({
      id: 'tx-1',
      userId: 'user-1',
      accountId: 'acc-gopay',
      type: 'EXPENSE',
      amount: new Prisma.Decimal('35000.00'),
      transferId: null,
    });

    const result = await service.remove('user-1', 'tx-1');
    expect(result).toEqual({ deleted: true, id: 'tx-1' });
    expect(prismaMock.account.update).toHaveBeenCalledWith({
      where: { id: 'acc-gopay' },
      data: { currentBalance: { increment: '35000' } },
    });
  });
});
