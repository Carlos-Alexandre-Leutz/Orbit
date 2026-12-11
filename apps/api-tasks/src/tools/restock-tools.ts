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
} from 'class-validator';
import { OrderStatus, Role } from '@prisma/client';
import { ForecastAnswer, MlClient, MlUnavailableError } from '../ml/ml-client';
import { restock, SERVICE_LEVELS } from '../ml/restock';
import { PrismaService } from '../prisma/prisma.service';
import { StoresService } from '../stores/stores.service';
import { dailySeries } from './ml-tools';
import { Tool, ToolContext, ToolInputError } from './tool';
import { parseInput } from './tool-input';

const HISTORY_DAYS = 120;
const MIN_UNITS = 20;
const DAY_MS = 86_400_000;
const REVIEW_DAYS = 7;
/** The forecast looks at most this many days ahead, so lead time plus review has to fit. */
const MAX_HORIZON = 28;
const MAX_LEAD_DAYS = MAX_HORIZON - REVIEW_DAYS;

class RecommendInput {
  @IsUUID() productId: string;
  /** Days from the order to the goods arriving. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_LEAD_DAYS)
  leadTimeDays?: number;
  /** The share of lead times to get through without running out: 0.9, 0.95 or 0.99. */
  @IsOptional()
  @Type(() => Number)
  @IsIn(Object.keys(SERVICE_LEVELS).map(Number))
  serviceLevel?: number;
}

class CreatePurchaseOrderInput {
  @IsUUID() productId: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(1_000_000) quantity: number;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(365)
  leadTimeDays?: number;
  @IsOptional() @IsString() @MaxLength(200) note?: string;
}

class NoInput {}

const object = (
  properties: Record<string, unknown>,
  required: string[] = [],
) => ({
  type: 'object',
  properties,
  required,
  additionalProperties: false,
});

const FORMULA_NOTICE =
  'This is a business formula (reorder point, safety stock, order quantity) applied to a model forecast trained on simulated data. Check it against what you know about your supplier before ordering.';

/**
 * The restock tools (PBI-29). The recommendation reads and only reads; the purchase order is a record the
 * seller approves first, and Orbit does not send it anywhere. The store is always the seller's own.
 */
