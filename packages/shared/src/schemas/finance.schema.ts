import { z } from 'zod';

const moneyStringSchema = z
  .union([z.string(), z.number()])
  .transform((v) => String(v).trim())
  .refine((v) => /^\d+(\.\d{1,2})?$/.test(v) && Number(v) > 0, {
    message: 'Nominal harus angka positif dengan maksimal 2 angka desimal',
  });

const nonNegativeMoneyStringSchema = z
  .union([z.string(), z.number()])
  .transform((v) => String(v).trim())
  .refine((v) => /^\d+(\.\d{1,2})?$/.test(v), {
    message: 'Nominal harus angka >= 0 dengan maksimal 2 angka desimal',
  });

export const accountTypeSchema = z.enum([
  'CASH',
  'BANK',
  'EWALLET',
  'CREDIT_CARD',
  'SAVINGS',
  'INVESTMENT',
]);

export const createAccountSchema = z.object({
  name: z.string().trim().min(1, 'Nama dompet wajib diisi').max(100),
  type: accountTypeSchema,
  currency: z.string().length(3).toUpperCase().default('IDR'),
  initialBalance: nonNegativeMoneyStringSchema.default('0'),
  institutionName: z.string().trim().max(100).optional(),
  color: z.string().max(20).default('#0F766E'),
  icon: z.string().max(40).default('wallet'),
  includeInNetWorth: z.boolean().default(true),
});

export const updateAccountSchema = createAccountSchema.partial().extend({
  currentBalance: nonNegativeMoneyStringSchema.optional(),
  isArchived: z.boolean().optional(),
});

export const categoryTypeSchema = z.enum(['INCOME', 'EXPENSE']);

export const createCategorySchema = z.object({
  name: z.string().trim().min(1, 'Nama kategori wajib diisi').max(80),
  type: categoryTypeSchema,
  parentId: z.string().uuid().nullable().optional(),
  icon: z.string().max(40).default('tag'),
  color: z.string().max(20).default('#64748B'),
  sortOrder: z.number().int().min(0).default(0),
});

export const updateCategorySchema = createCategorySchema.partial();

export const createTransactionSchema = z.object({
  accountId: z.string().uuid('Akun tidak valid'),
  categoryId: z.string().uuid('Kategori tidak valid'),
  type: z.enum(['INCOME', 'EXPENSE']),
  amount: moneyStringSchema,
  currency: z.string().length(3).toUpperCase().default('IDR'),
  exchangeRate: z
    .union([z.string(), z.number()])
    .transform((v) => String(v))
    .refine((v) => /^\d+(\.\d{1,6})?$/.test(v) && Number(v) > 0, 'Kurs tidak valid')
    .default('1'),
  date: z.coerce.date(),
  merchant: z.string().trim().max(150).optional(),
  note: z.string().trim().max(1000).optional(),
  tagIds: z.array(z.string().uuid()).max(10).optional(),
  attachmentIds: z.array(z.string().uuid()).max(5).optional(),
});

export const updateTransactionSchema = createTransactionSchema.partial();

export const createTransferSchema = z
  .object({
    fromAccountId: z.string().uuid('Akun sumber tidak valid'),
    toAccountId: z.string().uuid('Akun tujuan tidak valid'),
    amount: moneyStringSchema,
    feeAmount: nonNegativeMoneyStringSchema.default('0'),
    exchangeRate: z
      .union([z.string(), z.number()])
      .transform((v) => String(v))
      .refine((v) => /^\d+(\.\d{1,6})?$/.test(v) && Number(v) > 0, 'Kurs tidak valid')
      .default('1'),
    date: z.coerce.date(),
    note: z.string().trim().max(1000).optional(),
  })
  .refine((data) => data.fromAccountId !== data.toAccountId, {
    message: 'Akun sumber dan tujuan tidak boleh sama',
    path: ['toAccountId'],
  });

