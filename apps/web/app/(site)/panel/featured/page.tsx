import { FeaturedForm } from '@/components/FeaturedForm';
import { bffRequest } from '@/lib/bff';
import type { ProductPage } from '@/lib/catalog';
import { getT } from '@/lib/i18n/server';
import { getOwnStore } from '@/lib/panel';

export async function generateMetadata() {
  return { title: (await getT())('meta.featured-seller-panel-orbit') };
}

export default async function PanelFeaturedPage() {
  const [store, t] = await Promise.all([getOwnStore(), getT()]);
  const products = store
    ? await bffRequest<ProductPage>('/products', {
        query: { store: store.slug, sort: 'name', pageSize: '100' },
      })
    : null;
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t('panel.featured.title')}</h1>
      <p className="text-sm text-gray-400">{t('panel.featured.intro')}</p>
      {store && products?.ok ? (
        <FeaturedForm
          products={products.data.items}
          enabled={store.featuredEnabled}
          count={store.featuredCount}
          forYouEnabled={store.forYouEnabled}
          forYouCount={store.forYouCount}
        />
      ) : (
        <p role="alert" className="text-red-400">
          {t('panel.storeLoadError')}
        </p>
      )}
    </div>
  );
}
