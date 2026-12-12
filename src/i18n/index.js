import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import { TRANSLATIONS } from './translations';

export const SUPPORTED_LOCALES = ['zh', 'en', 'ja'];
export const LOCALE_STORAGE_KEY = 'trippal_locale';

/**
 * 将浏览器或检测到的区域语言码归一化为受支持的短语言码（如 en-US -> en, zh-CN -> zh）
 */
export function normalizeLocale(lng) {
  if (!lng || typeof lng !== 'string') return 'zh';
  const short = lng.toLowerCase().split('-')[0];
  return SUPPORTED_LOCALES.includes(short) ? short : 'zh';
}

const resources = {
  zh: { translation: TRANSLATIONS.zh || {} },
  en: { translation: TRANSLATIONS.en || {} },
  ja: { translation: TRANSLATIONS.ja || {} }
};

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources,
    fallbackLng: 'zh',
    supportedLngs: SUPPORTED_LOCALES,
    load: 'languageOnly',
    nonExplicitSupportedLngs: true,
    detection: {
      order: ['localStorage', 'navigator', 'htmlTag'],
      lookupLocalStorage: LOCALE_STORAGE_KEY,
      caches: ['localStorage']
    },
    interpolation: {
      escapeValue: false,
      // 兼容词典中已有的 {count}、{last4}、{city} 等单大括号占位符
      prefix: '{',
      suffix: '}'
    },
    react: {
      // 关闭 Suspense，确保切换语言时页面零白屏、零闪烁
      useSuspense: false
    }
  });

/**
 * 同步更新浏览器标签页标题与 <html lang="..."> 属性
 */
function syncDocumentMeta(lng) {
  if (typeof document === 'undefined') return;
  const active = normalizeLocale(lng);
  document.documentElement.lang = active === 'zh' ? 'zh-CN' : active;
  const nextTitle = i18n.t('pageTitle', { lng: active });
  if (nextTitle && nextTitle !== 'pageTitle') {
    document.title = nextTitle;
  }
}

syncDocumentMeta(i18n.resolvedLanguage || i18n.language);
i18n.on('languageChanged', syncDocumentMeta);

export default i18n;
