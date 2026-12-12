import {
  BadRequestException,
  ConflictException,
  Injectable,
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
