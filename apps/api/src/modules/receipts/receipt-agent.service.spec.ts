import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { ReceiptAgentService } from './receipt-agent.service';

describe('ReceiptAgentService', () => {
  function createMockPrisma(overrides: Record<string, unknown> = {}) {
    return {
      aiUsageLog: {
        count: vi.fn().mockResolvedValue(0),
        create: vi.fn().mockResolvedValue({}),
      },
      category: {
        findMany: vi.fn().mockResolvedValue([
          { id: 'cat-food', name: 'Makan & Minum' },
          { id: 'cat-shop', name: 'Belanja Kebutuhan' },
          { id: 'cat-other', name: 'Pengeluaran Lainnya' },
        ]),
      },
      account: {
        findMany: vi.fn().mockResolvedValue([
          { id: 'acc-cash', name: 'Dompet Tunai', type: 'CASH', institutionName: null, currency: 'IDR' },
          { id: 'acc-bca', name: 'BCA Utama', type: 'BANK', institutionName: 'BCA', currency: 'IDR' },
          { id: 'acc-gopay', name: 'GoPay', type: 'EWALLET', institutionName: 'GoPay', currency: 'IDR' },
        ]),
      },
      transaction: {
        findMany: vi.fn().mockResolvedValue([]),
        groupBy: vi.fn().mockResolvedValue([]),
      },
      ...overrides,
    };
  }

  const fakeFile = (overrides: Partial<Express.Multer.File> = {}): Express.Multer.File =>
    ({
      originalname: 'struk-kopi.jpg',
      mimetype: 'image/jpeg',
      size: 1024,
      buffer: Buffer.from('fake-jpeg-bytes'),
      ...overrides,
    }) as Express.Multer.File;

  it('rejects missing or unsupported files', async () => {
    const prisma = createMockPrisma();
    const service = new ReceiptAgentService(prisma as never);

    await expect(service.scan('user-1', undefined)).rejects.toThrow(BadRequestException);
    await expect(
      service.scan('user-1', fakeFile({ mimetype: 'application/pdf' })),
    ).rejects.toThrow(BadRequestException);
  });

  it('runs demo agent pipeline with arithmetic check, wallet matching, and category suggestion', async () => {
    const prisma = createMockPrisma();
    const service = new ReceiptAgentService(prisma as never);

    const result = await service.scan('user-1', fakeFile());

    expect(result.agent.mode).toBe('demo');
    expect(result.validation.consistent).toBe(true);
    expect(result.validation.declaredTotal).toBe(44000);
    expect(result.suggestion.amount).toBe('44000.00');
    expect(result.suggestion.categoryId).toBe('cat-food');
    expect(result.suggestion.accountId).toBe('acc-cash');
    expect(result.suggestion.accountSource).toBe('payment-method');
    expect(result.duplicates).toHaveLength(0);
    expect(result.agent.steps.length).toBeGreaterThanOrEqual(5);
  });

  it('detects potential duplicate transactions on matching amount and date', async () => {
    const today = new Date();
    const prisma = createMockPrisma({
      transaction: {
        findMany: vi
          .fn()
          .mockResolvedValueOnce([]) // merchant memory lookup
          .mockResolvedValueOnce([
            { id: 'tx-dup-1', date: today, amount: '44000.00', merchant: 'Warung Kopi' },
          ]), // duplicate lookup
        groupBy: vi.fn().mockResolvedValue([]),
      },
    });
    const service = new ReceiptAgentService(prisma as never);

    const result = await service.scan('user-1', fakeFile());

    expect(result.duplicates).toHaveLength(1);
    expect(result.duplicates[0].id).toBe('tx-dup-1');
    expect(result.warnings.some((w) => w.includes('Transaksi dengan nominal & tanggal'))).toBe(true);
  });
});
