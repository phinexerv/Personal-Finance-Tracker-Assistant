import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import {
  createRecurringRuleSchema,
  RecurringService,
  type CreateRecurringRuleInput,
} from './recurring.service';

const toggleRecurringSchema = z.object({ isActive: z.boolean() });

@ApiTags('Recurring Rules')
@ApiBearerAuth()
@Controller('recurring-rules')
export class RecurringController {
  constructor(private readonly recurringService: RecurringService) {}

  @Get()
  @ApiOperation({ summary: 'Daftar jadwal transaksi berulang' })
  findAll(@CurrentUser('id') userId: string) {
    return this.recurringService.findAll(userId);
  }

  @Post()
  @ApiOperation({ summary: 'Buat aturan transaksi berulang baru' })
  create(
    @CurrentUser('id') userId: string,
    @Body(new ZodValidationPipe(createRecurringRuleSchema)) body: CreateRecurringRuleInput,
  ) {
    return this.recurringService.create(userId, body);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Aktifkan atau nonaktifkan aturan berulang' })
  toggle(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(toggleRecurringSchema)) body: { isActive: boolean },
  ) {
    return this.recurringService.toggleActive(userId, id, body.isActive);
  }

  @Post('process-due')
  @ApiOperation({ summary: 'Eksekusi aturan berulang yang sudah jatuh tempo untuk user ini' })
  processDue(@CurrentUser('id') userId: string) {
    return this.recurringService.processDueRules(userId);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Hapus aturan transaksi berulang' })
  remove(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.recurringService.remove(userId, id);
  }
}
