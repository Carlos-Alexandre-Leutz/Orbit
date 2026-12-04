import { ShippingForm } from '@/components/PanelControls';
import { getOwnStore } from '@/lib/panel';
import { getT } from '@/lib/i18n/server';

export async function generateMetadata() {
  return { title: (await getT())('meta.shipping-seller-panel-orbit') };
}

export default async function PanelShippingPage() {
  const [store, t] = await Promise.all([getOwnStore(), getT()]);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t('panel.shipping.title')}</h1>
      <p className="text-sm text-gray-400">
        {t('panel.shipping.intro')}
      </p>
      {store ? (
        <ShippingForm
          initial={{
            shippingFlatCents: store.shippingFlatCents,
            freeShippingOverCents: store.freeShippingOverCents,
            pickupEnabled: store.pickupEnabled,
            handlingDays: store.handlingDays,
            deliveryDaysMin: store.deliveryDaysMin,
            deliveryDaysMax: store.deliveryDaysMax,
            deliveryByState: store.deliveryByState ?? {},
          }}
        />
      ) : (
        <p role="alert" className="text-red-400">
          {t('panel.storeLoadError')}
        </p>
      )}
    </div>
  );
}
