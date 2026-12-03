import Link from 'next/link';
import { adminPath, getAdminLlmLogs } from '@/lib/admin';

export const metadata = { title: 'Logs | Orbit admin' };

export default async function LogsPage({
  searchParams,
}: Readonly<{ searchParams: Promise<{ outcome?: string }> }>) {
  const { outcome } = await searchParams;
  const only = outcome === 'FAILURE' ? 'FAILURE' : undefined;
  const base = adminPath();
  const logs = await getAdminLlmLogs(only);
  if (!base || !logs) {
    return (
      <p role="alert" className="text-red-400">
        The logs could not be loaded. Try again in a moment.
      </p>
    );
  }
  const { items, last24h } = logs;
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Model logs</h1>
      <p className="text-sm text-gray-400">
        The latest calls to the language model, with the error of each failed
        one. Prompts and messages are never kept.
      </p>

      <section className="space-y-2">
        <h2 className="font-semibold">
          Last 24 hours: {last24h.calls} calls,{' '}
          {last24h.failuresByError.reduce((n, f) => n + f.count, 0)} failed
        </h2>
        {last24h.failuresByError.length > 0 && (
          <ul className="space-y-1 text-sm">
            {last24h.failuresByError.map((f) => (
              <li key={`${f.model}|${f.error}`}>
                <span className="font-mono text-red-400">{f.count}×</span>{' '}
                <span className="text-gray-400">{f.model}</span>{' '}
                {f.error ?? '(no message)'}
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
          All
        </Link>
        <Link
          href={`/${base}/logs?outcome=FAILURE`}
          className={only ? 'font-semibold' : 'text-blue-400 hover:underline'}
        >
          Failures only
        </Link>
      </div>

      {items.length === 0 ? (
        <p className="text-gray-400">No model call yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-gray-400">
              <tr>
                <th className="py-2 pr-3">When (UTC)</th>
                <th className="pr-3">Purpose</th>
                <th className="pr-3">Model</th>
                <th className="pr-3">Result</th>
                <th className="pr-3">Time</th>
                <th className="pr-3">Tokens</th>
                <th>Error</th>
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
                      ? 'failed'
                      : c.cached
                        ? 'cached'
                        : 'ok'}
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
