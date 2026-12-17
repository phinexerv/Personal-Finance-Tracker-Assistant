import crypto from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import bcrypt from 'bcryptjs';
import { OAuth2Client } from 'google-auth-library';
import jwt from 'jsonwebtoken';
import {
  DEFAULT_CATEGORIES,
  type ForgotPasswordInput,
  type GoogleAuthInput,
  type LoginInput,
  type RefreshTokenInput,
  type RegisterInput,
  type ResetPasswordInput,
  type VerifyEmailInput,
} from '@fintrack/shared';
import { getEnv } from '../../config/env';
import { generateSecureToken, sha256 } from '../../common/utils/crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { MailService } from './mail.service';

export interface RequestMeta {
  ipAddress?: string;
  userAgent?: string;
}

export interface AuthTokenPair {
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
}

@Injectable()
export class AuthService {
  private readonly googleClient = new OAuth2Client();

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly mail: MailService,
  ) {}

  async register(input: RegisterInput, meta: RequestMeta = {}) {
    const existing = await this.prisma.user.findUnique({ where: { email: input.email } });
    if (existing) {
      throw new ConflictException({
        code: 'EMAIL_ALREADY_EXISTS',
        message: 'Email sudah terdaftar',
      });
    }

    const passwordHash = await bcrypt.hash(input.password, 12);

    const user = await this.prisma.$transaction(async (tx) => {
      const createdUser = await tx.user.create({
        data: {
          email: input.email,
          fullName: input.fullName,
          passwordHash,
          authProvider: 'LOCAL',
          defaultCurrency: input.defaultCurrency,
        },
      });

      await tx.category.createMany({
        data: DEFAULT_CATEGORIES.map((cat) => ({
          userId: createdUser.id,
          name: cat.name,
          type: cat.type,
          icon: cat.icon,
          color: cat.color,
          sortOrder: cat.sortOrder,
          isSystem: true,
        })),
      });

      await tx.account.create({
        data: {
          userId: createdUser.id,
          name: 'Dompet Tunai',
          type: 'CASH',
          currency: input.defaultCurrency,
          initialBalance: '0.00',
          currentBalance: '0.00',
          color: '#0F766E',
          icon: 'banknote',
        },
      });

      return createdUser;
    });

    const rawVerifyToken = generateSecureToken(32);
    await this.prisma.verificationToken.create({
      data: {
        userId: user.id,
        type: 'EMAIL_VERIFY',
        tokenHash: sha256(rawVerifyToken),
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
    });
    await this.mail.sendVerificationEmail(user.email, rawVerifyToken);

    const tokens = await this.issueTokens(user, 'Web/App', meta);
    await this.audit.log({
      userId: user.id,
      action: 'AUTH_REGISTER',
      entityType: 'user',
      entityId: user.id,
      ...meta,
    });

    return {
      user: this.sanitizeUser(user),
      tokens,
    };
  }

  async login(input: LoginInput, meta: RequestMeta = {}) {
    const user = await this.prisma.user.findFirst({
      where: { email: input.email, deletedAt: null },
    });

    if (!user || !user.passwordHash) {
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Email atau password salah',
      });
    }

    const isPasswordValid = await bcrypt.compare(input.password, user.passwordHash);
    if (!isPasswordValid) {
      await this.audit.log({
        userId: user.id,
        action: 'AUTH_LOGIN_FAILED',
        entityType: 'user',
        entityId: user.id,
        ...meta,
      });
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Email atau password salah',
      });
    }

    const tokens = await this.issueTokens(user, input.deviceName, meta);
    await this.audit.log({
      userId: user.id,
      action: 'AUTH_LOGIN',
      entityType: 'user',
      entityId: user.id,
      ...meta,
    });

    return {
      user: this.sanitizeUser(user),
      tokens,
    };
  }

  async googleLogin(input: GoogleAuthInput, meta: RequestMeta = {}) {
    const env = getEnv();
    if (!env.GOOGLE_CLIENT_ID) {
      throw new BadRequestException({
        code: 'GOOGLE_AUTH_DISABLED',
        message: 'OAuth Google belum dikonfigurasi pada server',
      });
    }

    let payload;
    try {
      const ticket = await this.googleClient.verifyIdToken({
        idToken: input.idToken,
        audience: env.GOOGLE_CLIENT_ID,
      });
      payload = ticket.getPayload();
    } catch {
      throw new UnauthorizedException({
        code: 'INVALID_GOOGLE_TOKEN',
        message: 'Token Google tidak valid',
      });
    }

    if (!payload?.email || !payload.sub) {
      throw new UnauthorizedException({
        code: 'INVALID_GOOGLE_TOKEN',
        message: 'Informasi akun Google tidak lengkap',
      });
    }

    const email = payload.email.toLowerCase();
    let user = await this.prisma.user.findFirst({
      where: {
        OR: [{ googleId: payload.sub }, { email }],
        deletedAt: null,
      },
    });

    if (!user) {
      user = await this.prisma.$transaction(async (tx) => {
        const created = await tx.user.create({
          data: {
            email,
            fullName: payload.name ?? email.split('@')[0],
            avatarUrl: payload.picture,
            googleId: payload.sub,
            authProvider: 'GOOGLE',
            emailVerifiedAt: payload.email_verified ? new Date() : null,
            defaultCurrency: 'IDR',
          },
        });

        await tx.category.createMany({
          data: DEFAULT_CATEGORIES.map((cat) => ({
            userId: created.id,
            name: cat.name,
            type: cat.type,
            icon: cat.icon,
            color: cat.color,
            sortOrder: cat.sortOrder,
            isSystem: true,
          })),
        });

        await tx.account.create({
          data: {
            userId: created.id,
            name: 'Dompet Tunai',
            type: 'CASH',
            currency: 'IDR',
            initialBalance: '0.00',
            currentBalance: '0.00',
            color: '#0F766E',
            icon: 'banknote',
          },
        });

        return created;
      });
    } else if (!user.googleId) {
      user = await this.prisma.user.update({
        where: { id: user.id },
        data: {
          googleId: payload.sub,
          avatarUrl: user.avatarUrl ?? payload.picture,
          emailVerifiedAt: user.emailVerifiedAt ?? new Date(),
        },
      });
    }

    const tokens = await this.issueTokens(user, input.deviceName ?? 'Google OAuth', meta);
    await this.audit.log({
      userId: user.id,
      action: 'AUTH_GOOGLE_LOGIN',
      entityType: 'user',
      entityId: user.id,
      ...meta,
    });

    return {
      user: this.sanitizeUser(user),
      tokens,
    };
  }

  async refresh(input: RefreshTokenInput, meta: RequestMeta = {}) {
    const tokenHash = sha256(input.refreshToken);
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!stored || stored.user.deletedAt) {
      throw new UnauthorizedException({
        code: 'REFRESH_TOKEN_INVALID',
        message: 'Refresh token tidak valid',
      });
    }

    // Deteksi reuse token yang sudah dicabut → cabut seluruh sesi demi keamanan
    if (stored.revokedAt) {
      await this.logoutAll(stored.userId, meta);
      throw new UnauthorizedException({
        code: 'REFRESH_TOKEN_REUSED',
        message: 'Aktivitas mencurigakan terdeteksi, semua sesi telah dihentikan',
      });
    }

    if (stored.expiresAt <= new Date()) {
      throw new UnauthorizedException({
        code: 'REFRESH_TOKEN_EXPIRED',
        message: 'Refresh token sudah kedaluwarsa, silakan login kembali',
      });
    }

    await this.prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });

    const tokens = await this.issueTokens(stored.user, stored.deviceName ?? undefined, meta);
    return {
      user: this.sanitizeUser(stored.user),
      tokens,
    };
  }

  async logout(userId: string, input: RefreshTokenInput, meta: RequestMeta = {}) {
    const tokenHash = sha256(input.refreshToken);
    await this.prisma.refreshToken.updateMany({
      where: { userId, tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await this.audit.log({
      userId,
      action: 'AUTH_LOGOUT',
      entityType: 'user',
      entityId: userId,
      ...meta,
    });
    return { message: 'Berhasil keluar dari perangkat ini' };
  }

  async logoutAll(userId: string, meta: RequestMeta = {}) {
    await this.prisma.$transaction([
      this.prisma.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
      this.prisma.user.update({
        where: { id: userId },
        data: { tokenVersion: { increment: 1 } },
      }),
    ]);

    await this.audit.log({
      userId,
      action: 'AUTH_LOGOUT_ALL',
      entityType: 'user',
      entityId: userId,
      ...meta,
    });

    return { message: 'Berhasil keluar dari semua perangkat' };
  }

  async verifyEmail(input: VerifyEmailInput, meta: RequestMeta = {}) {
    const tokenHash = sha256(input.token);
    const record = await this.prisma.verificationToken.findUnique({
      where: { tokenHash },
    });

    if (
      !record ||
      record.type !== 'EMAIL_VERIFY' ||
      record.usedAt ||
      record.expiresAt <= new Date()
    ) {
      throw new BadRequestException({
        code: 'VERIFICATION_TOKEN_INVALID',
        message: 'Token verifikasi tidak valid atau sudah kedaluwarsa',
      });
    }

    await this.prisma.$transaction([
      this.prisma.verificationToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      }),
      this.prisma.user.update({
        where: { id: record.userId },
        data: { emailVerifiedAt: new Date() },
      }),
    ]);

    await this.audit.log({
      userId: record.userId,
      action: 'AUTH_EMAIL_VERIFIED',
      entityType: 'user',
      entityId: record.userId,
      ...meta,
    });

    return { message: 'Email berhasil diverifikasi' };
  }

  async forgotPassword(input: ForgotPasswordInput, meta: RequestMeta = {}) {
    const user = await this.prisma.user.findFirst({
      where: { email: input.email, deletedAt: null },
    });

    if (user) {
      const rawToken = generateSecureToken(32);
      await this.prisma.verificationToken.create({
        data: {
          userId: user.id,
          type: 'PASSWORD_RESET',
          tokenHash: sha256(rawToken),
          expiresAt: new Date(Date.now() + 60 * 60 * 1000), // 1 jam
        },
      });
      await this.mail.sendPasswordResetEmail(user.email, rawToken);
      await this.audit.log({
        userId: user.id,
        action: 'AUTH_PASSWORD_RESET_REQUESTED',
        entityType: 'user',
        entityId: user.id,
        ...meta,
      });
    }

    // Pesan generik untuk mencegah email enumeration
    return {
      message: 'Jika email terdaftar, tautan reset password telah dikirim.',
    };
  }

  async resetPassword(input: ResetPasswordInput, meta: RequestMeta = {}) {
    const tokenHash = sha256(input.token);
    const record = await this.prisma.verificationToken.findUnique({
      where: { tokenHash },
    });

    if (
      !record ||
      record.type !== 'PASSWORD_RESET' ||
      record.usedAt ||
      record.expiresAt <= new Date()
    ) {
      throw new BadRequestException({
        code: 'RESET_TOKEN_INVALID',
        message: 'Token reset password tidak valid atau sudah kedaluwarsa',
      });
    }

    const passwordHash = await bcrypt.hash(input.newPassword, 12);

    await this.prisma.$transaction([
      this.prisma.verificationToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      }),
      this.prisma.user.update({
        where: { id: record.userId },
        data: {
          passwordHash,
          tokenVersion: { increment: 1 },
        },
      }),
      this.prisma.refreshToken.updateMany({
        where: { userId: record.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    await this.audit.log({
      userId: record.userId,
      action: 'AUTH_PASSWORD_RESET_COMPLETED',
      entityType: 'user',
      entityId: record.userId,
      ...meta,
    });

    return { message: 'Password berhasil diperbarui. Silakan login kembali.' };
  }

  async getMe(userId: string) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
    });
    if (!user) {
      throw new UnauthorizedException({ code: 'UNAUTHORIZED', message: 'User tidak ditemukan' });
    }
    return this.sanitizeUser(user);
  }

  getAuthProvidersStatus() {
    const env = getEnv();
    return {
      google: Boolean(env.GOOGLE_CLIENT_ID),
      facebook: Boolean(env.FACEBOOK_APP_ID),
      emailOtp: Boolean(env.RESEND_API_KEY),
      passkey: true,
    };
  }

  // =========================================================
  // EMAIL 6-DIGIT OTP VERIFICATION & PASSWORDLESS LOGIN
  // =========================================================
  async requestEmailOtp(
    input: { email: string; purpose?: 'LOGIN' | 'REGISTER' },
    meta: RequestMeta = {},
  ) {
    const email = input.email.trim().toLowerCase();
    const purpose = input.purpose ?? 'LOGIN';

    const user = await this.prisma.user.findFirst({
      where: { email, deletedAt: null },
    });
    if (!user) {
      throw new NotFoundException({
        code: 'ACCOUNT_NOT_FOUND',
        message: 'Email belum terdaftar. Silakan daftar akun terlebih dahulu.',
      });
    }

    const code = String(crypto.randomInt(100000, 999999));
    const tokenHash = sha256(`OTP:${user.id}:${code}`);

    // Invalidate prior unused OTP / email verification tokens for this user
    await this.prisma.verificationToken.updateMany({
      where: { userId: user.id, type: 'EMAIL_VERIFY', usedAt: null },
      data: { usedAt: new Date() },
    });

    await this.prisma.verificationToken.create({
      data: {
        userId: user.id,
        type: 'EMAIL_VERIFY',
        tokenHash,
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      },
    });

    const deliveryMode = await this.mail.sendOtpEmail(user.email, code, purpose);
    await this.audit.log({
      userId: user.id,
      action: 'AUTH_OTP_REQUEST',
      entityType: 'user',
      entityId: user.id,
      ...meta,
    });

    return {
      sent: true,
      email: user.email,
      expiresInSeconds: 600,
      deliveryMode,
      ...(deliveryMode === 'preview' ? { previewOtp: code } : {}),
    };
  }

  async verifyEmailOtp(
    input: { email: string; code: string; deviceName?: string },
    meta: RequestMeta = {},
  ) {
    const email = input.email.trim().toLowerCase();
    const code = input.code.replace(/\D/g, '').trim();
    if (code.length !== 6) {
      throw new BadRequestException({
        code: 'INVALID_OTP_FORMAT',
        message: 'Kode OTP harus terdiri dari 6 digit angka.',
      });
    }

    const user = await this.prisma.user.findFirst({
      where: { email, deletedAt: null },
    });
    if (!user) {
      throw new UnauthorizedException({
        code: 'INVALID_OTP',
        message: 'Kode OTP tidak valid atau sudah kedaluwarsa.',
      });
    }

    const record = await this.prisma.verificationToken.findFirst({
      where: {
        userId: user.id,
        type: 'EMAIL_VERIFY',
        tokenHash: sha256(`OTP:${user.id}:${code}`),
        usedAt: null,
        expiresAt: { gt: new Date() },
      },
    });

    if (!record) {
      throw new UnauthorizedException({
        code: 'INVALID_OTP',
        message: 'Kode OTP salah atau sudah kedaluwarsa. Minta kode baru.',
      });
    }

    const [updatedUser] = await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.id },
        data: { emailVerifiedAt: user.emailVerifiedAt ?? new Date() },
      }),
      this.prisma.verificationToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      }),
    ]);

    const tokens = await this.issueTokens(updatedUser, input.deviceName ?? 'Email OTP', meta);
    await this.audit.log({
      userId: updatedUser.id,
      action: 'AUTH_OTP_LOGIN',
      entityType: 'user',
      entityId: updatedUser.id,
      ...meta,
    });

    return {
      user: this.sanitizeUser(updatedUser),
      tokens,
    };
  }

  // =========================================================
  // FACEBOOK OAUTH LOGIN
  // =========================================================
  async facebookLogin(
    input: { accessToken: string; deviceName?: string },
    meta: RequestMeta = {},
  ) {
    const env = getEnv();
    if (!env.FACEBOOK_APP_ID) {
      throw new BadRequestException({
        code: 'FACEBOOK_AUTH_DISABLED',
        message: 'OAuth Facebook belum dikonfigurasi pada server.',
      });
    }

    let fbUser: {
      id?: string;
      name?: string;
      email?: string;
      picture?: { data?: { url?: string } };
    };
    try {
      const params = new URLSearchParams({
        fields: 'id,name,email,picture.type(large)',
        access_token: input.accessToken,
      });
      if (env.FACEBOOK_APP_SECRET) {
        const proof = crypto
          .createHmac('sha256', env.FACEBOOK_APP_SECRET)
          .update(input.accessToken)
          .digest('hex');
        params.set('appsecret_proof', proof);
      }
      const res = await fetch(`https://graph.facebook.com/v20.0/me?${params.toString()}`);
      if (!res.ok) {
        throw new Error(`FB Graph ${res.status}`);
      }
      fbUser = (await res.json()) as typeof fbUser;
    } catch {
      throw new UnauthorizedException({
        code: 'INVALID_FACEBOOK_TOKEN',
        message: 'Token Facebook tidak valid atau sudah kedaluwarsa.',
      });
    }

    if (!fbUser.id || !fbUser.email) {
      throw new UnauthorizedException({
        code: 'INCOMPLETE_FACEBOOK_PROFILE',
        message: 'Akun Facebook tidak membagikan alamat email yang valid.',
      });
    }

    const email = fbUser.email.toLowerCase();
    const avatarUrl = fbUser.picture?.data?.url ?? null;

    let user = await this.prisma.user.findFirst({
      where: { email, deletedAt: null },
    });

    if (!user) {
      user = await this.prisma.$transaction(async (tx) => {
        const created = await tx.user.create({
          data: {
            email,
            fullName: fbUser.name?.trim() || email.split('@')[0],
            avatarUrl,
            authProvider: 'LOCAL',
            emailVerifiedAt: new Date(),
            defaultCurrency: 'IDR',
          },
        });
        await tx.category.createMany({
          data: DEFAULT_CATEGORIES.map((cat) => ({
            userId: created.id,
            name: cat.name,
            type: cat.type,
            icon: cat.icon,
            color: cat.color,
            sortOrder: cat.sortOrder,
            isSystem: true,
          })),
        });
        await tx.account.create({
          data: {
            userId: created.id,
            name: 'Dompet Tunai',
            type: 'CASH',
            currency: 'IDR',
            initialBalance: '0.00',
            currentBalance: '0.00',
            color: '#0F766E',
            icon: 'banknote',
          },
        });
        return created;
      });
    } else if (!user.avatarUrl && avatarUrl) {
      user = await this.prisma.user.update({
        where: { id: user.id },
        data: { avatarUrl, emailVerifiedAt: user.emailVerifiedAt ?? new Date() },
      });
    }

    const tokens = await this.issueTokens(user, input.deviceName ?? 'Facebook OAuth', meta);
    await this.audit.log({
      userId: user.id,
      action: 'AUTH_FACEBOOK_LOGIN',
      entityType: 'user',
      entityId: user.id,
      ...meta,
    });

    return {
      user: this.sanitizeUser(user),
      tokens,
    };
  }

  // =========================================================
  // WEBAUTHN PASSKEY (BIOMETRIC FINGERPRINT / FACE ID)
  // =========================================================
  private signChallengeToken(payload: Record<string, unknown>): string {
    return jwt.sign(payload, getEnv().JWT_ACCESS_SECRET, { expiresIn: '5m' });
  }

  private verifyChallengeToken<T>(token: string, expectedKind: string): T {
    try {
      const decoded = jwt.verify(token, getEnv().JWT_ACCESS_SECRET) as Record<string, unknown>;
      if (decoded.kind !== expectedKind) {
        throw new Error('Invalid challenge kind');
      }
      return decoded as T;
    } catch {
      throw new UnauthorizedException({
        code: 'INVALID_PASSKEY_CHALLENGE',
        message: 'Sesi verifikasi biometrik kedaluwarsa. Silakan coba lagi.',
      });
    }
  }

  async createPasskeyRegisterOptions(userId: string) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: { id: true, email: true, fullName: true },
    });
    if (!user) {
      throw new UnauthorizedException({ code: 'UNAUTHORIZED', message: 'User tidak ditemukan' });
    }

    const challenge = crypto.randomBytes(32).toString('base64url');
    const challengeToken = this.signChallengeToken({
      kind: 'passkey_reg',
      userId: user.id,
      challenge,
    });

    return {
      challenge,
      challengeToken,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
      },
    };
  }

  async verifyPasskeyRegistration(
    userId: string,
    input: {
      challengeToken: string;
      credentialId: string;
      publicKeySpki: string;
      clientDataJSON: string;
      label?: string;
    },
    meta: RequestMeta = {},
  ) {
    const tokenPayload = this.verifyChallengeToken<{ userId: string; challenge: string }>(
      input.challengeToken,
      'passkey_reg',
    );
    if (tokenPayload.userId !== userId) {
      throw new UnauthorizedException({
        code: 'INVALID_PASSKEY_USER',
        message: 'Sesi pendaftaran biometrik tidak cocok.',
      });
    }

    let clientData: { type?: string; challenge?: string; origin?: string };
    try {
      clientData = JSON.parse(
        Buffer.from(input.clientDataJSON, 'base64url').toString('utf8'),
      ) as typeof clientData;
    } catch {
      throw new BadRequestException({
        code: 'INVALID_CLIENT_DATA',
        message: 'Data autentikator biometrik tidak valid.',
      });
    }

    if (clientData.type !== 'webauthn.create' || clientData.challenge !== tokenPayload.challenge) {
      throw new UnauthorizedException({
        code: 'PASSKEY_CHALLENGE_MISMATCH',
        message: 'Verifikasi challenge biometrik gagal.',
      });
    }

    // Validate SPKI public key format (ES256 / ECDSA)
    try {
      crypto.createPublicKey({
        key: Buffer.from(input.publicKeySpki, 'base64'),
        format: 'der',
        type: 'spki',
      });
    } catch {
      throw new BadRequestException({
        code: 'UNSUPPORTED_PASSKEY_ALGORITHM',
        message: 'Format kunci publik biometrik tidak didukung browser ini.',
      });
    }

    const credHash = sha256(`PASSKEY:${input.credentialId}`);
    const label = (input.label?.trim() || 'Perangkat Biometrik').slice(0, 60);
    const storedMeta = JSON.stringify({
      kind: 'PASSKEY_V1',
      credentialId: input.credentialId,
      publicKeySpki: input.publicKeySpki,
      label,
      origin: clientData.origin ?? '',
      createdAt: new Date().toISOString(),
    });

    await this.prisma.refreshToken.upsert({
      where: { tokenHash: credHash },
      update: {
        userId,
        deviceName: `PASSKEY::${label}`.slice(0, 120),
        userAgent: storedMeta,
        ipAddress: meta.ipAddress,
        revokedAt: null,
        expiresAt: new Date(Date.now() + 10 * 365 * 24 * 60 * 60 * 1000),
      },
      create: {
        userId,
        tokenHash: credHash,
        deviceName: `PASSKEY::${label}`.slice(0, 120),
        userAgent: storedMeta,
        ipAddress: meta.ipAddress,
        expiresAt: new Date(Date.now() + 10 * 365 * 24 * 60 * 60 * 1000),
      },
    });

    await this.audit.log({
      userId,
      action: 'AUTH_PASSKEY_REGISTERED',
      entityType: 'user',
      entityId: userId,
      ...meta,
    });

    return {
      registered: true,
      credentialId: input.credentialId,
      label,
    };
  }

  async listPasskeys(userId: string) {
    const rows = await this.prisma.refreshToken.findMany({
      where: {
        userId,
        revokedAt: null,
        deviceName: { startsWith: 'PASSKEY::' },
      },
      orderBy: { createdAt: 'desc' },
    });

    return rows
      .map((r) => {
        try {
          const parsed = JSON.parse(r.userAgent ?? '{}') as {
            kind?: string;
            credentialId?: string;
            label?: string;
            createdAt?: string;
          };
          if (parsed.kind !== 'PASSKEY_V1' || !parsed.credentialId) return null;
          return {
            id: r.id,
            credentialId: parsed.credentialId,
            label: parsed.label ?? 'Perangkat Biometrik',
            createdAt: parsed.createdAt ?? r.createdAt.toISOString(),
          };
        } catch {
          return null;
        }
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }

  async revokePasskey(userId: string, passkeyId: string) {
    await this.prisma.refreshToken.updateMany({
      where: {
        id: passkeyId,
        userId,
        deviceName: { startsWith: 'PASSKEY::' },
      },
      data: { revokedAt: new Date() },
    });
    return { revoked: true, id: passkeyId };
  }

  async createPasskeyLoginOptions(email?: string) {
    const challenge = crypto.randomBytes(32).toString('base64url');
    const challengeToken = this.signChallengeToken({
      kind: 'passkey_auth',
      challenge,
    });

    let allowCredentialIds: string[] = [];
    if (email?.trim()) {
      const user = await this.prisma.user.findFirst({
        where: { email: email.trim().toLowerCase(), deletedAt: null },
        select: { id: true },
      });
      if (user) {
        const list = await this.listPasskeys(user.id);
        allowCredentialIds = list.map((p) => p.credentialId);
      }
    }

    return {
      challenge,
      challengeToken,
      allowCredentialIds,
    };
  }

  async verifyPasskeyLogin(
    input: {
      challengeToken: string;
      credentialId: string;
      clientDataJSON: string;
      authenticatorData: string;
      signature: string;
      deviceName?: string;
    },
    meta: RequestMeta = {},
  ) {
    const tokenPayload = this.verifyChallengeToken<{ challenge: string }>(
      input.challengeToken,
      'passkey_auth',
    );

    const clientDataBuf = Buffer.from(input.clientDataJSON, 'base64url');
    let clientData: { type?: string; challenge?: string };
    try {
      clientData = JSON.parse(clientDataBuf.toString('utf8')) as typeof clientData;
    } catch {
      throw new BadRequestException({
        code: 'INVALID_CLIENT_DATA',
        message: 'Data autentikator tidak valid.',
      });
    }

    if (clientData.type !== 'webauthn.get' || clientData.challenge !== tokenPayload.challenge) {
      throw new UnauthorizedException({
        code: 'PASSKEY_CHALLENGE_MISMATCH',
        message: 'Verifikasi challenge biometrik gagal.',
      });
    }

    const record = await this.prisma.refreshToken.findFirst({
      where: {
        tokenHash: sha256(`PASSKEY:${input.credentialId}`),
        revokedAt: null,
        deviceName: { startsWith: 'PASSKEY::' },
      },
      include: { user: true },
    });

    if (!record || !record.user || record.user.deletedAt) {
      throw new UnauthorizedException({
        code: 'PASSKEY_NOT_FOUND',
        message: 'Sidik jari / Passkey tidak terdaftar atau sudah dicabut.',
      });
    }

    let parsed: { kind?: string; publicKeySpki?: string };
    try {
      parsed = JSON.parse(record.userAgent ?? '{}') as typeof parsed;
    } catch {
      throw new UnauthorizedException({
        code: 'PASSKEY_CORRUPT',
        message: 'Data kunci biometrik rusak. Silakan daftarkan ulang di Pengaturan.',
      });
    }

    if (parsed.kind !== 'PASSKEY_V1' || !parsed.publicKeySpki) {
      throw new UnauthorizedException({
        code: 'PASSKEY_INVALID',
        message: 'Kredensial biometrik tidak valid.',
      });
    }

    const authDataBuf = Buffer.from(input.authenticatorData, 'base64url');
    const signatureBuf = Buffer.from(input.signature, 'base64url');

    // WebAuthn spec: authenticatorData must be >= 37 bytes and have UP (bit 0) flag set
    if (authDataBuf.length < 37 || (authDataBuf[32] & 0x01) === 0) {
      throw new UnauthorizedException({
        code: 'PASSKEY_USER_NOT_PRESENT',
        message: 'Verifikasi kehadiran biometrik gagal.',
      });
    }

    const clientDataHash = crypto.createHash('sha256').update(clientDataBuf).digest();
    const signedPayload = Buffer.concat([authDataBuf, clientDataHash]);
    const publicKeyObj = crypto.createPublicKey({
      key: Buffer.from(parsed.publicKeySpki, 'base64'),
      format: 'der',
      type: 'spki',
    });

    const isValid = crypto.verify('sha256', signedPayload, publicKeyObj, signatureBuf);
    if (!isValid) {
      throw new UnauthorizedException({
        code: 'INVALID_PASSKEY_SIGNATURE',
        message: 'Tanda tangan biometrik tidak valid.',
      });
    }

    const tokens = await this.issueTokens(
      record.user,
      input.deviceName ?? 'Biometrik Passkey',
      meta,
    );
    await this.audit.log({
      userId: record.user.id,
      action: 'AUTH_PASSKEY_LOGIN',
      entityType: 'user',
      entityId: record.user.id,
      ...meta,
    });

    return {
      user: this.sanitizeUser(record.user),
      tokens,
    };
  }

  private async issueTokens(
    user: { id: string; email: string; tokenVersion: number },
    deviceName?: string,
    meta: RequestMeta = {},
  ): Promise<AuthTokenPair> {
    const env = getEnv();
    const accessToken = jwt.sign(
      {
        sub: user.id,
        email: user.email,
        tv: user.tokenVersion,
        type: 'access',
      },
      env.JWT_ACCESS_SECRET,
      { expiresIn: env.JWT_ACCESS_EXPIRES_IN as jwt.SignOptions['expiresIn'] },
    );

    const rawRefreshToken = generateSecureToken(48);
    const refreshTtlDays = this.parseDays(env.JWT_REFRESH_EXPIRES_IN, 30);
    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: sha256(rawRefreshToken),
        deviceName: deviceName?.slice(0, 120),
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent?.slice(0, 255),
        expiresAt: new Date(Date.now() + refreshTtlDays * 24 * 60 * 60 * 1000),
      },
    });

    return {
      accessToken,
      refreshToken: rawRefreshToken,
      expiresIn: env.JWT_ACCESS_EXPIRES_IN,
    };
  }

  private parseDays(spec: string, fallback: number): number {
    const match = /^(\d+)d$/i.exec(spec.trim());
    return match ? Number(match[1]) : fallback;
  }

  private sanitizeUser(user: {
    id: string;
    email: string;
    fullName: string;
    avatarUrl: string | null;
    emailVerifiedAt: Date | null;
    defaultCurrency: string;
    locale: string;
    timezone: string;
    theme: string;
    budgetCycleStartDay: number;
    notifyBudgetAlerts: boolean;
    notifyBillReminders: boolean;
    notifyAiInsights: boolean;
    createdAt: Date;
  }) {
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      avatarUrl: user.avatarUrl,
      emailVerified: Boolean(user.emailVerifiedAt),
      defaultCurrency: user.defaultCurrency,
      locale: user.locale,
      timezone: user.timezone,
      theme: user.theme,
      budgetCycleStartDay: user.budgetCycleStartDay,
      notifyBudgetAlerts: user.notifyBudgetAlerts,
      notifyBillReminders: user.notifyBillReminders,
      notifyAiInsights: user.notifyAiInsights,
      createdAt: user.createdAt,
    };
  }
}
