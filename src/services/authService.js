import { INITIAL_DB } from './mockData';
import { CITY_COUNTRY_MAP } from '../constants/options';
// import { supabase } from '../config/supabase';

const delay = (ms = 220) => new Promise((r) => setTimeout(r, ms));

// 内存模拟用户注册表（已预置演示游客与演示地陪，后续直接替换为 Supabase Auth + profiles 表）
const REGISTERED_USERS = [
  {
    id: 'u-traveler-01',
    name: '林小鹿 (自由行旅客)',
    email: 'traveler@travelcompanion.demo',
    role: 'traveler', // 'traveler' | 'guide'
    avatar_url: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80',
    city: '上海',
    joined_at: '2026-03-12'
  },
  {
    id: 'u-guide-01',
    linked_guide_id: 'g-101',
    guide_code: 'GD-2026-0101',
    name: '陈默 (Ethan)',
    email: 'guide@travelcompanion.demo',
    role: 'guide',
    avatar_url: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=300&auto=format&fit=crop&q=80',
    city: '奥克兰',
    country: '新西兰',
    tagline: '奥大研究生 · 旅居新西兰6年',
    daily_rate: 160,
    has_car: true,
    vehicle_model: '丰田汉兰达 7座 SUV (全险)',
    languages: ['中文', '英语'],
    tags: ['司机兼导游', '摄影达人', '资深吃货'],
    bio: '熟悉奥克兰及北岛所有小众黑沙滩与酒庄，自带索尼全画幅微单，免费帮拍旅拍大片，老人小孩出行节奏把控极佳。',
    joined_at: '2025-11-05',
    account: {
      available_balance: 1280,
      escrow_pending: 320,
      total_earned: 6840,
      payout_method: 'NZD 尾号 4829 (ANZ Bank)',
      transactions: [
        { id: 'tx-1', title: '奥克兰3日包车向导结算 (ord-8795)', date: '2026-05-15', amount: 480, status: 'settled' },
        { id: 'tx-2', title: '霍比特村+黑沙滩一日游', date: '2026-05-21', amount: 180, status: 'settled' },
        { id: 'tx-3', title: '奥克兰2日预约托管中 (ord-8802)', date: '2026-07-01', amount: 320, status: 'escrow' }
      ]
    }
  }
];

// 生成全站唯一地陪编号，格式：GD-2026-XXXX
function generateUniqueGuideCode() {
  const existingCodes = new Set([
    ...REGISTERED_USERS.map((u) => u.guide_code).filter(Boolean),
    ...INITIAL_DB.guides.map((g) => g.guide_code).filter(Boolean)
  ]);

  let code = '';
  do {
    const rand = Math.floor(1000 + Math.random() * 9000);
    code = `GD-2026-${rand}`;
  } while (existingCodes.has(code));
  return code;
}

export const authService = {
  async login({ email, role = 'traveler', guideCode = '' }) {
    await delay();
    // TODO: 接入 Supabase Auth + guides.guide_code 校验：
    // const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    const normalizedEmail = (email || '').trim().toLowerCase();

    if (role === 'guide') {
      const normalizedCode = (guideCode || '').trim().toUpperCase();
      if (!normalizedCode) {
        throw new Error('地陪登录必须输入与账号关联的专属【地陪编号】！');
      }

      const matchedGuide = REGISTERED_USERS.find(
        (u) =>
          u.role === 'guide' &&
          u.guide_code?.toUpperCase() === normalizedCode &&
          (!normalizedEmail || u.email.toLowerCase() === normalizedEmail)
      );

      if (!matchedGuide) {
        throw new Error('地陪编号不存在，或与当前邮箱不匹配，请核对您的地陪编号（演示编号：GD-2026-0101）。');
      }
      return { ...matchedGuide };
    }

    // 游客登录
    const matchedTraveler = REGISTERED_USERS.find(
      (u) => u.role === 'traveler' && u.email.toLowerCase() === normalizedEmail
    );
    if (matchedTraveler) {
      return { ...matchedTraveler };
    }

    // 允许使用演示游客账号快速登录
    const demoTraveler = REGISTERED_USERS.find((u) => u.id === 'u-traveler-01');
    return {
      ...demoTraveler,
      email: normalizedEmail || demoTraveler.email
    };
  },

  async register({ email, name, role = 'traveler', city = '奥克兰' }) {
    await delay(280);
    const normalizedEmail = (email || '').trim().toLowerCase();
    const displayName = (name || '').trim();

    if (!normalizedEmail || !displayName) {
      throw new Error('请完整填写昵称与邮箱账号。');
    }

    const exists = REGISTERED_USERS.some((u) => u.email.toLowerCase() === normalizedEmail);
    if (exists) {
      throw new Error('该邮箱已被注册，请直接切换至登录页或更换邮箱。');
    }

    const userId = `u-${Date.now()}`;

    if (role === 'guide') {
      const guideCode = generateUniqueGuideCode();
      const guideId = `g-${Date.now()}`;
      const country = CITY_COUNTRY_MAP[city] || '海外';
      const avatarUrl = 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=300&auto=format&fit=crop&q=80';

      const newGuideRecord = {
        id: guideId,
        user_id: userId,
        guide_code: guideCode,
        full_name: displayName,
        city,
        country,
        avatar_url: avatarUrl,
        rating: 5.0,
        review_count: 1,
        daily_rate: 150,
        has_car: true,
        vehicle_model: '私家车 (认证通过)',
        languages: ['中文', '英语'],
        tags: ['司机兼导游', '资深吃货'],
        tagline: `新晋认证地陪 · ${city}本地向导`,
        bio: '刚加入自由行平台，熟悉本地小众玩法与地道美食，欢迎随时联系定制行程！',
        is_verified: true,
        status: 'active'
      };

      INITIAL_DB.guides.unshift(newGuideRecord);

      const newGuideUser = {
        id: userId,
        linked_guide_id: guideId,
        guide_code: guideCode,
        name: displayName,
        email: normalizedEmail,
        role: 'guide',
        avatar_url: avatarUrl,
        city,
        country,
        tagline: newGuideRecord.tagline,
        daily_rate: newGuideRecord.daily_rate,
        has_car: newGuideRecord.has_car,
        vehicle_model: newGuideRecord.vehicle_model,
        languages: newGuideRecord.languages,
        tags: newGuideRecord.tags,
        bio: newGuideRecord.bio,
        joined_at: new Date().toISOString().slice(0, 10),
        account: {
          available_balance: 0,
          escrow_pending: 0,
          total_earned: 0,
          payout_method: '待绑定银行卡',
          transactions: []
        }
      };

      REGISTERED_USERS.push(newGuideUser);
      return { user: { ...newGuideUser }, createdGuide: newGuideRecord };
    }

    const newTravelerUser = {
      id: userId,
      name: displayName,
      email: normalizedEmail,
      role: 'traveler',
      avatar_url: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80',
      city: city || '上海',
      joined_at: new Date().toISOString().slice(0, 10)
    };

    REGISTERED_USERS.push(newTravelerUser);
    return { user: { ...newTravelerUser }, createdGuide: null };
  },

  async getDemoUserByRole(role) {
    await delay(140);
    return { ...(REGISTERED_USERS.find((u) => u.role === role) || REGISTERED_USERS[0]) };
  },

  async updateProfile(userId, updates) {
    await delay(240);
    const target = REGISTERED_USERS.find((u) => u.id === userId);
    if (target) Object.assign(target, updates);
    return { ...updates };
  },

  async logout() {
    await delay(120);
    // TODO: await supabase.auth.signOut();
    return true;
  }
};
