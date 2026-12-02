import {
  Module,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AuthModule } from '../auth/auth.module';
import { AuthService } from '../auth/auth.service';
import { PrismaService } from '../prisma/prisma.service';
import { DemoController } from './demo.controller';
import { DemoService, demoLimits } from './demo.service';

const HOUR = 3_600_000;

/**
 * The demo endpoint, and a job that deletes expired demos (and the plain anonymous visitors) once an hour
 * (`DEMO_CLEANUP_HOURS`, `0` turns it off). The first run waits a minute after the server starts.
 */
@Module({
  imports: [AuthModule],
  controllers: [DemoController],
  providers: [
    {
      provide: DemoService,
      inject: [PrismaService, JwtService],
      useFactory: (prisma: PrismaService, jwt: JwtService) =>
        new DemoService(prisma, jwt, demoLimits()),
    },
  ],
  exports: [DemoService],
})
export class DemoModule implements OnApplicationBootstrap, OnModuleDestroy {
  private timers: NodeJS.Timeout[] = [];

  constructor(
    private readonly demo: DemoService,
    private readonly auth: AuthService,
  ) {}

  onApplicationBootstrap() {
    const raw = process.env.DEMO_CLEANUP_HOURS;
    const hours = raw === undefined || raw === '' ? 1 : Number(raw);
    if (
      !Number.isFinite(hours) ||
      hours <= 0 ||
      process.env.NODE_ENV === 'test'
    )
      return;
    const run = () => {
      void this.demo.deleteExpired().catch(() => undefined);
      void this.auth.deleteExpiredAnonymous().catch(() => undefined);
    };
    const first = setTimeout(run, 60_000);
    const every = setInterval(run, hours * HOUR);
    first.unref();
    every.unref();
    this.timers = [first, every];
  }

  onModuleDestroy() {
    this.timers.forEach((t) => clearTimeout(t));
  }
}
