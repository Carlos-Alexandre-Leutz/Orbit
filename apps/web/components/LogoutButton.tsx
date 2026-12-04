'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useT } from './I18nProvider';

/** `to` is where the visitor lands after signing out; the login page by default. */
export function LogoutButton({ to = '/login' }: { to?: string }) {
  const router = useRouter();
  const t = useT();
  const [busy, setBusy] = useState(false);

  async function logout() {
    setBusy(true);
    await fetch('/api/session/logout', { method: 'POST' }).catch(
      () => undefined,
    );
    router.replace(to);
    router.refresh();
  }

  return (
    <button
      type="button"
      onClick={logout}
      disabled={busy}
      className="rounded border border-gray-500 px-3 py-1 text-sm hover:bg-gray-800 disabled:opacity-60"
    >
      {busy ? t('auth.signingOut') : t('auth.signOut')}
    </button>
  );
}
