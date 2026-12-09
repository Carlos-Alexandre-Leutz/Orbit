import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PhoneFeed } from '@/components/PhoneFeed';
import { ProductCard } from '@/components/ProductCard';
import { BenefitsStrip } from '@/components/BenefitsStrip';
import { StoreHero } from '@/components/StoreHero';
import { sessionToken } from '@/lib/auth';
import { bffRequest, messageOf } from '@/lib/bff';
import {
  PAGE_SIZE,
  SORTS,
  catalogHref,
  pageCount,
  parseCatalogParams,
  type ProductPage,
} from '@/lib/catalog';
import { getT } from '@/lib/i18n/server';
import { getStore, getStoreCategories } from '@/lib/stores';
import { GRID_CLASS, templateOf } from '@/lib/templates';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ store: string }>;
}) {
  const [store, t] = await Promise.all([
    getStore((await params).store),
    getT(),
  ]);
  return {
    title: store ? `${store.name} | Orbit` : t('meta.storeNotFound'),
  };
}

export default async function StorePage({
  params: routeParams,
  searchParams,
}: {
  params: Promise<{ store: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { store: slug } = await routeParams;
  const t = await getT();
  const store = await getStore(slug);
  if (!store) notFound();
  const base = `/${store.slug}`;
  const params = parseCatalogParams(await searchParams);
  const token = await sessionToken();
  // The plain list (no search, filter or chosen sort) is the one with the seller's and the shopper's picks first.
  const plainList =
    !params.q && !params.category && !params.inStock && params.sort === 'name';
  const [products, categories] = await Promise.all([
    bffRequest<ProductPage>('/products', {
      // The session lets the store pick products for this shopper; everyone else gets the same page.
      token,
      query: {
        store: store.slug,
        q: params.q,
        category: params.category,
        inStock: params.inStock ? 'true' : undefined,
        sort: params.sort,
        // The seller's featured products come first, but only when the customer did not look for anything.
        featuredFirst: plainList ? 'true' : undefined,
        page: String(params.page),
        pageSize: String(PAGE_SIZE),
      },
    }),
    getStoreCategories(store.slug),
  ]);

  const pages = products.ok ? pageCount(products.data.total, PAGE_SIZE) : 1;
  // On a phone the first page of the plain list becomes a full-screen feed; the grid stays for the computer,
  // for reduced motion and for every search, filter or later page.
  const phoneFeed =
    plainList && params.page === 1 && products.ok && products.data.items.length > 0;

  const categoryName = categories.find((c) => c.slug === params.category)?.name;
  const title = params.q
    ? t('store.results', { query: params.q })
    : (categoryName ?? t('store.ourProducts'));

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 space-y-8 px-4 py-6">
      <StoreHero store={store} />
      <BenefitsStrip store={store} />

      {categories.length > 0 && (
        <section aria-label={t('header.categories')} className="space-y-4">
          <h2 className="text-center text-2xl font-bold">{t('store.shopByCategory')}</h2>
          <ul className="flex flex-wrap justify-center gap-3">
            {categories.map((category) => (
              <li key={category.slug}>
                <Link
                  href={catalogHref(
                    params,
                    { category: category.slug, page: 1 },
                    base,
                  )}
                  className={`block rounded-full border px-6 py-2 text-sm font-medium hover:bg-gray-800 ${params.category === category.slug ? 'border-gray-300 bg-gray-800' : 'border-gray-600'}`}
                >
                  {category.name}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-label={title} className="space-y-5">
        <h2 className="text-center text-2xl font-bold">{title}</h2>

        <form
          method="get"
          action={base}
          className="flex flex-wrap items-center justify-between gap-3 text-sm"
        >
          {params.q && <input type="hidden" name="q" value={params.q} />}
          {params.category && (
            <input type="hidden" name="category" value={params.category} />
          )}
          <p className="text-gray-400">
            {products.ok
              ? t(
                  products.data.total === 1
                    ? 'store.productCount.one'
                    : 'store.productCount.other',
                  { count: products.data.total },
                )
              : ''}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2">
              {t('store.sortBy')}
              <select
                name="sort"
                defaultValue={params.sort}
                className="rounded border border-gray-600 bg-transparent p-1.5"
              >
                {SORTS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {t(s.labelKey)}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                name="inStock"
                value="true"
                defaultChecked={params.inStock}
              />
              {t('store.inStockOnly')}
            </label>
            <button
              type="submit"
              className="rounded border border-gray-600 px-3 py-1.5 hover:bg-gray-800"
            >
              {t('store.apply')}
            </button>
            {(params.q || params.category || params.inStock) && (
              <Link href={base} className="text-blue-400 hover:underline">
                {t('store.clear')}
              </Link>
            )}
          </div>
        </form>

        {!products.ok ? (
          <p role="alert" className="text-red-400">
            {messageOf(products.data, t('store.catalogError'))}
          </p>
        ) : products.data.items.length === 0 ? (
          <p className="py-10 text-center text-gray-400">
            {params.q || params.category || params.inStock
              ? t('store.noMatch')
              : t('store.noProducts')}
          </p>
        ) : (
          <>
            <div className={phoneFeed ? 'hidden md:block motion-reduce:block' : ''}>
              <ul className={GRID_CLASS[templateOf(store.template)]}>
                {products.data.items.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </ul>
            </div>
            {phoneFeed && (
              <div className="md:hidden motion-reduce:hidden">
                <PhoneFeed
                  store={store.slug}
                  initial={products.data.items}
                  total={products.data.total}
                  pageSize={PAGE_SIZE}
                  featuredFirst
                  signedIn={Boolean(token)}
                />
              </div>
            )}
          </>
        )}

        {pages > 1 && (
          <nav
            aria-label={t('store.pages')}
            className={`items-center justify-between text-sm ${phoneFeed ? 'hidden md:flex motion-reduce:flex' : 'flex'}`}
          >
            {params.page > 1 ? (
              <Link
                href={catalogHref(params, { page: params.page - 1 }, base)}
                className="hover:underline"
              >
                {t('store.previous')}
              </Link>
            ) : (
              <span />
            )}
            <span>
              {t('store.pageOf', { page: params.page, pages })}
            </span>
            {params.page < pages ? (
              <Link
                href={catalogHref(params, { page: params.page + 1 }, base)}
                className="hover:underline"
              >
                {t('store.next')}
              </Link>
            ) : (
              <span />
            )}
          </nav>
        )}
      </section>
    </main>
  );
}
