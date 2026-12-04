import en from '@/messages/en.json';
import ptBR from '@/messages/pt-BR.json';
import type { Locale } from './config';

/** English is the source of the keys: a key missing in another language falls back to it. */
export type MessageKey = keyof typeof en;
export type Messages = Record<string, string>;

export const catalogs: Record<Locale, Messages> = { en, 'pt-BR': ptBR };

export function messagesFor(locale: Locale): Messages {
  return { ...en, ...catalogs[locale] };
}
