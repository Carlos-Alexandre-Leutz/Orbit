import { PaymentProviderForm } from '@/components/PaymentProviderForm';
import { getOwnStore } from '@/lib/panel';
import { getT } from '@/lib/i18n/server';
import type { MessageKey } from '@/lib/i18n/catalog';

export async function generateMetadata() {
  return { title: (await getT())('meta.payments-seller-panel-orbit') };
}

const METHODS: {
  name: MessageKey;
  state: MessageKey;
  text: MessageKey;
  active: boolean;
}[] = [
  {
    name: 'panel.payments.card',
    state: 'panel.payments.active',
    text: 'panel.payments.cardText',
    active: true,
  },
  {
    name: 'panel.payments.pix',
    state: 'panel.payments.later',
    text: 'panel.payments.pixText',
    active: false,
  },
  {
    name: 'panel.payments.onDelivery',
    state: 'panel.payments.later',
    text: 'panel.payments.onDeliveryText',
    active: false,
  },
];

export default async function PanelPaymentsPage() {
  const [store, t] = await Promise.all([getOwnStore(), getT()]);
  // The address the seller gives to their provider; it must be reachable from the internet.
  const bff = (process.env.BFF_PUBLIC_URL ?? t('panel.payments.bffPlaceholder')).replace(
    /\/$/,
    '',
  );
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t('panel.payments.title')}</h1>
      <p className="rounded bg-amber-900/40 p-3 text-sm text-amber-200">
        {t('panel.payments.notice')}
      </p>
      <ul className="space-y-3">
        {METHODS.map((method) => (
          <li
            key={method.name}
            className="flex items-start justify-between gap-4 rounded-lg border border-gray-700 p-4"
          >
            <div className="space-y-1">
              <p className="font-medium">{t(method.name)}</p>
              <p className="text-sm text-gray-400">{t(method.text)}</p>
            </div>
            <span
              className={`shrink-0 rounded px-2 py-1 text-xs ${method.active ? 'bg-green-900 text-green-200' : 'bg-gray-800 text-gray-400'}`}
            >
              {t(method.state)}
            </span>
          </li>
        ))}
      </ul>
      {store ? (
        <PaymentProviderForm
          connected={
            store.paymentConnected && store.paymentProvider
              ? {
                  provider: store.paymentProvider,
                  publicKey: store.paymentPublicKey ?? '',
                }
              : null
          }
          webhookBase={`${bff}/payments/webhook/${store.slug}`}
        />
      ) : (
        <p role="alert" className="text-red-400">
          {t('panel.storeLoadError')}
        </p>
      )}
    </div>
  );
}
