import { getT } from '@/lib/i18n/server';

export default async function DashboardPage() {
  const t = await getT();
  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold">{t('dashboard.title')}</h1>
      <p className="text-gray-600 mt-2">{t('dashboard.soon')}</p>
    </div>
  );
}
