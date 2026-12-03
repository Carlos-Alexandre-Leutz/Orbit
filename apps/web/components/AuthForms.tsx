'use client';

import { ErrorAlert } from '@/components/AlertProvider';
import { errorMessage } from '@/lib/error-messages';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { Translator } from '@/lib/i18n/translate';
import { useT } from './I18nProvider';

const field = 'w-full p-2 border border-gray-300 rounded bg-transparent';

async function send(
  t: Translator,
  path: string,
  body: object,
): Promise<string | null> {
  try {
    const response = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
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

export interface FormStore {
  slug: string;
  name: string;
}

/** The login of the platform, or of a store when `store` is given: then it sends the customer back to the store. */
export function LoginForm({
  next,
  store,
}: {
  next: string;
  store?: FormStore;
}) {
  const router = useRouter();
  const t = useT();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const failure = await send(t, '/api/session/login', {
      email,
      password,
    });
    if (failure) {
      setError(failure);
      setBusy(false);
      return;
    }
    router.replace(next);
    router.refresh();
  }

  return (
    <main className="flex flex-1 flex-col items-center justify-center p-8">
      <div className="w-full max-w-md p-8 space-y-6 bg-black rounded shadow-md">
        <h1 className="text-2xl font-bold text-center">
          {store ? t('auth.signInTo', { name: store.name }) : t('auth.signIn')}
        </h1>
        {store && (
          <p className="text-center text-sm text-gray-400">
            {t('auth.worksEverywhere')}
          </p>
        )}
        <form onSubmit={submit} className="space-y-4">
          <input
            type="email"
            placeholder={t('auth.email')}
            aria-label={t('auth.email')}
            className={field}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <input
            type="password"
            placeholder={t('auth.password')}
            aria-label={t('auth.password')}
            className={field}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <ErrorAlert error={error} />
          <button
            type="submit"
            disabled={busy}
            className="w-full p-2 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-60"
          >
            {busy ? t('auth.signingIn') : t('auth.signInButton')}
          </button>
        </form>
        <div className="flex justify-between text-sm text-blue-500 mt-4">
          {store ? (
            <Link
              href={`/${store.slug}/register?next=${encodeURIComponent(next)}`}
            >
              {t('auth.createToShop')}
            </Link>
          ) : (
            <Link href="/sell">{t('auth.createOrbit')}</Link>
          )}
          <Link href="/forgot-password">{t('auth.forgot')}</Link>
        </div>
      </div>
    </main>
  );
}

function Fields({
  values,
  set,
}: {
  values: { name: string; email: string; password: string; confirm: string };
  set: (key: 'name' | 'email' | 'password' | 'confirm', v: string) => void;
}) {
  const t = useT();
  return (
    <>
      <input
        type="text"
        placeholder={t('auth.fullName')}
        aria-label={t('auth.fullName')}
        className={field}
        value={values.name}
        onChange={(e) => set('name', e.target.value)}
        required
      />
      <input
        type="email"
        placeholder={t('auth.email')}
        aria-label={t('auth.email')}
        className={field}
        value={values.email}
        onChange={(e) => set('email', e.target.value)}
        required
      />
      <input
        type="password"
        placeholder={t('auth.passwordHint')}
        aria-label={t('auth.password')}
        className={field}
        value={values.password}
        onChange={(e) => set('password', e.target.value)}
        minLength={8}
        maxLength={72}
        required
      />
      <input
        type="password"
        placeholder={t('auth.confirmPassword')}
        aria-label={t('auth.confirmPassword')}
        className={field}
        value={values.confirm}
        onChange={(e) => set('confirm', e.target.value)}
        required
      />
    </>
  );
}

const EMPTY = { name: '', email: '', password: '', confirm: '' };

/** Sign-up inside a store: always a customer. The account works in every store. */
export function CustomerSignUpForm({
  store,
  next,
}: {
  store: FormStore;
  next: string;
}) {
  const router = useRouter();
  const t = useT();
  const [values, setValues] = useState(EMPTY);
  const [marketing, setMarketing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (values.password !== values.confirm) {
      setError(t('auth.mismatch'));
      return;
    }
    setBusy(true);
    const failure = await send(t, '/api/session/register', {
      name: values.name,
      email: values.email,
      password: values.password,
      accountType: 'CUSTOMER',
      joinStore: store.slug,
      marketingConsent: marketing,
    });
    if (failure) {
      setError(failure);
      setBusy(false);
      return;
    }
    router.replace(next);
    router.refresh();
  }

  return (
    <main className="flex flex-1 flex-col items-center justify-center p-8">
      <div className="w-full max-w-md p-8 space-y-6 bg-black rounded shadow-md">
        <h1 className="text-2xl font-bold text-center">
          {t('auth.createToShopAt', { name: store.name })}
        </h1>
        <p className="text-center text-sm text-gray-400">
          {t('auth.oneAccount')}
        </p>
        <form onSubmit={submit} className="space-y-4">
          <Fields
            values={values}
            set={(k, v) => setValues((o) => ({ ...o, [k]: v }))}
          />
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={marketing}
              onChange={(e) => setMarketing(e.target.checked)}
            />
            {t('auth.marketing', { name: store.name })}
          </label>
          {error && (
            <p role="alert" className="text-sm text-red-400">
              {error}{' '}
              {error.includes('already has an Orbit account') && (
                <Link
                  href={`/${store.slug}/login?next=${encodeURIComponent(next)}`}
                  className="underline"
                >
                  {t('auth.signInTo', { name: store.name })}
                </Link>
              )}
            </p>
          )}
          <p className="text-xs text-gray-400">
            {t('auth.agree')}{' '}
            <Link href="/terms" className="underline">
              {t('legal.terms')}
            </Link>{' '}
            {t('auth.and')}{' '}
            <Link href="/privacy" className="underline">
              {t('legal.privacy')}
            </Link>
            .
          </p>
          <button
            type="submit"
            disabled={busy}
            className="w-full p-2 bg-green-600 text-white rounded hover:bg-green-700 transition-colors disabled:opacity-60"
          >
            {busy ? t('auth.creating') : t('auth.createAccount')}
          </button>
        </form>
        <p className="text-center text-sm mt-4">
          {t('auth.haveAccount')}{' '}
          <Link
            href={`/${store.slug}/login?next=${encodeURIComponent(next)}`}
            className="text-blue-500"
          >
            {t('auth.signIn')}
          </Link>
        </p>
      </div>
    </main>
  );
}

/** Creating an Orbit account: the account is the store. The store is named afterwards, inside the panel. */
export function SellerSignUpForm() {
  const router = useRouter();
  const t = useT();
  const [values, setValues] = useState(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (values.password !== values.confirm) {
      setError(t('auth.mismatch'));
      return;
    }
    setBusy(true);
    const failure = await send(t, '/api/session/register', {
      name: values.name,
      email: values.email,
      password: values.password,
      accountType: 'SELLER',
    });
    if (failure) {
      setError(failure);
      setBusy(false);
      return;
    }
    router.replace('/panel');
    router.refresh();
  }

  return (
    <main className="flex flex-1 flex-col items-center justify-center p-8">
      <div className="w-full max-w-md p-8 space-y-6 bg-black rounded shadow-md">
        <h1 className="text-2xl font-bold text-center">
          {t('auth.sellerTitle')}
        </h1>
        <p className="text-center text-sm text-gray-400">
          {t('auth.sellerIntro')}
        </p>
        <form onSubmit={submit} className="space-y-4">
          <Fields
            values={values}
            set={(k, v) => setValues((o) => ({ ...o, [k]: v }))}
          />
          <ErrorAlert error={error} />
          <p className="text-xs text-gray-400">
            {t('auth.agree')}{' '}
            <Link href="/terms" className="underline">
              {t('legal.terms')}
            </Link>{' '}
            {t('auth.and')}{' '}
            <Link href="/privacy" className="underline">
              {t('legal.privacy')}
            </Link>
            .
          </p>
          <button
            type="submit"
            disabled={busy}
            className="w-full p-2 bg-green-600 text-white rounded hover:bg-green-700 transition-colors disabled:opacity-60"
          >
            {busy ? t('auth.creating') : t('auth.createAccount')}
          </button>
        </form>
        <p className="text-center text-sm mt-4">
          {t('auth.haveAccount')}{' '}
          <Link href="/login" className="text-blue-500">
            {t('auth.signIn')}
          </Link>
        </p>
      </div>
    </main>
  );
}
