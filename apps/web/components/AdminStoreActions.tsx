'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useT } from './I18nProvider';

/** What the admin does about one store. The API records who did it and when. */
export function AdminStoreActions({
  base,
  slug,
  suspended,
}: {
  base: string;
  slug: string;
  suspended: boolean;
}) {
  const router = useRouter();
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [months, setMonths] = useState(1);
  const [note, setNote] = useState('');
  const [reason, setReason] = useState('');
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(
    null,
  );

  async function send(action: string, body: object, done: string) {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch(
        `/api/bff/${base}/stores/${encodeURIComponent(slug)}/${action}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        },
      );
      if (response.ok) {
        setMessage({ ok: true, text: done });
        setNote('');
        setReason('');
        router.refresh();
      } else {
        const data = (await response.json().catch(() => null)) as {
          message?: string | string[];
        } | null;
        const text = Array.isArray(data?.message)
          ? data.message.join(', ')
          : data?.message;
        setMessage({ ok: false, text: text ?? t('common.error.short') });
      }
    } catch {
      setMessage({ ok: false, text: t('common.error.unreachableShort') });
    }
    setBusy(false);
  }

  const field = 'w-full rounded border border-gray-500 bg-transparent p-2';
  return (
    <div className="space-y-6">
      <form
        className="max-w-md space-y-3 rounded-lg border border-gray-700 p-4"
        onSubmit={(event) => {
          event.preventDefault();
          void send(
            'record-payment',
            { months, note },
            t('admin.actions.recorded'),
          );
        }}
      >
        <h2 className="font-semibold">{t('admin.actions.recordTitle')}</h2>
        <p className="text-sm text-gray-400">
          {t('admin.actions.recordInfo')}
        </p>
        <label className="block space-y-1 text-sm">
          {t('admin.actions.months')}
          <input
            type="number"
            min={1}
            max={12}
            className={field}
            value={months}
            onChange={(e) => setMonths(Number(e.target.value))}
          />
        </label>
        <label className="block space-y-1 text-sm">
          {t('admin.actions.note')}
          <input
            className={field}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={200}
            placeholder={t('admin.actions.notePlaceholder')}
          />
        </label>
        <button
          type="submit"
          disabled={busy}
          className="rounded bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
        >
          {t('admin.actions.record')}
        </button>
      </form>

      {suspended ? (
        <div className="max-w-md space-y-3 rounded-lg border border-gray-700 p-4">
          <h2 className="font-semibold">{t('admin.actions.suspendedTitle')}</h2>
          <button
            type="button"
            disabled={busy}
            onClick={() => void send('reactivate', {}, t('admin.actions.reactivated'))}
            className="rounded bg-green-700 px-4 py-2 font-semibold text-white hover:bg-green-800 disabled:opacity-60"
          >
            {t('admin.actions.reactivate')}
          </button>
        </div>
      ) : (
        <form
          className="max-w-md space-y-3 rounded-lg border border-red-900 p-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (
              window.confirm(t('admin.actions.suspendConfirm'))
            ) {
              void send('suspend', { reason }, t('admin.actions.suspended'));
            }
          }}
        >
          <h2 className="font-semibold">{t('admin.actions.suspendTitle')}</h2>
          <p className="text-sm text-gray-400">
            {t('admin.actions.suspendInfo')}
          </p>
          <label className="block space-y-1 text-sm">
            {t('admin.actions.reason')}
            <input
              className={field}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              minLength={3}
              maxLength={200}
              required
            />
          </label>
          <button
            type="submit"
            disabled={busy}
            className="rounded bg-red-700 px-4 py-2 font-semibold text-white hover:bg-red-800 disabled:opacity-60"
          >
            {t('admin.actions.suspend')}
          </button>
        </form>
      )}
      {message && (
        <p
          role={message.ok ? 'status' : 'alert'}
          className={
            message.ok ? 'text-sm text-green-400' : 'text-sm text-red-400'
          }
        >
          {message.text}
        </p>
      )}
    </div>
  );
}
