import { Injectable } from '@nestjs/common';
import { Prisma } from '@fintrack/db';
import Decimal from 'decimal.js';
import {
  calculateBudgetStatus,
  calculateGoalMonthlySuggestion,
  toFixedMoneyString,
} from '@fintrack/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { BudgetsService } from '../budgets/budgets.service';
import { buildFinanceFleurPdf } from './pdf-statement.builder';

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

    // 12-month inclusive window [month - 11 .. month]
    const trendStart = new Date(Date.UTC(year, month - 12, 1, 0, 0, 0));
    const upcomingEnd = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);

    const [
      user,
      accounts,
      categories,
      trendTxRaw,
      earliestTx,
      recentTransactions,
      rawBudgets,
      upcomingBills,
    ] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: {
          fullName: true,
          email: true,
          avatarUrl: true,
          defaultCurrency: true,
          createdAt: true,
        },
      }),
      this.prisma.account.findMany({
        where: { userId, deletedAt: null, isArchived: false },
        select: {
          currency: true,
          initialBalance: true,
          currentBalance: true,
          includeInNetWorth: true,
          createdAt: true,
        },
      }),
      this.prisma.category.findMany({
        where: { userId, deletedAt: null },
        select: { id: true, name: true, color: true, icon: true },
      }),
      this.prisma.transaction.findMany({
        where: {
          userId,
          deletedAt: null,
          type: { in: ['INCOME', 'EXPENSE'] },
          date: { gte: trendStart, lte: monthEnd },
        },
        select: { type: true, baseAmount: true, date: true, categoryId: true },
      }),
      this.prisma.transaction.findFirst({
        where: { userId, deletedAt: null },
        orderBy: { date: 'asc' },
        select: { date: true },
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
      this.prisma.budget.findMany({
        where: { userId, month, year, deletedAt: null },
        include: {
          category: { select: { id: true, name: true, icon: true, color: true, type: true } },
        },
        orderBy: { createdAt: 'asc' },
      }),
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

    // Determine earliest activity date (install/signup, first wallet/balance entry, or first transaction)
    const candidateDates: Date[] = [];
    if (user?.createdAt) candidateDates.push(user.createdAt);
    for (const acc of accounts) {
      if (acc.createdAt) candidateDates.push(acc.createdAt);
    }
    if (earliestTx?.date) candidateDates.push(earliestTx.date);

    const firstActiveDate =
      candidateDates.length > 0
        ? new Date(Math.min(...candidateDates.map((d) => d.getTime())))
        : new Date();
    const firstActiveYear = firstActiveDate.getUTCFullYear();
    const firstActiveMonth = firstActiveDate.getUTCMonth() + 1;
    const firstMonthStartMs = Date.UTC(firstActiveYear, firstActiveMonth - 1, 1, 0, 0, 0);
    const rawSpanMonths = (year - firstActiveYear) * 12 + (month - firstActiveMonth) + 1;
    const activeMonthsCount = Math.max(1, Math.min(12, rawSpanMonths));
    const firstActiveLabel = `${MONTH_LABELS_ID[firstActiveMonth - 1]} ${firstActiveYear}`;

    // 1. Saldo total per mata uang & saldo total default currency
    const balanceByCurrency: Record<string, Decimal> = {};
    for (const acc of accounts) {
      if (!acc.includeInNetWorth) continue;
      balanceByCurrency[acc.currency] = (balanceByCurrency[acc.currency] ?? new Decimal(0)).plus(
        acc.currentBalance.toString(),
      );
    }
    const totalBalanceDec = balanceByCurrency[defaultCurrency] ?? new Decimal(0);
    const totalBalance = toFixedMoneyString(totalBalanceDec);

    // 2. Single-pass: Arus kas bulan ini, pengeluaran per kategori, & tren 12 bulan
    interface BucketAccum {
      period: string;
      label: string;
      startMs: number;
      endMs: number;
      income: Decimal;
      expense: Decimal;
      initialAdded: Decimal;
    }

    const monthlyBuckets = new Map<string, BucketAccum>();
    for (let i = 11; i >= 0; i -= 1) {
      const startD = new Date(Date.UTC(year, month - 1 - i, 1, 0, 0, 0));
      const y = startD.getUTCFullYear();
      const m = startD.getUTCMonth() + 1;
      const endD = new Date(Date.UTC(y, m, 0, 23, 59, 59, 999));
      const key = `${y}-${String(m).padStart(2, '0')}`;
      monthlyBuckets.set(key, {
        period: key,
        label: `${MONTH_LABELS_ID[m - 1]} ${String(y).slice(-2)}`,
        startMs: startD.getTime(),
        endMs: endD.getTime(),
        income: new Decimal(0),
        expense: new Decimal(0),
        initialAdded: new Decimal(0),
      });
    }

    // 1-Bulan series: 6 × 5-day intervals covering the last 30 days ending today (or monthEnd)
    const refEndMs = Math.min(Date.now(), monthEnd.getTime());
    const refEndDay = new Date(refEndMs);
    const endDayUtcMs = Date.UTC(
      refEndDay.getUTCFullYear(),
      refEndDay.getUTCMonth(),
      refEndDay.getUTCDate(),
      23,
      59,
      59,
      999,
    );
    const DAY_MS = 24 * 60 * 60 * 1000;
    const oneMonthBuckets: BucketAccum[] = [];
    for (let i = 5; i >= 0; i -= 1) {
      const bEndMs = endDayUtcMs - i * 5 * DAY_MS;
      const bStartMs = bEndMs - 5 * DAY_MS + 1;
      const endDt = new Date(bEndMs);
      const startDt = new Date(bStartMs);
      const sDay = startDt.getUTCDate();
      const eDay = endDt.getUTCDate();
      const eMon = MONTH_LABELS_ID[endDt.getUTCMonth()];
      oneMonthBuckets.push({
        period: endDt.toISOString().slice(0, 10),
        label: `${sDay}–${eDay} ${eMon}`,
        startMs: bStartMs,
        endMs: bEndMs,
        income: new Decimal(0),
        expense: new Decimal(0),
        initialAdded: new Decimal(0),
      });
    }

    // Attribute wallet initial balances to the bucket when each wallet was added
    for (const acc of accounts) {
      if (!acc.includeInNetWorth || acc.currency !== defaultCurrency) continue;
      const initDec = new Decimal(acc.initialBalance.toString());
      if (initDec.isZero()) continue;
      const accMs = acc.createdAt.getTime();
      const key = `${acc.createdAt.getUTCFullYear()}-${String(acc.createdAt.getUTCMonth() + 1).padStart(2, '0')}`;
      const mb = monthlyBuckets.get(key);
      if (mb) mb.initialAdded = mb.initialAdded.plus(initDec);

      for (const ob of oneMonthBuckets) {
        if (accMs >= ob.startMs && accMs <= ob.endMs) {
          ob.initialAdded = ob.initialAdded.plus(initDec);
          break;
        }
      }
    }

    const UNCATEGORIZED_KEY = '__UNCATEGORIZED__';
    let incomeDec = new Decimal(0);
    let expenseDec = new Decimal(0);
    let expenseLast30DaysDec = new Decimal(0);
    const spentByCatDec = new Map<string, Decimal>();
    const spentByCatLast30Days = new Map<string, Decimal>();
    const spentByMonthByCat = new Map<string, Map<string, Decimal>>();
    const monthStartMs = monthStart.getTime();
    const monthEndMs = monthEnd.getTime();
    const last30StartMs = endDayUtcMs - 30 * DAY_MS + 1;

    for (const tx of trendTxRaw) {
      const val = new Decimal(tx.baseAmount.toString());
      const txMs = tx.date.getTime();
      const catKey = tx.categoryId ?? UNCATEGORIZED_KEY;

      if (txMs >= monthStartMs && txMs <= monthEndMs) {
        if (tx.type === 'INCOME') {
          incomeDec = incomeDec.plus(val);
        } else if (tx.type === 'EXPENSE') {
          expenseDec = expenseDec.plus(val);
          spentByCatDec.set(catKey, (spentByCatDec.get(catKey) ?? new Decimal(0)).plus(val));
        }
      }

      if (tx.type === 'EXPENSE' && txMs >= last30StartMs && txMs <= monthEndMs) {
        expenseLast30DaysDec = expenseLast30DaysDec.plus(val);
        spentByCatLast30Days.set(
          catKey,
          (spentByCatLast30Days.get(catKey) ?? new Decimal(0)).plus(val),
        );
      }

      const key = `${tx.date.getUTCFullYear()}-${String(tx.date.getUTCMonth() + 1).padStart(2, '0')}`;
      const bucket = monthlyBuckets.get(key);
      if (bucket) {
        if (tx.type === 'INCOME') bucket.income = bucket.income.plus(val);
        if (tx.type === 'EXPENSE') {
          bucket.expense = bucket.expense.plus(val);
          let monthCatMap = spentByMonthByCat.get(key);
          if (!monthCatMap) {
            monthCatMap = new Map<string, Decimal>();
            spentByMonthByCat.set(key, monthCatMap);
          }
          monthCatMap.set(catKey, (monthCatMap.get(catKey) ?? new Decimal(0)).plus(val));
        }
      }

      for (const ob of oneMonthBuckets) {
        if (txMs >= ob.startMs && txMs <= ob.endMs) {
          if (tx.type === 'INCOME') ob.income = ob.income.plus(val);
          if (tx.type === 'EXPENSE') ob.expense = ob.expense.plus(val);
          break;
        }
      }
    }

    const buildSeriesWithBalance = (buckets: BucketAccum[], cutoffMs: number) => {
      const balances: Decimal[] = new Array(buckets.length).fill(new Decimal(0));
      if (buckets.length > 0) {
        balances[buckets.length - 1] = totalBalanceDec;
        for (let i = buckets.length - 1; i >= 1; i -= 1) {
          const netChange = buckets[i].income
            .minus(buckets[i].expense)
            .plus(buckets[i].initialAdded);
          balances[i - 1] = Decimal.max(new Decimal(0), balances[i].minus(netChange));
        }
        for (let i = 0; i < buckets.length; i += 1) {
          if (buckets[i].endMs < cutoffMs) {
            balances[i] = new Decimal(0);
          }
        }
      }
      return buckets.map((b, idx) => ({
        period: b.period,
        label: b.label,
        income: toFixedMoneyString(b.income),
        expense: toFixedMoneyString(b.expense),
        initialAdded: toFixedMoneyString(b.initialAdded),
        net: toFixedMoneyString(b.income.minus(b.expense)),
        balance: toFixedMoneyString(balances[idx]),
      }));
    };

    const twelveMonthTrend = buildSeriesWithBalance(
      Array.from(monthlyBuckets.values()),
      firstMonthStartMs,
    );
    const sixMonthTrend = twelveMonthTrend.slice(-6);
    const oneMonthTrend = buildSeriesWithBalance(
      oneMonthBuckets,
      firstActiveDate.getTime() - DAY_MS,
    );

    const netDec = incomeDec.minus(expenseDec);
    const savingsRate = incomeDec.isZero()
      ? 0
      : netDec
          .dividedBy(incomeDec)
          .times(100)
          .toDecimalPlaces(1, Decimal.ROUND_HALF_UP)
          .toNumber();

    // 3. Pengeluaran per kategori (terurut menurun)
    // Prioritas: Bulan ini -> 30 Hari Terakhir (saat baru masuk awal bulan) -> Bulan aktif terakhir
    const catMap = new Map(categories.map((c) => [c.id, c]));
    let activeSpentMap = spentByCatDec;
    let activeTotalExpense = expenseDec;
    let expensePeriodLabel = `${MONTH_LABELS_ID[month - 1]} ${year}`;

    if (activeSpentMap.size === 0 && spentByCatLast30Days.size > 0) {
      activeSpentMap = spentByCatLast30Days;
      activeTotalExpense = expenseLast30DaysDec;
      expensePeriodLabel = '30 Hari Terakhir';
    } else if (activeSpentMap.size === 0) {
      const orderedBuckets = Array.from(monthlyBuckets.values()).reverse();
      for (const b of orderedBuckets) {
        const mMap = spentByMonthByCat.get(b.period);
        if (mMap && mMap.size > 0 && b.expense.greaterThan(0)) {
          activeSpentMap = mMap;
          activeTotalExpense = b.expense;
          expensePeriodLabel = b.label;
          break;
        }
      }
    }

    const expenseByCategory = Array.from(activeSpentMap.entries())
      .sort((a, b) => b[1].comparedTo(a[1]))
      .map(([catKey, amountDec]) => {
        const isUncategorized = catKey === UNCATEGORIZED_KEY;
        const cat = isUncategorized ? undefined : catMap.get(catKey);
        const percentage = activeTotalExpense.isZero()
          ? 0
          : amountDec
              .dividedBy(activeTotalExpense)
              .times(100)
              .toDecimalPlaces(1, Decimal.ROUND_HALF_UP)
              .toNumber();
        return {
          categoryId: isUncategorized ? null : catKey,
          name: cat?.name ?? 'Pengeluaran Lainnya',
          color: cat?.color ?? '#64748B',
          icon: cat?.icon ?? 'tag',
          amount: toFixedMoneyString(amountDec),
          percentage,
        };
      });

    // 4. Status anggaran bulan ini (tanpa query DB tambahan)
    const budgets = rawBudgets.map((b) => {
      const spent = toFixedMoneyString(spentByCatDec.get(b.categoryId) ?? new Decimal(0));
      const status = calculateBudgetStatus(spent, b.limitAmount.toString());
      return {
        id: b.id,
        categoryId: b.categoryId,
        category: b.category,
        month: b.month,
        year: b.year,
        currency: b.currency,
        rolloverUnused: b.rolloverUnused,
        alertAt80Sent: b.alertAt80Sent,
        alertAt100Sent: b.alertAt100Sent,
        ...status,
      };
    });

    return {
      period: { month, year },
      historyMeta: {
        firstActiveDate: firstActiveDate.toISOString(),
        firstActiveLabel,
        activeMonthsCount,
      },
      user: user
        ? {
            fullName: user.fullName,
            email: user.email,
            avatarUrl: user.avatarUrl,
          }
        : undefined,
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
      expensePeriodLabel,
      oneMonthTrend,
      sixMonthTrend,
      twelveMonthTrend,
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
    const [user, accounts, goals, report] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { fullName: true, email: true, defaultCurrency: true },
      }),
      this.prisma.account.findMany({
        where: { userId, deletedAt: null, isArchived: false },
        select: {
          name: true,
          type: true,
          institutionName: true,
          currency: true,
          currentBalance: true,
        },
        orderBy: { currentBalance: 'desc' },
      }),
      this.prisma.goal.findMany({
        where: { userId, deletedAt: null, status: { in: ['ACTIVE', 'COMPLETED'] } },
        select: {
          name: true,
          targetAmount: true,
          currentAmount: true,
          currency: true,
          deadline: true,
        },
        orderBy: [{ status: 'asc' }, { deadline: 'asc' }],
        take: 4,
      }),
      this.getCashflowReport(userId, filter),
    ]);

    const currency = user?.defaultCurrency ?? 'IDR';
    const totalBalanceDec = accounts.reduce(
      (sum, acc) => sum.plus(new Decimal(acc.currentBalance.toString())),
      new Decimal(0),
    );
    const incomeDec = new Decimal(report.summary.income);
    const netDec = new Decimal(report.summary.net);
    const savingsRate = incomeDec.isZero()
      ? 0
      : netDec
          .dividedBy(incomeDec)
          .times(100)
          .toDecimalPlaces(1, Decimal.ROUND_HALF_UP)
          .toNumber();

    const incomeCount = report.transactions.filter((t) => t.type === 'INCOME').length;
    const expenseCount = report.transactions.filter((t) => t.type === 'EXPENSE').length;

    const periodLabel =
      filter.startDate || filter.endDate
        ? `${filter.startDate?.toISOString().slice(0, 10) ?? 'Awal'} s/d ${filter.endDate?.toISOString().slice(0, 10) ?? 'Sekarang'}`
        : 'Semua Periode';

    return buildFinanceFleurPdf({
      userName: user?.fullName ?? 'Pengguna Finance Fleur',
      userEmail: user?.email ?? '-',
      currency,
      periodLabel,
      generatedAt: new Date(),
      totalBalance: toFixedMoneyString(totalBalanceDec),
      summary: {
        ...report.summary,
        savingsRate,
        incomeCount,
        expenseCount,
      },
      accounts: accounts.map((a) => ({
        name: a.name,
        type: a.type,
        institutionName: a.institutionName,
        currency: a.currency,
        currentBalance: a.currentBalance.toString(),
      })),
      breakdown: report.breakdown,
      goals: goals.map((g) => {
        const suggestion = calculateGoalMonthlySuggestion(
          g.targetAmount.toString(),
          g.currentAmount.toString(),
          g.deadline,
        );
        return {
          name: g.name,
          currentAmount: g.currentAmount.toString(),
          targetAmount: g.targetAmount.toString(),
          currency: g.currency,
          progressPercentage: suggestion.progressPercentage,
          deadline: g.deadline,
        };
      }),
      transactions: report.transactions.map((t) => ({
        date: t.date,
        type: t.type,
        amount: t.amount,
        currency: t.currency,
        merchant: t.merchant,
        note: t.note,
        accountName: t.accountName,
        categoryName: t.categoryName,
      })),
    });
  }
}
