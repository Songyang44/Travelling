import React, { useState, useMemo } from 'react';
import { Sparkles, Plus, MapPin, Calendar, Briefcase, HandCoins, Search } from 'lucide-react';
import { useTranslation } from '../i18n/LanguageContext';
import { formatCurrency } from '../utils/formatters';
import { filterBountiesByKeyword } from '../utils/filters';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import SearchInput from '../components/ui/SearchInput';

export default function BountiesView({ bounties, onOpenPostBounty, onOpenBidModal, onOpenUserProfile }) {
  const { t, td } = useTranslation();
  const [keyword, setKeyword] = useState('');

  const filteredBounties = useMemo(
    () => filterBountiesByKeyword(bounties, keyword),
    [bounties, keyword]
  );

  return (
    <section className="space-y-6">
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-teal-100 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <Badge tone="sky" className="mb-2">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{t('bountyC2bTag')}</span>
            </Badge>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900">{t('bountyTitle')}</h2>
            <p className="text-sm text-slate-500 mt-1">{t('bountyDesc')}</p>
          </div>
          <Button size="lg" onClick={onOpenPostBounty}>
            <Plus className="w-4 h-4" />
            <span>{t('btnPostBounty')}</span>
          </Button>
        </div>

        {/* 地陪专属悬赏关键词搜索栏 */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2 border-t border-slate-100">
          <SearchInput
            value={keyword}
            onChange={setKeyword}
            placeholder={t('bountiesSearchPlaceholder')}
            className="flex-1"
          />
          <span className="text-xs text-slate-500 shrink-0">
            {t('bountyMatchPrefix')}<strong className="text-teal-700">{filteredBounties.length}</strong> {t('bountyMatchUnit') ? ' ' + t('bountyMatchUnit') : ''}
          </span>
        </div>
      </div>

      {filteredBounties.length === 0 ? (
        <div className="bg-white rounded-3xl p-12 text-center border border-teal-100">
          <Search className="w-10 h-10 text-teal-300 mx-auto mb-3" />
          <p className="text-slate-600 font-medium mb-3">{keyword && String(keyword).trim() ? t('bountyNoMatch', { query: keyword }) : t('emptyBountiesTitle')}</p>
          <Button variant="soft" onClick={() => setKeyword('')}>{t('btnClearSearch')}</Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {filteredBounties.map((bounty) => (
            <div key={bounty.id} className="bg-white rounded-3xl p-6 border border-teal-100 shadow-sm flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-4 mb-3">
                  <Badge tone="teal" className="text-xs">
                    <MapPin className="w-3.5 h-3.5" />
                    {td(bounty.city)}
                  </Badge>
                  <div className="text-right">
                    <span className="text-[11px] text-slate-400 block">{t('bountyTotalBudgetText')}</span>
                    <span className="text-xl font-bold text-teal-600">{formatCurrency(bounty.budget)}</span>
                  </div>
                </div>

                <h3 className="text-lg font-bold text-slate-900 mb-2">{td(bounty.title)}</h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed mb-4">{td(bounty.description)}</p>

                <div className="bg-sky-50/60 border border-sky-100 rounded-2xl p-3.5 space-y-1.5 text-xs text-slate-600 mb-4">
                  <div className="flex items-center gap-2"><Calendar className="w-3.5 h-3.5 text-sky-500" /><span><strong>{t('bountyDatesLabel')}</strong>{td(bounty.travel_dates)}</span></div>
                  <div className="flex items-center gap-2"><Briefcase className="w-3.5 h-3.5 text-teal-500" /><span><strong>{t('bountyReqLabel')}</strong>{td(bounty.requirements)}</span></div>
                  <div className="text-slate-500">
                    {t('bountyAuthorLabel')}
                    <button
                      type="button"
                      onClick={() => onOpenUserProfile && onOpenUserProfile({ name: bounty.traveler_name, role: 'traveler', city: bounty.city })}
                      className="font-bold text-teal-700 hover:underline cursor-pointer"
                      title="点击查看 TA 的主页并私聊"
                    >
                      {td(bounty.traveler_name)}
                    </button>
                  </div>
                </div>

                {bounty.bids.length > 0 && (
                  <div className="mb-4 space-y-2">
                    <p className="text-[11px] font-bold text-slate-500 uppercase">{t('receivedBidsTitle', { count: bounty.bids.length })}</p>
                    {bounty.bids.map((bid) => (
                      <div key={bid.id} className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200/70 text-xs">
                        <div className="flex justify-between font-bold text-slate-800 mb-1">
                          <button
                            type="button"
                            onClick={() => onOpenUserProfile && onOpenUserProfile({ linked_guide_id: bid.guide_id, name: bid.guide_name, role: 'guide' })}
                            className="hover:text-teal-600 hover:underline cursor-pointer"
                          >
                            {bid.guide_name} (★{bid.guide_rating})
                          </button>
                          <span className="text-teal-700">报价 {formatCurrency(bid.proposed_price, '')}</span>
                        </div>
                        <p className="text-slate-600">{td(bid.pitch)}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
                <span className="text-xs text-slate-500">已有 <strong className="text-slate-800">{bounty.bids.length}</strong> 位地陪投标</span>
                <Button variant="dark" onClick={() => onOpenBidModal(bounty)}>
                  <HandCoins className="w-3.5 h-3.5" />
                  <span>{t('bountyBidAsGuideBtn')}</span>
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
