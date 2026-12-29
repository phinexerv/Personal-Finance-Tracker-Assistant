import { Prisma } from '@fintrack/db';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EmailSyncService } from './email-sync.service';

describe('EmailSyncService', () => {
  const prismaMock = {
    emailAccount: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    emailParsedTransaction: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    account: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
    },
    category: {
      findMany: vi.fn(),
    },
    transaction: {
      findFirst: vi.fn().mockResolvedValue(null),
    },
  };

  const transactionsMock = {
    create: vi.fn().mockResolvedValue({ id: 'tx-email-1' }),
  };

  let service: EmailSyncService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new EmailSyncService(prismaMock as never, transactionsMock as never);
  });

  it('parses manual bank email, detects BCA & matches BCA wallet automatically', async () => {
    prismaMock.account.findMany.mockResolvedValue([
      { id: 'acc-cash', name: 'Dompet Tunai', institutionName: null, type: 'CASH', currency: 'IDR' },
      { id: 'acc-bca', name: 'Tabungan BCA', institutionName: 'BCA', type: 'BANK', currency: 'IDR' },
    ]);
    prismaMock.category.findMany.mockResolvedValue([
      { id: 'cat-food', name: 'Makan & Minum', type: 'EXPENSE' },
      { id: 'cat-transport', name: 'Transportasi', type: 'EXPENSE' },
      { id: 'cat-other', name: 'Pengeluaran Lainnya', type: 'EXPENSE' },
    ]);
    prismaMock.emailParsedTransaction.findFirst.mockResolvedValue(null);
    prismaMock.emailParsedTransaction.create.mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) => ({
        id: 'parsed-1',
        ...data,
        amount: new Prisma.Decimal(String(data.amount)),
        emailAccount: null,
        linkedTransactionId: null,
      }),
    );

    const result = await service.parseManualEmail('user-1', {
      from: 'BCA <bca@bca.co.id>',
      subject: 'Pembayaran QRIS Berhasil',
      body: 'Transaksi QRIS di STARBUCKS INDONESIA\nNominal: Rp 65.000\nTanggal: 27/12/2026',
      saveToQueue: true,
    });

    expect(result.parsed.isTransaction).toBe(true);
    expect(result.parsed.detectedBank).toBe('BCA');
    expect(result.savedItem?.suggestedAccountId).toBe('acc-bca');
    expect(result.savedItem?.suggestedCategoryId).toBe('cat-food');
    expect(result.savedItem?.amount).toBe('65000.00');
  });

  it('confirms parsed email item and creates linked transaction with EMAIL_SYNC source', async () => {
    prismaMock.emailParsedTransaction.findFirst.mockResolvedValue({
      id: 'parsed-1',
      userId: 'user-1',
      status: 'PENDING',
      linkedTransactionId: null,
      detectedBank: 'Bank Mandiri',
      subject: 'Dana Masuk',
      merchant: 'PT MAJU',
      note: '[Bank Mandiri] Dana Masuk',
    });
    prismaMock.emailParsedTransaction.update.mockResolvedValue({
      id: 'parsed-1',
      emailAccountId: null,
      emailAccount: null,
      linkedTransactionId: 'tx-email-1',
      senderEmail: 'noreply@bankmandiri.co.id',
      subject: 'Dana Masuk',
      receivedAt: new Date('2026-12-27T00:00:00Z'),
      rawSnippet: 'Dana masuk',
      detectedBank: 'Bank Mandiri',
      institutionId: 'bank-mandiri',
      institutionType: 'BANK',
      bankColor: '#003D79',
      type: 'INCOME',
      amount: new Prisma.Decimal('5000000.00'),
      currency: 'IDR',
      transactionDate: new Date('2026-12-27T00:00:00Z'),
      merchant: 'PT MAJU',
      referenceNumber: null,
      accountMask: null,
      note: '[Bank Mandiri] Dana Masuk',
      suggestedAccountId: '00000000-0000-0000-0000-000000000001',
      suggestedCategoryId: '00000000-0000-0000-0000-000000000002',
      confidence: 95,
      status: 'IMPORTED',
    });

    const res = await service.confirmParsedItem('user-1', 'parsed-1', {
      accountId: '00000000-0000-0000-0000-000000000001',
      categoryId: '00000000-0000-0000-0000-000000000002',
      type: 'INCOME',
      amount: '5000000',
      currency: 'IDR',
      date: new Date('2026-12-27T00:00:00Z'),
    });

    expect(transactionsMock.create).toHaveBeenCalledWith(
      'user-1',
      expect.objectContaining({
        type: 'INCOME',
        amount: '5000000',
      }),
      'EMAIL_SYNC',
    );
    expect(res.transactionId).toBe('tx-email-1');
    expect(res.item.status).toBe('IMPORTED');
  });
});
