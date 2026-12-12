import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import bcrypt from 'bcryptjs';
import type { UpdateSettingsInput } from '@fintrack/shared';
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
   * Hak portabilitas data sesuai UU PDP Indonesia: ekspor seluruh data pengguna dalam format JSON.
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
      conversations,
    ] = await Promise.all([
      this.getSettings(userId),
      this.prisma.account.findMany({ where: { userId, deletedAt: null } }),
      this.prisma.category.findMany({ where: { userId, deletedAt: null } }),
      this.prisma.tag.findMany({ where: { userId } }),
      this.prisma.transaction.findMany({ where: { userId, deletedAt: null }, orderBy: { date: 'desc' } }),
      this.prisma.transfer.findMany({ where: { userId, deletedAt: null } }),
      this.prisma.budget.findMany({ where: { userId, deletedAt: null } }),
      this.prisma.goal.findMany({
        where: { userId, deletedAt: null },
        include: { contributions: true },
      }),
      this.prisma.bill.findMany({ where: { userId, deletedAt: null } }),
      this.prisma.recurringRule.findMany({ where: { userId, deletedAt: null } }),
      this.prisma.conversation.findMany({
        where: { userId, deletedAt: null },
        include: { messages: { orderBy: { createdAt: 'asc' } } },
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
      schemaVersion: '1.0',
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
      conversations,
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
