import 'reflect-metadata';
import { HttpException, ServiceUnavailableException } from '@nestjs/common';
import { DEMO_CATEGORIES, DEMO_PRODUCTS, demoOrders } from './demo-data';
import { DemoLimits, DemoService, demoLimits } from './demo.service';

describe('the demo data', () => {
  it('is fictional, complete and consistent', () => {
    const slugs = new Set(DEMO_CATEGORIES.map((c) => c.slug));
    expect(DEMO_PRODUCTS.every((p) => slugs.has(p.category))).toBe(true);
    expect(new Set(DEMO_PRODUCTS.map((p) => p.sku)).size).toBe(
      DEMO_PRODUCTS.length,
    );
    expect(
      DEMO_PRODUCTS.every((p) => p.sku.startsWith('DEMO-') && p.priceCents > 0),
    ).toBe(true);
  });

  it('makes the same orders every time, with sales to chart and the latest still to ship', () => {
    const a = demoOrders(50, 75, 42);
    expect(demoOrders(50, 75, 42)).toEqual(a);
    expect(a).toHaveLength(50);
    expect(a.every((o) => o.items.length >= 1 && o.items.length <= 3)).toBe(
      true,
    );
    expect(a.every((o) => o.daysAgo >= 0 && o.daysAgo < 75)).toBe(true);
    expect(
      a.filter((o) => o.status === 'PAID').every((o) => o.daysAgo < 2),
    ).toBe(true);
    expect(a.some((o) => o.status === 'DELIVERED')).toBe(true);
    const skus = new Set(DEMO_PRODUCTS.map((p) => p.sku));
    expect(a.every((o) => o.items.every((i) => skus.has(i.sku)))).toBe(true);
    // Sorted from the oldest to the newest.
    expect(a.map((o) => o.daysAgo)).toEqual(
      [...a.map((o) => o.daysAgo)].sort((x, y) => y - x),
    );
  });
});

describe('demoLimits', () => {
  it('reads the limits from the environment and falls back on a bad value', () => {
    expect(
      demoLimits({ DEMO_MAX_ACTIVE: '10', DEMO_TTL_HOURS: '2' }),
    ).toMatchObject({ maxActive: 10, ttlHours: 2, perMinute: 20 });
    expect(
      demoLimits({ DEMO_MAX_ACTIVE: 'x', DEMO_PER_MINUTE: '-1' }),
    ).toMatchObject({ maxActive: 200, perMinute: 20 });
  });
});

const LIMITS: DemoLimits = {
  maxActive: 2,
  perMinute: 3,
  ttlHours: 24,
  dailyBudgetMicroUsd: 1000,
};

