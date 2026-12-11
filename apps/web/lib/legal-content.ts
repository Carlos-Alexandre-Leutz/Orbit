import type { MessageKey } from './i18n/catalog';

/** The sections of a legal page as message keys: the texts live in `messages/`. */
export interface LegalSectionKeys {
  title: MessageKey;
  body: MessageKey[];
}

export const TERMS_SECTIONS: LegalSectionKeys[] = [
  { title: 'terms.s1.title', body: ['terms.s1.p1'] },
  { title: 'terms.s2.title', body: ['terms.s2.p1', 'terms.s2.p2'] },
  { title: 'terms.s3.title', body: ['terms.s3.p1', 'terms.s3.p2', 'terms.s3.p3', 'terms.s3.p4'] },
  { title: 'terms.s4.title', body: ['terms.s4.p1', 'terms.s4.p2', 'terms.s4.p3', 'terms.s4.p4', 'terms.s4.p5', 'terms.s4.p6', 'terms.s4.p7', 'terms.s4.p8'] },
  { title: 'terms.s5.title', body: ['terms.s5.p1'] },
  { title: 'terms.s6.title', body: ['terms.s6.p1'] },
  { title: 'terms.s7.title', body: ['terms.s7.p1'] },
  { title: 'terms.s8.title', body: ['terms.s8.p1'] },
  { title: 'terms.s9.title', body: ['terms.s9.p1'] },
];

export const PRIVACY_SECTIONS: LegalSectionKeys[] = [
  { title: 'privacy.s1.title', body: ['privacy.s1.p1', 'privacy.s1.p2'] },
  { title: 'privacy.s2.title', body: ['privacy.s2.p1', 'privacy.s2.p2', 'privacy.s2.p3', 'privacy.s2.p4', 'privacy.s2.p5', 'privacy.s2.p7', 'privacy.s2.p6'] },
  { title: 'privacy.s3.title', body: ['privacy.s3.p1', 'privacy.s3.p2', 'privacy.s3.p3', 'privacy.s3.p4'] },
  { title: 'privacy.s4.title', body: ['privacy.s4.p1', 'privacy.s4.p2', 'privacy.s4.p3'] },
  { title: 'privacy.s5.title', body: ['privacy.s5.p1'] },
  { title: 'privacy.s6.title', body: ['privacy.s6.p1'] },
  { title: 'privacy.s7.title', body: ['privacy.s7.p1', 'privacy.s7.p2'] },
  { title: 'privacy.s8.title', body: ['privacy.s8.p1'] },
];
