import { describe, expect, it } from 'vitest';
import type { Product } from './catalog';
import { appendProducts, feedPageUrl, hasMore } from './feed';

const product = (id: string) => ({ id }) as Product;

describe('phone feed helpers', () => {
  it('adds the next page without repeating a product', () => {
    const out = appendProducts(
      [product('a'), product('b')],
      [product('b'), product('c')],
    );
    expect(out.map((p) => p.id)).toEqual(['a', 'b', 'c']);
  });

  it('knows when the last page was reached', () => {
    expect(hasMore(1, 12, 30)).toBe(true);
    expect(hasMore(3, 12, 30)).toBe(false);
    expect(hasMore(1, 12, 12)).toBe(false);
    expect(hasMore(1, 12, 0)).toBe(false);
  });

  it('builds the page address with the same order as the store home', () => {
    const url = feedPageUrl('loja-x', 2, 12, true);
    expect(url).toBe(
      '/api/bff/products?store=loja-x&sort=name&page=2&pageSize=12&featuredFirst=true',
    );
    expect(feedPageUrl('loja-x', 2, 12, false)).not.toContain('featuredFirst');
  });
});
