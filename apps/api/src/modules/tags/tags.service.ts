import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { z } from 'zod';
import { PrismaService } from '../../prisma/prisma.service';

export const createTagSchema = z.object({
  name: z.string().trim().min(1, 'Nama tag wajib diisi').max(50),
  color: z.string().max(20).default('#6366F1'),
});

export type CreateTagInput = z.infer<typeof createTagSchema>;

@Injectable()
export class TagsService {
  constructor(private readonly prisma: PrismaService) {}

  findAll(userId: string) {
    return this.prisma.tag.findMany({
      where: { userId },
      orderBy: { name: 'asc' },
    });
  }

  async create(userId: string, input: CreateTagInput) {
    const existing = await this.prisma.tag.findUnique({
      where: { userId_name: { userId, name: input.name } },
    });
    if (existing) {
      throw new ConflictException({ code: 'TAG_EXISTS', message: 'Tag sudah ada' });
    }
    return this.prisma.tag.create({
      data: { userId, name: input.name, color: input.color },
    });
  }

  async remove(userId: string, id: string) {
    const existing = await this.prisma.tag.findFirst({ where: { id, userId } });
    if (!existing) {
      throw new NotFoundException({ code: 'TAG_NOT_FOUND', message: 'Tag tidak ditemukan' });
    }
    await this.prisma.tag.delete({ where: { id: existing.id } });
    return { deleted: true, id: existing.id };
  }
}
