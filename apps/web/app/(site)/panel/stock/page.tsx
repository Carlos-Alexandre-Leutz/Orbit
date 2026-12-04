import Link from 'next/link';
import { getStock } from '@/lib/panel';
import { lastsLabel } from '@/lib/sales';
import { getT } from '@/lib/i18n/server';
import type { MessageKey } from '@/lib/i18n/catalog';

export async function generateMetadata() {
  return { title: (await getT())('meta.stock-seller-panel-orbit') };
}

const BADGE: Record<string, [MessageKey, string]> = {
  OUT: ['panel.stock.out', 'bg-red-900 text-red-200'],
  LOW: ['panel.stock.low', 'bg-yellow-900 text-yellow-200'],
  OK: ['panel.stock.ok', 'bg-green-900 text-green-200'],
};

export default async function PanelStockPage() {
  const [stock, t] = await Promise.all([getStock(), getT()]);
  const attention = stock?.items.filter((i) => i.status !== 'OK').length ?? 0;
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t('panel.stock.title')}</h1>
      {stock === null ? (
        <p role="alert" className="text-red-400">
          {t('panel.stock.loadError')}
        </p>
      ) : stock.items.length === 0 ? (
        <p>
          {t('panel.stock.noProducts')}{' '}
          <Link href="/panel/products/new" className="underline">
            {t('panel.stock.addFirst')}
          </Link>
          .
        </p>
      ) : (
        <>
          <p className="text-gray-400">
            {attention === 0
              ? t('panel.stock.allGood')
              : t('panel.stock.attention', {
                  count: attention,
                  limit: stock.lowStockLimit,
                })}{' '}
            {t('panel.stock.estimate')}
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-gray-700 text-gray-400">
                <tr>
                  <th className="py-2 pr-4">{t('panel.stock.product')}</th>
                  <th className="py-2 pr-4 text-right">
                    {t('panel.stock.inStock')}
                  </th>
                  <th className="py-2 pr-4 text-right">
                    {t('panel.stock.sold30')}
                  </th>
                  <th className="py-2 pr-4">{t('panel.stock.lasts')}</th>
                  <th className="py-2 pr-4">{t('panel.stock.status')}</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody>
                {stock.items.map((item) => (
                  <tr key={item.id} className="border-b border-gray-800">
                    <td className="py-2 pr-4">
                      {item.name} <span className="text-gray-500">{item.sku}</span>
                    </td>
                    <td className="py-2 pr-4 text-right">{item.stock}</td>
                    <td className="py-2 pr-4 text-right">{item.sold30}</td>
                    <td className="py-2 pr-4">{lastsLabel(item.daysLeft, t)}</td>
                    <td className="py-2 pr-4">
                      <span className={`rounded px-2 py-0.5 text-xs ${BADGE[item.status]![1]}`}>
                        {t(BADGE[item.status]![0])}
                      </span>
                    </td>
                    <td className="py-2">
                      <Link
                        href={`/panel/products/${item.id}/edit`}
                        className="underline"
                      >
                        {t('panel.products.edit')}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
