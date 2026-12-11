'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useT } from './I18nProvider';

interface Alerts {
  /** Shows an error in a dialog the person must dismiss. */
  showError: (message: string) => void;
}

const AlertContext = createContext<Alerts>({ showError: () => undefined });

export const useAlerts = () => useContext(AlertContext);

/**
 * The one place an error is shown: a dialog over the page with the message and an OK button, so a failure
 * (a refused card, a rule of the store) is never lost in a red line under a form.
 */
export function AlertProvider({ children }: { children: React.ReactNode }) {
  const t = useT();
  const [message, setMessage] = useState<string | null>(null);
  const ok = useRef<HTMLButtonElement>(null);
  const showError = useCallback((text: string) => setMessage(text), []);
  const value = useMemo(() => ({ showError }), [showError]);

  useEffect(() => {
    if (message === null) return;
    ok.current?.focus();
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMessage(null);
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [message]);

  return (
    <AlertContext.Provider value={value}>
      {children}
      {message !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setMessage(null)}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="alert-title"
            aria-describedby="alert-message"
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-sm space-y-3 rounded-lg border border-gray-600 bg-gray-900 p-5 text-gray-100 shadow-xl"
          >
            <h2 id="alert-title" className="text-lg font-semibold">
              {t('alert.title')}
            </h2>
            <p id="alert-message" className="text-sm text-gray-300">
              {message}
            </p>
            <button
              ref={ok}
              type="button"
              onClick={() => setMessage(null)}
              className="w-full rounded bg-blue-600 px-3 py-2 text-sm font-medium text-white"
            >
              {t('alert.ok')}
            </button>
          </div>
        </div>
      )}
    </AlertContext.Provider>
  );
}

/**
 * Put it where a form used to print its error: when `error` has a message it opens the dialog, and it draws
 * nothing itself. A message the dialog already showed once stays quiet until the error changes or clears.
 */
export function ErrorAlert({ error }: { error: string | null | undefined }) {
  const { showError } = useAlerts();
  useEffect(() => {
    if (error) showError(error);
  }, [error, showError]);
  return null;
}
