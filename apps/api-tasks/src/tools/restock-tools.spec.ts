import 'reflect-metadata';
import { Role } from '@prisma/client';
import { MlUnavailableError } from '../ml/ml-client';
import { createRestockTools } from './restock-tools';
import { Tool, ToolContext, ToolInputError } from './tool';

const PRODUCT = '3f2b8c1e-6b0a-4c7e-9d11-2a5b7c9d0e11';
const TODAY = new Date('2026-12-01T12:00:00Z');
const seller: ToolContext = { actor: { id: 'u1', role: Role.SELLER } };

const sales = Array.from({ length: 40 }, (_, i) => ({
  quantity: i % 2 ? 4 : 12,
  order: { paidAt: new Date(TODAY.getTime() - (i + 1) * 86_400_000) },
}));

function setup(rows = sales, onOrder = 0) {
  const ml = {
    forecast: jest.fn().mockResolvedValue({
      forecast: Array.from({ length: 14 }, (_, i) => ({
        date: `2026-12-${String(i + 2).padStart(2, '0')}`,
        units: 8,
      })),
      model: { name: 'demand_forecast', version: 'v1' },
    }),
  };
  const prisma = {
    product: {
      findFirst: jest
        .fn()
        .mockResolvedValue({ name: 'Mug', stock: 30, id: PRODUCT }),
    },
    orderItem: { findMany: jest.fn().mockResolvedValue(rows) },
    purchaseOrder: {
      aggregate: jest.fn().mockResolvedValue({ _sum: { quantity: onOrder } }),
      create: jest
        .fn()
        .mockResolvedValue({ id: 'po1', quantity: 50, expectedAt: null }),
      findMany: jest.fn().mockResolvedValue([
        {
          id: 'po1',
          quantity: 50,
          expectedAt: null,
          note: null,
          createdAt: TODAY,
          product: { name: 'Mug', sku: 'MUG' },
        },
      ]),
    },
  };
  const stores = { ofSeller: jest.fn().mockResolvedValue({ id: 's1' }) };
  const byName = Object.fromEntries(
    createRestockTools({ ml, prisma, stores, now: () => TODAY } as never).map(
      (t) => [t.name, t],
    ),
  ) as Record<string, Tool>;
  return { ml, prisma, stores, byName };
}

describe('ml.recommend_restock', () => {
  it('is a read for the seller only, and takes no store id', () => {
    const tool = setup().byName['ml.recommend_restock'];
    expect(tool.roles).toEqual([Role.SELLER]);
    expect(tool.sideEffect).toBe(false);
    expect(() => tool.parse({ productId: PRODUCT, storeId: 'x' })).toThrow(
      ToolInputError,
    );
    expect(() => tool.parse({ productId: PRODUCT, serviceLevel: 0.5 })).toThrow(
      ToolInputError,
    );
    expect(() => tool.parse({ productId: PRODUCT, leadTimeDays: 40 })).toThrow(
      ToolInputError,
    );
  });

  it('applies the formula to the model forecast, the stock and what is on order', async () => {
    const { byName, ml } = setup(sales, 20);
    const tool = byName['ml.recommend_restock'];
    const out = (await tool.run(
      tool.parse({ productId: PRODUCT, leadTimeDays: 7 }),
      seller,
    )) as Record<string, unknown>;
    expect(ml.forecast.mock.calls[0][0]).toMatchObject({
      horizon: 14,
      lastDate: '2026-12-01',
    });
    expect(out).toMatchObject({
      available: true,
      onHand: 30,
      onOrder: 20,
      inventoryPosition: 50,
      averageDailyDemand: 8,
      model: { name: 'demand_forecast', version: 'v1' },
    });
    expect(out.reorderPoint as number).toBeGreaterThan(56);
    expect(out.notice).toMatch(/business formula/);
    expect(typeof out.orderQuantity).toBe('number');
  });

  it('says so when the product has no sales history, without calling the model', async () => {
    const { byName, ml } = setup([]);
    const tool = byName['ml.recommend_restock'];
    const out = (await tool.run(
      tool.parse({ productId: PRODUCT }),
      seller,
    )) as {
      available: boolean;
    };
    expect(out.available).toBe(false);
    expect(ml.forecast).not.toHaveBeenCalled();
  });

  it('tells the agent the model service is down', async () => {
    const { byName, ml } = setup();
    ml.forecast.mockRejectedValue(
      new MlUnavailableError('The ML service could not be reached'),
    );
    const tool = byName['ml.recommend_restock'];
    expect(await tool.run(tool.parse({ productId: PRODUCT }), seller)).toEqual({
      available: false,
      reason: 'The ML service could not be reached',
    });
  });

  it('refuses a product of another store', async () => {
    const { byName, prisma } = setup();
    prisma.product.findFirst.mockResolvedValue(null);
    const tool = byName['ml.recommend_restock'];
    await expect(
      tool.run(tool.parse({ productId: PRODUCT }), seller),
    ).rejects.toBeInstanceOf(ToolInputError);
    expect(prisma.product.findFirst.mock.calls[0][0].where.storeId).toBe('s1');
  });
});

describe('seller.create_purchase_order', () => {
  it('needs approval and an idempotency key like any tool that writes', () => {
    const tool = setup().byName['seller.create_purchase_order'];
    expect(tool.sideEffect).toBe(true);
    expect(tool.requiresApproval).toBe(true);
    expect(() => tool.parse({ productId: PRODUCT, quantity: 0 })).toThrow(
      ToolInputError,
    );
    expect(() =>
      tool.parse({ productId: PRODUCT, quantity: 5, storeId: 'x' }),
    ).toThrow(ToolInputError);
  });

  it('records the order in the store of the account and sets the expected date', async () => {
    const { byName, prisma } = setup();
    const tool = byName['seller.create_purchase_order'];
    await tool.run(
      tool.parse({ productId: PRODUCT, quantity: 50, leadTimeDays: 10 }),
      seller,
    );
    const data = prisma.purchaseOrder.create.mock.calls[0][0].data;
    expect(data).toMatchObject({
      storeId: 's1',
      productId: PRODUCT,
      quantity: 50,
      createdById: 'u1',
    });
    expect((data.expectedAt as Date).toISOString().slice(0, 10)).toBe(
      '2026-12-11',
    );
  });

  it('refuses a product of another store and says what the approval is for', async () => {
    const { byName, prisma } = setup();
    const tool = byName['seller.create_purchase_order'];
    const input = tool.parse({ productId: PRODUCT, quantity: 50 });
    await expect(tool.approvalSummary!(input, seller)).resolves.toMatchObject({
      description: expect.stringContaining('50 units of Mug'),
    });
    prisma.product.findFirst.mockResolvedValue(null);
    await expect(tool.run(input, seller)).rejects.toBeInstanceOf(
      ToolInputError,
    );
    expect(prisma.purchaseOrder.create).not.toHaveBeenCalled();
  });
});

describe('seller.list_purchase_orders', () => {
  it('lists the open orders of the seller store', async () => {
    const { byName, prisma } = setup();
    const tool = byName['seller.list_purchase_orders'];
    const out = (await tool.run(tool.parse({}), seller)) as {
      product: string;
      quantity: number;
    }[];
    expect(out).toEqual([
      expect.objectContaining({ product: 'Mug', quantity: 50 }),
    ]);
    expect(prisma.purchaseOrder.findMany.mock.calls[0][0].where).toEqual({
      storeId: 's1',
      status: 'OPEN',
    });
  });
});
