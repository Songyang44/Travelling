import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { TRANSLATIONS } from './translations';

const STORAGE_KEY = 'trippal_locale';

export const LanguageContext = createContext({
  locale: 'zh',
  setLocale: () => {},
  t: (key) => key
});

export function LanguageProvider({ children }) {
  const [locale, setLocaleState] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved && TRANSLATIONS[saved]) return saved;
    } catch {
      // 忽略隐私模式 localStorage 异常
    }
    return 'zh';
  });

  const setLocale = useCallback((nextLocale) => {
    if (!TRANSLATIONS[nextLocale]) return;
    setLocaleState(nextLocale);
    try {
      localStorage.setItem(STORAGE_KEY, nextLocale);
    } catch {
      // 忽略写入异常
    }
  }, []);

  const t = useCallback(
    (key, params) => {
      let text =
        (TRANSLATIONS[locale] && TRANSLATIONS[locale][key]) ||
        (TRANSLATIONS.zh && TRANSLATIONS.zh[key]) ||
        key;

      if (params && typeof text === 'string') {
        Object.entries(params).forEach(([k, v]) => {
          text = text.replace(new RegExp('\\{' + k + '\\}', 'g'), String(v));
        });
      }
      return text;
    },
    [locale]
  );

  // 语言变化时同步更新浏览器标签页标题与 html lang 属性
  useEffect(() => {
    document.title = t('pageTitle');
    document.documentElement.lang = locale === 'zh' ? 'zh-CN' : locale;
  }, [locale, t]);

  return (
    <LanguageContext.Provider value={{ locale, setLocale, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useTranslation() {
  return useContext(LanguageContext);
}

export default LanguageContext;
