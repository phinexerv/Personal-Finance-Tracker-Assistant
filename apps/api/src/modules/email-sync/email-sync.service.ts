import crypto from 'node:crypto';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  IMAP_PROVIDER_PRESETS,
  parseBankEmail,
  toFixedMoneyString,
  type ConfirmEmailTransactionInput,
  type ConnectGmailTokenInput,
  type ConnectImapEmailAccountInput,
  type EmailItemsQueryInput,
  type ParseManualEmailInput,
  type SyncEmailAccountInput,
  type UpdateEmailAccountInput,
} from '@fintrack/shared';
import {
  decryptSensitiveText,
  encryptSensitiveText,
  sha256,
} from '../../common/utils/crypto';
import { getEnv } from '../../config/env';
import { PrismaService } from '../../prisma/prisma.service';
import { TransactionsService } from '../transactions/transactions.service';
import {
  buildGmailOAuthUrl,
  exchangeGmailAuthCode,
  fetchGmailProfileEmail,
  fetchRecentGmailBankMessages,
  refreshGmailToken,
  type GmailOAuthTokens,
} from './gmail-oauth.util';
import {
  fetchRecentImapMessages,
  verifyImapCredentials,
} from './imap-client.util';

interface StoredImapCredentials {
  kind: 'imap';
  appPassword: string;
}

interface StoredGmailCredentials {
  kind: 'gmail_oauth';
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}

type StoredCredentials = StoredImapCredentials | StoredGmailCredentials;

