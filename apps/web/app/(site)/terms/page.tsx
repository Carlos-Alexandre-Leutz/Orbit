import { LegalPage } from '@/components/LegalPage';
import { getT } from '@/lib/i18n/server';
import { TERMS_SECTIONS } from '@/lib/legal-content';

export async function generateMetadata() {
  return { title: (await getT())('meta.terms-of-use-orbit') };
}

export default async function TermsPage() {
  const t = await getT();
  return (
    <LegalPage
      title={t('terms.title')}
      updated="2026-11-17"
      intro={t('terms.intro')}
      sections={TERMS_SECTIONS.map((section) => ({
        title: t(section.title),
        body: section.body.map((key) => t(key)),
      }))}
    />
  );
}
