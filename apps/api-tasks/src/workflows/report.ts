/** What the "query" step collects for a report of a store. All of it is already in the database. */
export interface ReportData {
  /** Revenue and orders of each of the last 14 days, oldest first. */
  byDay: { date: string; revenueCents: number; orders: number }[];
  topProducts: { name: string; units: number; revenueCents: number }[];
  /** Products with their stock and how many days it lasts at the recent pace (null when nothing sold). */
  stock: { name: string; stock: number; daysOfStock: number | null }[];
  /** Paid orders that have waited this many days or more for the seller to ship them. */
  stalledOrders: { id: string; daysWaiting: number; totalCents: number }[];
  /** Carts with items that nobody touched for a day or more. */
  abandonedCarts: { carts: number; valueCents: number };
}

export interface Week {
  revenueCents: number;
  orders: number;
}

export interface Analysis {
  thisWeek: Week;
  lastWeek: Week;
  /** Change of the revenue against the week before, in percent; null when the week before sold nothing. */
  revenueChangePercent: number | null;
  topProduct: string | null;
  reminders: string[];
}

const LOW_DAYS = 7;
export const STALLED_AFTER_DAYS = 3;

const week = (days: ReportData['byDay']): Week => ({
  revenueCents: days.reduce((s, d) => s + d.revenueCents, 0),
  orders: days.reduce((s, d) => s + d.orders, 0),
});

/** The reminders a seller should hear about: stock that will run out, orders waiting, abandoned carts. */
export function remindersOf(data: ReportData): string[] {
  const reminders: string[] = [];
  const low = data.stock
    .filter(
      (p) =>
        p.stock === 0 || (p.daysOfStock !== null && p.daysOfStock < LOW_DAYS),
    )
    .sort((a, b) => (a.daysOfStock ?? 0) - (b.daysOfStock ?? 0));
  for (const p of low.slice(0, 5)) {
    reminders.push(
      p.stock === 0
        ? `Restock ${p.name}: it is out of stock.`
        : `Restock ${p.name}: ${p.stock} left, about ${p.daysOfStock!.toFixed(0)} days at the recent pace.`,
    );
  }
  if (data.stalledOrders.length > 0) {
    const oldest = Math.max(...data.stalledOrders.map((o) => o.daysWaiting));
    reminders.push(
      `${data.stalledOrders.length} paid order(s) have waited ${STALLED_AFTER_DAYS} days or more to be shipped (the oldest ${oldest} days).`,
    );
  }
  if (data.abandonedCarts.carts > 0) {
    reminders.push(
      `${data.abandonedCarts.carts} cart(s) with items were left for a day or more, worth ${money(data.abandonedCarts.valueCents)}.`,
    );
  }
  return reminders;
}

/** The "analyze" step: week against week, the best seller and the reminders. Plain arithmetic, no model. */
export function analyze(data: ReportData): Analysis {
  const last14 = data.byDay.slice(-14);
  const thisWeek = week(last14.slice(-7));
  const lastWeek = week(last14.slice(0, Math.max(0, last14.length - 7)));
  return {
    thisWeek,
    lastWeek,
    revenueChangePercent:
      lastWeek.revenueCents > 0
        ? Math.round(
            ((thisWeek.revenueCents - lastWeek.revenueCents) /
              lastWeek.revenueCents) *
              1000,
          ) / 10
        : null,
    topProduct: data.topProducts[0]?.name ?? null,
    reminders: remindersOf(data),
  };
}

export const money = (cents: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(
    cents / 100,
  );

/** The "draft" step: the text of the message the seller will be asked to approve. */
export function draftReport(
  storeName: string,
  analysis: Analysis,
  kind: 'weekly_report' | 'daily_digest',
): { subject: string; text: string } {
  const lines: string[] = [];
  if (kind === 'weekly_report') {
    const { thisWeek, lastWeek, revenueChangePercent: change } = analysis;
    lines.push(
      `Last 7 days: ${money(thisWeek.revenueCents)} from ${thisWeek.orders} order(s).`,
      change === null
        ? 'The week before had no sales to compare with.'
        : `That is ${change >= 0 ? 'up' : 'down'} ${Math.abs(change)}% on the week before (${money(lastWeek.revenueCents)}, ${lastWeek.orders} order(s)).`,
    );
    if (analysis.topProduct) lines.push(`Best seller: ${analysis.topProduct}.`);
    lines.push('');
  }
  lines.push(
    analysis.reminders.length > 0
      ? 'Things to look at:'
      : 'Nothing needs your attention today.',
    ...analysis.reminders.map((r) => `- ${r}`),
  );
  return {
    subject: `${storeName}: ${kind === 'weekly_report' ? 'weekly report' : 'daily digest'}`,
    text: lines.join('\n'),
  };
}
