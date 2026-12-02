import React from 'react';
import { User } from 'lucide-react';
import { useTranslation } from '../../i18n/LanguageContext';
import { NAV_ITEMS } from '../../constants/options';

/**
 * 响应式移动端底部导航栏（仅在中小屏幕显示，确保手机和平板端操作顺手）
 */
export default function MobileBottomNav({ activeTab, setActiveTab, user, onAvatarClick }) {
  const { t } = useTranslation();

  return (
    <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-teal-100 shadow-[0_-4px_20px_rgba(15,23,42,0.06)] px-2 py-1.5">
      <div className="grid grid-cols-5 gap-1 max-w-md mx-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center py-1.5 rounded-xl transition ${
                active ? 'text-teal-600 bg-teal-50/80 font-bold' : 'text-slate-500'
              }`}
            >
              <Icon className="w-4 h-4 mb-0.5" />
              <span className="text-[10px] leading-none truncate max-w-full">{t(item.labelKey)}</span>
            </button>
          );
        })}

        <button
          onClick={onAvatarClick}
          className={`flex flex-col items-center justify-center py-1.5 rounded-xl transition ${
            activeTab === 'profile' ? 'text-teal-600 bg-teal-50/80 font-bold' : 'text-slate-500'
          }`}
        >
          {user ? (
            <img src={user.avatar_url} alt={user.name} className="w-4 h-4 rounded-full object-cover mb-0.5 border border-teal-300" />
          ) : (
            <User className="w-4 h-4 mb-0.5" />
          )}
          <span className="text-[10px] leading-none">{user ? t('navProfile') : t('btnLogin')}</span>
        </button>
      </div>
    </nav>
  );
}
