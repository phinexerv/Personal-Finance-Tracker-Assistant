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

const exchangeRateStringSchema = z
  .union([z.string(), z.number()])
  .transform((v) => String(v).trim())
  .refine((v) => /^\d+(\.\d{1,6})?$/.test(v) && Number(v) > 0, {
    message: 'Kurs tidak valid',
  });

export const travelTripStatusSchema = z.enum(['PLANNING', 'ACTIVE', 'COMPLETED']);
export type TravelTripStatus = z.infer<typeof travelTripStatusSchema>;

export const travelExpenseCategorySchema = z.enum([
  'FLIGHT',
  'ACCOMMODATION',
  'FOOD',
  'TRANSPORT',
  'ACTIVITIES',
  'SHOPPING',
  'CONNECTIVITY',
  'INSURANCE_VISA',
  'OTHER',
]);
export type TravelExpenseCategory = z.infer<typeof travelExpenseCategorySchema>;

export const travelPaymentMethodSchema = z.enum(['CASH', 'CARD', 'EWALLET', 'TRANSFER']);
export type TravelPaymentMethod = z.infer<typeof travelPaymentMethodSchema>;

export const travelSplitTypeSchema = z.enum(['NONE', 'EQUAL', 'EXACT', 'PERCENTAGE', 'SHARES']);
export type TravelSplitType = z.infer<typeof travelSplitTypeSchema>;

export const travelParticipantSchema = z.object({
  id: z.string().trim().min(1).max(64),
  name: z.string().trim().min(1, 'Nama peserta wajib diisi').max(60),
  isSelf: z.boolean().optional(),
});
export type TravelParticipant = z.infer<typeof travelParticipantSchema>;

export const travelExpenseSplitItemSchema = z.object({
  participantId: z.string().trim().min(1).max(64),
  amount: z.coerce.number().min(0).optional(),
  percentage: z.coerce.number().min(0).max(100).optional(),
  shares: z.coerce.number().min(0).optional(),
});
export type TravelExpenseSplitItem = z.infer<typeof travelExpenseSplitItemSchema>;

export const createTravelTripSchema = z
  .object({
    name: z.string().trim().min(1, 'Nama perjalanan wajib diisi').max(120),
    destination: z.string().trim().min(1, 'Destinasi wajib diisi').max(120),
    countries: z.array(z.string().trim().min(1).max(60)).min(1).max(20).default(['Indonesia']),
    startDate: z.coerce.date(),
    endDate: z.coerce.date(),
    homeCurrency: z.string().trim().length(3).toUpperCase().default('IDR'),
    defaultLocalCurrency: z.string().trim().length(3).toUpperCase().default('IDR'),
    totalBudget: moneyStringSchema,
    dailyBudget: nonNegativeMoneyStringSchema.optional(),
    cashPocketInitial: nonNegativeMoneyStringSchema.default('0'),
    cashPocketCurrency: z.string().trim().length(3).toUpperCase().default('IDR'),
    status: travelTripStatusSchema.default('PLANNING'),
    participants: z.array(travelParticipantSchema).min(1).max(30).default([
      { id: 'self', name: 'Saya', isSelf: true },
    ]),
    coverEmoji: z.string().trim().max(12).default('✈️'),
    color: z.string().trim().max(20).default('#2528D0'),
    note: z.string().trim().max(1000).optional(),
  })
  .refine((data) => data.endDate >= data.startDate, {
    message: 'Tanggal selesai harus sama atau setelah tanggal mulai',
    path: ['endDate'],
  });

