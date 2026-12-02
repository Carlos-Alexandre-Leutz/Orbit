import { Module } from '@nestjs/common';
import { ExecutionViewService } from '../observability/execution-view.service';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { PlansService } from './plans.service';

@Module({
  controllers: [AdminController],
  providers: [AdminService, PlansService, ExecutionViewService],
})
export class AdminModule {}
