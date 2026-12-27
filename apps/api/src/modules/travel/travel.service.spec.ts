import { Prisma } from '@fintrack/db';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TravelService } from './travel.service';

describe('TravelService', () => {
  const prismaMock = {
    travelTrip: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    travelExpense: {
      create: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    travelItineraryItem: {
      create: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
      delete: vi.fn(),
    },
    travelSettlement: {
      create: vi.fn(),
      findFirst: vi.fn(),
      delete: vi.fn(),
    },
  };

  const transactionsMock = {
    create: vi.fn().mockResolvedValue({ id: 'tx-linked-1' }),
  };

  let service: TravelService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new TravelService(prismaMock as never, transactionsMock as never);
  });

  it('creates trip and returns computed analytics', async () => {
    prismaMock.travelTrip.create.mockResolvedValue({
      id: 'trip-1',
      name: 'Bali Weekend',
      destination: 'Bali',
      countries: ['Indonesia'],
      startDate: new Date('2026-06-01T00:00:00Z'),
      endDate: new Date('2026-06-03T00:00:00Z'),
      homeCurrency: 'IDR',
      defaultLocalCurrency: 'IDR',
      totalBudget: new Prisma.Decimal('6000000.00'),
      dailyBudget: null,
      cashPocketInitial: new Prisma.Decimal('1500000.00'),
      cashPocketCurrency: 'IDR',
      status: 'PLANNING',
      participants: [{ id: 'self', name: 'Saya', isSelf: true }],
      coverEmoji: '🏝️',
      color: '#2528D0',
      note: null,
      expenses: [],
      itinerary: [],
      settlements: [],
    });

    const result = await service.createTrip('user-1', {
      name: 'Bali Weekend',
      destination: 'Bali',
      countries: ['Indonesia'],
      startDate: new Date('2026-06-01T00:00:00Z'),
      endDate: new Date('2026-06-03T00:00:00Z'),
      homeCurrency: 'IDR',
      defaultLocalCurrency: 'IDR',
      totalBudget: '6000000',
      cashPocketInitial: '1500000',
      cashPocketCurrency: 'IDR',
      status: 'PLANNING',
      participants: [{ id: 'self', name: 'Saya', isSelf: true }],
      coverEmoji: '🏝️',
      color: '#2528D0',
    });

    expect(result.analytics.totalDays).toBe(3);
    expect(result.analytics.plannedDailyBudget).toBe(2000000);
    expect(result.analytics.remainingBudget).toBe(6000000);
  });

  it('adds multi-currency expense and optionally syncs to main wallet', async () => {
    prismaMock.travelTrip.findFirst.mockResolvedValue({
      id: 'trip-1',
      name: 'Tokyo Trip',
      homeCurrency: 'IDR',
    });
    prismaMock.travelExpense.create.mockResolvedValue({
      id: 'exp-1',
      title: 'Sushi Dai',
      category: 'FOOD',
      amount: new Prisma.Decimal('5000.00'),
      currency: 'JPY',
      exchangeRate: new Prisma.Decimal('105.000000'),
      homeAmount: new Prisma.Decimal('525000.00'),
      isCustomRate: true,
      date: new Date('2026-06-02T00:00:00Z'),
      spreadDays: 1,
      paymentMethod: 'CARD',
      country: 'Jepang',
      location: 'Toyosu',
      note: 'Enak',
      receiptSummary: null,
      paidByParticipantId: 'self',
      splitType: 'NONE',
      splits: [],
      itineraryItemId: null,
      linkedTransactionId: 'tx-linked-1',
    });

    const created = await service.addExpense('user-1', 'trip-1', {
      title: 'Sushi Dai',
      category: 'FOOD',
      amount: '5000',
      currency: 'JPY',
      exchangeRate: '105',
      isCustomRate: true,
      date: new Date('2026-06-02T00:00:00Z'),
      spreadDays: 1,
      paymentMethod: 'CARD',
      country: 'Jepang',
      location: 'Toyosu',
      note: 'Enak',
      paidByParticipantId: 'self',
      splitType: 'NONE',
      splits: [],
      syncToMainWallet: true,
      mainAccountId: '00000000-0000-0000-0000-000000000001',
      mainCategoryId: '00000000-0000-0000-0000-000000000002',
    });

    expect(transactionsMock.create).toHaveBeenCalledWith(
      'user-1',
      expect.objectContaining({
        amount: '525000.00',
        currency: 'IDR',
      }),
    );
    expect(created.homeAmount).toBe('525000.00');
    expect(created.linkedTransactionId).toBe('tx-linked-1');
  });
});
