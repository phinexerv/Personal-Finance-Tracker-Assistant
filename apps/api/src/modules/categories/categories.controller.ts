import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import {
  createCategorySchema,
  updateCategorySchema,
  type CreateCategoryInput,
  type UpdateCategoryInput,
} from '@fintrack/shared';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { CategoriesService } from './categories.service';

@ApiTags('Categories')
@ApiBearerAuth()
@Controller('categories')
export class CategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}

  @Get()
  @ApiOperation({ summary: 'Daftar kategori pemasukan & pengeluaran' })
  @ApiQuery({ name: 'type', required: false, enum: ['INCOME', 'EXPENSE'] })
  findAll(@CurrentUser('id') userId: string, @Query('type') type?: 'INCOME' | 'EXPENSE') {
    const validType = type === 'INCOME' || type === 'EXPENSE' ? type : undefined;
    return this.categoriesService.findAll(userId, validType);
  }

  @Post()
  @ApiOperation({ summary: 'Buat kategori kustom baru' })
  create(
    @CurrentUser('id') userId: string,
    @Body(new ZodValidationPipe(createCategorySchema)) body: CreateCategoryInput,
  ) {
    return this.categoriesService.create(userId, body);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Ubah kategori' })
  update(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateCategorySchema)) body: UpdateCategoryInput,
  ) {
    return this.categoriesService.update(userId, id, body);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Hapus (soft delete) kategori' })
  remove(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.categoriesService.remove(userId, id);
  }
}
