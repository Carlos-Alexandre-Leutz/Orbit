import Link from 'next/link';
import { ProductForm } from '@/components/ProductForm';
import { getOwnCategories } from '@/lib/panel';
import { requireSeller } from '@/lib/guard';
import { getT } from '@/lib/i18n/server';

export async function generateMetadata() {
  return { title: (await getT())('meta.new-product-orbit-supply-co') };
}

export default async function NewProductPage() {
  await requireSeller('/panel/products/new');
  const [categories, t] = await Promise.all([getOwnCategories(), getT()]);
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-8">
      <Link
        href="/panel/products"
        className="text-sm text-blue-400 hover:underline"
      >
        {t('panel.products.back')}
      </Link>
      <h1 className="text-2xl font-bold">{t('panel.products.new.title')}</h1>
      {categories === null ? (
        <p role="alert" className="text-red-400">
          {t('panel.products.categoriesError')}
        </p>
      ) : categories.length === 0 ? (
        <p>
          {t('panel.products.needCategory')}{' '}
          <Link
            href="/panel/categories"
            className="text-blue-400 hover:underline"
          >
            {t('panel.products.goCategories')}
          </Link>
        </p>
      ) : (
        <ProductForm categories={categories} />
      )}
    </main>
  );
}
