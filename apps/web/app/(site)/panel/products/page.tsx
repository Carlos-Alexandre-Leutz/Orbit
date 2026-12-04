import Link from 'next/link';
import { bffRequest, messageOf } from '@/lib/bff';
import {
  catalogHref,
  formatPrice,
  pageCount,
  parseCatalogParams,
  type ProductPage,
} from '@/lib/catalog';
import { requireSeller } from '@/lib/guard';
import { LOW_STOCK } from '@/components/ProductCard';
import { getT } from '@/lib/i18n/server';

export async function generateMetadata() {
  return { title: (await getT())('meta.manage-products-orbit-supply-co') };
}
const PAGE_SIZE = 20;

export default async function SellerProductsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [user, t] = await Promise.all([
    requireSeller('/panel/products'),
    getT(),
  ]);
  const params = parseCatalogParams(await searchParams);
  const result = await bffRequest<ProductPage>('/products', {
    query: {
      // A seller manages their own store only ("-" is never a link, so a seller without a store sees nothing).
      store: user.store?.slug ?? '-',
      q: params.q,
      sort: params.sort,
      page: String(params.page),
      pageSize: String(PAGE_SIZE),
    },
  });
  const pages = result.ok ? pageCount(result.data.total, PAGE_SIZE) : 1;

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t('panel.products.title')}</h1>
        <Link
          href="/panel/products/new"
          className="rounded bg-green-600 px-4 py-2 text-white hover:bg-green-700"
        >
          {t('panel.products.new')}
        </Link>
      </div>

      <form
        method="get"
        action="/panel/products"
        role="search"
        className="flex gap-3"
      >
        <input
          name="q"
          defaultValue={params.q}
          aria-label={t('header.searchLabel')}
          placeholder={t('panel.products.searchPlaceholder')}
          className="w-64 rounded border border-gray-500 bg-transparent p-2"
        />
        <button
          type="submit"
          className="rounded bg-blue-600 px-4 py-2 text-white hover:bg-blue-700"
        >
          {t('panel.products.search')}
        </button>
      </form>

      {!result.ok ? (
        <p role="alert" className="text-red-400">
          {messageOf(result.data, t('panel.products.loadError'))}
        </p>
      ) : result.data.items.length === 0 ? (
        <p>{t('panel.products.none')}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-gray-700 text-gray-400">
              <tr>
                <th className="py-2 pr-4">{t('panel.products.sku')}</th>
                <th className="py-2 pr-4">{t('panel.products.name')}</th>
                <th className="py-2 pr-4">{t('panel.products.category')}</th>
                <th className="py-2 pr-4 text-right">
                  {t('panel.products.price')}
                </th>
                <th className="py-2 pr-4 text-right">
                  {t('panel.products.stock')}
                </th>
                <th className="py-2" />
              </tr>
            </thead>
            <tbody>
              {result.data.items.map((p) => (
                <tr key={p.id} className="border-b border-gray-800">
                  <td className="py-2 pr-4 font-mono">{p.sku}</td>
                  <td className="py-2 pr-4">{p.name}</td>
                  <td className="py-2 pr-4">{p.category.name}</td>
                  <td className="py-2 pr-4 text-right">
                    {formatPrice(p.priceCents)}
                  </td>
                  <td
                    className={`py-2 pr-4 text-right ${
                      p.stock === 0
                        ? 'font-semibold text-red-400'
                        : p.stock <= LOW_STOCK
                          ? 'font-semibold text-amber-400'
                          : ''
                    }`}
                  >
                    {p.stock}
                    {p.stock === 0
                      ? t('panel.products.soldOut')
                      : p.stock <= LOW_STOCK
                        ? t('panel.products.low')
                        : ''}
                  </td>
                  <td className="py-2 text-right">
                    <Link
                      href={`/panel/products/${p.id}/edit`}
                      className="text-blue-400 hover:underline"
                    >
                      {t('panel.products.edit')}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pages > 1 && (
        <nav
          aria-label={t('store.pages')}
          className="flex items-center justify-between text-sm"
        >
          {params.page > 1 ? (
            <Link
              href={catalogHref(
                params,
                { page: params.page - 1 },
                '/panel/products',
              )}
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
              href={catalogHref(
                params,
                { page: params.page + 1 },
                '/panel/products',
              )}
              className="hover:underline"
            >
              {t('store.next')}
            </Link>
          ) : (
            <span />
          )}
        </nav>
      )}
    </main>
  );
}
