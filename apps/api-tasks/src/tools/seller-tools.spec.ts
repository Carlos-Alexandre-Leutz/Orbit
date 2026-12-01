import 'reflect-metadata';
import { Role } from '@prisma/client';
import { createSellerTools } from './seller-tools';
import { Tool, ToolContext, ToolInputError } from './tool';

const store = {
  id: 's1',
  slug: 'joao',
  name: 'Loja do João',
  tagline: '',
  description: '',
  contactEmail: '',
  contactPhone: '',
  published: false,
  shippingFlatCents: 1000,
  freeShippingOverCents: null,
  pickupEnabled: false,
  handlingDays: 1,
  deliveryDaysMin: 3,
  deliveryDaysMax: 7,
};
const context: ToolContext = { actor: { id: 'u1', role: Role.SELLER } };

function tools() {
  const deps = {
    products: {
      list: jest.fn().mockResolvedValue({
        total: 1,
        items: [
          {
            id: 'p1',
            sku: 'MUG',
            name: 'Mug',
            priceCents: 1250,
            stock: 3,
            description: 'x'.repeat(500),
            category: { name: 'Kitchen' },
          },
        ],
      }),
      create: jest
        .fn()
        .mockResolvedValue({ id: 'p2', sku: 'CUP', name: 'Cup' }),
      update: jest
        .fn()
        .mockResolvedValue({ id: 'p1', sku: 'MUG', name: 'Mug' }),
      remove: jest.fn().mockResolvedValue(undefined),
    },
    stores: {
      ofSeller: jest.fn().mockResolvedValue(store),
      summaryOf: jest
        .fn()
        .mockResolvedValue({ products: 1, revenueCents: 500 }),
      updateOwn: jest.fn().mockResolvedValue({}),
      salesOf: jest.fn().mockResolvedValue({}),
      stockOf: jest.fn().mockResolvedValue({}),
    },
    orders: {
      listForStore: jest.fn().mockResolvedValue([
        {
          id: 'o1',
          status: 'PAID',
          totalCents: 2000,
          customer: { name: 'Ana', email: 'ana@x.com' },
          items: [{ quantity: 2, name: 'Mug' }],
          deliveryMethod: 'SHIPPING',
          trackingCode: null,
          createdAt: new Date(),
        },
        {
          id: 'o2',
          status: 'DELIVERED',
          totalCents: 100,
          customer: { name: 'Bia', email: 'bia@x.com' },
          items: [],
          deliveryMethod: 'PICKUP',
          trackingCode: null,
          createdAt: new Date(),
        },
      ]),
      transition: jest.fn().mockResolvedValue({ id: 'o1', status: 'SHIPPED' }),
      cancel: jest.fn().mockResolvedValue({ id: 'o1', status: 'CANCELLED' }),
      get: jest.fn().mockResolvedValue({ status: 'PAID', totalCents: 2000 }),
    },
    prisma: {
      category: { findMany: jest.fn(), upsert: jest.fn() },
      product: { findFirst: jest.fn().mockResolvedValue({ name: 'Mug' }) },
    },
  };
  const byName = Object.fromEntries(
    createSellerTools(deps as never).map((t) => [t.name, t]),
  ) as Record<string, Tool>;
  return { deps, byName };
}

