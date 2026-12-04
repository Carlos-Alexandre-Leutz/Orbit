import Link from 'next/link';
import { getT } from '@/lib/i18n/server';

export default async function StoreNotFound() {
  const t = await getT();
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 space-y-3 px-4 py-8">
      <h1 className="text-2xl font-bold">{t('notFound.title')}</h1>
      <p>{t('notFound.body')}</p>
      <Link href="/" className="text-blue-400 hover:underline">
        {t('notFound.back')}
      </Link>
    </main>
  );
}
