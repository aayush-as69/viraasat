'use client';
// Locale registry and lookup. Adding a language = add it to LOCALES and give each area file a block for it.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import core from './core';
import intake from './intake';
import claims from './claims';
import documents from './documents';
import visit from './visit';
import letters from './letters';
import ask from './ask';
import family from './family';
import settings from './settings';
import review from './review';
import pages from './pages';

export const LOCALES = [
  { code: 'en', label: 'English', htmlLang: 'en', speech: 'en-IN', fallback: null, translationReview: 'pending' },
  { code: 'hi', label: 'हिन्दी', htmlLang: 'hi', speech: 'hi-IN', fallback: 'en', translationReview: 'pending' },
  { code: 'hi-Latn', label: 'Hinglish', htmlLang: 'hi-Latn', speech: 'hi-IN', fallback: 'en', translationReview: 'pending' },
  { code: 'mr', label: 'मराठी (pilot)', htmlLang: 'mr', speech: 'mr-IN', fallback: 'hi', pilot: true, translationReview: 'pending' },
];

const AREAS = [core, intake, claims, documents, visit, letters, ask, family, settings, review, pages];

export function buildDictionaries(areas = AREAS) {
  const dict = {};
  for (const loc of LOCALES) dict[loc.code] = {};
  for (const area of areas) {
    for (const [code, table] of Object.entries(area)) {
      if (!dict[code]) dict[code] = {};
      Object.assign(dict[code], table);
    }
  }
  return dict;
}

const DICT = buildDictionaries();

export function translate(locale, key, vars) {
  let code = locale;
  let text;
  const seen = new Set();
  while (code && !seen.has(code)) {
    seen.add(code);
    text = DICT[code]?.[key];
    if (text !== undefined) break;
    code = LOCALES.find((l) => l.code === code)?.fallback || (code !== 'en' ? 'en' : null);
  }
  if (text === undefined) text = key;
  if (vars) text = text.replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? String(vars[k]) : `{${k}}`));
  return text;
}

/** Pick the right language from an engine-provided localised object such as {en, hi, 'hi-Latn'}. */
export function pick(locale, obj) {
  if (!obj) return '';
  if (typeof obj === 'string') return obj;
  if (obj[locale]) return obj[locale];
  const fb = LOCALES.find((l) => l.code === locale)?.fallback;
  return (fb && obj[fb]) || obj.en || Object.values(obj)[0] || '';
}

const I18nContext = createContext(null);

export function I18nProvider({ children }) {
  const [locale, setLocaleState] = useState('en');
  useEffect(() => {
    // The language choice is not personal data; it is the one preference kept in localStorage.
    const saved = typeof window !== 'undefined' && window.localStorage.getItem('viraasat.locale');
    if (saved && LOCALES.some((l) => l.code === saved)) setLocaleState(saved);
  }, []);
  useEffect(() => {
    const loc = LOCALES.find((l) => l.code === locale);
    document.documentElement.lang = loc?.htmlLang || 'en';
  }, [locale]);
  const setLocale = useCallback((code) => {
    setLocaleState(code);
    try {
      window.localStorage.setItem('viraasat.locale', code);
    } catch {
      /* storage may be disabled */
    }
  }, []);
  const value = useMemo(
    () => ({
      locale,
      setLocale,
      t: (key, vars) => translate(locale, key, vars),
      pick: (obj) => pick(locale, obj),
      info: LOCALES.find((l) => l.code === locale),
    }),
    [locale, setLocale],
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const v = useContext(I18nContext);
  if (!v) throw new Error('useI18n outside I18nProvider');
  return v;
}
