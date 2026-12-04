import { InvoiceField, ShipDeliverButton } from '@/components/PanelControls';
import { formatPrice } from '@/lib/catalog';
import { addressLines, formatWindow, statusLabel } from '@/lib/orders-shared';
import { getStoreOrders } from '@/lib/panel';
import { getLocale, getT } from '@/lib/i18n/server';
import { INTL_LOCALES } from '@/lib/i18n/config';

export async function generateMetadata() {
  return { title: (await getT())('meta.orders-seller-panel-orbit') };
}

export default async function PanelOrdersPage() {
  const [orders, t, locale] = await Promise.all([
    getStoreOrders(),
    getT(),
    getLocale(),
  ]);
  const intl = INTL_LOCALES[locale];
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t('panel.orders.title')}</h1>
      {orders === null ? (
        <p role="alert" className="text-red-400">
          {t('panel.orders.loadError')}
        </p>
      ) : orders.length === 0 ? (
        <p>{t('panel.orders.none')}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-gray-700 text-gray-400">
              <tr>
                <th className="py-2 pr-4">{t('panel.orders.date')}</th>
                <th className="py-2 pr-4">{t('panel.orders.customer')}</th>
                <th className="py-2 pr-4">{t('panel.orders.items')}</th>
                <th className="py-2 pr-4">{t('panel.orders.deliverTo')}</th>
                <th className="py-2 pr-4 text-right">
                  {t('panel.orders.total')}
                </th>
                <th className="py-2 pr-4">{t('panel.orders.status')}</th>
                <th className="py-2 pr-4">{t('panel.orders.invoice')}</th>
                <th className="py-2" />
              </tr>
            </thead>
            <tbody>
              {orders.map((order) => (
                <tr
                  key={order.id}
                  className="border-b border-gray-800 align-top"
                >
                  <td className="py-2 pr-4">
                    {new Date(order.createdAt).toLocaleDateString(intl)}
                  </td>
                  <td className="py-2 pr-4">
                    {order.customer.name || order.customer.email}
                  </td>
                  <td className="py-2 pr-4">
                    {order.items
                      .map((i) => `${i.quantity} × ${i.name}`)
                      .join(', ')}
                  </td>
                  <td className="py-2 pr-4 text-xs">
                    {order.shippingAddress ? (
                      addressLines(order.shippingAddress, t).map((line) => (
                        <span key={line} className="block">
                          {line}
                        </span>
                      ))
                    ) : (
                      <span className="text-gray-400">
                        {t('order.pickupAtStore')}
                      </span>
                    )}
                    {order.estimatedFrom && order.estimatedTo && (
                      <span className="mt-1 block text-gray-400">
                        {t(
                          order.status === 'DELIVERED'
                            ? 'panel.orders.wasDue'
                            : order.deliveryMethod === 'PICKUP'
                              ? 'panel.orders.readyBy'
                              : 'panel.orders.due',
                          {
                            window: formatWindow(
                              order.estimatedFrom,
                              order.estimatedTo,
                              t,
                              intl,
                            ),
                          },
                        )}
                      </span>
                    )}
                    {order.trackingCode && (
                      <span className="block text-gray-400">
                        {t('panel.orders.tracking', {
                          code: order.trackingCode,
                        })}
                      </span>
                    )}
                  </td>
                  <td className="py-2 pr-4 text-right">
                    {formatPrice(order.totalCents)}
                  </td>
                  <td className="py-2 pr-4">
                    {statusLabel(order.status, t)}
                    {order.deliveryMethod === 'PICKUP' && (
                      <span className="block text-xs text-gray-400">
                        {t('order.pickup')}
                      </span>
                    )}
                  </td>
                  <td className="py-2 pr-4">
                    {order.status === 'PENDING_PAYMENT' ||
                    order.status === 'CANCELLED' ? (
                      <span className="text-xs text-gray-400">-</span>
                    ) : (
                      <InvoiceField
                        orderId={order.id}
                        initial={order.invoiceUrl}
                      />
                    )}
                  </td>
                  <td className="py-2">
                    <ShipDeliverButton
                      orderId={order.id}
                      status={order.status}
                    />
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
