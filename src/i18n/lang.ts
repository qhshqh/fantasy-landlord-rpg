import { useEffect, useState } from 'react';
import { safeStorage } from '../platform/sdk';

export type Lang = 'en' | 'ko';

const LANG_KEY = 'crown_coin_lang';
const listeners = new Set<(l: Lang) => void>();

function detectInitialLang(): Lang {
  // Keep Node unit tests deterministic in Korean (tests check Korean units like 만/억)
  if (typeof window === 'undefined') return 'ko';
  try {
    const param = new URLSearchParams(window.location.search).get('lang')?.toLowerCase();
    if (param === 'en' || param === 'ko') {
      safeStorage.setItem(LANG_KEY, param);
      return param;
    }
    const saved = safeStorage.getItem(LANG_KEY);
    if (saved === 'en' || saved === 'ko') return saved;
  } catch {
    /* ignore */
  }
  // Global web portals (CrazyGames / Poki) default to English unless explicitly switched
  return 'en';
}

let currentLang: Lang = detectInitialLang();

export const getLang = (): Lang => currentLang;
export const isEn = (): boolean => currentLang === 'en';

export function setLang(next: Lang): void {
  if (next === currentLang) return;
  currentLang = next;
  safeStorage.setItem(LANG_KEY, next);
  if (typeof document !== 'undefined') {
    document.documentElement.lang = next;
  }
  for (const fn of listeners) fn(next);
}

export function toggleLang(): void {
  setLang(currentLang === 'en' ? 'ko' : 'en');
}

export function useLang(): Lang {
  const [lang, setState] = useState<Lang>(currentLang);
  useEffect(() => {
    listeners.add(setState);
    return () => {
      listeners.delete(setState);
    };
  }, []);
  return lang;
}
