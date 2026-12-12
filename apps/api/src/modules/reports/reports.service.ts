import { Injectable } from '@nestjs/common';
import { Prisma } from '@fintrack/db';
import Decimal from 'decimal.js';
import PDFDocument from 'pdfkit';
import { formatCurrency, toFixedMoneyString } from '@fintrack/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { BudgetsService } from '../budgets/budgets.service';

export interface ReportFilter {
  startDate?: Date;
  endDate?: Date;
  accountId?: string;
  categoryId?: string;
}

const MONTH_LABELS_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly budgetsService: BudgetsService,
  ) {}

  async getDashboard(userId: string, month: number, year: number) {
    const monthStart = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0));
    const monthEnd = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));

    const trendStart = new Date(Date.UTC(year, month - 6, 1, 0, 0, 0));
    const upcomingEnd = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);

    const [
      user,
      accounts,
      monthTotals,
      expenseByCategoryRaw,
      trendTxRaw,
      recentTransactions,
      budgets,
      upcomingBills,
    ] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { defaultCurrency: true },
      }),
      this.prisma.account.findMany({
        where: { userId, deletedAt: null, isArchived: false },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.transaction.groupBy({
        by: ['type'],
        where: {
          userId,
          deletedAt: null,
          type: { in: ['INCOME', 'EXPENSE'] },
          date: { gte: monthStart, lte: monthEnd },
        },
        _sum: { baseAmount: true },
      }),
      this.prisma.transaction.groupBy({
        by: ['categoryId'],
        where: {
          userId,
          deletedAt: null,
          type: 'EXPENSE',
          date: { gte: monthStart, lte: monthEnd },
          categoryId: { not: null },
        },
        _sum: { baseAmount: true },
        orderBy: { _sum: { baseAmount: 'desc' } },
      }),
      this.prisma.transaction.findMany({
        where: {
          userId,
          deletedAt: null,
          type: { in: ['INCOME', 'EXPENSE'] },
          date: { gte: trendStart, lte: monthEnd },
        },
        select: { type: true, baseAmount: true, date: true },
      }),
      this.prisma.transaction.findMany({
        where: { userId, deletedAt: null },
        include: {
          account: { select: { id: true, name: true, color: true, icon: true } },
          category: { select: { id: true, name: true, color: true, icon: true } },
        },
        orderBy: { date: 'desc' },
        take: 10,
      }),
      this.budgetsService.findForPeriod(userId, month, year),
      this.prisma.bill.findMany({
        where: {
          userId,
          deletedAt: null,
          status: 'UPCOMING',
          dueDate: { lte: upcomingEnd },
        },
        orderBy: { dueDate: 'asc' },
        take: 5,
      }),
    ]);

    const defaultCurrency = user?.defaultCurrency ?? 'IDR';

    // 1. Saldo total per mata uang & saldo total default currency
    const balanceByCurrency: Record<string, Decimal> = {};
    for (const acc of accounts) {
      if (!acc.includeInNetWorth) continue;
      balanceByCurrency[acc.currency] = (balanceByCurrency[acc.currency] ?? new Decimal(0)).plus(
        acc.currentBalance.toString(),
      );
    }
    const totalBalance = toFixedMoneyString(balanceByCurrency[defaultCurrency] ?? new Decimal(0));

    // 2. Arus kas bulan ini
    let incomeDec = new Decimal(0);
    let expenseDec = new Decimal(0);
    for (const row of monthTotals) {
      if (row.type === 'INCOME') incomeDec = new Decimal(row._sum.baseAmount?.toString() ?? '0');
      if (row.type === 'EXPENSE') expenseDec = new Decimal(row._sum.baseAmount?.toString() ?? '0');
    }
    const netDec = incomeDec.minus(expenseDec);
    const savingsRate = incomeDec.isZero()
      ? 0
      : netDec.dividedBy(incomeDec).times(100).toDecimalPlaces(1, Decimal.ROUND_HALF_UP).toNumber();

    // 3. Pengeluaran per kategori (Pie/Donut chart)
    const categoryIds = expenseByCategoryRaw
      .map((r) => r.categoryId)
      .filter((id): id is string => Boolean(id));
    const categories = categoryIds.length
      ? await this.prisma.category.findMany({
          where: { id: { in: categoryIds } },
          select: { id: true, name: true, color: true, icon: true },
        })
      : [];
    const catMap = new Map(categories.map((c) => [c.id, c]));

    const expenseByCategory = expenseByCategoryRaw.map((row) => {
      const cat = row.categoryId ? catMap.get(row.categoryId) : undefined;
      const amountDec = new Decimal(row._sum.baseAmount?.toString() ?? '0');
      const percentage = expenseDec.isZero()
        ? 0
        : amountDec
            .dividedBy(expenseDec)
            .times(100)
            .toDecimalPlaces(1, Decimal.ROUND_HALF_UP)
            .toNumber();
      return {
        categoryId: row.categoryId,
        name: cat?.name ?? 'Tanpa Kategori',
        color: cat?.color ?? '#64748B',
        icon: cat?.icon ?? 'tag',
        amount: toFixedMoneyString(amountDec),
        percentage,
      };
    });

    // 4. Tren 6 bulan terakhir (Line/Bar chart)
    const trendBuckets = new Map<string, { label: string; income: Decimal; expense: Decimal }>();
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(Date.UTC(year, month - 1 - i, 1));
      const y = d.getUTCFullYear();
      const m = d.getUTCMonth() + 1;
      const key = `${y}-${String(m).padStart(2, '0')}`;
      trendBuckets.set(key, {
        label: `${MONTH_LABELS_ID[m - 1]} ${y}`,
        income: new Decimal(0),
        expense: new Decimal(0),
      });
    }
    for (const tx of trendTxRaw) {
      const key = `${tx.date.getUTCFullYear()}-${String(tx.date.getUTCMonth() + 1).padStart(2, '0')}`;
      const bucket = trendBuckets.get(key);
      if (!bucket) continue;
      if (tx.type === 'INCOME') bucket.income = bucket.income.plus(tx.baseAmount.toString());
      if (tx.type === 'EXPENSE') bucket.expense = bucket.expense.plus(tx.baseAmount.toString());
    }

    const sixMonthTrend = Array.from(trendBuckets.entries()).map(([period, data]) => ({
      period,
      label: data.label,
      income: toFixedMoneyString(data.income),
      expense: toFixedMoneyString(data.expense),
      net: toFixedMoneyString(data.income.minus(data.expense)),
    }));

    return {
      period: { month, year },
      currency: defaultCurrency,
      totalBalance,
      totalsByCurrency: Object.fromEntries(
        Object.entries(balanceByCurrency).map(([k, v]) => [k, toFixedMoneyString(v)]),
      ),
      cashflow: {
        income: toFixedMoneyString(incomeDec),
        expense: toFixedMoneyString(expenseDec),
        net: toFixedMoneyString(netDec),
        savingsRate,
      },
      expenseByCategory,
      sixMonthTrend,
      budgets,
      recentTransactions: recentTransactions.map((t) => ({
        id: t.id,
        type: t.type,
        amount: t.amount.toString(),
        currency: t.currency,
        date: t.date,
        merchant: t.merchant,
        note: t.note,
        account: t.account,
        category: t.category,
      })),
      upcomingBills: upcomingBills.map((b) => ({
        id: b.id,
        name: b.name,
        amount: b.amount.toString(),
        currency: b.currency,
        dueDate: b.dueDate,
        status: b.status,
      })),
    };
  }

  async getCashflowReport(userId: string, filter: ReportFilter) {
    const where: Prisma.TransactionWhereInput = {
      userId,
      deletedAt: null,
      type: { in: ['INCOME', 'EXPENSE'] },
      ...(filter.accountId ? { accountId: filter.accountId } : {}),
      ...(filter.categoryId ? { categoryId: filter.categoryId } : {}),
      ...(filter.startDate || filter.endDate
        ? {
            date: {
              ...(filter.startDate ? { gte: filter.startDate } : {}),
              ...(filter.endDate ? { lte: filter.endDate } : {}),
            },
          }
        : {}),
    };

    const transactions = await this.prisma.transaction.findMany({
      where,
      include: {
        account: { select: { id: true, name: true, currency: true } },
        category: { select: { id: true, name: true, color: true, icon: true } },
      },
      orderBy: { date: 'desc' },
    });

    let income = new Decimal(0);
    let expense = new Decimal(0);
    const byCategory = new Map<string, { name: string; type: string; total: Decimal; count: number }>();

    for (const tx of transactions) {
      const val = new Decimal(tx.baseAmount.toString());
      if (tx.type === 'INCOME') income = income.plus(val);
      if (tx.type === 'EXPENSE') expense = expense.plus(val);
      const key = `${tx.type}:${tx.category?.name ?? 'Tanpa Kategori'}`;
      const cur = byCategory.get(key) ?? {
        name: tx.category?.name ?? 'Tanpa Kategori',
        type: tx.type,
        total: new Decimal(0),
        count: 0,
      };
      cur.total = cur.total.plus(val);
      cur.count += 1;
      byCategory.set(key, cur);
    }

    return {
      summary: {
        income: toFixedMoneyString(income),
        expense: toFixedMoneyString(expense),
        net: toFixedMoneyString(income.minus(expense)),
        transactionCount: transactions.length,
      },
      breakdown: Array.from(byCategory.values())
        .sort((a, b) => b.total.comparedTo(a.total))
        .map((item) => ({
          name: item.name,
          type: item.type,
          total: toFixedMoneyString(item.total),
          count: item.count,
        })),
      transactions: transactions.map((t) => ({
        id: t.id,
        date: t.date,
        type: t.type,
        amount: t.amount.toString(),
        currency: t.currency,
        baseAmount: t.baseAmount.toString(),
        merchant: t.merchant,
        note: t.note,
        accountName: t.account.name,
        categoryName: t.category?.name ?? '-',
      })),
    };
  }

  async exportCsv(userId: string, filter: ReportFilter): Promise<string> {
    const report = await this.getCashflowReport(userId, filter);
    const header = ['Tanggal', 'Tipe', 'Dompet', 'Kategori', 'Merchant', 'Nominal', 'Mata Uang', 'Catatan'];

    const escapeCsv = (val: string | null | undefined): string => {
      const str = val ?? '';
      if (/[",\r\n]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const lines = [header.join(',')];
    for (const tx of report.transactions) {
      lines.push(
        [
          tx.date.toISOString().slice(0, 10),
          tx.type,
          tx.accountName,
          tx.categoryName,
          tx.merchant ?? '',
          tx.amount,
          tx.currency,
          tx.note ?? '',
        ]
          .map(escapeCsv)
          .join(','),
      );
    }

    // UTF-8 BOM agar Microsoft Excel di Windows membaca karakter dengan benar
    return `\uFEFF${lines.join('\r\n')}`;
  }

  async exportPdf(userId: string, filter: ReportFilter): Promise<Buffer> {
    const [user, report] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { fullName: true, defaultCurrency: true },
      }),
      this.getCashflowReport(userId, filter),
    ]);

    const currency = user?.defaultCurrency ?? 'IDR';

    return new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({ margin: 48, size: 'A4' });
      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      doc.fontSize(20).fillColor('#0F766E').text('FinTrack Assistant — Laporan Keuangan');
      doc
        .fontSize(10)
        .fillColor('#475569')
        .text(`Pengguna: ${user?.fullName ?? 'Pengguna FinTrack'}`)
        .text(`Dibuat pada: ${new Date().toISOString().slice(0, 10)}`);

      if (filter.startDate || filter.endDate) {
        doc.text(
          `Periode: ${filter.startDate?.toISOString().slice(0, 10) ?? 'Awal'} s/d ${filter.endDate?.toISOString().slice(0, 10) ?? 'Sekarang'}`,
        );
      }

      doc.moveDown(1);
      doc.fontSize(13).fillColor('#0F172A').text('Ringkasan Arus Kas', { underline: true });
      doc.moveDown(0.4);
      doc.fontSize(11).fillColor('#16A34A').text(`Total Pemasukan : ${formatCurrency(report.summary.income, currency)}`);
      doc.fillColor('#DC2626').text(`Total Pengeluaran : ${formatCurrency(report.summary.expense, currency)}`);
      doc.fillColor('#0F172A').text(`Arus Kas Bersih : ${formatCurrency(report.summary.net, currency)}`);
      doc.text(`Jumlah Transaksi : ${report.summary.transactionCount}`);

      doc.moveDown(1);
      doc.fontSize(13).text('Ringkasan per Kategori', { underline: true });
      doc.moveDown(0.4);
      doc.fontSize(10);
      if (report.breakdown.length === 0) {
        doc.fillColor('#64748B').text('Belum ada transaksi pada periode ini.');
      } else {
        for (const row of report.breakdown) {
          doc
            .fillColor('#0F172A')
            .text(
              `• [${row.type}] ${row.name} (${row.count}x): ${formatCurrency(row.total, currency)}`,
            );
        }
      }

      doc.moveDown(1);
      doc.fontSize(13).fillColor('#0F172A').text('Daftar Transaksi (Maks. 50 Terbaru)', { underline: true });
      doc.moveDown(0.4);
      doc.fontSize(9);
      for (const tx of report.transactions.slice(0, 50)) {
        const line = `${tx.date.toISOString().slice(0, 10)} | ${tx.type.padEnd(7)} | ${tx.categoryName} | ${tx.merchant ?? tx.note ?? '-'} | ${formatCurrency(tx.amount, tx.currency)}`;
        doc.fillColor('#1E293B').text(line);
      }

      doc.end();
    });
  }
}
