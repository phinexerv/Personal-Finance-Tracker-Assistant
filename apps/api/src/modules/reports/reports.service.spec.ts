import { Prisma } from '@fintrack/db';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ReportsService } from './reports.service';

describe('ReportsService', () => {
  const prismaMock = {
    user: { findUnique: vi.fn() },
    account: { findMany: vi.fn() },
    goal: { findMany: vi.fn() },
    transaction: { findMany: vi.fn() },
  };
  const budgetsMock = { findForPeriod: vi.fn() };

  let service: ReportsService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new ReportsService(prismaMock as never, budgetsMock as never);
  });

  it('exports valid RFC 4180 CSV with UTF-8 BOM and generates binary PDF buffer', async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      fullName: 'Budi Santoso',
      email: 'budi@financefleur.id',
      defaultCurrency: 'IDR',
    });
    prismaMock.account.findMany.mockResolvedValue([
      {
        name: 'GoPay',
        type: 'EWALLET',
        institutionName: 'GoTo Financial',
        currency: 'IDR',
        currentBalance: new Prisma.Decimal('815000.00'),
      },
    ]);
    prismaMock.goal.findMany.mockResolvedValue([
      {
        name: 'Dana Darurat 1 Bulan',
        targetAmount: new Prisma.Decimal('5000000.00'),
        currentAmount: new Prisma.Decimal('2000000.00'),
        currency: 'IDR',
        deadline: new Date('2027-01-17T00:00:00Z'),
      },
    ]);
    prismaMock.transaction.findMany.mockResolvedValue([
      {
        id: 'tx-1',
        date: new Date('2026-05-02T12:00:00Z'),
        type: 'EXPENSE',
        amount: new Prisma.Decimal('35000.00'),
        currency: 'IDR',
        baseAmount: new Prisma.Decimal('35000.00'),
        merchant: 'Warteg, Bahari',
        note: 'Makan siang',
        account: { id: 'a1', name: 'GoPay', currency: 'IDR' },
        category: { id: 'c1', name: 'Makan & Minum', color: '#EA580C', icon: 'utensils' },
      },
    ]);

    const csv = await service.exportCsv('user-1', {});
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('"Warteg, Bahari"');
    expect(csv).toContain('35000');

    const pdf = await service.exportPdf('user-1', {});
    expect(Buffer.isBuffer(pdf)).toBe(true);
    expect(pdf.subarray(0, 4).toString('ascii')).toBe('%PDF');
    expect(pdf.length).toBeGreaterThan(5000);
  });
});
