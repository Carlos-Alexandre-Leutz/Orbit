import { cookies, headers } from 'next/headers';
import { messagesFor } from './catalog';
import {
  DEFAULT_THEMES,
  LOCALE_COOKIE,
  THEME_COOKIES,
  isLocale,
  isTheme,
  localeFromAcceptLanguage,
  type Area,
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

/** The theme of an area: the visitor's saved choice for it, or else the area's own default. */
export async function getTheme(area: Area = 'site'): Promise<Theme> {
  const saved = (await cookies()).get(THEME_COOKIES[area])?.value;
  return isTheme(saved) ? saved : DEFAULT_THEMES[area];
}

/** The translator of a server component, in the language of the visitor. */
export async function getT(): Promise<Translator> {
  return createTranslator(messagesFor(await getLocale()));
}
