import Link from 'next/link';
import type { CSSProperties } from 'react';
import { BackToTop } from '@/components/BackToTop';
import { SiteHeader } from '@/components/SiteHeader';
import { StoreChat } from '@/components/StoreChat';
import { StoreHeader } from '@/components/StoreHeader';
import { StoreFooter } from '@/components/StoreFooter';
import { getCurrentUser } from '@/lib/auth';
import { getT, getTheme } from '@/lib/i18n/server';
import { onColor, safeColor } from '@/lib/images';
import { getStore } from '@/lib/stores';
import { templateOf } from '@/lib/templates';

/**
 * The header of a store's pages. It lives in this layout, not in the root one, because a layout is kept
 * between page changes: here it is made again when the store in the address changes, so the menu never
 * shows the previous store. The store's main color is set here as a CSS variable for everything under it.
 */
// The theme of a store is set on its own wrapper below.
export default async function StoreLayout({
  children,
  params,
}: Readonly<{
  children: React.ReactNode;
  params: Promise<{ store: string }>;
}>) {
  const { store: slug } = await params;
  const store = await getStore(slug);
  const color = safeColor(store?.primaryColor);
  const style = {
    '--store-color': color,
    '--store-on-color': onColor(color),
  } as CSSProperties;
  const [user, t, theme] = await Promise.all([
    getCurrentUser(),
    getT(),
    getTheme('store'),
  ]);
  const isOwner = user?.role === 'SELLER' && user.store?.slug === slug;
  const draft = store?.published === false;
  const suspended = store?.suspended === true && user?.role !== 'ADMIN';
  return (
    <div
      className="store-theme flex flex-1 flex-col bg-background text-foreground"
      data-theme={theme}
      data-template={templateOf(store?.template)}
      style={style}
    >
      {store ? <StoreHeader store={store} /> : <SiteHeader storeSlug={slug} />}
      {store && draft && isOwner && (
        <p className="bg-amber-900/40 px-4 py-2 text-center text-sm text-amber-200">
          {t('store.draftNotice')}{' '}
          <Link href="/panel" className="underline">
            {t('store.publishInPanel')}
          </Link>
        </p>
      )}
      {store && suspended ? (
        <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-3 px-4 py-16 text-center">
          <h1 className="text-2xl font-bold">
            {t('store.unavailable', { name: store.name })}
          </h1>
          <p className="text-gray-400">
            {isOwner ? t('store.suspendedOwner') : t('store.closedForNow')}
          </p>
        </main>
      ) : store && draft && !isOwner ? (
        <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-3 px-4 py-16 text-center">
          <h1 className="text-2xl font-bold">
            {t('store.notOpenYet', { name: store.name })}
          </h1>
          <p className="text-gray-400">{t('store.beingSetUp')}</p>
          <Link
            href={`/login?next=${encodeURIComponent(`/${slug}`)}`}
            className="text-sm text-blue-400 hover:underline"
          >
            {t('store.ownerSignIn')}
          </Link>
        </main>
      ) : (
        <>
          {children}
          {store && <StoreFooter store={store} />}
          {store && !draft && <StoreChat slug={slug} name={store.name} />}
          <BackToTop />
        </>
      )}
    </div>
  );
}
