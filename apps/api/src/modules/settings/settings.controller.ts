import { Body, Controller, Delete, Get, Patch, Post, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { z } from 'zod';
import {
  importUserDataSchema,
  updateSettingsSchema,
  type ImportUserDataInput,
  type UpdateSettingsInput,
} from '@fintrack/shared';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { SettingsService } from './settings.service';

const deleteAccountSchema = z.object({
  confirmationText: z.string().min(1),
  password: z.string().optional(),
});

@ApiTags('Settings')
@ApiBearerAuth()
@Controller('settings')
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get()
  @ApiOperation({ summary: 'Ambil pengaturan profil, mata uang, tema, dan notifikasi' })
  get(@CurrentUser('id') userId: string) {
    return this.settingsService.getSettings(userId);
  }

  @Patch()
  @ApiOperation({ summary: 'Perbarui profil dan preferensi pengguna' })
  update(
    @CurrentUser('id') userId: string,
    @Body(new ZodValidationPipe(updateSettingsSchema)) body: UpdateSettingsInput,
  ) {
    return this.settingsService.updateSettings(userId, body);
  }

  @Post('export-data')
  @ApiOperation({ summary: 'Ekspor seluruh data akun (JSON Backup untuk pindah akun / UU PDP)' })
  async exportData(@CurrentUser('id') userId: string, @Res() res: Response) {
    const payload = await this.settingsService.exportUserData(userId);
    const filename = `fintrack-backup-${new Date().toISOString().slice(0, 10)}.json`;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(JSON.stringify(payload, null, 2));
  }

  @Post('import-data')
  @ApiOperation({ summary: 'Impor & pulihkan seluruh data keuangan dari file backup JSON' })
  importData(
    @CurrentUser('id') userId: string,
    @Body(new ZodValidationPipe(importUserDataSchema)) body: ImportUserDataInput,
  ) {
    return this.settingsService.importUserData(userId, body);
  }

  @Delete('account')
  @ApiOperation({ summary: 'Hapus akun dan seluruh data secara permanen (UU PDP)' })
  deleteAccount(
    @CurrentUser('id') userId: string,
    @Body(new ZodValidationPipe(deleteAccountSchema)) body: z.infer<typeof deleteAccountSchema>,
  ) {
    return this.settingsService.deleteAccountPermanently(
      userId,
      body.confirmationText,
      body.password,
    );
  }
}
