import { Users, HandCoins, MessageSquare, BookOpen } from 'lucide-react';

export const NAV_ITEMS = [
  { id: 'guides', labelKey: 'navGuides', icon: Users, badge: null },
  { id: 'bounties', labelKey: 'navBounties', icon: HandCoins, badge: 'C2B' },
  { id: 'forum', labelKey: 'navForum', icon: MessageSquare, badge: null },
  { id: 'wiki', labelKey: 'navWiki', icon: BookOpen, badge: null }
];

export const CITY_OPTIONS = [
  { value: '奥克兰', label: '新西兰 · 奥克兰', country: '新西兰' },
  { value: '皇后镇', label: '新西兰 · 皇后镇', country: '新西兰' },
  { value: '京都', label: '日本 · 京都', country: '日本' },
  { value: '雷克雅未克', label: '冰岛 · 雷克雅未克', country: '冰岛' }
];

export const LANGUAGE_OPTIONS = [
  { value: '中文', label: '普通话 / 粤语' },
  { value: '英语', label: '英语 (English)' },
  { value: '日语', label: '日语 (日本語)' }
];

export const TAG_OPTIONS = [
  { value: '司机兼导游', label: '🚗 司机兼导游 (有车)' },
  { value: '摄影达人', label: '📸 摄影达人' },
  { value: '资深吃货', label: '🍜 资深吃货' },
  { value: '历史文化通', label: '🏛️ 历史文化通' },
  { value: '极光猎人', label: '🌌 极光猎人' }
];

export const BUDGET_OPTIONS = [
  { value: 9999, label: '不限预算' },
  { value: 140, label: '$140 USD 以内' },
  { value: 180, label: '$180 USD 以内' },
  { value: 220, label: '$220 USD 以内' }
];

export const CITY_COUNTRY_MAP = CITY_OPTIONS.reduce((acc, item) => {
  acc[item.value] = item.country;
  return acc;
}, {});
