import { Prisma } from '@fintrack/db';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ReportsService } from './reports.service';

describe('ReportsService', () => {
  const prismaMock = {
    user: { findUnique: vi.fn() },
    account: { findMany: vi.fn() },
    category: { findMany: vi.fn() },
    budget: { findMany: vi.fn() },
    bill: { findMany: vi.fn() },
    goal: { findMany: vi.fn() },
    transaction: { findMany: vi.fn(), findFirst: vi.fn() },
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

  it('falls back to last 30 days and includes uncategorized expenses in Pengeluaran Bulanan', async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      fullName: 'Ardent',
      email: 'ardent@financefleur.id',
      avatarUrl: null,
      defaultCurrency: 'IDR',
      createdAt: new Date('2026-12-01T00:00:00Z'),
    });
    prismaMock.account.findMany.mockResolvedValue([
      {
        currency: 'IDR',
        initialBalance: new Prisma.Decimal('1000000.00'),
        currentBalance: new Prisma.Decimal('800000.00'),
        includeInNetWorth: true,
        createdAt: new Date('2026-12-01T00:00:00Z'),
      },
    ]);
    prismaMock.category.findMany.mockResolvedValue([
      { id: 'cat-food', name: 'Makan & Minum', color: '#EA580C', icon: 'utensils' },
    ]);
    // Awal bulan Jan 2027 belum ada transaksi, tapi akhir Des 2026 (dalam 30 hari terakhir) ada pengeluaran
    const nowYear = new Date().getUTCFullYear();
    const nowMonth = new Date().getUTCMonth() + 1;
    const prevMonthDate = new Date(Date.UTC(nowYear, nowMonth - 2, 20, 10, 0, 0));

    prismaMock.transaction.findMany
      .mockResolvedValueOnce([
        {
          type: 'EXPENSE',
          baseAmount: new Prisma.Decimal('150000.00'),
          date: prevMonthDate,
          categoryId: 'cat-food',
        },
        {
          type: 'EXPENSE',
          baseAmount: new Prisma.Decimal('50000.00'),
          date: prevMonthDate,
          categoryId: null,
        },
      ])
      .mockResolvedValueOnce([]);
    prismaMock.transaction.findFirst.mockResolvedValue({ date: prevMonthDate });
    prismaMock.budget.findMany.mockResolvedValue([]);
    prismaMock.bill.findMany.mockResolvedValue([]);

    const dash = await service.getDashboard('user-1', nowMonth, nowYear);
    expect(dash.expenseByCategory.length).toBe(2);
    expect(dash.expenseByCategory[0].name).toBe('Makan & Minum');
    expect(dash.expenseByCategory[0].percentage).toBe(75);
    expect(dash.expenseByCategory[1].name).toBe('Pengeluaran Lainnya');
    expect(dash.expenseByCategory[1].percentage).toBe(25);
  });
});
