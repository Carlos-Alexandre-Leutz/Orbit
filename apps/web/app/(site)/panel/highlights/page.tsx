import { HighlightsForm } from '@/components/PanelControls';
import { getOwnStore } from '@/lib/panel';
import { getT } from '@/lib/i18n/server';

export async function generateMetadata() {
  return { title: (await getT())('meta.highlights-seller-panel-orbit') };
}

export default async function PanelHighlightsPage() {
  const [store, t] = await Promise.all([getOwnStore(), getT()]);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t('panel.highlights.title')}</h1>
      <p className="text-sm text-gray-400">
        {t('panel.highlights.intro')}
      </p>
      {store ? (
        <HighlightsForm initial={store.highlights} />
      ) : (
        <p role="alert" className="text-red-400">
          {t('panel.storeLoadError')}
        </p>
      )}
    </div>
  );
}
