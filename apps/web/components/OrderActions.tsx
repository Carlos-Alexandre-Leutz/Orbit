'use client';

import { ErrorAlert } from '@/components/AlertProvider';
import { errorMessage } from '@/lib/error-messages';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import type { Translator } from '@/lib/i18n/translate';
import { canCancel, canPay, type OrderStatus } from '@/lib/orders-shared';
import { useT } from './I18nProvider';

async function post(
  t: Translator,
  path: string,
  body?: object,
): Promise<string | null> {
  try {
    const response = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body ?? {}),
    });
    if (response.ok) return null;
    const data = (await response.json().catch(() => null)) as {
      message?: string;
    } | null;
    return errorMessage(data, t('common.error.generic'), t);
  } catch {
    return t('common.error.unreachable');
  }
}

/** Pay (test mode) and cancel for one order. The API decides; the buttons only follow its rules. */
export function OrderActions({
  orderId,
  status,
  role,
}: {
  orderId: string;
  status: OrderStatus;
  role: 'CUSTOMER' | 'SELLER' | 'ADMIN';
}) {
  const router = useRouter();
  const t = useT();
  const pathname = usePathname();
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const base = `/api/bff/orders/${orderId}`;
  const payPath = `${pathname}/pay`;

  async function run(action: () => Promise<string | null>) {
    setBusy(true);
    setError(null);
    const failure = await action();
    setBusy(false);
    setConfirming(false);
    if (failure) setError(failure);
    router.refresh();
  }

  return (
    <div className="space-y-3">
      {canPay(status) && role === 'CUSTOMER' && (
        <Link
          href={`${payPath}`}
          className="inline-block rounded bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-500"
        >
          {t('order.payNow')}
        </Link>
      )}
      {canCancel(role, status) &&
        (confirming ? (
          <div className="flex items-center gap-3 text-sm">
            <span>{t('order.cancelAsk')}</span>
            <button
              type="button"
              disabled={busy}
              onClick={() => run(() => post(t, `${base}/cancel`))}
              className="rounded border border-red-500 px-3 py-1 text-red-400 hover:bg-gray-800 disabled:opacity-60"
            >
              {t('order.cancelYes')}
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="hover:underline"
            >
              {t('order.cancelKeep')}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            className="rounded border border-gray-500 px-3 py-1 text-sm hover:bg-gray-800"
          >
            {t('order.cancel')}
          </button>
        ))}
      <ErrorAlert error={error} />
    </div>
  );
}
