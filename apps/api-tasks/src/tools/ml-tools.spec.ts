import 'reflect-metadata';
import { Role } from '@prisma/client';
import { MlUnavailableError } from '../ml/ml-client';
import { createMlTools, dailySeries } from './ml-tools';
import { Tool, ToolContext, ToolInputError } from './tool';

const PRODUCT = '3f2b8c1e-6b0a-4c7e-9d11-2a5b7c9d0e11';
const TODAY = new Date('2026-12-01T12:00:00Z');
const seller: ToolContext = { actor: { id: 'u1', role: Role.SELLER } };
const visitor: ToolContext = {
  actor: { id: 'visitor:v1', role: Role.CUSTOMER },
  store: { id: 's1', slug: 'loja' },
};

const days = (n: number) => new Date(TODAY.getTime() - n * 86_400_000);

function setup(sold: { paidAt: Date | null; quantity: number }[] = []) {
  const ml = {
    forecast: jest.fn().mockResolvedValue({
      forecast: [
        { date: '2026-12-02', units: 3.14 },
        { date: '2026-12-03', units: 2.86 },
      ],
      model: { name: 'demand_forecast', version: 'v1' },
      simulated: true,
    }),
    estimateDelivery: jest.fn().mockResolvedValue({
      total_days: 6.4,
      total_days_upper: 8.1,
      model: { name: 'delivery_time', version: 'v9' },
    }),
  };
  const stores = {
    ofSeller: jest.fn().mockResolvedValue({ id: 's1', handlingDays: 2 }),
    bySlug: jest.fn().mockResolvedValue({ id: 's1', handlingDays: 1 }),
  };
  const prisma = {
    product: {
      findFirst: jest.fn().mockResolvedValue({ name: 'Mug' }),
    },
    orderItem: {
      findMany: jest
        .fn()
        .mockResolvedValue(
          sold.map((s) => ({
            quantity: s.quantity,
            order: { paidAt: s.paidAt },
          })),
        ),
    },
  };
  const byName = Object.fromEntries(
    createMlTools({ ml, prisma, stores, now: () => TODAY } as never).map(
      (t) => [t.name, t],
    ),
  ) as Record<string, Tool>;
  return { ml, stores, prisma, byName };
}

const enoughSales = Array.from({ length: 40 }, (_, i) => ({
  paidAt: days(i + 1),
  quantity: 2,
}));

describe('dailySeries', () => {
  it('fills the days with no sale with zero and puts the oldest day first', () => {
    const series = dailySeries(
      [
        { paidAt: days(0), quantity: 3 },
        { paidAt: days(2), quantity: 1 },
        { paidAt: days(2), quantity: 4 },
        { paidAt: days(50), quantity: 9 },
        { paidAt: null, quantity: 7 },
      ],
      TODAY,
      5,
    );
    expect(series).toEqual([0, 0, 5, 0, 3]);
  });
});

