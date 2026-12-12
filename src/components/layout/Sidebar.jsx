import React from 'react';
import { Compass, ChevronRight, ChevronLeft, UserPlus, Award } from 'lucide-react';
import { useTranslation } from '../../i18n/LanguageContext';
import { NAV_ITEMS } from '../../constants/options';
import Button from '../ui/Button';

export default function Sidebar({
  user,
  activeTab,
  setActiveTab,
  collapsed,
  setCollapsed,
  onOpenBecomeGuide,
  onGoToProfile
}) {
  const { t } = useTranslation();
  const isGuide = user?.role === 'guide';

  return (
    <aside
      className={`hidden md:flex sticky top-0 h-screen bg-white/95 backdrop-blur-md border-r border-teal-100 shadow-sm flex-col justify-between transition-all duration-300 z-30 shrink-0 ${
        collapsed ? 'w-20' : 'w-64'
      }`}
    >
      <div>
        <div className="h-16 px-4 border-b border-teal-50 flex items-center justify-between">
          <div onClick={() => setActiveTab('guides')} className="flex items-center gap-2.5 cursor-pointer overflow-hidden">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-teal-400 to-sky-500 flex items-center justify-center text-white shrink-0 shadow-sm">
              <Compass className="w-5 h-5" />
            </div>
            {!collapsed && (
              <div className="truncate">
                <div className="font-bold text-base text-slate-900 leading-none">{t('brandName')}</div>
                <div className="text-[10px] font-medium text-teal-600 mt-0.5">{t('brandSub')}</div>
              </div>
            )}
          </div>
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-teal-50 hover:text-teal-600 transition"
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        <nav className="p-3 space-y-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between px-3.5 py-3 rounded-2xl text-xs font-semibold transition-all ${
                  active ? 'bg-gradient-to-r from-teal-50 to-sky-50 text-teal-700 border border-teal-200/70' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-teal-600' : 'text-slate-400'}`} />
                  {!collapsed && <span>{t(item.labelKey)}</span>}
                </div>
                {!collapsed && item.badge && (
                  <span className="bg-sky-100 text-sky-700 text-[10px] px-1.5 py-0.5 rounded-full font-bold">{item.badge}</span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="p-3 border-t border-teal-50">
        {isGuide ? (
          !collapsed ? (
            <div className="bg-gradient-to-br from-teal-50 to-sky-50 rounded-2xl p-3.5 border border-teal-200/80">
              <p className="text-xs font-bold text-teal-900 mb-1">🏅 认证兼职地陪</p>
              <p className="text-[11px] font-mono text-teal-700 mb-3">编号：{user.guide_code}</p>
              <Button variant="soft" onClick={onGoToProfile} className="w-full">进入地陪工作台</Button>
            </div>
          ) : (
            <Button variant="soft" onClick={onGoToProfile} className="w-full" title="进入地陪工作台">
              <Award className="w-4 h-4" />
            </Button>
          )
        ) : !collapsed ? (
          <div className="bg-gradient-to-br from-teal-50 to-sky-50 rounded-2xl p-3.5 border border-teal-100">
            <p className="text-xs font-bold text-slate-800 mb-1">{t('sidebarCardTitle')}</p>
            <p className="text-[11px] text-slate-500 mb-3">上传本地生活技能，开启兼职接单。</p>
            <Button onClick={onOpenBecomeGuide} className="w-full">+ {t('btnBecomeGuide')}</Button>
          </div>
        ) : (
          <Button onClick={onOpenBecomeGuide} className="w-full"><UserPlus className="w-4 h-4" /></Button>
        )}
      </div>
    </aside>
  );
}
