import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { OrderStatus, Role } from '@prisma/client';
import { MlClient, MlUnavailableError } from '../ml/ml-client';
import { PrismaService } from '../prisma/prisma.service';
import { StoresService } from '../stores/stores.service';
import { Tool, ToolContext, ToolInputError } from './tool';
import { parseInput } from './tool-input';

/** Days of sales the forecast reads, and the least it needs (the model's own minimum). */
const HISTORY_DAYS = 120;
const MIN_HISTORY_DAYS = 28;
const MIN_UNITS = 20;
const DAY_MS = 86_400_000;

class ForecastInput {
  @IsUUID() productId: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(28) days?: number;
}

class DeliveryInput {
  /** The two-letter code of the destination state. */
  @IsString() @Matches(/^[A-Za-z]{2}$/) state: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(6) weekday?: number;
  @IsOptional() @IsBoolean() express?: boolean;
}

const object = (properties: Record<string, unknown>, required: string[]) => ({
  type: 'object',
  properties,
  required,
  additionalProperties: false,
});

/** Zero-filled daily units, oldest first, for `days` days ending on `today` (UTC). */
export function dailySeries(
  rows: { paidAt: Date | null; quantity: number }[],
  today: Date,
  days: number,
): number[] {
  const end = Date.UTC(
    today.getUTCFullYear(),
    today.getUTCMonth(),
    today.getUTCDate(),
  );
  const series = new Array<number>(days).fill(0);
  for (const row of rows) {
    if (!row.paidAt) continue;
    const day = Date.UTC(
      row.paidAt.getUTCFullYear(),
      row.paidAt.getUTCMonth(),
      row.paidAt.getUTCDate(),
    );
    const index = days - 1 - Math.round((end - day) / DAY_MS);
    if (index >= 0 && index < days) series[index]! += row.quantity;
  }
  return series;
}

const notice =
  'The model was trained on simulated data, so treat the numbers as an estimate and not as a promise.';

/**
 * The tools that call the ML service (PBI-28). They only read: they turn the store's own sales into the
 * series the model takes, and write to the audit log which model version answered, with what, and what it
 * said. When the service is down they answer `available: false` with a sentence, so the agent can tell the
 * person instead of inventing a number.
 */
export function createMlTools(deps: {
  ml: MlClient;
  prisma: PrismaService;
  stores: StoresService;
  now?: () => Date;
}): Tool[] {
  const now = deps.now ?? (() => new Date());

  const forecastDemand: Tool<ForecastInput> = {
    name: 'ml.forecast_demand',
    description:
      'Forecasts how many units of one product of the store will sell each day for the next days (1 to 28, default 7), from its own sales of the last months. Needs the product id. Says when there is not enough sales history.',
    inputSchema: object(
      {
        productId: { type: 'string', format: 'uuid' },
        days: { type: 'integer', minimum: 1, maximum: 28 },
      },
      ['productId'],
    ),
    roles: [Role.SELLER],
    sideEffect: false,
    requiresApproval: false,
    parse: (input) => parseInput(ForecastInput, input),
    async run(input, context: ToolContext) {
      const store = await deps.stores.ofSeller(context.actor.id);
      const product = await deps.prisma.product.findFirst({
        where: { id: input.productId, storeId: store.id },
        select: { name: true },
      });
      if (!product)
        throw new ToolInputError('That product is not in your store');
      const today = now();
      const from = new Date(today.getTime() - HISTORY_DAYS * DAY_MS);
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
            paidAt: { gte: from },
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
      const activeDays = history.filter((v) => v > 0).length;
      if (total < MIN_UNITS || activeDays < MIN_HISTORY_DAYS / 4) {
        return {
          available: false,
          reason: `Not enough sales history to forecast ${product.name}: ${total} units sold in the last ${HISTORY_DAYS} days. A forecast needs at least ${MIN_UNITS} units over several days.`,
        };
      }
      try {
        const answer = await deps.ml.forecast({
          history,
          lastDate: today.toISOString().slice(0, 10),
          horizon: input.days ?? 7,
        });
        const units = answer.forecast.reduce((sum, d) => sum + d.units, 0);
        return {
          available: true,
          product: product.name,
          forecast: answer.forecast,
          totalUnits: Math.round(units * 10) / 10,
          model: answer.model,
          historyDays: HISTORY_DAYS,
          unitsSoldInHistory: total,
          notice,
        };
      } catch (error) {
        if (error instanceof MlUnavailableError) {
          return { available: false, reason: error.message };
        }
        throw error;
      }
    },
    // The audit log keeps what went in and which model answered, not the product's name or the series.
    auditInput: (input) => ({
      productId: input.productId,
      days: input.days ?? 7,
    }),
    auditOutput: (output) => {
      const o = output as {
        available: boolean;
        model?: unknown;
        totalUnits?: number;
        historyDays?: number;
        unitsSoldInHistory?: number;
      };
      return {
        available: o.available,
        model: o.model ?? null,
        totalUnits: o.totalUnits ?? null,
        historyDays: o.historyDays ?? null,
        unitsSoldInHistory: o.unitsSoldInHistory ?? null,
      };
    },
  };

  const estimateDelivery: Tool<DeliveryInput> = {
    name: 'ml.estimate_delivery',
    description:
      "Estimates, with a model, how many days an order of this store takes to arrive in a destination state (two-letter code): the usual days and the days that cover most parcels, counting the store's own handling days. Business days; holidays are not counted.",
    inputSchema: object(
      {
        state: { type: 'string', description: 'Two-letter state code' },
        weekday: {
          type: 'integer',
          minimum: 0,
          maximum: 6,
          description: 'Day the parcel leaves, Monday is 0; defaults to today',
        },
        express: { type: 'boolean' },
      },
      ['state'],
    ),
    // A visitor of a store asks as `CUSTOMER`; the store comes from the link, never from the model.
    roles: [Role.CUSTOMER, Role.SELLER],
    sideEffect: false,
    requiresApproval: false,
    parse: (input) => parseInput(DeliveryInput, input),
    async run(input, context: ToolContext) {
      const store = context.store
        ? await deps.stores.bySlug(context.store.slug)
        : await deps.stores.ofSeller(context.actor.id);
      const today = now();
      try {
        const answer = await deps.ml.estimateDelivery({
          state: input.state.toUpperCase(),
          weekday: input.weekday ?? (today.getUTCDay() + 6) % 7,
          month: today.getUTCMonth() + 1,
          express: input.express ?? false,
          handlingDays: store.handlingDays,
        });
        return {
          available: true,
          state: input.state.toUpperCase(),
          usualDays: answer.total_days,
          upToDays: answer.total_days_upper,
          handlingDays: store.handlingDays,
          model: answer.model,
          notice,
        };
      } catch (error) {
        if (error instanceof MlUnavailableError) {
          return { available: false, reason: error.message };
        }
        throw error;
      }
    },
    auditInput: (input) => ({
      state: input.state.toUpperCase(),
      express: input.express ?? false,
    }),
    auditOutput: (output) => {
      const o = output as {
        available: boolean;
        usualDays?: number;
        upToDays?: number;
        model?: unknown;
      };
      return {
        available: o.available,
        usualDays: o.usualDays ?? null,
        upToDays: o.upToDays ?? null,
        model: o.model ?? null,
      };
    },
  };

  return [forecastDemand, estimateDelivery] as Tool[];
}
