import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AdminStoreActions } from '@/components/AdminStoreActions';
import { adminPath, getAdminStore, money } from '@/lib/admin';
import { getLocale, getT } from '@/lib/i18n/server';
import { INTL_LOCALES } from '@/lib/i18n/config';
import type { MessageKey } from '@/lib/i18n/catalog';

export async function generateMetadata() {
  return { title: (await getT())('meta.client-orbit-admin') };
}

const ACTIONS: Record<string, MessageKey> = {
  RECORD_PAYMENT: 'admin.action.RECORD_PAYMENT',
  SUSPEND: 'admin.action.SUSPEND',
  REACTIVATE: 'admin.action.REACTIVATE',
};

export default async function AdminStorePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const base = adminPath();
  const [store, t, locale] = await Promise.all([
    getAdminStore(slug),
    getT(),
    getLocale(),
  ]);
  if (!base || !store) notFound();
  const intl = INTL_LOCALES[locale];
  const rows = [
    [
      t('admin.store.owner'),
      `${store.owner.name ?? ''} ${store.owner.email}`.trim(),
    ],
    [t('admin.store.link'), `/${store.slug}`],
    [
      t('admin.store.published'),
      store.published ? t('admin.store.yes') : t('admin.store.noDraft'),
    ],
    [
      t('admin.store.plan'),
      t('admin.store.planValue', {
        name: store.plan.name,
        price: money(store.plan.priceCents, store.plan.currency),
      }),
    ],
    [
      t('admin.store.subscription'),
      store.subscriptionStatus
        ? `${store.subscriptionStatus}${store.trialEndsAt ? t('admin.store.freeUntil', { date: new Date(store.trialEndsAt).toLocaleDateString(intl) }) : ''}`
        : t('admin.store.notStarted'),
    ],
    [
      t('admin.store.paidUntil'),
      store.paidUntil
        ? `${new Date(store.paidUntil).toLocaleDateString(intl)}${store.paid ? '' : t('admin.store.overdue')}`
        : t('admin.store.neverPaid'),
    ],
    [
      t('admin.store.receives'),
      store.paymentConnected
        ? t('admin.store.providerConnected')
        : t('admin.store.noProvider'),
    ],
    [t('admin.store.orders'), String(store.orders)],
    [
      t('admin.store.status'),
      store.suspended
        ? t('admin.store.suspendedReason', {
            reason: store.suspendedReason ?? '',
          })
        : t('admin.store.active'),
    ],
  ];
  return (
    <div className="space-y-6">
      <Link href={`/${base}`} className="text-sm text-blue-400 hover:underline">
        {t('admin.store.back')}
      </Link>
      <h1 className="text-2xl font-bold">{store.name}</h1>
      <dl className="grid max-w-2xl grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-gray-400">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <AdminStoreActions
        base={base}
        slug={store.slug}
        suspended={store.suspended}
      />
      <section className="space-y-2">
        <h2 className="text-lg font-semibold">{t('admin.history')}</h2>
        {store.history.length === 0 ? (
          <p className="text-sm text-gray-400">{t('admin.historyNone')}</p>
        ) : (
          <ul className="divide-y divide-gray-800 rounded-lg border border-gray-700 text-sm">
            {store.history.map((item) => (
              <li key={item.id} className="flex justify-between gap-4 p-3">
                <span>
                  {ACTIONS[item.action] ? t(ACTIONS[item.action]!) : item.action}
                  {typeof item.detail.reason === 'string' &&
                    `: ${item.detail.reason}`}
                  {typeof item.detail.note === 'string' &&
                    ` (${item.detail.note})`}
                </span>
                <span className="shrink-0 text-gray-400">
                  {new Date(item.createdAt).toLocaleString(intl)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
