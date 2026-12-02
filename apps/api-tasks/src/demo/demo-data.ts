/**
 * The fictional store every demo visitor gets. Nothing here is real: the shop, the products and the sales are
 * invented, the orders are made up by a fixed formula, and the whole store is deleted when the demo expires.
 */
export const DEMO_CATEGORIES = [
  { slug: 'kitchen', name: 'Kitchen' },
  { slug: 'desk', name: 'Desk' },
  { slug: 'home', name: 'Home' },
];

export interface DemoProduct {
  sku: string;
  name: string;
  description: string;
  priceCents: number;
  stock: number;
  category: string;
  /** How popular it is: the share of orders that include it. */
  popularity: number;
}

export const DEMO_PRODUCTS: DemoProduct[] = [
  {
    sku: 'DEMO-MUG',
    name: 'Ceramic Mug',
    description:
      'A sturdy 350 ml ceramic mug, glazed by hand. Dishwasher safe.',
    priceCents: 4500,
    stock: 40,
    category: 'kitchen',
    popularity: 0.5,
  },
  {
    sku: 'DEMO-GRINDER',
    name: 'Manual Coffee Grinder',
    description: 'A hand crank burr grinder with adjustable coarseness.',
    priceCents: 18900,
    stock: 6,
    category: 'kitchen',
    popularity: 0.15,
  },
  {
    sku: 'DEMO-BOARD',
    name: 'Bamboo Cutting Board',
    description:
      'A large board of bamboo, gentle on knives, with a juice groove.',
    priceCents: 7900,
    stock: 25,
    category: 'kitchen',
    popularity: 0.25,
  },
  {
    sku: 'DEMO-NOTEBOOK',
    name: 'Dotted Notebook',
    description: 'A hardcover notebook with 160 pages of dotted paper.',
    priceCents: 3900,
    stock: 60,
    category: 'desk',
    popularity: 0.45,
  },
  {
    sku: 'DEMO-PEN',
    name: 'Brass Fountain Pen',
    description: 'A heavy fountain pen of solid brass with a smooth steel nib.',
    priceCents: 14900,
    stock: 3,
    category: 'desk',
    popularity: 0.12,
  },
  {
    sku: 'DEMO-LAMP',
    name: 'Desk Lamp',
    description:
      'An adjustable LED lamp with warm and cool light and a dimmer.',
    priceCents: 12900,
    stock: 9,
    category: 'desk',
    popularity: 0.18,
  },
  {
    sku: 'DEMO-CANDLE',
    name: 'Soy Candle',
    description: 'A hand poured soy candle scented with cedar and orange.',
    priceCents: 5900,
    stock: 30,
    category: 'home',
    popularity: 0.3,
  },
  {
    sku: 'DEMO-POT',
    name: 'Ceramic Plant Pot',
    description: 'A small glazed pot with a drainage hole and a saucer.',
    priceCents: 3500,
    stock: 45,
    category: 'home',
    popularity: 0.28,
  },
];

/** A small deterministic generator, so a demo always has the same shape of data. */
function prng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

export interface DemoOrder {
  daysAgo: number;
  status: 'PAID' | 'SHIPPED' | 'DELIVERED';
  items: { sku: string; quantity: number }[];
}

/**
 * About 50 orders over the last 75 days: more on weekends, a little growth over time, a few units each, and
 * the most recent ones still waiting to ship. Enough for a sales chart, a forecast and a restock check.
 */
export function demoOrders(count = 50, days = 75, seed = 42): DemoOrder[] {
  const next = prng(seed);
  const orders: DemoOrder[] = [];
  while (orders.length < count) {
    const daysAgo = Math.floor(next() * days);
    const weekday =
      (new Date(Date.now() - daysAgo * 86_400_000).getUTCDay() + 6) % 7;
    // Weekends are busier; recent days are a little busier than old ones.
    const weight = (weekday >= 5 ? 1 : 0.6) * (1.4 - daysAgo / days);
    if (next() > weight) continue;
    const items = DEMO_PRODUCTS.filter((p) => next() < p.popularity * 0.6)
      .slice(0, 3)
      .map((p) => ({ sku: p.sku, quantity: 1 + Math.floor(next() * 2) }));
    if (items.length === 0) continue;
    orders.push({
      daysAgo,
      status: daysAgo < 2 ? 'PAID' : daysAgo < 6 ? 'SHIPPED' : 'DELIVERED',
      items,
    });
  }
  return orders.sort((a, b) => b.daysAgo - a.daysAgo);
}
