import Link from 'next/link';
import { adminPath, getAdminTraces } from '@/lib/admin';

export const metadata = { title: 'Executions | Orbit admin' };

export default async function TracesPage() {
  const base = adminPath();
  const traces = await getAdminTraces();
  if (!base || !traces) {
    return (
      <p role="alert" className="text-red-400">
        The executions could not be loaded. Try again in a moment.
      </p>
    );
  }
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Executions</h1>
      <p className="text-sm text-gray-400">
        The latest requests whose trace was kept (it needs MongoDB and expires
        after 30 days). Open one to see it step by step.
      </p>
      {traces.length === 0 ? (
        <p className="text-gray-400">
          No trace yet. Without a <code>MONGO_URL</code> traces are not kept;
          the audit trail still lists the tool calls.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-gray-400">
              <tr>
                <th className="py-2 pr-3">When (UTC)</th>
                <th className="pr-3">Request</th>
                <th className="pr-3">Status</th>
                <th className="pr-3">Time</th>
                <th className="pr-3">Steps</th>
                <th>Id</th>
              </tr>
            </thead>
            <tbody>
              {traces.map((t) => (
                <tr key={t.correlationId} className="border-t border-gray-700">
                  <td className="py-2 pr-3 whitespace-nowrap">
                    {t.startedAt.replace('T', ' ').slice(0, 19)}
                  </td>
                  <td className="pr-3">
                    {t.method} {t.route}
                  </td>
                  <td className="pr-3">{t.status}</td>
                  <td className="pr-3">{t.durationMs} ms</td>
                  <td className="pr-3">{t.steps}</td>
                  <td>
                    <Link
                      href={`/${base}/traces/${encodeURIComponent(t.correlationId)}`}
                      className="font-mono text-xs text-blue-400 hover:underline"
                    >
                      {t.correlationId.slice(0, 12)}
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
