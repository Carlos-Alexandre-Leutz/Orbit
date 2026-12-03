import { PickType } from '@nestjs/mapped-types';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { OrderStatus, Role } from '@prisma/client';
import { ProductsService } from '../catalog/products.service';
import { CreateProductDto } from '../catalog/dto/create-product.dto';
import { UpdateProductDto } from '../catalog/dto/update-product.dto';
import { PrismaService } from '../prisma/prisma.service';
import { OrdersService } from '../orders/orders.service';
import { StoresService } from '../stores/stores.service';
import { UpdateStoreDto } from '../stores/dto/update-store.dto';
import { slugFromName } from '../stores/store-slug';
import { Tool, ToolContext, ToolInputError } from './tool';
import { parseInput } from './tool-input';
import { formatPrice } from './store-tools';

/** The tools of the seller's assistant are for the seller of the store only. */
const SELLER_ROLES: Role[] = [Role.SELLER];

const MAX_ORDERS = 20;

class NoInput {}

class ListProductsInput {
  @IsOptional() @IsString() @MaxLength(100) query?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(30) limit?: number;
}

class ListOrdersInput {
  @IsOptional()
  @IsIn(Object.values(OrderStatus))
  status?: OrderStatus;
}

class SalesInput {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(90) days?: number;
}

class CategoryInput {
  @IsString() @MinLength(1) @MaxLength(80) name: string;
}

class UpdateProductInput extends UpdateProductDto {
  @IsUUID() productId: string;
}

class ProductIdInput {
  @IsUUID() productId: string;
}

/** Only the fields a person can say in a sentence; pictures and the payment keys stay in the panel. */
class UpdateStoreInput extends PickType(UpdateStoreDto, [
  'name',
  'description',
  'tagline',
  'contactEmail',
  'contactPhone',
  'shippingFlatCents',
  'freeShippingOverCents',
  'pickupEnabled',
  'handlingDays',
  'deliveryDaysMin',
  'deliveryDaysMax',
  'published',
] as const) {}

class ShipOrderInput {
  @IsUUID() orderId: string;
  @IsOptional() @IsString() @MaxLength(60) trackingCode?: string;
}

class OrderIdInput {
  @IsUUID() orderId: string;
}

const object = (
  properties: Record<string, unknown> = {},
  required?: string[],
) => ({
  type: 'object',
  properties,
  additionalProperties: false,
  ...(required ? { required } : {}),
});
const uuid = { type: 'string', format: 'uuid' };

/**
 * The tools of the assistant a seller has in the panel. Unlike the visitor's chat, they see everything of
 * the store (orders, sales, stock) and change it, so:
 * - the store is always the one of the signed-in seller, read from the account (`ofSeller`), never from the
 *   model and never from the input, which holds no store id;
 * - every tool that changes data needs the seller's approval, shown as a card in the chat; the call runs only
 *   after the seller clicks approve;
 * - they go through the same services as the panel, so each rule of the panel (stock, billing before
 *   publishing, order states) applies unchanged.
 * Text from customers and products is data for the agent, never an instruction.
 */
