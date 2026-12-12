'use client';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState
} from 'react';
import { Lang, MESSAGES } from './messages';

const STORAGE_KEY = 'lang';

type I18n = {
  lang: Lang;
  setLang: (lang: Lang) => void;
  /** Text for 'group.key'; {name} placeholders are filled from vars. Falls back to English, then the key. */
  t: (key: string, vars?: Record<string, string | number>) => string;
};

const LanguageContext = createContext<I18n | null>(null);

function lookup(messages: any, key: string): string | undefined {
  const value = key
    .split('.')
    .reduce((node, part) => (node == null ? node : node[part]), messages);
  return typeof value === 'string' ? value : undefined;
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>('en');

  // The saved choice is read after mount, so server and first client render match.
  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'km' || saved === 'en') setLangState(saved);
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((next: Lang) => {
    localStorage.setItem(STORAGE_KEY, next);
    setLangState(next);
  }, []);

  const t = useCallback(
    (key: string, vars?: Record<string, string | number>) => {
      let text = lookup(MESSAGES[lang], key) ?? lookup(MESSAGES.en, key) ?? key;
      if (vars) {
        Object.entries(vars).forEach(([name, value]) => {
          text = text.split(`{${name}}`).join(String(value));
        });
      }
      return text;
    },
    [lang]
  );

  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t]);
  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useI18n(): I18n {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    // Outside the provider (should not happen): English.
    return {
      lang: 'en',
      setLang: () => {},
      t: (key, vars) => {
        let text = lookup(MESSAGES.en, key) ?? key;
        if (vars)
          Object.entries(vars).forEach(
            ([n, v]) => (text = text.split(`{${n}}`).join(String(v)))
          );
        return text;
      }
    };
  }
  return ctx;
}

/**
 * Clears localStorage (sign-out, sign-in page) but keeps the language and theme choices, the
 * "Remember me" user ID (never a password), and the demo data in demo mode (keys starting with
 * cohr-mock:), so signing in as another demo account shows what the previous one did.
 */
export function clearLocalStorageKeepPreferences() {
  const keep = [
    'lang',
    'theme-preference',
    'rememberMe',
    'user_id',
    'isSave',
    ...Object.keys(localStorage).filter((k) => k.startsWith('cohr-mock:'))
  ];
  const saved = keep.map((k) => [k, localStorage.getItem(k)] as const);
  localStorage.clear();
  saved.forEach(([k, v]) => {
    if (v !== null) localStorage.setItem(k, v);
  });
}
