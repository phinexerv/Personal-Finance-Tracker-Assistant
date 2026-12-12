import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  createTransactionSchema,
  createTransferSchema,
  transactionQuerySchema,
  updateTransactionSchema,
  type CreateTransactionInput,
  type CreateTransferInput,
  type TransactionQueryInput,
  type UpdateTransactionInput,
} from '@fintrack/shared';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { TransactionsService } from './transactions.service';

@ApiTags('Transactions')
@ApiBearerAuth()
@Controller('transactions')
export class TransactionsController {
  constructor(private readonly transactionsService: TransactionsService) {}

  @Get()
  @ApiOperation({ summary: 'Daftar transaksi dengan pagination, filter, dan sorting' })
  findAll(
    @CurrentUser('id') userId: string,
    @Query(new ZodValidationPipe(transactionQuerySchema)) query: TransactionQueryInput,
  ) {
    return this.transactionsService.findAll(userId, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Detail satu transaksi' })
  findOne(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.transactionsService.findOne(userId, id);
  }

  @Post()
  @ApiOperation({ summary: 'Tambah transaksi pemasukan atau pengeluaran' })
  create(
    @CurrentUser('id') userId: string,
    @Body(new ZodValidationPipe(createTransactionSchema)) body: CreateTransactionInput,
  ) {
    return this.transactionsService.create(userId, body, 'MANUAL');
  }

  @Post('transfer')
  @ApiOperation({ summary: 'Transfer dana antar dompet secara atomik' })
  createTransfer(
    @CurrentUser('id') userId: string,
    @Body(new ZodValidationPipe(createTransferSchema)) body: CreateTransferInput,
  ) {
    return this.transactionsService.createTransfer(userId, body);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Ubah transaksi dan rekalkulasi saldo secara atomik' })
  update(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateTransactionSchema)) body: UpdateTransactionInput,
  ) {
    return this.transactionsService.update(userId, id, body);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Hapus (soft delete) transaksi dan kembalikan saldo' })
  remove(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.transactionsService.remove(userId, id);
  }
}
