import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { getEnv } from '../config/env';

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export interface StoredFileResult {
  storageKey: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

@Injectable()
export class StorageService {
  private get baseDir(): string {
    const configured = getEnv().STORAGE_LOCAL_DIR;
    if (process.env.VERCEL && !path.isAbsolute(configured)) {
      return path.join('/tmp', 'fintrack-uploads');
    }
    return path.resolve(process.cwd(), configured);
  }

  async saveReceiptFile(
    userId: string,
    file: { originalname: string; mimetype: string; size: number; buffer: Buffer },
  ): Promise<StoredFileResult> {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      throw new BadRequestException({
        code: 'UNSUPPORTED_FILE_TYPE',
        message: 'Format file tidak didukung. Gunakan JPG, PNG, WebP, atau PDF.',
      });
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      throw new BadRequestException({
        code: 'FILE_TOO_LARGE',
        message: 'Ukuran file maksimal 5 MB',
      });
    }

    const ext = path.extname(file.originalname).toLowerCase().replace(/[^.a-z0-9]/g, '') || '.bin';
    const randomName = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`;
    const storageKey = `${userId}/${randomName}`;
    const fullPath = path.join(this.baseDir, storageKey);

    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, file.buffer);

    return {
      storageKey,
      fileName: path.basename(file.originalname).slice(0, 255),
      mimeType: file.mimetype,
      sizeBytes: file.size,
    };
  }

  async readFile(storageKey: string): Promise<Buffer> {
    const safePath = path.resolve(this.baseDir, storageKey);
    if (!safePath.startsWith(this.baseDir)) {
      throw new BadRequestException({ code: 'INVALID_PATH', message: 'Path file tidak valid' });
    }
    try {
      return await fs.readFile(safePath);
    } catch {
      throw new NotFoundException({ code: 'FILE_NOT_FOUND', message: 'File tidak ditemukan' });
    }
  }

  async deleteFile(storageKey: string): Promise<void> {
    const safePath = path.resolve(this.baseDir, storageKey);
    if (!safePath.startsWith(this.baseDir)) return;
    await fs.rm(safePath, { force: true });
  }
}
