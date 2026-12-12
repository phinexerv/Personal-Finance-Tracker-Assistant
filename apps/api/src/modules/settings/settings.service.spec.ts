import bcrypt from 'bcryptjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SettingsService } from './settings.service';

describe('SettingsService (UU PDP)', () => {
  const prismaMock = {
    user: { findUnique: vi.fn(), delete: vi.fn() },
    attachment: { findMany: vi.fn() },
  };
  const storageMock = { deleteFile: vi.fn().mockResolvedValue(undefined) };
  const auditMock = { log: vi.fn().mockResolvedValue(undefined) };

  let service: SettingsService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new SettingsService(prismaMock as never, storageMock as never, auditMock as never);
  });

  it('rejects permanent account deletion without exact "HAPUS AKUN" confirmation', async () => {
    await expect(service.deleteAccountPermanently('user-1', 'hapus', 'Pass123!')).rejects.toThrow();
  });

  it('deletes account and cleans up stored receipt files after password verification', async () => {
    const hash = await bcrypt.hash('ValidPass1!', 4);
    prismaMock.user.findUnique.mockResolvedValue({
      id: 'user-1',
      authProvider: 'LOCAL',
      passwordHash: hash,
    });
    prismaMock.attachment.findMany.mockResolvedValue([{ storageKey: 'user-1/receipt.jpg' }]);
    prismaMock.user.delete.mockResolvedValue({ id: 'user-1' });

    const res = await service.deleteAccountPermanently('user-1', 'HAPUS AKUN', 'ValidPass1!');
    expect(res.deleted).toBe(true);
    expect(storageMock.deleteFile).toHaveBeenCalledWith('user-1/receipt.jpg');
    expect(auditMock.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'UU_PDP_ACCOUNT_DELETED' }),
    );
  });
});
