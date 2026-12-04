import Link from 'next/link';
import { adminPath, getAdminLlmLogs } from '@/lib/admin';
import { getT } from '@/lib/i18n/server';

export async function generateMetadata() {
  return { title: (await getT())('meta.logs-orbit-admin') };
}

export default async function LogsPage({
  searchParams,
}: Readonly<{ searchParams: Promise<{ outcome?: string }> }>) {
  const { outcome } = await searchParams;
  const only = outcome === 'FAILURE' ? 'FAILURE' : undefined;
  const base = adminPath();
  const [logs, t] = await Promise.all([getAdminLlmLogs(only), getT()]);
  if (!base || !logs) {
    return (
      <p role="alert" className="text-red-400">
        {t('admin.logs.loadError')}
      </p>
    );
  }
  const { items, last24h } = logs;
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">{t('admin.logs.title')}</h1>
      <p className="text-sm text-gray-400">
        {t('admin.logs.intro')}
      </p>

      <section className="space-y-2">
        <h2 className="font-semibold">
          {t('admin.logs.last24h', {
            calls: last24h.calls,
            failed: last24h.failuresByError.reduce((n, f) => n + f.count, 0),
          })}
        </h2>
        {last24h.failuresByError.length > 0 && (
          <ul className="space-y-1 text-sm">
            {last24h.failuresByError.map((f) => (
              <li key={`${f.model}|${f.error}`}>
                <span className="font-mono text-red-400">{f.count}×</span>{' '}
                <span className="text-gray-400">{f.model}</span>{' '}
                {f.error ?? t('admin.logs.noMessage')}
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="flex gap-4 text-sm">
        <Link
          href={`/${base}/logs`}
          className={only ? 'text-blue-400 hover:underline' : 'font-semibold'}
        >
          {t('admin.logs.all')}
        </Link>
        <Link
          href={`/${base}/logs?outcome=FAILURE`}
          className={only ? 'font-semibold' : 'text-blue-400 hover:underline'}
        >
          {t('admin.logs.failuresOnly')}
        </Link>
      </div>

      {items.length === 0 ? (
        <p className="text-gray-400">{t('admin.logs.none')}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-gray-400">
              <tr>
                <th className="py-2 pr-3">{t('admin.logs.when')}</th>
                <th className="pr-3">{t('admin.logs.purpose')}</th>
                <th className="pr-3">{t('admin.logs.model')}</th>
                <th className="pr-3">{t('admin.logs.result')}</th>
                <th className="pr-3">{t('admin.logs.time')}</th>
                <th className="pr-3">{t('admin.logs.tokens')}</th>
                <th>{t('admin.logs.error')}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((c) => (
                <tr key={c.id} className="border-t border-gray-700 align-top">
                  <td className="py-2 pr-3 whitespace-nowrap">
                    {c.createdAt.replace('T', ' ').slice(0, 19)}
                  </td>
                  <td className="pr-3">{c.purpose}</td>
                  <td className="pr-3">{c.model}</td>
                  <td
                    className={`pr-3 ${c.outcome === 'FAILURE' ? 'text-red-400' : ''}`}
                  >
                    {c.outcome === 'FAILURE'
                      ? t('admin.logs.failed')
                      : c.cached
                        ? t('admin.logs.cached')
                        : t('admin.logs.ok')}
                  </td>
                  <td className="pr-3">{c.latencyMs} ms</td>
                  <td className="pr-3">
                    {c.inputTokens}/{c.outputTokens}
                  </td>
                  <td className="text-red-300">{c.error}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
