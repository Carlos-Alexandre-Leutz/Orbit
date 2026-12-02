import { createHash } from 'node:crypto';
import { FAQ } from './faq';

export const PLATFORM_SCOPE = 'platform';
const MAX_CONTENT = 900;

export type ChunkSource = 'product' | 'policy' | 'faq';

/** A piece of text ready to be embedded. */
export interface Chunk {
  scope: string;
  source: ChunkSource;
  /** What a citation points to: the product id, the policy name or the FAQ slug. */
  sourceRef: string;
  title: string;
  content: string;
}

export function chunkHash(chunk: Pick<Chunk, 'title' | 'content'>): string {
  return createHash('sha256')
    .update(`${chunk.title}\n${chunk.content}`)
    .digest('hex')
    .slice(0, 16);
}

const money = (cents: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(
    cents / 100,
  );

export function productChunk(
  storeId: string,
  product: {
    id: string;
    name: string;
    description: string;
    priceCents: number;
    stock: number;
    category: { name: string } | null;
  },
): Chunk {
  const facts = [
    `Price ${money(product.priceCents)}.`,
    product.stock > 0 ? `In stock (${product.stock}).` : 'Out of stock.',
    product.category ? `Category: ${product.category.name}.` : '',
  ].filter(Boolean);
  return {
    scope: storeId,
    source: 'product',
    sourceRef: product.id,
    title: product.name,
    content: `${product.name}. ${facts.join(' ')} ${product.description}`
      .trim()
      .slice(0, MAX_CONTENT),
  };
}

/** The store's own rules, written as the sentences a shopper would ask about. */
export function policyChunks(
  storeId: string,
  store: {
    name: string;
    description: string;
    tagline: string;
    contactEmail: string;
    contactPhone: string;
    shippingFlatCents: number;
    freeShippingOverCents: number | null;
    pickupEnabled: boolean;
    handlingDays: number;
    deliveryDaysMin: number;
    deliveryDaysMax: number;
    highlights: unknown;
  },
): Chunk[] {
  const highlights = Array.isArray(store.highlights)
    ? (store.highlights as { text?: unknown }[])
        .map((h) => h?.text)
        .filter((t): t is string => typeof t === 'string' && t !== '')
    : [];
  const make = (sourceRef: string, title: string, content: string): Chunk => ({
    scope: storeId,
    source: 'policy',
    sourceRef,
    title,
    content: content.slice(0, MAX_CONTENT),
  });
  const chunks = [
    make(
      'shipping',
      'Shipping cost and free shipping',
      `Shipping at ${store.name} costs ${money(store.shippingFlatCents)} per order.${
        store.freeShippingOverCents == null
          ? ' There is no free shipping.'
          : ` Orders above ${money(store.freeShippingOverCents)} ship for free.`
      }`,
    ),
    make(
      'delivery',
      'Delivery time',
      `The store prepares an order in ${store.handlingDays} business day(s) and the trip takes ${store.deliveryDaysMin} to ${store.deliveryDaysMax} business days, counted from the payment. It is an estimate.`,
    ),
    make(
      'pickup',
      'Pickup',
      store.pickupEnabled
        ? `${store.name} lets you pick the order up at the store instead of shipping; it is ready after the preparation days.`
        : `${store.name} does not offer pickup; orders are shipped.`,
    ),
  ];
  const contact = [
    store.contactEmail && `E-mail ${store.contactEmail}`,
    store.contactPhone && `phone ${store.contactPhone}`,
  ].filter(Boolean);
  if (contact.length > 0) {
    chunks.push(
      make(
        'contact',
        'Contact the store',
        `Contact ${store.name}: ${contact.join(', ')}.`,
      ),
    );
  }
  const about = [store.tagline, store.description].filter(Boolean).join(' ');
  if (about) chunks.push(make('about', `About ${store.name}`, about));
  if (highlights.length > 0) {
    chunks.push(
      make(
        'highlights',
        'What the store highlights',
        `${store.name} highlights: ${highlights.join('; ')}.`,
      ),
    );
  }
  return chunks;
}

export function faqChunks(): Chunk[] {
  return FAQ.map((entry) => ({
    scope: PLATFORM_SCOPE,
    source: 'faq' as const,
    sourceRef: entry.slug,
    title: entry.title,
    content: entry.content,
  }));
}
