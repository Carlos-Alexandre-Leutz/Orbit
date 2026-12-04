import { StoreSettingsForm } from '@/components/PanelControls';
import { getOwnStore } from '@/lib/panel';
import { getT } from '@/lib/i18n/server';

export async function generateMetadata() {
  return { title: (await getT())('meta.store-settings-seller-panel-orbit') };
}

export default async function PanelSettingsPage() {
  const [store, t] = await Promise.all([getOwnStore(), getT()]);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t('panel.settings.title')}</h1>
      {store ? (
        <>
          <p className="text-sm text-gray-400">
            {t('panel.settings.link', { slug: store.slug })}
          </p>
          <StoreSettingsForm initial={store} />
        </>
      ) : (
        <p role="alert" className="text-red-400">
          {t('panel.storeLoadError')}
        </p>
      )}
    </div>
  );
}
