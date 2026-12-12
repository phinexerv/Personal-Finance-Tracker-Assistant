import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { CreateCategoryInput, UpdateCategoryInput } from '@fintrack/shared';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  findAll(userId: string, type?: 'INCOME' | 'EXPENSE') {
    return this.prisma.category.findMany({
      where: {
        userId,
        deletedAt: null,
        ...(type ? { type } : {}),
      },
      orderBy: [{ type: 'asc' }, { sortOrder: 'asc' }, { name: 'asc' }],
    });
  }

  async create(userId: string, input: CreateCategoryInput) {
    const duplicate = await this.prisma.category.findFirst({
      where: { userId, name: input.name, type: input.type, deletedAt: null },
    });
    if (duplicate) {
      throw new ConflictException({
        code: 'CATEGORY_ALREADY_EXISTS',
        message: 'Kategori dengan nama dan tipe yang sama sudah ada',
      });
    }

    if (input.parentId) {
      const parent = await this.prisma.category.findFirst({
        where: { id: input.parentId, userId, deletedAt: null },
      });
      if (!parent || parent.type !== input.type) {
        throw new BadRequestException({
          code: 'INVALID_PARENT_CATEGORY',
          message: 'Kategori induk tidak ditemukan atau berbeda tipe',
        });
      }
    }

    return this.prisma.category.create({
      data: {
        userId,
        name: input.name,
        type: input.type,
        parentId: input.parentId ?? null,
        icon: input.icon,
        color: input.color,
        sortOrder: input.sortOrder,
        isSystem: false,
      },
    });
  }

  async update(userId: string, id: string, input: UpdateCategoryInput) {
    const existing = await this.prisma.category.findFirst({
      where: { id, userId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'CATEGORY_NOT_FOUND',
        message: 'Kategori tidak ditemukan',
      });
    }

    return this.prisma.category.update({
      where: { id: existing.id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.icon !== undefined ? { icon: input.icon } : {}),
        ...(input.color !== undefined ? { color: input.color } : {}),
        ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
        ...(input.parentId !== undefined ? { parentId: input.parentId } : {}),
      },
    });
  }

  async remove(userId: string, id: string) {
    const existing = await this.prisma.category.findFirst({
      where: { id, userId, deletedAt: null },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'CATEGORY_NOT_FOUND',
        message: 'Kategori tidak ditemukan',
      });
    }

    await this.prisma.category.update({
      where: { id: existing.id },
      data: { deletedAt: new Date() },
    });
    return { deleted: true, id: existing.id };
  }
}
