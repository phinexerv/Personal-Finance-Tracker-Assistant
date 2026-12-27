import { Module } from '@nestjs/common';
import { TransactionsModule } from '../transactions/transactions.module';
import { EmailSyncController } from './email-sync.controller';
import { EmailSyncService } from './email-sync.service';

@Module({
  imports: [TransactionsModule],
  controllers: [EmailSyncController],
  providers: [EmailSyncService],
  exports: [EmailSyncService],
})
export class EmailSyncModule {}
