import React from 'react';
import { LayoutTemplate, PanelLeft, Globe, Database, Receipt, UserPlus } from 'lucide-react';
import { useTranslation } from '../../i18n/LanguageContext';
import Button from '../ui/Button';
import UserAvatarButton from '../ui/UserAvatarButton';

export default function UtilityBar({
  navLayout,
  setNavLayout,
  bookingsCount,
  unreadCount = 0,
  user,
  isProfileActive,
  onAvatarClick,
  onOpenSupabase,
  onOpenOrders,
  onOpenBecomeGuide,
  onNotify
}) {
  const { locale, setLocale, t } = useTranslation();

  return (
    <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 flex-nowrap">
      {/* 紧凑型布局切换器（仅图标 + tooltip，节省顶部空间） */}
      <div
        className="hidden sm:inline-flex items-center bg-sky-50/90 border border-sky-200/80 rounded-xl p-0.5"
        title="切换顶部/侧边导航栏"
      >
        <button
          onClick={() => setNavLayout('top')}
          title={t('layoutTop')}
          className={`p-1.5 rounded-lg transition ${
            navLayout === 'top' ? 'bg-white text-teal-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <LayoutTemplate className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => setNavLayout('sidebar')}
          title={t('layoutSide')}
          className={`p-1.5 rounded-lg transition ${
            navLayout === 'sidebar' ? 'bg-white text-teal-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          <PanelLeft className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* 紧凑多语言切换器 */}
      <div className="relative inline-flex items-center">
        <Globe className="w-3.5 h-3.5 text-sky-600 absolute left-2 pointer-events-none" />
        <select
          aria-label="Language"
          value={(locale || 'zh').split('-')[0]}
          onChange={(e) => {
            setLocale(e.target.value);
            onNotify(t('langSwitched', { lang: e.target.value.toUpperCase() }), 'info');
          }}
          className="appearance-none bg-white border border-sky-200/90 hover:border-teal-400 text-slate-700 text-xs font-semibold rounded-xl pl-6 pr-2.5 py-1.5 focus:outline-none cursor-pointer transition"
        >
          <option value="zh">中文</option>
          <option value="en">EN</option>
          <option value="ja">日本語</option>
        </select>
      </div>

      {/* Supabase 接口图标按钮 */}
      <button
        onClick={onOpenSupabase}
        title={t('btnSupabase')}
        className="p-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/70 transition shrink-0"
      >
        <Database className="w-4 h-4" />
      </button>

      {/* 托管订单图标按钮（带角标） */}
      <button
        onClick={onOpenOrders}
        title={t('btnOrders')}
        className="relative p-2 rounded-xl bg-white hover:bg-sky-50 text-slate-700 border border-slate-200 transition shrink-0"
      >
        <Receipt className="w-4 h-4 text-sky-600" />
        {bookingsCount > 0 && (
          <span className="absolute -top-1 -right-1 bg-teal-500 text-white text-[10px] font-bold px-1.5 rounded-full leading-4">
            {bookingsCount}
          </span>
        )}
      </button>

      {/* 成为地陪按钮（地陪登录后不再显示“成为地陪”，仅显示专属唯一地陪编号） */}
      {user?.role === 'guide' ? (
        <Button
          variant="soft"
          size="sm"
          onClick={onAvatarClick}
          className="whitespace-nowrap shrink-0 font-mono"
          title="您已是认证兼职地陪，点击查看地陪工作台"
        >
          <span>🏅 {user.guide_code || '认证地陪'}</span>
        </Button>
      ) : (
        <Button variant="primary" size="sm" onClick={onOpenBecomeGuide} className="whitespace-nowrap shrink-0">
          <UserPlus className="w-3.5 h-3.5" />
          <span className="hidden sm:inline whitespace-nowrap">{t('btnBecomeGuide')}</span>
        </Button>
      )}

      <div className="h-5 w-px bg-teal-100 mx-0.5 hidden sm:block" />

      {/* 右上角：个人头像入口 */}
      <UserAvatarButton
        user={user}
        isActive={isProfileActive}
        unreadCount={unreadCount}
        onClick={onAvatarClick}
      />
    </div>
  );
}
