import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import {
  createGoalContributionSchema,
  createGoalSchema,
  type CreateGoalContributionInput,
  type CreateGoalInput,
} from '@fintrack/shared';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { GoalsService } from './goals.service';

const updateGoalSchema = createGoalSchema.partial().extend({
  status: z.enum(['ACTIVE', 'COMPLETED', 'PAUSED', 'CANCELLED']).optional(),
});

@ApiTags('Goals')
@ApiBearerAuth()
@Controller('goals')
export class GoalsController {
  constructor(private readonly goalsService: GoalsService) {}

  @Get()
  @ApiOperation({ summary: 'Daftar target tabungan beserta progres dan saran setoran bulanan' })
  findAll(@CurrentUser('id') userId: string) {
    return this.goalsService.findAll(userId);
  }

  @Post()
  @ApiOperation({ summary: 'Buat target tabungan baru' })
  create(
    @CurrentUser('id') userId: string,
    @Body(new ZodValidationPipe(createGoalSchema)) body: CreateGoalInput,
  ) {
    return this.goalsService.create(userId, body);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Ubah target tabungan' })
  update(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateGoalSchema)) body: z.infer<typeof updateGoalSchema>,
  ) {
    return this.goalsService.update(userId, id, body);
  }

  @Post(':id/contributions')
  @ApiOperation({ summary: 'Tambah setoran tabungan ke target' })
  addContribution(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(createGoalContributionSchema)) body: CreateGoalContributionInput,
  ) {
    return this.goalsService.addContribution(userId, id, body);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Hapus target tabungan' })
  remove(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.goalsService.remove(userId, id);
  }
}
