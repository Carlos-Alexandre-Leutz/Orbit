/**
 * The restock numbers. This is a business formula (the classic reorder point), not a model: the model's
 * contribution is the forecast of daily demand that goes in. Everything else is arithmetic a person can check.
 *
 *   average daily demand   the mean of the forecast over the lead time
 *   safety stock           z * sigma * sqrt(lead time), a buffer for the days that sell more than forecast
 *   reorder point          average daily demand * lead time + safety stock
 *   order quantity         what it takes to cover the lead time and one review period, minus what the store
 *                          already has and has on order (never below zero)
 *
 * `sigma` is the standard deviation of the product's recent daily sales, and `z` comes from the service level
 * (the share of lead times the store aims to get through without running out).
 */
export const SERVICE_LEVELS: Record<number, number> = {
  0.9: 1.2816,
  0.95: 1.6449,
  0.99: 2.3263,
};

export interface RestockInput {
  /** The forecast of daily units, from tomorrow, covering at least the lead time plus the review period. */
  forecast: number[];
  /** The product's recent daily sales, used only for the spread. */
  history: number[];
  onHand: number;
  onOrder: number;
  leadTimeDays: number;
  reviewDays: number;
  serviceLevel: number;
}

export interface Restock {
  averageDailyDemand: number;
  demandSpread: number;
  safetyStock: number;
  reorderPoint: number;
  inventoryPosition: number;
  shouldReorder: boolean;
  orderQuantity: number;
  coversDays: number;
}

const mean = (values: number[]) =>
  values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;

export function standardDeviation(values: number[]): number {
  if (values.length < 2) return 0;
  const m = mean(values);
  return Math.sqrt(
    values.reduce((sum, v) => sum + (v - m) ** 2, 0) / (values.length - 1),
  );
}

const round = (value: number, digits = 1) => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

export function restock(input: RestockInput): Restock {
  const z = SERVICE_LEVELS[input.serviceLevel];
  if (z === undefined) {
    throw new Error(`Unknown service level ${input.serviceLevel}`);
  }
  const lead = input.forecast.slice(0, input.leadTimeDays);
  const cover = input.forecast.slice(0, input.leadTimeDays + input.reviewDays);
  const averageDailyDemand = mean(lead);
  const demandSpread = standardDeviation(input.history);
  const safetyStock = z * demandSpread * Math.sqrt(input.leadTimeDays);
  const reorderPoint = averageDailyDemand * input.leadTimeDays + safetyStock;
  const inventoryPosition = input.onHand + input.onOrder;
  const target = cover.reduce((a, b) => a + b, 0) + safetyStock;
  const shouldReorder = inventoryPosition <= reorderPoint;
  // Above the reorder point there is nothing to order yet; at or below it, order up to the cover target.
  const orderQuantity = shouldReorder
    ? Math.max(0, Math.ceil(target - inventoryPosition))
    : 0;
  return {
    averageDailyDemand: round(averageDailyDemand),
    demandSpread: round(demandSpread),
    safetyStock: round(safetyStock),
    reorderPoint: round(reorderPoint),
    inventoryPosition,
    shouldReorder,
    orderQuantity,
    coversDays: input.leadTimeDays + input.reviewDays,
  };
}
