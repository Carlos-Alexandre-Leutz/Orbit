import Link from 'next/link';
import { notFound } from 'next/navigation';
import { adminPath, dollars, getAdminTrace, type ViewEntry } from '@/lib/admin';

export const metadata = { title: 'Execution | Orbit admin' };

const KIND_STYLE: Record<string, string> = {
  request: 'bg-gray-700 text-gray-100',
  model: 'bg-purple-900 text-purple-200',
  tool: 'bg-blue-900 text-blue-200',
  step: 'bg-gray-800 text-gray-300',
};

function Entry({ entry }: { entry: ViewEntry }) {
  const failed = entry.outcome === 'FAILURE' || entry.outcome === 'DENIED';
  return (
    <li className="border-l-2 border-gray-700 pl-4 pb-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span
          className={`rounded px-2 py-0.5 text-xs ${KIND_STYLE[entry.kind] ?? ''}`}
        >
          {entry.kind}
        </span>
        <span className="font-semibold">{entry.title}</span>
        {entry.outcome && (
          <span className={failed ? 'text-red-400' : 'text-gray-400'}>
            {entry.outcome}
          </span>
        )}
        {entry.durationMs !== undefined && (
          <span className="text-gray-400">{entry.durationMs} ms</span>
        )}
        <span className="text-xs text-gray-500">
          {entry.at.replace('T', ' ').slice(11, 23)}
        </span>
      </div>
      {Object.keys(entry.detail).length > 0 && (
        <pre className="mt-1 overflow-x-auto rounded bg-gray-900 p-2 text-xs text-gray-300">
          {JSON.stringify(entry.detail, null, 2)}
        </pre>
      )}
    </li>
  );
}

export default async function TracePage({
  params,
}: {
  params: Promise<{ correlationId: string }>;
}) {
  const { correlationId } = await params;
  const base = adminPath();
  const view = await getAdminTrace(correlationId);
  if (!base || !view) notFound();
  const totals = [
    ['Model calls', String(view.totals.modelCalls)],
    ['Tool calls', String(view.totals.toolCalls)],
    [
      'Tokens in / out',
      `${view.totals.inputTokens} / ${view.totals.outputTokens}`,
    ],
    ['Cost', dollars(view.totals.costMicroUsd)],
    ['Time in the model', `${view.totals.modelLatencyMs} ms`],
  ];
  return (
    <div className="space-y-5">
      <Link
        href={`/${base}/traces`}
        className="text-sm text-blue-400 hover:underline"
      >
        All executions
      </Link>
      <h1 className="text-2xl font-bold">Execution</h1>
      <p className="font-mono text-xs text-gray-400">{view.correlationId}</p>
      {view.request ? (
        <p className="text-sm">
          {view.request.method} {view.request.route}: {view.request.status} in{' '}
          {view.request.durationMs} ms
          {view.request.error ? ` (${view.request.error})` : ''}
        </p>
      ) : (
        <p className="text-sm text-gray-400">
          The request itself was not kept (traces need MongoDB and expire); the
          model calls and tool calls below come from the database.
        </p>
      )}
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {totals.map(([label, value]) => (
          <div key={label} className="rounded-lg border border-gray-700 p-3">
            <dt className="text-xs text-gray-400">{label}</dt>
            <dd className="font-bold">{value}</dd>
          </div>
        ))}
      </dl>
      <ol>
        {view.entries.map((entry, i) => (
          <Entry key={`${entry.at}-${i}`} entry={entry} />
        ))}
      </ol>
    </div>
  );
}
