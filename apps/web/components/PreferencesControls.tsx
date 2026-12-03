'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import {
  LOCALES,
  LOCALE_COOKIE,
  PREFERENCE_MAX_AGE,
  THEME_COOKIES,
  isLocale,
  type Area,
  type Theme,
} from '@/lib/i18n/config';
import { useI18n } from './I18nProvider';

function saveCookie(name: string, value: string) {
  const secure = window.location.protocol === 'https:' ? '; secure' : '';
  document.cookie = `${name}=${value}; path=/; max-age=${PREFERENCE_MAX_AGE}; samesite=lax${secure}`;
}

/**
 * The language and the light or dark theme, kept in cookies so they work for a visitor with no account.
 * The theme changes at once in the browser; the language asks the server to draw the page again.
 */
export function PreferencesControls({
  initialTheme,
  area = 'site',
}: {
  initialTheme: Theme;
  area?: Area;
}) {
  const router = useRouter();
  const { locale, t } = useI18n();
  const [theme, setTheme] = useState<Theme>(initialTheme);
  const [, startTransition] = useTransition();

  function toggleTheme() {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    saveCookie(THEME_COOKIES[area], next);
    // The theme lives on the wrapper of the area, not on <html>, so it follows the page between areas.
    document.querySelectorAll<HTMLElement>('[data-theme]').forEach((el) => {
      el.dataset.theme = next;
    });
    setTheme(next);
  }

  function changeLocale(value: string) {
    if (!isLocale(value)) return;
    saveCookie(LOCALE_COOKIE, value);
    startTransition(() => router.refresh());
  }

  const label =
    theme === 'dark' ? t('prefs.switchToLight') : t('prefs.switchToDark');

  return (
    <div className="flex items-center gap-2">
      <select
        value={locale}
        onChange={(e) => changeLocale(e.target.value)}
        aria-label={t('prefs.language')}
        className="rounded border border-gray-600 bg-transparent px-1 py-1 text-sm"
      >
        {LOCALES.map((value) => (
          <option key={value} value={value} className="text-black">
            {t(`prefs.language.${value}`)}
          </option>
        ))}
      </select>
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={label}
        title={label}
        className="rounded-full border border-gray-600 p-1.5 hover:bg-gray-800"
      >
        <svg
          viewBox="0 0 24 24"
          className="h-4 w-4"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          aria-hidden="true"
        >
          {theme === 'dark' ? (
            <>
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
            </>
          ) : (
            <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />
          )}
        </svg>
      </button>
    </div>
  );
}
