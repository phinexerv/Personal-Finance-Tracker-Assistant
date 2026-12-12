import { Prisma } from '@fintrack/db';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GoalsService } from './goals.service';

describe('GoalsService', () => {
  const prismaMock = {
    goal: { findFirst: vi.fn(), update: vi.fn(), create: vi.fn(), findMany: vi.fn() },
    goalContribution: { create: vi.fn() },
    account: { findFirst: vi.fn() },
    $transaction: vi.fn(),
  };
  const notificationsMock = { create: vi.fn().mockResolvedValue(undefined) };

  let service: GoalsService;

  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.$transaction.mockImplementation(async (fn: (tx: typeof prismaMock) => unknown) =>
      fn(prismaMock),
    );
    service = new GoalsService(prismaMock as never, notificationsMock as never);
  });

  it('adds contribution and fires GOAL_MILESTONE notification when target is reached', async () => {
    prismaMock.goal.findFirst.mockResolvedValue({
      id: 'g-1',
      name: 'Dana Darurat',
      targetAmount: new Prisma.Decimal('10000000.00'),
      currentAmount: new Prisma.Decimal('8000000.00'),
      currency: 'IDR',
      status: 'ACTIVE',
      deadline: null,
      linkedAccountId: null,
      icon: 'shield',
      color: '#0F766E',
      note: null,
    });
    prismaMock.goalContribution.create.mockResolvedValue({
      id: 'gc-1',
      amount: new Prisma.Decimal('2000000.00'),
      date: new Date(),
      note: 'Bonus',
    });
    prismaMock.goal.update.mockResolvedValue({
      id: 'g-1',
      name: 'Dana Darurat',
      targetAmount: new Prisma.Decimal('10000000.00'),
      currentAmount: new Prisma.Decimal('10000000.00'),
      currency: 'IDR',
      status: 'COMPLETED',
      deadline: null,
      linkedAccountId: null,
      icon: 'shield',
      color: '#0F766E',
      note: null,
    });

    const res = await service.addContribution('user-1', 'g-1', {
      amount: '2000000',
      date: new Date(),
      note: 'Bonus',
    });

    expect(res.goal.status).toBe('COMPLETED');
    expect(res.goal.progressPercentage).toBe(100);
    expect(notificationsMock.create).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'GOAL_MILESTONE' }),
    );
  });
});
