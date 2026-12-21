import React, { createContext, useContext, useMemo, useState } from 'react';
import { LANGUAGE_OPTIONS, translations } from './translations.js';

export const LANG_STORAGE_KEY = 'rethinkr_language_v1';
const VALID_CODES = new Set(LANGUAGE_OPTIONS.map((o) => o.code));

const LanguageContext = createContext(null);

function readInitialLanguage() {
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    return VALID_CODES.has(saved) ? saved : null;
  } catch {
    return null;
  }
}

export function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState(readInitialLanguage);

  const setLanguage = (code) => {
    const next = VALID_CODES.has(code) ? code : 'en';
    setLanguageState(next);
    try {
      localStorage.setItem(LANG_STORAGE_KEY, next);
    } catch {
      // Ignore storage limits
    }
    if (typeof document !== 'undefined') {
      document.documentElement.lang = next;
    }
  };

  const resetLanguage = () => {
    setLanguageState(null);
    try {
      localStorage.removeItem(LANG_STORAGE_KEY);
    } catch {
      // Ignore storage limits
    }
  };

  const value = useMemo(() => {
    const activeCode = language && VALID_CODES.has(language) ? language : 'en';
    const dict = translations[activeCode] || translations.en;

    const t = (path, fallback = '') => {
      const parts = String(path).split('.');
      let cur = dict;
      for (const p of parts) {
        if (cur && typeof cur === 'object' && p in cur) {
          cur = cur[p];
        } else {
          cur = undefined;
          break;
        }
      }
      if (cur !== undefined) return cur;
      // Fallback to English dictionary if a key is missing
      let enCur = translations.en;
      for (const p of parts) {
        if (enCur && typeof enCur === 'object' && p in enCur) {
          enCur = enCur[p];
        } else {
          return fallback || path;
        }
      }
      return enCur;
    };

    const roleLabel = (role) => dict.roles?.[role] || translations.en.roles?.[role] || role;
    const statusLabel = (status) => dict.statuses?.[status] || status;
    const qualityLabel = (grade) => dict.qualities?.[grade] || grade;
    const pickupLabel = (mode) => dict.pickups?.[mode] || mode;

    return {
      language,
      activeLanguage: activeCode,
      setLanguage,
      resetLanguage,
      options: LANGUAGE_OPTIONS,
      t,
      roleLabel,
      statusLabel,
      qualityLabel,
      pickupLabel,
    };
  }, [language]);

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return ctx;
}