export const transactionQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  type: z.enum(['INCOME', 'EXPENSE', 'TRANSFER']).optional(),
  accountId: z.string().uuid().optional(),
  categoryId: z.string().uuid().optional(),
  tagId: z.string().uuid().optional(),
  startDate: z.coerce.date().optional(),
  endDate: z.coerce.date().optional(),
  minAmount: nonNegativeMoneyStringSchema.optional(),
  maxAmount: nonNegativeMoneyStringSchema.optional(),
  search: z.string().trim().max(100).optional(),
  sortBy: z.enum(['date', 'amount', 'createdAt']).default('date'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

export const upsertBudgetSchema = z.object({
  categoryId: z.string().uuid('Kategori tidak valid'),
  month: z.coerce.number().int().min(1).max(12),
  year: z.coerce.number().int().min(2020).max(2100),
  limitAmount: moneyStringSchema,
  currency: z.string().length(3).toUpperCase().default('IDR'),
  rolloverUnused: z.boolean().default(false),
});

export const createGoalSchema = z.object({
  name: z.string().trim().min(1, 'Nama target wajib diisi').max(120),
  targetAmount: moneyStringSchema,
  currentAmount: nonNegativeMoneyStringSchema.default('0'),
  currency: z.string().length(3).toUpperCase().default('IDR'),
  deadline: z.coerce.date().nullable().optional(),
  linkedAccountId: z.string().uuid().nullable().optional(),
  icon: z.string().max(40).default('target'),
  color: z.string().max(20).default('#0EA5E9'),
  note: z.string().trim().max(500).optional(),
});

export const createGoalContributionSchema = z.object({
  amount: moneyStringSchema,
  accountId: z.string().uuid().optional(),
  date: z.coerce.date().default(() => new Date()),
  note: z.string().trim().max(500).optional(),
});

export const createBillSchema = z.object({
  name: z.string().trim().min(1, 'Nama tagihan wajib diisi').max(120),
  amount: moneyStringSchema,
  currency: z.string().length(3).toUpperCase().default('IDR'),
  dueDate: z.coerce.date(),
  accountId: z.string().uuid().nullable().optional(),
  categoryId: z.string().uuid().nullable().optional(),
  isRecurring: z.boolean().default(false),
  frequency: z.enum(['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY']).optional(),
  reminderDaysBefore: z.coerce.number().int().min(0).max(30).default(3),
  note: z.string().trim().max(2000).optional(),
});

export const assistantChatSchema = z.object({
  conversationId: z.string().uuid().optional(),
  message: z.string().trim().min(1, 'Pesan tidak boleh kosong').max(2000),
});

export const updateSettingsSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  avatarUrl: z
    .string()
    .trim()
    .max(500_000, 'Ukuran foto profil terlalu besar')
    .refine(
      (val) =>
        val === '' ||
        /^https?:\/\/.+/i.test(val) ||
        /^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(val),
      { message: 'Format foto profil harus berupa gambar valid' },
    )
    .transform((val) => (val === '' ? null : val))
    .nullable()
    .optional(),
  defaultCurrency: z.string().length(3).toUpperCase().optional(),
  locale: z.enum(['id-ID', 'en-US']).optional(),
  timezone: z.string().max(50).optional(),
  theme: z.enum(['light', 'dark', 'system']).optional(),
  budgetCycleStartDay: z.coerce.number().int().min(1).max(28).optional(),
  notifyBudgetAlerts: z.boolean().optional(),
  notifyBillReminders: z.boolean().optional(),
  notifyAiInsights: z.boolean().optional(),
});

export type CreateAccountInput = z.infer<typeof createAccountSchema>;
export type UpdateAccountInput = z.infer<typeof updateAccountSchema>;
export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
export type CreateTransactionInput = z.infer<typeof createTransactionSchema>;
export type UpdateTransactionInput = z.infer<typeof updateTransactionSchema>;
export type CreateTransferInput = z.infer<typeof createTransferSchema>;
export type TransactionQueryInput = z.infer<typeof transactionQuerySchema>;
export type UpsertBudgetInput = z.infer<typeof upsertBudgetSchema>;
export type CreateGoalInput = z.infer<typeof createGoalSchema>;
export type CreateGoalContributionInput = z.infer<typeof createGoalContributionSchema>;
export type CreateBillInput = z.infer<typeof createBillSchema>;
export type AssistantChatInput = z.infer<typeof assistantChatSchema>;
export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;
