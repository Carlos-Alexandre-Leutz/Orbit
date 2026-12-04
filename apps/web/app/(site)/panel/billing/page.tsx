import { MercadoPagoPaymentForm } from '@/components/MercadoPagoPaymentForm';
import { getBillingStatus } from '@/lib/billing';
import { getLocale, getT } from '@/lib/i18n/server';
import { INTL_LOCALES } from '@/lib/i18n/config';

export async function generateMetadata() {
  return { title: (await getT())('meta.billing-seller-panel-orbit') };
}

function price(cents: number, currency: string) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency }).format(
    cents / 100,
  );
}

export default async function PanelBillingPage() {
  const [billing, t, locale] = await Promise.all([
    getBillingStatus(),
    getT(),
    getLocale(),
  ]);
  if (!billing) {
    return (
      <p role="alert" className="text-red-400">
        {t('panel.billing.loadError')}
      </p>
    );
  }
  const cost = price(billing.plan.priceCents, billing.plan.currency);
  const active = billing.status === 'authorized';
  const ended = billing.status === 'cancelled' || billing.status === 'paused';
  return (
    <div className="max-w-2xl space-y-4">
      <h1 className="text-2xl font-bold">{t('panel.billing.title')}</h1>
      <p className="text-gray-400">
        {t('panel.billing.intro', {
          plan: billing.plan.name,
          cost,
          days: billing.trialDays,
        })}
      </p>
      {active ? (
        <div className="space-y-1 rounded-lg border border-green-800 p-4">
          <p className="font-medium text-green-300">{t('panel.billing.active')}</p>
          {billing.trialEndsAt && (
            <p className="text-sm text-gray-400">
              {t('panel.billing.trialUntil', {
                date: new Date(billing.trialEndsAt).toLocaleDateString(
                  INTL_LOCALES[locale],
                ),
                cost,
              })}
            </p>
          )}
        </div>
      ) : !billing.configured ? (
        <p className="rounded bg-amber-900/40 p-3 text-sm text-amber-200">
          {t('panel.billing.notConfigured')}
        </p>
      ) : (
        <div className="space-y-3 rounded-lg border border-gray-700 p-4">
          {ended && (
            <p role="alert" className="text-sm text-red-400">
              {t(
                billing.status === 'paused'
                  ? 'panel.billing.endedPaused'
                  : 'panel.billing.endedCancelled',
              )}
            </p>
          )}
          {billing.status === 'pending' && (
            <p className="text-sm text-amber-200">
              {t('panel.billing.pending')}
            </p>
          )}
          {billing.publicKey ? (
            <MercadoPagoPaymentForm
              subscription
              publicKey={billing.publicKey}
              totalLabel={t('panel.billing.start', { days: billing.trialDays })}
              defaultEmail={billing.ownerEmail}
            />
          ) : (
            <p className="rounded bg-amber-900/40 p-3 text-sm text-amber-200">
              {t('panel.billing.noForm')}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
