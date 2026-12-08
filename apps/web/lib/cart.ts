import { cache } from 'react';
import { bffRequest } from './bff';
import { sessionToken } from './auth';
import type { Product } from './catalog';

export interface CartLine {
  productId: string;
  sku: string;
  name: string;
  /** The cover picture of the product, when it has one. */
  imageId: string | null;
  priceCents: number;
  quantity: number;
  stock: number;
  available: boolean;
  lineTotalCents: number;
}

export interface Cart {
  items: CartLine[];
  itemCount: number;
  totalCents: number;
}

/** The logged-in customer's cart in a store, or null when there is no session or the API cannot be reached. */
export const getCart = cache(async (store: string): Promise<Cart | null> => {
  const token = await sessionToken();
  if (!token) return null;
  const result = await bffRequest<Cart>('/cart', {
    token,
    query: { store },
  });
  return result.ok ? result.data : null;
});

/**
 * What "Buy now" orders: one product of this store and how many of it, in the shape of a cart so the checkout
 * can show it. The cart of the customer is not read. A product that is gone, of another store or short of stock
 * gives an empty cart, which the checkout shows as "nothing to order".
 */
export async function getBuyNow(
  store: string,
  productId: string,
  quantity: number,
): Promise<Cart> {
  const result = await bffRequest<Product>(
    `/products/${encodeURIComponent(productId)}`,
  );
  const empty: Cart = { items: [], itemCount: 0, totalCents: 0 };
  if (!result.ok || result.data.store.slug !== store) return empty;
  const product = result.data;
  if (!product.active || product.stock < quantity) return empty;
  const lineTotalCents = product.priceCents * quantity;
  return {
    items: [
      {
        productId: product.id,
        sku: product.sku,
        name: product.name,
        imageId: product.imageIds?.[0] ?? null,
        priceCents: product.priceCents,
        quantity,
        stock: product.stock,
        available: true,
        lineTotalCents,
      },
    ],
    itemCount: quantity,
    totalCents: lineTotalCents,
  };
}
