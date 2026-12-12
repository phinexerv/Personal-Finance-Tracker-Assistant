import bcrypt from 'bcryptjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_CATEGORIES } from '@fintrack/shared';
import { sha256 } from '../../common/utils/crypto';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  const prismaMock = {
    user: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    category: {
      createMany: vi.fn(),
    },
    account: {
      create: vi.fn(),
    },
    refreshToken: {
      create: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    verificationToken: {
      create: vi.fn(),
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    $transaction: vi.fn(),
  };

  const auditMock = { log: vi.fn().mockResolvedValue(undefined) };
  const mailMock = {
    sendVerificationEmail: vi.fn().mockResolvedValue(undefined),
    sendPasswordResetEmail: vi.fn().mockResolvedValue(undefined),
  };

  let service: AuthService;

  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.$transaction.mockImplementation(async (arg: unknown) => {
      if (typeof arg === 'function') {
        return arg(prismaMock);
      }
      return Promise.all(arg as Promise<unknown>[]);
    });
    service = new AuthService(prismaMock as never, auditMock as never, mailMock as never);
  });

  it('registers user, seeds default Indonesian categories & cash account, and issues tokens', async () => {
    prismaMock.user.findUnique.mockResolvedValue(null);
    prismaMock.user.create.mockResolvedValue({
      id: 'user-1',
      email: 'andi@example.com',
      fullName: 'Andi Wijaya',
      avatarUrl: null,
      emailVerifiedAt: null,
      defaultCurrency: 'IDR',
      locale: 'id-ID',
      timezone: 'Asia/Jakarta',
      theme: 'system',
      budgetCycleStartDay: 1,
      notifyBudgetAlerts: true,
      notifyBillReminders: true,
      notifyAiInsights: true,
      tokenVersion: 0,
      createdAt: new Date(),
    });
    prismaMock.category.createMany.mockResolvedValue({ count: DEFAULT_CATEGORIES.length });
    prismaMock.account.create.mockResolvedValue({ id: 'acc-1' });
    prismaMock.verificationToken.create.mockResolvedValue({ id: 'vt-1' });
    prismaMock.refreshToken.create.mockResolvedValue({ id: 'rt-1' });

    const res = await service.register({
      fullName: 'Andi Wijaya',
      email: 'andi@example.com',
      password: 'Password123!',
      defaultCurrency: 'IDR',
    });

    expect(res.user.email).toBe('andi@example.com');
    expect(res.tokens.accessToken).toBeTruthy();
    expect(res.tokens.refreshToken).toBeTruthy();
    expect(prismaMock.category.createMany).toHaveBeenCalledWith({
      data: expect.arrayContaining([
        expect.objectContaining({ name: 'Makan & Minum', type: 'EXPENSE' }),
        expect.objectContaining({ name: 'Gaji', type: 'INCOME' }),
      ]),
    });
    expect(mailMock.sendVerificationEmail).toHaveBeenCalledTimes(1);
    expect(auditMock.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'AUTH_REGISTER' }));
  });

  it('rejects login when password does not match', async () => {
    const hash = await bcrypt.hash('CorrectPass1!', 4);
    prismaMock.user.findFirst.mockResolvedValue({
      id: 'user-1',
      email: 'andi@example.com',
      passwordHash: hash,
      deletedAt: null,
    });

    await expect(
      service.login({ email: 'andi@example.com', password: 'WrongPassword1!' }),
    ).rejects.toThrow();
    expect(auditMock.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'AUTH_LOGIN_FAILED' }),
    );
  });

  it('revokes all sessions when a revoked refresh token is reused', async () => {
    const rawToken = 'reused-refresh-token-value-1234567890';
    prismaMock.refreshToken.findUnique.mockResolvedValue({
      id: 'rt-1',
      userId: 'user-1',
      tokenHash: sha256(rawToken),
      revokedAt: new Date(),
      expiresAt: new Date(Date.now() + 60_000),
      user: { id: 'user-1', email: 'andi@example.com', deletedAt: null, tokenVersion: 0 },
    });
    prismaMock.refreshToken.updateMany.mockResolvedValue({ count: 2 });
    prismaMock.user.update.mockResolvedValue({ id: 'user-1', tokenVersion: 1 });

    await expect(service.refresh({ refreshToken: rawToken })).rejects.toThrow();
    expect(prismaMock.user.update).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      data: { tokenVersion: { increment: 1 } },
    });
  });
});
