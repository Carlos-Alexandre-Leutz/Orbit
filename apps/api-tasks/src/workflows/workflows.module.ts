import {
  Module,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { MailModule } from '../mail/mail.module';
import { StoresModule } from '../stores/stores.module';
import { WorkflowPort } from '../tools/workflow-tools';
import { AutomationScheduler } from './automation.scheduler';
import { PrismaRunStore, WorkflowService } from './workflow.service';

const MINUTE = 60_000;

/** Plugs the workflow service into the tools and ticks the scheduler every few minutes (`AUTOMATION_TICK_MINUTES`, 0 turns it off). */
@Module({
  imports: [StoresModule, MailModule],
  providers: [PrismaRunStore, WorkflowService, AutomationScheduler],
  exports: [WorkflowService],
})
export class WorkflowsModule
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly workflows: WorkflowService,
    private readonly scheduler: AutomationScheduler,
    private readonly port: WorkflowPort,
  ) {}

  onApplicationBootstrap() {
    this.port.start = (kind, userId) =>
      this.workflows.start(kind, userId, 'manual');
    this.port.send = (userId, runId) => this.workflows.send(userId, runId);
    const raw = process.env.AUTOMATION_TICK_MINUTES;
    const minutes = raw === undefined || raw === '' ? 5 : Number(raw);
    if (
      !Number.isFinite(minutes) ||
      minutes <= 0 ||
      process.env.NODE_ENV === 'test'
    )
      return;
    this.timer = setInterval(
      () => void this.scheduler.runDue().catch(() => undefined),
      minutes * MINUTE,
    );
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }
}
