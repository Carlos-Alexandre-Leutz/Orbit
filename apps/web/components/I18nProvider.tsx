'use client';

import { createContext, useContext, useMemo } from 'react';
import type { Messages } from '@/lib/i18n/catalog';
import type { Locale } from '@/lib/i18n/config';
import { createTranslator, type Translator } from '@/lib/i18n/translate';

interface I18n {
  locale: Locale;
  t: Translator;
}

const I18nContext = createContext<I18n | null>(null);

/** Gives the client components the language of the visitor and its messages. */
export function I18nProvider({
  locale,
  messages,
  children,
}: {
  locale: Locale;
  messages: Messages;
  children: React.ReactNode;
}) {
  const value = useMemo(
    () => ({ locale, t: createTranslator(messages) }),
    [locale, messages],
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18n {
  const value = useContext(I18nContext);
  if (!value) throw new Error('useI18n needs an I18nProvider above it');
  return value;
}

export function useT(): Translator {
  return useI18n().t;
}
