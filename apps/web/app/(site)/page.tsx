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
    <main className="orbit-font flex-1">
      <section className="orbit-aurora px-4 pb-20 pt-20 text-center">
        <div className="orbit-reveal mx-auto max-w-3xl space-y-7">
          <h1 className="text-4xl font-bold tracking-tight md:text-6xl">
            <span className="orbit-gradient-text">{t('home.hero')}</span>
          </h1>
          <p className="mx-auto max-w-2xl text-lg text-gray-400">
            {t('home.heroText')}
          </p>
          <div className="flex flex-wrap items-start justify-center gap-3">
            <Link href="/sell" className="orbit-btn orbit-btn-primary">
              {t('sell.title')}
            </Link>
            <TryDemoButton />
          </div>
          <p className="mx-auto max-w-xl text-sm text-gray-500">
            {t('home.demoNote')}
          </p>
        </div>

        <div
          aria-hidden
          className="orbit-card orbit-reveal mx-auto mt-14 max-w-3xl p-4 text-left"
          style={{ animationDelay: '0.2s' }}
        >
          <div className="mb-4 flex gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-red-400/70" />
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400/70" />
            <span className="h-2.5 w-2.5 rounded-full bg-green-400/70" />
          </div>
          <div className="grid gap-4 md:grid-cols-[2fr_1fr]">
            <div className="space-y-3">
              <div className="h-3 w-1/3 rounded bg-gray-700" />
              <div className="flex h-32 items-end gap-2">
                {[40, 65, 50, 85, 60, 95, 75].map((h, i) => (
                  <div
                    key={i}
                    className="flex-1 rounded-t"
                    style={{
                      height: `${h}%`,
                      backgroundImage:
                        'linear-gradient(180deg, var(--orbit-from), var(--orbit-to))',
                      opacity: 0.55 + h / 250,
                    }}
                  />
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <div className="ml-auto h-7 w-3/4 rounded-xl rounded-br-sm bg-gray-700" />
              <div
                className="h-12 w-5/6 rounded-xl rounded-bl-sm"
                style={{
                  backgroundImage:
                    'linear-gradient(90deg, var(--orbit-from), var(--orbit-to))',
                  opacity: 0.85,
                }}
              />
              <div className="ml-auto h-7 w-2/3 rounded-xl rounded-br-sm bg-gray-700" />
            </div>
          </div>
        </div>
      </section>

      <section
        aria-label={t('home.howItWorks')}
        className="mx-auto grid max-w-5xl gap-5 px-4 py-16 md:grid-cols-3"
      >
        {STEPS.map((step, index) => (
          <div key={step.title} className="orbit-card space-y-3 p-6">
            <span
              aria-hidden
              className="orbit-btn-primary flex h-10 w-10 items-center justify-center rounded-xl text-base font-bold"
            >
              {index + 1}
            </span>
            <p className="text-xs font-medium uppercase tracking-wider text-gray-400">
              {t('home.step', { number: index + 1 })}
            </p>
            <h2 className="text-lg font-semibold">{t(step.title)}</h2>
            <p className="text-sm text-gray-400">{t(step.text)}</p>
          </div>
        ))}
      </section>

      <footer className="border-t border-gray-800 px-4 py-8 text-center text-sm text-gray-500">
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
