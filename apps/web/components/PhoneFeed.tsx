'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { formatPrice, type Product } from '@/lib/catalog';
import { appendProducts, feedPageUrl, hasMore } from '@/lib/feed';
import { imageSrc } from '@/lib/images';
import { useT } from './I18nProvider';

const HINT_KEY = 'orbit-feed-hint';
/** A product counts as looked at when it stays this long on the screen. */
const LOOKED_AT_MS = 1000;

function Slide({
  product,
  index,
  signedIn,
  onAdd,
}: {
  product: Product;
  index: number;
  signedIn: boolean;
  onAdd: (product: Product) => void;
}) {
  const t = useT();
  const ref = useRef<HTMLElement>(null);
  const href = `/${product.store.slug}/products/${product.id}`;
  const soldOut = product.stock <= 0;
  const pictures = product.imageIds ?? [];

  // A signed-in shopper who stays on a product for a moment feeds the picks for them; the server ignores repeats.
  useEffect(() => {
    const element = ref.current;
    if (!element || !signedIn) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        clearTimeout(timer);
        if (entry?.isIntersecting) {
          timer = setTimeout(() => {
            void fetch(`/api/bff/products/${encodeURIComponent(product.id)}/view`, {
              method: 'POST',
            }).catch(() => undefined);
            observer.disconnect();
          }, LOOKED_AT_MS);
        }
      },
      { threshold: 0.7 },
    );
    observer.observe(element);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, [product.id, signedIn]);

  return (
    <article
      ref={ref}
      aria-label={product.name}
      className="relative h-[100dvh] snap-start snap-always overflow-hidden bg-black"
    >
      {pictures.length > 0 ? (
        <div className="flex h-full snap-x snap-mandatory overflow-x-auto">
          {pictures.map((id, n) => (
            <Link
              key={id}
              href={href}
              aria-label={t('feed.open', { name: product.name })}
              className="block h-full w-full shrink-0 snap-center"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imageSrc(id)}
                alt={n === 0 ? product.name : ''}
                loading={index < 2 && n === 0 ? 'eager' : 'lazy'}
                className="h-full w-full object-contain"
              />
            </Link>
          ))}
        </div>
      ) : (
        <Link
          href={href}
          aria-label={t('feed.open', { name: product.name })}
          className="flex h-full w-full items-center justify-center text-8xl text-gray-600"
        >
          {product.name.slice(0, 1)}
        </Link>
      )}
      {pictures.length > 1 && (
        <span className="pointer-events-none absolute right-3 top-3 rounded-full bg-black/60 px-2 py-0.5 text-xs text-white">
          {t('feed.photos', { count: pictures.length })}
        </span>
      )}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 space-y-3 bg-gradient-to-t from-black/90 via-black/60 to-transparent px-4 pb-8 pt-20 text-white">
        <div>
          <h2 className="line-clamp-2 text-lg font-semibold">{product.name}</h2>
          <p className="text-2xl font-bold">{formatPrice(product.priceCents)}</p>
        </div>
        {soldOut ? (
          <p className="text-sm uppercase tracking-wide text-gray-300">
            {t('product.soldOut')}
          </p>
        ) : (
          <div className="pointer-events-auto flex gap-3">
            <Link
              href={`/${product.store.slug}/checkout?buyNow=${encodeURIComponent(product.id)}&quantity=1`}
              className="flex-1 rounded bg-blue-600 py-3 text-center font-semibold text-white"
            >
              {t('cart.buyNow')}
            </Link>
            <button
              type="button"
              onClick={() => onAdd(product)}
              className="flex-1 rounded border border-white/70 py-3 font-semibold text-white"
            >
              {signedIn ? t('cart.add') : t('cart.signInToBuy')}
            </button>
          </div>
        )}
      </div>
    </article>
  );
}

/**
 * The product list on a phone: one product per screen, snapping as the shopper swipes up, with the next pages
 * loaded before the end. The seller's picks and the shopper's picks are already in the order the server sent.
 */
