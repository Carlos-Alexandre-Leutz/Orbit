import Link from 'next/link';
import { getCurrentUser } from '@/lib/auth';
import { getCart } from '@/lib/cart';
import { imageSrc } from '@/lib/images';
import { getT, getTheme } from '@/lib/i18n/server';
import { menuFor } from '@/lib/menu';
import { getStore } from '@/lib/stores';
import { LogoutButton } from './LogoutButton';
import { PreferencesControls } from './PreferencesControls';

/** `storeSlug` is the store whose page this is, when it is a store page; the menu follows it. */
export async function SiteHeader({ storeSlug }: { storeSlug?: string }) {
  const [user, t, theme] = await Promise.all([
    getCurrentUser(),
    getT(),
    getTheme(storeSlug ? 'store' : 'site'),
  ]);
  const store = storeSlug ? await getStore(storeSlug) : null;
  const cart =
    (user?.role === 'CUSTOMER' || user?.role === 'SELLER') && store
      ? await getCart(store.slug)
      : null;
  return (
    <header
      className={
        store ? 'border-b border-gray-700' : 'orbit-header orbit-font'
      }
    >
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-6">
          {store ? (
            <Link
              href={`/${store.slug}`}
              className="flex items-center gap-2 text-lg font-bold"
            >
              {store.logoImageId && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={imageSrc(store.logoImageId)}
                  alt=""
                  className="h-8 w-8 rounded object-cover"
                />
              )}
              {store.name}
            </Link>
          ) : (
            <Link href="/" className="flex items-center gap-2 text-lg font-bold">
              <span aria-hidden className="orbit-logo-mark" />
              Orbit
            </Link>
          )}
          <nav aria-label={t('menu.main')} className="flex gap-4 text-sm">
            {menuFor(user?.role, {
              store,
              cartCount: cart?.itemCount ?? 0,
              ownStore: user?.store,
            }, t).map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="hover:underline"
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <PreferencesControls
            initialTheme={theme}
            area={storeSlug ? 'store' : 'site'}
          />
          {user ? (
            <>
              <span>
                {user.name || user.email}
                {/* One Orbit account shops and sells, so only the staff account is marked. */}
              </span>
              <LogoutButton />
            </>
          ) : (
            <>
              <Link
                href={store ? `/${store.slug}/login` : '/login'}
                className="hover:underline"
              >
                {t('auth.signIn')}
              </Link>
              <Link
                href={store ? `/${store.slug}/register` : '/sell'}
                className={
                  store
                    ? 'rounded bg-blue-600 px-3 py-1 text-white hover:bg-blue-700'
                    : 'orbit-btn orbit-btn-primary !px-4 !py-1.5'
                }
              >
                {store ? t('auth.signUp') : t('auth.createAccount')}
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
