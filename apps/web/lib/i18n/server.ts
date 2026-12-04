import { cookies, headers } from 'next/headers';
import { messagesFor } from './catalog';
import {
  DEFAULT_THEME,
  LOCALE_COOKIE,
  THEME_COOKIE,
  isLocale,
  isTheme,
  localeFromAcceptLanguage,
  type Locale,
  type Theme,
} from './config';
import { createTranslator, type Translator } from './translate';

/** The saved choice, or else the language the browser asks for. */
export async function getLocale(): Promise<Locale> {
  const saved = (await cookies()).get(LOCALE_COOKIE)?.value;
  if (isLocale(saved)) return saved;
  return localeFromAcceptLanguage((await headers()).get('accept-language'));
}

export async function getTheme(): Promise<Theme> {
  const saved = (await cookies()).get(THEME_COOKIE)?.value;
  return isTheme(saved) ? saved : DEFAULT_THEME;
}

/** The translator of a server component, in the language of the visitor. */
export async function getT(): Promise<Translator> {
  return createTranslator(messagesFor(await getLocale()));
}