export function PhoneFeed({
  store,
  initial,
  total,
  pageSize,
  featuredFirst,
  signedIn,
}: {
  store: string;
  initial: Product[];
  total: number;
  pageSize: number;
  featuredFirst: boolean;
  signedIn: boolean;
}) {
  const t = useT();
  const [items, setItems] = useState(initial);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [hint, setHint] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const loadingRef = useRef(false);
  const more = hasMore(pages, pageSize, total);

  useEffect(() => {
    try {
      if (!localStorage.getItem(HINT_KEY)) setHint(true);
    } catch {
      // No storage (a private window): the hint simply shows every time.
      setHint(true);
    }
  }, []);

  const loadMore = useCallback(async () => {
    if (loadingRef.current || !hasMore(pages, pageSize, total)) return;
    loadingRef.current = true;
    setLoading(true);
    setFailed(false);
    try {
      const response = await fetch(
        feedPageUrl(store, pages + 1, pageSize, featuredFirst),
      );
      if (!response.ok) throw new Error('page');
      const data = (await response.json()) as { items: Product[] };
      setItems((old) => appendProducts(old, data.items));
      setPages((old) => old + 1);
    } catch {
      setFailed(true);
    }
    loadingRef.current = false;
    setLoading(false);
  }, [pages, pageSize, total, store, featuredFirst]);

  // Three products before the end, the next page is asked for, so the shopper never waits at the bottom.
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = sentinel.current;
    if (!element || !more) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) void loadMore();
      },
      { rootMargin: '0px 0px 100% 0px' },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [more, loadMore, items.length]);

  async function add(product: Product) {
    if (!signedIn) {
      window.location.href = `/login?next=${encodeURIComponent(`/${store}`)}`;
      return;
    }
    const response = await fetch(
      `/api/bff/cart/items?store=${encodeURIComponent(store)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId: product.id, quantity: 1 }),
      },
    ).catch(() => null);
    setNotice(response?.ok ? t('cart.added') : t('cart.addFailed'));
    setTimeout(() => setNotice(null), 2500);
  }

  function seen() {
    if (!hint) return;
    setHint(false);
    try {
      localStorage.setItem(HINT_KEY, '1');
    } catch {
      // Nothing to remember it with; it will show again next time.
    }
  }

  return (
    <section aria-label={t('feed.region')} className="relative">
      <div
        tabIndex={0}
        onScroll={seen}
        className="h-[100dvh] snap-y snap-mandatory overflow-y-auto overscroll-contain"
      >
        {items.map((product, index) => (
          <div key={product.id}>
            {index === Math.max(0, items.length - 3) && (
              <div ref={sentinel} aria-hidden="true" />
            )}
            <Slide
              product={product}
              index={index}
              signedIn={signedIn}
              onAdd={add}
            />
          </div>
        ))}
        {(more || failed) && (
          <div className="flex h-24 snap-start items-center justify-center bg-black">
            <button
              type="button"
              onClick={() => void loadMore()}
              disabled={loading}
              className="rounded border border-white/70 px-4 py-2 text-white disabled:opacity-60"
            >
              {loading ? t('feed.loading') : failed ? t('feed.retry') : t('feed.showMore')}
            </button>
          </div>
        )}
        {!more && !failed && (
          <p className="flex h-24 snap-start items-center justify-center bg-black text-sm text-gray-400">
            {t('feed.end')}
          </p>
        )}
      </div>
      {hint && (
        <p
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-1/2 mx-auto w-fit animate-bounce rounded-full bg-black/60 px-4 py-2 text-sm text-white motion-reduce:animate-none"
        >
          ↑ {t('feed.hint')}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="absolute inset-x-4 top-4 rounded bg-black/80 px-4 py-2 text-center text-sm text-white"
        >
          {notice}
        </p>
      )}
    </section>
  );
}
