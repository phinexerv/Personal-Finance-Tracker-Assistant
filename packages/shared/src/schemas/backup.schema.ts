import { z } from 'zod';

const numericLikeSchema = z
  .union([z.string(), z.number()])
  .transform((v) => String(v));

const dateLikeSchema = z.union([z.string(), z.date()]).transform((v) =>
  v instanceof Date ? v.toISOString() : v,
);

export const accountBackupPayloadSchema = z.object({
  exportedAt: z.string().optional(),
  schemaVersion: z.string().optional(),
  profile: z
    .object({
      email: z.string().optional(),
      fullName: z.string().optional(),
      defaultCurrency: z.string().length(3).optional(),
      locale: z.string().optional(),
      timezone: z.string().optional(),
      budgetCycleStartDay: z.coerce.number().int().min(1).max(28).optional(),
      notifyBudgetAlerts: z.boolean().optional(),
      notifyBillReminders: z.boolean().optional(),
      notifyAiInsights: z.boolean().optional(),
    })
    .passthrough()
    .nullable()
    .optional(),
  accounts: z
    .array(
      z
        .object({
          id: z.string(),
          name: z.string().min(1).max(100),
          type: z.enum(['CASH', 'BANK', 'EWALLET', 'CREDIT_CARD', 'SAVINGS', 'INVESTMENT']),
          currency: z.string().length(3).default('IDR'),
          initialBalance: numericLikeSchema.default('0'),
          currentBalance: numericLikeSchema.default('0'),
          institutionName: z.string().nullable().optional(),
          color: z.string().default('#0F766E'),
          icon: z.string().default('wallet'),
          includeInNetWorth: z.boolean().default(true),
          isArchived: z.boolean().default(false),
        })
        .passthrough(),
    )
    .default([]),
  categories: z
    .array(
      z
        .object({
          id: z.string(),
          parentId: z.string().nullable().optional(),
          name: z.string().min(1).max(80),
          type: z.enum(['INCOME', 'EXPENSE']),
          icon: z.string().default('tag'),
          color: z.string().default('#64748B'),
          isSystem: z.boolean().default(false),
          sortOrder: z.coerce.number().int().default(0),
        })
        .passthrough(),
    )
    .default([]),
  tags: z
    .array(
      z
        .object({
          id: z.string(),
          name: z.string().min(1).max(50),
          color: z.string().default('#6366F1'),
        })
        .passthrough(),
    )
    .default([]),
  transfers: z
    .array(
      z
        .object({
          id: z.string(),
          fromAccountId: z.string(),
          toAccountId: z.string(),
          amount: numericLikeSchema,
          feeAmount: numericLikeSchema.default('0'),
          fromCurrency: z.string().length(3).default('IDR'),
          toCurrency: z.string().length(3).default('IDR'),
          exchangeRate: numericLikeSchema.default('1'),
          targetAmount: numericLikeSchema,
          date: dateLikeSchema,
          note: z.string().nullable().optional(),
        })
        .passthrough(),
    )
    .default([]),
  recurringRules: z
    .array(
      z
        .object({
          id: z.string(),
          accountId: z.string(),
          categoryId: z.string().nullable().optional(),
          type: z.enum(['INCOME', 'EXPENSE', 'TRANSFER']),
          amount: numericLikeSchema,
          currency: z.string().length(3).default('IDR'),
          merchant: z.string().nullable().optional(),
          note: z.string().nullable().optional(),
          frequency: z.enum(['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY']),
          interval: z.coerce.number().int().min(1).default(1),
          dayOfMonth: z.coerce.number().int().nullable().optional(),
          startDate: dateLikeSchema,
          endDate: dateLikeSchema.nullable().optional(),
          nextRunAt: dateLikeSchema,
          lastRunAt: dateLikeSchema.nullable().optional(),
          autoCreate: z.boolean().default(true),
          isActive: z.boolean().default(true),
        })
        .passthrough(),
    )
    .default([]),
  bills: z
    .array(
      z
        .object({
          id: z.string(),
          accountId: z.string().nullable().optional(),
          categoryId: z.string().nullable().optional(),
          name: z.string().min(1).max(120),
          amount: numericLikeSchema,
          currency: z.string().length(3).default('IDR'),
          dueDate: dateLikeSchema,
          isRecurring: z.boolean().default(false),
          frequency: z.enum(['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY']).nullable().optional(),
          reminderDaysBefore: z.coerce.number().int().default(3),
          status: z.enum(['UPCOMING', 'PAID', 'OVERDUE', 'SKIPPED']).default('UPCOMING'),
          paidAt: dateLikeSchema.nullable().optional(),
          note: z.string().nullable().optional(),
        })
        .passthrough(),
    )
    .default([]),
  transactions: z
    .array(
      z
        .object({
          id: z.string(),
          accountId: z.string(),
          categoryId: z.string().nullable().optional(),
          transferId: z.string().nullable().optional(),
          recurringRuleId: z.string().nullable().optional(),
          billId: z.string().nullable().optional(),
          type: z.enum(['INCOME', 'EXPENSE', 'TRANSFER']),
          amount: numericLikeSchema,
          currency: z.string().length(3).default('IDR'),
          exchangeRate: numericLikeSchema.default('1'),
          baseAmount: numericLikeSchema,
          date: dateLikeSchema,
          merchant: z.string().nullable().optional(),
          note: z.string().nullable().optional(),
          source: z
            .enum(['MANUAL', 'RECURRING', 'CSV_IMPORT', 'AI_CHAT', 'AI_OCR', 'EMAIL_SYNC'])
            .default('MANUAL'),
          dedupeHash: z.string().nullable().optional(),
          tags: z
            .array(z.object({ tagId: z.string() }).passthrough())
            .optional()
            .default([]),
        })
        .passthrough(),
    )
    .default([]),
  budgets: z
    .array(
      z
        .object({
          id: z.string().optional(),
          categoryId: z.string(),
          month: z.coerce.number().int().min(1).max(12),
          year: z.coerce.number().int().min(2020).max(2100),
          limitAmount: numericLikeSchema,
          currency: z.string().length(3).default('IDR'),
          alertAt80Sent: z.boolean().default(false),
          alertAt100Sent: z.boolean().default(false),
          rolloverUnused: z.boolean().default(false),
        })
        .passthrough(),
    )
    .default([]),
  goals: z
    .array(
      z
        .object({
          id: z.string(),
          linkedAccountId: z.string().nullable().optional(),
          name: z.string().min(1).max(120),
          targetAmount: numericLikeSchema,
          currentAmount: numericLikeSchema.default('0'),
          currency: z.string().length(3).default('IDR'),
          deadline: dateLikeSchema.nullable().optional(),
          status: z.enum(['ACTIVE', 'COMPLETED', 'PAUSED', 'CANCELLED']).default('ACTIVE'),
          icon: z.string().default('target'),
          color: z.string().default('#0EA5E9'),
          note: z.string().nullable().optional(),
          contributions: z
            .array(
              z
                .object({
                  accountId: z.string().nullable().optional(),
                  amount: numericLikeSchema,
                  date: dateLikeSchema,
                  note: z.string().nullable().optional(),
                })
                .passthrough(),
            )
            .optional()
            .default([]),
        })
        .passthrough(),
    )
    .default([]),
  travelTrips: z
    .array(
      z
        .object({
          id: z.string(),
          name: z.string().min(1).max(120),
          destination: z.string().min(1).max(120),
          countries: z.unknown().default([]),
          startDate: dateLikeSchema,
          endDate: dateLikeSchema,
          homeCurrency: z.string().length(3).default('IDR'),
          defaultLocalCurrency: z.string().length(3).default('IDR'),
          totalBudget: numericLikeSchema,
          dailyBudget: numericLikeSchema.nullable().optional(),
          cashPocketInitial: numericLikeSchema.default('0'),
          cashPocketCurrency: z.string().length(3).default('IDR'),
          status: z.enum(['PLANNING', 'ACTIVE', 'COMPLETED']).default('PLANNING'),
          participants: z.unknown().default([]),
          coverEmoji: z.string().default('✈️'),
          color: z.string().default('#2528D0'),
          note: z.string().nullable().optional(),
          itinerary: z
            .array(
              z
                .object({
                  id: z.string(),
                  dayNumber: z.coerce.number().int().min(1),
                  date: dateLikeSchema.nullable().optional(),
                  title: z.string().min(1).max(150),
                  category: z
                    .enum([
                      'FLIGHT',
                      'ACCOMMODATION',
                      'FOOD',
                      'TRANSPORT',
                      'ACTIVITIES',
                      'SHOPPING',
                      'CONNECTIVITY',
                      'INSURANCE_VISA',
                      'OTHER',
                    ])
                    .default('ACTIVITIES'),
                  location: z.string().nullable().optional(),
                  plannedAmount: numericLikeSchema.default('0'),
                  currency: z.string().length(3).default('IDR'),
                  exchangeRate: numericLikeSchema.default('1'),
                  plannedHomeAmount: numericLikeSchema.default('0'),
                  note: z.string().nullable().optional(),
                  isRealized: z.boolean().default(false),
                })
                .passthrough(),
            )
            .optional()
            .default([]),
          expenses: z
            .array(
              z
                .object({
                  id: z.string().optional(),
                  itineraryItemId: z.string().nullable().optional(),
                  linkedTransactionId: z.string().nullable().optional(),
                  title: z.string().min(1).max(150),
                  category: z
                    .enum([
                      'FLIGHT',
                      'ACCOMMODATION',
                      'FOOD',
                      'TRANSPORT',
                      'ACTIVITIES',
                      'SHOPPING',
                      'CONNECTIVITY',
                      'INSURANCE_VISA',
                      'OTHER',
                    ])
                    .default('FOOD'),
                  amount: numericLikeSchema,
                  currency: z.string().length(3).default('IDR'),
                  exchangeRate: numericLikeSchema.default('1'),
                  homeAmount: numericLikeSchema,
                  isCustomRate: z.boolean().default(false),
                  date: dateLikeSchema,
                  spreadDays: z.coerce.number().int().min(1).default(1),
                  paymentMethod: z.enum(['CASH', 'CARD', 'EWALLET', 'TRANSFER']).default('CASH'),
                  country: z.string().nullable().optional(),
                  location: z.string().nullable().optional(),
                  note: z.string().nullable().optional(),
                  receiptSummary: z.string().nullable().optional(),
                  paidByParticipantId: z.string().default('self'),
                  splitType: z.enum(['NONE', 'EQUAL', 'EXACT', 'PERCENTAGE', 'SHARES']).default('NONE'),
                  splits: z.unknown().default([]),
                })
                .passthrough(),
            )
            .optional()
            .default([]),
          settlements: z
            .array(
              z
                .object({
                  fromParticipantId: z.string(),
                  toParticipantId: z.string(),
                  amount: numericLikeSchema,
                  date: dateLikeSchema,
                  note: z.string().nullable().optional(),
                })
                .passthrough(),
            )
            .optional()
            .default([]),
        })
        .passthrough(),
    )
    .optional()
    .default([]),
});

export const importUserDataSchema = z.object({
  mode: z.enum(['REPLACE', 'MERGE']).default('REPLACE'),
  restorePreferences: z.boolean().default(true),
  backup: accountBackupPayloadSchema,
});

export type AccountBackupPayload = z.infer<typeof accountBackupPayloadSchema>;
export type ImportUserDataInput = z.infer<typeof importUserDataSchema>;
