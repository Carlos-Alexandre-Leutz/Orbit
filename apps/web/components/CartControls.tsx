'use client';

import { ErrorAlert } from '@/components/AlertProvider';
import { errorMessage } from '@/lib/error-messages';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { quantityChoices } from '@/lib/cart-shared';
import type { Translator } from '@/lib/i18n/translate';
import { useT } from './I18nProvider';

async function call(
  t: Translator,
  method: string,
  path: string,
  body?: object,
): Promise<string | null> {
  try {
    const init: RequestInit = {
      method,
      headers: { 'Content-Type': 'application/json' },
    };
    if (body) init.body = JSON.stringify(body);
    const response = await fetch(path, init);
    if (response.ok) return null;
    const data = (await response.json().catch(() => null)) as {
      message?: string;
    } | null;
    return errorMessage(data, t('common.error.generic'), t);
  } catch {
    return t('common.error.unreachable');
  }
}

export function LineControls({
  store,
  productId,
  quantity,
  stock,
  available,
}: {
  store: string;
  productId: string;
  quantity: number;
  stock: number;
  available: boolean;
}) {
  const router = useRouter();
  const t = useT();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Keep the current quantity selectable even if the stock fell below it.
  const choices = Array.from(
    new Set([...quantityChoices(stock), quantity]),
  ).sort((a, b) => a - b);

  async function run(action: () => Promise<string | null>) {
    setBusy(true);
    setError(null);
    const failure = await action();
    setBusy(false);
    if (failure) setError(failure);
    else router.refresh();
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-3">
        {available && (
          <select
            aria-label={t('cart.quantity')}
            value={quantity}
            disabled={busy}
            onChange={(e) =>
              run(() =>
                call(
                  t,
                  'PATCH',
                  `/api/bff/cart/items/${productId}?store=${encodeURIComponent(store)}`,
                  {
                    quantity: Number(e.target.value),
                  },
                ),
              )
            }
            className="rounded border border-gray-500 bg-transparent p-1"
          >
            {choices.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            run(() =>
              call(
                t,
                'DELETE',
                `/api/bff/cart/items/${productId}?store=${encodeURIComponent(store)}`,
              ),
            )
          }
          className="text-sm text-red-400 hover:underline disabled:opacity-60"
        >
          {t('cart.remove')}
        </button>
      </div>
      <ErrorAlert error={error} />
    </div>
  );
}

export function EmptyCartButton({ store }: { store: string }) {
  const router = useRouter();
  const t = useT();
  const [busy, setBusy] = useState(false);

  async function empty() {
    if (!window.confirm(t('cart.emptyConfirm'))) return;
    setBusy(true);
    await call(t, 'DELETE', `/api/bff/cart?store=${encodeURIComponent(store)}`);
    setBusy(false);
    router.refresh();
  }

  return (
    <button
      type="button"
      onClick={empty}
      disabled={busy}
      className="rounded border border-gray-500 px-3 py-1 text-sm hover:bg-gray-800 disabled:opacity-60"
    >
      {t('cart.emptyButton')}
    </button>
  );
}
