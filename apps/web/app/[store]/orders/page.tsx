import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireCustomer } from '@/lib/guard';
import { formatPrice } from '@/lib/catalog';
import { getOrders } from '@/lib/orders';
import { statusLabel } from '@/lib/orders-shared';
import { getStore } from '@/lib/stores';
import { getLocale, getT } from '@/lib/i18n/server';
import { INTL_LOCALES } from '@/lib/i18n/config';

export async function generateMetadata() {
  return { title: (await getT())('meta.your-orders-orbit') };
}

export default async function OrdersPage({
  params,
}: {
  params: Promise<{ store: string }>;
}) {
  const { store: slug } = await params;
  const [t, locale] = await Promise.all([getT(), getLocale()]);
  await requireCustomer(`/${slug}/orders`);
  const store = await getStore(slug);
  if (!store) notFound();
  const orders = await getOrders(store.slug);

  if (!orders) {
    return (
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8">
        <p role="alert" className="text-red-400">
          {t('orders.loadError')}
        </p>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 space-y-6 px-4 py-8">
      <h1 className="text-2xl font-bold">{t('orders.title', { name: store.name })}</h1>
      {orders.length === 0 ? (
        <div className="space-y-3">
          <p>{t('orders.none')}</p>
          <Link
            href={`/${store.slug}`}
            className="text-blue-400 hover:underline"
          >
            {t('cart.browse', { name: store.name })}
          </Link>
        </div>
      ) : (
        <ul className="divide-y divide-gray-800 rounded border border-gray-700">
          {orders.map((order) => (
            <li key={order.id}>
              <Link
                href={`/${store.slug}/orders/${order.id}`}
                className="flex flex-wrap items-center justify-between gap-4 p-4 hover:bg-gray-900"
              >
                <span className="space-y-1">
                  <span className="block font-semibold">
                    {t('orders.order', { id: order.id.slice(0, 8) })}
                  </span>
                  <span className="block text-sm text-gray-400">
                    {new Date(order.createdAt).toLocaleString(INTL_LOCALES[locale])}{' '}
                    |{' '}
                    {t(
                      order.items.length === 1
                        ? 'store.productCount.one'
                        : 'store.productCount.other',
                      { count: order.items.length },
                    )}
                  </span>
                </span>
                <span className="text-right">
                  <span className="block font-bold">
                    {formatPrice(order.totalCents)}
                  </span>
                  <span className="block text-sm">
                    {statusLabel(order.status, t)}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
