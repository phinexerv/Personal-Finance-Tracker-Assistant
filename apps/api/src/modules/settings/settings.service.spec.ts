import bcrypt from 'bcryptjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SettingsService } from './settings.service';

describe('SettingsService (UU PDP & Account Backup/Restore)', () => {
  const prismaMock = {
    user: { findUnique: vi.fn(), delete: vi.fn(), update: vi.fn() },
    attachment: { findMany: vi.fn() },
    account: { findMany: vi.fn(), deleteMany: vi.fn(), create: vi.fn() },
    category: { findMany: vi.fn(), deleteMany: vi.fn(), updateMany: vi.fn(), create: vi.fn(), update: vi.fn() },
    tag: { findMany: vi.fn(), deleteMany: vi.fn(), create: vi.fn() },
    transaction: { findMany: vi.fn(), deleteMany: vi.fn(), create: vi.fn() },
    transactionTag: { deleteMany: vi.fn() },
    transfer: { findMany: vi.fn(), deleteMany: vi.fn(), create: vi.fn() },
    budget: { findMany: vi.fn(), deleteMany: vi.fn(), upsert: vi.fn() },
    goal: { findMany: vi.fn(), deleteMany: vi.fn(), create: vi.fn() },
    goalContribution: { deleteMany: vi.fn(), create: vi.fn() },
    bill: { findMany: vi.fn(), deleteMany: vi.fn(), create: vi.fn() },
    recurringRule: { findMany: vi.fn(), deleteMany: vi.fn(), create: vi.fn() },
    travelTrip: { findMany: vi.fn(), deleteMany: vi.fn(), create: vi.fn() },
    travelItineraryItem: { deleteMany: vi.fn(), create: vi.fn() },
    travelExpense: { deleteMany: vi.fn(), create: vi.fn() },
    travelSettlement: { deleteMany: vi.fn(), create: vi.fn() },
    emailParsedTransaction: { deleteMany: vi.fn() },
    $transaction: vi.fn(),
  };
  const storageMock = { deleteFile: vi.fn().mockResolvedValue(undefined) };
  const auditMock = { log: vi.fn().mockResolvedValue(undefined) };

  let service: SettingsService;

  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.$transaction.mockImplementation(async (fn: (tx: typeof prismaMock) => unknown) =>
      fn(prismaMock),
    );
    service = new SettingsService(prismaMock as never, storageMock as never, auditMock as never);
  });

  it('rejects permanent account deletion without exact "HAPUS AKUN" confirmation', async () => {
    await expect(service.deleteAccountPermanently('user-1', 'hapus', 'Pass123!')).rejects.toThrow();
  });

  it('deletes account and cleans up stored receipt files after password verification', async () => {
    const hash = await bcrypt.hash('ValidPass1!', 4);
    prismaMock.user.findUnique.mockResolvedValue({
      id: 'user-1',
      authProvider: 'LOCAL',
      passwordHash: hash,
    });
    prismaMock.attachment.findMany.mockResolvedValue([{ storageKey: 'user-1/receipt.jpg' }]);
    prismaMock.user.delete.mockResolvedValue({ id: 'user-1' });

    const res = await service.deleteAccountPermanently('user-1', 'HAPUS AKUN', 'ValidPass1!');
    expect(res.deleted).toBe(true);
    expect(storageMock.deleteFile).toHaveBeenCalledWith('user-1/receipt.jpg');
    expect(auditMock.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'UU_PDP_ACCOUNT_DELETED' }),
    );
  });

  it('imports backup JSON into target account with remapped UUIDs in REPLACE mode', async () => {
    prismaMock.account.create.mockResolvedValue({ id: 'new-acc-1' });
    prismaMock.category.create.mockResolvedValue({ id: 'new-cat-1' });
    prismaMock.transaction.create.mockResolvedValue({ id: 'new-tx-1' });
    prismaMock.budget.upsert.mockResolvedValue({ id: 'new-bg-1' });
    prismaMock.goal.create.mockResolvedValue({ id: 'new-goal-1' });
    prismaMock.travelTrip.create.mockResolvedValue({ id: 'new-trip-1' });
    prismaMock.user.update.mockResolvedValue({ id: 'user-2' });

    const res = await service.importUserData('user-2', {
      mode: 'REPLACE',
      restorePreferences: true,
      backup: {
        schemaVersion: '2.0',
        profile: { defaultCurrency: 'IDR', budgetCycleStartDay: 1 },
        accounts: [
          {
            id: 'old-acc-1',
            name: 'BCA Utama',
            type: 'BANK',
            currency: 'IDR',
            initialBalance: '1000000',
            currentBalance: '950000',
            color: '#005FAF',
            icon: 'landmark',
            includeInNetWorth: true,
            isArchived: false,
          },
        ],
        categories: [
          {
            id: 'old-cat-1',
            name: 'Makanan',
            type: 'EXPENSE',
            icon: 'utensils',
            color: '#F59E0B',
            isSystem: false,
            sortOrder: 0,
          },
        ],
        tags: [],
        transfers: [],
        recurringRules: [],
        bills: [],
        transactions: [
          {
            id: 'old-tx-1',
            accountId: 'old-acc-1',
            categoryId: 'old-cat-1',
            type: 'EXPENSE',
            amount: '50000',
            currency: 'IDR',
            exchangeRate: '1',
            baseAmount: '50000',
            date: '2026-12-27T00:00:00Z',
            merchant: 'Kopi Kenangan',
            source: 'MANUAL',
            tags: [],
          },
        ],
        budgets: [
          {
            categoryId: 'old-cat-1',
            month: 12,
            year: 2026,
            limitAmount: '2000000',
            currency: 'IDR',
            alertAt80Sent: false,
            alertAt100Sent: false,
            rolloverUnused: false,
          },
        ],
        goals: [
          {
            id: 'old-goal-1',
            linkedAccountId: 'old-acc-1',
            name: 'Dana Darurat',
            targetAmount: '10000000',
            currentAmount: '2000000',
            currency: 'IDR',
            status: 'ACTIVE',
            icon: 'target',
            color: '#2528D0',
            contributions: [],
          },
        ],
        travelTrips: [
          {
            id: 'old-trip-1',
            name: 'Bali Trip',
            destination: 'Bali',
            countries: ['Indonesia'],
            startDate: '2026-12-28T00:00:00Z',
            endDate: '2026-12-30T00:00:00Z',
            homeCurrency: 'IDR',
            defaultLocalCurrency: 'IDR',
            totalBudget: '5000000',
            cashPocketInitial: '1000000',
            cashPocketCurrency: 'IDR',
            status: 'PLANNING',
            participants: [{ id: 'self', name: 'Saya', isSelf: true }],
            coverEmoji: '🏖️',
            color: '#2528D0',
            itinerary: [],
            expenses: [],
            settlements: [],
          },
        ],
      },
    });

    expect(res.imported).toBe(true);
    expect(res.restored.accounts).toBe(1);
    expect(res.restored.transactions).toBe(1);
    expect(res.restored.travelTrips).toBe(1);
    expect(prismaMock.transaction.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: 'user-2',
          accountId: 'new-acc-1',
          categoryId: 'new-cat-1',
        }),
      }),
    );
  });
});
