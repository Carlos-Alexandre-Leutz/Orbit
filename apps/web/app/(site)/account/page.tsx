import Link from 'next/link';
import {
  ConsentToggle,
  DeleteAccountButton,
  PersonalizeToggle,
} from '@/components/AccountControls';
import { getJoinedStores, getPersonalize } from '@/lib/account';
import { formatPrice } from '@/lib/catalog';
import { requireCustomer } from '@/lib/guard';
import { getAllOrders } from '@/lib/orders';
import { statusLabel, type Order } from '@/lib/orders-shared';
import { getLocale, getT } from '@/lib/i18n/server';
import { INTL_LOCALES } from '@/lib/i18n/config';

export async function generateMetadata() {
  return { title: (await getT())('meta.my-account-orbit') };
}

function groupByStore(orders: Order[]) {
  const groups = new Map<string, { name: string; orders: Order[] }>();
  for (const order of orders) {
    const group = groups.get(order.store.slug) ?? {
      name: order.store.name,
      orders: [],
    };
    group.orders.push(order);
    groups.set(order.store.slug, group);
  }
  return [...groups.entries()];
}

export default async function AccountPage() {
  const user = await requireCustomer('/account');
  const [t, locale] = await Promise.all([getT(), getLocale()]);
  const [orders, joined, personalize] = await Promise.all([
    getAllOrders(),
    getJoinedStores(),
    getPersonalize(),
  ]);

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 space-y-8 px-4 py-8">
      <div>
        <h1 className="text-2xl font-bold">{t('account.title')}</h1>
        <p className="text-sm text-gray-400">
          {t('account.subtitle', { name: user.name || user.email })}
        </p>
      </div>

      <section className="space-y-4">
        <h2 className="text-xl font-semibold">{t('header.myOrders')}</h2>
        {orders === null ? (
          <p role="alert" className="text-red-400">
            {t('orders.loadError')}
          </p>
        ) : orders.length === 0 ? (
          <p>
            {t('orders.none')}{' '}
            <Link href="/" className="text-blue-400 hover:underline">
              {t('account.findStore')}
            </Link>
          </p>
        ) : (
          groupByStore(orders).map(([slug, group]) => (
            <div key={slug} className="space-y-2">
              <h3 className="font-medium">
                <Link href={`/${slug}`} className="hover:underline">
                  {group.name}
                </Link>
              </h3>
              <ul className="divide-y divide-gray-800 rounded border border-gray-700">
                {group.orders.map((order) => (
                  <li key={order.id}>
                    <Link
                      href={`/${slug}/orders/${order.id}`}
                      className="flex justify-between gap-3 p-3 hover:bg-gray-900"
                    >
                      <span>
                        {new Date(order.createdAt).toLocaleDateString(
                          INTL_LOCALES[locale],
                        )}{' '}
                        · {statusLabel(order.status, t)}
                      </span>
                      <span>{formatPrice(order.totalCents)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">{t('account.storesMessages')}</h2>
        {joined === null ? (
          <p role="alert" className="text-red-400">
            {t('account.storesLoadError')}
          </p>
        ) : joined.length === 0 ? (
          <p className="text-gray-400">{t('account.noStores')}</p>
        ) : (
          joined.map((entry) => (
            <ConsentToggle
              key={entry.store.slug}
              slug={entry.store.slug}
              storeName={entry.store.name}
              initial={entry.marketingConsent}
            />
          ))
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">{t('account.personalizeTitle')}</h2>
        <p className="text-sm text-gray-400">{t('account.personalizeInfo')}</p>
        <PersonalizeToggle initial={personalize} />
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">{t('account.deleteTitle')}</h2>
        <p className="text-sm text-gray-400">
          {t('account.deleteInfo')}
        </p>
        <DeleteAccountButton />
      </section>
    </main>
  );
}
