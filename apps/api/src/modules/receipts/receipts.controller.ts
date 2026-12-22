import { Body, Controller, Get, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { memoryStorage } from 'multer';
import { createTransactionSchema, type CreateTransactionInput } from '@fintrack/shared';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { TransactionsService } from '../transactions/transactions.service';
import { ReceiptAgentService } from './receipt-agent.service';

@ApiTags('Receipt AI Agent')
@ApiBearerAuth()
@Controller('receipts')
export class ReceiptsController {
  constructor(
    private readonly agent: ReceiptAgentService,
    private readonly transactions: TransactionsService,
  ) {}

  @Get('status')
  @ApiOperation({ summary: 'Status AI Vision untuk scan nota (provider & model aktif)' })
  status() {
    return this.agent.getStatus();
  }

  @Post('scan')
  @ApiOperation({
    summary:
      'Agen AI scan nota: baca foto (vision LLM), validasi total, koreksi diri, tentukan kategori & dompet, cek duplikat',
  })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 8 * 1024 * 1024 },
    }),
  )
  scan(@CurrentUser('id') userId: string, @UploadedFile() file: Express.Multer.File) {
    return this.agent.scan(userId, file);
  }

  @Post('confirm')
  @ApiOperation({ summary: 'Simpan hasil scan nota yang sudah dikonfirmasi pengguna sebagai transaksi' })
  confirm(
    @CurrentUser('id') userId: string,
    @Body(new ZodValidationPipe(createTransactionSchema)) body: CreateTransactionInput,
  ) {
    return this.transactions.create(userId, body, 'AI_OCR');
  }
}