function build(over: Partial<DemoLimits> = {}, active = 0) {
  const created = {
    users: [] as Record<string, unknown>[],
    stores: [] as Record<string, unknown>[],
    categories: 0,
    products: 0,
    orders: [] as Record<string, unknown>[],
    items: [] as Record<string, unknown>[],
  };
  const tx = {
    user: {
      create: jest.fn(({ data }: { data: Record<string, unknown> }) => {
        const row = { id: 'u1', createdAt: new Date(), ...data };
        created.users.push(row);
        return Promise.resolve(row);
      }),
      delete: jest.fn().mockResolvedValue({}),
    },
    store: {
      create: jest.fn(({ data }: { data: Record<string, unknown> }) => {
        const row = { id: 's1', ...data };
        created.stores.push(row);
        return Promise.resolve(row);
      }),
      delete: jest.fn().mockResolvedValue({}),
    },
    image: {
      createMany: jest.fn(({ data }: { data: unknown[] }) =>
        Promise.resolve({ count: data.length }),
      ),
    },
    category: {
      createMany: jest.fn(({ data }: { data: { slug: string }[] }) => {
        created.categories += data.length;
        return Promise.resolve({ count: data.length });
      }),
    },
    product: {
      createMany: jest.fn(({ data }: { data: unknown[] }) => {
        created.products += data.length;
        return Promise.resolve({ count: data.length });
      }),
    },
    orderItem: {
      createMany: jest.fn(({ data }: { data: Record<string, unknown>[] }) => {
        created.items.push(...data);
        return Promise.resolve({ count: data.length });
      }),
    },
    order: {
      createMany: jest.fn(({ data }: { data: Record<string, unknown>[] }) => {
        created.orders.push(...data);
        return Promise.resolve({ count: data.length });
      }),
      deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
  };
  const prisma = {
    $transaction: jest.fn((fn: (t: typeof tx) => unknown) =>
      Promise.resolve(fn(tx)),
    ),
    user: {
      count: jest.fn().mockResolvedValue(active),
      findUnique: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
    },
    llmCall: {
      aggregate: jest.fn().mockResolvedValue({ _sum: { costMicroUsd: 0 } }),
    },
  };
  const jwt = { signAsync: jest.fn().mockResolvedValue('token') };
  let clock = Date.parse('2026-12-01T12:00:00Z');
  const service = new DemoService(
    prisma as never,
    jwt as never,
    { ...LIMITS, ...over },
    () => clock,
  );
  return {
    service,
    prisma,
    tx,
    jwt,
    created,
    advance: (ms: number) => (clock += ms),
  };
}

describe('starting a demo', () => {
  it('makes a temporary seller with a published store, its products and its orders, and a session that lasts as long as the demo', async () => {
    const { service, created, jwt, prisma } = build();
    const out = await service.start();
    expect(created.users[0]).toMatchObject({
      role: 'SELLER',
      isAnonymous: true,
      name: 'Demo seller',
    });
    expect(String(created.users[0].email)).toMatch(/@demo\.orbit\.invalid$/);
    expect(created.users[0].expiresAt).toEqual(
      new Date(Date.parse('2026-12-01T12:00:00Z') + 24 * 3600 * 1000),
    );
    expect(created.stores[0]).toMatchObject({
      ownerId: 'u1',
      published: true,
      name: 'Demo Shop',
    });
    expect(String(created.stores[0].slug)).toMatch(/^demo-[0-9a-f]{8}$/);
    expect(created.categories).toBe(DEMO_CATEGORIES.length);
    expect(created.products).toBe(DEMO_PRODUCTS.length);
    expect(created.orders).toHaveLength(50);
    expect(created.orders[0]).toMatchObject({ userId: 'u1', storeId: 's1' });
    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), {
      maxWait: 10_000,
      timeout: 30_000,
    });
    expect(jwt.signAsync).toHaveBeenCalledWith(
      { sub: 'u1', role: 'SELLER' },
      { expiresIn: 24 * 3600 },
    );
    expect(out).toMatchObject({
      accessToken: 'token',
      store: { name: 'Demo Shop' },
    });
    // The password is never given out.
    expect(JSON.stringify(out)).not.toContain('password');
  });

  it('puts the totals of an order together from its items and the shipping', async () => {
    const { service, created } = build();
    await service.start();
    const order = created.orders[0] as {
      id: string;
      totalCents: number;
      shippingCents: number;
    };
    const items = (
      created.items as {
        orderId: string;
        priceCents: number;
        quantity: number;
      }[]
    )
      .filter((i) => i.orderId === order.id)
      .reduce((s, i) => s + i.priceCents * i.quantity, 0);
    expect(order.totalCents).toBe(items + order.shippingCents);
  });

  it('refuses when too many demos start in one minute, and allows again after it', async () => {
    const { service, advance } = build({ perMinute: 2, maxActive: 100 });
    await service.start();
    await service.start();
    await expect(service.start()).rejects.toBeInstanceOf(HttpException);
    advance(61_000);
    await expect(service.start()).resolves.toBeDefined();
  });

  it('refuses when too many demos are alive at once', async () => {
    const { service, prisma } = build({}, 2);
    await expect(service.start()).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});

describe('who is a demo, and the daily budget', () => {
  it('knows a demo account from a real seller', async () => {
    const { service, prisma } = build();
    prisma.user.findUnique.mockResolvedValueOnce({
      isAnonymous: true,
      role: 'SELLER',
    });
    expect(await service.isDemo('d')).toBe(true);
    prisma.user.findUnique.mockResolvedValueOnce({
      isAnonymous: false,
      role: 'SELLER',
    });
    expect(await service.isDemo('r')).toBe(false);
    prisma.user.findUnique.mockResolvedValueOnce({
      isAnonymous: true,
      role: 'CUSTOMER',
    });
    expect(await service.isDemo('c')).toBe(false);
    prisma.user.findUnique.mockResolvedValueOnce(null);
    expect(await service.isDemo('none')).toBe(false);
  });

  it('is spent when the model cost of today reaches the budget, counted from the start of the UTC day', async () => {
    const { service, prisma } = build();
    prisma.llmCall.aggregate.mockResolvedValueOnce({
      _sum: { costMicroUsd: 999 },
    });
    expect(await service.budgetSpent()).toBe(false);
    prisma.llmCall.aggregate.mockResolvedValueOnce({
      _sum: { costMicroUsd: 1000 },
    });
    expect(await service.budgetSpent()).toBe(true);
    const where = prisma.llmCall.aggregate.mock.calls[0]![0].where.createdAt
      .gte as Date;
    expect(where.toISOString()).toBe('2026-12-01T00:00:00.000Z');
    prisma.llmCall.aggregate.mockResolvedValueOnce({
      _sum: { costMicroUsd: null },
    });
    expect(await service.budgetSpent()).toBe(false);
  });
});

describe('deleting expired demos', () => {
  it('deletes the orders, the store and the account, and only of an expired demo seller', async () => {
    const { service, prisma, tx } = build();
    prisma.user.findMany.mockResolvedValue([
      { id: 'u1', store: { id: 's1' } },
      { id: 'u2', store: null },
    ]);
    expect(await service.deleteExpired()).toBe(2);
    const where = prisma.user.findMany.mock.calls[0]![0].where;
    expect(where).toMatchObject({ isAnonymous: true, role: 'SELLER' });
    expect(where.expiresAt.lt).toEqual(new Date('2026-12-01T12:00:00Z'));
    // The orders go before the store, and the store before the account.
    const order = [
      ...tx.order.deleteMany.mock.invocationCallOrder,
      ...tx.store.delete.mock.invocationCallOrder,
      ...tx.user.delete.mock.invocationCallOrder,
    ];
    expect(tx.order.deleteMany.mock.calls[0]![0]).toEqual({
      where: { storeId: 's1' },
    });
    expect(tx.store.delete).toHaveBeenCalledTimes(1);
    expect(tx.user.delete).toHaveBeenCalledTimes(2);
    expect(order[0]).toBeLessThan(order[order.length - 1]);
  });

  it('keeps going when one demo cannot be deleted', async () => {
    const { service, prisma } = build();
    prisma.user.findMany.mockResolvedValue([
      { id: 'u1', store: null },
      { id: 'u2', store: null },
    ]);
    prisma.$transaction
      .mockRejectedValueOnce(new Error('locked'))
      .mockImplementation((fn: (t: unknown) => unknown) =>
        Promise.resolve(
          fn({
            order: { deleteMany: jest.fn() },
            store: { delete: jest.fn() },
            user: { delete: jest.fn() },
          }),
        ),
      );
    expect(await service.deleteExpired()).toBe(1);
  });
});
