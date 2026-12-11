import Link from 'next/link';
import { formatPrice } from '@/lib/catalog';
import { getSales } from '@/lib/panel';
import { barPercents, parsePeriod, PERIODS } from '@/lib/sales';
import { getT } from '@/lib/i18n/server';

export async function generateMetadata() {
  return { title: (await getT())('meta.sales-seller-panel-orbit') };
}

export default async function PanelSalesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const days = parsePeriod((await searchParams).days);
  const [sales, t] = await Promise.all([getSales(days), getT()]);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{t('panel.sales.title')}</h1>
        <nav aria-label={t('panel.sales.period')} className="flex gap-2 text-sm">
          {PERIODS.map((period) => (
            <Link
              key={period}
              href={`/panel/sales?days=${period}`}
              aria-current={period === days ? 'page' : undefined}
              className={`rounded px-3 py-1 ${
                period === days ? 'bg-blue-700' : 'border border-gray-600 hover:bg-gray-800'
              }`}
            >
              {t('panel.sales.days', { days: period })}
            </Link>
          ))}
        </nav>
      </div>
      {sales === null ? (
        <p role="alert" className="text-red-400">
          {t('panel.sales.loadError')}
        </p>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {[
              [t('panel.sales.revenue'), formatPrice(sales.revenueCents)],
              [t('panel.sales.orders'), String(sales.orders)],
              [t('panel.sales.units'), String(sales.units)],
              [t('panel.sales.average'), formatPrice(sales.averageOrderCents)],
            ].map(([label, value]) => (
              <div key={label} className="rounded border border-gray-800 p-3">
                <dt className="text-sm text-gray-400">{label}</dt>
                <dd className="text-xl font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
          <section aria-label={t('panel.sales.perDay')}>
            <h2 className="mb-2 text-lg font-semibold">{t('panel.sales.perDay')}</h2>
            {sales.orders === 0 ? (
              <p className="text-gray-400">
                {t('panel.sales.noPaid', { days: sales.days })}
              </p>
            ) : (
              <ol className="flex h-40 items-end gap-px" aria-label={t('panel.sales.barsByDay')}>
                {sales.byDay.map((day, i) => (
                  <li
                    key={day.date}
                    className="flex-1 rounded-t bg-blue-600"
                    style={{
                      height: `${barPercents(sales.byDay.map((d) => d.revenueCents))[i]}%`,
                    }}
                    title={t('panel.sales.dayTitle', {
                      date: day.date,
                      revenue: formatPrice(day.revenueCents),
                      orders: day.orders,
                    })}
                  >
                    <span className="sr-only">
                      {day.date}: {formatPrice(day.revenueCents)}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </section>
          <section aria-label={t('panel.sales.best')}>
            <h2 className="mb-2 text-lg font-semibold">{t('panel.sales.best')}</h2>
            {sales.topProducts.length === 0 ? (
              <p className="text-gray-400">{t('panel.sales.nothingSold')}</p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead className="border-b border-gray-700 text-gray-400">
                  <tr>
                    <th className="py-2 pr-4">{t('panel.sales.product')}</th>
                    <th className="py-2 pr-4 text-right">
                      {t('panel.sales.unitsShort')}
                    </th>
                    <th className="py-2 text-right">{t('panel.sales.revenue')}</th>
                  </tr>
                </thead>
                <tbody>
                  {sales.topProducts.map((p) => (
                    <tr key={p.productId} className="border-b border-gray-800">
                      <td className="py-2 pr-4">
                        {p.name} <span className="text-gray-500">{p.sku}</span>
                      </td>
                      <td className="py-2 pr-4 text-right">{p.units}</td>
                      <td className="py-2 text-right">{formatPrice(p.revenueCents)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </>
      )}
    </div>
  );
}
