import { z } from 'zod';

export const passwordSchema = z
  .string()
  .min(8, 'Password minimal 8 karakter')
  .max(128, 'Password maksimal 128 karakter')
  .regex(/[A-Z]/, 'Password harus mengandung minimal 1 huruf besar')
  .regex(/[a-z]/, 'Password harus mengandung minimal 1 huruf kecil')
  .regex(/[0-9]/, 'Password harus mengandung minimal 1 angka');

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Nama minimal 2 karakter').max(120),
  email: z.string().trim().email('Format email tidak valid').toLowerCase(),
  password: passwordSchema,
  defaultCurrency: z.string().length(3).toUpperCase().default('IDR'),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Format email tidak valid').toLowerCase(),
  password: z.string().min(1, 'Password wajib diisi'),
  deviceName: z.string().max(120).optional(),
});

export const googleAuthSchema = z.object({
  idToken: z.string().min(10, 'Google ID token tidak valid'),
  deviceName: z.string().max(120).optional(),
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(20, 'Refresh token tidak valid'),
});

export const verifyEmailSchema = z.object({
  token: z.string().min(16, 'Token verifikasi tidak valid'),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Format email tidak valid').toLowerCase(),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(16, 'Token reset tidak valid'),
  newPassword: passwordSchema,
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type GoogleAuthInput = z.infer<typeof googleAuthSchema>;
export type RefreshTokenInput = z.infer<typeof refreshTokenSchema>;
export type VerifyEmailInput = z.infer<typeof verifyEmailSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
