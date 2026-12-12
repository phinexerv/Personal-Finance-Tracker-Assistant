import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { BillStatus } from '@fintrack/db';
import { z } from 'zod';
import { createBillSchema, type CreateBillInput } from '@fintrack/shared';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { BillsService } from './bills.service';

const payBillSchema = z.object({
  accountId: z.string().uuid().optional(),
  categoryId: z.string().uuid().optional(),
  paidAt: z.coerce.date().optional(),
});

@ApiTags('Bills')
@ApiBearerAuth()
@Controller('bills')
export class BillsController {
  constructor(private readonly billsService: BillsService) {}

  @Get()
  @ApiOperation({ summary: 'Daftar tagihan dan status jatuh tempo' })
  @ApiQuery({ name: 'status', required: false, enum: ['UPCOMING', 'PAID', 'OVERDUE', 'SKIPPED'] })
  findAll(@CurrentUser('id') userId: string, @Query('status') status?: BillStatus) {
    return this.billsService.findAll(userId, status);
  }

  @Post()
  @ApiOperation({ summary: 'Tambah tagihan baru' })
  create(
    @CurrentUser('id') userId: string,
    @Body(new ZodValidationPipe(createBillSchema)) body: CreateBillInput,
  ) {
    return this.billsService.create(userId, body);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Ubah tagihan' })
  update(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(createBillSchema.partial())) body: Partial<CreateBillInput>,
  ) {
    return this.billsService.update(userId, id, body);
  }

  @Post(':id/pay')
  @ApiOperation({ summary: 'Tandai tagihan lunas, catat transaksi, dan jadwalkan periode berikutnya' })
  pay(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(payBillSchema)) body: z.infer<typeof payBillSchema>,
  ) {
    return this.billsService.markPaid(userId, id, body);
  }

  @Post('check-reminders')
  @ApiOperation({ summary: 'Periksa tagihan mendekati jatuh tempo dan buat notifikasi pengingat' })
  checkReminders(@CurrentUser('id') userId: string) {
    return this.billsService.sendUpcomingReminders(userId);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Hapus tagihan' })
  remove(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.billsService.remove(userId, id);
  }
}
