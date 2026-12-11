'use client';

import { useRouter } from 'next/navigation';
import { ChangeEvent, useState } from 'react';
import { isXlsx, MAX_SHEET_BYTES, rowsToCsv } from '@/lib/spreadsheet';
import { useT } from './I18nProvider';

interface Row {
  line: number;
  ok: boolean;
  errors: string[];
  product?: {
    sku: string;
    name: string;
    priceCents: number;
    stock: number;
    categoryName: string;
  };
}
interface Preview {
  valid: number;
  invalid: number;
  rows: Row[];
  fileIssues: { line: number; message: string }[];
}
interface Result {
  created: number;
  failed: { line: number; message: string }[];
}

const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;

/** Reads a CSV or .xlsx file in the browser, asks the server to check it, and imports only after the seller says so. */
export function ProductImport() {
  const router = useRouter();
  const t = useT();
  const [csv, setCsv] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function call(action: 'preview' | 'import', text: string) {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/bff/connectors/csv/products/${action}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ csv: text }),
        },
      );
      const data = (await response.json().catch(() => null)) as
        | (Preview & Result & { message?: string | string[] })
        | null;
      if (!response.ok) {
        const message = Array.isArray(data?.message)
          ? data.message.join(', ')
          : data?.message;
        setError(message ?? t('import.readError'));
        return null;
      }
      return data;
    } catch {
      setError(t('common.error.unreachable'));
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    setPreview(null);
    setResult(null);
    if (!file) return;
    let text: string;
    if (isXlsx(file)) {
      if (file.size > MAX_SHEET_BYTES) {
        setError(t('import.xlsxTooBig'));
        return;
      }
      try {
        // Loaded only when a spreadsheet is chosen, so the library is not part of every page.
        const { default: readXlsxFile } = await import('read-excel-file');
        text = rowsToCsv(await readXlsxFile(file));
      } catch {
        setError(t('import.xlsxError'));
        return;
      }
    } else {
      text = await file.text();
    }
    setCsv(text);
    const data = await call('preview', text);
    if (data) setPreview(data);
  }

  async function runImport() {
    const data = await call('import', csv);
    if (data) {
      setResult(data);
      setPreview(null);
      router.refresh();
    }
  }

  return (
    <div className="space-y-4">
      <input
        type="file"
        accept=".csv,text/csv,.xlsx"
        onChange={onFile}
        disabled={busy}
        aria-label={t('import.fileLabel')}
        className="text-sm"
      />
      {error && (
        <p role="alert" className="text-sm text-red-400">
          {error}
        </p>
      )}
      {preview && (
        <section className="space-y-3">
          <p className="text-sm">
            {t('import.summary', {
              valid: preview.valid,
              invalid: preview.invalid,
            })}
            {preview.fileIssues.length > 0
              ? t('import.summaryIssues', { count: preview.fileIssues.length })
              : ''}
            .
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-gray-400">
                <tr>
                  <th className="py-1 pr-3">{t('import.line')}</th>
                  <th className="pr-3">{t('panel.products.sku')}</th>
                  <th className="pr-3">{t('panel.products.name')}</th>
                  <th className="pr-3">{t('panel.products.price')}</th>
                  <th className="pr-3">{t('panel.products.stock')}</th>
                  <th>{t('import.categoryOrProblem')}</th>
                </tr>
              </thead>
              <tbody>
                {preview.rows.map((row) => (
                  <tr key={row.line} className="border-t border-gray-700">
                    <td className="py-1 pr-3">{row.line}</td>
                    <td className="pr-3">{row.product?.sku ?? ''}</td>
                    <td className="pr-3">{row.product?.name ?? ''}</td>
                    <td className="pr-3">
                      {row.product ? money(row.product.priceCents) : ''}
                    </td>
                    <td className="pr-3">{row.product?.stock ?? ''}</td>
                    <td className={row.ok ? '' : 'text-red-400'}>
                      {row.ok
                        ? row.product?.categoryName
                        : row.errors.join('; ')}
                    </td>
                  </tr>
                ))}
                {preview.fileIssues.map((issue) => (
                  <tr
                    key={`i${issue.line}`}
                    className="border-t border-gray-700 text-red-400"
                  >
                    <td className="py-1 pr-3">{issue.line}</td>
                    <td colSpan={5}>{issue.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button
            type="button"
            onClick={runImport}
            disabled={busy || preview.valid === 0}
            className="rounded bg-blue-600 px-4 py-2 text-sm text-white disabled:opacity-50"
          >
            {t(
              preview.valid === 1 ? 'import.button.one' : 'import.button.other',
              { count: preview.valid },
            )}
          </button>
        </section>
      )}
      {result && (
        <section className="space-y-2 text-sm">
          <p className="font-semibold text-green-400">
            {t(result.created === 1 ? 'import.done.one' : 'import.done.other', {
              count: result.created,
            })}
          </p>
          {result.failed.length > 0 && (
            <ul className="list-disc pl-5 text-red-400">
              {result.failed.map((f) => (
                <li key={f.line}>
                  {t('import.lineMessage', {
                    line: f.line,
                    message: f.message,
                  })}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
