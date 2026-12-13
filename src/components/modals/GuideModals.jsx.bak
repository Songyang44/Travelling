import React, { useState, useEffect, useRef } from 'react';
import { ShieldCheck, Send, CreditCard, AlertCircle, CheckCircle2, Copy, Award, Wifi } from 'lucide-react';
import { CITY_OPTIONS, TAG_OPTIONS } from '../../constants/options';
import { formatCurrency } from '../../utils/formatters';
import { formatMessageTime, isDemoPeerId, getChatPeerId } from '../../services/chatService';
import { isSupabaseConfigured } from '../../config/supabase';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import Badge from '../ui/Badge';
import { InputField, SelectField, TextareaField } from '../ui/FormField';

import { useTranslation } from '../../i18n/LanguageContext';

export function GuideInteractionModal({
  user,
  guide,
  initialMode,
  messages,
  connectionStatus = 'local',
  onSendMessage,
  onBindBankCard,
  onRequireLogin,
  onConfirmBooking,
  onClose
}) {
  const { t, td } = useTranslation();
  const [mode, setMode] = useState(initialMode);
  const [startDate, setStartDate] = useState('2026-07-15');
  const [days, setDays] = useState(2);
  const [notes, setNotes] = useState('');
  const [chatText, setChatText] = useState('');
  const [sendingChat, setSendingChat] = useState(false);
  const [chatError, setChatError] = useState('');
  const messagesEndRef = useRef(null);

  useEffect(() => {
    if (mode === 'chat') {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, mode]);

  // 行内快速绑定银行卡状态（针对尚未绑定银行卡的游客）
  const [quickBankName, setQuickBankName] = useState('');
  const [quickCardNum, setQuickCardNum] = useState('');
  const [quickHolder, setQuickHolder] = useState(user?.name || '');
  const [bindingCard, setBindingCard] = useState(false);
  const [cardError, setCardError] = useState('');

  const handleQuickBindCard = async (e) => {
    e.preventDefault();
    setCardError('');
    setBindingCard(true);
    try {
      await onBindBankCard({
        bank_name: quickBankName,
        card_number: quickCardNum,
        holder_name: quickHolder
      });
    } catch (err) {
      setCardError(err?.message || '银行卡绑定失败');
    } finally {
      setBindingCard(false);
    }
  };

  const peerId = getChatPeerId(guide);
  const isRealtimeActive = isSupabaseConfigured && connectionStatus === 'connected' && !isDemoPeerId(peerId);

  return (
    <Modal maxWidth="max-w-xl" onClose={onClose}>
      <div className="flex items-center gap-3.5 -mt-2 mb-5">
        <img src={guide.avatar_url} alt={guide.full_name} className="w-14 h-14 rounded-2xl object-cover" />
        <div>
          <div className="flex items-center gap-2">
            <h3 className="font-bold text-lg text-slate-900">{guide.full_name}</h3>
            <Badge tone="amber">★ {guide.rating.toFixed(1)}</Badge>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">{td(guide.country)} · {td(guide.city)} | {td(guide.vehicle_model)}</p>
        </div>
      </div>

      <div className="flex border-b border-slate-200 mb-5">
        <button
          onClick={() => setMode('book')}
          className={`px-4 py-2.5 text-xs font-bold ${mode === 'book' ? 'text-teal-600 border-b-2 border-teal-500' : 'text-slate-500'}`}
        >
          预约下单 (平台资金托管)
        </button>
        <button
          onClick={() => setMode('chat')}
          className={`px-4 py-2.5 text-xs font-bold ${mode === 'chat' ? 'text-teal-600 border-b-2 border-teal-500' : 'text-slate-500'}`}
        >
          行前 IM 即时沟通
        </button>
      </div>

      {mode === 'book' ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <InputField label="出行日期" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            <InputField label="预约天数" type="number" min={1} max={15} value={days} onChange={(e) => setDays(Math.max(1, Number(e.target.value)))} />
          </div>
          <InputField label="行程备注需求" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="例如：需机场接机、偏好自然风光..." />

          {/* 交易前置校验：必须登录且已绑定银行卡 */}
          {!user ? (
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center justify-between gap-3">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>请先登录账号并绑定本人银行卡后，再发起平台资金托管预约。</span>
              </div>
              <Button size="sm" onClick={onRequireLogin} className="shrink-0">立即登录</Button>
            </div>
          ) : !user.bank_card ? (
            <form onSubmit={handleQuickBindCard} className="p-4 rounded-2xl bg-amber-50/80 border border-amber-200 space-y-3">
              <div className="flex items-start gap-2 text-xs text-amber-900">
                <CreditCard className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">交易安全提示：您尚未绑定银行卡</p>
                  <p className="text-[11px] text-amber-800 mt-0.5">所有游客需绑定银行卡后才能进行平台资金托管支付，请在此快速完成绑定：</p>
                </div>
              </div>
              {cardError && <p className="text-[11px] text-rose-600 font-medium">{cardError}</p>}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  value={quickHolder}
                  onChange={(e) => setQuickHolder(e.target.value)}
                  placeholder="持卡人姓名"
                  className="bg-white border border-amber-200 rounded-xl px-3 py-1.5 text-xs"
                />
                <input
                  type="text"
                  required
                  value={quickBankName}
                  onChange={(e) => setQuickBankName(e.target.value)}
                  placeholder="开户银行 (如招商银行)"
                  className="bg-white border border-amber-200 rounded-xl px-3 py-1.5 text-xs"
                />
                <input
                  type="text"
                  required
                  value={quickCardNum}
                  onChange={(e) => setQuickCardNum(e.target.value)}
                  placeholder="银行卡号"
                  className="bg-white border border-amber-200 rounded-xl px-3 py-1.5 text-xs"
                />
              </div>
              <Button type="submit" size="sm" disabled={bindingCard} className="w-full">
                {bindingCard ? '正在核验...' : '确认绑定银行卡并解锁支付'}
              </Button>
            </form>
          ) : (
            <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200/80 space-y-2 text-xs text-emerald-900">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="font-bold flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-teal-600" />
                  <span>平台资金安全托管保障</span>
                </span>
                <span className="text-[11px] font-mono text-emerald-700">
                  扣款卡：{user.bank_card.bank_name} ({user.bank_card.card_number.slice(-4)})
                </span>
              </div>
              <p className="text-[11px] text-emerald-800/90 leading-relaxed">
                支付后资金将由平台冻结托管，行程结束并由您确认评价后才会结算给地陪。
              </p>
            </div>
          )}

          <div className="flex items-center justify-between pt-4 border-t border-slate-100">
            <div>
              <span className="text-xs text-slate-500">托管总金额：</span>
              <span className="text-2xl font-bold text-teal-600">{formatCurrency(guide.daily_rate * days, '')}</span>
              <span className="text-xs text-slate-400 ml-1">USD</span>
            </div>
            <Button
              size="lg"
              disabled={!user || !user.bank_card}
              onClick={() =>
                onConfirmBooking({
                  guide_id: guide.id,
                  guide_name: guide.full_name,
                  city: guide.city,
                  start_date: startDate,
                  days,
                  total_amount: guide.daily_rate * days,
                  notes
                })
              }
            >{t('modalConfirmBookingBtn')}</Button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-[11px] px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200/70">
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-600">
              <Wifi className={`w-3.5 h-3.5 ${isRealtimeActive ? 'text-emerald-500' : 'text-amber-500'}`} />
              {isRealtimeActive
                ? 'Supabase Realtime 实时双向通道已连接'
                : isDemoPeerId(peerId)
                ? '当前为演示地陪卡片（发送消息可体验模拟回复；向真实注册地陪发消息自动启用实时同步）'
                : '本地演示聊天模式'}
            </span>
          </div>

          <div className="h-64 overflow-y-auto bg-slate-50 rounded-2xl p-4 space-y-3 border border-slate-200/70">
            {messages.length === 0 ? (
              <p className="text-center text-xs text-slate-400 py-20">
                发送第一条实时消息，与 {guide.full_name} 沟通具体路线与档期吧~
              </p>
            ) : (
              messages.map((m, idx) => {
                const isMe = user ? String(m.sender_id) === String(user.id) : m.sender === 'me' || m.sender_id === 'u-guest-demo';
                return (
                  <div key={m.id || idx} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                    <div
                      className={`max-w-[80%] px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed ${
                        isMe
                          ? 'bg-teal-500 text-white rounded-br-none'
                          : 'bg-white border border-slate-200 text-slate-700 rounded-bl-none shadow-sm'
                      }`}
                    >
                      {m.content || m.text}
                    </div>
                    <span className="text-[10px] text-slate-400 mt-1 px-1">
                      {formatMessageTime(m.created_at)}
                    </span>
                  </div>
                );
              })
            )}
            <div ref={messagesEndRef} />
          </div>

          {chatError && (
            <p className="text-[11px] text-rose-600 font-medium px-1">{chatError}</p>
          )}

          {isSupabaseConfigured && !user ? (
            <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-2 text-xs text-amber-900">
              <span>登录后即可与对方开启云端实时私聊并保存记录</span>
              <Button size="sm" onClick={onRequireLogin}>去登录</Button>
            </div>
          ) : (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!chatText.trim() || sendingChat) return;
                setChatError('');
                setSendingChat(true);
                try {
                  await onSendMessage(chatText.trim());
                  setChatText('');
                } catch (err) {
                  setChatError(err?.message || '消息发送失败');
                } finally {
                  setSendingChat(false);
                }
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder="输入咨询内容，按回车发送..."
                className="flex-1 border border-slate-200 rounded-xl px-3.5 py-2 text-xs focus:outline-none focus:border-teal-500"
              />
              <Button type="submit" disabled={sendingChat}>
                <Send className="w-3.5 h-3.5" />
                <span>{sendingChat ? '发送中' : '发送'}</span>
              </Button>
            </form>
          )}
        </div>
      )}
    </Modal>
  );
}