describe('seller tools', () => {
  it('are for the seller only', () => {
    const { byName } = tools();
    for (const tool of Object.values(byName)) {
      expect(tool.roles).toEqual([Role.SELLER]);
    }
  });

  it('ask for approval exactly when they change data', () => {
    const { byName } = tools();
    for (const tool of Object.values(byName)) {
      expect(tool.requiresApproval).toBe(tool.sideEffect);
    }
    expect(byName['seller.create_product'].sideEffect).toBe(true);
    expect(byName['seller.list_orders'].sideEffect).toBe(false);
  });

  it('take the store from the account, never from the input', async () => {
    const { byName, deps } = tools();
    expect(() =>
      byName['seller.list_products'].parse({ storeId: 'other' }),
    ).toThrow(ToolInputError);
    const input = byName['seller.list_products'].parse({ query: 'mug' });
    await byName['seller.list_products'].run(input, context);
    expect(deps.stores.ofSeller).toHaveBeenCalledWith('u1');
    expect(deps.products.list).toHaveBeenCalledWith(
      expect.objectContaining({ store: 'joao', q: 'mug' }),
    );
  });

  it('lists orders of the store, filtered by state', async () => {
    const { byName } = tools();
    const input = byName['seller.list_orders'].parse({ status: 'PAID' });
    const out = (await byName['seller.list_orders'].run(input, context)) as {
      id: string;
    }[];
    expect(out.map((o) => o.id)).toEqual(['o1']);
  });

  it('creates a product in the seller store and does not accept another store id', async () => {
    const { byName, deps } = tools();
    const tool = byName['seller.create_product'];
    expect(() =>
      tool.parse({
        sku: 'CUP',
        name: 'Cup',
        priceCents: 500,
        stock: 2,
        categorySlug: 'k',
        storeId: 'other',
      }),
    ).toThrow(ToolInputError);
    const input = tool.parse({
      sku: 'CUP',
      name: 'Cup',
      priceCents: 500,
      stock: 2,
      categorySlug: 'k',
    });
    await tool.run(input, context);
    expect(deps.products.create).toHaveBeenCalledWith('s1', input);
    await expect(tool.approvalSummary!(input, context)).resolves.toMatchObject({
      description: expect.stringContaining('$5.00'),
    });
  });

  it('refuses a price that is not a whole number of cents', () => {
    const { byName } = tools();
    expect(() =>
      byName['seller.create_product'].parse({
        sku: 'CUP',
        name: 'Cup',
        priceCents: 5.5,
        stock: 2,
        categorySlug: 'k',
      }),
    ).toThrow(ToolInputError);
  });

  it('changes a product by id, inside the seller store', async () => {
    const { byName, deps } = tools();
    const tool = byName['seller.update_product'];
    const input = tool.parse({
      productId: '3f2b8c1e-6b0a-4c7e-9d11-2a5b7c9d0e11',
      stock: 9,
    });
    await tool.run(input, context);
    expect(deps.products.update).toHaveBeenCalledWith(
      's1',
      '3f2b8c1e-6b0a-4c7e-9d11-2a5b7c9d0e11',
      { stock: 9 },
    );
  });

  it('refuses a store change that says nothing, or touches payment keys', () => {
    const { byName } = tools();
    const tool = byName['seller.update_store'];
    expect(() => tool.parse({})).toThrow(ToolInputError);
    expect(() => tool.parse({ paymentCredentials: 'x' })).toThrow(
      ToolInputError,
    );
    expect(tool.parse({ tagline: 'Fresh' })).toEqual({ tagline: 'Fresh' });
  });

  it('ships an order as the seller of its store', async () => {
    const { byName, deps } = tools();
    const tool = byName['seller.ship_order'];
    const input = tool.parse({
      orderId: '3f2b8c1e-6b0a-4c7e-9d11-2a5b7c9d0e11',
      trackingCode: ' BR123 ',
    });
    await tool.run(input, context);
    expect(deps.orders.transition).toHaveBeenCalledWith(
      '3f2b8c1e-6b0a-4c7e-9d11-2a5b7c9d0e11',
      'SHIPPED',
      { id: 'u1', role: Role.SELLER, storeId: 's1' },
      undefined,
      { trackingCode: 'BR123' },
    );
  });

  it('shows the refund on the approval of a paid order cancellation', async () => {
    const { byName } = tools();
    const tool = byName['seller.cancel_order'];
    const input = tool.parse({
      orderId: '3f2b8c1e-6b0a-4c7e-9d11-2a5b7c9d0e11',
    });
    await expect(tool.approvalSummary!(input, context)).resolves.toMatchObject({
      amountCents: 2000,
      description: expect.stringContaining('refund'),
    });
  });
});
