import {
  Logger,
  Module,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { StoresModule } from '../stores/stores.module';
import { MailModule } from '../mail/mail.module';
import { PaymentsModule } from '../payments/payments.module';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';

const HOUR = 3_600_000;

@Module({
  imports: [StoresModule, PaymentsModule, MailModule],
  controllers: [OrdersController],
  providers: [OrdersService],
  exports: [OrdersService],
})
export class OrdersModule implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(OrdersModule.name);
  private timer?: NodeJS.Timeout;

  constructor(private readonly orders: OrdersService) {}

  /**
   * Once an hour, cancels the orders that waited for payment longer than `ORDER_UNPAID_HOURS` (24 by default;
   * `0` turns it off), which gives their stock back. A slow payment method (a boleto, say) needs a longer wait.
   */
  onApplicationBootstrap() {
    const raw = process.env.ORDER_UNPAID_HOURS;
    const hours = raw === undefined || raw === '' ? 24 : Number(raw);
    if (
      !Number.isFinite(hours) ||
      hours <= 0 ||
      process.env.NODE_ENV === 'test'
    ) {
      return;
    }
    const run = () =>
      this.orders
        .expireUnpaid(new Date(Date.now() - hours * HOUR))
        .then((count) => {
          if (count > 0) {
            this.logger.log(`Cancelled ${count} unpaid order(s)`);
          }
        })
        .catch((error: unknown) => {
          this.logger.error(`Unpaid order sweep failed: ${String(error)}`);
        });
    this.timer = setInterval(() => void run(), HOUR);
    // The job must never keep the process alive.
    this.timer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }
}
