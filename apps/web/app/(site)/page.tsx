import Link from 'next/link';
import { redirect } from 'next/navigation';
import { TryDemoButton } from '@/components/TryDemoButton';
import { getCurrentUser } from '@/lib/auth';
import { getT } from '@/lib/i18n/server';
import type { MessageKey } from '@/lib/i18n/catalog';

export async function generateMetadata() {
  return { title: (await getT())('meta.orbit-create-your-online-store') };
}

const STEPS: { title: MessageKey; text: MessageKey }[] = [
  { title: 'home.step1.title', text: 'home.step1.text' },
  { title: 'home.step2.title', text: 'home.step2.text' },
  { title: 'home.step3.title', text: 'home.step3.text' },
];

/**
 * The home of Orbit: it sells the product to sellers and lists no store; a store is only reached by its link.
 * Whoever already has a store has nothing to buy here, so they land in the panel of their store.
 */
export default async function HomePage() {
  const [user, t] = await Promise.all([getCurrentUser(), getT()]);
  if (user?.role === 'SELLER' && user.store) redirect('/panel');
  return (
    <main className="flex-1">
      <section className="border-b border-gray-800 px-4 py-16 text-center">
        <div className="mx-auto max-w-3xl space-y-6">
          <h1 className="text-4xl font-bold md:text-5xl">
            {t('home.hero')}
          </h1>
          <p className="text-lg text-gray-400">
            {t('home.heroText')}
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Link
              href="/sell"
              className="rounded bg-blue-600 px-6 py-3 font-semibold text-white hover:bg-blue-700"
            >
              {t('sell.title')}
            </Link>
            <TryDemoButton />
          </div>
          <p className="text-sm text-gray-500">
            {t('home.demoNote')}
          </p>
        </div>
      </section>

      <section
        aria-label={t('home.howItWorks')}
        className="mx-auto grid max-w-5xl gap-4 px-4 py-12 md:grid-cols-3"
      >
        {STEPS.map((step, index) => (
          <div
            key={step.title}
            className="space-y-2 rounded-lg border border-gray-700 p-5"
          >
            <p className="text-sm text-gray-400">
              {t('home.step', { number: index + 1 })}
            </p>
            <h2 className="text-lg font-semibold">{t(step.title)}</h2>
            <p className="text-sm text-gray-400">{t(step.text)}</p>
          </div>
        ))}
      </section>

      <footer className="border-t border-gray-800 px-4 py-6 text-center text-sm text-gray-500">
        <Link href="/terms" className="underline">
          {t('legal.terms')}
        </Link>
        {' · '}
        <Link href="/privacy" className="underline">
          {t('legal.privacy')}
        </Link>
        <br />
        {t('home.portfolio')}
      </footer>
    </main>
  );
}
