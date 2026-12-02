'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

/** "Try without signing up": starts a demo store and goes to its panel. */
export function TryDemoButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch('/api/session/demo', { method: 'POST' });
      const data = (await response.json().catch(() => null)) as {
        message?: string | string[];
      } | null;
      if (!response.ok) {
        const message = Array.isArray(data?.message)
          ? data.message.join(', ')
          : data?.message;
        setError(message ?? 'The demo could not be started. Please try again.');
        setBusy(false);
        return;
      }
      router.replace('/panel');
      router.refresh();
    } catch {
      setError('The server is not reachable. Please try again.');
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={start}
        disabled={busy}
        className="rounded border border-gray-500 px-6 py-3 font-semibold hover:bg-gray-800 disabled:opacity-50"
      >
        {busy ? 'Preparing your demo store…' : 'Try without signing up'}
      </button>
      {error && (
        <p role="alert" className="text-sm text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}