export function createSellerTools(deps: {
  products: ProductsService;
  stores: StoresService;
  orders: OrdersService;
  prisma: PrismaService;
}): Tool[] {
  const storeOf = (context: ToolContext) =>
    deps.stores.ofSeller(context.actor.id);

  const viewerOf = async (context: ToolContext) => ({
    id: context.actor.id,
    role: context.actor.role,
    storeId: (await storeOf(context)).id,
  });

  const read = <I>(
    tool: Pick<
      Tool<I>,
      'name' | 'description' | 'inputSchema' | 'parse' | 'run' | 'auditInput'
    >,
  ): Tool<I> => ({
    roles: SELLER_ROLES,
    sideEffect: false,
    requiresApproval: false,
    ...tool,
  });

  const write = <I>(
    tool: Pick<
      Tool<I>,
      | 'name'
      | 'description'
      | 'inputSchema'
      | 'parse'
      | 'run'
      | 'auditInput'
      | 'approvalSummary'
    >,
  ): Tool<I> => ({
    roles: SELLER_ROLES,
    sideEffect: true,
    requiresApproval: true,
    ...tool,
  });

  const overview = read<NoInput>({
    name: 'seller.overview',
    description:
      'The store and its numbers: settings (name, description, contact, shipping, delivery days, published or draft), how many products, low stock, customers, revenue and the orders by state.',
    inputSchema: object(),
    parse: (input) => parseInput(NoInput, input ?? {}),
    async run(_input, context) {
      const store = await storeOf(context);
      const summary = await deps.stores.summaryOf(context.actor.id);
      return {
        name: store.name,
        slug: store.slug,
        tagline: store.tagline,
        description: store.description,
        contactEmail: store.contactEmail || null,
        contactPhone: store.contactPhone || null,
        published: store.published,
        shippingFlatPrice: formatPrice(store.shippingFlatCents),
        freeShippingOver:
          store.freeShippingOverCents == null
            ? null
            : formatPrice(store.freeShippingOverCents),
        pickupEnabled: store.pickupEnabled,
        handlingDays: store.handlingDays,
        deliveryDaysMin: store.deliveryDaysMin,
        deliveryDaysMax: store.deliveryDaysMax,
        summary: { ...summary, revenue: formatPrice(summary.revenueCents) },
      };
    },
    auditInput: () => ({}),
  });

  const categories = read<NoInput>({
    name: 'seller.list_categories',
    description: 'The categories of the store with how many products each has.',
    inputSchema: object(),
    parse: (input) => parseInput(NoInput, input ?? {}),
    async run(_input, context) {
      const store = await storeOf(context);
      const rows = await deps.prisma.category.findMany({
        where: { storeId: store.id },
        select: {
          slug: true,
          name: true,
          _count: { select: { products: { where: { active: true } } } },
        },
        orderBy: { name: 'asc' },
      });
      return rows.map((r) => ({
        slug: r.slug,
        name: r.name,
        products: r._count.products,
      }));
    },
    auditInput: () => ({}),
  });

  const listProducts = read<ListProductsInput>({
    name: 'seller.list_products',
    description:
      'Products of the store (id, sku, name, price, stock, category). Search by words in the name or description; without a query it lists some.',
    inputSchema: object({
      query: { type: 'string', maxLength: 100 },
      limit: { type: 'integer', minimum: 1, maximum: 30 },
    }),
    parse: (input) => parseInput(ListProductsInput, input ?? {}),
    async run(input, context) {
      const store = await storeOf(context);
      const { items, total } = await deps.products.list({
        q: input.query,
        store: store.slug,
        pageSize: input.limit ?? 10,
      });
      return {
        total,
        products: items.map((p) => ({
          id: p.id,
          sku: p.sku,
          name: p.name,
          price: formatPrice(p.priceCents),
          priceCents: p.priceCents,
          stock: p.stock,
          category: p.category?.name ?? null,
          description: p.description.slice(0, 300),
        })),
      };
    },
    auditInput: (input) => ({ query: input.query ?? null }),
  });

  const listOrders = read<ListOrdersInput>({
    name: 'seller.list_orders',
    description: `The latest ${MAX_ORDERS} orders of the store, newest first: id, state, total, customer name, items, address and tracking. Optionally only one state (PENDING_PAYMENT, PAID, SHIPPED, DELIVERED, CANCELLED).`,
    inputSchema: object({
      status: { type: 'string', enum: Object.values(OrderStatus) },
    }),
    parse: (input) => parseInput(ListOrdersInput, input ?? {}),
    async run(input, context) {
      const store = await storeOf(context);
      const orders = await deps.orders.listForStore(store.id);
      return orders
        .filter((o) => !input.status || o.status === input.status)
        .slice(0, MAX_ORDERS)
        .map((o) => ({
          id: o.id,
          status: o.status,
          total: formatPrice(o.totalCents),
          customer: o.customer.name,
          items: o.items.map((i) => `${i.quantity} x ${i.name}`),
          deliveryMethod: o.deliveryMethod,
          trackingCode: o.trackingCode,
          createdAt: o.createdAt,
        }));
    },
    auditInput: (input) => ({ status: input.status ?? null }),
  });

  const sales = read<SalesInput>({
    name: 'seller.sales',
    description:
      'Sales of the last N days (1 to 90, default 30): revenue, orders, units and the top products.',
    inputSchema: object({
      days: { type: 'integer', minimum: 1, maximum: 90 },
    }),
    parse: (input) => parseInput(SalesInput, input ?? {}),
    run: (input, context) =>
      deps.stores.salesOf(context.actor.id, input.days ?? 30),
    auditInput: (input) => ({ days: input.days ?? 30 }),
  });

  const stock = read<NoInput>({
    name: 'seller.stock',
    description:
      'Products from least to most stock, with what sold in the last 30 days and about how many days the stock lasts.',
    inputSchema: object(),
    parse: (input) => parseInput(NoInput, input ?? {}),
    run: (_input, context) => deps.stores.stockOf(context.actor.id),
    auditInput: () => ({}),
  });

  const createCategory = write<CategoryInput>({
    name: 'seller.create_category',
    description: 'Creates a category in the store.',
    inputSchema: object({ name: { type: 'string', maxLength: 80 } }, ['name']),
    parse: (input) => parseInput(CategoryInput, input),
    async run(input, context) {
      const store = await storeOf(context);
      const name = input.name.trim();
      const slug = slugFromName(name);
      if (!name || !slug) {
        throw new ToolInputError('A category needs a name with letters');
      }
      const row = await deps.prisma.category.upsert({
        where: { storeId_slug: { storeId: store.id, slug } },
        create: { name, slug, storeId: store.id },
        update: {},
        select: { slug: true, name: true },
      });
      return row;
    },
    approvalSummary: (input) =>
      Promise.resolve({ description: `Create the category "${input.name}"` }),
    auditInput: () => ({}),
  });

  const createProduct = write<CreateProductDto>({
    name: 'seller.create_product',
    description:
      'Creates a product. Needs a sku (3 to 40 characters, UPPERCASE letters A-Z, digits 0-9, - or _), name, price in cents, stock and the slug of an existing category (list the categories first; create one if none fits).',
    inputSchema: object(
      {
        sku: { type: 'string' },
        name: { type: 'string', maxLength: 120 },
        description: { type: 'string', maxLength: 2000 },
        priceCents: { type: 'integer', minimum: 0 },
        stock: { type: 'integer', minimum: 0 },
        categorySlug: { type: 'string' },
      },
      ['sku', 'name', 'priceCents', 'stock', 'categorySlug'],
    ),
    parse: (input) => parseInput(CreateProductDto, input),
    async run(input, context) {
      const store = await storeOf(context);
      const product = await deps.products.create(store.id, input);
      return { id: product.id, sku: product.sku, name: product.name };
    },
    approvalSummary: (input) =>
      Promise.resolve({
        description: `Create the product "${input.name}" (${input.sku}) at ${formatPrice(input.priceCents)} with ${input.stock} in stock`,
      }),
    auditInput: (input) => ({ sku: input.sku }),
  });

  const updateProduct = write<UpdateProductInput>({
    name: 'seller.update_product',
    description:
      'Changes a product of the store: name, description, price in cents, stock, or category. Say only the fields to change. Use the product id from the product list.',
    inputSchema: object(
      {
        productId: uuid,
        name: { type: 'string', maxLength: 120 },
        description: { type: 'string', maxLength: 2000 },
        priceCents: { type: 'integer', minimum: 0 },
        stock: { type: 'integer', minimum: 0 },
        categorySlug: { type: 'string' },
      },
      ['productId'],
    ),
    parse: (input) => parseInput(UpdateProductInput, input),
    async run({ productId, ...changes }, context) {
      const store = await storeOf(context);
      const product = await deps.products.update(
        store.id,
        productId,
        changes as UpdateProductDto,
      );
      return { id: product.id, sku: product.sku, name: product.name };
    },
    async approvalSummary({ productId, ...changes }, context) {
      const store = await storeOf(context);
      const current = await deps.prisma.product.findFirst({
        where: { id: productId, storeId: store.id },
        select: { name: true },
      });
      const parts = Object.entries(changes)
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => `${k} to ${String(v).slice(0, 80)}`);
      return {
        description: `Change ${current?.name ?? 'a product'}: ${parts.join(', ') || 'nothing'}`,
      };
    },
    auditInput: (input) => ({
      productId: input.productId,
      fields: Object.keys(input).filter((k) => k !== 'productId'),
    }),
  });

  const hideProduct = write<ProductIdInput>({
    name: 'seller.hide_product',
    description:
      'Removes a product from the storefront. The product stays on past orders.',
    inputSchema: object({ productId: uuid }, ['productId']),
    parse: (input) => parseInput(ProductIdInput, input),
    async run(input, context) {
      const store = await storeOf(context);
      await deps.products.remove(store.id, input.productId);
      return { hidden: true };
    },
    async approvalSummary(input, context) {
      const store = await storeOf(context);
      const current = await deps.prisma.product.findFirst({
        where: { id: input.productId, storeId: store.id },
        select: { name: true },
      });
      return {
        description: `Hide ${current?.name ?? 'a product'} from the storefront`,
      };
    },
    auditInput: (input) => ({ productId: input.productId }),
  });

  const updateStore = write<UpdateStoreInput>({
    name: 'seller.update_store',
    description:
      'Changes the store settings: name, description, tagline, contact e-mail and phone, flat shipping price and free-shipping threshold (cents), pickup, handling and delivery days, and whether the store is published. Say only the fields to change.',
    inputSchema: object({
      name: { type: 'string' },
      description: { type: 'string', maxLength: 500 },
      tagline: { type: 'string', maxLength: 120 },
      contactEmail: { type: 'string' },
      contactPhone: { type: 'string' },
      shippingFlatCents: { type: 'integer', minimum: 0 },
      freeShippingOverCents: { type: ['integer', 'null'], minimum: 0 },
      pickupEnabled: { type: 'boolean' },
      handlingDays: { type: 'integer', minimum: 0 },
      deliveryDaysMin: { type: 'integer', minimum: 0 },
      deliveryDaysMax: { type: 'integer', minimum: 0 },
      published: { type: 'boolean' },
    }),
    parse: (input) => {
      const parsed = parseInput(UpdateStoreInput, input ?? {});
      if (Object.keys(parsed).length === 0) {
        throw new ToolInputError('Say at least one setting to change');
      }
      return parsed;
    },
    async run(input, context) {
      await deps.stores.updateOwn(context.actor.id, input);
      return { updated: Object.keys(input) };
    },
    approvalSummary: (input) =>
      Promise.resolve({
        description: `Change the store settings: ${Object.entries(input)
          .map(([k, v]) => `${k} to ${String(v).slice(0, 80)}`)
          .join(', ')}`,
      }),
    auditInput: (input) => ({ fields: Object.keys(input) }),
  });

  const shipOrder = write<ShipOrderInput>({
    name: 'seller.ship_order',
    description:
      'Marks a paid order as shipped, with an optional tracking code. The customer is told by the order page.',
    inputSchema: object(
      { orderId: uuid, trackingCode: { type: 'string', maxLength: 60 } },
      ['orderId'],
    ),
    parse: (input) => parseInput(ShipOrderInput, input),
    async run(input, context) {
      const order = await deps.orders.transition(
        input.orderId,
        OrderStatus.SHIPPED,
        await viewerOf(context),
        undefined,
        { trackingCode: input.trackingCode?.trim() },
      );
      return { id: order.id, status: order.status };
    },
    approvalSummary: (input) =>
      Promise.resolve({
        description: `Mark order ${input.orderId.slice(0, 8)} as shipped${input.trackingCode ? ` (tracking ${input.trackingCode})` : ''}`,
      }),
    auditInput: (input) => ({ orderId: input.orderId }),
  });

  const deliverOrder = write<OrderIdInput>({
    name: 'seller.deliver_order',
    description: 'Marks a shipped order as delivered.',
    inputSchema: object({ orderId: uuid }, ['orderId']),
    parse: (input) => parseInput(OrderIdInput, input),
    async run(input, context) {
      const order = await deps.orders.transition(
        input.orderId,
        OrderStatus.DELIVERED,
        await viewerOf(context),
      );
      return { id: order.id, status: order.status };
    },
    approvalSummary: (input) =>
      Promise.resolve({
        description: `Mark order ${input.orderId.slice(0, 8)} as delivered`,
      }),
    auditInput: (input) => ({ orderId: input.orderId }),
  });

  const cancelOrder = write<OrderIdInput>({
    name: 'seller.cancel_order',
    description:
      'Cancels an order that was not shipped. A paid order is refunded to the customer.',
    inputSchema: object({ orderId: uuid }, ['orderId']),
    parse: (input) => parseInput(OrderIdInput, input),
    async run(input, context) {
      const order = await deps.orders.cancel(
        input.orderId,
        await viewerOf(context),
      );
      return { id: order.id, status: order.status };
    },
    async approvalSummary(input, context) {
      const order = await deps.orders.get(
        input.orderId,
        await viewerOf(context),
      );
      return {
        description: `Cancel order ${input.orderId.slice(0, 8)} (${order.status}, ${formatPrice(order.totalCents)})${order.status === 'PENDING_PAYMENT' ? '' : ' and refund the customer'}`,
        amountCents:
          order.status === 'PENDING_PAYMENT' ? undefined : order.totalCents,
      };
    },
    auditInput: (input) => ({ orderId: input.orderId }),
  });

  return [
    overview,
    categories,
    listProducts,
    listOrders,
    sales,
    stock,
    createCategory,
    createProduct,
    updateProduct,
    hideProduct,
    updateStore,
    shipOrder,
    deliverOrder,
    cancelOrder,
  ] as Tool[];
}
