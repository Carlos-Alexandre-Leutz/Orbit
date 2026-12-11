import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AddToCart } from '@/components/AddToCart';
import { StockLabel } from '@/components/ProductCard';
import { getCurrentUser, sessionToken } from '@/lib/auth';
import { bffRequest } from '@/lib/bff';
import { formatPrice, type Product } from '@/lib/catalog';
import { imageSrc } from '@/lib/images';
import { getStore } from '@/lib/stores';
import { getT } from '@/lib/i18n/server';

export async function generateMetadata() {
  return { title: (await getT())('meta.product-orbit') };
}

export default async function ProductPage({
  params,
}: {
  params: Promise<{ store: string; id: string }>;
}) {
  const { store: slug, id } = await params;
  const t = await getT();
  const store = await getStore(slug);
  if (!store) notFound();
  const result = await bffRequest<Product>(
    `/products/${encodeURIComponent(id)}`,
  );
  // A removed or malformed id is "not found" to the visitor, not an error.
  if (result.status === 404 || result.status === 400) notFound();
  if (!result.ok) {
    return (
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8">
        <p role="alert" className="text-red-400">
          {t('product.loadError')}
        </p>
      </main>
    );
  }
  const product = result.data;
  // A product of another store is not found under this link.
  if (product.store.slug !== store.slug) notFound();
  const user = await getCurrentUser();
  // A signed-in shopper opening a product feeds the picks for that shopper; a failure here never breaks the page.
  if (user) {
    await bffRequest(`/products/${encodeURIComponent(id)}/view`, {
      method: 'POST',
      token: await sessionToken(),
    }).catch(() => undefined);
  }
  const pictures = product.imageIds ?? [];
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 space-y-4 px-4 py-8">
      <Link
        href={`/${store.slug}`}
        className="text-sm text-blue-400 hover:underline"
      >
        {t('product.backTo', { name: store.name })}
      </Link>
      <div className="grid gap-8 md:grid-cols-2">
        <div className="space-y-2">
          {pictures.length > 0 ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imageSrc(pictures[0])}
                alt={product.name}
                className="aspect-square w-full rounded-lg border border-gray-700 object-cover"
              />
              {pictures.length > 1 && (
                <ul className="flex flex-wrap gap-2">
                  {pictures.slice(1).map((id, i) => (
                    <li key={id}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={imageSrc(id)}
                        alt={t('product.pictureAlt', {
                          name: product.name,
                          number: i + 2,
                        })}
                        className="h-20 w-20 rounded border border-gray-700 object-cover"
                      />
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <div
              aria-hidden="true"
              className="flex aspect-square w-full items-center justify-center rounded-lg bg-gray-900 text-7xl text-gray-600"
            >
              {product.name.slice(0, 1)}
            </div>
          )}
        </div>
        <div className="space-y-4">
          <p className="text-xs uppercase tracking-wide text-gray-400">
            {product.category.name}
          </p>
          <h1 className="text-3xl font-bold">{product.name}</h1>
          <p className="text-3xl font-bold">
            {formatPrice(product.priceCents)}
          </p>
          <StockLabel stock={product.stock} />
          <AddToCart
            store={store.slug}
            productId={product.id}
            stock={product.stock}
            signedIn={Boolean(user)}
          />
          <p className="whitespace-pre-line text-gray-300">
            {product.description || t('product.noDescription')}
          </p>
          <p className="text-xs text-gray-500">{t('product.sku', { sku: product.sku })}</p>
        </div>
      </div>
    </main>
  );
}
