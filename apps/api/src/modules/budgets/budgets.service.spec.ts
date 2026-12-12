import { Prisma } from '@fintrack/db';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BudgetsService } from './budgets.service';

describe('BudgetsService', () => {
  const prismaMock = {
    budget: {
      findFirst: vi.fn(),
      update: vi.fn(),
    },
    transaction: {
      aggregate: vi.fn(),
    },
  };
  const notificationsMock = { create: vi.fn().mockResolvedValue(undefined) };

  let service: BudgetsService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new BudgetsService(prismaMock as never, notificationsMock as never);
  });

  it('sends BUDGET_WARNING_80 notification when spending crosses 80%', async () => {
    prismaMock.budget.findFirst.mockResolvedValue({
      id: 'b-1',
      limitAmount: new Prisma.Decimal('1000000.00'),
      currency: 'IDR',
      alertAt80Sent: false,
      alertAt100Sent: false,
      category: { name: 'Makan & Minum' },
      user: { notifyBudgetAlerts: true },
    });
    prismaMock.transaction.aggregate.mockResolvedValue({
      _sum: { baseAmount: new Prisma.Decimal('850000.00') },
    });

    await service.evaluateThresholds('user-1', 'cat-food', new Date('2026-05-10T00:00:00Z'));

    expect(prismaMock.budget.update).toHaveBeenCalledWith({
      where: { id: 'b-1' },
      data: { alertAt80Sent: true },
    });
    expect(notificationsMock.create).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user-1',
        type: 'BUDGET_WARNING_80',
      }),
    );
  });

  it('sends BUDGET_EXCEEDED_100 notification when spending reaches 100%+', async () => {
    prismaMock.budget.findFirst.mockResolvedValue({
      id: 'b-1',
      limitAmount: new Prisma.Decimal('1000000.00'),
      currency: 'IDR',
      alertAt80Sent: true,
      alertAt100Sent: false,
      category: { name: 'Makan & Minum' },
      user: { notifyBudgetAlerts: true },
    });
    prismaMock.transaction.aggregate.mockResolvedValue({
      _sum: { baseAmount: new Prisma.Decimal('1050000.00') },
    });

    await service.evaluateThresholds('user-1', 'cat-food', new Date('2026-05-20T00:00:00Z'));

    expect(prismaMock.budget.update).toHaveBeenCalledWith({
      where: { id: 'b-1' },
      data: { alertAt100Sent: true, alertAt80Sent: true },
    });
    expect(notificationsMock.create).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'BUDGET_EXCEEDED_100',
      }),
    );
  });
});
