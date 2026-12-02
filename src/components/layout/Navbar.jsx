import React from 'react';
import { Compass } from 'lucide-react';
import { useTranslation } from '../../i18n/LanguageContext';
import { NAV_ITEMS } from '../../constants/options';
import UtilityBar from './UtilityBar';

export default function Navbar({ activeTab, setActiveTab, utilityProps }) {
  const { t } = useTranslation();

  return (
    <header className="sticky top-0 z-30 bg-white/92 backdrop-blur-md border-b border-teal-100/80 shadow-sm">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-3">
          {/* 左上角：品牌 Logo（清爽不拥挤） */}
          <div onClick={() => setActiveTab('guides')} className="flex items-center gap-2.5 cursor-pointer shrink-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-teal-400 to-sky-500 flex items-center justify-center text-white shadow-md shadow-teal-500/15">
              <Compass className="w-5 h-5" />
            </div>
            <div className="whitespace-nowrap">
              <div className="font-bold text-base sm:text-lg text-slate-900 leading-none">{t('brandName')}</div>
              <div className="text-[10px] font-medium text-teal-600 mt-0.5 hidden sm:block">{t('brandSub')}</div>
            </div>
          </div>

          {/* 中间：四大主模块导航（强制单行不换行） */}
          <nav className="hidden lg:flex items-center gap-1 bg-slate-100/75 p-1 rounded-2xl border border-slate-200/60 shrink-0">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                    active ? 'bg-white text-teal-700 shadow-sm' : 'text-slate-600 hover:text-teal-700'
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-teal-500' : 'text-slate-400'}`} />
                  <span>{t(item.labelKey)}</span>
                  {item.badge && (
                    <span className="bg-sky-100 text-sky-700 text-[10px] px-1.5 py-0.2 rounded-full font-bold">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* 右上角：紧凑工具栏 + 个人头像 */}
          <UtilityBar {...utilityProps} />
        </div>
      </div>
    </header>
  );
}
