import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { upsertBudgetSchema, type UpsertBudgetInput } from '@fintrack/shared';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { BudgetsService } from './budgets.service';

const patchBudgetSchema = z.object({
  limitAmount: z
    .union([z.string(), z.number()])
    .transform((v) => String(v).trim())
    .refine((v) => /^\d+(\.\d{1,2})?$/.test(v) && Number(v) > 0, 'Batas anggaran harus > 0'),
  rolloverUnused: z.boolean().optional(),
});

@ApiTags('Budgets')
@ApiBearerAuth()
@Controller('budgets')
export class BudgetsController {
  constructor(private readonly budgetsService: BudgetsService) {}

  @Get()
  @ApiOperation({ summary: 'Daftar anggaran bulanan beserta progres dan status 80%/100%' })
  @ApiQuery({ name: 'month', required: false, type: Number })
  @ApiQuery({ name: 'year', required: false, type: Number })
  findForPeriod(
    @CurrentUser('id') userId: string,
    @Query('month') month?: string,
    @Query('year') year?: string,
  ) {
    const now = new Date();
    const m = month ? Math.min(12, Math.max(1, Number(month))) : now.getMonth() + 1;
    const y = year ? Number(year) : now.getFullYear();
    return this.budgetsService.findForPeriod(userId, m, y);
  }

  @Post()
  @ApiOperation({ summary: 'Buat atau perbarui batas anggaran per kategori' })
  upsert(
    @CurrentUser('id') userId: string,
    @Body(new ZodValidationPipe(upsertBudgetSchema)) body: UpsertBudgetInput,
  ) {
    return this.budgetsService.upsert(userId, body);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Ubah nominal batas anggaran' })
  update(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(patchBudgetSchema)) body: z.infer<typeof patchBudgetSchema>,
  ) {
    return this.budgetsService.updateLimit(userId, id, body.limitAmount, body.rolloverUnused);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Hapus anggaran' })
  remove(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.budgetsService.remove(userId, id);
  }
}
