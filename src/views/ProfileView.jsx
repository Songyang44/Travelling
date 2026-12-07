import React, { useState, useEffect } from 'react';
import {
  Receipt,
  History,
  Users,
  Wallet,
  LogOut,
  Repeat,
  MapPin,
  Star,
  MessageSquare,
  ArrowUpRight,
  ShieldCheck,
  CreditCard,
  Edit3,
  Save,
  PlayCircle,
  Clock,
  CheckCircle2,
  Award
} from 'lucide-react';
import { CITY_OPTIONS, CITY_COUNTRY_MAP, TAG_OPTIONS } from '../constants/options';
import { formatCurrency } from '../utils/formatters';
import { getChatPeerId } from '../services/chatService';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import { InputField, SelectField, TextareaField } from '../components/ui/FormField';

import { useTranslation } from '../i18n/LanguageContext';

/**
 * “我的”个人主页视图：
 * - 游客 (traveler)：订单、银行卡支付账户、浏览历史（论坛帖子）、联系人、以及【升级认证为地陪】入口
 * - 地陪 (guide)：三态接单管理（正在进行 / 即将进行 / 已经完成）、浏览历史、联系人、账户与银行卡提现、以及【资料编辑】
 */
export default function ProfileView({
  user,
  bookings,
  posts,
  guides,
  viewedPostIds,
  contactedGuideIds,
  contactedTravelers = [],
  realtimeContacts = [],
  unreadCounts = {},
  totalUnread = 0,
  chatLogs,
  onStartOrderService,
  onRateOrder,
  onSelectGuide,
  onStartDirectChat,
  onOpenUserProfile,
  onGoToForum,
  onOpenBecomeGuide,
  onBindBankCard,
  onWithdraw,
  onUpdateProfile,
  onLogout
}) {
  const { t } = useTranslation();
  const [activeSubTab, setActiveSubTab] = useState('orders');
  const [guideOrderFilter, setGuideOrderFilter] = useState('in_progress'); // 'in_progress' | 'escrow_held' | 'completed' | 'my_trips'
  const [isSaving, setIsSaving] = useState(false);

  // 银行卡绑定表单状态（游客与地陪通用）
  const [bankForm, setBankForm] = useState({
    bank_name: user.bank_card?.bank_name || '',
    card_number: '',
    holder_name: user.bank_card?.holder_name || user.name || ''
  });
  const [bindingCard, setBindingCard] = useState(false);

  const isGuide = user.role === 'guide';

  // 地陪自己接过的所有订单
  const guideReceivedBookings = isGuide
    ? bookings.filter((ord) => ord.guide_id === user.linked_guide_id)
    : [];

  // 作为出行者预约其他地陪的订单（地陪也可以像其他旅行者一样预约别人带玩）
  const travelerBookedOrders = bookings.filter(
    (ord) => ord.traveler_id === user.id && ord.guide_id !== user.linked_guide_id
  );

  const displayBookings = isGuide
    ? guideReceivedBookings
    : bookings.filter((ord) => !ord.traveler_id || ord.traveler_id === user.id);

  // 地陪三态订单分类统计
  const ongoingOrders = guideReceivedBookings.filter((o) => o.status === 'in_progress');
  const upcomingOrders = guideReceivedBookings.filter((o) => o.status === 'escrow_held');
  const completedOrders = guideReceivedBookings.filter((o) => o.status === 'completed');

  const filteredGuideOrders =
    guideOrderFilter === 'in_progress'
      ? ongoingOrders
      : guideOrderFilter === 'escrow_held'
      ? upcomingOrders
      : guideOrderFilter === 'completed'
      ? completedOrders
      : travelerBookedOrders;

  const [formState, setFormState] = useState({
    name: user.name || '',
    city: user.city || '奥克兰',
    avatar_url: user.avatar_url || '',
    tagline: user.tagline || '',
    daily_rate: user.daily_rate || 160,
    has_car: user.has_car ? 'true' : 'false',
    vehicle_model: user.vehicle_model || '',
    languages: (user.languages || ['中文', '英语']).join(', '),
    tags: user.tags || ['司机兼导游'],
    bio: user.bio || ''
  });

  useEffect(() => {
    setFormState({
      name: user.name || '',
      city: user.city || '奥克兰',
      avatar_url: user.avatar_url || '',
      tagline: user.tagline || '',
      daily_rate: user.daily_rate || 160,
      has_car: user.has_car ? 'true' : 'false',
      vehicle_model: user.vehicle_model || '',
      languages: (user.languages || ['中文', '英语']).join(', '),
      tags: user.tags || ['司机兼导游'],
      bio: user.bio || ''
    });
    setBankForm({
      bank_name: user.bank_card?.bank_name || '',
      card_number: '',
      holder_name: user.bank_card?.holder_name || user.name || ''
    });
  }, [user]);

  const contactedGuides = contactedGuideIds
    .map((id) => guides.find((g) => g.id === id || g.user_id === id))
    .filter(Boolean);

  // 合并实时私信联系人与本地联系过的用户（按通信 peerId 去重，排除已在地陪卡片中显示的）
  const guidePeerIdSet = new Set(contactedGuides.map((g) => getChatPeerId(g)));
  const mergedNonGuideContacts = [];
  const seenContactIds = new Set();

  [...realtimeContacts, ...contactedTravelers].forEach((person) => {
    const pid = getChatPeerId(person);
    if (!pid || guidePeerIdSet.has(pid) || seenContactIds.has(pid)) return;
    seenContactIds.add(pid);
    mergedNonGuideContacts.push(person);
  });

  const tabs = [
    { id: 'orders', label: isGuide ? t('profileTabGuideOrders') : t('profileTabMyTrips'), icon: Receipt, count: displayBookings.length },
    ...(!isGuide
      ? [{ id: 'bank_card', label: t('profileTabBankCard'), icon: CreditCard, count: user.bank_card ? 1 : 0 }]
      : []),
    { id: 'history', label: t('profileTabHistory'), icon: History, count: viewedPostIds.length },
    {
      id: 'contacts',
      label: totalUnread > 0 ? `联系人 (${totalUnread}条未读)` : t('profileTabContacts'),
      icon: Users,
      count: contactedGuides.length + mergedNonGuideContacts.length
    },
    ...(isGuide
      ? [
          { id: 'account', label: t('profileTabWallet'), icon: Wallet, count: null },
          { id: 'edit_profile', label: t('profileTabEdit'), icon: Edit3, count: null }
        ]
      : [])
  ];

  const currentTab =
    !isGuide && (activeSubTab === 'account' || activeSubTab === 'edit_profile')
      ? 'orders'
      : isGuide && activeSubTab === 'bank_card'
      ? 'account'
      : activeSubTab;

  const viewedPosts = viewedPostIds
    .map((id) => posts.find((p) => p.id === id))
    .filter(Boolean);

  const toggleTag = (tagValue) => {
    setFormState((prev) => {
      const exists = prev.tags.includes(tagValue);
      return {
        ...prev,
        tags: exists ? prev.tags.filter((t) => t !== tagValue) : [...prev.tags, tagValue]
      };
    });
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const hasCarBool = formState.has_car === 'true';
      await onUpdateProfile({
        name: formState.name.trim(),
        city: formState.city,
        country: CITY_COUNTRY_MAP[formState.city] || user.country || '海外',
        avatar_url: formState.avatar_url.trim() || user.avatar_url,
        tagline: formState.tagline.trim(),
        daily_rate: Number(formState.daily_rate),
        has_car: hasCarBool,
        vehicle_model: hasCarBool ? formState.vehicle_model.trim() : '公共交通/徒步向导',
        languages: formState.languages
          .split(/[,，]/)
          .map((s) => s.trim())
          .filter(Boolean),
        tags: formState.tags,
        bio: formState.bio.trim()
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleBankCardSubmit = async (e) => {
    e.preventDefault();
    setBindingCard(true);
    try {
      await onBindBankCard(bankForm);
      setBankForm((prev) => ({ ...prev, card_number: '' }));
    } finally {
      setBindingCard(false);
    }
  };

  return (
    <section className="space-y-6">
      {/* 顶部个人名片横幅（响应式布局） */}
      <div className="bg-white rounded-3xl p-5 sm:p-8 border border-teal-100 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className="relative shrink-0">
            <img
              src={user.avatar_url}
              alt={user.name}
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border-2 border-teal-100 shadow-sm"
            />
            <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-emerald-400 border-2 border-white" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 truncate">{user.name}</h1>
              <Badge tone={isGuide ? 'teal' : 'sky'}>
                {isGuide ? t('roleGuide') : '带玩游客'}
              </Badge>
              {isGuide && user.guide_code && (
                <Badge tone="amber" className="font-mono">
                  唯一编号：{user.guide_code}
                </Badge>
              )}
              <Badge tone={user.bank_card ? 'emerald' : 'rose'}>
                <CreditCard className="w-3 h-3" />
                <span>{user.bank_card ? `已绑卡 (${user.bank_card.card_number.slice(-4)})` : '未绑定银行卡'}</span>
              </Badge>
            </div>
            <p className="text-xs text-slate-500 mt-1 truncate">
              {user.email} · <MapPin className="w-3 h-3 inline text-sky-500" /> {user.city} · 加入于 {user.joined_at}
            </p>
            {isGuide && user.tagline && (
              <p className="text-xs text-teal-700 font-medium mt-1">{user.tagline}</p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!isGuide && (
            <Button variant="primary" size="sm" onClick={onOpenBecomeGuide}>
              <Award className="w-3.5 h-3.5" />
              <span>升级认证为地陪</span>
            </Button>
          )}
          {isGuide && (
            <Button variant="primary" size="sm" onClick={() => setActiveSubTab('edit_profile')}>
              <Edit3 className="w-3.5 h-3.5" />
              <span>编辑资料</span>
            </Button>
          )}
          <Button variant="secondary" size="sm" onClick={onLogout}>
            <LogOut className="w-3.5 h-3.5 text-rose-500" />
            <span>{t('btnLogout')}</span>
          </Button>
        </div>
      </div>

      {/* 子模块切换标签栏 */}
      <div className="bg-white rounded-2xl p-1.5 border border-teal-100 shadow-sm flex items-center gap-1 overflow-x-auto">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = currentTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveSubTab(tab.id)}
              className={`flex-1 min-w-[96px] flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-bold transition whitespace-nowrap ${
                active
                  ? 'bg-gradient-to-r from-teal-500 to-sky-500 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-sky-50 hover:text-teal-700'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{tab.label}</span>
              {tab.count !== null && (
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${active ? 'bg-white/25 text-white' : 'bg-slate-100 text-slate-600'}`}>
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* 子模块 1：订单（地陪分为：正在进行 / 即将进行 / 已经完成 三大类） */}
      {currentTab === 'orders' && (
        <div className="bg-white rounded-3xl p-5 sm:p-7 border border-teal-100 shadow-sm space-y-5">
          {/* 地陪专属：三种接单状态 + 我预约的出行订单切换选项卡 */}
          {isGuide && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3 bg-slate-50 p-1.5 rounded-2xl border border-slate-200/70">
              <button
                type="button"
                onClick={() => setGuideOrderFilter('in_progress')}
                className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-xs font-bold transition ${
                  guideOrderFilter === 'in_progress'
                    ? 'bg-white text-sky-700 shadow-sm border border-sky-200'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <PlayCircle className="w-4 h-4 text-sky-500 shrink-0" />
                <span>正在进行 ({ongoingOrders.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setGuideOrderFilter('escrow_held')}
                className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-xs font-bold transition ${
                  guideOrderFilter === 'escrow_held'
                    ? 'bg-white text-amber-700 shadow-sm border border-amber-200'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Clock className="w-4 h-4 text-amber-500 shrink-0" />
                <span>即将进行 ({upcomingOrders.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setGuideOrderFilter('completed')}
                className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-xs font-bold transition ${
                  guideOrderFilter === 'completed'
                    ? 'bg-white text-emerald-700 shadow-sm border border-emerald-200'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>已经完成 ({completedOrders.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setGuideOrderFilter('my_trips')}
                className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-xs font-bold transition ${
                  guideOrderFilter === 'my_trips'
                    ? 'bg-white text-teal-700 shadow-sm border border-teal-200'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Receipt className="w-4 h-4 text-teal-500 shrink-0" />
                <span>我预约的 ({travelerBookedOrders.length})</span>
              </button>
            </div>
          )}

          {(isGuide ? filteredGuideOrders : displayBookings).length === 0 ? (
            <p className="text-center text-sm text-slate-400 py-12">
              {isGuide ? '当前分类下暂无订单记录' : '暂无订单记录'}
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(isGuide ? filteredGuideOrders : displayBookings).map((ord) => {
                const isIncomingGuideOrder = isGuide && guideOrderFilter !== 'my_trips';
                const statusBadge =
                  ord.status === 'in_progress'
                    ? { tone: 'sky', label: t('profileStatusInProgress') }
                    : ord.status === 'escrow_held'
                    ? { tone: 'amber', label: isIncomingGuideOrder ? '即将进行 (资金已托管)' : '资金托管中' }
                    : { tone: 'emerald', label: '已经完成结算' };

                return (
                  <div key={ord.id} className="p-4 sm:p-5 rounded-2xl border border-teal-100 bg-sky-50/30 flex flex-col justify-between gap-3">
                    <div>
                      <div className="flex justify-between items-start gap-2 mb-2">
                        <div>
                          <span className="text-[11px] font-mono text-slate-400">{ord.id}</span>
                          <h3 className="font-bold text-sm text-slate-900 mt-0.5">
                            {isIncomingGuideOrder
                              ? `${ord.city}行程 · 旅客：${ord.traveler_name || '带玩旅客'}`
                              : `${ord.city}地陪服务 · ${ord.guide_name}`}
                          </h3>
                        </div>
                        <Badge tone={statusBadge.tone}>{statusBadge.label}</Badge>
                      </div>
                      <p className="text-xs text-slate-600">
                        出行日期：{ord.start_date}（共 {ord.days} 天）
                      </p>
                      <p className="text-sm font-bold text-teal-700 mt-1">{formatCurrency(ord.total_amount)}</p>
                    </div>

                    {ord.status === 'completed' ? (
                      <div className="pt-2 border-t border-slate-200/70 text-xs text-slate-500">
                        {isIncomingGuideOrder ? '旅客评价：' : '已评价：'}
                        <strong className="text-amber-600">★ {ord.rating_given}.0 分</strong>（资金已结算）
                      </div>
                    ) : isIncomingGuideOrder ? (
                      ord.status === 'escrow_held' ? (
                        <div className="pt-3 border-t border-slate-200/70 flex items-center justify-between gap-2">
                          <span className="text-[11px] text-slate-500">旅客已付款托管，到达约定日期可签到出发：</span>
                          <Button
                            size="sm"
                            onClick={() => {
                              onStartOrderService && onStartOrderService(ord.id);
                              setGuideOrderFilter('in_progress');
                            }}
                          >
                            <PlayCircle className="w-3.5 h-3.5" />
                            <span>{t('profileBtnStartService')}</span>
                          </Button>
                        </div>
                      ) : (
                        <div className="pt-3 border-t border-slate-200/70 flex items-center justify-between text-xs text-sky-700">
                          <span>地陪带玩服务进行中，完成后由旅客确认结算</span>
                          <Badge tone="sky">服务中</Badge>
                        </div>
                      )
                    ) : (
                      <div className="pt-3 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-500">行程结束确认评价：</span>
                        <div className="flex gap-2">
                          <Button size="sm" onClick={() => onRateOrder(ord.id, ord.guide_id, 5)}>满意 (5分)</Button>
                          <Button variant="danger" size="sm" onClick={() => onRateOrder(ord.id, ord.guide_id, 1)}>差评 (1分)</Button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 游客专属子模块：银行卡绑定与交易账户 */}
      {!isGuide && currentTab === 'bank_card' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-gradient-to-br from-slate-800 via-slate-900 to-teal-950 text-white rounded-3xl p-6 sm:p-8 shadow-lg flex flex-col justify-between min-h-[210px]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-teal-300 tracking-wider uppercase">TripPal Pay</span>
              <CreditCard className="w-6 h-6 text-teal-300" />
            </div>
            {user.bank_card ? (
              <div className="my-4">
                <p className="text-xs text-slate-400">{user.bank_card.bank_name}</p>
                <p className="text-xl sm:text-2xl font-mono tracking-widest mt-1">{user.bank_card.card_number}</p>
              </div>
            ) : (
              <div className="my-4">
                <p className="text-base font-bold text-amber-300">{t('profileNotBound')}</p>
                <p className="text-xs text-slate-300 mt-1">根据平台资金安全规范，所有游客需绑定本人银行卡后方可预约地陪并进行资金托管支付。</p>
              </div>
            )}
            <div className="flex items-center justify-between text-xs text-slate-300 border-t border-white/10 pt-3">
              <span>持卡人：{user.bank_card?.holder_name || user.name}</span>
              <span className="text-emerald-300">{user.bank_card ? '● 已开通担保交易' : '○ 待验证'}</span>
            </div>
          </div>

          <div className="bg-white rounded-3xl p-6 sm:p-7 border border-teal-100 shadow-sm">
            <h3 className="text-base font-bold text-slate-900 mb-1">
              {user.bank_card ? '更换绑定银行卡' : '绑定银行卡以开启平台交易'}
            </h3>
            <p className="text-xs text-slate-500 mb-4">预约地陪时将从该卡划转资金至平台托管账户，行程结束前资金安全冻结。</p>

            <form onSubmit={handleBankCardSubmit} className="space-y-4">
              <InputField
                label="持卡人真实姓名"
                required
                value={bankForm.holder_name}
                onChange={(e) => setBankForm((p) => ({ ...p, holder_name: e.target.value }))}
                placeholder="请输入与银行卡一致的姓名"
              />
              <InputField
                label="开户银行名称"
                required
                value={bankForm.bank_name}
                onChange={(e) => setBankForm((p) => ({ ...p, bank_name: e.target.value }))}
                placeholder="例如：招商银行 / 中国银行 / ANZ / Chase"
              />
              <InputField
                label="银行卡号"
                required
                value={bankForm.card_number}
                onChange={(e) => setBankForm((p) => ({ ...p, card_number: e.target.value }))}
                placeholder="请输入 16~19 位银行卡号"
              />
              <Button type="submit" size="lg" disabled={bindingCard} className="w-full">
                <CreditCard className="w-4 h-4" />
                <span>{bindingCard ? '正在核验银行卡...' : user.bank_card ? '更新绑定银行卡' : '立即验证并绑定银行卡'}</span>
              </Button>
            </form>
          </div>
        </div>
      )}

      {/* 子模块 2：浏览历史（浏览过的论坛帖子内容） */}
      {currentTab === 'history' && (
        <div className="bg-white rounded-3xl p-5 sm:p-7 border border-teal-100 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">论坛帖子浏览历史</h2>
              <p className="text-xs text-slate-500 mt-0.5">展示您近期阅读过的社区游记与本地攻略</p>
            </div>
            <Button variant="soft" size="sm" onClick={onGoToForum}>
              <span>逛互动社区</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Button>
          </div>

          {viewedPosts.length === 0 ? (
            <p className="text-center text-sm text-slate-400 py-12">暂无浏览记录，去互动社区看看大家的旅行攻略吧</p>
          ) : (
            <div className="space-y-3">
              {viewedPosts.map((post) => (
                <div
                  key={post.id}
                  onClick={onGoToForum}
                  className="p-4 rounded-2xl border border-teal-100 hover:border-teal-300 bg-slate-50/40 hover:bg-sky-50/40 transition cursor-pointer flex flex-col sm:flex-row gap-4"
                >
                  {post.image_url && (
                    <img src={post.image_url} alt={post.title} className="w-full sm:w-32 h-28 sm:h-24 object-cover rounded-xl shrink-0" />
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <Badge tone="teal">{post.city}</Badge>
                      <span className="text-[11px] text-slate-400">#{post.category} · {post.created_at}</span>
                    </div>
                    <h3 className="font-bold text-sm text-slate-900 mb-1 truncate">{post.title}</h3>
                    <p className="text-xs text-slate-600 line-clamp-2">{post.content}</p>
                    <div className="mt-2 flex items-center gap-2 text-[11px] text-slate-500">
                      <span>作者：</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenUserProfile &&
                            onOpenUserProfile({
                              name: post.author_name,
                              avatar_url: post.author_avatar,
                              role: post.author_role,
                              linked_guide_id: post.linked_guide_id,
                              city: post.city
                            });
                        }}
                        className="font-bold text-teal-700 hover:underline cursor-pointer"
                      >
                        {post.author_name}
                      </button>
                      <span>· {post.likes_count} 赞 · {post.comments.length} 评论</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 子模块 3：联系人（联系过的地陪与实时私信好友） */}
      {currentTab === 'contacts' && (
        <div className="bg-white rounded-3xl p-5 sm:p-7 border border-teal-100 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">联系人（地陪与实时私聊好友）</h2>
              <p className="text-xs text-slate-500 mt-0.5">曾发起沟通的地陪，以及给您发过实时私信的旅客或地陪</p>
            </div>
            <Badge tone="sky">{contactedGuides.length + mergedNonGuideContacts.length} 位联系人</Badge>
          </div>

          {contactedGuides.length === 0 && mergedNonGuideContacts.length === 0 ? (
            <p className="text-center text-sm text-slate-400 py-12">您还没有联系过任何人</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {contactedGuides.map((guide) => {
                const peerId = getChatPeerId(guide);
                const logs = chatLogs[peerId] || [];
                const lastRow = logs[logs.length - 1];
                const lastMsg = lastRow?.content || lastRow?.text || '点击发起实时 IM 沟通...';
                const unread = unreadCounts[peerId] || 0;
                return (
                  <div key={guide.id} className="p-4 rounded-2xl border border-teal-100 bg-white hover:border-teal-300 transition flex items-start justify-between gap-3">
                    <div
                      onClick={() => onOpenUserProfile && onOpenUserProfile({ id: peerId, user_id: guide.user_id, linked_guide_id: guide.id, name: guide.full_name })}
                      className="flex items-start gap-3 min-w-0 cursor-pointer group"
                    >
                      <div className="relative shrink-0">
                        <img src={guide.avatar_url} alt={guide.full_name} className="w-12 h-12 rounded-2xl object-cover border border-teal-100" />
                        {unread > 0 && (
                          <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
                            {unread}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <h3 className="font-bold text-sm text-slate-900 group-hover:text-teal-600 truncate">{guide.full_name}</h3>
                          <Badge tone="teal">地陪</Badge>
                          <span className="text-xs font-bold text-amber-600 flex items-center gap-0.5">
                            <Star className="w-3 h-3 fill-current" /> {guide.rating.toFixed(1)}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500">{guide.country} · {guide.city} · {formatCurrency(guide.daily_rate, '')}/天</p>
                        <p className="text-xs text-slate-600 mt-1.5 line-clamp-1 bg-slate-50 px-2.5 py-1 rounded-lg">{lastMsg}</p>
                      </div>
                    </div>
                    <Button variant="soft" size="sm" onClick={() => onSelectGuide({ guide, mode: 'chat' })} className="shrink-0">
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>继续聊</span>
                    </Button>
                  </div>
                );
              })}

              {mergedNonGuideContacts.map((person) => {
                const peerId = getChatPeerId(person);
                const logs = chatLogs[peerId] || [];
                const lastRow = logs[logs.length - 1];
                const lastMsg = lastRow?.content || lastRow?.text || '点击继续实时私聊...';
                const unread = unreadCounts[peerId] || 0;
                return (
                  <div key={peerId} className="p-4 rounded-2xl border border-sky-100 bg-white hover:border-sky-300 transition flex items-start justify-between gap-3">
                    <div
                      onClick={() => onOpenUserProfile && onOpenUserProfile(person)}
                      className="flex items-start gap-3 min-w-0 cursor-pointer group"
                    >
                      <div className="relative shrink-0">
                        <img src={person.avatar_url} alt={person.name} className="w-12 h-12 rounded-2xl object-cover border border-sky-100" />
                        {unread > 0 && (
                          <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
                            {unread}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <h3 className="font-bold text-sm text-slate-900 group-hover:text-teal-600 truncate">{person.name}</h3>
                          <Badge tone={person.role === 'guide' ? 'teal' : 'sky'}>
                            {person.role === 'guide' ? '认证地陪' : '带玩用户'}
                          </Badge>
                        </div>
                        <p className="text-[11px] text-slate-500">{person.city || '实时私信好友'}</p>
                        <p className="text-xs text-slate-600 mt-1.5 line-clamp-1 bg-slate-50 px-2.5 py-1 rounded-lg">{lastMsg}</p>
                      </div>
                    </div>
                    <Button variant="soft" size="sm" onClick={() => onStartDirectChat && onStartDirectChat(person)} className="shrink-0">
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>私聊</span>
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 子模块 4：账户与银行卡提现（仅地陪可见） */}
      {isGuide && currentTab === 'account' && user.account && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-gradient-to-br from-teal-500 to-sky-500 text-white rounded-3xl p-6 shadow-md">
              <p className="text-xs text-teal-50">可提现余额</p>
              <p className="text-3xl font-bold mt-2">{formatCurrency(user.account.available_balance, '')}</p>
              <p className="text-[11px] text-teal-100 mt-1">USD · 提现至：{user.account.payout_method}</p>
              <Button
                variant="secondary"
                size="sm"
                disabled={!user.account.available_balance || !user.bank_card}
                onClick={onWithdraw}
                className="mt-4 w-full text-teal-700"
              >
                {!user.bank_card
                  ? '请先在下方绑定银行卡'
                  : user.account.available_balance > 0
                  ? '申请全部提现至银行卡'
                  : '当前无可提现余额'}
              </Button>
            </div>

            <div className="bg-white rounded-3xl p-6 border border-teal-100 shadow-sm flex flex-col justify-between">
              <div>
                <p className="text-xs text-slate-500 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-amber-500" />
                  <span>平台托管待结算金额</span>
                </p>
                <p className="text-2xl font-bold text-slate-900 mt-2">{formatCurrency(user.account.escrow_pending)}</p>
              </div>
              <p className="text-[11px] text-slate-400 mt-3">行程结束并由旅客确认后自动转入可提现余额</p>
            </div>

            <div className="bg-white rounded-3xl p-6 border border-teal-100 shadow-sm flex flex-col justify-between">
              <div>
                <p className="text-xs text-slate-500 flex items-center gap-1.5">
                  <CreditCard className="w-4 h-4 text-sky-500" />
                  <span>累计接单收益</span>
                </p>
                <p className="text-2xl font-bold text-teal-700 mt-2">{formatCurrency(user.account.total_earned)}</p>
              </div>
              <p className="text-[11px] text-slate-500 mt-3 truncate">提现银行卡：{user.account.payout_method}</p>
            </div>
          </div>

          {/* 地陪绑定/更换提现银行卡 */}
          <div className="bg-white rounded-3xl p-5 sm:p-7 border border-teal-100 shadow-sm">
            <h3 className="text-base font-bold text-slate-900 mb-1">提现银行卡设置</h3>
            <p className="text-xs text-slate-500 mb-4">
              当前绑定：{user.bank_card ? `${user.bank_card.bank_name} (${user.bank_card.card_number}) · 持卡人：${user.bank_card.holder_name}` : '未绑定'}
            </p>
            <form onSubmit={handleBankCardSubmit} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
              <InputField
                label="持卡人姓名"
                required
                value={bankForm.holder_name}
                onChange={(e) => setBankForm((p) => ({ ...p, holder_name: e.target.value }))}
              />
              <InputField
                label="开户银行"
                required
                value={bankForm.bank_name}
                onChange={(e) => setBankForm((p) => ({ ...p, bank_name: e.target.value }))}
                placeholder="如：ANZ / 招商银行"
              />
              <InputField
                label="银行卡号"
                required
                value={bankForm.card_number}
                onChange={(e) => setBankForm((p) => ({ ...p, card_number: e.target.value }))}
                placeholder="输入新银行卡号"
              />
              <Button type="submit" disabled={bindingCard} className="py-2.5">
                {bindingCard ? t('btnSaving') : '绑定 / 更换银行卡'}
              </Button>
            </form>
          </div>

          <div className="bg-white rounded-3xl p-5 sm:p-7 border border-teal-100 shadow-sm">
            <h3 className="text-base font-bold text-slate-900 mb-4">账户收支明细</h3>
            <div className="divide-y divide-slate-100">
              {user.account.transactions.length === 0 ? (
                <p className="text-center text-xs text-slate-400 py-8">{t('profileNoTransactions')}</p>
              ) : (
                user.account.transactions.map((tx) => (
                  <div key={tx.id} className="py-3.5 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-semibold text-slate-800">{tx.title}</p>
                      <p className="text-xs text-slate-400 mt-0.5">{tx.date}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className={`text-sm font-bold ${tx.amount >= 0 ? 'text-emerald-600' : 'text-slate-700'}`}>
                        {tx.amount >= 0 ? '+' : ''}
                        {formatCurrency(tx.amount, '')}
                      </p>
                      <Badge tone={tx.status === 'escrow' ? 'amber' : 'emerald'} className="mt-1">
                        {tx.status === 'escrow' ? '托管中' : '已结算'}
                      </Badge>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* 子模块 5：地陪个人资料编辑（实时同步至地陪大厅） */}
      {isGuide && currentTab === 'edit_profile' && (
        <div className="bg-white rounded-3xl p-5 sm:p-8 border border-teal-100 shadow-sm">
          <div className="flex items-center justify-between mb-6 pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">编辑地陪服务资料</h2>
              <p className="text-xs text-slate-500 mt-0.5">保存后将实时更新「地陪共享」大厅中的个人名片与报价</p>
            </div>
            <Badge tone="teal">实时同步</Badge>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <InputField
                label="对外称呼"
                required
                value={formState.name}
                onChange={(e) => setFormState((prev) => ({ ...prev, name: e.target.value }))}
              />
              <SelectField
                label="常驻服务城市"
                value={formState.city}
                onChange={(e) => setFormState((prev) => ({ ...prev, city: e.target.value }))}
                options={CITY_OPTIONS}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <InputField
                label="个人亮点标语 (Tagline)"
                value={formState.tagline}
                onChange={(e) => setFormState((prev) => ({ ...prev, tagline: e.target.value }))}
                placeholder="例如：旅居新西兰6年 · 兼职摄影向导"
              />
              <InputField
                label="日薪报价 (USD/天)"
                type="number"
                required
                min={30}
                value={formState.daily_rate}
                onChange={(e) => setFormState((prev) => ({ ...prev, daily_rate: e.target.value }))}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <SelectField
                label="是否提供自有车辆"
                value={formState.has_car}
                onChange={(e) => setFormState((prev) => ({ ...prev, has_car: e.target.value }))}
                options={[
                  { value: 'true', label: '有车 (兼职司机+向导)' },
                  { value: 'false', label: '无车 (公共交通/徒步向导)' }
                ]}
              />
              <InputField
                label="车型与保险说明"
                disabled={formState.has_car !== 'true'}
                value={formState.vehicle_model}
                onChange={(e) => setFormState((prev) => ({ ...prev, vehicle_model: e.target.value }))}
                placeholder="例如：丰田汉兰达 7座 SUV"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <InputField
                label="掌握语言 (逗号分隔)"
                required
                value={formState.languages}
                onChange={(e) => setFormState((prev) => ({ ...prev, languages: e.target.value }))}
              />
              <InputField
                label="头像图片链接 (URL)"
                value={formState.avatar_url}
                onChange={(e) => setFormState((prev) => ({ ...prev, avatar_url: e.target.value }))}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-2">个人技能标签（点击勾选/取消）</label>
              <div className="flex flex-wrap gap-2">
                {TAG_OPTIONS.map((tag) => {
                  const selected = formState.tags.includes(tag.value);
                  return (
                    <button
                      type="button"
                      key={tag.value}
                      onClick={() => toggleTag(tag.value)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                        selected
                          ? 'bg-teal-50 border-teal-400 text-teal-800 shadow-sm'
                          : 'bg-white border-slate-200 text-slate-600 hover:border-teal-200'
                      }`}
                    >
                      {tag.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <TextareaField
              label="个人带玩简介"
              rows={4}
              required
              value={formState.bio}
              onChange={(e) => setFormState((prev) => ({ ...prev, bio: e.target.value }))}
            />

            <div className="flex justify-end pt-2">
              <Button type="submit" size="lg" disabled={isSaving}>
                <Save className="w-4 h-4" />
                <span>{isSaving ? '正在保存...' : '保存修改并同步至大厅'}</span>
              </Button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
