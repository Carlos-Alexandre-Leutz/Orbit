export interface Category {
  slug: string;
  name: string;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  description: string;
  priceCents: number;
  stock: number;
  active: boolean;
  /** Its place among the seller's featured products (1 is the first); null when it is not featured. */
  featuredPosition?: number | null;
  /** Ids of its pictures, in gallery order; the first one is the cover. */
  imageIds: string[];
  category: Category;
  store: { slug: string; name: string };
}

export interface ProductPage {
  items: Product[];
  total: number;
  page: number;
  pageSize: number;
}

export const SORTS = [
  { value: 'name', labelKey: 'sort.name' },
  { value: 'price_asc', labelKey: 'sort.price_asc' },
  { value: 'price_desc', labelKey: 'sort.price_desc' },
  { value: 'newest', labelKey: 'sort.newest' },
] as const;

export const PAGE_SIZE = 12;

export interface CatalogParams {
  q: string;
  category: string;
  inStock: boolean;
  sort: string;
  page: number;
}

type RawParams = Record<string, string | string[] | undefined>;

const first = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value) ?? '';

/** Reads the address bar. Anything unexpected falls back to a safe default instead of reaching the API. */
export function parseCatalogParams(raw: RawParams): CatalogParams {
  const sort = first(raw.sort);
  const page = Number.parseInt(first(raw.page), 10);
  return {
    q: first(raw.q).trim().slice(0, 100),
    category: first(raw.category).slice(0, 60),
    inStock: first(raw.inStock) === 'true',
    sort: SORTS.some((s) => s.value === sort) ? sort : 'name',
    page: Number.isInteger(page) && page >= 1 ? page : 1,
  };
}

/** The address of a catalog page, keeping only what differs from the defaults, so links stay short and shareable. */
export function catalogHref(
  params: CatalogParams,
  change: Partial<CatalogParams> = {},
  base = '/catalog',
): string {
  const next = { ...params, ...change };
  const query = new URLSearchParams();
  if (next.q) query.set('q', next.q);
  if (next.category) query.set('category', next.category);
  if (next.inStock) query.set('inStock', 'true');
  if (next.sort !== 'name') query.set('sort', next.sort);
  if (next.page > 1) query.set('page', String(next.page));
  const text = query.toString();
  return text ? `${base}?${text}` : base;
}

/** Prices are whole cents; the store has one currency. */
export function formatPrice(cents: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(cents / 100);
}

export function pageCount(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / pageSize));
}

/** "34.90" or "34" typed by a seller, as whole cents; null when it is not a price. */
export function parsePriceToCents(text: string): number | null {
  const match = /^\s*(\d{1,7})(?:[.,](\d{1,2}))?\s*$/.exec(text);
  if (!match) return null;
  const cents =
    Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return cents <= 100_000_000 ? cents : null;
}

export function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2);
}
