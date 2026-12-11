import {
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { randomBytes, randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { toPublicUser } from '../users/public-user';
import { DEMO_CATEGORIES, DEMO_PRODUCTS, demoOrders } from './demo-data';
import { demoPictures } from './demo-images';

const DAY = 86_400_000;

/** Room for a remote database: the default of 5 seconds is too short for the first demo on a cold connection. */
const TRANSACTION = { maxWait: 10_000, timeout: 30_000 };

export interface DemoLimits {
  /** How many demo accounts may exist at once. */
  maxActive: number;
  /** How many may be started in one minute, all visitors together. */
  perMinute: number;
  /** How long a demo lasts, in hours. */
  ttlHours: number;
  /** Today's budget for the model, in millionths of a dollar, across the whole system. */
  dailyBudgetMicroUsd: number;
}

export function demoLimits(env: NodeJS.ProcessEnv = process.env): DemoLimits {
  const number = (raw: string | undefined, fallback: number) => {
    const value = Number(raw);
    return Number.isFinite(value) && value > 0 ? value : fallback;
  };
  return {
    maxActive: number(env.DEMO_MAX_ACTIVE, 200),
    perMinute: number(env.DEMO_PER_MINUTE, 20),
    ttlHours: number(env.DEMO_TTL_HOURS, 24),
    dailyBudgetMicroUsd: number(env.DEMO_DAILY_BUDGET_MICRO_USD, 2_000_000),
  };
}

/**
 * Demo mode (PBI-40): "Try without signing up" gives a visitor a temporary seller account with a store full of
 * invented products and orders, so they can use the panel and the assistant straight away. The account and
 * everything that came with it are deleted when it expires.
 */
@Injectable()
export class DemoService {
  private readonly logger = new Logger(DemoService.name);
  private readonly starts: number[] = [];

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly limits: DemoLimits = demoLimits(),
    private readonly now: () => number = Date.now,
  ) {}

  /** Starts a demo: the account, its store, the invented catalog and the invented orders, and a session. */
  async start() {
    await this.refuseWhenBusy();
    const ttlMs = this.limits.ttlHours * 3600 * 1000;
    const expiresAt = new Date(this.now() + ttlMs);
    const password = await bcrypt.hash(randomBytes(32).toString('hex'), 10);

    const { user, store } = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: `demo-${randomUUID()}@demo.orbit.invalid`,
          name: 'Demo seller',
          password,
          role: 'SELLER',
          isAnonymous: true,
          expiresAt,
        },
      });
      const slug = `demo-${randomBytes(4).toString('hex')}`;
      const logoId = randomUUID();
      const bannerId = randomUUID();
      const store = await tx.store.create({
        data: {
          ownerId: user.id,
          slug,
          name: 'Demo Shop',
          tagline: 'An invented store to try Orbit',
          description:
            'This store, its products and its orders are invented for the demo. It disappears when the demo ends.',
          published: true,
          logoImageId: logoId,
          bannerImageIds: [bannerId],
          shippingFlatCents: 1500,
          freeShippingOverCents: 20000,
          pickupEnabled: true,
        },
      });
      // One insert per table, with the ids made here, instead of one query per row: the demo has about a
      // hundred rows and each query is a round trip to the database.
      const categories = new Map<string, string>();
      await tx.category.createMany({
        data: DEMO_CATEGORIES.map((c) => {
          const id = randomUUID();
          categories.set(c.slug, id);
          return { ...c, id, storeId: store.id };
        }),
      });
      // The pictures are drawn once per process (see demo-images.ts); each store gets its own rows of them.
      const { logo, banner, products: pictures } = demoPictures();
      const images: Prisma.ImageCreateManyInput[] = [
        {
          id: logoId,
          storeId: store.id,
          contentType: 'image/png',
          size: logo.length,
          data: logo,
        },
        {
          id: bannerId,
          storeId: store.id,
          contentType: 'image/png',
          size: banner.length,
          data: banner,
        },
      ];
      const products = new Map<
        string,
        { id: string; name: string; priceCents: number }
      >();
      await tx.product.createMany({
        data: DEMO_PRODUCTS.map((p) => {
          const id = randomUUID();
          const imageId = randomUUID();
          const picture = pictures[p.category];
          images.push({
            id: imageId,
            storeId: store.id,
            contentType: 'image/png',
            size: picture.length,
            data: picture,
          });
          products.set(p.sku, { id, name: p.name, priceCents: p.priceCents });
          return {
            id,
            storeId: store.id,
            sku: p.sku,
            name: p.name,
            description: p.description,
            priceCents: p.priceCents,
            stock: p.stock,
            categoryId: categories.get(p.category)!,
            imageIds: [imageId],
          };
        }),
      });
      await tx.image.createMany({ data: images });
      const orders: Prisma.OrderCreateManyInput[] = [];
      const items: Prisma.OrderItemCreateManyInput[] = [];
      for (const order of demoOrders()) {
        const orderId = randomUUID();
        const paidAt = new Date(this.now() - order.daysAgo * DAY);
        const lines = order.items.map((i) => ({
          ...i,
          product: products.get(i.sku)!,
        }));
        const total = lines.reduce(
          (s, l) => s + l.product.priceCents * l.quantity,
          0,
        );
        orders.push({
          id: orderId,
          userId: user.id,
          storeId: store.id,
          status: order.status,
          totalCents: total + 1500,
          shippingCents: 1500,
          deliveryMethod: 'SHIPPING',
          paidAt,
          shippedAt:
            order.status === 'PAID' ? null : new Date(paidAt.getTime() + DAY),
          deliveredAt:
            order.status === 'DELIVERED'
              ? new Date(paidAt.getTime() + 4 * DAY)
              : null,
          createdAt: paidAt,
        });
        for (const l of lines) {
          items.push({
            orderId,
            productId: l.product.id,
            sku: l.sku,
            name: l.product.name,
            priceCents: l.product.priceCents,
            quantity: l.quantity,
          });
        }
      }
      await tx.order.createMany({ data: orders });
      await tx.orderItem.createMany({ data: items });
      return { user, store };
    }, TRANSACTION);

    const accessToken = await this.jwt.signAsync(
      { sub: user.id, role: user.role },
      { expiresIn: this.limits.ttlHours * 3600 },
    );
    return {
      accessToken,
      user: toPublicUser(user),
      store: { slug: store.slug, name: store.name },
      expiresAt,
    };
  }

  /** Too many demos at once, or too many starting this minute: the visitor is asked to try again later. */
  private async refuseWhenBusy() {
    const now = this.now();
    while (this.starts.length > 0 && this.starts[0] <= now - 60_000)
      this.starts.shift();
    if (this.starts.length >= this.limits.perMinute) {
      throw new HttpException(
        'Many people are trying the demo right now. Please try again in a minute.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    const active = await this.prisma.user.count({
      where: {
        isAnonymous: true,
        role: 'SELLER',
        expiresAt: { gt: new Date(now) },
      },
    });
    if (active >= this.limits.maxActive) {
      throw new ServiceUnavailableException(
        'The demo is full for now. Please try again later or create an account.',
      );
    }
    this.starts.push(now);
  }

  /** Is this user a demo account? It has the stricter chat limits and the daily budget. */
  async isDemo(userId: string): Promise<boolean> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { isAnonymous: true, role: true },
    });
    return !!user?.isAnonymous && user.role === 'SELLER';
  }

  /** Has the system spent its budget for the model today (UTC)? A demo is refused when it has. */
  async budgetSpent(): Promise<boolean> {
    const startOfDay = new Date(this.now());
    startOfDay.setUTCHours(0, 0, 0, 0);
    const total = await this.prisma.llmCall.aggregate({
      where: { createdAt: { gte: startOfDay } },
      _sum: { costMicroUsd: true },
    });
    return (total._sum.costMicroUsd ?? 0) >= this.limits.dailyBudgetMicroUsd;
  }

  /**
   * Deletes the demos that expired: their orders, their store (with the products and categories that go with
   * it) and the account. Orders are removed first because a product with orders cannot be deleted.
   */
  async deleteExpired(): Promise<number> {
    const expired = await this.prisma.user.findMany({
      where: {
        isAnonymous: true,
        role: 'SELLER',
        expiresAt: { lt: new Date(this.now()) },
      },
      select: { id: true, store: { select: { id: true } } },
      take: 100,
    });
    let removed = 0;
    for (const user of expired) {
      try {
        await this.prisma.$transaction(async (tx) => {
          if (user.store) {
            await tx.order.deleteMany({ where: { storeId: user.store.id } });
            await tx.store.delete({ where: { id: user.store.id } });
          }
          await tx.order.deleteMany({ where: { userId: user.id } });
          await tx.user.delete({ where: { id: user.id } });
        });
        removed++;
      } catch (error) {
        this.logger.warn(
          `Could not delete the demo of ${user.id}: ${String(error)}`,
        );
      }
    }
    if (removed > 0)
      this.logger.log(`Deleted ${removed} expired demo account(s)`);
    return removed;
  }
}
