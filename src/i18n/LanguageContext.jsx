import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { TRANSLATIONS } from './translations';

const STORAGE_KEY = 'trippal_locale';

const DYNAMIC_DICT = {
  en: {
    '司机兼导游': 'Driver & Guide',
    '摄影达人': 'Photography',
    '资深吃货': 'Local Foodie',
    '历史文化通': 'History & Culture',
    '极光猎人': 'Aurora Hunter',
    '亲子友好': 'Family Friendly',
    '户外探险': 'Outdoor Adventure',
    '公共交通/徒步向导': 'Transit / Walking Guide',
    '中文': 'Chinese',
    '英语': 'English',
    '日语': 'Japanese',
    '法语': 'French',
    '奥克兰': 'Auckland',
    '皇后镇': 'Queenstown',
    '京都': 'Kyoto',
    '雷克雅未克': 'Reykjavik',
    '巴黎': 'Paris',
    '新西兰': 'New Zealand',
    '日本': 'Japan',
    '冰岛': 'Iceland',
    '法国': 'France'
  },
  ja: {
    '司机兼导游': 'ドライバー兼ガイド',
    '摄影达人': '写真撮影',
    '资深吃货': 'グルメ通',
    '历史文化通': '歴史・文化ガイド',
    '极光猎人': 'オーロラハンター',
    '亲子友好': 'ファミリー向け',
    '户外探险': 'アウトドア',
    '公共交通/徒步向导': '公共交通・徒歩ガイド',
    '中文': '中国語',
    '英语': '英語',
    '日语': '日本語',
    '法语': 'フランス語',
    '奥克兰': 'オークランド',
    '皇后镇': 'クイーンズタウン',
    '京都': '京都',
    '雷克雅未克': 'レイキャビク',
    '巴黎': 'パリ',
    '新西兰': 'ニュージーランド',
    '日本': '日本',
    '冰岛': 'アイスランド',
    '法国': 'フランス'
  }
};

export const LanguageContext = createContext({
  locale: 'zh',
  setLocale: () => {},
  t: (key) => key,
  td: (text) => text
});

export function LanguageProvider({ children }) {
  const [locale, setLocaleState] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved && TRANSLATIONS[saved]) return saved;
    } catch {}
    return 'zh';
  });

  const setLocale = useCallback((nextLocale) => {
    if (!TRANSLATIONS[nextLocale]) return;
    setLocaleState(nextLocale);
    try {
      localStorage.setItem(STORAGE_KEY, nextLocale);
    } catch {}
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

  // 动态短语/标签翻译（用于技能标签、语言列表、城市名）
  const td = useCallback(
    (raw) => {
      if (!raw || locale === 'zh') return raw;
      const dict = DYNAMIC_DICT[locale];
      if (!dict) return raw;
      if (dict[raw]) return dict[raw];
      let out = String(raw);
      for (const [zhTerm, targetTerm] of Object.entries(dict)) {
        if (out.includes(zhTerm)) {
          out = out.split(zhTerm).join(targetTerm);
        }
      }
      return out;
    },
    [locale]
  );

  useEffect(() => {
    document.title = t('pageTitle');
    document.documentElement.lang = locale === 'zh' ? 'zh-CN' : locale;
  }, [locale, t]);

  return (
    <LanguageContext.Provider value={{ locale, setLocale, t, td }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useTranslation() {
  return useContext(LanguageContext);
}

export default LanguageContext;
