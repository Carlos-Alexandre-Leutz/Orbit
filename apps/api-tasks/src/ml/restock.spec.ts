import { restock, standardDeviation } from './restock';

const base = {
  forecast: Array.from({ length: 14 }, () => 10),
  history: [8, 12, 8, 12, 8, 12, 8, 12],
  onHand: 50,
  onOrder: 0,
  leadTimeDays: 7,
  reviewDays: 7,
  serviceLevel: 0.95,
};

describe('standardDeviation', () => {
  it('is the sample deviation, and zero for fewer than two values', () => {
    expect(standardDeviation([2, 4, 4, 4, 5, 5, 7, 9])).toBeCloseTo(2.138, 3);
    expect(standardDeviation([5])).toBe(0);
    expect(standardDeviation([])).toBe(0);
  });
});

describe('restock', () => {
  it('computes the reorder point, the safety stock and the quantity by the formula', () => {
    const r = restock(base);
    // sigma of [8,12,...] is 2.138; safety = 1.6449 * 2.138 * sqrt(7)
    expect(r.averageDailyDemand).toBe(10);
    expect(r.demandSpread).toBe(2.1);
    expect(r.safetyStock).toBeCloseTo(1.6449 * 2.138 * Math.sqrt(7), 0);
    expect(r.reorderPoint).toBeCloseTo(70 + r.safetyStock, 0);
    // Stock 50 is below the point (about 79): reorder. Cover 14 days (140) + safety (9.3) - 50 = 100.
    expect(r.shouldReorder).toBe(true);
    expect(r.orderQuantity).toBe(
      Math.ceil(140 + 1.6449 * 2.138 * Math.sqrt(7) - 50),
    );
    expect(r.coversDays).toBe(14);
  });

  it('does not reorder when the stock and the orders already cover the point', () => {
    const r = restock({ ...base, onHand: 120 });
    expect(r.shouldReorder).toBe(false);
    expect(r.orderQuantity).toBe(0);
  });

  it('counts what is already on order', () => {
    const without = restock(base);
    const withOrder = restock({ ...base, onOrder: 20 });
    expect(withOrder.inventoryPosition).toBe(70);
    expect(withOrder.orderQuantity).toBe(without.orderQuantity - 20);
    // With enough on order the position is above the point and there is nothing to order.
    expect(restock({ ...base, onOrder: 60 }).orderQuantity).toBe(0);
  });

  it('asks for more stock with a higher service level and a longer lead time', () => {
    const low = restock({ ...base, serviceLevel: 0.9 });
    const high = restock({ ...base, serviceLevel: 0.99 });
    expect(high.safetyStock).toBeGreaterThan(low.safetyStock);
    const longLead = restock({
      ...base,
      leadTimeDays: 10,
      forecast: Array(17).fill(10),
    });
    expect(longLead.reorderPoint).toBeGreaterThan(restock(base).reorderPoint);
  });

  it('has no safety stock when sales never vary, and never orders a negative quantity', () => {
    const steady = restock({
      ...base,
      history: [10, 10, 10, 10],
      onHand: 1000,
    });
    expect(steady.safetyStock).toBe(0);
    expect(steady.orderQuantity).toBe(0);
  });

  it('refuses a service level it has no z-value for', () => {
    expect(() => restock({ ...base, serviceLevel: 0.5 })).toThrow(
      'Unknown service level',
    );
  });
});
