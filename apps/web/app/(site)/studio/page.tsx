import Link from 'next/link';
import { PlanPriceForm } from '@/components/PlanPriceForm';
import {
  adminPath,
  getAdminOverview,
  getAdminPlans,
  getAdminStores,
  money,
  type AdminStore,
} from '@/lib/admin';
import { getLocale, getT } from '@/lib/i18n/server';
import { INTL_LOCALES } from '@/lib/i18n/config';
import type { Translator } from '@/lib/i18n/translate';

export async function generateMetadata() {
  return { title: (await getT())('meta.clients-orbit-admin') };
}

function state(
  store: AdminStore,
  t: Translator,
): { text: string; style: string } {
  if (store.suspended) {
    return {
      text: t('admin.state.suspended'),
      style: 'bg-red-900 text-red-200',
    };
  }
  if (store.paid) {
    return { text: t('admin.state.paid'), style: 'bg-green-900 text-green-200' };
  }
  return {
    text: t('admin.state.notPaid'),
    style: 'bg-amber-900 text-amber-200',
  };
}

export default async function AdminHomePage() {
  const base = adminPath();
  const [overview, stores, plans, t, locale] = await Promise.all([
    getAdminOverview(),
    getAdminStores(),
    getAdminPlans(),
    getT(),
    getLocale(),
  ]);
  if (!overview || !stores || !plans || !base) {
    return (
      <p role="alert" className="text-red-400">
        {t('admin.loadError')}
      </p>
    );
  }
  const numbers = [
    { label: t('admin.stat.stores'), value: String(overview.stores) },
    { label: t('admin.stat.paying'), value: String(overview.paying) },
    { label: t('admin.stat.suspended'), value: String(overview.suspended) },
    {
      label: t('admin.stat.monthly'),
      value: money(overview.monthlyCents, overview.currency),
    },
  ];
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t('admin.nav.clients')}</h1>
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {numbers.map((item) => (
          <div key={item.label} className="rounded-lg border border-gray-700 p-4">
            <dt className="text-sm text-gray-400">{item.label}</dt>
            <dd className="text-xl font-bold">{item.value}</dd>
          </div>
        ))}
      </dl>
      {plans.map((plan) => (
        <PlanPriceForm
          key={plan.id}
          base={base}
          planId={plan.id}
          name={plan.name}
          priceCents={plan.priceCents}
          currency={plan.currency}
        />
      ))}
      {stores.length === 0 ? (
        <p>{t('admin.noStores')}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-gray-700 text-gray-400">
              <tr>
                <th className="py-2 pr-4">{t('admin.col.store')}</th>
                <th className="py-2 pr-4">{t('admin.col.owner')}</th>
                <th className="py-2 pr-4">{t('admin.col.plan')}</th>
                <th className="py-2 pr-4">{t('admin.col.paidUntil')}</th>
                <th className="py-2 pr-4">{t('admin.col.status')}</th>
                <th className="py-2 pr-4">{t('admin.col.payments')}</th>
                <th className="py-2 pr-4 text-right">
                  {t('admin.col.orders')}
                </th>
              </tr>
            </thead>
            <tbody>
              {stores.map((store) => {
                const s = state(store, t);
                return (
                  <tr key={store.slug} className="border-b border-gray-800">
                    <td className="py-2 pr-4">
                      <Link
                        href={`/${base}/stores/${store.slug}`}
                        className="font-medium text-blue-400 hover:underline"
                      >
                        {store.name}
                      </Link>
                      <p className="text-xs text-gray-500">/{store.slug}</p>
                    </td>
                    <td className="py-2 pr-4">{store.owner.email}</td>
                    <td className="py-2 pr-4">{store.plan.name}</td>
                    <td className="py-2 pr-4">
                      {store.paidUntil
                        ? new Date(store.paidUntil).toLocaleDateString(
                            INTL_LOCALES[locale],
                          )
                        : '-'}
                    </td>
                    <td className="py-2 pr-4">
                      <span className={`rounded px-2 py-1 text-xs ${s.style}`}>
                        {s.text}
                      </span>
                    </td>
                    <td className="py-2 pr-4">
                      {store.paymentConnected
                        ? t('admin.connected')
                        : t('admin.notConnected')}
                    </td>
                    <td className="py-2 pr-4 text-right">{store.orders}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
