import React, { useState, useEffect } from 'react';

/**
 * 探测当前界面语言是否为英文
 */
export function detectIsEnglish(propLang) {
  if (typeof propLang === 'string' && propLang.trim()) {
    return propLang.toLowerCase().startsWith('en');
  }
  if (typeof propLang === 'boolean') {
    return propLang;
  }

  try {
    const keys = ['lang', 'language', 'i18nextLng', 'locale', 'app_lang', 'travel_lang'];
    for (const key of keys) {
      const val = window.localStorage?.getItem(key);
      if (val) {
        const lower = val.toLowerCase();
        if (lower.startsWith('en')) return true;
        if (lower.startsWith('zh')) return false;
      }
    }
    const htmlLang = (document.documentElement?.lang || '').toLowerCase();
    if (htmlLang.startsWith('en')) return true;
    if (htmlLang.startsWith('zh')) return false;
  } catch {
    // 忽略读取异常
  }

  return false;
}

/**
 * 登录页「忘记密码？」同行另一侧的管理员登录入口按钮
 * 中文显示：管理员登录
 * 英文显示：Are you our employee?
 */
export default function AdminLoginTrigger({ lang }) {
  const [isEnglish, setIsEnglish] = useState(() => detectIsEnglish(lang));

  useEffect(() => {
    setIsEnglish(detectIsEnglish(lang));
  }, [lang]);

  useEffect(() => {
    const syncLang = () => setIsEnglish(detectIsEnglish(lang));
    window.addEventListener('storage', syncLang);
    window.addEventListener('languagechange', syncLang);
    return () => {
      window.removeEventListener('storage', syncLang);
      window.removeEventListener('languagechange', syncLang);
    };
  }, [lang]);

  const handleClick = () => {
    window.dispatchEvent(
      new CustomEvent('open-admin-login', {
        detail: { isEnglish },
      })
    );
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      className="text-xs font-medium text-slate-500 hover:text-slate-800 hover:underline transition-colors"
    >
      {isEnglish ? 'Are you our employee?' : '管理员登录'}
    </button>
  );
}
