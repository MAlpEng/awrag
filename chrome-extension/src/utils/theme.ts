import { useCallback, useEffect, useState } from 'react';
import browser from 'webextension-polyfill';

/**
 * Theme fuer alle Extension-Oberflaechen (Side Panel, Metadaten-Panel, Popup).
 *
 * Gespeichert wird in browser.storage.local, nicht in localStorage: das Side
 * Panel haengt im Kontext der besuchten Seite, dort gehoert localStorage der
 * Seite - die Wahl waere pro Website verschieden und auf manchen Seiten gesperrt.
 *
 * Die Wurzelelemente tragen data-theme="light" | "dark"; die Tokens liegen in
 * src/styles/awrag-tokens.css. Ohne gespeicherte Wahl gilt die Systemvorgabe.
 */
export type ExtensionTheme = 'light' | 'dark';

const STORAGE_KEY = 'awrag-theme';

export const systemTheme = (): ExtensionTheme =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';

export const getStoredThemeRaw = async (): Promise<ExtensionTheme | null> => {
  try {
    const stored = await browser.storage.local.get(STORAGE_KEY);
    const value = (stored as Record<string, unknown> | undefined)?.[STORAGE_KEY];
    if (value === 'light' || value === 'dark') return value;
  } catch {
    // storage kann in einem Testharness fehlen - dann bleibt die Systemvorgabe
  }
  return null;
};

export const getStoredTheme = async (): Promise<ExtensionTheme> =>
  (await getStoredThemeRaw()) ?? systemTheme();

export const storeTheme = (theme: ExtensionTheme): void => {
  try {
    void browser.storage.local.set({ [STORAGE_KEY]: theme });
  } catch {
    // Persistenz ist Komfort, nicht Voraussetzung: die Sitzung funktioniert weiter
  }
};

export const useExtensionTheme = () => {
  const [theme, setThemeState] = useState<ExtensionTheme>(systemTheme);

  useEffect(() => {
    let alive = true;
    void getStoredTheme().then(stored => {
      if (alive) setThemeState(stored);
    });

    // Systemwechsel mitziehen, solange keine eigene Wahl gespeichert ist
    const media = window.matchMedia?.('(prefers-color-scheme: dark)');
    const onSystemChange = (event: MediaQueryListEvent) => {
      void getStoredTheme().then(stored => {
        if (!alive) return;
        const explicit = stored === 'light' || stored === 'dark';
        if (!explicit) setThemeState(event.matches ? 'dark' : 'light');
      });
    };
    media?.addEventListener?.('change', onSystemChange);

    return () => {
      alive = false;
      media?.removeEventListener?.('change', onSystemChange);
    };
  }, []);

  const setTheme = useCallback((next: ExtensionTheme) => {
    setThemeState(next);
    storeTheme(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState(prev => {
      const next: ExtensionTheme = prev === 'dark' ? 'light' : 'dark';
      storeTheme(next);
      return next;
    });
  }, []);

  return { theme, setTheme, toggleTheme };
};
