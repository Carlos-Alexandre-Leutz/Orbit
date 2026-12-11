'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { quantityChoices } from '@/lib/cart-shared';
import { useT } from './I18nProvider';

export function AddToCart({
  store,
  productId,
  stock,
  signedIn,
}: {
  store: string;
  productId: string;
  stock: number;
  signedIn: boolean;
}) {
  const router = useRouter();
  const t = useT();
  const choices = quantityChoices(stock);
  const [quantity, setQuantity] = useState(1);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);

  if (stock <= 0)
    return (
      <p className="text-sm text-gray-400">{t('cart.outOfStock')}</p>
    );
  if (!signedIn) {
    return (
      <Link
        href={`/login?next=${encodeURIComponent(`/${store}/products/${productId}`)}`}
        className="inline-block rounded bg-blue-600 px-4 py-2 text-white hover:bg-blue-700"
      >
        {t('cart.signInToBuy')}
      </Link>
    );
  }

  async function add() {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch(
        `/api/bff/cart/items?store=${encodeURIComponent(store)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ productId, quantity }),
        },
      );
      if (response.ok) {
        setMessage({ ok: true, text: t('cart.added') });
        router.refresh();
      } else {
        const data = (await response.json().catch(() => null)) as {
          message?: string;
        } | null;
        setMessage({
          ok: false,
          text: data?.message ?? t('cart.addFailed'),
        });
      }
    } catch {
      setMessage({
        ok: false,
        text: t('common.error.unreachable'),
      });
    }
    setBusy(false);
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-3">
        <label className="text-sm">
          {t('cart.quantity')}{' '}
          <select
            value={quantity}
            onChange={(e) => setQuantity(Number(e.target.value))}
            className="rounded border border-gray-500 bg-transparent p-2"
          >
            {choices.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={add}
          disabled={busy}
          className="rounded bg-green-600 px-4 py-2 text-white hover:bg-green-700 disabled:opacity-60"
        >
          {busy ? t('cart.adding') : t('cart.add')}
        </button>
        <button
          type="button"
          onClick={() =>
            router.push(
              `/${store}/checkout?buyNow=${encodeURIComponent(productId)}&quantity=${quantity}`,
            )
          }
          disabled={busy}
          className="rounded bg-blue-600 px-4 py-2 text-white hover:bg-blue-700 disabled:opacity-60"
        >
          {t('cart.buyNow')}
        </button>
      </div>
      {message && (
        <p
          role={message.ok ? 'status' : 'alert'}
          className={
            message.ok ? 'text-sm text-green-400' : 'text-sm text-red-400'
          }
        >
          {message.text}{' '}
          {message.ok && (
            <Link href={`/${store}/cart`} className="underline">
              {t('cart.view')}
            </Link>
          )}
        </p>
      )}
    </div>
  );
}
