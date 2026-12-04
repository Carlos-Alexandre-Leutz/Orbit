import { CategoriesManager } from '@/components/CategoriesManager';
import { getOwnCategories } from '@/lib/panel';
import { getT } from '@/lib/i18n/server';

export async function generateMetadata() {
  return { title: (await getT())('meta.categories-seller-panel-orbit') };
}

export default async function PanelCategoriesPage() {
  const [categories, t] = await Promise.all([getOwnCategories(), getT()]);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t('panel.categories.title')}</h1>
      <p className="text-sm text-gray-400">
        {t('panel.categories.intro')}
      </p>
      {categories ? (
        <CategoriesManager categories={categories} />
      ) : (
        <p role="alert" className="text-red-400">
          {t('panel.categories.loadError')}
        </p>
      )}
    </div>
  );
}
