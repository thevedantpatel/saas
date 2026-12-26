'use client';

import { createContext, useContext, useEffect, useState } from 'react';

export type SupportedLang = 'en' | 'hi' | 'mr' | 'gu';

const DICTS: Record<SupportedLang, Record<string, string>> = {
  en: {
    inbox: 'Inbox',
    new_order: 'New Order',
    money: 'Money & Galla',
    stock: 'Stock',
    history: 'History',
    parties: 'Parties',
    returns: 'Returns',
    settings: 'Settings',
    to_dispatch: 'To Dispatch',
    stock_breakage: 'Stock & Breakage',
  },
  hi: {
    inbox: 'इनबॉक्स',
    new_order: 'नया ऑर्डर',
    money: 'पैसे और गल्ला',
    stock: 'स्टॉक',
    history: 'इतिहास',
    parties: 'पार्टियाँ',
    returns: 'रिटर्न',
    settings: 'सेटिंग्स',
    to_dispatch: 'डिस्पैच बाकी',
    stock_breakage: 'स्टॉक और टूट-फूट',
  },
  mr: {
    inbox: 'इनबॉक्स',
    new_order: 'नवीन ऑर्डर',
    money: 'पैसे आणि गल्ला',
    stock: 'स्टॉक',
    history: 'इतिहास',
    parties: 'पार्ट्या',
    returns: 'परतावा',
    settings: 'सेटिंग्ज',
    to_dispatch: 'डिस्पॅच बाकी',
    stock_breakage: 'स्टॉक व नुकसान',
  },
  gu: {
    inbox: 'ઇનબૉક્સ',
    new_order: 'નવો ઓર્ડર',
    money: 'પૈસા અને ગલ્લો',
    stock: 'સ્ટોક',
    history: 'ઇતિહાસ',
    parties: 'પાર્ટીઓ',
    returns: 'રિટર્ન',
    settings: 'સેટિંગ્સ',
    to_dispatch: 'ડિસ્પેચ બાકી',
    stock_breakage: 'સ્ટોક અને તૂટ-ફૂટ',
  },
};

const I18nCtx = createContext<{
  lang: SupportedLang;
  setLang: (l: SupportedLang) => void;
  t: (key: string, fallback?: string) => string;
}>({
  lang: 'en',
  setLang: () => {},
  t: (k, fb) => fb || k,
});

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<SupportedLang>('en');

  useEffect(() => {
    try {
      const saved = localStorage.getItem('counterslate_lang') as SupportedLang | null;
      if (saved && ['en', 'hi', 'mr', 'gu'].includes(saved)) setLangState(saved);
    } catch {
      // ignore
    }
  }, []);

  const setLang = (next: SupportedLang) => {
    setLangState(next);
    try {
      localStorage.setItem('counterslate_lang', next);
    } catch {
      // ignore
    }
  };

  const t = (key: string, fallback?: string) => DICTS[lang]?.[key] || DICTS.en[key] || fallback || key;

  return <I18nCtx.Provider value={{ lang, setLang, t }}>{children}</I18nCtx.Provider>;
}

export function useI18n() {
  return useContext(I18nCtx);
}
