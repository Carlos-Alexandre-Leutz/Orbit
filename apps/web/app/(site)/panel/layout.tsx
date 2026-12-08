import Link from 'next/link';
import { SellerChat } from '@/components/SellerChat';
import { StoreOnboarding } from '@/components/StoreOnboarding';
import { requireSeller } from '@/lib/guard';
import type { MessageKey } from '@/lib/i18n/catalog';
import { getT } from '@/lib/i18n/server';

const LINKS: { href: string; label: MessageKey }[] = [
  { href: '/panel', label: 'panel.nav.overview' },
  { href: '/panel/products', label: 'panel.nav.products' },
  { href: '/panel/categories', label: 'panel.nav.categories' },
  { href: '/panel/import', label: 'panel.nav.import' },
  { href: '/panel/orders', label: 'panel.nav.orders' },
  { href: '/panel/sales', label: 'panel.nav.sales' },
  { href: '/panel/stock', label: 'panel.nav.stock' },
  { href: '/panel/customers', label: 'panel.nav.customers' },
  { href: '/panel/shipping', label: 'panel.nav.shipping' },
  { href: '/panel/featured', label: 'panel.nav.featured' },
  { href: '/panel/highlights', label: 'panel.nav.highlights' },
  { href: '/panel/payments', label: 'panel.nav.payments' },
  { href: '/panel/billing', label: 'panel.nav.billing' },
  { href: '/panel/settings', label: 'panel.nav.settings' },
];

/** The seller panel: everything behind it is about the store of the logged-in seller. */
export default async function PanelLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const [user, t] = await Promise.all([requireSeller('/panel'), getT()]);
  // A new account has no store yet: the first step is to name it, which gives it its link.
  if (!user.store) {
    const origin = (process.env.APP_URL ?? 'http://localhost:3000').replace(
      /\/$/,
      '',
    );
    return (
      <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-4 py-12">
        <div className="space-y-2">
          <h1 className="text-2xl font-bold">
            {user.name
              ? t('panel.welcomeName', { name: user.name })
              : t('panel.welcome')}
          </h1>
          <p className="text-gray-400">
            {t('panel.setupIntro')}
          </p>
        </div>
        <StoreOnboarding origin={origin} />
      </main>
    );
  }
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 px-4 py-6 md:flex-row md:flex-wrap">
      {user.isAnonymous && (
        <p
          role="status"
          className="w-full rounded border border-amber-600 bg-amber-950 px-3 py-2 text-sm text-amber-200"
        >
          {t('panel.demoNotice')}{' '}
          <Link href="/sell" className="underline">
            {t('panel.createReal')}
          </Link>
          .
        </p>
      )}
      <aside className="md:w-52 md:shrink-0">
        <p className="mb-3 text-sm text-gray-400">
          {user.store?.name ?? t('panel.yourStore')}
        </p>
        <nav
          aria-label={t('panel.nav.label')}
          className="flex flex-wrap gap-3 md:flex-col md:gap-1"
        >
          {LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="rounded px-2 py-1 text-sm hover:bg-gray-800"
            >
              {t(link.label)}
            </Link>
          ))}
          {user.store && (
            <Link
              href={`/${user.store.slug}`}
              className="rounded px-2 py-1 text-sm text-blue-400 hover:bg-gray-800"
            >
              {t('panel.nav.viewStore')}
            </Link>
          )}
        </nav>
      </aside>
      <div className="min-w-0 flex-1">{children}</div>
      <SellerChat />
    </div>
  );
}
