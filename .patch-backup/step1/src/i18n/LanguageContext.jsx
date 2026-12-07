import React, { createContext, useContext, useState } from 'react';
import { TRANSLATIONS } from './translations';

const LanguageContext = createContext({ locale: 'zh', setLocale: () => {}, t: (k) => k });

export function LanguageProvider({ children }) {
  const [locale, setLocale] = useState('zh');
  const t = (key) => TRANSLATIONS[locale]?.[key] || TRANSLATIONS.zh[key] || key;

  return (
    <LanguageContext.Provider value={{ locale, setLocale, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export const useTranslation = () => useContext(LanguageContext);
