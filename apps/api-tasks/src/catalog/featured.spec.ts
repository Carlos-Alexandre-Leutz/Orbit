import { BadRequestException } from '@nestjs/common';
import { ProductsService } from './products.service';

const product = (id: string) => ({ id, name: id });

describe('featured products', () => {
  const prisma = {
    store: { findUnique: jest.fn() },
    product: {
      findMany: jest.fn(),
      count: jest.fn(),
      updateMany: jest.fn().mockReturnValue('clear'),
      update: jest.fn((args: { where: { id: string } }) => args.where.id),
    },
    orderItem: { groupBy: jest.fn() },
    $transaction: jest.fn().mockResolvedValue([]),
  };
  const service = new ProductsService(
    prisma as never,
    { removeUnused: jest.fn() } as never,
  );
  const home = { store: 'shop', featuredFirst: true, pageSize: 4 };

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.store.findUnique.mockResolvedValue({
      id: 's1',
      featuredEnabled: true,
      featuredCount: 10,
    });
    prisma.product.count.mockResolvedValue(7);
  });

  describe('the order of the store home', () => {
    it('puts the seller picks first and the other products after them', async () => {
      prisma.product.findMany
        .mockResolvedValueOnce([product('a'), product('b')])
        .mockResolvedValueOnce([product('c'), product('d')]);
      const page = await service.list(home);
      expect(page.items.map((p) => p.id)).toEqual(['a', 'b', 'c', 'd']);
      expect(page.total).toBe(7);
      // The rest never repeats a pick, and starts at the first product that is not a pick.
      const rest = prisma.product.findMany.mock.calls[1][0];
      expect(rest.where.id).toEqual({ notIn: ['a', 'b'] });
      expect(rest.skip).toBe(0);
      expect(rest.take).toBe(2);
    });

    it('skips the picks already shown on an earlier page', async () => {
      prisma.product.findMany
        .mockResolvedValueOnce([product('a'), product('b'), product('c')])
        .mockResolvedValueOnce([product('d')]);
      const page = await service.list({ ...home, page: 2, pageSize: 2 });
      expect(page.items.map((p) => p.id)).toEqual(['c', 'd']);
      // 3 picks, page 2 of size 2: one pick left, so one product of the rest, from its start.
      const rest = prisma.product.findMany.mock.calls[1][0];
      expect(rest.skip).toBe(0);
      expect(rest.take).toBe(1);
    });

    it('does not read the rest when the picks fill the page', async () => {
      prisma.product.findMany.mockResolvedValueOnce([
        product('a'),
        product('b'),
        product('c'),
        product('d'),
        product('e'),
      ]);
      const page = await service.list(home);
      expect(page.items).toHaveLength(4);
      expect(prisma.product.findMany).toHaveBeenCalledTimes(1);
    });

    it('uses the best sellers when the seller picked nothing', async () => {
      prisma.product.findMany
        .mockResolvedValueOnce([]) // no picks
        .mockResolvedValueOnce([product('b'), product('a')]) // best sellers
        .mockResolvedValueOnce([product('c')]); // the rest
      prisma.orderItem.groupBy.mockResolvedValue([
        { productId: 'a', _sum: { quantity: 9 } },
        { productId: 'b', _sum: { quantity: 5 } },
      ]);
      const page = await service.list(home);
      expect(page.items.map((p) => p.id)).toEqual(['a', 'b', 'c']);
      const grouped = prisma.orderItem.groupBy.mock.calls[0][0];
      expect(grouped.where.order.storeId).toBe('s1');
      expect(grouped.where.order.status).toEqual({
        in: ['PAID', 'SHIPPED', 'DELIVERED'],
      });
    });

    it('keeps the plain order when there are no picks and no sales', async () => {
      prisma.product.findMany.mockResolvedValue([]);
      prisma.orderItem.groupBy.mockResolvedValue([]);
      await service.list(home);
      // The only list is the ordinary one, with no exclusion.
      const last = prisma.product.findMany.mock.calls.at(-1)?.[0];
      expect(last.where.id).toBeUndefined();
    });

    it('is off when the store turned it off or asked for zero', async () => {
      prisma.product.findMany.mockResolvedValue([]);
      prisma.store.findUnique.mockResolvedValue({
        id: 's1',
        featuredEnabled: false,
        featuredCount: 10,
      });
      await service.list(home);
      prisma.store.findUnique.mockResolvedValue({
        id: 's1',
        featuredEnabled: true,
        featuredCount: 0,
      });
      await service.list(home);
      expect(prisma.orderItem.groupBy).not.toHaveBeenCalled();
      expect(prisma.product.findMany).toHaveBeenCalledTimes(2);
    });

    it.each([
      ['a search', { q: 'cast' }],
      ['a category', { category: 'kitchen' }],
      ['the in-stock filter', { inStock: true }],
      ['a chosen sort', { sort: 'price_asc' as const }],
    ])('is ignored with %s', async (_name, extra) => {
      prisma.product.findMany.mockResolvedValue([]);
      await service.list({ ...home, ...extra });
      expect(prisma.store.findUnique).not.toHaveBeenCalled();
    });

    it('is ignored unless the store home asks for it', async () => {
      prisma.product.findMany.mockResolvedValue([]);
      await service.list({ store: 'shop' });
      expect(prisma.store.findUnique).not.toHaveBeenCalled();
    });

    it('only features products that are on sale and in stock', async () => {
      prisma.product.findMany.mockResolvedValue([]);
      prisma.orderItem.groupBy.mockResolvedValue([]);
      await service.list(home);
      const picks = prisma.product.findMany.mock.calls[0][0];
      expect(picks.where).toMatchObject({
        storeId: 's1',
        active: true,
        stock: { gt: 0 },
        featuredPosition: { not: null },
      });
      expect(picks.take).toBe(10);
    });
  });

  describe('setFeatured', () => {
    it('numbers the products from 1 and clears the old picks of that store', async () => {
      prisma.product.count.mockResolvedValue(2);
      await service.setFeatured('s1', { productIds: ['b', 'a', 'b'] });
      expect(prisma.product.updateMany).toHaveBeenCalledWith({
        where: { storeId: 's1', featuredPosition: { not: null } },
        data: { featuredPosition: null },
      });
      expect(prisma.product.update).toHaveBeenCalledWith({
        where: { id: 'b' },
        data: { featuredPosition: 1 },
      });
      expect(prisma.product.update).toHaveBeenCalledWith({
        where: { id: 'a' },
        data: { featuredPosition: 2 },
      });
      expect(prisma.product.update).toHaveBeenCalledTimes(2);
    });

    it('refuses a product that is not an active product of the store', async () => {
      prisma.product.count.mockResolvedValue(1);
      await expect(
        service.setFeatured('s1', { productIds: ['a', 'other-store'] }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(prisma.product.count).toHaveBeenCalledWith({
        where: {
          storeId: 's1',
          active: true,
          id: { in: ['a', 'other-store'] },
        },
      });
    });

    it('takes every product off with an empty list', async () => {
      await service.setFeatured('s1', { productIds: [] });
      expect(prisma.product.count).not.toHaveBeenCalled();
      expect(prisma.product.updateMany).toHaveBeenCalled();
      expect(prisma.product.update).not.toHaveBeenCalled();
    });
  });
});