export const updateTravelTripSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  destination: z.string().trim().min(1).max(120).optional(),
  countries: z.array(z.string().trim().min(1).max(60)).min(1).max(20).optional(),
  startDate: z.coerce.date().optional(),
  endDate: z.coerce.date().optional(),
  homeCurrency: z.string().trim().length(3).toUpperCase().optional(),
  defaultLocalCurrency: z.string().trim().length(3).toUpperCase().optional(),
  totalBudget: moneyStringSchema.optional(),
  dailyBudget: nonNegativeMoneyStringSchema.nullable().optional(),
  cashPocketInitial: nonNegativeMoneyStringSchema.optional(),
  cashPocketCurrency: z.string().trim().length(3).toUpperCase().optional(),
  status: travelTripStatusSchema.optional(),
  participants: z.array(travelParticipantSchema).min(1).max(30).optional(),
  coverEmoji: z.string().trim().max(12).optional(),
  color: z.string().trim().max(20).optional(),
  note: z.string().trim().max(1000).nullable().optional(),
});

export const createTravelExpenseSchema = z.object({
  title: z.string().trim().min(1, 'Judul pengeluaran wajib diisi').max(150),
  category: travelExpenseCategorySchema.default('FOOD'),
  amount: moneyStringSchema,
  currency: z.string().trim().length(3).toUpperCase().default('IDR'),
  exchangeRate: exchangeRateStringSchema.default('1'),
  isCustomRate: z.boolean().default(false),
  date: z.coerce.date(),
  spreadDays: z.coerce.number().int().min(1).max(60).default(1),
  paymentMethod: travelPaymentMethodSchema.default('CASH'),
  country: z.string().trim().max(60).optional(),
  location: z.string().trim().max(150).optional(),
  note: z.string().trim().max(1000).optional(),
  receiptSummary: z.string().trim().max(500).optional(),
  paidByParticipantId: z.string().trim().min(1).max(64).default('self'),
  splitType: travelSplitTypeSchema.default('NONE'),
  splits: z.array(travelExpenseSplitItemSchema).max(30).default([]),
  itineraryItemId: z.string().uuid().nullable().optional(),
  syncToMainWallet: z.boolean().default(false),
  mainAccountId: z.string().uuid().optional(),
  mainCategoryId: z.string().uuid().optional(),
});

export const updateTravelExpenseSchema = createTravelExpenseSchema.partial();

export const createTravelItineraryItemSchema = z.object({
  dayNumber: z.coerce.number().int().min(1).max(180),
  date: z.coerce.date().nullable().optional(),
  title: z.string().trim().min(1, 'Nama rencana aktivitas wajib diisi').max(150),
  category: travelExpenseCategorySchema.default('ACTIVITIES'),
  location: z.string().trim().max(150).optional(),
  plannedAmount: nonNegativeMoneyStringSchema,
  currency: z.string().trim().length(3).toUpperCase().default('IDR'),
  exchangeRate: exchangeRateStringSchema.default('1'),
  note: z.string().trim().max(500).optional(),
  isRealized: z.boolean().default(false),
});

export const updateTravelItineraryItemSchema = createTravelItineraryItemSchema.partial();

export const createTravelSettlementSchema = z
  .object({
    fromParticipantId: z.string().trim().min(1).max(64),
    toParticipantId: z.string().trim().min(1).max(64),
    amount: moneyStringSchema,
    date: z.coerce.date().default(() => new Date()),
    note: z.string().trim().max(300).optional(),
  })
  .refine((d) => d.fromParticipantId !== d.toParticipantId, {
    message: 'Pembayar dan penerima pelunasan tidak boleh sama',
    path: ['toParticipantId'],
  });

export type CreateTravelTripInput = z.infer<typeof createTravelTripSchema>;
export type UpdateTravelTripInput = z.infer<typeof updateTravelTripSchema>;
export type CreateTravelExpenseInput = z.infer<typeof createTravelExpenseSchema>;
export type UpdateTravelExpenseInput = z.infer<typeof updateTravelExpenseSchema>;
export type CreateTravelItineraryItemInput = z.infer<typeof createTravelItineraryItemSchema>;
export type UpdateTravelItineraryItemInput = z.infer<typeof updateTravelItineraryItemSchema>;
export type CreateTravelSettlementInput = z.infer<typeof createTravelSettlementSchema>;
