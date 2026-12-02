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
  Save
} from 'lucide-react';
import { CITY_OPTIONS, CITY_COUNTRY_MAP, TAG_OPTIONS } from '../constants/options';
import { formatCurrency } from '../utils/formatters';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import { InputField, SelectField, TextareaField } from '../components/ui/FormField';

/**
 * “我的”个人主页视图：
 * - 游客 (traveler)：订单、浏览历史（论坛帖子）、联系人（联系过的地陪们）
 * - 地陪 (guide)：订单、浏览历史（论坛帖子）、联系人（联系过的地陪们）、账户、以及【资料编辑】
 */
export default function ProfileView({
  user,
  bookings,
  posts,
  guides,
  viewedPostIds,
  contactedGuideIds,
  contactedTravelers = [],
  chatLogs,
  onRateOrder,
  onSelectGuide,
  onStartDirectChat,
  onOpenUserProfile,
  onGoToForum,
  onSwitchRole,
  onWithdraw,
  onUpdateProfile,
  onLogout
}) {
  const [activeSubTab, setActiveSubTab] = useState('orders');
  const [isSaving, setIsSaving] = useState(false);

  const isGuide = user.role === 'guide';

  // 地陪只显示自己接过的所有订单；游客只显示自己的预约订单
  const displayBookings = isGuide
    ? bookings.filter((ord) => ord.guide_id === user.linked_guide_id)
    : bookings.filter((ord) => !ord.traveler_id || ord.traveler_id === user.id);

  // 地陪资料编辑表单状态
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

  // 当切换用户或角色时同步表单初始值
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
  }, [user]);

  const tabs = [
    { id: 'orders', label: isGuide ? '我的接单' : '我的订单', icon: Receipt, count: displayBookings.length },
    { id: 'history', label: '浏览历史', icon: History, count: viewedPostIds.length },
    { id: 'contacts', label: '联系人', icon: Users, count: contactedGuideIds.length + contactedTravelers.length },
    ...(isGuide
      ? [
          { id: 'account', label: '账户', icon: Wallet, count: null },
          { id: 'edit_profile', label: '编辑资料', icon: Edit3, count: null }
        ]
      : [])
  ];

  // 如果从地陪切回游客时停留在“账户”或“编辑资料”页，自动回退到“订单”
  const currentTab =
    !isGuide && (activeSubTab === 'account' || activeSubTab === 'edit_profile')
      ? 'orders'
      : activeSubTab;

  const viewedPosts = viewedPostIds
    .map((id) => posts.find((p) => p.id === id))
    .filter(Boolean);

  const contactedGuides = contactedGuideIds
    .map((id) => guides.find((g) => g.id === id))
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
                {isGuide ? '认证兼职地陪' : '自由行游客'}
              </Badge>
              {isGuide && user.guide_code && (
                <Badge tone="amber" className="font-mono">
                  地陪编号：{user.guide_code}
                </Badge>
              )}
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
          {isGuide && (
            <Button variant="primary" size="sm" onClick={() => setActiveSubTab('edit_profile')}>
              <Edit3 className="w-3.5 h-3.5" />
              <span>编辑资料</span>
            </Button>
          )}
          <Button variant="soft" size="sm" onClick={onSwitchRole}>
            <Repeat className="w-3.5 h-3.5" />
            <span>切换为{isGuide ? '游客' : '地陪'}视角</span>
          </Button>
          <Button variant="secondary" size="sm" onClick={onLogout}>
            <LogOut className="w-3.5 h-3.5 text-rose-500" />
            <span>退出登录</span>
          </Button>
        </div>
      </div>

      {/* 子模块切换标签栏（移动端支持横向滑动） */}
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

      {/* 子模块 1：订单 */}
      {currentTab === 'orders' && (
        <div className="bg-white rounded-3xl p-5 sm:p-7 border border-teal-100 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                {isGuide ? '我接过的所有地陪订单' : '我的预约与资金托管订单'}
              </h2>
              {isGuide && (
                <p className="text-xs text-slate-500 mt-0.5">
                  仅展示归属地陪编号 <span className="font-mono font-bold text-teal-700">{user.guide_code}</span> 的历史与进行中订单（仅旅客可评分）
                </p>
              )}
            </div>
            <Badge tone="teal">共 {displayBookings.length} 笔</Badge>
          </div>

          {displayBookings.length === 0 ? (
            <p className="text-center text-sm text-slate-400 py-12">
              {isGuide ? '您目前还没有接过订单，完善个人资料可提高曝光率哦' : '暂无订单记录'}
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {displayBookings.map((ord) => (
                <div key={ord.id} className="p-4 sm:p-5 rounded-2xl border border-teal-100 bg-sky-50/30 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex justify-between items-start gap-2 mb-2">
                      <div>
                        <span className="text-[11px] font-mono text-slate-400">{ord.id}</span>
                        <h3 className="font-bold text-sm text-slate-900 mt-0.5">
                          {isGuide
                            ? `${ord.city}行程 · 旅客：${ord.traveler_name || '自由行旅客'}`
                            : `${ord.city}地陪服务 · ${ord.guide_name}`}
                        </h3>
                      </div>
                      <Badge tone={ord.status === 'escrow_held' ? 'amber' : 'emerald'}>
                        {ord.status === 'escrow_held' ? '资金托管中' : '已完成结算'}
                      </Badge>
                    </div>
                    <p className="text-xs text-slate-600">
                      出行日期：{ord.start_date}（共 {ord.days} 天）
                    </p>
                    <p className="text-sm font-bold text-teal-700 mt-1">{formatCurrency(ord.total_amount)}</p>
                  </div>

                  {ord.status === 'escrow_held' ? (
                    isGuide ? (
                      <div className="pt-3 border-t border-slate-200/70 flex items-center justify-between text-xs text-slate-500">
                        <span>等待旅客确认行程并评分后结算</span>
                        <Badge tone="slate">仅旅客可评分</Badge>
                      </div>
                    ) : (
                      <div className="pt-3 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-500">行程结束确认评价：</span>
                        <div className="flex gap-2">
                          <Button size="sm" onClick={() => onRateOrder(ord.id, ord.guide_id, 5)}>满意 (5分)</Button>
                          <Button variant="danger" size="sm" onClick={() => onRateOrder(ord.id, ord.guide_id, 1)}>差评 (1分)</Button>
                        </div>
                      </div>
                    )
                  ) : (
                    <div className="pt-2 border-t border-slate-200/70 text-xs text-slate-500">
                      {isGuide ? '旅客评价：' : '已评价：'}
                      <strong className="text-amber-600">★ {ord.rating_given}.0 分</strong>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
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
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 子模块 3：联系人（联系过的地陪与私聊过的社区用户） */}
      {currentTab === 'contacts' && (
        <div className="bg-white rounded-3xl p-5 sm:p-7 border border-teal-100 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">联系人（地陪与私聊好友）</h2>
              <p className="text-xs text-slate-500 mt-0.5">曾发起行前沟通的地陪，以及在社区私聊过的用户列表</p>
            </div>
            <Badge tone="sky">{contactedGuides.length + contactedTravelers.length} 位联系人</Badge>
          </div>

          {contactedGuides.length === 0 && contactedTravelers.length === 0 ? (
            <p className="text-center text-sm text-slate-400 py-12">您还没有联系过任何人</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {contactedGuides.map((guide) => {
                const logs = chatLogs[guide.id] || [];
                const lastMsg = logs[logs.length - 1]?.text || '点击发起行前 IM 沟通...';
                return (
                  <div key={guide.id} className="p-4 rounded-2xl border border-teal-100 bg-white hover:border-teal-300 transition flex items-start justify-between gap-3">
                    <div
                      onClick={() => onOpenUserProfile && onOpenUserProfile({ id: guide.id, linked_guide_id: guide.id, name: guide.full_name })}
                      className="flex items-start gap-3 min-w-0 cursor-pointer group"
                    >
                      <img src={guide.avatar_url} alt={guide.full_name} className="w-12 h-12 rounded-2xl object-cover border border-teal-100 shrink-0" />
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

              {contactedTravelers.map((person) => {
                const logs = chatLogs[person.id] || [];
                const lastMsg = logs[logs.length - 1]?.text || '点击继续私聊...';
                return (
                  <div key={person.id} className="p-4 rounded-2xl border border-sky-100 bg-white hover:border-sky-300 transition flex items-start justify-between gap-3">
                    <div
                      onClick={() => onOpenUserProfile && onOpenUserProfile(person)}
                      className="flex items-start gap-3 min-w-0 cursor-pointer group"
                    >
                      <img src={person.avatar_url} alt={person.name} className="w-12 h-12 rounded-2xl object-cover border border-sky-100 shrink-0" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <h3 className="font-bold text-sm text-slate-900 group-hover:text-teal-600 truncate">{person.name}</h3>
                          <Badge tone="sky">社区用户</Badge>
                        </div>
                        <p className="text-[11px] text-slate-500">{person.city}</p>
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

      {/* 子模块 4：账户（仅地陪可见） */}
      {isGuide && currentTab === 'account' && user.account && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-gradient-to-br from-teal-500 to-sky-500 text-white rounded-3xl p-6 shadow-md">
              <p className="text-xs text-teal-50">可提现余额</p>
              <p className="text-3xl font-bold mt-2">{formatCurrency(user.account.available_balance, '')}</p>
              <p className="text-[11px] text-teal-100 mt-1">USD · 支持随时提现至绑定银行卡</p>
              <Button
                variant="secondary"
                size="sm"
                disabled={!user.account.available_balance}
                onClick={onWithdraw}
                className="mt-4 w-full text-teal-700"
              >
                {user.account.available_balance > 0 ? '申请全部提现' : '当前无可提现余额'}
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
              <p className="text-[11px] text-slate-500 mt-3 truncate">收款账户：{user.account.payout_method}</p>
            </div>
          </div>

          <div className="bg-white rounded-3xl p-5 sm:p-7 border border-teal-100 shadow-sm">
            <h3 className="text-base font-bold text-slate-900 mb-4">账户收支明细</h3>
            <div className="divide-y divide-slate-100">
              {user.account.transactions.length === 0 ? (
                <p className="text-center text-xs text-slate-400 py-8">暂无资金流水记录</p>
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
