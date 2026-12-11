'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useT } from '@/components/I18nProvider';

export default function ForgotPasswordPage() {
  const t = useT();
  const [email, setEmail] = useState('');
  const [isSent, setIsSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleResetRequest = async (e: React.FormEvent) => {
    e.preventDefault();

    setBusy(true);
    setError(null);
    try {
      const response = await fetch('/api/session/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
        headers: { 'Content-Type': 'application/json' },
      });
      if (response.ok) {
        setIsSent(true);
      } else {
        const data = (await response.json().catch(() => null)) as {
          message?: string;
        } | null;
        setError(
          data?.message ?? t('forgot.failed'),
        );
      }
    } catch {
      setError(t('common.error.unreachable'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-24">
      <div className="w-full max-w-md p-8 space-y-6 bg-black rounded shadow-md">
        <h1 className="text-2xl font-bold text-center">{t('forgot.title')}</h1>

        {!isSent ? (
          <form onSubmit={handleResetRequest} className="space-y-4">
            <p className="text-sm text-gray-600">
              {t('forgot.intro')}
            </p>
            <input
              type="email"
              placeholder={t('forgot.placeholder')}
              aria-label={t('forgot.placeholder')}
              className="w-full p-2 border border-gray-300 rounded"
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            {error && (
              <p role="alert" className="text-sm text-red-500">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={busy}
              className="w-full p-2 bg-blue-600 text-white rounded hover:bg-blue-700"
            >
              {busy ? t('forgot.sending') : t('forgot.send')}
            </button>
          </form>
        ) : (
          <div className="text-center space-y-4">
            <div className="p-4 bg-green-100 text-green-700 rounded">
              {t('forgot.sent', { email })}
            </div>
          </div>
        )}

        <div className="text-center mt-4">
          <Link href="/login" className="text-sm text-blue-500 hover:underline">
            {t('forgot.back')}
          </Link>
        </div>
      </div>
    </main>
  );
}
