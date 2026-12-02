'use client';

import { useRouter } from 'next/navigation';
import { ChangeEvent, useState } from 'react';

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

/** Reads a CSV file in the browser, asks the server to check it, and imports only after the seller says so. */
export function ProductImport() {
  const router = useRouter();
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
        setError(message ?? 'The file could not be read.');
        return null;
      }
      return data;
    } catch {
      setError('The server is not reachable. Try again.');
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
    const text = await file.text();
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
        accept=".csv,text/csv"
        onChange={onFile}
        disabled={busy}
        aria-label="CSV file"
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
            {preview.valid} ready to import, {preview.invalid} with problems
            {preview.fileIssues.length > 0
              ? `, ${preview.fileIssues.length} lines the file could not read`
              : ''}
            .
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-gray-400">
                <tr>
                  <th className="py-1 pr-3">Line</th>
                  <th className="pr-3">SKU</th>
                  <th className="pr-3">Name</th>
                  <th className="pr-3">Price</th>
                  <th className="pr-3">Stock</th>
                  <th>Category / problem</th>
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
            Import {preview.valid} product{preview.valid === 1 ? '' : 's'}
          </button>
        </section>
      )}
      {result && (
        <section className="space-y-2 text-sm">
          <p className="font-semibold text-green-400">
            {result.created} product{result.created === 1 ? '' : 's'} imported.
          </p>
          {result.failed.length > 0 && (
            <ul className="list-disc pl-5 text-red-400">
              {result.failed.map((f) => (
                <li key={f.line}>
                  Line {f.line}: {f.message}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
