import React from 'react';
import { ShieldCheck, SlidersHorizontal, Award, Search, Star, MapPin, AlertTriangle, Car } from 'lucide-react';
import { useTranslation } from '../i18n/LanguageContext';
import { CITY_OPTIONS, LANGUAGE_OPTIONS, TAG_OPTIONS, BUDGET_OPTIONS } from '../constants/options';
import { isGuideSuspended, formatCurrency } from '../utils/formatters';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import { SelectField } from '../components/ui/FormField';
import SearchInput from '../components/ui/SearchInput';

export default function GuidesView({
  guides,
  filters,
  updateFilter,
  resetFilters,
  onSelectGuide,
  onOpenUserProfile,
  onGoToBounties
}) {
  const { t, td } = useTranslation();

  return (
    <section className="space-y-8">
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-teal-600 via-teal-500 to-sky-500 p-6 sm:p-10 text-white shadow-lg">
        <div className="max-w-2xl mb-6">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-emerald-50 text-xs font-medium mb-4">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-200" />
            <span>{t('heroBadge')}</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-bold tracking-tight mb-3">{t('heroTitle')}</h1>
          <p className="text-teal-50/95 text-sm sm:text-base">{t('heroDesc')}</p>
        </div>

        <div className="bg-white/95 backdrop-blur-md rounded-2xl p-4 text-slate-800 shadow-xl space-y-3">
          {/* 关键词搜索框：支持搜地陪姓名、城市、车型、技能标签、简介 */}
          <SearchInput
            value={filters.keyword}
            onChange={(val) => updateFilter('keyword', val)}
            placeholder={t('guidesSearchPlaceholder')}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <SelectField
              label={t('filterCity')}
              value={filters.city}
              onChange={(e) => updateFilter('city', e.target.value)}
              options={[{ value: 'all', label: `${t('filterAllCities')}` }, ...CITY_OPTIONS]}
            />
            <SelectField
              label={t('filterLang')}
              value={filters.lang}
              onChange={(e) => updateFilter('lang', e.target.value)}
              options={[{ value: 'all', label: `${t('filterAllLangs')}` }, ...LANGUAGE_OPTIONS]}
            />
            <SelectField
              label={t('filterTag')}
              value={filters.tag}
              onChange={(e) => updateFilter('tag', e.target.value)}
              options={[{ value: 'all', label: `${t('filterAllTags')}` }, ...TAG_OPTIONS]}
            />
            <SelectField
              label={t('filterBudget')}
              value={filters.maxPrice}
              onChange={(e) => updateFilter('maxPrice', Number(e.target.value))}
              options={BUDGET_OPTIONS}
            />
            <div className="flex items-end">
              <Button variant="soft" onClick={resetFilters} className="w-full py-2.5">
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>{t('filterResetBtn')}</span>
              </Button>
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-bold text-slate-800">{t('guidesOnlineTitle')}</h2>
          <Badge tone="teal">{guides.length} 位可选</Badge>
        </div>
        <Badge tone="sky" className="px-3.5 py-1.5 text-xs">
          <Award className="w-4 h-4 text-sky-500" />
          <span>{t('guidesQualityGuard')}</span>
        </Badge>
      </div>

      {guides.length === 0 ? (
        <div className="bg-white rounded-3xl p-12 text-center border border-teal-100">
          <Search className="w-10 h-10 text-teal-300 mx-auto mb-3" />
          <p className="text-slate-600 font-medium mb-3">暂无匹配该关键词或条件的地陪</p>
          <div className="flex justify-center gap-2">
            <Button variant="secondary" onClick={resetFilters}>清空搜索与筛选</Button>
            <Button onClick={onGoToBounties}>去发布悬赏单</Button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {guides.map((guide) => {
            const suspended = isGuideSuspended(guide);
            return (
              <div
                key={guide.id}
                className={`bg-white rounded-3xl border transition-all duration-300 flex flex-col justify-between overflow-hidden ${
                  suspended ? 'border-rose-200 opacity-75' : 'border-teal-100/90 hover:border-teal-300 shadow-sm hover:shadow-xl'
                }`}
              >
                <div className="p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div
                      onClick={() => onOpenUserProfile && onOpenUserProfile({ id: guide.id, linked_guide_id: guide.id, name: guide.full_name })}
                      className="flex items-center gap-3.5 cursor-pointer group"
                      title="点击查看 TA 的个人主页"
                    >
                      <img src={guide.avatar_url} alt={guide.full_name} className="w-16 h-16 rounded-2xl object-cover border-2 border-teal-50 group-hover:border-teal-300 transition" />
                      <div>
                        <div className="flex items-center gap-1.5">
                          <h3 className="font-bold text-base text-slate-900 group-hover:text-teal-600 transition">{guide.full_name}</h3>
                          {guide.is_verified && <ShieldCheck className="w-4 h-4 text-teal-500" />}
                        </div>
                        <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                          <MapPin className="w-3 h-3 text-sky-500" />
                          <span>{td(guide.country)} · {td(guide.city)}</span>
                        </p>
                        <p className="text-[11px] text-teal-700/80 mt-0.5">{td(guide.tagline)}</p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <Badge tone={suspended ? 'rose' : 'amber'} className="text-xs">
                        <Star className="w-3.5 h-3.5 fill-current" />
                        <span>{guide.rating.toFixed(1)}</span>
                      </Badge>
                      <p className="text-[11px] text-slate-400 mt-1">{guide.review_count} {t('guidesReviewsUnit')}</p>
                    </div>
                  </div>

                  {suspended && (
                    <div className="mt-3 px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-[11px] text-rose-600 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>{t('suspendedBanner')}</span>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-1.5 mt-4">
                    <Badge tone={guide.has_car ? 'emerald' : 'sky'}>
                      <Car className="w-3 h-3" />
                      <span>{guide.has_car ? td(guide.vehicle_model) : t('guidesTransitText')}</span>
                    </Badge>
                    {guide.tags.map((tag) => (
                      <Badge key={td(tag)} tone="slate">{td(tag)}</Badge>
                    ))}
                  </div>

                  <p className="text-xs text-slate-500 mt-3">
                    <strong className="text-slate-700">{t('guidesLangPrefix')}</strong>{guide.languages.map((l) => td(l)).join(' / ')}
                  </p>
                  <p className="text-xs text-slate-600 mt-2 leading-relaxed line-clamp-2">{td(guide.bio)}</p>
                </div>

                <div className="px-5 py-4 bg-gradient-to-r from-emerald-50/50 to-sky-50/50 border-t border-teal-100/60 flex items-center justify-between">
                  <div>
                    <span className="text-lg font-bold text-slate-900">{formatCurrency(guide.daily_rate, '')}</span>
                    <span className="text-xs text-slate-400 ml-1">USD {t('perDay')}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button variant="secondary" size="sm" onClick={() => onSelectGuide({ guide, mode: 'chat' })}>
                      {t('btnChat')}
                    </Button>
                    <Button disabled={suspended} size="sm" onClick={() => onSelectGuide({ guide, mode: 'book' })}>
                      {suspended ? t('btnSuspended') : t('btnBook')}
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
