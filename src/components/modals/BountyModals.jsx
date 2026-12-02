import React, { useState } from 'react';
import { CITY_OPTIONS } from '../../constants/options';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import { InputField, SelectField, TextareaField } from '../ui/FormField';

export function PostBountyModal({ onSubmit, onClose }) {
  const [title, setTitle] = useState('');
  const [city, setCity] = useState('奥克兰');
  const [travelDates, setTravelDates] = useState('2026-08-10 至 2026-08-12 (3天)');
  const [budget, setBudget] = useState(480);
  const [requirements, setRequirements] = useState('需有车兼司机 · 熟悉本地美食');
  const [description, setDescription] = useState('');

  return (
    <Modal title="发布旅客行程悬赏单" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit({
            traveler_name: '我 (当前旅客)',
            title,
            city,
            travel_dates: travelDates,
            budget: Number(budget),
            requirements,
            description
          });
        }}
        className="space-y-4"
      >
        <InputField
          label="悬赏标题"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="例如：8月中旬奥克兰周边3日自驾，招募兼职司机导游"
        />
        <div className="grid grid-cols-2 gap-4">
          <SelectField
            label="目的地城市"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            options={CITY_OPTIONS.map((c) => ({ value: c.value, label: c.value }))}
          />
          <InputField
            label="总预算 (USD)"
            type="number"
            required
            value={budget}
            onChange={(e) => setBudget(e.target.value)}
          />
        </div>
        <InputField
          label="出行日期与天数"
          required
          value={travelDates}
          onChange={(e) => setTravelDates(e.target.value)}
        />
        <InputField
          label="地陪技能要求"
          value={requirements}
          onChange={(e) => setRequirements(e.target.value)}
        />
        <TextareaField
          label="详细行程想法与人数"
          required
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="描述出行人数、想去的小众景点..."
        />
        <Button type="submit" size="lg" className="w-full">
          发布悬赏并推送给当地地陪
        </Button>
      </form>
    </Modal>
  );
}

export function SubmitBidModal({ bounty, onSubmit, onClose }) {
  const [guideName, setGuideName] = useState('认证地陪 (我)');
  const [proposedPrice, setProposedPrice] = useState(bounty.budget);
  const [pitch, setPitch] = useState('');

  return (
    <Modal
      title="地陪抢单与方案投递"
      subtitle={`响应悬赏：${bounty.title} (预算 $${bounty.budget})`}
      maxWidth="max-w-md"
      onClose={onClose}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit({
            guide_id: 'g-current',
            guide_name: guideName,
            guide_rating: 5.0,
            proposed_price: Number(proposedPrice),
            pitch
          });
        }}
        className="space-y-4"
      >
        <InputField
          label="地陪名片称呼"
          required
          value={guideName}
          onChange={(e) => setGuideName(e.target.value)}
        />
        <InputField
          label="你的总报价 (USD)"
          type="number"
          required
          value={proposedPrice}
          onChange={(e) => setProposedPrice(e.target.value)}
        />
        <TextareaField
          label="简易行程规划与接单优势"
          required
          value={pitch}
          onChange={(e) => setPitch(e.target.value)}
          placeholder="介绍你的车型、时间安排建议..."
        />
        <Button type="submit" size="lg" className="w-full">
          发送报价方案
        </Button>
      </form>
    </Modal>
  );
}
