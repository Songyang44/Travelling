import React from 'react';
import { User } from 'lucide-react';
import { useTranslation } from '../../i18n/LanguageContext';
export default function UserAvatarButton({ user, isActive, unreadCount = 0, compact = false, onClick }) {
  const { t } = useTranslation();

  return (
    <button
      onClick={onClick}
      title={user ? `${user.name} (${t('navProfile')})` : t('btnLogin')}
      className={`relative group flex items-center gap-2 rounded-2xl p-1 ${compact ? 'pr-1' : 'pr-2.5'} border transition-all shrink-0 whitespace-nowrap ${
        isActive
          ? 'bg-teal-50 border-teal-300 shadow-sm'
          : 'bg-white/95 hover:bg-sky-50/80 border-teal-100 hover:border-teal-300'
      }`}
    >
      <div className="relative w-8 h-8 rounded-xl overflow-hidden flex items-center justify-center bg-gradient-to-br from-teal-100 to-sky-100 text-teal-700 border border-teal-200/80 shrink-0">
        {user ? (
          <img src={user.avatar_url} alt={user.name} className="w-full h-full object-cover" />
        ) : (
          <User className="w-4 h-4 text-teal-600 group-hover:scale-110 transition" />
        )}
        {user && (
          <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-white" />
        )}
      </div>

      {unreadCount > 0 && (
        <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center shadow-sm">
          {unreadCount > 99 ? '99+' : unreadCount}
        </span>
      )}

      {!compact && (
        <div className="text-left hidden xl:block max-w-[84px]">
          <div className="text-xs font-bold text-slate-800 truncate leading-tight">
            {user ? user.name.split(' ')[0] : t('btnLogin')}
          </div>
          <div className="text-[10px] font-medium text-teal-600 truncate mt-0.5">
            {user ? (user.role === 'guide' ? t('roleGuide') : t('roleTraveler')) : t('notLoggedIn')}
          </div>
        </div>
      )}
    </button>
  );
}
