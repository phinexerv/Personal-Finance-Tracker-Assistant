import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AssistantSseEvent } from '@fintrack/shared';
import { LlmAdapterFactory } from './adapters/llm-adapter.factory';
import { parseIndonesianNaturalAmount } from './adapters/mock-llm.adapter';
import { AssistantToolsService } from './assistant-tools.service';
import { AssistantService } from './assistant.service';

describe('AssistantService & Tool Calling Confirmation Gate', () => {
  const prismaMock = {
    conversation: {
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    message: {
      create: vi.fn(),
      findMany: vi.fn(),
    },
    account: {
      findMany: vi.fn(),
    },
    category: {
      findMany: vi.fn(),
    },
    transaction: {
      findFirst: vi.fn(),
    },
    aiPendingAction: {
      create: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
    },
    aiUsageLog: {
      count: vi.fn(),
      create: vi.fn(),
    },
  };

  const txServiceMock = { create: vi.fn() };
  const budgetsMock = { upsert: vi.fn(), findForPeriod: vi.fn() };
  const goalsMock = { create: vi.fn(), findAll: vi.fn() };

  let toolsService: AssistantToolsService;
  let assistantService: AssistantService;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.AI_PROVIDER = 'mock';
    toolsService = new AssistantToolsService(
      prismaMock as never,
      txServiceMock as never,
      budgetsMock as never,
      goalsMock as never,
    );
    assistantService = new AssistantService(
      prismaMock as never,
      new LlmAdapterFactory(),
      toolsService,
    );
  });

  it('parses natural Indonesian amounts accurately', () => {
    expect(parseIndonesianNaturalAmount('tadi makan siang 35 ribu pakai gopay')).toBe('35000.00');
    expect(parseIndonesianNaturalAmount('terima gaji 10,5 juta')).toBe('10500000.00');
    expect(parseIndonesianNaturalAmount('beli kopi 28rb')).toBe('28000.00');
  });

  it('requires user confirmation before writing natural language transaction to DB', async () => {
    prismaMock.aiUsageLog.count.mockResolvedValue(0);
    prismaMock.conversation.create.mockResolvedValue({ id: 'conv-1', userId: 'user-1' });
    prismaMock.message.create.mockImplementation(async ({ data }: { data: { content: string } }) => ({
      id: 'msg-1',
      ...data,
    }));
    prismaMock.message.findMany.mockResolvedValue([
      { role: 'USER', content: 'tadi makan siang 35 ribu pakai gopay', toolName: null },
    ]);
    prismaMock.account.findMany.mockResolvedValue([
      { id: 'acc-gopay', name: 'GoPay', currency: 'IDR' },
    ]);
    prismaMock.category.findMany.mockResolvedValue([
      { id: 'cat-food', name: 'Makan & Minum', type: 'EXPENSE' },
    ]);
    prismaMock.aiPendingAction.create.mockResolvedValue({
      id: 'act-1',
      actionType: 'CREATE_TRANSACTION',
      previewSummary: 'Preview transaksi',
      expiresAt: new Date(Date.now() + 900_000),
    });

    const events: AssistantSseEvent[] = [];
    await assistantService.streamChat(
      'user-1',
      { message: 'tadi makan siang 35 ribu pakai gopay' },
      (ev) => events.push(ev),
    );

    // Pastikan transaksi BELUM langsung masuk ke database sebelum konfirmasi!
    expect(txServiceMock.create).not.toHaveBeenCalled();
    expect(events.some((e) => e.type === 'action_required')).toBe(true);
    expect(events.some((e) => e.type === 'done')).toBe(true);

    // Sekarang simulasi pengguna klik Konfirmasi
    prismaMock.aiPendingAction.findFirst.mockResolvedValue({
      id: 'act-1',
      userId: 'user-1',
      actionType: 'CREATE_TRANSACTION',
      status: 'PENDING',
      expiresAt: new Date(Date.now() + 900_000),
      payload: {
        type: 'EXPENSE',
        amount: '35000.00',
        currency: 'IDR',
        accountId: 'acc-gopay',
        categoryId: 'cat-food',
        merchant: 'makan siang',
        date: '2026-05-01',
        source: 'AI_CHAT',
      },
    });
    txServiceMock.create.mockResolvedValue({ id: 'tx-new' });

    const confirmed = await toolsService.confirmPendingAction('user-1', 'act-1');
    expect(confirmed.status).toBe('CONFIRMED');
    expect(txServiceMock.create).toHaveBeenCalledTimes(1);
  });

  it('uses classifyMerchant skill to categorize warteg, burjo, warung makan, and SPBU', async () => {
    prismaMock.transaction.findFirst.mockResolvedValue(null);
    prismaMock.category.findMany.mockResolvedValue([
      { id: 'cat-food', name: 'Makan & Minum', type: 'EXPENSE' },
      { id: 'cat-transport', name: 'Transportasi', type: 'EXPENSE' },
      { id: 'cat-other', name: 'Pengeluaran Lainnya', type: 'EXPENSE' },
    ]);

    const wartegRes = await toolsService.executeTool('user-1', 'conv-1', 'classifyMerchant', {
      merchant: 'WARTEG BAHARI',
      context: 'Notifikasi QRIS Warung Makan / Warteg Rp 22.000',
      type: 'EXPENSE',
    });
    expect(wartegRes.data.categoryName).toBe('Makan & Minum');
    expect(wartegRes.data.categoryId).toBe('cat-food');

    const burjoRes = await toolsService.executeTool('user-1', 'conv-1', 'classifyMerchant', {
      merchant: 'BURJO BORNEO',
      type: 'EXPENSE',
    });
    expect(burjoRes.data.categoryName).toBe('Makan & Minum');

    const spbuRes = await toolsService.executeTool('user-1', 'conv-1', 'classifyMerchant', {
      merchant: 'SPBU 34.12801 TEBET',
      type: 'EXPENSE',
    });
    expect(spbuRes.data.categoryName).toBe('Transportasi');
    expect(spbuRes.data.categoryId).toBe('cat-transport');
  });
});