/**
 * 游客升级为认证兼职地陪（严格资质核验 + 绑定唯一地陪编号 + 自动变更个人主页身份）
 */
export function BecomeGuideModal({ user, onUpgradeToGuide, onFinishUpgrade, onRequireLogin, onClose }) {
  const [fullName, setFullName] = useState(user?.name || '');
  const [idNumber, setIdNumber] = useState('');
  const [residencyType, setResidencyType] = useState('永久居民 (PR) / 当地公民');
  const [city, setCity] = useState(user?.city && CITY_OPTIONS.some((c) => c.value === user.city) ? user.city : '奥克兰');
  const [dailyRate, setDailyRate] = useState(160);
  const [hasCar, setHasCar] = useState('true');
  const [vehicleModel, setVehicleModel] = useState('SUV 5座舒适型 (全险)');
  const [driverLicense, setDriverLicense] = useState('');
  const [languages, setLanguages] = useState('中文, 英语');
  const [selectedTags, setSelectedTags] = useState(['司机兼导游', '资深吃货']);
  const [tagline, setTagline] = useState('');
  const [bio, setBio] = useState('');
  const [bankName, setBankName] = useState(user?.bank_card?.bank_name || '');
  const [cardNumber, setCardNumber] = useState('');
  const [holderName, setHolderName] = useState(user?.bank_card?.holder_name || user?.name || '');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [upgradedResult, setUpgradedResult] = useState(null);
  const [copied, setCopied] = useState(false);

  if (!user) {
    return (
      <Modal title="申请成为认证兼职地陪" subtitle="严格的实名与唯一编号绑定机制" maxWidth="max-w-md" onClose={onClose}>
        <div className="space-y-4 py-2 text-center">
          <div className="w-12 h-12 rounded-2xl bg-teal-50 text-teal-600 flex items-center justify-center mx-auto">
            <Award className="w-6 h-6" />
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            为保障旅客出行安全，兼职地陪实行<strong>实名账号绑定与唯一地陪编号制</strong>。请先登录您的账号，再提交地陪资质审核资料。
          </p>
          <Button size="lg" className="w-full" onClick={onRequireLogin}>
            前往登录 / 注册账号
          </Button>
        </div>
      </Modal>
    );
  }

  if (user.role === 'guide') {
    return (
      <Modal title="您已是认证兼职地陪" subtitle="每个账号仅绑定唯一地陪编号" maxWidth="max-w-md" onClose={onClose}>
        <div className="space-y-4 py-2 text-center">
          <Badge tone="amber" className="font-mono text-sm px-3 py-1">
            专属唯一编号：{user.guide_code}
          </Badge>
          <p className="text-xs text-slate-600 leading-relaxed">
            您的账号已完成地陪实名与资质绑定，无需再次申请。如需修改报价、车辆或简介，请前往「我的 → 编辑资料」。
          </p>
          <Button size="lg" className="w-full" onClick={onClose}>
            我知道了
          </Button>
        </div>
      </Modal>
    );
  }

  const toggleTag = (tagVal) => {
    setSelectedTags((prev) =>
      prev.includes(tagVal) ? prev.filter((t) => t !== tagVal) : [...prev, tagVal]
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    try {
      const upgraded = await onUpgradeToGuide({
        full_name: fullName,
        id_number: idNumber,
        residency_type: residencyType,
        city,
        daily_rate: Number(dailyRate),
        has_car: hasCar === 'true',
        vehicle_model: vehicleModel,
        driver_license: driverLicense,
        languages,
        tags: selectedTags,
        tagline,
        bio,
        bank_name: bankName,
        card_number: cardNumber,
        holder_name: holderName
      });
      setUpgradedResult(upgraded);
    } catch (err) {
      setErrorMsg(err?.message || '资质认证提交失败，请检查填写内容');
    } finally {
      setSubmitting(false);
    }
  };

  if (upgradedResult) {
    return (
      <Modal
        title="恭喜您通过严格认证，正式升级为地陪！"
        subtitle="您的账号已永久变更为认证地陪，并绑定全站唯一地陪编号"
        maxWidth="max-w-md"
        onClose={onFinishUpgrade}
      >
        <div className="text-center space-y-5 py-2">
          <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-8 h-8" />
          </div>

          <div className="p-4 rounded-2xl bg-gradient-to-br from-teal-50 to-sky-50 border border-teal-200 space-y-1">
            <p className="text-xs text-slate-500">已绑定全站唯一地陪编号</p>
            <div className="flex items-center justify-center gap-2">
              <span className="text-2xl font-mono font-bold tracking-wider text-teal-700">
                {upgradedResult.guide_code}
              </span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(upgradedResult.guide_code);
                  setCopied(true);
                }}
                className="p-1.5 rounded-lg bg-white hover:bg-teal-100 text-teal-700 border border-teal-200 transition"
                title="复制地陪编号"
              >
                <Copy className="w-4 h-4" />
              </button>
            </div>
            {copied && <p className="text-[11px] text-emerald-600 font-medium">已复制到剪贴板！</p>}
            <p className="text-[11px] font-mono text-slate-400 pt-1">
              关联档案 ID：{upgradedResult.linked_guide_id}
            </p>
          </div>

          <p className="text-xs text-slate-500 leading-relaxed">
            您的个人主页已全面升级为<strong>认证地陪工作台</strong>，后续登录时请使用「认证兼职地陪 + 专属地陪编号」进行校验。
          </p>

          <Button size="lg" className="w-full" onClick={onFinishUpgrade}>
            进入我的地陪工作台
          </Button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      title="兼职地陪严格资质认证"
      subtitle="认证通过后账号将永久升级为认证地陪，并绑定全站唯一地陪编号与收款银行卡"
      maxWidth="max-w-xl"
      onClose={onClose}
    >
      {errorMsg && (
        <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-600 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="p-3.5 rounded-2xl bg-sky-50/70 border border-sky-200/70 space-y-3">
          <p className="text-xs font-bold text-sky-900">一、实名与当地合法居留资质核验</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <InputField
              label="真实姓名 / 对外称呼"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
            <InputField
              label="护照号 / 身份证号"
              required
              value={idNumber}
              onChange={(e) => setIdNumber(e.target.value)}
              placeholder="用于实名核验与安全备案"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <SelectField
              label="当地合法身份类型"
              value={residencyType}
              onChange={(e) => setResidencyType(e.target.value)}
              options={[
                { value: '永久居民 (PR) / 当地公民', label: '永久居民 (PR) / 当地公民' },
                { value: '工作签证 (Work Visa)', label: '合法工作签证 (Work Visa)' },
                { value: '留学生签证 (Student Visa)', label: '在读留学生签证' }
              ]}
            />
            <SelectField
              label="常驻服务城市"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              options={CITY_OPTIONS}
            />
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-teal-50/60 border border-teal-200/70 space-y-3">
          <p className="text-xs font-bold text-teal-900">二、向导服务与车辆资质</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <InputField
              label="日薪报价 (USD/天)"
              type="number"
              required
              min={30}
              value={dailyRate}
              onChange={(e) => setDailyRate(e.target.value)}
            />
            <SelectField
              label="是否提供车辆服务"
              value={hasCar}
              onChange={(e) => setHasCar(e.target.value)}
              options={[
                { value: 'true', label: '有车 (兼职司机+向导)' },
                { value: 'false', label: '无车 (公共交通/徒步向导)' }
              ]}
            />
          </div>

          {hasCar === 'true' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <InputField
                label="车型与保险说明"
                required
                value={vehicleModel}
                onChange={(e) => setVehicleModel(e.target.value)}
              />
              <InputField
                label="当地有效驾照编号"
                required
                value={driverLicense}
                onChange={(e) => setDriverLicense(e.target.value)}
                placeholder="有车地陪必填本地驾照号"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <InputField
              label="掌握语言 (逗号分隔)"
              required
              value={languages}
              onChange={(e) => setLanguages(e.target.value)}
            />
            <InputField
              label="个人亮点标语"
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              placeholder="如：旅居奥克兰6年 · 兼职摄影向导"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">服务技能标签</label>
            <div className="flex flex-wrap gap-1.5">
              {TAG_OPTIONS.map((tag) => {
                const selected = selectedTags.includes(tag.value);
                return (
                  <button
                    type="button"
                    key={tag.value}
                    onClick={() => toggleTag(tag.value)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                      selected
                        ? 'bg-teal-50 border-teal-400 text-teal-800'
                        : 'bg-white border-slate-200 text-slate-600'
                    }`}
                  >
                    {tag.label}
                  </button>
                );
              })}
            </div>
          </div>

          <TextareaField
            label="个人带玩简介与擅长路线"
            rows={3}
            required
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="详细介绍您在当地的生活经历、拿手玩法与带客风格..."
          />
        </div>

        <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200/70 space-y-3">
          <p className="text-xs font-bold text-amber-900">三、绑定收款提现银行卡（必填）</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <InputField
              label="持卡人姓名"
              required
              value={holderName}
              onChange={(e) => setHolderName(e.target.value)}
            />
            <InputField
              label="开户银行"
              required
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
              placeholder="如：ANZ / 招商银行"
            />
            <InputField
              label="银行卡号"
              required
              value={cardNumber}
              onChange={(e) => setCardNumber(e.target.value)}
              placeholder="16~19 位银行卡号"
            />
          </div>
        </div>

        <Button type="submit" size="lg" disabled={submitting} className="w-full">
          {submitting ? '正在提交实名与资质核验...' : '提交认证并永久升级为地陪'}
        </Button>
      </form>
    </Modal>
  );
}
