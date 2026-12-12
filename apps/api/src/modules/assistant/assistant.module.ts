import { Module } from '@nestjs/common';
import { GoalsModule } from '../goals/goals.module';
import { TransactionsModule } from '../transactions/transactions.module';
import { LlmAdapterFactory } from './adapters/llm-adapter.factory';
import { AssistantToolsService } from './assistant-tools.service';
import { AssistantController } from './assistant.controller';
import { AssistantService } from './assistant.service';

@Module({
  imports: [TransactionsModule, GoalsModule],
  controllers: [AssistantController],
  providers: [LlmAdapterFactory, AssistantToolsService, AssistantService],
  exports: [AssistantService],
})
export class AssistantModule {}
