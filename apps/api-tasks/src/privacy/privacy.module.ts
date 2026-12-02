import {
  Logger,
  Module,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { RetentionService } from './retention.service';

const HOUR = 3_600_000;

/**
 * Runs the expiration job once a day (`RETENTION_JOB_HOURS` changes the gap; `0` turns the schedule off),
 * and once shortly after the server starts. The first run waits a minute, so a restart loop does not
 * hammer the database.
 */
@Module({ providers: [RetentionService], exports: [RetentionService] })
export class PrivacyModule implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(PrivacyModule.name);
  private timers: NodeJS.Timeout[] = [];

  constructor(private readonly retention: RetentionService) {}

  onApplicationBootstrap() {
    const raw = process.env.RETENTION_JOB_HOURS;
    const hours = raw === undefined || raw === '' ? 24 : Number(raw);
    if (
      !Number.isFinite(hours) ||
      hours <= 0 ||
      process.env.NODE_ENV === 'test'
    ) {
      return;
    }
    const run = () =>
      this.retention.run().catch((error: unknown) => {
        this.logger.error(`Retention run failed: ${String(error)}`);
      });
    const first = setTimeout(() => void run(), 60_000);
    const every = setInterval(() => void run(), hours * HOUR);
    // The job must never keep the process alive.
    first.unref();
    every.unref();
    this.timers = [first, every];
  }

  onModuleDestroy() {
    this.timers.forEach((timer) => clearTimeout(timer));
  }
}