@Injectable()
export class EmailSyncService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly transactionsService?: TransactionsService,
  ) {}

  async getCapabilities(userId: string) {
    const env = getEnv();
    const [user, accounts] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { email: true, authProvider: true },
      }),
      this.prisma.emailAccount.findMany({
        where: { userId, deletedAt: null },
        select: {
          id: true,
          email: true,
          provider: true,
          status: true,
          encryptedCredentials: true,
          lastSyncedAt: true,
          autoImport: true,
        },
      }),
    ]);

    const loginEmail = user?.email?.toLowerCase() ?? null;
    const primary = loginEmail
      ? accounts.find((a) => a.email.toLowerCase() === loginEmail) ?? null
      : null;

    let primaryNeedsReauth = false;
    if (primary && primary.provider === 'GMAIL_OAUTH') {
      try {
        const creds = this.decryptCredentials(primary.encryptedCredentials);
        if (
          creds.kind === 'gmail_oauth' &&
          !creds.refreshToken &&
          Date.now() > creds.expiresAt - 60_000
        ) {
          primaryNeedsReauth = true;
        }
      } catch {
        primaryNeedsReauth = true;
      }
    }

    return {
      gmailOAuthEnabled: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
      gmailGisEnabled: Boolean(env.GOOGLE_CLIENT_ID),
      imapEnabled: true,
      loginEmail,
      authProvider: user?.authProvider ?? 'LOCAL',
      primaryAccountId: primary?.id ?? null,
      primaryConnected: Boolean(primary),
      primaryNeedsReauth,
      presets: IMAP_PROVIDER_PRESETS,
    };
  }

  async listAccounts(userId: string) {
    const [user, accounts] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: userId }, select: { email: true } }),
      this.prisma.emailAccount.findMany({
        where: { userId, deletedAt: null },
        include: {
          defaultAccount: {
            select: { id: true, name: true, currency: true, institutionName: true },
          },
          _count: { select: { parsedItems: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const loginEmail = user?.email?.toLowerCase() ?? '';
    return accounts
      .map((a) => ({
        ...this.serializeEmailAccount(a),
        isLoginEmail: Boolean(loginEmail && a.email.toLowerCase() === loginEmail),
      }))
      .sort((a, b) => Number(b.isLoginEmail) - Number(a.isLoginEmail));
  }

  /**
   * Menghubungkan akun Gmail menggunakan access token dari Google Identity Services (tanpa perlu
   * login ulang akun berbeda / tanpa App Password) lalu langsung memindai email pemasukan & pengeluaran.
   */
  async connectGmailAccessToken(userId: string, input: ConnectGmailTokenInput) {
    let gmailAddress: string;
    try {
      gmailAddress = await fetchGmailProfileEmail(input.accessToken);
    } catch (err) {
      throw new BadRequestException({
        code: 'GMAIL_TOKEN_INVALID',
        message:
          err instanceof Error
            ? err.message
            : 'Gagal memverifikasi akses Gmail. Pastikan izin baca email disetujui.',
      });
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { email: true },
    });
    const isLoginEmail = user?.email?.toLowerCase() === gmailAddress.toLowerCase();

    const existing = await this.prisma.emailAccount.findFirst({
      where: { userId, email: gmailAddress },
    });

    let preservedRefreshToken = '';
    if (existing) {
      try {
        const prev = this.decryptCredentials(existing.encryptedCredentials);
        if (prev.kind === 'gmail_oauth' && prev.refreshToken) {
          preservedRefreshToken = prev.refreshToken;
        }
      } catch {
        // ignore decrypt error
      }
    }

    const encryptedCredentials = this.encryptCredentials({
      kind: 'gmail_oauth',
      accessToken: input.accessToken,
      refreshToken: preservedRefreshToken,
      expiresAt: Date.now() + input.expiresInSeconds * 1000,
    });

    const saved = existing
      ? await this.prisma.emailAccount.update({
          where: { id: existing.id },
          data: {
            provider: 'GMAIL_OAUTH',
            status: 'ACTIVE',
            ...(input.label ? { label: input.label } : {}),
            ...(typeof input.autoImport === 'boolean' ? { autoImport: input.autoImport } : {}),
            encryptedCredentials,
            lastSyncError: null,
            deletedAt: null,
          },
          include: {
            defaultAccount: {
              select: { id: true, name: true, currency: true, institutionName: true },
            },
            _count: { select: { parsedItems: true } },
          },
        })
      : await this.prisma.emailAccount.create({
          data: {
            userId,
            email: gmailAddress,
            label: input.label || (isLoginEmail ? 'Email Login Utama' : `Gmail (${gmailAddress})`),
            provider: 'GMAIL_OAUTH',
            status: 'ACTIVE',
            autoImport: input.autoImport ?? false,
            encryptedCredentials,
          },
          include: {
            defaultAccount: {
              select: { id: true, name: true, currency: true, institutionName: true },
            },
            _count: { select: { parsedItems: true } },
          },
        });

    let syncResult = null;
    if (input.syncImmediately) {
      syncResult = await this.syncAccount(userId, saved.id, {
        daysBack: input.daysBack,
        maxMessages: 35,
      });
    }

    return {
      account: {
        ...this.serializeEmailAccount(saved),
        isLoginEmail,
      },
      syncResult,
    };
  }

  /**
   * Dipanggil otomatis saat pengguna login / membuka aplikasi:
   * Memindai email login pengguna (dan akun aktif lain yang terhubung) secara otomatis di latar belakang.
   */
  async autoSyncUserEmails(userId: string, force = false) {
    const [user, accounts] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: userId }, select: { email: true } }),
      this.prisma.emailAccount.findMany({
        where: { userId, deletedAt: null, status: { not: 'PAUSED' } },
      }),
    ]);

    const loginEmail = user?.email?.toLowerCase() ?? null;
    const primary = loginEmail
      ? accounts.find((a) => a.email.toLowerCase() === loginEmail) ?? null
      : null;

    let primaryNeedsReauth = false;
    let syncedAccounts = 0;
    let totalNewDetected = 0;
    let totalAutoImported = 0;
    const detectedBanks = new Set<string>();

    // Urutkan agar akun email login dipindai terlebih dahulu
    const ordered = accounts.slice().sort((a, b) => {
      const aPrimary = loginEmail && a.email.toLowerCase() === loginEmail ? 1 : 0;
      const bPrimary = loginEmail && b.email.toLowerCase() === loginEmail ? 1 : 0;
      return bPrimary - aPrimary;
    });

    const FIVE_MINUTES_MS = 5 * 60 * 1000;
    for (const acc of ordered) {
      if (!force && acc.lastSyncedAt && Date.now() - acc.lastSyncedAt.getTime() < FIVE_MINUTES_MS) {
        continue;
      }

      // Cek apakah Gmail OAuth butuh re-auth (token expired tanpa refreshToken)
      if (acc.provider === 'GMAIL_OAUTH') {
        try {
          const creds = this.decryptCredentials(acc.encryptedCredentials);
          if (
            creds.kind === 'gmail_oauth' &&
            !creds.refreshToken &&
            Date.now() > creds.expiresAt - 60_000
          ) {
            if (primary && acc.id === primary.id) {
              primaryNeedsReauth = true;
            }
            continue;
          }
        } catch {
          if (primary && acc.id === primary.id) primaryNeedsReauth = true;
          continue;
        }
      }

      try {
        const res = await this.syncAccount(userId, acc.id, { daysBack: 14, maxMessages: 30 });
        syncedAccounts += 1;
        totalNewDetected += res.detectedCount;
        totalAutoImported += res.autoImportedCount;
      } catch {
        // Jangan gagalkan login/app load jika 1 akun email gagal konek
      }
    }

    const pendingItems = await this.prisma.emailParsedTransaction.findMany({
      where: { userId, status: 'PENDING' },
      select: { detectedBank: true },
      take: 20,
    });
    pendingItems.forEach((p) => detectedBanks.add(p.detectedBank));

    return {
      loginEmail,
      hasPrimaryConnected: Boolean(primary),
      primaryNeedsReauth,
      syncedAccounts,
      totalNewDetected,
      totalAutoImported,
      pendingCount: pendingItems.length,
      detectedBanks: Array.from(detectedBanks),
    };
  }

  async connectImapAccount(userId: string, input: ConnectImapEmailAccountInput) {
    const normalizedEmail = input.email.toLowerCase();

    // Verifikasi koneksi & login IMAP terlebih dahulu agar langsung ketahuan jika App Password salah
    try {
      await verifyImapCredentials({
        host: input.imapHost,
        port: input.imapPort,
        secure: input.imapSecure,
        email: normalizedEmail,
        password: input.appPassword,
      });
    } catch (err) {
      throw new BadRequestException({
        code: 'IMAP_CONNECTION_FAILED',
        message:
          err instanceof Error
            ? err.message
            : 'Gagal terhubung ke server IMAP email. Periksa host dan App Password Anda.',
      });
    }

    if (input.defaultAccountId) {
      const wallet = await this.prisma.account.findFirst({
        where: { id: input.defaultAccountId, userId, deletedAt: null },
      });
      if (!wallet) {
        throw new NotFoundException({
          code: 'ACCOUNT_NOT_FOUND',
          message: 'Dompet default tidak ditemukan',
        });
      }
    }

    const encryptedCredentials = this.encryptCredentials({
      kind: 'imap',
      appPassword: input.appPassword,
    });

    const existing = await this.prisma.emailAccount.findFirst({
      where: { userId, email: normalizedEmail },
    });

    const saved = existing
      ? await this.prisma.emailAccount.update({
          where: { id: existing.id },
          data: {
            label: input.label,
            provider: input.provider,
            status: 'ACTIVE',
            imapHost: input.imapHost,
            imapPort: input.imapPort,
            imapSecure: input.imapSecure,
            encryptedCredentials,
            defaultAccountId: input.defaultAccountId ?? null,
            autoImport: input.autoImport,
            lastSyncError: null,
            deletedAt: null,
          },
          include: {
            defaultAccount: {
              select: { id: true, name: true, currency: true, institutionName: true },
            },
            _count: { select: { parsedItems: true } },
          },
        })
      : await this.prisma.emailAccount.create({
          data: {
            userId,
            email: normalizedEmail,
            label: input.label,
            provider: input.provider,
            status: 'ACTIVE',
            imapHost: input.imapHost,
            imapPort: input.imapPort,
            imapSecure: input.imapSecure,
            encryptedCredentials,
            defaultAccountId: input.defaultAccountId ?? null,
            autoImport: input.autoImport,
          },
          include: {
            defaultAccount: {
              select: { id: true, name: true, currency: true, institutionName: true },
            },
            _count: { select: { parsedItems: true } },
          },
        });

    return this.serializeEmailAccount(saved);
  }

  getGmailAuthUrl(userId: string, label?: string) {
    const env = getEnv();
    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
      throw new BadRequestException({
        code: 'GMAIL_OAUTH_NOT_CONFIGURED',
        message:
          'Koneksi Gmail 1-Klik belum dikonfigurasi di server. Gunakan metode IMAP App Password untuk menghubungkan Gmail atau email lain sekarang.',
      });
    }

    const redirectUri = this.resolveGmailRedirectUri();
    const state = this.signOAuthState({
      userId,
      label: (label || 'Gmail m-Banking').slice(0, 80),
      exp: Date.now() + 10 * 60 * 1000,
    });

    return {
      url: buildGmailOAuthUrl({
        clientId: env.GOOGLE_CLIENT_ID,
        redirectUri,
        state,
      }),
    };
  }

  async handleGmailOAuthCallback(code: string, state: string): Promise<{ redirectUrl: string }> {
    const env = getEnv();
    const baseWeb = env.APP_WEB_URL.replace(/\/$/, '');

    try {
      const payload = this.verifyOAuthState(state);
      const redirectUri = this.resolveGmailRedirectUri();
      const tokens = await exchangeGmailAuthCode({
        code,
        clientId: env.GOOGLE_CLIENT_ID,
        clientSecret: env.GOOGLE_CLIENT_SECRET,
        redirectUri,
      });

      const gmailAddress = await fetchGmailProfileEmail(tokens.accessToken);
      const existing = await this.prisma.emailAccount.findFirst({
        where: { userId: payload.userId, email: gmailAddress },
      });

      let refreshToken = tokens.refreshToken;
      if (!refreshToken && existing) {
        const prev = this.decryptCredentials(existing.encryptedCredentials);
        if (prev.kind === 'gmail_oauth') refreshToken = prev.refreshToken;
      }

      const encryptedCredentials = this.encryptCredentials({
        kind: 'gmail_oauth',
        accessToken: tokens.accessToken,
        refreshToken,
        expiresAt: tokens.expiresAt,
      });

      if (existing) {
        await this.prisma.emailAccount.update({
          where: { id: existing.id },
          data: {
            provider: 'GMAIL_OAUTH',
            status: 'ACTIVE',
            encryptedCredentials,
            lastSyncError: null,
            deletedAt: null,
          },
        });
      } else {
        await this.prisma.emailAccount.create({
          data: {
            userId: payload.userId,
            email: gmailAddress,
            label: payload.label || `Gmail (${gmailAddress})`,
            provider: 'GMAIL_OAUTH',
            status: 'ACTIVE',
            encryptedCredentials,
          },
        });
      }

      return {
        redirectUrl: `${baseWeb}/email-sync?connected=${encodeURIComponent(gmailAddress)}`,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menghubungkan akun Gmail';
      return {
        redirectUrl: `${baseWeb}/email-sync?error=${encodeURIComponent(msg)}`,
      };
    }
  }

  async updateAccount(userId: string, id: string, input: UpdateEmailAccountInput) {
    const existing = await this.prisma.emailAccount.findFirst({
      where: { id, userId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'EMAIL_ACCOUNT_NOT_FOUND',
        message: 'Akun email tidak ditemukan',
      });
    }

    let nextCreds = existing.encryptedCredentials;
    if (input.appPassword && existing.provider !== 'GMAIL_OAUTH') {
      const nextHost = input.imapHost ?? existing.imapHost ?? 'imap.gmail.com';
      const nextPort = input.imapPort ?? existing.imapPort ?? 993;
      try {
        await verifyImapCredentials({
          host: nextHost,
          port: nextPort,
          secure: existing.imapSecure,
          email: existing.email,
          password: input.appPassword,
        });
      } catch (err) {
        throw new BadRequestException({
          code: 'IMAP_CONNECTION_FAILED',
          message: err instanceof Error ? err.message : 'Gagal memverifikasi App Password baru',
        });
      }
      nextCreds = this.encryptCredentials({ kind: 'imap', appPassword: input.appPassword });
    }

    const updated = await this.prisma.emailAccount.update({
      where: { id: existing.id },
      data: {
        ...(input.label !== undefined ? { label: input.label } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.defaultAccountId !== undefined
          ? { defaultAccountId: input.defaultAccountId }
          : {}),
        ...(input.autoImport !== undefined ? { autoImport: input.autoImport } : {}),
        ...(input.imapHost !== undefined ? { imapHost: input.imapHost } : {}),
        ...(input.imapPort !== undefined ? { imapPort: input.imapPort } : {}),
        encryptedCredentials: nextCreds,
        lastSyncError: null,
      },
      include: {
        defaultAccount: { select: { id: true, name: true, currency: true, institutionName: true } },
        _count: { select: { parsedItems: true } },
      },
    });

    return this.serializeEmailAccount(updated);
  }

  async deleteAccount(userId: string, id: string) {
    const existing = await this.prisma.emailAccount.findFirst({
      where: { id, userId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'EMAIL_ACCOUNT_NOT_FOUND',
        message: 'Akun email tidak ditemukan',
      });
    }
    await this.prisma.emailAccount.update({
      where: { id: existing.id },
      data: { deletedAt: new Date(), status: 'PAUSED' },
    });
    return { deleted: true, id: existing.id };
  }

  async syncAccount(userId: string, emailAccountId: string, input: SyncEmailAccountInput) {
    const emailAcc = await this.prisma.emailAccount.findFirst({
      where: { id: emailAccountId, userId, deletedAt: null },
    });
    if (!emailAcc) {
      throw new NotFoundException({
        code: 'EMAIL_ACCOUNT_NOT_FOUND',
        message: 'Akun email tidak ditemukan',
      });
    }

    const creds = this.decryptCredentials(emailAcc.encryptedCredentials);
    let rawMessages: Array<{
      messageId: string;
      from: string;
      subject: string;
      date: Date;
      body: string;
    }> = [];

    try {
      if (creds.kind === 'gmail_oauth') {
        const env = getEnv();
        let activeTokens: GmailOAuthTokens = {
          accessToken: creds.accessToken,
          refreshToken: creds.refreshToken,
          expiresAt: creds.expiresAt,
        };
        if (Date.now() > activeTokens.expiresAt - 60_000) {
          if (!activeTokens.refreshToken) {
            throw new Error('Refresh token Gmail tidak tersedia. Hubungkan ulang akun Gmail Anda.');
          }
          activeTokens = await refreshGmailToken({
            refreshToken: activeTokens.refreshToken,
            clientId: env.GOOGLE_CLIENT_ID,
            clientSecret: env.GOOGLE_CLIENT_SECRET,
          });
          await this.prisma.emailAccount.update({
            where: { id: emailAcc.id },
            data: {
              encryptedCredentials: this.encryptCredentials({
                kind: 'gmail_oauth',
                ...activeTokens,
              }),
            },
          });
        }
        rawMessages = await fetchRecentGmailBankMessages(
          activeTokens.accessToken,
          input.daysBack,
          input.maxMessages,
        );
      } else {
        rawMessages = await fetchRecentImapMessages(
          {
            host: emailAcc.imapHost || 'imap.gmail.com',
            port: emailAcc.imapPort || 993,
            secure: emailAcc.imapSecure,
            email: emailAcc.email,
            password: creds.appPassword,
          },
          input.daysBack,
          input.maxMessages,
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menyinkronkan email';
      await this.prisma.emailAccount.update({
        where: { id: emailAcc.id },
        data: { status: 'ERROR', lastSyncError: msg },
      });
      throw new BadRequestException({ code: 'EMAIL_SYNC_FAILED', message: msg });
    }

    const [wallets, categories] = await Promise.all([
      this.prisma.account.findMany({
        where: { userId, deletedAt: null, isArchived: false },
        select: { id: true, name: true, institutionName: true, type: true, currency: true },
      }),
      this.prisma.category.findMany({
        where: { userId, deletedAt: null },
        select: { id: true, name: true, type: true },
      }),
    ]);

    let detectedCount = 0;
    let duplicateCount = 0;
    let autoImportedCount = 0;
    let skippedNoiseCount = 0;

    for (const msg of rawMessages) {
      const outcome = await this.processIncomingEmail({
        userId,
        emailAccountId: emailAcc.id,
        defaultAccountId: emailAcc.defaultAccountId,
        autoImport: emailAcc.autoImport,
        messageId: msg.messageId,
        from: msg.from,
        subject: msg.subject,
        body: msg.body,
        receivedAt: msg.date,
        wallets,
        categories,
      });

      if (outcome === 'NOISE') skippedNoiseCount += 1;
      else if (outcome === 'DUPLICATE') duplicateCount += 1;
      else if (outcome === 'AUTO_IMPORTED') {
        detectedCount += 1;
        autoImportedCount += 1;
      } else if (outcome === 'PENDING') {
        detectedCount += 1;
      }
    }

    await this.prisma.emailAccount.update({
      where: { id: emailAcc.id },
      data: {
        status: 'ACTIVE',
        lastSyncedAt: new Date(),
        lastSyncError: null,
        totalParsedCount: { increment: detectedCount },
      },
    });

    return {
      emailAccountId: emailAcc.id,
      email: emailAcc.email,
      scannedMessages: rawMessages.length,
      detectedCount,
      autoImportedCount,
      duplicateCount,
      skippedNoiseCount,
      sampleScanned: rawMessages.slice(0, 5).map((m) => ({
        from: m.from.slice(0, 80),
        subject: m.subject.slice(0, 100),
      })),
    };
  }

  async parseManualEmail(userId: string, input: ParseManualEmailInput) {
    const parsed = parseBankEmail({
      from: input.from,
      subject: input.subject,
      body: input.body,
      receivedAt: input.receivedAt ?? new Date(),
    });

    if (!parsed.isTransaction) {
      return {
        parsed,
        savedItem: null,
      };
    }

    const [wallets, categories] = await Promise.all([
      this.prisma.account.findMany({
        where: { userId, deletedAt: null, isArchived: false },
        select: { id: true, name: true, institutionName: true, type: true, currency: true },
      }),
      this.prisma.category.findMany({
        where: { userId, deletedAt: null },
        select: { id: true, name: true, type: true },
      }),
    ]);

    if (!input.saveToQueue) {
      return { parsed, savedItem: null };
    }

    const dedupeHash = this.buildDedupeHash(
      parsed.detectedBank,
      parsed.type,
      parsed.amount,
      parsed.transactionDate,
      parsed.referenceNumber ?? parsed.merchant,
    );

    const existingDup = await this.prisma.emailParsedTransaction.findFirst({
      where: { userId, dedupeHash },
    });

    const suggestedAccountId = this.matchWallet(
      wallets,
      parsed.detectedBank,
      null,
    );
    const learnedCategoryId = await this.findLearnedCategoryForMerchant(
      userId,
      parsed.merchant,
      parsed.type,
    );
    const suggestedCategoryId =
      learnedCategoryId ??
      this.matchCategory(categories, parsed.categoryHint, parsed.type);

    const created = await this.prisma.emailParsedTransaction.create({
      data: {
        userId,
        emailAccountId: input.emailAccountId ?? null,
        messageId: null,
        dedupeHash,
        senderEmail: input.from.slice(0, 255),
        subject: input.subject.slice(0, 300),
        receivedAt: input.receivedAt ?? new Date(),
        rawSnippet: input.body.slice(0, 300),
        detectedBank: parsed.detectedBank,
        institutionId: parsed.institutionId,
        institutionType: parsed.institutionType,
        bankColor: parsed.bankColor,
        type: parsed.type,
        amount: parsed.amount,
        currency: parsed.currency,
        transactionDate: new Date(`${parsed.transactionDate}T00:00:00Z`),
        merchant: parsed.merchant,
        referenceNumber: parsed.referenceNumber,
        accountMask: parsed.accountMask,
        note: parsed.note,
        suggestedAccountId,
        suggestedCategoryId,
        confidence: parsed.confidence,
        status: existingDup ? 'DUPLICATE' : 'PENDING',
      },
      include: {
        emailAccount: { select: { id: true, email: true, label: true, provider: true } },
      },
    });

    return {
      parsed,
      savedItem: this.serializeParsedItem(created),
    };
  }

  async listParsedItems(userId: string, query: EmailItemsQueryInput) {
    const rows = await this.prisma.emailParsedTransaction.findMany({
      where: {
        userId,
        ...(query.status ? { status: query.status } : {}),
        ...(query.emailAccountId ? { emailAccountId: query.emailAccountId } : {}),
        ...(query.type ? { type: query.type } : {}),
        ...(query.bank
          ? { detectedBank: { contains: query.bank, mode: 'insensitive' } }
          : {}),
      },
      include: {
        emailAccount: { select: { id: true, email: true, label: true, provider: true } },
      },
      orderBy: [{ receivedAt: 'desc' }, { createdAt: 'desc' }],
      take: query.limit,
    });

    return rows.map((r) => this.serializeParsedItem(r));
  }

  async confirmParsedItem(
    userId: string,
    id: string,
    input: ConfirmEmailTransactionInput,
  ) {
    const item = await this.prisma.emailParsedTransaction.findFirst({
      where: { id, userId },
    });
    if (!item) {
      throw new NotFoundException({
        code: 'EMAIL_ITEM_NOT_FOUND',
        message: 'Data transaksi email tidak ditemukan',
      });
    }
    if (item.status === 'IMPORTED' && item.linkedTransactionId) {
      throw new BadRequestException({
        code: 'ALREADY_IMPORTED',
        message: 'Transaksi email ini sudah pernah dicatat',
      });
    }
    if (!this.transactionsService) {
      throw new BadRequestException({
        code: 'TRANSACTION_SERVICE_UNAVAILABLE',
        message: 'Layanan transaksi tidak tersedia',
      });
    }

    const tx = await this.transactionsService.create(
      userId,
      {
        accountId: input.accountId,
        categoryId: input.categoryId,
        type: input.type,
        amount: input.amount,
        currency: input.currency,
        exchangeRate: '1',
        date: input.date,
        merchant: input.merchant ?? item.merchant,
        note: input.note ?? item.note ?? `[Email ${item.detectedBank}] ${item.subject}`,
      },
      'EMAIL_SYNC',
    );

    const updated = await this.prisma.emailParsedTransaction.update({
      where: { id: item.id },
      data: {
        status: 'IMPORTED',
        linkedTransactionId: tx.id,
        suggestedAccountId: input.accountId,
        suggestedCategoryId: input.categoryId,
        type: input.type,
        amount: toFixedMoneyString(input.amount),
        merchant: input.merchant ?? item.merchant,
      },
      include: {
        emailAccount: { select: { id: true, email: true, label: true, provider: true } },
      },
    });

    return {
      item: this.serializeParsedItem(updated),
      transactionId: tx.id,
    };
  }

  async confirmAllPending(userId: string) {
    const pending = await this.prisma.emailParsedTransaction.findMany({
      where: { userId, status: 'PENDING' },
      orderBy: { transactionDate: 'asc' },
    });

    const [wallets, categories] = await Promise.all([
      this.prisma.account.findMany({
        where: { userId, deletedAt: null, isArchived: false },
        select: { id: true, name: true, institutionName: true },
      }),
      this.prisma.category.findMany({
        where: { userId, deletedAt: null },
        select: { id: true, name: true, type: true },
      }),
    ]);

    const fallbackWalletId = wallets[0]?.id;
    let importedCount = 0;
    let skippedCount = 0;

    for (const item of pending) {
      const accountId = item.suggestedAccountId ?? fallbackWalletId;
      const categoryId =
        item.suggestedCategoryId ??
        categories.find((c) => c.type === item.type)?.id;

      if (!accountId || !categoryId || (item.type !== 'INCOME' && item.type !== 'EXPENSE')) {
        skippedCount += 1;
        continue;
      }

      try {
        await this.confirmParsedItem(userId, item.id, {
          accountId,
          categoryId,
          type: item.type,
          amount: toFixedMoneyString(item.amount.toString()),
          currency: item.currency,
          date: item.transactionDate,
          merchant: item.merchant,
          note: item.note ?? undefined,
        });
        importedCount += 1;
      } catch {
        skippedCount += 1;
      }
    }

    return { importedCount, skippedCount };
  }

  async ignoreParsedItem(userId: string, id: string) {
    const item = await this.prisma.emailParsedTransaction.findFirst({
      where: { id, userId },
    });
    if (!item) {
      throw new NotFoundException({
        code: 'EMAIL_ITEM_NOT_FOUND',
        message: 'Data transaksi email tidak ditemukan',
      });
    }
    const updated = await this.prisma.emailParsedTransaction.update({
      where: { id: item.id },
      data: { status: 'IGNORED' },
      include: {
        emailAccount: { select: { id: true, email: true, label: true, provider: true } },
      },
    });
    return this.serializeParsedItem(updated);
  }

  async deleteParsedItem(userId: string, id: string) {
    const item = await this.prisma.emailParsedTransaction.findFirst({
      where: { id, userId },
    });
    if (!item) {
      throw new NotFoundException({
        code: 'EMAIL_ITEM_NOT_FOUND',
        message: 'Data transaksi email tidak ditemukan',
      });
    }
    await this.prisma.emailParsedTransaction.delete({ where: { id: item.id } });
    return { deleted: true, id: item.id };
  }

  private async processIncomingEmail(params: {
    userId: string;
    emailAccountId: string;
    defaultAccountId: string | null;
    autoImport: boolean;
    messageId: string;
    from: string;
    subject: string;
    body: string;
    receivedAt: Date;
    wallets: Array<{ id: string; name: string; institutionName: string | null }>;
    categories: Array<{ id: string; name: string; type: string }>;
  }): Promise<'NOISE' | 'DUPLICATE' | 'PENDING' | 'AUTO_IMPORTED'> {
    // Cek messageId agar tidak memproses email yang sama 2x
    if (params.messageId) {
      const byMsgId = await this.prisma.emailParsedTransaction.findFirst({
        where: { userId: params.userId, messageId: params.messageId },
        select: { id: true },
      });
      if (byMsgId) return 'DUPLICATE';
    }

    const parsed = parseBankEmail({
      from: params.from,
      subject: params.subject,
      body: params.body,
      receivedAt: params.receivedAt,
    });
    if (!parsed.isTransaction) return 'NOISE';

    const dedupeHash = this.buildDedupeHash(
      parsed.detectedBank,
      parsed.type,
      parsed.amount,
      parsed.transactionDate,
      parsed.referenceNumber ?? parsed.merchant,
    );

    const existingDup = await this.prisma.emailParsedTransaction.findFirst({
      where: { userId: params.userId, dedupeHash },
      select: { id: true },
    });
    if (existingDup) return 'DUPLICATE';

    const suggestedAccountId = this.matchWallet(
      params.wallets,
      parsed.detectedBank,
      params.defaultAccountId,
    );
    const learnedCategoryId = await this.findLearnedCategoryForMerchant(
      params.userId,
      parsed.merchant,
      parsed.type,
    );
    const suggestedCategoryId =
      learnedCategoryId ??
      this.matchCategory(params.categories, parsed.categoryHint, parsed.type);

    const saved = await this.prisma.emailParsedTransaction.create({
      data: {
        userId: params.userId,
        emailAccountId: params.emailAccountId,
        messageId: params.messageId.slice(0, 255),
        dedupeHash,
        senderEmail: params.from.slice(0, 255),
        subject: params.subject.slice(0, 300),
        receivedAt: params.receivedAt,
        rawSnippet: params.body.slice(0, 300),
        detectedBank: parsed.detectedBank,
        institutionId: parsed.institutionId,
        institutionType: parsed.institutionType,
        bankColor: parsed.bankColor,
        type: parsed.type,
        amount: parsed.amount,
        currency: parsed.currency,
        transactionDate: new Date(`${parsed.transactionDate}T00:00:00Z`),
        merchant: parsed.merchant,
        referenceNumber: parsed.referenceNumber,
        accountMask: parsed.accountMask,
        note: parsed.note,
        suggestedAccountId,
        suggestedCategoryId,
        confidence: parsed.confidence,
        status: 'PENDING',
      },
    });

    if (params.autoImport && suggestedAccountId && suggestedCategoryId && this.transactionsService) {
      try {
        await this.confirmParsedItem(params.userId, saved.id, {
          accountId: suggestedAccountId,
          categoryId: suggestedCategoryId,
          type: parsed.type,
          amount: parsed.amount,
          currency: parsed.currency,
          date: new Date(`${parsed.transactionDate}T00:00:00Z`),
          merchant: parsed.merchant,
          note: parsed.note,
        });
        return 'AUTO_IMPORTED';
      } catch {
        return 'PENDING';
      }
    }

    return 'PENDING';
  }

  private matchWallet(
    wallets: Array<{ id: string; name: string; institutionName: string | null }>,
    detectedBank: string,
    defaultAccountId: string | null,
  ): string | null {
    const bankLower = detectedBank.toLowerCase();
    const tokens = bankLower.split(/\s+/).filter((t) => t.length >= 3 && t !== 'bank');

    const matched = wallets.find((w) => {
      const hay = `${w.name} ${w.institutionName ?? ''}`.toLowerCase();
      if (hay.includes(bankLower)) return true;
      return tokens.some((tk) => hay.includes(tk));
    });

    if (matched) return matched.id;
    if (defaultAccountId && wallets.some((w) => w.id === defaultAccountId)) {
      return defaultAccountId;
    }
    return wallets[0]?.id ?? null;
  }

  /**
   * Belajar dari riwayat kategori transaksi yang pernah diedit user untuk merchant yang sama.
   */
  private async findLearnedCategoryForMerchant(
    userId: string,
    merchant: string,
    type: 'INCOME' | 'EXPENSE',
  ): Promise<string | null> {
    const cleaned = merchant.trim();
    if (cleaned.length < 3 || /^transaksi\s|^pemasukan\s/i.test(cleaned)) {
      return null;
    }
    try {
      const recent = await this.prisma.transaction.findFirst({
        where: {
          userId,
          deletedAt: null,
          type,
          categoryId: { not: null },
          merchant: { equals: cleaned, mode: 'insensitive' },
        },
        orderBy: { updatedAt: 'desc' },
        select: { categoryId: true },
      });
      return recent?.categoryId ?? null;
    } catch {
      return null;
    }
  }

  private matchCategory(
    categories: Array<{ id: string; name: string; type: string }>,
    hint: string,
    type: 'INCOME' | 'EXPENSE',
  ): string | null {
    const sameType = categories.filter((c) => c.type === type);
    const hintLower = hint.toLowerCase();
    const exact = sameType.find((c) => c.name.toLowerCase() === hintLower);
    if (exact) return exact.id;
    const includesMatch = sameType.find(
      (c) =>
        c.name.toLowerCase().includes(hintLower) || hintLower.includes(c.name.toLowerCase()),
    );
    if (includesMatch) return includesMatch.id;
    const partial = sameType.find((c) =>
      hintLower.split(/[\s&]+/).some((w) => w.length >= 3 && c.name.toLowerCase().includes(w)),
    );
    return partial?.id ?? sameType[0]?.id ?? null;
  }

  private buildDedupeHash(
    bank: string,
    type: string,
    amount: string,
    dateIso: string,
    refOrMerchant: string,
  ): string {
    return sha256(
      `${bank.toLowerCase()}|${type}|${amount}|${dateIso}|${refOrMerchant.toLowerCase().trim()}`,
    );
  }

  private encryptCredentials(creds: StoredCredentials): string {
    const env = getEnv();
    return encryptSensitiveText(JSON.stringify(creds), env.DATA_ENCRYPTION_KEY);
  }

  private decryptCredentials(payload: string): StoredCredentials {
    const env = getEnv();
    return JSON.parse(decryptSensitiveText(payload, env.DATA_ENCRYPTION_KEY)) as StoredCredentials;
  }

  private resolveGmailRedirectUri(): string {
    const env = getEnv();
    if (env.GOOGLE_GMAIL_REDIRECT_URI) return env.GOOGLE_GMAIL_REDIRECT_URI;
    const prefix = env.API_PREFIX.replace(/^\/|\/$/g, '');
    return `http://localhost:${env.API_PORT}/${prefix}/email-sync/oauth/gmail/callback`;
  }

  private signOAuthState(payload: { userId: string; label: string; exp: number }): string {
    const env = getEnv();
    const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const sig = crypto
      .createHmac('sha256', env.JWT_ACCESS_SECRET)
      .update(data)
      .digest('base64url');
    return `${data}.${sig}`;
  }

  private verifyOAuthState(state: string): { userId: string; label: string; exp: number } {
    const env = getEnv();
    const [data, sig] = state.split('.');
    if (!data || !sig) throw new Error('State OAuth tidak valid');
    const expected = crypto
      .createHmac('sha256', env.JWT_ACCESS_SECRET)
      .update(data)
      .digest('base64url');
    if (sig !== expected) throw new Error('Tanda tangan state OAuth tidak cocok');
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as {
      userId: string;
      label: string;
      exp: number;
    };
    if (!parsed.exp || Date.now() > parsed.exp) {
      throw new Error('Sesi otorisasi Gmail kedaluwarsa, silakan coba lagi');
    }
    return parsed;
  }

  private serializeEmailAccount(a: {
    id: string;
    email: string;
    label: string;
    provider: string;
    status: string;
    imapHost: string | null;
    imapPort: number | null;
    imapSecure: boolean;
    defaultAccountId: string | null;
    defaultAccount?: { id: string; name: string; currency: string; institutionName: string | null } | null;
    autoImport: boolean;
    lastSyncedAt: Date | null;
    lastSyncError: string | null;
    totalParsedCount: number;
    createdAt: Date;
    _count?: { parsedItems: number };
  }) {
    return {
      id: a.id,
      email: a.email,
      label: a.label,
      provider: a.provider,
      status: a.status,
      imapHost: a.imapHost,
      imapPort: a.imapPort,
      imapSecure: a.imapSecure,
      defaultAccountId: a.defaultAccountId,
      defaultAccount: a.defaultAccount ?? null,
      autoImport: a.autoImport,
      lastSyncedAt: a.lastSyncedAt ? a.lastSyncedAt.toISOString() : null,
      lastSyncError: a.lastSyncError,
      totalParsedCount: a.totalParsedCount,
      itemsCount: a._count?.parsedItems ?? 0,
      createdAt: a.createdAt.toISOString(),
    };
  }

  private serializeParsedItem(item: {
    id: string;
    emailAccountId: string | null;
    linkedTransactionId: string | null;
    senderEmail: string;
    subject: string;
    receivedAt: Date;
    rawSnippet: string | null;
    detectedBank: string;
    institutionId: string | null;
    institutionType: string;
    bankColor: string;
    type: string;
    amount: { toString(): string };
    currency: string;
    transactionDate: Date;
    merchant: string;
    referenceNumber: string | null;
    accountMask: string | null;
    note: string | null;
    suggestedAccountId: string | null;
    suggestedCategoryId: string | null;
    confidence: number;
    status: string;
    emailAccount?: { id: string; email: string; label: string; provider: string } | null;
  }) {
    return {
      id: item.id,
      emailAccountId: item.emailAccountId,
      emailAccount: item.emailAccount ?? null,
      linkedTransactionId: item.linkedTransactionId,
      senderEmail: item.senderEmail,
      subject: item.subject,
      receivedAt: item.receivedAt.toISOString(),
      rawSnippet: item.rawSnippet,
      detectedBank: item.detectedBank,
      institutionId: item.institutionId,
      institutionType: item.institutionType,
      bankColor: item.bankColor,
      type: item.type as 'INCOME' | 'EXPENSE',
      amount: toFixedMoneyString(item.amount.toString()),
      currency: item.currency,
      transactionDate: item.transactionDate.toISOString().slice(0, 10),
      merchant: item.merchant,
      referenceNumber: item.referenceNumber,
      accountMask: item.accountMask,
      note: item.note,
      suggestedAccountId: item.suggestedAccountId,
      suggestedCategoryId: item.suggestedCategoryId,
      confidence: item.confidence,
      status: item.status,
    };
  }
}
