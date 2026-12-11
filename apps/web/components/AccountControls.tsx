'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useT } from './I18nProvider';

/** The marketing choice for one store: saved at once, and only for that store. */
export function ConsentToggle({
  slug,
  storeName,
  initial,
}: {
  slug: string;
  storeName: string;
  initial: boolean;
}) {
  const t = useT();
  const [checked, setChecked] = useState(initial);
  const [error, setError] = useState<string | null>(null);

  async function change(value: boolean) {
    setError(null);
    setChecked(value);
    const response = await fetch(
      `/api/bff/account/stores/${encodeURIComponent(slug)}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ marketingConsent: value }),
      },
    ).catch(() => null);
    if (!response?.ok) {
      setChecked(!value);
      setError(t('account.consentFailed'));
    }
  }

  return (
    <div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => void change(e.target.checked)}
        />
        {t('account.consent', { name: storeName })}
      </label>
      {error && (
        <p role="alert" className="text-sm text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}

/** Whether the stores may pick products for this person; turning it off also deletes the views kept so far. */
export function PersonalizeToggle({ initial }: { initial: boolean }) {
  const t = useT();
  const [checked, setChecked] = useState(initial);
  const [error, setError] = useState<string | null>(null);

  async function change(value: boolean) {
    setError(null);
    setChecked(value);
    const response = await fetch('/api/bff/account/preferences', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ personalize: value }),
    }).catch(() => null);
    if (!response?.ok) {
      setChecked(!value);
      setError(t('account.personalizeFailed'));
    }
  }

  return (
    <div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => void change(e.target.checked)}
        />
        {t('account.personalizeLabel')}
      </label>
      {error && (
        <p role="alert" className="text-sm text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}

export function DeleteAccountButton() {
  const router = useRouter();
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    if (
      !window.confirm(t('account.deleteConfirm'))
    ) {
      return;
    }
    setBusy(true);
    setError(null);
    const response = await fetch('/api/session/delete-account', {
      method: 'POST',
    }).catch(() => null);
    if (!response?.ok) {
      setError(t('account.deleteFailed'));
      setBusy(false);
      return;
    }
    router.replace('/');
    router.refresh();
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => void remove()}
        disabled={busy}
        className="rounded border border-red-500 px-3 py-1 text-sm text-red-400 hover:bg-red-950 disabled:opacity-60"
      >
        {busy ? t('account.deleting') : t('account.deleteTitle')}
      </button>
      {error && (
        <p role="alert" className="text-sm text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}
