'use client';

import { ErrorAlert } from '@/components/AlertProvider';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { Translator } from '@/lib/i18n/translate';
import { useT } from './I18nProvider';
import type { OwnCategory } from '@/lib/panel';

async function call(
  t: Translator,
  path: string,
  method: 'POST' | 'PATCH' | 'DELETE',
  body?: object,
): Promise<string | null> {
  try {
    const response = await fetch(path, {
      method,
      headers: { 'Content-Type': 'application/json' },
      ...(body && { body: JSON.stringify(body) }),
    });
    if (response.ok) return null;
    const data = (await response.json().catch(() => null)) as {
      message?: string | string[];
    } | null;
    const message = data?.message;
    return (
      (Array.isArray(message) ? message.join(', ') : message) ??
      t('common.error.generic')
    );
  } catch {
    return t('common.error.unreachable');
  }
}

/** The categories of the store: add one, rename it, delete it when it has no products. */
export function CategoriesManager({
  categories,
}: {
  categories: OwnCategory[];
}) {
  const router = useRouter();
  const t = useT();
  const [name, setName] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<string | null>, done?: () => void) {
    setBusy(true);
    setError(null);
    const failure = await action();
    setBusy(false);
    if (failure) {
      setError(failure);
      return;
    }
    done?.();
    router.refresh();
  }

  const field = 'rounded border border-gray-500 bg-transparent p-2 text-sm';
  return (
    <div className="max-w-2xl space-y-6">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void run(
            () => call(t, '/api/bff/categories', 'POST', { name }),
            () => setName(''),
          );
        }}
        className="flex flex-wrap gap-2"
      >
        <input
          className={`${field} flex-1`}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t('categories.new')}
          aria-label={t('categories.newLabel')}
          maxLength={80}
          required
        />
        <button
          type="submit"
          disabled={busy}
          className="rounded bg-green-600 px-4 py-2 text-white hover:bg-green-700 disabled:opacity-60"
        >
          {t('categories.add')}
        </button>
      </form>

      <ErrorAlert error={error} />

      {categories.length === 0 ? (
        <p className="text-gray-400">
          {t('categories.none')}
        </p>
      ) : (
        <ul className="divide-y divide-gray-800 rounded border border-gray-700">
          {categories.map((category) => (
            <li
              key={category.id}
              className="flex flex-wrap items-center justify-between gap-3 p-3"
            >
              {editing === category.id ? (
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    void run(
                      () =>
                        call(
                          t,
                          `/api/bff/categories/${category.id}`,
                          'PATCH',
                          { name: draft },
                        ),
                      () => setEditing(null),
                    );
                  }}
                  className="flex flex-1 gap-2"
                >
                  <input
                    className={`${field} flex-1`}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    aria-label={t('categories.rename', { name: category.name })}
                    maxLength={80}
                    required
                    autoFocus
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="text-sm text-blue-400 hover:underline"
                  >
                    {t('form.save')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditing(null)}
                    className="text-sm hover:underline"
                  >
                    {t('categories.cancel')}
                  </button>
                </form>
              ) : (
                <>
                  <div>
                    <p className="font-medium">{category.name}</p>
                    <p className="text-xs text-gray-400">
                      {t(
                        category.products === 1
                          ? 'categories.onSale.one'
                          : 'categories.onSale.other',
                        { count: category.products },
                      )}
                      {category.products === 0 && t('categories.hidden')}
                    </p>
                  </div>
                  <div className="flex gap-4 text-sm">
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(category.id);
                        setDraft(category.name);
                      }}
                      className="text-blue-400 hover:underline"
                    >
                      {t('categories.renameButton')}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        if (
                          window.confirm(
                            t('categories.deleteConfirm', {
                              name: category.name,
                            }),
                          )
                        ) {
                          void run(() =>
                            call(
                              t,
                              `/api/bff/categories/${category.id}`,
                              'DELETE',
                            ),
                          );
                        }
                      }}
                      className="text-red-400 hover:underline"
                    >
                      {t('categories.delete')}
                    </button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
