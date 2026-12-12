import {
  Body,
  Controller,
  Get,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { memoryStorage } from 'multer';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ImportsService } from './imports.service';

@ApiTags('Imports')
@ApiBearerAuth()
@Controller('imports')
export class ImportsController {
  constructor(private readonly importsService: ImportsService) {}

  @Post('csv/preview')
  @ApiOperation({ summary: 'Pratinjau header CSV mutasi bank dan deteksi duplikat' })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  preview(
    @CurrentUser('id') userId: string,
    @UploadedFile() file: Express.Multer.File,
    @Body('accountId') accountId?: string,
    @Body('mapping') mapping?: string,
  ) {
    return this.importsService.previewCsv(userId, file, accountId, mapping);
  }

  @Post('csv/commit')
  @ApiOperation({ summary: 'Jalankan import CSV mutasi bank dengan pemetaan kolom & deduplikasi' })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  commit(
    @CurrentUser('id') userId: string,
    @UploadedFile() file: Express.Multer.File,
    @Body('accountId') accountId: string,
    @Body('mapping') mapping: string,
  ) {
    return this.importsService.commitCsv(userId, file, accountId, mapping);
  }

  @Get('jobs')
  @ApiOperation({ summary: 'Riwayat job import CSV mutasi bank' })
  jobs(@CurrentUser('id') userId: string) {
    return this.importsService.findJobs(userId);
  }
}
