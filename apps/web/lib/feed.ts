// Safe to import from client components (no server-only code here).
import type { Product } from './catalog';

/** The next page of the phone feed added after what is already shown, a product only the first time it appears. */
export function appendProducts(shown: Product[], next: Product[]): Product[] {
  const seen = new Set(shown.map((product) => product.id));
  return [...shown, ...next.filter((product) => !seen.has(product.id))];
}

/** Whether another page is worth asking for: the pages loaded so far did not reach the total yet. */
export function hasMore(loadedPages: number, pageSize: number, total: number) {
  return loadedPages * pageSize < total;
}

/** The address of one page of the store list, the way the store home asked for page 1. */
export function feedPageUrl(
  store: string,
  page: number,
  pageSize: number,
  featuredFirst: boolean,
) {
  const query = new URLSearchParams({
    store,
    sort: 'name',
    page: String(page),
    pageSize: String(pageSize),
  });
  if (featuredFirst) query.set('featuredFirst', 'true');
  return `/api/bff/products?${query.toString()}`;
}
