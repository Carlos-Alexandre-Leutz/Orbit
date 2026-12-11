import Link from 'next/link';
import { getT } from '@/lib/i18n/server';
import { supportEmail } from '@/lib/legal';

export interface LegalSection {
  title: string;
  /** Paragraphs; a string starting with "- " is a list item. */
  body: string[];
}

/** A page of plain legal text: the title, the date, numbered sections and the contact line. */
export async function LegalPage({
  title,
  updated,
  intro,
  sections,
}: {
  title: string;
  updated: string;
  intro: string;
  sections: LegalSection[];
}) {
  const t = await getT();
  const contact = supportEmail();
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-4 py-10">
      <div className="space-y-2">
        <h1 className="text-3xl font-bold">{title}</h1>
        <p className="text-sm text-gray-400">{t('legal.updated', { date: updated })}</p>
        <p className="text-gray-300">{intro}</p>
      </div>
      {sections.map((section, index) => (
        <section key={section.title} className="space-y-2">
          <h2 className="text-lg font-semibold">
            {index + 1}. {section.title}
          </h2>
          {section.body.map((text) =>
            text.startsWith('- ') ? (
              <p key={text} className="ml-4 text-sm text-gray-300">
                • {text.slice(2)}
              </p>
            ) : (
              <p key={text} className="text-sm text-gray-300">
                {text}
              </p>
            ),
          )}
        </section>
      ))}
      <p className="text-sm text-gray-300">
        {t('legal.questions')}{' '}
        {contact ? (
          <a href={`mailto:${contact}`} className="text-blue-400 underline">
            {contact}
          </a>
        ) : (
          t('legal.useContact')
        )}
      </p>
      <p className="text-sm">
        <Link href="/terms" className="text-blue-400 hover:underline">
          {t('legal.terms')}
        </Link>
        {' · '}
        <Link href="/privacy" className="text-blue-400 hover:underline">
          {t('legal.privacy')}
        </Link>
      </p>
    </main>
  );
}