describe('ml.forecast_demand', () => {
  it('is for the seller of the store, and only reads', () => {
    const { byName } = setup();
    const tool = byName['ml.forecast_demand'];
    expect(tool.roles).toEqual([Role.SELLER]);
    expect(tool.sideEffect).toBe(false);
    expect(tool.requiresApproval).toBe(false);
    expect(() => tool.parse({ productId: PRODUCT, storeId: 'other' })).toThrow(
      ToolInputError,
    );
  });

  it('sends the sales of the product to the model and returns the days with the model version', async () => {
    const { byName, ml, prisma } = setup(enoughSales);
    const tool = byName['ml.forecast_demand'];
    const out = (await tool.run(
      tool.parse({ productId: PRODUCT, days: 2 }),
      seller,
    )) as {
      available: boolean;
      totalUnits: number;
      model: { version: string };
    };
    expect(out.available).toBe(true);
    expect(out.totalUnits).toBe(6);
    expect(out.model.version).toBe('v1');
    const sent = ml.forecast.mock.calls[0][0] as {
      history: number[];
      lastDate: string;
      horizon: number;
    };
    expect(sent.history).toHaveLength(120);
    expect(sent.lastDate).toBe('2026-12-01');
    expect(sent.horizon).toBe(2);
    // The query is limited to the product and to the seller's own store.
    expect(prisma.orderItem.findMany.mock.calls[0][0].where).toMatchObject({
      productId: PRODUCT,
      order: { storeId: 's1' },
    });
  });

  it('refuses a product of another store', async () => {
    const { byName, prisma } = setup(enoughSales);
    prisma.product.findFirst.mockResolvedValue(null);
    const tool = byName['ml.forecast_demand'];
    await expect(
      tool.run(tool.parse({ productId: PRODUCT }), seller),
    ).rejects.toBeInstanceOf(ToolInputError);
    expect(prisma.product.findFirst.mock.calls[0][0].where).toMatchObject({
      storeId: 's1',
    });
  });

  it('says there is not enough history instead of calling the model', async () => {
    const { byName, ml } = setup([{ paidAt: days(1), quantity: 2 }]);
    const tool = byName['ml.forecast_demand'];
    const out = (await tool.run(
      tool.parse({ productId: PRODUCT }),
      seller,
    )) as {
      available: boolean;
      reason: string;
    };
    expect(out.available).toBe(false);
    expect(out.reason).toMatch(/not enough sales history/i);
    expect(ml.forecast).not.toHaveBeenCalled();
  });

  it('tells the agent the service is down, without inventing a number', async () => {
    const { byName, ml } = setup(enoughSales);
    ml.forecast.mockRejectedValue(
      new MlUnavailableError('The ML service could not be reached'),
    );
    const tool = byName['ml.forecast_demand'];
    expect(await tool.run(tool.parse({ productId: PRODUCT }), seller)).toEqual({
      available: false,
      reason: 'The ML service could not be reached',
    });
  });

  it('audits the model version, the inputs and the output, not the name or the series', async () => {
    const { byName } = setup(enoughSales);
    const tool = byName['ml.forecast_demand'];
    const input = tool.parse({ productId: PRODUCT, days: 2 });
    expect(tool.auditInput!(input)).toEqual({ productId: PRODUCT, days: 2 });
    const out = await tool.run(input, seller);
    expect(tool.auditOutput!(out)).toEqual({
      available: true,
      model: { name: 'demand_forecast', version: 'v1' },
      totalUnits: 6,
      historyDays: 120,
      unitsSoldInHistory: 80,
    });
  });
});

describe('ml.estimate_delivery', () => {
  it('is for a visitor and for the seller', () => {
    const { byName } = setup();
    expect(byName['ml.estimate_delivery'].roles).toEqual([
      Role.CUSTOMER,
      Role.SELLER,
    ]);
  });

  it('uses the store of the link for a visitor and the handling days of that store', async () => {
    const { byName, ml, stores } = setup();
    const tool = byName['ml.estimate_delivery'];
    const out = (await tool.run(tool.parse({ state: 'sc' }), visitor)) as {
      usualDays: number;
      upToDays: number;
      handlingDays: number;
    };
    expect(stores.bySlug).toHaveBeenCalledWith('loja');
    expect(ml.estimateDelivery).toHaveBeenCalledWith(
      expect.objectContaining({ state: 'SC', handlingDays: 1, month: 12 }),
    );
    expect(out).toMatchObject({
      usualDays: 6.4,
      upToDays: 8.1,
      handlingDays: 1,
    });
  });

  it('uses the store of the account for a seller', async () => {
    const { byName, stores } = setup();
    const tool = byName['ml.estimate_delivery'];
    await tool.run(tool.parse({ state: 'RJ', express: true }), seller);
    expect(stores.ofSeller).toHaveBeenCalledWith('u1');
  });

  it('refuses a state that is not two letters, and a store id', () => {
    const { byName } = setup();
    const tool = byName['ml.estimate_delivery'];
    expect(() => tool.parse({ state: 'Santa Catarina' })).toThrow(
      ToolInputError,
    );
    expect(() => tool.parse({ state: 'SC', storeId: 'x' })).toThrow(
      ToolInputError,
    );
  });

  it('says the service is down in a sentence', async () => {
    const { byName, ml } = setup();
    ml.estimateDelivery.mockRejectedValue(
      new MlUnavailableError('The ML service is not configured'),
    );
    const tool = byName['ml.estimate_delivery'];
    expect(await tool.run(tool.parse({ state: 'SC' }), visitor)).toEqual({
      available: false,
      reason: 'The ML service is not configured',
    });
  });
});
