import Link from 'next/link';
import { adminPath, getAdminTraces } from '@/lib/admin';
import { getT } from '@/lib/i18n/server';

export async function generateMetadata() {
  return { title: (await getT())('meta.executions-orbit-admin') };
}

export default async function TracesPage() {
  const base = adminPath();
  const [traces, t] = await Promise.all([getAdminTraces(), getT()]);
  if (!base || !traces) {
    return (
      <p role="alert" className="text-red-400">
        {t('admin.traces.loadError')}
      </p>
    );
  }
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">{t('admin.traces.title')}</h1>
      <p className="text-sm text-gray-400">
        {t('admin.traces.intro')}
      </p>
      {traces.length === 0 ? (
        <p className="text-gray-400">
          {t('admin.traces.none1')} <code>MONGO_URL</code>{' '}
          {t('admin.traces.none2')}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-gray-400">
              <tr>
                <th className="py-2 pr-3">{t('admin.logs.when')}</th>
                <th className="pr-3">{t('admin.traces.request')}</th>
                <th className="pr-3">{t('admin.col.status')}</th>
                <th className="pr-3">{t('admin.logs.time')}</th>
                <th className="pr-3">{t('admin.traces.steps')}</th>
                <th>{t('admin.traces.id')}</th>
              </tr>
            </thead>
            <tbody>
              {traces.map((trace) => (
                <tr
                  key={trace.correlationId}
                  className="border-t border-gray-700"
                >
                  <td className="py-2 pr-3 whitespace-nowrap">
                    {trace.startedAt.replace('T', ' ').slice(0, 19)}
                  </td>
                  <td className="pr-3">
                    {trace.method} {trace.route}
                  </td>
                  <td className="pr-3">{trace.status}</td>
                  <td className="pr-3">{trace.durationMs} ms</td>
                  <td className="pr-3">{trace.steps}</td>
                  <td>
                    <Link
                      href={`/${base}/traces/${encodeURIComponent(trace.correlationId)}`}
                      className="font-mono text-xs text-blue-400 hover:underline"
                    >
                      {trace.correlationId.slice(0, 12)}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
