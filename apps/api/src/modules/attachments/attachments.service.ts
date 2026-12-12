import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { StorageService } from '../../storage/storage.service';

@Injectable()
export class AttachmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  async upload(
    userId: string,
    file: Express.Multer.File | undefined,
    transactionId?: string,
  ) {
    if (!file) {
      throw new BadRequestException({ code: 'FILE_REQUIRED', message: 'File struk wajib diunggah' });
    }

    if (transactionId) {
      const tx = await this.prisma.transaction.findFirst({
        where: { id: transactionId, userId, deletedAt: null },
      });
      if (!tx) {
        throw new NotFoundException({
          code: 'TRANSACTION_NOT_FOUND',
          message: 'Transaksi tidak ditemukan',
        });
      }
    }

    const stored = await this.storage.saveReceiptFile(userId, file);
    return this.prisma.attachment.create({
      data: {
        userId,
        transactionId: transactionId ?? null,
        fileName: stored.fileName,
        mimeType: stored.mimeType,
        sizeBytes: stored.sizeBytes,
        storageKey: stored.storageKey,
      },
      select: {
        id: true,
        transactionId: true,
        fileName: true,
        mimeType: true,
        sizeBytes: true,
        createdAt: true,
      },
    });
  }

  async getDownload(userId: string, id: string) {
    const attachment = await this.prisma.attachment.findFirst({
      where: { id, userId, deletedAt: null },
    });
    if (!attachment) {
      throw new NotFoundException({ code: 'ATTACHMENT_NOT_FOUND', message: 'Lampiran tidak ditemukan' });
    }
    const buffer = await this.storage.readFile(attachment.storageKey);
    return { attachment, buffer };
  }

  async remove(userId: string, id: string) {
    const attachment = await this.prisma.attachment.findFirst({
      where: { id, userId, deletedAt: null },
    });
    if (!attachment) {
      throw new NotFoundException({ code: 'ATTACHMENT_NOT_FOUND', message: 'Lampiran tidak ditemukan' });
    }
    await this.prisma.attachment.update({
      where: { id: attachment.id },
      data: { deletedAt: new Date() },
    });
    await this.storage.deleteFile(attachment.storageKey);
    return { deleted: true, id: attachment.id };
  }
}
