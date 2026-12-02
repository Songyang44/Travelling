import React, { useState } from 'react';
import { ShieldCheck, Send } from 'lucide-react';
import { CITY_OPTIONS, CITY_COUNTRY_MAP } from '../../constants/options';
import { formatCurrency } from '../../utils/formatters';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import Badge from '../ui/Badge';
import { InputField, SelectField, TextareaField } from '../ui/FormField';

export function GuideInteractionModal({ guide, initialMode, messages, onSendMessage, onConfirmBooking, onClose }) {
  const [mode, setMode] = useState(initialMode);
  const [startDate, setStartDate] = useState('2026-07-15');
  const [days, setDays] = useState(2);
  const [notes, setNotes] = useState('');
  const [chatText, setChatText] = useState('');

  return (
    <Modal maxWidth="max-w-xl" onClose={onClose}>
      <div className="flex items-center gap-3.5 -mt-2 mb-5">
        <img src={guide.avatar_url} alt={guide.full_name} className="w-14 h-14 rounded-2xl object-cover" />
        <div>
          <div className="flex items-center gap-2">
            <h3 className="font-bold text-lg text-slate-900">{guide.full_name}</h3>
            <Badge tone="amber">★ {guide.rating.toFixed(1)}</Badge>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">{guide.country} · {guide.city} | {guide.vehicle_model}</p>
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
          <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3.5 flex items-start gap-2.5 text-xs text-emerald-900">
            <ShieldCheck className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
            <p>支付后资金由平台托管冻结，行程结束并确认评价后才会结算给地陪。</p>
          </div>
          <div className="flex items-center justify-between pt-4 border-t border-slate-100">
            <div>
              <span className="text-xs text-slate-500">托管总金额：</span>
              <span className="text-2xl font-bold text-teal-600">{formatCurrency(guide.daily_rate * days)}</span>
            </div>
            <Button
              size="lg"
              onClick={() => onConfirmBooking({ guide_id: guide.id, guide_name: guide.full_name, city: guide.city, start_date: startDate, days, total_amount: guide.daily_rate * days, notes })}
            >
              确认支付并托管资金
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="h-60 overflow-y-auto bg-slate-50 rounded-2xl p-4 space-y-3 border border-slate-200/70">
            {messages.map((m, idx) => (
              <div key={idx} className={`flex ${m.sender === 'me' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[80%] px-3.5 py-2.5 rounded-2xl text-xs ${m.sender === 'me' ? 'bg-teal-500 text-white' : 'bg-white border border-slate-200 text-slate-700'}`}>
                  {m.text}
                </div>
              </div>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!chatText.trim()) return;
              onSendMessage(chatText);
              setChatText('');
            }}
            className="flex gap-2"
          >
            <input type="text" value={chatText} onChange={(e) => setChatText(e.target.value)} placeholder="输入咨询内容..." className="flex-1 border border-slate-200 rounded-xl px-3.5 py-2 text-xs" />
            <Button type="submit"><Send className="w-3.5 h-3.5" /><span>发送</span></Button>
          </form>
        </div>
      )}
    </Modal>
  );
}

export function BecomeGuideModal({ onSubmit, onClose }) {
  const [fullName, setFullName] = useState('');
  const [city, setCity] = useState('奥克兰');
  const [dailyRate, setDailyRate] = useState(150);
  const [hasCar, setHasCar] = useState('true');
  const [vehicleModel, setVehicleModel] = useState('SUV 5座舒适型');
  const [languages, setLanguages] = useState('中文, 英语');
  const [bio, setBio] = useState('');

  return (
    <Modal title="兼职地陪入驻申请" subtitle="提交后将写入 Supabase guides 数据表" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const carBool = hasCar === 'true';
          onSubmit({
            full_name: fullName,
            city,
            country: CITY_COUNTRY_MAP[city] || '海外',
            avatar_url: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=300&auto=format&fit=crop&q=80',
            daily_rate: Number(dailyRate),
            has_car: carBool,
            vehicle_model: carBool ? vehicleModel : '公共交通/徒步向导',
            languages: languages.split(/[,，]/).map((s) => s.trim()).filter(Boolean),
            tags: carBool ? ['司机兼导游', '资深吃货'] : ['摄影达人', '资深吃货'],
            tagline: '新晋认证兼职地陪',
            bio
          });
        }}
        className="space-y-4"
      >
        <div className="grid grid-cols-2 gap-4">
          <InputField label="你的称呼" required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="例如：Leo 林同学" />
          <SelectField label="常驻城市" value={city} onChange={(e) => setCity(e.target.value)} options={CITY_OPTIONS} />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <InputField label="日薪报价 (USD/天)" type="number" required min={30} value={dailyRate} onChange={(e) => setDailyRate(e.target.value)} />
          <SelectField
            label="是否自有车辆"
            value={hasCar}
            onChange={(e) => setHasCar(e.target.value)}
            options={[
              { value: 'true', label: '有车 (兼职司机+向导)' },
              { value: 'false', label: '无车 (公共交通/徒步)' }
            ]}
          />
        </div>
        {hasCar === 'true' && (
          <InputField label="车型说明" value={vehicleModel} onChange={(e) => setVehicleModel(e.target.value)} />
        )}
        <InputField label="掌握语言" required value={languages} onChange={(e) => setLanguages(e.target.value)} />
        <TextareaField label="个人带玩优势" required value={bio} onChange={(e) => setBio(e.target.value)} />
        <Button type="submit" size="lg" className="w-full">提交认证并立即上架</Button>
      </form>
    </Modal>
  );
}
