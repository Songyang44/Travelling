import React, { useState } from 'react';
import { X, Database } from 'lucide-react';
import { formatCurrency } from '../../utils/formatters';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import Badge from '../ui/Badge';
import { InputField, SelectField, TextareaField } from '../ui/FormField';

export function PostForumModal({ onSubmit, onClose }) {
  const [title, setTitle] = useState('');
  const [city, setCity] = useState('奥克兰');
  const [category, setCategory] = useState('私藏路线');
  const [content, setContent] = useState('');

  return (
    <Modal title="发布社区游记 / 攻略" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit({
            author_name: '自由行探索者',
            author_avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80',
            author_role: 'traveler',
            linked_guide_id: null,
            city,
            category,
            title,
            content,
            image_url: ''
          });
        }}
        className="space-y-4"
      >
        <InputField label="文章标题" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="输入攻略或游记标题..." />
        <div className="grid grid-cols-2 gap-4">
          <InputField label="关联城市" value={city} onChange={(e) => setCity(e.target.value)} />
          <SelectField
            label="内容分类"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            options={[
              { value: '私藏路线', label: '私藏路线' },
              { value: '避坑指南', label: '避坑指南' },
              { value: '结伴同行', label: '结伴同行' }
            ]}
          />
        </div>
        <TextareaField label="正文内容" rows={4} required value={content} onChange={(e) => setContent(e.target.value)} />
        <Button type="submit" size="lg" className="w-full">立即发布</Button>
      </form>
    </Modal>
  );
}

export function OrdersEscrowModal({ user, bookings, onRateOrder, onClose }) {
  const isGuide = user?.role === 'guide';
  const visibleBookings = isGuide
    ? bookings.filter((ord) => ord.guide_id === user.linked_guide_id)
    : bookings.filter((ord) => !user || !ord.traveler_id || ord.traveler_id === user.id);

  return (
    <Modal
      title={isGuide ? '我接过的所有托管订单' : '我的资金托管订单'}
      subtitle={
        isGuide
          ? '地陪仅可查看接单状态，订单完成后由旅客端进行服务评分与资金解冻'
          : '行程结束后确认并评分，低分评价将实时触发地陪信用降权机制'
      }
      maxWidth="max-w-xl"
      onClose={onClose}
    >
      <div className="space-y-4">
        {visibleBookings.length === 0 ? (
          <p className="text-center text-sm text-slate-400 py-8">暂无相关订单</p>
        ) : (
          visibleBookings.map((ord) => (
            <div key={ord.id} className="p-4 rounded-2xl border border-teal-100 bg-sky-50/30">
              <div className="flex justify-between items-start mb-2">
                <div>
                  <span className="text-[11px] font-mono text-slate-400">{ord.id}</span>
                  <h4 className="font-bold text-sm text-slate-900 mt-0.5">
                    {isGuide
                      ? `${ord.city}行程 · 旅客：${ord.traveler_name || '自由行旅客'}`
                      : `${ord.city}地陪服务 · ${ord.guide_name}`}
                  </h4>
                </div>
                <Badge tone={ord.status === 'escrow_held' ? 'amber' : 'emerald'}>
                  {ord.status === 'escrow_held' ? '资金平台托管中' : '已完成并结算'}
                </Badge>
              </div>
              <p className="text-xs text-slate-600 mb-3">
                出发日期：{ord.start_date} (共 {ord.days} 天) · 托管金额：
                <strong className="text-teal-700 ml-1">{formatCurrency(ord.total_amount)}</strong>
              </p>

              {ord.status === 'escrow_held' ? (
                isGuide ? (
                  <div className="pt-3 border-t border-slate-200/70 flex items-center justify-between text-xs text-slate-500">
                    <span>行程结束后由旅客端确认并评分</span>
                    <Badge tone="slate">仅旅客可评分</Badge>
                  </div>
                ) : (
                  <div className="pt-3 border-t border-slate-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <span className="text-xs text-slate-500">行程结束？确认并评价地陪服务：</span>
                    <div className="flex gap-2">
                      <Button size="sm" onClick={() => onRateOrder(ord.id, ord.guide_id, 5)}>
                        满意 (5.0分)
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => onRateOrder(ord.id, ord.guide_id, 1)}
                        title="演示低于4.0分自动限制接单"
                      >
                        差评 (1.0分)
                      </Button>
                    </div>
                  </div>
                )
              ) : (
                <div className="pt-2 border-t border-slate-200/70 text-xs text-slate-500">
                  {isGuide ? '旅客评价：' : '已提交评价：'}
                  <strong className="text-amber-600">★ {ord.rating_given}.0 分</strong> (已同步更新地陪权重)
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </Modal>
  );
}

export function SupabaseInspectorDrawer({ onClose }) {
  const tables = [
    { name: 'guides', desc: '兼职地陪服务名片表', columns: 'id, user_id, full_name, city, country, rating, review_count, daily_rate, has_car, vehicle_model, languages[], tags[], status' },
    { name: 'bookings', desc: '资金托管订单与评分表', columns: 'id, traveler_id, guide_id, start_date, days, total_amount, status (escrow_held | completed), rating_given' },
    { name: 'bounties & bounty_bids', desc: 'C2B 游客悬赏与抢单报价表', columns: 'id, traveler_id, title, city, travel_dates, budget, requirements, status | bid_id, bounty_id, guide_id, proposed_price, pitch' },
    { name: 'forum_posts & post_comments', desc: '互动社区游记与地陪导流表', columns: 'id, author_id, author_role, linked_guide_id, city, category, title, content, likes_count' },
    { name: 'official_destinations', desc: '官方全球目的地百科表', columns: 'id, city, country, best_months[], season_summary, festivals (jsonb), essential_tips' }
  ];

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex justify-end">
      <div className="bg-white w-full max-w-lg h-full overflow-y-auto p-6 sm:p-8 shadow-2xl border-l border-teal-100 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                <Database className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-bold text-base text-slate-900">Supabase 后端接口与 Schema 检视</h3>
                <p className="text-[11px] text-slate-500">已按业务领域拆分为独立 Service 仓库</p>
              </div>
            </div>
            <button onClick={onClose} className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="mt-5 p-4 rounded-2xl bg-sky-50/80 border border-sky-200/80 text-xs text-slate-700 space-y-2">
            <p className="font-bold text-sky-900">分层接入指引：</p>
            <p>1. 在 <code className="bg-white px-1.5 py-0.5 rounded border">src/config/supabase.js</code> 取消注释初始化客户端。</p>
            <p>2. 分别在 <code className="bg-white px-1.5 py-0.5 rounded border">src/services/</code> 下的各个领域服务文件中替换 TODO 注释即可。</p>
          </div>

          <div className="mt-6 space-y-3">
            <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">建议创建的 Supabase 数据表</h4>
            {tables.map((tbl) => (
              <div key={tbl.name} className="p-3.5 rounded-2xl border border-slate-200/90 bg-slate-50/50">
                <div className="flex items-center justify-between mb-1">
                  <span className="font-mono font-bold text-xs text-teal-700">public.{tbl.name}</span>
                  <span className="text-[11px] text-slate-500">{tbl.desc}</span>
                </div>
                <p className="font-mono text-[11px] text-slate-600 leading-relaxed break-words">{tbl.columns}</p>
              </div>
            ))}
          </div>
        </div>

        <Button variant="dark" onClick={onClose} className="mt-6 w-full py-2.5">关闭检视器</Button>
      </div>
    </div>
  );
}
