import { mixPicks, ProductsService } from './products.service';

const product = (id: string) => ({ id, name: id });

describe('mixPicks', () => {
  it('alternates the seller and the shopper picks, a product only once', () => {
    const out = mixPicks(
      [product('s1'), product('s2'), product('s3')],
      [product('f1'), product('s2'), product('f2')],
    );
    expect(out.map((p) => p.id)).toEqual(['s1', 'f1', 's2', 'f2', 's3']);
  });

  it('keeps going with one list when the other runs out', () => {
    expect(
      mixPicks([], [product('f1'), product('f2')]).map((p) => p.id),
    ).toEqual(['f1', 'f2']);
    expect(mixPicks([product('s1')], []).map((p) => p.id)).toEqual(['s1']);
  });
});

describe('picks for a shopper', () => {
  const prisma = {
    store: { findUnique: jest.fn() },
    user: { findUnique: jest.fn() },
    product: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      count: jest.fn().mockResolvedValue(9),
    },
    orderItem: { findMany: jest.fn(), groupBy: jest.fn() },
    cartItem: { findMany: jest.fn() },
    productView: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
    },
  };
  const engine = { recommend: jest.fn() };
  const service = new ProductsService(
    prisma as never,
    { removeUnused: jest.fn() } as never,
    engine,
  );
  const home = { store: 'shop', featuredFirst: true, pageSize: 6 };
  const settings = {
    id: 's1',
    featuredEnabled: true,
    featuredCount: 10,
    forYouEnabled: true,
    forYouCount: 10,
  };

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.product.count.mockResolvedValue(9);
    prisma.store.findUnique.mockResolvedValue(settings);
    prisma.user.findUnique.mockResolvedValue({ personalize: true });
    prisma.orderItem.findMany.mockResolvedValue([
      { productId: 'bought', order: { createdAt: new Date('2026-12-01') } },
    ]);
    prisma.cartItem.findMany.mockResolvedValue([{ productId: 'carted' }]);
    prisma.productView.findMany.mockResolvedValue([
      { productId: 'looked', createdAt: new Date('2026-12-05') },
    ]);
    engine.recommend.mockReturnValue(['f1', 'f2']);
  });

  /** The calls of `product.findMany`, told apart by what they ask for. */
  function stubProducts() {
    prisma.product.findMany.mockImplementation(
      (args: { where: Record<string, unknown>; select?: unknown }) => {
        const where = args.where;
        if (where.featuredPosition) return [product('s1'), product('s2')];
        if (where.id && 'in' in (where.id as object) && !args.select) {
          return [product('f2'), product('f1')]; // the picks, in any order
        }
        if (args.select && where.storeId && !where.active) {
          return [
            { id: 'bought', categoryId: 'a', priceCents: 1000 },
            { id: 'carted', categoryId: 'a', priceCents: 1000 },
            { id: 'looked', categoryId: 'b', priceCents: 2000 },
          ];
        }
        if (args.select && where.active) {
          return [
            {
              id: 'x',
              categoryId: 'a',
              priceCents: 900,
              createdAt: new Date(),
            },
          ];
        }
        return [];
      },
    );
  }

  it('mixes the picks for the shopper with the seller picks, with no label', async () => {
    stubProducts();
    const page = await service.list(home, { userId: 'u1' });
    expect(page.items.slice(0, 4).map((p) => p.id)).toEqual([
      's1',
      'f1',
      's2',
      'f2',
    ]);
  });

  it('feeds the engine with the signals of this shopper in this store only', async () => {
    stubProducts();
    await service.list(home, { userId: 'u1' });
    const input = engine.recommend.mock.calls[0][0];
    expect(
      (input.signals as { kind: string }[]).map((s) => s.kind).sort(),
    ).toEqual(['cart', 'purchase', 'view']);
    expect(input.limit).toBe(10);
    expect(
      prisma.orderItem.findMany.mock.calls[0][0].where.order,
    ).toMatchObject({
      userId: 'u1',
      storeId: 's1',
    });
    expect(prisma.cartItem.findMany.mock.calls[0][0].where.cart).toEqual({
      userId: 'u1',
      storeId: 's1',
    });
    expect(prisma.productView.findMany.mock.calls[0][0].where).toEqual({
      userId: 'u1',
      storeId: 's1',
    });
  });

  it('does not suggest what the shopper already bought or has in the cart', async () => {
    stubProducts();
    await service.list(home, { userId: 'u1' });
    const candidates = prisma.product.findMany.mock.calls
      .map((c) => c[0])
      .find((a) => a.take === 500);
    expect(candidates.where.id).toEqual({ notIn: ['bought', 'carted'] });
    expect(candidates.where).toMatchObject({
      storeId: 's1',
      active: true,
      stock: { gt: 0 },
    });
  });

  it.each([
    ['is a visitor', undefined],
    ['turned personalization off', 'off'],
  ])('adds nothing for a shopper who %s', async (_name, who) => {
    stubProducts();
    if (who === 'off') {
      prisma.user.findUnique.mockResolvedValue({ personalize: false });
    }
    const page = await service.list(
      home,
      who === 'off' ? { userId: 'u1' } : {},
    );
    expect(engine.recommend).not.toHaveBeenCalled();
    expect(page.items.slice(0, 2).map((p) => p.id)).toEqual(['s1', 's2']);
  });

  it('adds nothing when the store turned the picks off, and keeps the seller picks', async () => {
    stubProducts();
    prisma.store.findUnique.mockResolvedValue({
      ...settings,
      forYouEnabled: false,
    });
    const page = await service.list(home, { userId: 'u1' });
    expect(engine.recommend).not.toHaveBeenCalled();
    expect(page.items.slice(0, 2).map((p) => p.id)).toEqual(['s1', 's2']);
  });

  it('adds nothing for a shopper who has done nothing in the store yet', async () => {
    stubProducts();
    prisma.orderItem.findMany.mockResolvedValue([]);
    prisma.cartItem.findMany.mockResolvedValue([]);
    prisma.productView.findMany.mockResolvedValue([]);
    await service.list(home, { userId: 'u1' });
    expect(engine.recommend).not.toHaveBeenCalled();
  });

  it('still shows the shopper picks when the seller turned their own picks off', async () => {
    stubProducts();
    prisma.store.findUnique.mockResolvedValue({
      ...settings,
      featuredEnabled: false,
    });
    const page = await service.list(home, { userId: 'u1' });
    expect(page.items.slice(0, 2).map((p) => p.id)).toEqual(['f1', 'f2']);
  });

  describe('recordView', () => {
    it('notes a view of an active product', async () => {
      prisma.product.findFirst.mockResolvedValue({ storeId: 's1' });
      prisma.productView.findFirst.mockResolvedValue(null);
      await expect(service.recordView('u1', 'p1')).resolves.toEqual({
        recorded: true,
      });
      expect(prisma.productView.create).toHaveBeenCalledWith({
        data: { userId: 'u1', productId: 'p1', storeId: 's1' },
      });
    });

    it('notes nothing for a shopper who turned personalization off', async () => {
      prisma.user.findUnique.mockResolvedValue({ personalize: false });
      await expect(service.recordView('u1', 'p1')).resolves.toEqual({
        recorded: false,
      });
      expect(prisma.productView.create).not.toHaveBeenCalled();
    });

    it('does not note the same product again within half an hour', async () => {
      prisma.product.findFirst.mockResolvedValue({ storeId: 's1' });
      prisma.productView.findFirst.mockResolvedValue({ id: 'v1' });
      await expect(service.recordView('u1', 'p1')).resolves.toEqual({
        recorded: false,
      });
      expect(prisma.productView.create).not.toHaveBeenCalled();
    });

    it('notes nothing for a product that is not on sale', async () => {
      prisma.product.findFirst.mockResolvedValue(null);
      await expect(service.recordView('u1', 'gone')).resolves.toEqual({
        recorded: false,
      });
    });
  });
});
