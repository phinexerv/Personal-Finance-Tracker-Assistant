import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@fintrack/db';
import Decimal from 'decimal.js';
import { z } from 'zod';
import { toFixedMoneyString } from '@fintrack/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  mapCsvRows,
  parseCsvContent,
  type CsvColumnMapping,
  type ParsedCsvRow,
} from './csv-parser.util';

export const csvMappingSchema = z
  .object({
    dateColumn: z.string().min(1),
    descriptionColumn: z.string().min(1),
    amountColumn: z.string().optional(),
    debitColumn: z.string().optional(),
    creditColumn: z.string().optional(),
    typeColumn: z.string().optional(),
    merchantColumn: z.string().optional(),
    defaultExpenseCategoryId: z.string().uuid().optional(),
    defaultIncomeCategoryId: z.string().uuid().optional(),
  })
  .refine((m) => Boolean(m.amountColumn || m.debitColumn || m.creditColumn), {
    message: 'Harus menentukan amountColumn atau debitColumn/creditColumn',
  });

@Injectable()
export class ImportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async previewCsv(
    userId: string,
    file: Express.Multer.File | undefined,
    accountId?: string,
    mappingRaw?: string,
  ) {
    if (!file) {
      throw new BadRequestException({ code: 'FILE_REQUIRED', message: 'File CSV wajib diunggah' });
    }

    const content = file.buffer.toString('utf8');
    const { headers, rows } = parseCsvContent(content);
    if (headers.length === 0) {
      throw new BadRequestException({
        code: 'EMPTY_CSV',
        message: 'File CSV kosong atau tidak memiliki header',
      });
    }

    let duplicateCount = 0;
    let validCount = 0;
    let errorCount = 0;
    let parsedPreview: Array<Record<string, unknown>> = [];

    if (accountId && mappingRaw) {
      const mapping = this.parseMapping(mappingRaw);
      const { parsed, errors } = mapCsvRows(accountId, rows, mapping);
      errorCount = errors.length;

      const hashes = parsed.map((p) => p.dedupeHash);
      const existing = hashes.length
        ? await this.prisma.transaction.findMany({
            where: { userId, dedupeHash: { in: hashes }, deletedAt: null },
            select: { dedupeHash: true },
          })
        : [];
      const existingSet = new Set(existing.map((e) => e.dedupeHash));
      const seenInFile = new Set<string>();

      parsedPreview = parsed.slice(0, 20).map((row) => {
        const isDuplicate = existingSet.has(row.dedupeHash) || seenInFile.has(row.dedupeHash);
        seenInFile.add(row.dedupeHash);
        return { ...row, isDuplicate };
      });

      const seenAll = new Set<string>();
      for (const row of parsed) {
        if (existingSet.has(row.dedupeHash) || seenAll.has(row.dedupeHash)) {
          duplicateCount += 1;
        } else {
          seenAll.add(row.dedupeHash);
          validCount += 1;
        }
      }
    }

    return {
      fileName: file.originalname,
      headers,
      totalRows: rows.length,
      sampleRows: rows.slice(0, 10),
      ...(accountId && mappingRaw
        ? {
            analysis: {
              validNewRows: validCount,
              duplicateRows: duplicateCount,
              errorRows: errorCount,
              preview: parsedPreview,
            },
          }
        : {}),
    };
  }

  async commitCsv(
    userId: string,
    file: Express.Multer.File | undefined,
    accountId: string,
    mappingRaw: string,
  ) {
    if (!file) {
      throw new BadRequestException({ code: 'FILE_REQUIRED', message: 'File CSV wajib diunggah' });
    }

    const account = await this.prisma.account.findFirst({
      where: { id: accountId, userId, deletedAt: null },
    });
    if (!account) {
      throw new NotFoundException({ code: 'ACCOUNT_NOT_FOUND', message: 'Dompet tidak ditemukan' });
    }

    const mapping = this.parseMapping(mappingRaw);
    const { rows } = parseCsvContent(file.buffer.toString('utf8'));
    const { parsed, errors } = mapCsvRows(account.id, rows, mapping);

    // Cari kategori fallback bila user tidak memilih kategori default
    const [fallbackExpenseCat, fallbackIncomeCat] = await Promise.all([
      mapping.defaultExpenseCategoryId
        ? this.prisma.category.findFirst({
            where: { id: mapping.defaultExpenseCategoryId, userId, type: 'EXPENSE', deletedAt: null },
          })
        : this.prisma.category.findFirst({
            where: { userId, type: 'EXPENSE', deletedAt: null },
            orderBy: { sortOrder: 'desc' },
          }),
      mapping.defaultIncomeCategoryId
        ? this.prisma.category.findFirst({
            where: { id: mapping.defaultIncomeCategoryId, userId, type: 'INCOME', deletedAt: null },
          })
        : this.prisma.category.findFirst({
            where: { userId, type: 'INCOME', deletedAt: null },
            orderBy: { sortOrder: 'desc' },
          }),
    ]);

    const hashes = parsed.map((p) => p.dedupeHash);
    const existing = hashes.length
      ? await this.prisma.transaction.findMany({
          where: { userId, dedupeHash: { in: hashes }, deletedAt: null },
          select: { dedupeHash: true },
        })
      : [];
    const existingSet = new Set(existing.map((e) => e.dedupeHash));
    const seenInFile = new Set<string>();

    const toInsert: ParsedCsvRow[] = [];
    let duplicateRows = 0;

    for (const row of parsed) {
      if (existingSet.has(row.dedupeHash) || seenInFile.has(row.dedupeHash)) {
        duplicateRows += 1;
        continue;
      }
      seenInFile.add(row.dedupeHash);
      toInsert.push(row);
    }

    const job = await this.prisma.$transaction(async (tx) => {
      const createdJob = await tx.importJob.create({
        data: {
          userId,
          accountId: account.id,
          fileName: file.originalname.slice(0, 255),
          columnMapping: mapping as unknown as Prisma.InputJsonValue,
          status: 'COMPLETED',
          totalRows: rows.length,
          importedRows: toInsert.length,
          duplicateRows,
          failedRows: errors.length,
          errorReport: errors.length ? (errors.slice(0, 50) as unknown as Prisma.InputJsonValue) : undefined,
        },
      });

      if (toInsert.length > 0) {
        let balanceDelta = new Decimal(0);
        await tx.transaction.createMany({
          data: toInsert.map((item) => {
            balanceDelta =
              item.type === 'INCOME'
                ? balanceDelta.plus(item.amount)
                : balanceDelta.minus(item.amount);
            return {
              userId,
              accountId: account.id,
              categoryId:
                item.type === 'INCOME'
                  ? (fallbackIncomeCat?.id ?? null)
                  : (fallbackExpenseCat?.id ?? null),
              importJobId: createdJob.id,
              type: item.type,
              amount: item.amount,
              currency: account.currency,
              exchangeRate: '1',
              baseAmount: item.amount,
              date: item.date,
              merchant: item.merchant,
              note: item.note,
              source: 'CSV_IMPORT',
              dedupeHash: item.dedupeHash,
            };
          }),
        });

        if (!balanceDelta.isZero()) {
          await tx.account.update({
            where: { id: account.id },
            data: {
              currentBalance: balanceDelta.isPositive()
                ? { increment: toFixedMoneyString(balanceDelta) }
                : { decrement: toFixedMoneyString(balanceDelta.abs()) },
            },
          });
        }
      }

      return createdJob;
    });

    await this.audit.log({
      userId,
      action: 'CSV_IMPORT_COMPLETED',
      entityType: 'import_job',
      entityId: job.id,
      metadata: {
        totalRows: job.totalRows,
        importedRows: job.importedRows,
        duplicateRows: job.duplicateRows,
      },
    });

    return job;
  }

  async findJobs(userId: string) {
    return this.prisma.importJob.findMany({
      where: { userId },
      include: { account: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'desc' },
      take: 25,
    });
  }

  private parseMapping(raw: string): CsvColumnMapping {
    let json: unknown;
    try {
      json = JSON.parse(raw);
    } catch {
      throw new BadRequestException({
        code: 'INVALID_MAPPING_JSON',
        message: 'Format JSON pemetaan kolom tidak valid',
      });
    }
    const result = csvMappingSchema.safeParse(json);
    if (!result.success) {
      throw new BadRequestException({
        code: 'INVALID_MAPPING',
        message: result.error.issues[0]?.message ?? 'Pemetaan kolom tidak valid',
      });
    }
    return result.data;
  }
}
