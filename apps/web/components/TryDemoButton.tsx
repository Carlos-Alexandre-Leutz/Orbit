'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

/** What the visitor reads while the demo store is made: it takes a few seconds, and this says why. */
const STEPS = [
  'Creating your store…',
  'Setting up your shop window…',
  'Stocking the shelves with products…',
  'Organizing categories and prices…',
  'Adding a few sales to your history…',
  'Building your e-commerce site…',
  'Training your sales assistant…',
  'Putting the finishing touches…',
];

const STEP_MS = 2200;
/** A new store is shown for at least this long, so the steps are read instead of flashing by. */
const MIN_MS = 6000;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function BuildingScreen() {
  const [step, setStep] = useState(0);

  useEffect(() => {
    const timer = setInterval(
      () => setStep((s) => Math.min(s + 1, STEPS.length - 1)),
      STEP_MS,
    );
    return () => clearInterval(timer);
  }, []);

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-8 overflow-hidden bg-gray-950 px-6 text-center"
    >
      <div
        aria-hidden
        className="absolute -left-24 top-1/4 h-80 w-80 rounded-full bg-blue-600/30 blur-3xl"
        style={{ animation: 'demo-float 7s ease-in-out infinite' }}
      />
      <div
        aria-hidden
        className="absolute -right-24 bottom-1/4 h-80 w-80 rounded-full bg-purple-600/30 blur-3xl"
        style={{ animation: 'demo-float 9s ease-in-out infinite reverse' }}
      />
      <div
        aria-hidden
        className="relative h-14 w-14 animate-spin rounded-full border-4 border-gray-700 border-t-blue-400"
      />
      <p
        key={step}
        className="relative max-w-md text-2xl font-semibold text-white"
        style={{ animation: 'demo-fade-in 0.5s ease-out both' }}
      >
        {STEPS[step]}
      </p>
      <div className="relative h-1.5 w-64 overflow-hidden rounded bg-gray-800">
        <div
          className="h-full rounded bg-blue-400"
          style={{
            animation: `demo-progress ${MIN_MS + 2000}ms ease-out forwards`,
          }}
        />
      </div>
      <p className="relative text-sm text-gray-400">
        This only takes a moment. You will land on your store&apos;s home page.
      </p>
    </div>
  );
}

/** "Try without signing up": starts a demo store (or returns to the one already started) and opens its site. */
export function TryDemoButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [building, setBuilding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    setBusy(true);
    setBuilding(true);
    setError(null);
    const startedAt = Date.now();
    try {
      const response = await fetch('/api/session/demo', { method: 'POST' });
      const data = (await response.json().catch(() => null)) as {
        message?: string | string[];
        store?: { slug: string };
        reused?: boolean;
      } | null;
      if (!response.ok || !data?.store) {
        const message = Array.isArray(data?.message)
          ? data.message.join(', ')
          : data?.message;
        setError(message ?? 'The demo could not be started. Please try again.');
        setBusy(false);
        setBuilding(false);
        return;
      }
      if (!data.reused) {
        await wait(Math.max(0, MIN_MS - (Date.now() - startedAt)));
      }
      router.replace(`/${data.store.slug}`);
      router.refresh();
    } catch {
      setError('The server is not reachable. Please try again.');
      setBusy(false);
      setBuilding(false);
    }
  }

  return (
    <div className="space-y-2">
      {building && <BuildingScreen />}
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
