import { LegalPage } from '@/components/LegalPage';
import { getT } from '@/lib/i18n/server';
import { PRIVACY_SECTIONS } from '@/lib/legal-content';

export async function generateMetadata() {
  return { title: (await getT())('meta.privacy-policy-orbit') };
}

export default async function PrivacyPage() {
  const t = await getT();
  return (
    <LegalPage
      title={t('privacy.title')}
      updated="2026-12-03"
      intro={t('privacy.intro')}
      sections={PRIVACY_SECTIONS.map((section) => ({
        title: t(section.title),
        body: section.body.map((key) => t(key)),
      }))}
    />
  );
}
