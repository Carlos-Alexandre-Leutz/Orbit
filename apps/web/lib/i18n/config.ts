export const LOCALES = ['en', 'pt-BR'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'en';

/** The locale code `Intl` and `toLocaleString` take for each language of the site. */
export const INTL_LOCALES: Record<Locale, string> = {
  en: 'en-US',
  'pt-BR': 'pt-BR',
};

export const THEMES = ['light', 'dark'] as const;
export type Theme = (typeof THEMES)[number];

/**
 * Orbit's own pages (home, panel, studio) and the stores its sellers open are two areas with their own
 * look: Orbit is dark and a store is light until the visitor chooses otherwise, and each remembers the choice.
 */
export type Area = 'site' | 'store';
export const DEFAULT_THEMES: Record<Area, Theme> = {
  site: 'dark',
  store: 'light',
};

export const LOCALE_COOKIE = 'orbit-locale';
export const THEME_COOKIES: Record<Area, string> = {
  site: 'orbit-theme',
  store: 'orbit-store-theme',
};
/** One year: a choice made once should stay. */
export const PREFERENCE_MAX_AGE = 60 * 60 * 24 * 365;

export function isLocale(value: unknown): value is Locale {
  return LOCALES.includes(value as Locale);
}

export function isTheme(value: unknown): value is Theme {
  return THEMES.includes(value as Theme);
}

/** The first language in an `Accept-Language` header that the site speaks; English when none is. */
export function localeFromAcceptLanguage(header: string | null | undefined): Locale {
  for (const part of (header ?? '').split(',')) {
    const tag = part.split(';')[0]?.trim().toLowerCase() ?? '';
    if (tag.startsWith('pt')) return 'pt-BR';
    if (tag.startsWith('en')) return 'en';
  }
  return DEFAULT_LOCALE;
}
