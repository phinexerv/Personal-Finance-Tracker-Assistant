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
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import {
  confirmEmailTransactionSchema,
  connectGmailTokenSchema,
  connectImapEmailAccountSchema,
  emailItemsQuerySchema,
  parseManualEmailSchema,
  syncEmailAccountSchema,
  updateEmailAccountSchema,
  type ConfirmEmailTransactionInput,
  type ConnectGmailTokenInput,
  type ConnectImapEmailAccountInput,
  type EmailItemsQueryInput,
  type ParseManualEmailInput,
  type SyncEmailAccountInput,
  type UpdateEmailAccountInput,
} from '@fintrack/shared';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { EmailSyncService } from './email-sync.service';

@ApiTags('Email Sync')
@ApiBearerAuth()
@Controller('email-sync')
export class EmailSyncController {
  constructor(private readonly emailSyncService: EmailSyncService) {}

  @Get('capabilities')
  @ApiOperation({ summary: 'Cek status email login & metode koneksi email yang tersedia' })
  getCapabilities(@CurrentUser('id') userId: string) {
    return this.emailSyncService.getCapabilities(userId);
  }

  @Post('connect-gmail-token')
  @ApiOperation({ summary: 'Aktifkan pembacaan email login langsung menggunakan token Gmail' })
  connectGmailToken(
    @CurrentUser('id') userId: string,
    @Body(new ZodValidationPipe(connectGmailTokenSchema)) body: ConnectGmailTokenInput,
  ) {
    return this.emailSyncService.connectGmailAccessToken(userId, body);
  }

  @Post('auto-sync')
  @ApiOperation({ summary: 'Sinkronisasi otomatis email login pengguna saat masuk ke aplikasi' })
  autoSync(
    @CurrentUser('id') userId: string,
    @Body() body?: { force?: boolean },
  ) {
    return this.emailSyncService.autoSyncUserEmails(userId, Boolean(body?.force));
  }

  @Get('accounts')
  @ApiOperation({ summary: 'Daftar akun email m-banking yang terhubung (bisa lebih dari satu)' })
  listAccounts(@CurrentUser('id') userId: string) {
    return this.emailSyncService.listAccounts(userId);
  }

  @Post('accounts/imap')
  @ApiOperation({ summary: 'Hubungkan akun email m-banking baru via IMAP (App Password)' })
  connectImapAccount(
    @CurrentUser('id') userId: string,
    @Body(new ZodValidationPipe(connectImapEmailAccountSchema))
    body: ConnectImapEmailAccountInput,
  ) {
    return this.emailSyncService.connectImapAccount(userId, body);
  }

  @Get('oauth/gmail/url')
  @ApiOperation({ summary: 'Dapatkan URL OAuth untuk menghubungkan akun Gmail terpisah (read-only)' })
  getGmailOAuthUrl(
    @CurrentUser('id') userId: string,
    @Query('label') label?: string,
  ) {
    return this.emailSyncService.getGmailAuthUrl(userId, label);
  }

  @Public()
  @Get('oauth/gmail/callback')
  @ApiOperation({ summary: 'Callback OAuth Google Gmail' })
  async gmailOAuthCallback(
    @Query('code') code: string,
    @Query('state') state: string,
    @Res() res: Response,
  ) {
    const result = await this.emailSyncService.handleGmailOAuthCallback(code || '', state || '');
    res.redirect(result.redirectUrl);
  }

  @Patch('accounts/:id')
  @ApiOperation({ summary: 'Perbarui pengaturan akun email terhubung' })
  updateAccount(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateEmailAccountSchema)) body: UpdateEmailAccountInput,
  ) {
    return this.emailSyncService.updateAccount(userId, id, body);
  }

  @Delete('accounts/:id')
  @ApiOperation({ summary: 'Putuskan / hapus akun email m-banking' })
  deleteAccount(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.emailSyncService.deleteAccount(userId, id);
  }

  @Post('accounts/:id/sync')
  @ApiOperation({ summary: 'Pindai & baca transaksi pemasukan/pengeluaran terbaru dari akun email' })
  syncAccount(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(syncEmailAccountSchema)) body: SyncEmailAccountInput,
  ) {
    return this.emailSyncService.syncAccount(userId, id, body);
  }

  @Post('parse-manual')
  @ApiOperation({ summary: 'Baca & deteksi bank dari teks email notifikasi yang ditempel manual' })
  parseManual(
    @CurrentUser('id') userId: string,
    @Body(new ZodValidationPipe(parseManualEmailSchema)) body: ParseManualEmailInput,
  ) {
    return this.emailSyncService.parseManualEmail(userId, body);
  }

  @Get('items')
  @ApiOperation({ summary: 'Daftar transaksi yang terdeteksi dari email (antrean & riwayat)' })
  listItems(
    @CurrentUser('id') userId: string,
    @Query(new ZodValidationPipe(emailItemsQuerySchema)) query: EmailItemsQueryInput,
  ) {
    return this.emailSyncService.listParsedItems(userId, query);
  }

  @Post('items/:id/confirm')
  @ApiOperation({ summary: 'Konfirmasi & catat transaksi email ke Dompet FinTrack' })
  confirmItem(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(confirmEmailTransactionSchema))
    body: ConfirmEmailTransactionInput,
  ) {
    return this.emailSyncService.confirmParsedItem(userId, id, body);
  }

  @Post('items/confirm-all')
  @ApiOperation({ summary: 'Konfirmasi & catat semua transaksi email yang masih menunggu' })
  confirmAll(@CurrentUser('id') userId: string) {
    return this.emailSyncService.confirmAllPending(userId);
  }

  @Post('items/:id/ignore')
  @ApiOperation({ summary: 'Abaikan transaksi email ini' })
  ignoreItem(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.emailSyncService.ignoreParsedItem(userId, id);
  }

  @Delete('items/:id')
  @ApiOperation({ summary: 'Hapus item hasil pembacaan email' })
  deleteItem(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.emailSyncService.deleteParsedItem(userId, id);
  }
}
