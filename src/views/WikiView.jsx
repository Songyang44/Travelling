import React from 'react';
import { Calendar, Sparkles, ChevronRight } from 'lucide-react';
import { useTranslation } from '../i18n/LanguageContext';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';

export default function WikiView({ destinations, guides, onExploreCityGuides }) {
  const { t, td, locale: activeLocale } = useTranslation();

  return (
    <section className="space-y-6">
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-teal-100 shadow-sm">
        <span className="text-xs font-bold text-teal-600 uppercase tracking-wider">Official Destination Knowledge Base</span>
        <h2 className="text-2xl font-bold text-slate-900 mt-1">{t('wikiTitle')}</h2>
        <p className="text-sm text-slate-500 mt-1">{t('wikiDesc')}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {destinations.map((dest) => {
          const localCount = guides.filter((g) => g.city === dest.city && g.status === 'active').length;
          return (
            <div key={dest.id} className="bg-white rounded-3xl overflow-hidden border border-teal-100 shadow-sm flex flex-col justify-between">
              <div>
                <div className="relative h-56">
                  <img src={dest.cover_url} alt={td(dest.city)} className="w-full h-full object-cover" />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-900/80 via-slate-900/20 to-transparent flex flex-col justify-end p-6 text-white">
                    <span className="text-xs font-medium text-teal-300">{td(dest.country)}</span>
                    <div className="flex items-baseline gap-2">
                      <h3 className="text-2xl font-bold">{td(dest.city)}</h3>
                      {activeLocale !== 'en' && <span className="text-sm text-slate-300">{dest.english_name}</span>}
                    </div>
                  </div>
                </div>

                <div className="p-6 space-y-5">
                  <div className="bg-emerald-50/70 border border-emerald-200/70 rounded-2xl p-4">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
                        <Calendar className="w-4 h-4 text-teal-600" />
                        <span>{t('bestSeasonTitle')}</span>
                      </span>
                      <div className="flex gap-1">
                        {dest.best_months.map((m) => (
                          <span key={m} className="px-2 py-0.5 rounded-md bg-teal-500 text-white text-[10px] font-bold">{td(m)}</span>
                        ))}
                      </div>
                    </div>
                    <p className="text-xs text-emerald-900/80 leading-relaxed">{td(dest.season_summary)}</p>
                  </div>

                  <div>
                    <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-sky-500" />
                      <span>{t('festivalsTitle')}</span>
                    </h4>
                    <div className="space-y-2">
                      {dest.festivals.map((fest) => (
                        <div key={td(fest.name)} className="flex items-start justify-between gap-3 p-3 rounded-xl bg-sky-50/60 border border-sky-100 text-xs">
                          <div>
                            <div className="font-bold text-slate-800">{td(fest.name)}</div>
                            <div className="text-slate-500 mt-0.5">{td(fest.highlight)}</div>
                          </div>
                          <Badge tone="sky" className="shrink-0">{td(fest.date)}</Badge>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-1">{t('tipsTitle')}</h4>
                    <p className="text-xs text-slate-600 leading-relaxed">{td(dest.essential_tips)}</p>
                  </div>
                </div>
              </div>

              <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
                <div className="text-xs text-slate-600">
                  {t('wikiLocalGuidesPrefix')}<strong className="text-teal-700 ml-1">{t('wikiOnlineCount', { count: localCount })}</strong>
                </div>
                <Button onClick={() => onExploreCityGuides(dest.city)}>
                  <span>{t('btnViewCityGuides', { city: td(dest.city) })}</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
