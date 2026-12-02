import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { nextRun } from './schedule';
import { WorkflowKind, WorkflowService } from './workflow.service';

/**
 * Starts the automations that are due. Each run builds the report and then WAITS for the seller's approval:
 * the scheduler never sends anything. Before a run starts, `nextRunAt` is moved forward in a single update
 * that names the old value, so two servers (or two ticks) cannot start the same automation twice.
 */
@Injectable()
export class AutomationScheduler {
  private readonly logger = new Logger(AutomationScheduler.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly workflows: WorkflowService,
  ) {}

  async runDue(now: Date = new Date()): Promise<number> {
    const due = await this.prisma.automation.findMany({
      where: { enabled: true, nextRunAt: { lte: now } },
      orderBy: { nextRunAt: 'asc' },
      take: 20,
    });
    let started = 0;
    for (const automation of due) {
      const claimed = await this.prisma.automation.updateMany({
        where: { id: automation.id, nextRunAt: automation.nextRunAt },
        data: {
          lastRunAt: now,
          nextRunAt: nextRun(now, {
            weekday: automation.weekday,
            hour: automation.hour,
          }),
        },
      });
      if (claimed.count === 0) continue; // another tick or server took it
      try {
        await this.workflows.start(
          automation.kind as WorkflowKind,
          automation.userId,
          'schedule',
        );
        started++;
      } catch (error) {
        this.logger.warn(
          `The automation ${automation.id} could not start: ${String(error)}`,
        );
      }
    }
    return started;
  }
}
