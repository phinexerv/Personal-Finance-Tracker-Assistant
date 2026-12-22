import { Module } from '@nestjs/common';
import { TransactionsModule } from '../transactions/transactions.module';
import { ReceiptAgentService } from './receipt-agent.service';
import { ReceiptsController } from './receipts.controller';

@Module({
  imports: [TransactionsModule],
  controllers: [ReceiptsController],
  providers: [ReceiptAgentService],
  exports: [ReceiptAgentService],
})
export class ReceiptsModule {}
