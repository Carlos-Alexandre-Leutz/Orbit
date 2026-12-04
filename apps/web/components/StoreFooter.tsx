import Link from 'next/link';
import { formatPrice } from '@/lib/catalog';
import { getT } from '@/lib/i18n/server';
import { announcementFor } from '@/lib/shipping';
import type { Store } from '@/lib/stores';

export async function StoreFooter({ store }: { store: Store }) {
  const t = await getT();
  const base = `/${store.slug}`;
  const offer = announcementFor(store, formatPrice, t);
  return (
    <footer className="mt-10 border-t border-gray-700 bg-gray-900">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-8 text-sm sm:grid-cols-2 md:grid-cols-4">
        <div className="space-y-2">
          <p className="text-base font-bold">{store.name}</p>
          {(store.tagline || store.description) && (
            <p className="text-gray-400">
              {store.tagline || store.description}
            </p>
          )}
        </div>
        <div className="space-y-2">
          <p className="font-semibold">{t('footer.customerService')}</p>
          {store.contactEmail && (
            <p>
              <a
                href={`mailto:${store.contactEmail}`}
                className="hover:underline"
              >
                {store.contactEmail}
              </a>
            </p>
          )}
          {store.contactPhone && <p>{store.contactPhone}</p>}
          {!store.contactEmail && !store.contactPhone && (
            <p className="text-gray-400">{t('footer.contactSoon')}</p>
          )}
        </div>
        <div className="space-y-2">
          <p className="font-semibold">{t('footer.myShopping')}</p>
          <ul className="space-y-1 text-gray-400">
            <li>
              <Link href={`${base}/cart`} className="hover:underline">
                {t('menu.cart')}
              </Link>
            </li>
            <li>
              <Link href={`${base}/orders`} className="hover:underline">
                {t('header.myOrders')}
              </Link>
            </li>
            <li>
              <Link href="/account" className="hover:underline">
                {t('menu.myAccount')}
              </Link>
            </li>
          </ul>
        </div>
        <div className="space-y-2">
          <p className="font-semibold">{t('footer.deliveryPayment')}</p>
          {offer && <p className="text-gray-400">{offer}</p>}
          {store.pickupEnabled && (
            <p className="text-gray-400">{t('footer.pickupAvailable')}</p>
          )}
          <p className="text-gray-400">{t('footer.cardTest')}</p>
        </div>
      </div>
      <p className="border-t border-gray-700 px-4 py-3 text-center text-xs text-gray-400">
        {store.name} · {t('footer.poweredBy')}{' '}
        <Link href="/" className="underline">
          Orbit
        </Link>
        . {t('footer.simulatedPayments')} ·{' '}
        <Link href="/terms" className="underline">
          {t('footer.terms')}
        </Link>{' '}
        ·{' '}
        <Link href="/privacy" className="underline">
          {t('footer.privacy')}
        </Link>
      </p>
    </footer>
  );
}
