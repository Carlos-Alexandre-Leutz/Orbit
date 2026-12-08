'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useT } from './I18nProvider';
import { ErrorAlert } from '@/components/AlertProvider';
import type { Product } from '@/lib/catalog';

export const MAX_FEATURED = 10;

/** The seller picks, orders and counts the products that come first on the store home. */
export function FeaturedForm({
  products,
  enabled: initialEnabled,
  count: initialCount,
  forYouEnabled: initialForYou,
  forYouCount: initialForYouCount,
}: {
  products: Product[];
  enabled: boolean;
  count: number;
  forYouEnabled: boolean;
  forYouCount: number;
}) {
  const router = useRouter();
  const t = useT();
  const [enabled, setEnabled] = useState(initialEnabled);
  const [count, setCount] = useState(initialCount);
  const [forYou, setForYou] = useState(initialForYou);
  const [forYouCount, setForYouCount] = useState(initialForYouCount);
  const [picked, setPicked] = useState<string[]>(
    products
      .filter((p) => p.featuredPosition != null)
      .sort((a, b) => (a.featuredPosition ?? 0) - (b.featuredPosition ?? 0))
      .map((p) => p.id),
  );
  const [filter, setFilter] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const byId = new Map(products.map((p) => [p.id, p]));
  const others = products.filter(
    (p) =>
      !picked.includes(p.id) &&
      p.name.toLowerCase().includes(filter.trim().toLowerCase()),
  );
  const full = picked.length >= MAX_FEATURED;

  const move = (index: number, by: -1 | 1) =>
    setPicked((old) => {
      const next = [...old];
      const target = index + by;
      if (target < 0 || target >= next.length) return old;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });

  async function send(path: string, method: 'PATCH' | 'PUT', body: object) {
    try {
      const response = await fetch(path, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (response.ok) return null;
      const data = (await response.json().catch(() => null)) as {
        message?: string | string[];
      } | null;
      const text = data?.message;
      return (
        (Array.isArray(text) ? text.join(', ') : text) ??
        t('common.error.generic')
      );
    } catch {
      return t('common.error.unreachable');
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    const failure =
      (await send('/api/bff/products/featured', 'PUT', {
        productIds: picked,
      })) ??
      (await send('/api/bff/stores/mine', 'PATCH', {
        featuredEnabled: enabled,
        featuredCount: count,
        forYouEnabled: forYou,
        forYouCount,
      }));
    setBusy(false);
    setMessage(
      failure
        ? { ok: false, text: failure }
        : { ok: true, text: t('form.saved') },
    );
    if (!failure) router.refresh();
  }

  return (
    <form onSubmit={submit} className="max-w-2xl space-y-6">
      <fieldset className="space-y-3 rounded-lg border border-gray-700 p-4">
        <label className="flex items-center gap-3 text-sm">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
          />
          {t('panel.featured.enabled')}
        </label>
        <label className="flex items-center gap-3 text-sm">
          {t('panel.featured.count')}
          <select
            value={count}
            disabled={!enabled}
            onChange={(e) => setCount(Number(e.target.value))}
            className="rounded border border-gray-600 bg-transparent p-1.5"
          >
            {Array.from({ length: MAX_FEATURED + 1 }, (_, n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <p className="text-xs text-gray-400">{t('panel.featured.fallback')}</p>
      </fieldset>

      <fieldset className="space-y-3 rounded-lg border border-gray-700 p-4">
        <label className="flex items-center gap-3 text-sm">
          <input
            type="checkbox"
            checked={forYou}
            onChange={(e) => setForYou(e.target.checked)}
          />
          {t('panel.forYou.enabled')}
        </label>
        <label className="flex items-center gap-3 text-sm">
          {t('panel.forYou.count')}
          <select
            value={forYouCount}
            disabled={!forYou}
            onChange={(e) => setForYouCount(Number(e.target.value))}
            className="rounded border border-gray-600 bg-transparent p-1.5"
          >
            {Array.from({ length: MAX_FEATURED + 1 }, (_, n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <p className="text-xs text-gray-400">{t('panel.forYou.info')}</p>
      </fieldset>

      <section className="space-y-2">
        <h2 className="font-semibold">
          {t('panel.featured.chosen', { count: picked.length, max: MAX_FEATURED })}
        </h2>
        {picked.length === 0 ? (
          <p className="text-sm text-gray-400">{t('panel.featured.none')}</p>
        ) : (
          <ol className="space-y-2">
            {picked.map((id, index) => {
              const product = byId.get(id);
              if (!product) return null;
              return (
                <li
                  key={id}
                  className="flex items-center gap-2 rounded border border-gray-700 p-2 text-sm"
                >
                  <span className="w-6 text-gray-400">{index + 1}</span>
                  <span className="flex-1 truncate">{product.name}</span>
                  {product.stock === 0 && (
                    <span className="text-xs text-amber-400">
                      {t('panel.featured.soldOut')}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => move(index, -1)}
                    disabled={index === 0}
                    aria-label={t('panel.featured.moveUp', { name: product.name })}
                    className="rounded border border-gray-600 px-2 py-1 disabled:opacity-40"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    onClick={() => move(index, 1)}
                    disabled={index === picked.length - 1}
                    aria-label={t('panel.featured.moveDown', { name: product.name })}
                    className="rounded border border-gray-600 px-2 py-1 disabled:opacity-40"
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    onClick={() => setPicked((old) => old.filter((x) => x !== id))}
                    aria-label={t('panel.featured.remove', { name: product.name })}
                    className="rounded border border-gray-600 px-2 py-1"
                  >
                    ✕
                  </button>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold">{t('panel.featured.add')}</h2>
        <input
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder={t('panel.featured.search')}
          aria-label={t('panel.featured.search')}
          className="w-full rounded border border-gray-500 bg-transparent p-2 text-sm"
        />
        <ul className="max-h-80 space-y-1 overflow-y-auto">
          {others.map((product) => (
            <li
              key={product.id}
              className="flex items-center gap-2 rounded border border-gray-800 p-2 text-sm"
            >
              <span className="flex-1 truncate">{product.name}</span>
              <button
                type="button"
                disabled={full}
                onClick={() => setPicked((old) => [...old, product.id])}
                className="rounded border border-gray-600 px-3 py-1 disabled:opacity-40"
              >
                {t('panel.featured.addOne')}
              </button>
            </li>
          ))}
          {others.length === 0 && (
            <li className="text-sm text-gray-400">
              {t('panel.featured.noMatch')}
            </li>
          )}
        </ul>
      </section>

      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={busy}
          className="rounded bg-green-600 px-4 py-2 text-white hover:bg-green-700 disabled:opacity-50"
        >
          {busy ? t('form.saving') : t('form.save')}
        </button>
        {message?.ok && (
          <p role="status" className="text-sm text-green-400">
            {message.text}
          </p>
        )}
      </div>
      <ErrorAlert error={message && !message.ok ? message.text : null} />
    </form>
  );
}
