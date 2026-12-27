import { z } from 'zod';

const moneyStringSchema = z
  .union([z.string(), z.number()])
  .transform((v) => String(v).trim())
  .refine((v) => /^\d+(\.\d{1,2})?$/.test(v) && Number(v) > 0, {
    message: 'Nominal harus angka positif dengan maksimal 2 angka desimal',
  });

export const emailAccountProviderSchema = z.enum([
  'GMAIL_OAUTH',
  'IMAP_GMAIL',
  'IMAP_OUTLOOK',
  'IMAP_YAHOO',
  'IMAP_ICLOUD',
  'IMAP_CUSTOM',
]);
export type EmailAccountProvider = z.infer<typeof emailAccountProviderSchema>;

export const emailAccountStatusSchema = z.enum(['ACTIVE', 'PAUSED', 'ERROR']);
export type EmailAccountStatus = z.infer<typeof emailAccountStatusSchema>;

export const emailTransactionStatusSchema = z.enum([
  'PENDING',
  'IMPORTED',
  'IGNORED',
  'DUPLICATE',
]);
export type EmailTransactionStatus = z.infer<typeof emailTransactionStatusSchema>;

export const connectImapEmailAccountSchema = z.object({
  email: z.string().trim().email('Alamat email tidak valid').max(255),
  label: z.string().trim().min(1, 'Label akun wajib diisi').max(100),
  provider: z
    .enum(['IMAP_GMAIL', 'IMAP_OUTLOOK', 'IMAP_YAHOO', 'IMAP_ICLOUD', 'IMAP_CUSTOM'])
    .default('IMAP_GMAIL'),
  imapHost: z.string().trim().min(3, 'Host IMAP tidak valid').max(150),
  imapPort: z.coerce.number().int().min(1).max(65535).default(993),
  imapSecure: z.boolean().default(true),
  appPassword: z.string().trim().min(4, 'App Password / kata sandi email wajib diisi').max(200),
  defaultAccountId: z.string().uuid().nullable().optional(),
  autoImport: z.boolean().default(false),
});

export const updateEmailAccountSchema = z.object({
  label: z.string().trim().min(1).max(100).optional(),
  status: emailAccountStatusSchema.optional(),
  defaultAccountId: z.string().uuid().nullable().optional(),
  autoImport: z.boolean().optional(),
  appPassword: z.string().trim().min(4).max(200).optional(),
  imapHost: z.string().trim().min(3).max(150).optional(),
  imapPort: z.coerce.number().int().min(1).max(65535).optional(),
});

export const syncEmailAccountSchema = z.object({
  daysBack: z.coerce.number().int().min(1).max(90).default(14),
  maxMessages: z.coerce.number().int().min(1).max(60).default(35),
});

export const connectGmailTokenSchema = z.object({
  accessToken: z.string().trim().min(10, 'Token akses Gmail tidak valid'),
  expiresInSeconds: z.coerce.number().int().min(60).max(86400).default(3500),
  label: z.string().trim().min(1).max(100).optional(),
  autoImport: z.boolean().optional(),
  syncImmediately: z.boolean().default(true),
  daysBack: z.coerce.number().int().min(1).max(90).default(14),
});

export const parseManualEmailSchema = z.object({
  from: z.string().trim().min(1, 'Pengirim email wajib diisi').max(255),
  subject: z.string().trim().min(1, 'Subjek email wajib diisi').max(300),
  body: z.string().trim().min(5, 'Isi email tidak boleh kosong').max(50_000),
  receivedAt: z.coerce.date().optional(),
  emailAccountId: z.string().uuid().nullable().optional(),
  saveToQueue: z.boolean().default(true),
});

export const confirmEmailTransactionSchema = z.object({
  accountId: z.string().uuid('Dompet tidak valid'),
  categoryId: z.string().uuid('Kategori tidak valid'),
  type: z.enum(['INCOME', 'EXPENSE']),
  amount: moneyStringSchema,
  currency: z.string().trim().length(3).toUpperCase().default('IDR'),
  date: z.coerce.date(),
  merchant: z.string().trim().max(150).optional(),
  note: z.string().trim().max(1000).optional(),
});

export const emailItemsQuerySchema = z.object({
  status: emailTransactionStatusSchema.optional(),
  emailAccountId: z.string().uuid().optional(),
  type: z.enum(['INCOME', 'EXPENSE']).optional(),
  bank: z.string().trim().max(80).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(100),
});

export type ConnectImapEmailAccountInput = z.infer<typeof connectImapEmailAccountSchema>;
export type UpdateEmailAccountInput = z.infer<typeof updateEmailAccountSchema>;
export type SyncEmailAccountInput = z.infer<typeof syncEmailAccountSchema>;
export type ConnectGmailTokenInput = z.infer<typeof connectGmailTokenSchema>;
export type ParseManualEmailInput = z.infer<typeof parseManualEmailSchema>;
export type ConfirmEmailTransactionInput = z.infer<typeof confirmEmailTransactionSchema>;
export type EmailItemsQueryInput = z.infer<typeof emailItemsQuerySchema>;
