import { ProductImport } from '@/components/ProductImport';
import { getT } from '@/lib/i18n/server';

export async function generateMetadata() {
  return { title: (await getT())('meta.import-products-orbit') };
}

export default async function ImportPage() {
  const t = await getT();
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t('panel.import.title')}</h1>
      <p className="text-sm text-gray-400">
        {t('panel.import.intro1')} <code>sku</code>,{' '}
        <code>name</code>, <code>description</code>, <code>price</code>,{' '}
        <code>stock</code> {t('panel.import.and')} <code>category</code>{' '}
        {t('panel.import.intro2')} <code>codigo</code>,{' '}
        <code>nome</code>, <code>descricao</code>, <code>preco</code>,{' '}
        <code>estoque</code>, <code>categoria</code>).{' '}
        {t('panel.import.intro3')}
      </p>
      <ProductImport />
    </div>
  );
}
