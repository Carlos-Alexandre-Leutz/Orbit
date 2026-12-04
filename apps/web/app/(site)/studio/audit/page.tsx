import Link from 'next/link';
import {
  adminPath,
  auditQuery,
  getAdminAudit,
  type AuditFilters,
} from '@/lib/admin';
import { getT } from '@/lib/i18n/server';

export async function generateMetadata() {
  return { title: (await getT())('meta.audit-trail-orbit-admin') };
}

type Search = Record<string, string | string[] | undefined>;

function one(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? '';
}

function filtersOf(search: Search): AuditFilters {
  const filters: AuditFilters = {};
  for (const key of [
    'orderId',
    'userId',
    'tool',
    'from',
    'to',
    'after',
  ] as const) {
    const value = one(search[key]);
    if (value) filters[key] = value;
  }
  return filters;
}

/** Short text of a JSON value for a table cell. */
function short(value: unknown): string {
  const text = JSON.stringify(value ?? {});
  return text.length > 120 ? `${text.slice(0, 117)}...` : text;
}

const input =
  'w-full rounded border border-gray-500 bg-transparent p-2 text-sm';

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  const filters = filtersOf(await searchParams);
  const base = adminPath();
  const [page, t] = await Promise.all([getAdminAudit(filters), getT()]);
  if (!base || !page) {
    return (
      <p role="alert" className="text-red-400">
        {t('admin.audit.loadError')}
      </p>
    );
  }
  const { after: _after, ...forExport } = filters;
  void _after;
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">{t('admin.audit.title')}</h1>
      <p className="text-sm text-gray-400">
        {t('admin.audit.intro')}
      </p>
      <form className="grid gap-3 md:grid-cols-5" method="get">
        <label className="text-sm">
          {t('admin.audit.orderId')}
          <input
            name="orderId"
            defaultValue={filters.orderId}
            className={input}
          />
        </label>
        <label className="text-sm">
          {t('admin.audit.userId')}
          <input
            name="userId"
            defaultValue={filters.userId}
            className={input}
          />
        </label>
        <label className="text-sm">
          {t('admin.audit.tool')}
          <input name="tool" defaultValue={filters.tool} className={input} />
        </label>
        <label className="text-sm">
          {t('admin.audit.from')}
          <input
            name="from"
            type="date"
            defaultValue={filters.from}
            className={input}
          />
        </label>
        <label className="text-sm">
          {t('admin.audit.until')}
          <input
            name="to"
            type="date"
            defaultValue={filters.to}
            className={input}
          />
        </label>
        <div className="flex gap-3 md:col-span-5">
          <button
            type="submit"
            className="rounded bg-blue-600 px-3 py-2 text-sm text-white"
          >
            {t('admin.audit.search')}
          </button>
          <Link
            href={`/${base}/audit/export${auditQuery(forExport, { format: 'csv' })}`}
            className="rounded border border-gray-500 px-3 py-2 text-sm"
            prefetch={false}
          >
            {t('admin.audit.csv')}
          </Link>
          <Link
            href={`/${base}/audit/export${auditQuery(forExport, { format: 'json' })}`}
            className="rounded border border-gray-500 px-3 py-2 text-sm"
            prefetch={false}
          >
            {t('admin.audit.json')}
          </Link>
        </div>
      </form>
      {page.items.length === 0 ? (
        <p className="text-gray-400">{t('admin.audit.none')}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-gray-400">
              <tr>
                <th className="py-2 pr-3">{t('admin.logs.when')}</th>
                <th className="pr-3">{t('admin.audit.tool')}</th>
                <th className="pr-3">{t('admin.audit.outcome')}</th>
                <th className="pr-3">{t('admin.audit.actor')}</th>
                <th className="pr-3">{t('admin.audit.approvedBy')}</th>
                <th>{t('admin.audit.details')}</th>
              </tr>
            </thead>
            <tbody>
              {page.items.map((entry) => (
                <tr
                  key={entry.id}
                  className="border-t border-gray-700 align-top"
                >
                  <td className="py-2 pr-3 whitespace-nowrap">
                    {entry.occurredAt.replace('T', ' ').slice(0, 19)}
                  </td>
                  <td className="pr-3">{entry.tool}</td>
                  <td className="pr-3">{entry.outcome}</td>
                  <td className="pr-3">
                    {entry.actorRole ?? '-'}
                    {entry.actorId ? ` ${entry.actorId.slice(0, 8)}` : ''}
                  </td>
                  <td className="pr-3">
                    {entry.approverId?.slice(0, 8) ?? '-'}
                  </td>
                  <td className="font-mono text-xs text-gray-300">
                    {short(entry.parameters)} {short(entry.result)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {page.next && (
        <Link
          href={`/${base}/audit${auditQuery(forExport, { after: page.next })}`}
          className="text-sm text-blue-400 hover:underline"
        >
          {t('admin.audit.older')}
        </Link>
      )}
    </div>
  );
}
