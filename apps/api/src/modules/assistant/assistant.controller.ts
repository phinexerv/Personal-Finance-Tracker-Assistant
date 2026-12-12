import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { memoryStorage } from 'multer';
import { z } from 'zod';
import { assistantChatSchema, type AssistantChatInput } from '@fintrack/shared';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { AssistantToolsService } from './assistant-tools.service';
import { AssistantService } from './assistant.service';

const createConvSchema = z.object({ title: z.string().trim().max(160).optional() });

@ApiTags('AI Assistant')
@ApiBearerAuth()
@Controller('assistant')
export class AssistantController {
  constructor(
    private readonly assistantService: AssistantService,
    private readonly toolsService: AssistantToolsService,
  ) {}

  @Get('conversations')
  @ApiOperation({ summary: 'Daftar riwayat percakapan asisten AI' })
  listConversations(@CurrentUser('id') userId: string) {
    return this.assistantService.listConversations(userId);
  }

  @Post('conversations')
  @ApiOperation({ summary: 'Buat sesi percakapan AI baru' })
  createConversation(
    @CurrentUser('id') userId: string,
    @Body(new ZodValidationPipe(createConvSchema)) body: { title?: string },
  ) {
    return this.assistantService.createConversation(userId, body.title);
  }

  @Get('conversations/:id/messages')
  @ApiOperation({ summary: 'Ambil riwayat pesan & aksi pending dalam percakapan' })
  getMessages(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.assistantService.getMessages(userId, id);
  }

  @Delete('conversations/:id')
  @ApiOperation({ summary: 'Hapus percakapan AI' })
  deleteConversation(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.assistantService.deleteConversation(userId, id);
  }

  @Post('chat')
  @ApiOperation({ summary: 'Kirim pesan ke FinTrack AI Assistant (Streaming SSE)' })
  async chat(
    @CurrentUser('id') userId: string,
    @Body(new ZodValidationPipe(assistantChatSchema)) body: AssistantChatInput,
    @Res() res: Response,
  ) {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const emit = (event: unknown) => {
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    };

    try {
      await this.assistantService.streamChat(userId, body, emit);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Gagal memproses pesan asisten';
      emit({ type: 'error', code: 'ASSISTANT_ERROR', message });
    } finally {
      res.end();
    }
  }

  @Post('actions/:id/confirm')
  @ApiOperation({ summary: 'Konfirmasi dan jalankan aksi mutasi yang diusulkan asisten AI' })
  confirmAction(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.toolsService.confirmPendingAction(userId, id);
  }

  @Post('actions/:id/reject')
  @ApiOperation({ summary: 'Tolak aksi mutasi yang diusulkan asisten AI' })
  rejectAction(
    @CurrentUser('id') userId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.toolsService.rejectPendingAction(userId, id);
  }

  @Post('ocr-receipt')
  @ApiOperation({ summary: 'Scan foto struk (OCR) untuk menghasilkan draf transaksi siap konfirmasi' })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  ocrReceipt(
    @CurrentUser('id') userId: string,
    @UploadedFile() file: Express.Multer.File,
    @Body('conversationId') conversationId?: string,
  ) {
    return this.assistantService.ocrReceipt(userId, file, conversationId);
  }

  @Get('insights')
  @ApiOperation({ summary: 'Ambil insight proaktif (proyeksi akhir bulan, anomali, langganan)' })
  insights(@CurrentUser('id') userId: string) {
    return this.assistantService.getProactiveInsights(userId);
  }
}
