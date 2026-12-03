import { Module } from '@nestjs/common';
import { ExecutionViewService } from '../observability/execution-view.service';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { LlmLogsService } from './llm-logs.service';
import { PlansService } from './plans.service';

@Module({
  controllers: [AdminController],
  providers: [AdminService, PlansService, LlmLogsService, ExecutionViewService],
})
export class AdminModule {}