export function createRestockTools(deps: {
  ml: MlClient;
  prisma: PrismaService;
  stores: StoresService;
  now?: () => Date;
}): Tool[] {
  const now = deps.now ?? (() => new Date());

  async function openOrders(storeId: string, productId: string) {
    const result = await deps.prisma.purchaseOrder.aggregate({
      where: { storeId, productId, status: 'OPEN' },
      _sum: { quantity: true },
    });
    return result._sum.quantity ?? 0;
  }

  const recommend: Tool<RecommendInput> = {
    name: 'ml.recommend_restock',
    description:
      'Recommends whether and how much to restock one product of the store: the reorder point, the safety stock and the order quantity, from the demand forecast, the stock on hand and what is already on order. Needs the product id; the lead time (days from order to arrival, default 7) and the service level (0.9, 0.95 or 0.99, default 0.95) are optional.',
    inputSchema: object(
      {
        productId: { type: 'string', format: 'uuid' },
        leadTimeDays: { type: 'integer', minimum: 1, maximum: MAX_LEAD_DAYS },
        serviceLevel: { type: 'number', enum: [0.9, 0.95, 0.99] },
      },
      ['productId'],
    ),
    roles: [Role.SELLER],
    sideEffect: false,
    requiresApproval: false,
    parse: (input) => parseInput(RecommendInput, input),
    async run(input, context: ToolContext) {
      const store = await deps.stores.ofSeller(context.actor.id);
      const product = await deps.prisma.product.findFirst({
        where: { id: input.productId, storeId: store.id },
        select: { name: true, stock: true },
      });
      if (!product)
        throw new ToolInputError('That product is not in your store');
      const today = now();
      const rows = await deps.prisma.orderItem.findMany({
        where: {
          productId: input.productId,
          order: {
            storeId: store.id,
            status: {
              in: [
                OrderStatus.PAID,
                OrderStatus.SHIPPED,
                OrderStatus.DELIVERED,
              ],
            },
            paidAt: { gte: new Date(today.getTime() - HISTORY_DAYS * DAY_MS) },
          },
        },
        select: { quantity: true, order: { select: { paidAt: true } } },
      });
      const history = dailySeries(
        rows.map((r) => ({ paidAt: r.order.paidAt, quantity: r.quantity })),
        today,
        HISTORY_DAYS,
      );
      const total = history.reduce((a, b) => a + b, 0);
      if (total < MIN_UNITS) {
        return {
          available: false,
          reason: `Not enough sales history to recommend a restock for ${product.name}: ${total} units sold in the last ${HISTORY_DAYS} days.`,
        };
      }
      const leadTimeDays = input.leadTimeDays ?? 7;
      const serviceLevel = input.serviceLevel ?? 0.95;
      let answer: ForecastAnswer;
      try {
        answer = await deps.ml.forecast({
          history,
          lastDate: today.toISOString().slice(0, 10),
          horizon: leadTimeDays + REVIEW_DAYS,
        });
      } catch (error) {
        if (error instanceof MlUnavailableError) {
          return { available: false, reason: error.message };
        }
        throw error;
      }
      const onOrder = await openOrders(store.id, input.productId);
      const result = restock({
        forecast: answer.forecast.map((d) => d.units),
        history: history.slice(-60),
        onHand: product.stock,
        onOrder,
        leadTimeDays,
        reviewDays: REVIEW_DAYS,
        serviceLevel,
      });
      return {
        available: true,
        product: product.name,
        onHand: product.stock,
        onOrder,
        leadTimeDays,
        serviceLevel,
        ...result,
        model: answer.model,
        notice: FORMULA_NOTICE,
      };
    },
    auditInput: (input) => ({
      productId: input.productId,
      leadTimeDays: input.leadTimeDays ?? 7,
      serviceLevel: input.serviceLevel ?? 0.95,
    }),
    auditOutput: (output) => {
      const o = output as Record<string, unknown>;
      return {
        available: o.available,
        model: o.model ?? null,
        reorderPoint: o.reorderPoint ?? null,
        shouldReorder: o.shouldReorder ?? null,
        orderQuantity: o.orderQuantity ?? null,
      };
    },
  };

  const create: Tool<CreatePurchaseOrderInput> = {
    name: 'seller.create_purchase_order',
    description:
      'Records a purchase order to restock one product of the store (the quantity and, optionally, the lead time in days and a note). Orbit keeps the record and counts it as stock on order; it does not send it to the supplier.',
    inputSchema: object(
      {
        productId: { type: 'string', format: 'uuid' },
        quantity: { type: 'integer', minimum: 1 },
        leadTimeDays: { type: 'integer', minimum: 0, maximum: 365 },
        note: { type: 'string', maxLength: 200 },
      },
      ['productId', 'quantity'],
    ),
    roles: [Role.SELLER],
    sideEffect: true,
    requiresApproval: true,
    parse: (input) => parseInput(CreatePurchaseOrderInput, input),
    async run(input, context: ToolContext) {
      const store = await deps.stores.ofSeller(context.actor.id);
      const product = await deps.prisma.product.findFirst({
        where: { id: input.productId, storeId: store.id },
        select: { id: true },
      });
      if (!product)
        throw new ToolInputError('That product is not in your store');
      const expectedAt =
        input.leadTimeDays === undefined
          ? null
          : new Date(now().getTime() + input.leadTimeDays * DAY_MS);
      const order = await deps.prisma.purchaseOrder.create({
        data: {
          storeId: store.id,
          productId: input.productId,
          quantity: input.quantity,
          note: input.note ?? null,
          expectedAt,
          createdById: context.actor.id,
        },
        select: { id: true, quantity: true, expectedAt: true },
      });
      return order;
    },
    async approvalSummary(input, context) {
      const store = await deps.stores.ofSeller(context.actor.id);
      const product = await deps.prisma.product.findFirst({
        where: { id: input.productId, storeId: store.id },
        select: { name: true },
      });
      return {
        description: `Record a purchase order of ${input.quantity} units of ${product?.name ?? 'a product'}${input.leadTimeDays !== undefined ? ` (expected in ${input.leadTimeDays} days)` : ''}`,
      };
    },
    auditInput: (input) => ({
      productId: input.productId,
      quantity: input.quantity,
    }),
  };

  const list: Tool<NoInput> = {
    name: 'seller.list_purchase_orders',
    description:
      'The open purchase orders of the store: product, quantity, when they are expected.',
    inputSchema: object({}),
    roles: [Role.SELLER],
    sideEffect: false,
    requiresApproval: false,
    parse: (input) => parseInput(NoInput, input ?? {}),
    async run(_input, context: ToolContext) {
      const store = await deps.stores.ofSeller(context.actor.id);
      const orders = await deps.prisma.purchaseOrder.findMany({
        where: { storeId: store.id, status: 'OPEN' },
        orderBy: { createdAt: 'desc' },
        take: 30,
        select: {
          id: true,
          quantity: true,
          expectedAt: true,
          note: true,
          createdAt: true,
          product: { select: { name: true, sku: true } },
        },
      });
      return orders.map((o) => ({
        id: o.id,
        product: o.product.name,
        sku: o.product.sku,
        quantity: o.quantity,
        expectedAt: o.expectedAt,
        createdAt: o.createdAt,
      }));
    },
    auditInput: () => ({}),
  };

  return [recommend, create, list] as Tool[];
}
