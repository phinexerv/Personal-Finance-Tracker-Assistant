import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { Prisma } from '@fintrack/db';
import bcrypt from 'bcryptjs';
import {
  toFixedMoneyString,
  type ImportUserDataInput,
  type UpdateSettingsInput,
} from '@fintrack/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { StorageService } from '../../storage/storage.service';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
  ) {}

  async getSettings(userId: string) {
    return this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        fullName: true,
        avatarUrl: true,
        emailVerifiedAt: true,
        defaultCurrency: true,
        locale: true,
        timezone: true,
        theme: true,
        budgetCycleStartDay: true,
        notifyBudgetAlerts: true,
        notifyBillReminders: true,
        notifyAiInsights: true,
        createdAt: true,
      },
    });
  }

  async updateSettings(userId: string, input: UpdateSettingsInput) {
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: input,
      select: {
        id: true,
        email: true,
        fullName: true,
        avatarUrl: true,
        emailVerifiedAt: true,
        defaultCurrency: true,
        locale: true,
        timezone: true,
        theme: true,
        budgetCycleStartDay: true,
        notifyBudgetAlerts: true,
        notifyBillReminders: true,
        notifyAiInsights: true,
      },
    });

    await this.audit.log({
      userId,
      action: 'SETTINGS_UPDATED',
      entityType: 'user',
      entityId: userId,
    });

    return updated;
  }

  /**
   * Ekspor penuh seluruh data keuangan pengguna (Dompet, Kategori, Tag, Transaksi, Transfer,
   * Anggaran, Target Tabungan, Tagihan/Langganan, Aturan Berulang, & Travel Budget) dalam JSON v2.0
   * agar mudah dipindahkan ke akun Finance Fleur lainnya.
   */
  async exportUserData(userId: string) {
    const [
      profile,
      accounts,
      categories,
      tags,
      transactions,
      transfers,
      budgets,
      goals,
      bills,
      recurringRules,
      travelTrips,
    ] = await Promise.all([
      this.getSettings(userId),
      this.prisma.account.findMany({ where: { userId, deletedAt: null } }),
      this.prisma.category.findMany({ where: { userId, deletedAt: null } }),
      this.prisma.tag.findMany({ where: { userId } }),
      this.prisma.transaction.findMany({
        where: { userId, deletedAt: null },
        include: { tags: { select: { tagId: true } } },
        orderBy: { date: 'desc' },
      }),
      this.prisma.transfer.findMany({ where: { userId, deletedAt: null } }),
      this.prisma.budget.findMany({ where: { userId, deletedAt: null } }),
      this.prisma.goal.findMany({
        where: { userId, deletedAt: null },
        include: { contributions: true },
      }),
      this.prisma.bill.findMany({ where: { userId, deletedAt: null } }),
      this.prisma.recurringRule.findMany({ where: { userId, deletedAt: null } }),
      this.prisma.travelTrip.findMany({
        where: { userId, deletedAt: null },
        include: {
          itinerary: true,
          expenses: true,
          settlements: true,
        },
      }),
    ]);

    await this.audit.log({
      userId,
      action: 'UU_PDP_DATA_EXPORTED',
      entityType: 'user',
      entityId: userId,
    });

    return {
      exportedAt: new Date().toISOString(),
      schemaVersion: '2.0',
      appName: 'Finance Fleur',
      profile,
      accounts,
      categories,
      tags,
      transactions,
      transfers,
      budgets,
      goals,
      bills,
      recurringRules,
      travelTrips,
    };
  }

  /**
   * Impor / pulihkan seluruh data keuangan dari file backup JSON ke akun saat ini.
   * Semua UUID di-remap otomatis sehingga aman memindahkan data antar akun pada database yang sama.
   */
  async importUserData(userId: string, input: ImportUserDataInput) {
    const { mode, restorePreferences, backup } = input;

    const restored = await this.prisma.$transaction(
      async (tx) => {
        if (mode === 'REPLACE') {
          await tx.travelSettlement.deleteMany({ where: { userId } });
          await tx.travelExpense.deleteMany({ where: { userId } });
          await tx.travelItineraryItem.deleteMany({ where: { userId } });
          await tx.travelTrip.deleteMany({ where: { userId } });
          await tx.emailParsedTransaction.deleteMany({ where: { userId } });
          await tx.transactionTag.deleteMany({ where: { transaction: { userId } } });
          await tx.transaction.deleteMany({ where: { userId } });
          await tx.transfer.deleteMany({ where: { userId } });
          await tx.budget.deleteMany({ where: { userId } });
          await tx.goalContribution.deleteMany({ where: { userId } });
          await tx.goal.deleteMany({ where: { userId } });
          await tx.bill.deleteMany({ where: { userId } });
          await tx.recurringRule.deleteMany({ where: { userId } });
          await tx.tag.deleteMany({ where: { userId } });
          await tx.category.updateMany({ where: { userId }, data: { parentId: null } });
          await tx.category.deleteMany({ where: { userId } });
          await tx.account.deleteMany({ where: { userId } });
        }

        const existingAccounts =
          mode === 'MERGE'
            ? await tx.account.findMany({ where: { userId, deletedAt: null } })
            : [];
        const existingCategories =
          mode === 'MERGE'
            ? await tx.category.findMany({ where: { userId, deletedAt: null } })
            : [];
        const existingTags =
          mode === 'MERGE' ? await tx.tag.findMany({ where: { userId } }) : [];

        // 1. Accounts (Dompet)
        const accountIdMap = new Map<string, string>();
        let accountsCount = 0;
        for (const acc of backup.accounts) {
          const matched = existingAccounts.find(
            (e) =>
              e.name.toLowerCase() === acc.name.toLowerCase() && e.type === acc.type,
          );
          if (matched) {
            accountIdMap.set(acc.id, matched.id);
            continue;
          }
          const created = await tx.account.create({
            data: {
              userId,
              name: acc.name,
              type: acc.type,
              currency: acc.currency,
              initialBalance: toFixedMoneyString(acc.initialBalance),
              currentBalance: toFixedMoneyString(acc.currentBalance),
              institutionName: acc.institutionName ?? null,
              color: acc.color,
              icon: acc.icon,
              includeInNetWorth: acc.includeInNetWorth,
              isArchived: acc.isArchived,
            },
          });
          accountIdMap.set(acc.id, created.id);
          accountsCount += 1;
        }

        // 2. Categories (2-pass untuk hierarki parentId)
        const categoryIdMap = new Map<string, string>();
        let categoriesCount = 0;
        for (const cat of backup.categories) {
          const matched = existingCategories.find(
            (e) =>
              e.name.toLowerCase() === cat.name.toLowerCase() && e.type === cat.type,
          );
          if (matched) {
            categoryIdMap.set(cat.id, matched.id);
            continue;
          }
          const created = await tx.category.create({
            data: {
              userId,
              parentId: null,
              name: cat.name,
              type: cat.type,
              icon: cat.icon,
              color: cat.color,
              isSystem: cat.isSystem,
              sortOrder: cat.sortOrder,
            },
          });
          categoryIdMap.set(cat.id, created.id);
          categoriesCount += 1;
        }
        for (const cat of backup.categories) {
          if (!cat.parentId) continue;
          const newId = categoryIdMap.get(cat.id);
          const newParentId = categoryIdMap.get(cat.parentId);
          if (newId && newParentId && newId !== newParentId) {
            await tx.category.update({
              where: { id: newId },
              data: { parentId: newParentId },
            });
          }
        }

        // 3. Tags
        const tagIdMap = new Map<string, string>();
        let tagsCount = 0;
        for (const tag of backup.tags) {
          const matched = existingTags.find(
            (e) => e.name.toLowerCase() === tag.name.toLowerCase(),
          );
          if (matched) {
            tagIdMap.set(tag.id, matched.id);
            continue;
          }
          const created = await tx.tag.create({
            data: { userId, name: tag.name, color: tag.color },
          });
          tagIdMap.set(tag.id, created.id);
          tagsCount += 1;
        }

        // 4. Transfers
        const transferIdMap = new Map<string, string>();
        let transfersCount = 0;
        for (const tr of backup.transfers) {
          const fromId = accountIdMap.get(tr.fromAccountId);
          const toId = accountIdMap.get(tr.toAccountId);
          if (!fromId || !toId) continue;
          const created = await tx.transfer.create({
            data: {
              userId,
              fromAccountId: fromId,
              toAccountId: toId,
              amount: toFixedMoneyString(tr.amount),
              feeAmount: toFixedMoneyString(tr.feeAmount),
              fromCurrency: tr.fromCurrency,
              toCurrency: tr.toCurrency,
              exchangeRate: tr.exchangeRate,
              targetAmount: toFixedMoneyString(tr.targetAmount),
              date: new Date(tr.date),
              note: tr.note ?? null,
            },
          });
          transferIdMap.set(tr.id, created.id);
          transfersCount += 1;
        }

        // 5. Recurring Rules
        const recurringIdMap = new Map<string, string>();
        let recurringCount = 0;
        for (const rule of backup.recurringRules) {
          const accId = accountIdMap.get(rule.accountId);
          if (!accId) continue;
          const created = await tx.recurringRule.create({
            data: {
              userId,
              accountId: accId,
              categoryId: rule.categoryId ? (categoryIdMap.get(rule.categoryId) ?? null) : null,
              type: rule.type,
              amount: toFixedMoneyString(rule.amount),
              currency: rule.currency,
              merchant: rule.merchant ?? null,
              note: rule.note ?? null,
              frequency: rule.frequency,
              interval: rule.interval,
              dayOfMonth: rule.dayOfMonth ?? null,
              startDate: new Date(rule.startDate),
              endDate: rule.endDate ? new Date(rule.endDate) : null,
              nextRunAt: new Date(rule.nextRunAt),
              lastRunAt: rule.lastRunAt ? new Date(rule.lastRunAt) : null,
              autoCreate: rule.autoCreate,
              isActive: rule.isActive,
            },
          });
          recurringIdMap.set(rule.id, created.id);
          recurringCount += 1;
        }

        // 6. Bills & Subscriptions
        const billIdMap = new Map<string, string>();
        let billsCount = 0;
        for (const b of backup.bills) {
          const created = await tx.bill.create({
            data: {
              userId,
              accountId: b.accountId ? (accountIdMap.get(b.accountId) ?? null) : null,
              categoryId: b.categoryId ? (categoryIdMap.get(b.categoryId) ?? null) : null,
              name: b.name,
              amount: toFixedMoneyString(b.amount),
              currency: b.currency,
              dueDate: new Date(b.dueDate),
              isRecurring: b.isRecurring,
              frequency: b.frequency ?? null,
              reminderDaysBefore: b.reminderDaysBefore,
              status: b.status,
              paidAt: b.paidAt ? new Date(b.paidAt) : null,
              note: b.note ?? null,
            },
          });
          billIdMap.set(b.id, created.id);
          billsCount += 1;
        }

        // 7. Transactions + TransactionTag
        const txIdMap = new Map<string, string>();
        let transactionsCount = 0;
        for (const t of backup.transactions) {
          const accId = accountIdMap.get(t.accountId);
          if (!accId) continue;
          const mappedTags = (t.tags ?? [])
            .map((tg) => tagIdMap.get(tg.tagId))
            .filter((id): id is string => Boolean(id));

          const created = await tx.transaction.create({
            data: {
              userId,
              accountId: accId,
              categoryId: t.categoryId ? (categoryIdMap.get(t.categoryId) ?? null) : null,
              transferId: t.transferId ? (transferIdMap.get(t.transferId) ?? null) : null,
              recurringRuleId: t.recurringRuleId
                ? (recurringIdMap.get(t.recurringRuleId) ?? null)
                : null,
              billId: t.billId ? (billIdMap.get(t.billId) ?? null) : null,
              type: t.type,
              amount: toFixedMoneyString(t.amount),
              currency: t.currency,
              exchangeRate: t.exchangeRate,
              baseAmount: toFixedMoneyString(t.baseAmount),
              date: new Date(t.date),
              merchant: t.merchant ?? null,
              note: t.note ?? null,
              source: t.source,
              dedupeHash: t.dedupeHash ?? null,
              ...(mappedTags.length > 0
                ? { tags: { createMany: { data: mappedTags.map((tagId) => ({ tagId })) } } }
                : {}),
            },
          });
          txIdMap.set(t.id, created.id);
          transactionsCount += 1;
        }

        // 8. Budgets (upsert aman untuk mode MERGE maupun REPLACE)
        let budgetsCount = 0;
        for (const bg of backup.budgets) {
          const catId = categoryIdMap.get(bg.categoryId);
          if (!catId) continue;
          await tx.budget.upsert({
            where: {
              userId_categoryId_month_year: {
                userId,
                categoryId: catId,
                month: bg.month,
                year: bg.year,
              },
            },
            create: {
              userId,
              categoryId: catId,
              month: bg.month,
              year: bg.year,
              limitAmount: toFixedMoneyString(bg.limitAmount),
              currency: bg.currency,
              alertAt80Sent: bg.alertAt80Sent,
              alertAt100Sent: bg.alertAt100Sent,
              rolloverUnused: bg.rolloverUnused,
            },
            update: {
              limitAmount: toFixedMoneyString(bg.limitAmount),
              currency: bg.currency,
              rolloverUnused: bg.rolloverUnused,
              deletedAt: null,
            },
          });
          budgetsCount += 1;
        }

        // 9. Goals & Contributions
        let goalsCount = 0;
        for (const g of backup.goals) {
          const createdGoal = await tx.goal.create({
            data: {
              userId,
              linkedAccountId: g.linkedAccountId
                ? (accountIdMap.get(g.linkedAccountId) ?? null)
                : null,
              name: g.name,
              targetAmount: toFixedMoneyString(g.targetAmount),
              currentAmount: toFixedMoneyString(g.currentAmount),
              currency: g.currency,
              deadline: g.deadline ? new Date(g.deadline) : null,
              status: g.status,
              icon: g.icon,
              color: g.color,
              note: g.note ?? null,
            },
          });
          for (const c of g.contributions ?? []) {
            await tx.goalContribution.create({
              data: {
                userId,
                goalId: createdGoal.id,
                accountId: c.accountId ? (accountIdMap.get(c.accountId) ?? null) : null,
                amount: toFixedMoneyString(c.amount),
                date: new Date(c.date),
                note: c.note ?? null,
              },
            });
          }
          goalsCount += 1;
        }

        // 10. Travel Budget Trips (Itinerary + Expenses + Settlements)
        let travelTripsCount = 0;
        for (const trip of backup.travelTrips ?? []) {
          const createdTrip = await tx.travelTrip.create({
            data: {
              userId,
              name: trip.name,
              destination: trip.destination,
              countries: trip.countries as Prisma.InputJsonValue,
              startDate: new Date(trip.startDate),
              endDate: new Date(trip.endDate),
              homeCurrency: trip.homeCurrency,
              defaultLocalCurrency: trip.defaultLocalCurrency,
              totalBudget: toFixedMoneyString(trip.totalBudget),
              dailyBudget: trip.dailyBudget ? toFixedMoneyString(trip.dailyBudget) : null,
              cashPocketInitial: toFixedMoneyString(trip.cashPocketInitial),
              cashPocketCurrency: trip.cashPocketCurrency,
              status: trip.status,
              participants: trip.participants as Prisma.InputJsonValue,
              coverEmoji: trip.coverEmoji,
              color: trip.color,
              note: trip.note ?? null,
            },
          });

          const itineraryIdMap = new Map<string, string>();
          for (const it of trip.itinerary ?? []) {
            const createdIt = await tx.travelItineraryItem.create({
              data: {
                userId,
                tripId: createdTrip.id,
                dayNumber: it.dayNumber,
                date: it.date ? new Date(it.date) : null,
                title: it.title,
                category: it.category,
                location: it.location ?? null,
                plannedAmount: toFixedMoneyString(it.plannedAmount),
                currency: it.currency,
                exchangeRate: it.exchangeRate,
                plannedHomeAmount: toFixedMoneyString(it.plannedHomeAmount),
                note: it.note ?? null,
                isRealized: it.isRealized,
              },
            });
            itineraryIdMap.set(it.id, createdIt.id);
          }

          for (const exp of trip.expenses ?? []) {
            await tx.travelExpense.create({
              data: {
                userId,
                tripId: createdTrip.id,
                itineraryItemId: exp.itineraryItemId
                  ? (itineraryIdMap.get(exp.itineraryItemId) ?? null)
                  : null,
                linkedTransactionId: exp.linkedTransactionId
                  ? (txIdMap.get(exp.linkedTransactionId) ?? null)
                  : null,
                title: exp.title,
                category: exp.category,
                amount: toFixedMoneyString(exp.amount),
                currency: exp.currency,
                exchangeRate: exp.exchangeRate,
                homeAmount: toFixedMoneyString(exp.homeAmount),
                isCustomRate: exp.isCustomRate,
                date: new Date(exp.date),
                spreadDays: exp.spreadDays,
                paymentMethod: exp.paymentMethod,
                country: exp.country ?? null,
                location: exp.location ?? null,
                note: exp.note ?? null,
                receiptSummary: exp.receiptSummary ?? null,
                paidByParticipantId: exp.paidByParticipantId,
                splitType: exp.splitType,
                splits: exp.splits as Prisma.InputJsonValue,
              },
            });
          }

          for (const st of trip.settlements ?? []) {
            await tx.travelSettlement.create({
              data: {
                userId,
                tripId: createdTrip.id,
                fromParticipantId: st.fromParticipantId,
                toParticipantId: st.toParticipantId,
                amount: toFixedMoneyString(st.amount),
                date: new Date(st.date),
                note: st.note ?? null,
              },
            });
          }

          travelTripsCount += 1;
        }

        // 11. Preferensi Mata Uang & Siklus Anggaran (Opsional)
        if (restorePreferences && backup.profile) {
          await tx.user.update({
            where: { id: userId },
            data: {
              ...(backup.profile.defaultCurrency
                ? { defaultCurrency: backup.profile.defaultCurrency }
                : {}),
              ...(backup.profile.budgetCycleStartDay
                ? { budgetCycleStartDay: backup.profile.budgetCycleStartDay }
                : {}),
              ...(typeof backup.profile.notifyBudgetAlerts === 'boolean'
                ? { notifyBudgetAlerts: backup.profile.notifyBudgetAlerts }
                : {}),
              ...(typeof backup.profile.notifyBillReminders === 'boolean'
                ? { notifyBillReminders: backup.profile.notifyBillReminders }
                : {}),
            },
          });
        }

        return {
          mode,
          accounts: accountsCount,
          categories: categoriesCount,
          tags: tagsCount,
          transfers: transfersCount,
          recurringRules: recurringCount,
          bills: billsCount,
          transactions: transactionsCount,
          budgets: budgetsCount,
          goals: goalsCount,
          travelTrips: travelTripsCount,
        };
      },
      { maxWait: 15_000, timeout: 60_000 },
    );

    await this.audit.log({
      userId,
      action: 'ACCOUNT_DATA_IMPORTED',
      entityType: 'user',
      entityId: userId,
      metadata: restored,
    });

    return {
      imported: true,
      restored,
    };
  }

  /**
   * Hak penghapusan data sesuai UU PDP Indonesia: menghapus permanen akun dan seluruh data terkait.
   */
  async deleteAccountPermanently(
    userId: string,
    confirmationText: string,
    password?: string,
  ) {
    if (confirmationText.trim().toUpperCase() !== 'HAPUS AKUN') {
      throw new BadRequestException({
        code: 'CONFIRMATION_REQUIRED',
        message: 'Ketik "HAPUS AKUN" untuk mengonfirmasi penghapusan permanen',
      });
    }

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException({ code: 'UNAUTHORIZED', message: 'User tidak ditemukan' });
    }

    if (user.authProvider === 'LOCAL' && user.passwordHash) {
      if (!password) {
        throw new BadRequestException({
          code: 'PASSWORD_REQUIRED',
          message: 'Password wajib diisi untuk menghapus akun',
        });
      }
      const valid = await bcrypt.compare(password, user.passwordHash);
      if (!valid) {
        throw new UnauthorizedException({
          code: 'INVALID_PASSWORD',
          message: 'Password tidak sesuai',
        });
      }
    }

    const attachments = await this.prisma.attachment.findMany({
      where: { userId },
      select: { storageKey: true },
    });

    await this.audit.log({
      userId: null,
      action: 'UU_PDP_ACCOUNT_DELETED',
      entityType: 'user',
      metadata: { reason: 'user_requested' },
    });

    await this.prisma.user.delete({ where: { id: userId } });

    await Promise.all(attachments.map((a) => this.storage.deleteFile(a.storageKey)));

    return {
      deleted: true,
      message: 'Akun dan seluruh data pribadi Anda telah dihapus secara permanen.',
    };
  }
}
