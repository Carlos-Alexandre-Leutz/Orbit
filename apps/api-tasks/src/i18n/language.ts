import { AsyncLocalStorage } from 'node:async_hooks';

export const LANGUAGES = ['en', 'pt-BR'] as const;
export type Language = (typeof LANGUAGES)[number];
export const DEFAULT_LANGUAGE: Language = 'en';

export function isLanguage(value: unknown): value is Language {
  return LANGUAGES.includes(value as Language);
}

/** The first language of an `Accept-Language` header that Orbit speaks (same rule as the web). */
export function languageFromHeader(raw: unknown): Language {
  const header = Array.isArray(raw) ? raw[0] : raw;
  for (const part of String(header ?? '').split(',')) {
    const tag = part.split(';')[0]?.trim().toLowerCase() ?? '';
    if (tag.startsWith('pt')) return 'pt-BR';
    if (tag.startsWith('en')) return 'en';
  }
  return DEFAULT_LANGUAGE;
}

const storage = new AsyncLocalStorage<Language>();

export function runWithLanguage<T>(language: Language, work: () => T): T {
  return storage.run(language, work);
}

/** The language of the request being served, or English outside one (a job, a test). */
export function currentLanguage(): Language {
  return storage.getStore() ?? DEFAULT_LANGUAGE;
}
