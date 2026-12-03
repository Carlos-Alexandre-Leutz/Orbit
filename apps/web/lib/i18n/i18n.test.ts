import { describe, expect, it } from 'vitest';
import { catalogs, messagesFor } from './catalog';
import { LOCALES, localeFromAcceptLanguage } from './config';
import { createTranslator, format } from './translate';

const placeholders = (text: string) =>
  [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('message catalogs', () => {
  const keys = (locale: (typeof LOCALES)[number]) =>
    Object.keys(catalogs[locale]).sort();

  it('have the same keys in every language', () => {
    for (const locale of LOCALES) {
      expect(keys(locale)).toEqual(keys('en'));
    }
  });

  it('have the same placeholders for each key', () => {
    for (const locale of LOCALES) {
      for (const [key, text] of Object.entries(catalogs[locale])) {
        expect(placeholders(text), `${locale}: ${key}`).toEqual(
          placeholders(catalogs.en[key]!),
        );
      }
    }
  });

  it('never leave a message empty', () => {
    for (const locale of LOCALES) {
      for (const [key, text] of Object.entries(catalogs[locale])) {
        expect(text.trim(), `${locale}: ${key}`).not.toBe('');
      }
    }
  });
});

describe('createTranslator', () => {
  it('fills the placeholders', () => {
    const t = createTranslator(messagesFor('pt-BR'));
    expect(t('menu.cartCount', { count: 3 })).toBe('Carrinho (3)');
  });

  it('answers in English for English', () => {
    expect(createTranslator(messagesFor('en'))('menu.orders')).toBe('Orders');
  });

  it('falls back to the key when a message does not exist', () => {
    const t = createTranslator({});
    expect(t('menu.orders')).toBe('menu.orders');
  });

  it('leaves a placeholder with no value as written', () => {
    expect(format('Hi {name}')).toBe('Hi {name}');
  });
});

describe('localeFromAcceptLanguage', () => {
  it('picks Brazilian Portuguese for any Portuguese', () => {
    expect(localeFromAcceptLanguage('pt-PT,pt;q=0.9,en;q=0.8')).toBe('pt-BR');
  });

  it('takes the first language the site speaks', () => {
    expect(localeFromAcceptLanguage('fr,en;q=0.8,pt;q=0.5')).toBe('en');
  });

  it('is English when the header is missing or has nothing we speak', () => {
    expect(localeFromAcceptLanguage(null)).toBe('en');
    expect(localeFromAcceptLanguage('de,fr')).toBe('en');
  });
});
