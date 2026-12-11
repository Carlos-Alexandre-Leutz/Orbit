import { formatPrice } from '@/lib/catalog';
import { getStoreCustomers } from '@/lib/panel';
import { getLocale, getT } from '@/lib/i18n/server';
import { INTL_LOCALES } from '@/lib/i18n/config';

export async function generateMetadata() {
  return { title: (await getT())('meta.customers-seller-panel-orbit') };
}

export default async function PanelCustomersPage() {
  const [customers, t, locale] = await Promise.all([
    getStoreCustomers(),
    getT(),
    getLocale(),
  ]);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t('panel.customers.title')}</h1>
      <p className="text-sm text-gray-400">
        {t('panel.customers.intro')}
      </p>
      {customers === null ? (
        <p role="alert" className="text-red-400">
          {t('panel.customers.loadError')}
        </p>
      ) : customers.length === 0 ? (
        <p>{t('panel.customers.none')}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-gray-700 text-gray-400">
              <tr>
                <th className="py-2 pr-4">{t('panel.customers.name')}</th>
                <th className="py-2 pr-4">{t('auth.email')}</th>
                <th className="py-2 pr-4">{t('panel.customers.joined')}</th>
                <th className="py-2 pr-4 text-right">
                  {t('panel.customers.orders')}
                </th>
                <th className="py-2 pr-4 text-right">
                  {t('panel.customers.spent')}
                </th>
                <th className="py-2">{t('panel.customers.marketing')}</th>
              </tr>
            </thead>
            <tbody>
              {customers.map((c) => (
                <tr key={c.email} className="border-b border-gray-800">
                  <td className="py-2 pr-4">{c.name ?? '-'}</td>
                  <td className="py-2 pr-4">{c.email}</td>
                  <td className="py-2 pr-4">
                    {new Date(c.joinedAt).toLocaleDateString(INTL_LOCALES[locale])}
                  </td>
                  <td className="py-2 pr-4 text-right">{c.orders}</td>
                  <td className="py-2 pr-4 text-right">
                    {formatPrice(c.spentCents)}
                  </td>
                  <td className="py-2">
                    {c.marketingConsent
                      ? t('panel.customers.allowed')
                      : t('panel.customers.no')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
