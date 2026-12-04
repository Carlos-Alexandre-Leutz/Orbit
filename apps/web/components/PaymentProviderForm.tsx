'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useT } from './I18nProvider';

const PROVIDERS = {
  stripe: {
    label: 'Stripe',
    secret: 'provider.stripe.secret',
    publicKey: 'provider.stripe.publicKey',
    steps: [
      'provider.stripe.step1',
      'provider.stripe.step2',
      'provider.stripe.step3',
    ],
  },
  mercadopago: {
    label: 'Mercado Pago',
    secret: 'provider.mercadopago.secret',
    publicKey: 'provider.mercadopago.publicKey',
    steps: [
      'provider.mercadopago.step1',
      'provider.mercadopago.step2',
      'provider.mercadopago.step3',
    ],
  },
} as const;

type ProviderId = keyof typeof PROVIDERS;

/**
 * Where a seller connects their own payment provider (ADR-008): the money of their sales goes to their
 * account and the provider's fees are theirs. The secrets are sent once and never shown again.
 */
export function PaymentProviderForm({
  connected,
  webhookBase,
}: {
  connected: { provider: string; publicKey: string } | null;
  webhookBase: string;
}) {
  const router = useRouter();
  const t = useT();
  const [provider, setProvider] = useState<ProviderId>('stripe');
  const [values, setValues] = useState({
    secretKey: '',
    publicKey: '',
    webhookSecret: '',
  });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(
    null,
  );
  const info = PROVIDERS[provider];
  const set = (key: keyof typeof values) => (value: string) =>
    setValues((old) => ({ ...old, [key]: value }));

  async function send(method: 'PUT' | 'DELETE') {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch('/api/bff/stores/mine/payments', {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: method === 'PUT' ? JSON.stringify({ provider, ...values }) : null,
      });
      if (response.ok) {
        setValues({ secretKey: '', publicKey: '', webhookSecret: '' });
        setMessage({
          ok: true,
          text:
            method === 'PUT'
              ? t('provider.connectedOk')
              : t('provider.disconnectedOk'),
        });
        router.refresh();
      } else {
        const data = (await response.json().catch(() => null)) as {
          message?: string | string[];
        } | null;
        const text = Array.isArray(data?.message)
          ? data.message.join(', ')
          : data?.message;
        setMessage({
          ok: false,
          text: text ?? t('common.error.generic'),
        });
      }
    } catch {
      setMessage({ ok: false, text: t('common.error.unreachable') });
    }
    setBusy(false);
  }

  const field = 'w-full rounded border border-gray-500 bg-transparent p-2';
  const name =
    connected && connected.provider in PROVIDERS
      ? PROVIDERS[connected.provider as ProviderId].label
      : connected?.provider;
  return (
    <div className="space-y-4">
      {connected && (
        <div className="space-y-2 rounded-lg border border-green-800 p-4">
          <p className="font-medium text-green-300">{t('provider.connected', { name: name ?? '' })}</p>
          <p className="break-all text-sm text-gray-400">
            {t('provider.publicKey', { key: connected.publicKey })}
          </p>
          <p className="text-sm text-gray-400">
            {t('provider.info', { name: name ?? '' })}
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => void send('DELETE')}
            className="text-sm text-red-400 hover:underline disabled:opacity-60"
          >
            {t('provider.disconnect')}
          </button>
        </div>
      )}
      <form
        autoComplete="off"
        onSubmit={(event) => {
          event.preventDefault();
          void send('PUT');
        }}
        className="max-w-2xl space-y-4"
      >
        <h2 className="text-lg font-semibold">
          {connected ? t('provider.replace') : t('provider.connect')}
        </h2>
        <label className="block space-y-1 text-sm">
          {t('provider.label')}
          <select
            className={field}
            value={provider}
            onChange={(e) => setProvider(e.target.value as ProviderId)}
          >
            {Object.entries(PROVIDERS).map(([id, item]) => (
              <option key={id} value={id}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <ol className="list-decimal space-y-1 pl-5 text-sm text-gray-400">
          {info.steps.map((step) => (
            <li key={step}>{t(step)}</li>
          ))}
        </ol>
        <p className="break-all rounded bg-gray-900 p-2 text-sm">
          {t('provider.webhookAddress')} <code>{webhookBase}</code>
        </p>
        <label className="block space-y-1 text-sm">
          {t(info.publicKey)}
          <input
            className={field}
            name="payment-public-key"
            value={values.publicKey}
            onChange={(e) => set('publicKey')(e.target.value)}
            autoComplete="off"
            spellCheck={false}
            required
          />
        </label>
        <label className="block space-y-1 text-sm">
          {t(info.secret)}
          <input
            type="password"
            className={field}
            name="payment-secret-key"
            value={values.secretKey}
            onChange={(e) => set('secretKey')(e.target.value)}
            autoComplete="new-password"
            required
          />
        </label>
        <label className="block space-y-1 text-sm">
          {t('provider.webhookSecret')}
          <input
            type="password"
            className={field}
            name="payment-webhook-secret"
            value={values.webhookSecret}
            onChange={(e) => set('webhookSecret')(e.target.value)}
            autoComplete="new-password"
            required
          />
        </label>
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
        <button
          type="submit"
          disabled={busy}
          className="rounded bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
        >
          {busy ? t('form.saving') : t('provider.submit')}
        </button>
      </form>
    </div>
  );
}
