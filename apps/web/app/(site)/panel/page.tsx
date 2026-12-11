import Link from 'next/link';
import { PublishButton } from '@/components/PanelControls';
import { formatPrice } from '@/lib/catalog';
import { getOwnStore, getSummary } from '@/lib/panel';
import { getT } from '@/lib/i18n/server';
import type { MessageKey } from '@/lib/i18n/catalog';

export async function generateMetadata() {
  return { title: (await getT())('meta.seller-panel-orbit') };
}

function Card({
  label,
  value,
  href,
}: {
  label: string;
  value: string | number;
  href?: string;
}) {
  const body = (
    <div className="rounded border border-gray-700 p-4">
      <p className="text-2xl font-bold">{value}</p>
      <p className="text-sm text-gray-400">{label}</p>
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

export default async function PanelPage() {
  const [store, summary, t] = await Promise.all([
    getOwnStore(),
    getSummary(),
    getT(),
  ]);
  if (!store || !summary) {
    return (
      <p role="alert" className="text-red-400">
        {t('panel.loadError')}
      </p>
    );
  }
  const base = process.env.APP_URL?.replace(/\/$/, '') ?? '';
  const link = `${base}/${store.slug}`;
  const open = summary.orders.PAID ?? 0;
  const shippingSet =
    store.shippingFlatCents > 0 ||
    store.pickupEnabled ||
    store.freeShippingOverCents !== null;
  const steps: { done: boolean; text: MessageKey; href: string }[] = [
    {
      done: store.description.trim().length > 0,
      text: 'panel.step.describe',
      href: '/panel/settings',
    },
    {
      done: store.published,
      text: 'panel.step.billing',
      href: '/panel/billing',
    },
    {
      done: store.paymentConnected,
      text: 'panel.step.payments',
      href: '/panel/payments',
    },
    {
      done: (store.bannerImageIds ?? []).length > 0,
      text: 'panel.step.banner',
      href: '/panel/settings',
    },
    {
      done: summary.categories > 0,
      text: 'panel.step.categories',
      href: '/panel/categories',
    },
    {
      done: summary.products > 0,
      text: 'panel.step.product',
      href: '/panel/products/new',
    },
    {
      done: shippingSet,
      text: 'panel.step.shipping',
      href: '/panel/shipping',
    },
    {
      done: store.published,
      text: 'panel.step.publish',
      href: '/panel',
    },
  ];

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-bold">{store.name}</h1>

      <p className="rounded bg-amber-900/40 p-3 text-sm text-amber-200">
        {t('panel.testMode')}
      </p>

      <section
        aria-label={t('panel.status.label')}
        className={`space-y-3 rounded-lg border p-4 ${store.published ? 'border-green-700' : 'border-amber-600'}`}
      >
        <h2 className="text-lg font-semibold">
          {store.published
            ? t('panel.status.live')
            : t('panel.status.draft')}
        </h2>
        <p className="text-sm text-gray-400">
          {store.published ? (
            <>
              {t('panel.status.liveAt')}{' '}
              <Link
                href={`/${store.slug}`}
                className="font-mono text-blue-400 hover:underline"
              >
                {link}
              </Link>
              .
            </>
          ) : (
            <>
              {t('panel.status.draftAt')}{' '}
              <Link
                href={`/${store.slug}`}
                className="font-mono text-blue-400 hover:underline"
              >
                {link}
              </Link>
              . {t('panel.status.draftHint')}
            </>
          )}
        </p>
        <PublishButton published={store.published} />
        <ul className="space-y-1 pt-2 text-sm">
          {steps.map((step) => (
            <li key={step.text}>
              <span aria-hidden="true">{step.done ? '✓' : '○'}</span>{' '}
              <Link href={step.href} className="text-blue-400 hover:underline">
                {t(step.text)}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Card label={t('panel.card.paidToShip')} value={open} href="/panel/orders" />
        <Card label={t('panel.card.sales')} value={formatPrice(summary.revenueCents)} />
        <Card
          label={t('panel.card.activeProducts')}
          value={summary.products}
          href="/panel/products"
        />
        <Card
          label={t('panel.card.lowStock', { limit: summary.lowStockLimit })}
          value={summary.lowStock}
          href="/panel/products"
        />
        <Card
          label={t('panel.card.customers')}
          value={summary.customers}
          href="/panel/customers"
        />
      </section>
    </div>
  );
}
