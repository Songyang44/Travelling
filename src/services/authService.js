import { INITIAL_DB } from './mockData';
import { CITY_COUNTRY_MAP } from '../constants/options';
import { supabase, isSupabaseConfigured } from '../config/supabase';

const delay = (ms = 220) => new Promise((r) => setTimeout(r, ms));

// 本地未配置 .env.local 时的演示账号后备数据
const REGISTERED_USERS = [
  {
    id: 'u-traveler-01',
    name: '林小鹿 (自由行旅客)',
    email: 'traveler@travelcompanion.demo',
    role: 'traveler',
    avatar_url: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80',
    city: '上海',
    joined_at: '2026-03-12',
    bank_card: {
      bank_name: '招商银行 (CMB)',
      card_number: '6225 **** **** 8821',
      holder_name: '林小鹿'
    }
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
    bank_card: {
      bank_name: 'ANZ Bank New Zealand',
      card_number: '4532 **** **** 4829',
      holder_name: 'Ethan Chen'
    },
    account: {
      available_balance: 1280,
      escrow_pending: 640,
      total_earned: 6840,
      payout_method: 'ANZ Bank New Zealand (尾号 4829)',
      transactions: [
        { id: 'tx-1', title: '奥克兰3日包车向导结算 (ord-8795)', date: '2026-05-15', amount: 480, status: 'settled' },
        { id: 'tx-2', title: '霍比特村+黑沙滩一日游 (ord-8790)', date: '2026-04-20', amount: 160, status: 'settled' },
        { id: 'tx-3', title: '奥克兰2日服务进行中托管 (ord-8803)', date: '2026-06-25', amount: 320, status: 'escrow' }
      ]
    }
  }
];

function mapSupabaseError(error) {
  const msg = error?.message || '';
  if (msg.includes('Invalid login credentials')) {
    return '邮箱或密码错误，请重新核对（如刚注册请确认是否已完成邮箱验证）。';
  }
  if (msg.includes('User already registered')) {
    return '该邮箱已注册，请直接切换至“账号登录”页面。';
  }
  if (msg.includes('Password should be at least')) {
    return '登录密码长度至少需要 6 位字符。';
  }
  if (msg.includes('Email not confirmed')) {
    return '您的邮箱尚未完成验证，请前往邮箱点击确认链接（或在 Supabase 后台关闭 Confirm email）。';
  }
  return msg || '认证服务请求失败，请稍后重试。';
}

// 生成全站唯一地陪编号 (GD-2026-XXXX)，接入 Supabase 时会自动查重
async function generateUniqueGuideCode() {
  const existingLocal = new Set([
    ...REGISTERED_USERS.map((u) => u.guide_code).filter(Boolean),
    ...INITIAL_DB.guides.map((g) => g.guide_code).filter(Boolean)
  ]);

  for (let i = 0; i < 10; i++) {
    const rand = Math.floor(1000 + Math.random() * 9000);
    const candidate = `GD-2026-${rand}`;
    if (existingLocal.has(candidate)) continue;

    if (isSupabaseConfigured && supabase) {
      const { data } = await supabase
        .from('profiles')
        .select('guide_code')
        .eq('guide_code', candidate)
        .maybeSingle();
      if (!data) return candidate;
    } else {
      return candidate;
    }
  }
  return `GD-2026-${Date.now().toString().slice(-4)}`;
}

// 将 Supabase profiles + guides 表数据组装为前端统一 user 对象
async function hydrateSupabaseUser(authUser) {
  if (!authUser || !supabase) return null;

  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', authUser.id)
    .maybeSingle();

  const meta = authUser.user_metadata || {};
  const role = profile?.role || meta.role || 'traveler';
  const bankCard =
    profile?.bank_card_number
      ? {
          bank_name: profile.bank_name || '已绑定银行',
          card_number: profile.bank_card_number,
          holder_name: profile.bank_card_holder || profile.name || ''
        }
      : null;

  const baseUser = {
    id: authUser.id,
    email: authUser.email,
    name: profile?.name || meta.name || authUser.email.split('@')[0],
    role,
    avatar_url:
      profile?.avatar_url ||
      meta.avatar_url ||
      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80',
    city: profile?.city || meta.city || '奥克兰',
    country: profile?.country || meta.country || '新西兰',
    guide_code: profile?.guide_code || meta.guide_code || null,
    linked_guide_id: profile?.linked_guide_id || null,
    bank_card: bankCard,
    joined_at: (profile?.created_at || authUser.created_at || new Date().toISOString()).slice(0, 10)
  };

  if (role === 'guide') {
    let { data: guideCard } = await supabase
      .from('guides')
      .select('*')
      .eq('user_id', authUser.id)
      .maybeSingle();

    if (!guideCard && baseUser.linked_guide_id) {
      const res = await supabase
        .from('guides')
        .select('*')
        .eq('id', baseUser.linked_guide_id)
        .maybeSingle();
      guideCard = res.data;
    }

    // 若 profiles 表中 linked_guide_id 尚未回填，自动同步补齐
    if (guideCard?.id && profile?.linked_guide_id !== guideCard.id) {
      await supabase
        .from('profiles')
        .update({ linked_guide_id: guideCard.id, guide_code: guideCard.guide_code || baseUser.guide_code })
        .eq('id', authUser.id);
    }

    return {
      ...baseUser,
      linked_guide_id: guideCard?.id || baseUser.linked_guide_id,
      guide_code: guideCard?.guide_code || baseUser.guide_code,
      tagline: guideCard?.tagline || `认证地陪 · ${baseUser.city}本地向导`,
      daily_rate: guideCard?.daily_rate ?? 150,
      has_car: guideCard?.has_car ?? true,
      vehicle_model: guideCard?.vehicle_model || '私家车 (认证通过)',
      languages: guideCard?.languages || ['中文', '英语'],
      tags: guideCard?.tags || ['司机兼导游', '资深吃货'],
      bio: guideCard?.bio || '熟悉本地小众路线与地道美食，欢迎随时联系定制行程！',
      account: {
        available_balance: Number(guideCard?.available_balance ?? 0),
        escrow_pending: Number(guideCard?.escrow_pending ?? 0),
        total_earned: Number(guideCard?.total_earned ?? 0),
        payout_method:
          guideCard?.payout_method ||
          (bankCard ? `${bankCard.bank_name} (尾号 ${bankCard.card_number.slice(-4)})` : '待绑定银行卡'),
        transactions: []
      },
      _guideRecord: guideCard || null
    };
  }

  return baseUser;
}

export const authService = {
  /**
   * 获取当前浏览器中已存在的 Supabase 登录会话
   */
  async getCurrentUser() {
    if (!isSupabaseConfigured || !supabase) return null;
    const { data, error } = await supabase.auth.getSession();
    if (error || !data?.session?.user) return null;
    return hydrateSupabaseUser(data.session.user);
  },

  /**
   * 监听 Supabase Auth 状态变化（如多标签页同步登出、Token 刷新）
   */
  onAuthStateChange(callback) {
    if (!isSupabaseConfigured || !supabase) return () => {};
    const { data } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === 'SIGNED_OUT' || !session?.user) {
        callback(null);
      } else if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
        const hydrated = await hydrateSupabaseUser(session.user);
        callback(hydrated);
      }
    });
    return () => data?.subscription?.unsubscribe();
  },

  /**
   * 登录（真实 Supabase Auth + 地陪专属编号强校验）
   */
  async login({ email, password, role = 'traveler', guideCode = '' }) {
    const normalizedEmail = (email || '').trim().toLowerCase();
    const normalizedCode = (guideCode || '').trim().toUpperCase();

    if (!normalizedEmail || !password) {
      throw new Error('请输入完整的邮箱与登录密码。');
    }

    if (role === 'guide' && !normalizedCode) {
      throw new Error('地陪登录必须输入与账号关联的专属【地陪编号】！');
    }

    // 分支 A：真实 Supabase 云端认证
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password
      });

      if (error) {
        throw new Error(mapSupabaseError(error));
      }

      const hydratedUser = await hydrateSupabaseUser(data.user);

      // 严格校验角色：已认证为地陪的账号，禁止再作为“自由行游客”登录
      if (role === 'traveler' && hydratedUser.role === 'guide') {
        await supabase.auth.signOut();
        throw new Error(
          '该账号已认证为【兼职地陪】，不可再以“自由行游客”身份登录！请切换至“认证兼职地陪”选项卡并输入您的专属地陪编号登录。'
        );
      }

      // 校验地陪角色与专属地陪编号
      if (role === 'guide') {
        if (hydratedUser.role !== 'guide' || !hydratedUser.guide_code) {
          await supabase.auth.signOut();
          throw new Error('该邮箱未注册为认证地陪，请切换至“自由行游客”登录或先注册地陪账号。');
        }
        if (hydratedUser.guide_code.toUpperCase() !== normalizedCode) {
          await supabase.auth.signOut();
          throw new Error('地陪编号与当前邮箱账号不匹配，请核对您的专属地陪编号！');
        }
      }

      return hydratedUser;
    }

    // 分支 B：本地未配置 .env.local 时的演示模式回退
    await delay();
    const existingByEmail = REGISTERED_USERS.find(
      (u) => u.email.toLowerCase() === normalizedEmail
    );

    if (role === 'traveler' && existingByEmail?.role === 'guide') {
      throw new Error(
        '该账号已认证为【兼职地陪】，不可再以“自由行游客”身份登录！请切换至“认证兼职地陪”并输入您的地陪编号登录。'
      );
    }

    if (role === 'guide') {
      const matchedGuide = REGISTERED_USERS.find(
        (u) =>
          u.role === 'guide' &&
          u.guide_code?.toUpperCase() === normalizedCode &&
          u.email.toLowerCase() === normalizedEmail
      );
      if (!matchedGuide) {
        throw new Error('地陪编号不存在或与邮箱不匹配（本地演示编号：GD-2026-0101）。');
      }
      return { ...matchedGuide };
    }

    if (existingByEmail && existingByEmail.role === 'traveler') {
      return { ...existingByEmail };
    }

    const demoTraveler = REGISTERED_USERS.find((u) => u.id === 'u-traveler-01');
    return { ...demoTraveler, email: normalizedEmail };
  },

  /**
   * 注册（真实 Supabase Auth SignUp + 自动颁发唯一地陪编号）
   */
  async register({ email, password, name, role = 'traveler', city = '奥克兰' }) {
    const normalizedEmail = (email || '').trim().toLowerCase();
    const displayName = (name || '').trim();

    if (!normalizedEmail || !displayName || !password) {
      throw new Error('请完整填写昵称、邮箱与登录密码。');
    }
    if (password.length < 6) {
      throw new Error('为了账号安全，登录密码至少需要 6 位字符。');
    }

    const country = CITY_COUNTRY_MAP[city] || '海外';
    const guideCode = role === 'guide' ? await generateUniqueGuideCode() : null;
    const avatarUrl =
      role === 'guide'
        ? 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=300&auto=format&fit=crop&q=80'
        : 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80';

    // 分支 A：真实 Supabase Auth 注册
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.auth.signUp({
        email: normalizedEmail,
        password,
        options: {
          data: {
            name: displayName,
            role,
            city,
            country,
            guide_code: guideCode,
            avatar_url: avatarUrl
          }
        }
      });

      if (error) {
        throw new Error(mapSupabaseError(error));
      }

      const needsEmailConfirm = Boolean(data.user && !data.session);
      const hydratedUser = data.session
        ? await hydrateSupabaseUser(data.user)
        : {
            id: data.user?.id,
            email: normalizedEmail,
            name: displayName,
            role,
            city,
            country,
            guide_code: guideCode,
            avatar_url: avatarUrl,
            joined_at: new Date().toISOString().slice(0, 10)
          };

      return {
        user: { ...hydratedUser, needsEmailConfirm },
        createdGuide: hydratedUser._guideRecord || null
      };
    }

    // 分支 B：本地未配置 .env.local 时的演示模式回退
    await delay(280);
    const exists = REGISTERED_USERS.some((u) => u.email.toLowerCase() === normalizedEmail);
    if (exists) {
      throw new Error('该邮箱已被注册，请直接切换至登录页或更换邮箱。');
    }

    const userId = `u-${Date.now()}`;
    if (role === 'guide') {
      const guideId = `g-${Date.now()}`;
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
      return { user: { ...newGuideUser, needsEmailConfirm: false }, createdGuide: newGuideRecord };
    }

    const newTravelerUser = {
      id: userId,
      name: displayName,
      email: normalizedEmail,
      role: 'traveler',
      avatar_url: avatarUrl,
      city: city || '上海',
      joined_at: new Date().toISOString().slice(0, 10),
      bank_card: null
    };
    REGISTERED_USERS.push(newTravelerUser);
    return { user: { ...newTravelerUser, needsEmailConfirm: false }, createdGuide: null };
  },

  /**
   * 绑定或更新银行卡（游客用于交易支付，地陪用于余额提现）
   */
  async bindBankCard(user, { bank_name, card_number, holder_name }) {
    const cleanDigits = String(card_number || '').replace(/\s+/g, '');
    if (!bank_name || cleanDigits.length < 8 || !holder_name) {
      throw new Error('请填写完整的开户银行、持卡人姓名及有效银行卡号（至少8位）。');
    }
    const last4 = cleanDigits.slice(-4);
    const maskedNumber = `${cleanDigits.slice(0, 4)} **** **** ${last4}`;
    const bankCardObj = {
      bank_name: bank_name.trim(),
      card_number: maskedNumber,
      holder_name: holder_name.trim(),
      last4
    };
    const payoutLabel = `${bankCardObj.bank_name} (尾号 ${last4})`;

    if (isSupabaseConfigured && supabase && user?.id) {
      await supabase
        .from('profiles')
        .update({
          bank_name: bankCardObj.bank_name,
          bank_card_number: maskedNumber,
          bank_card_holder: bankCardObj.holder_name
        })
        .eq('id', user.id);

      if (user.role === 'guide' && user.linked_guide_id) {
        await supabase
          .from('guides')
          .update({ payout_method: payoutLabel })
          .eq('id', user.linked_guide_id);
      }
    } else {
      await delay(200);
      const target = REGISTERED_USERS.find((u) => u.id === user?.id);
      if (target) {
        target.bank_card = bankCardObj;
        if (target.account) target.account.payout_method = payoutLabel;
      }
    }

    return { bankCard: bankCardObj, payoutLabel };
  },

  /**
   * 游客严格实名与资质认证升级为地陪：
   * - 颁发全站唯一地陪编号 (GD-2026-XXXX)
   * - 自动将角色永久变更为 'guide'，不再是普通游客
   * - 同步绑定提现银行卡并上架地陪名片
   */
  async upgradeTravelerToGuide(user, payload) {
    if (!user) throw new Error('请先登录后再进行地陪资质认证！');
    if (user.role === 'guide') throw new Error('您已经是认证地陪，无需重复申请。');

    const {
      full_name,
      id_number,
      residency_type,
      city,
      daily_rate,
      has_car,
      vehicle_model,
      driver_license,
      languages,
      tags,
      tagline,
      bio,
      bank_name,
      card_number,
      holder_name
    } = payload;

    if (!full_name?.trim() || !id_number?.trim() || !residency_type?.trim() || !bio?.trim()) {
      throw new Error('请完整填写所有实名与资质认证必填项！');
    }
    if (has_car && !driver_license?.trim()) {
      throw new Error('选择提供车辆服务时，必须填写本地有效驾照编号！');
    }

    const { bankCard, payoutLabel } = await this.bindBankCard(user, {
      bank_name,
      card_number,
      holder_name: holder_name || full_name
    });

    const guideCode = await generateUniqueGuideCode();
    const country = CITY_COUNTRY_MAP[city] || '海外';
    const langArray = Array.isArray(languages)
      ? languages
      : String(languages || '中文, 英语')
          .split(/[,，]/)
          .map((s) => s.trim())
          .filter(Boolean);

    let createdGuide = null;

    if (isSupabaseConfigured && supabase) {
      const { data: gData, error: gError } = await supabase
        .from('guides')
        .insert([
          {
            user_id: user.id,
            guide_code: guideCode,
            full_name: full_name.trim(),
            city,
            country,
            avatar_url: user.avatar_url,
            daily_rate: Number(daily_rate) || 150,
            has_car: Boolean(has_car),
            vehicle_model: has_car ? vehicle_model : '公共交通/徒步向导',
            driver_license: has_car ? driver_license.trim() : null,
            id_number: id_number.trim(),
            residency_type: residency_type.trim(),
            languages: langArray,
            tags: tags?.length ? tags : ['摄影达人', '资深吃货'],
            tagline: tagline?.trim() || `认证兼职地陪 · ${city}本地向导`,
            bio: bio.trim(),
            payout_method: payoutLabel
          }
        ])
        .select()
        .single();

      if (gError || !gData?.id) {
        throw new Error(gError?.message || '写入地陪资质档案失败，请检查 Supabase 表字段是否已同步最新 schema.sql');
      }
      createdGuide = gData;

      const { error: pError } = await supabase
        .from('profiles')
        .upsert({
          id: user.id,
          email: user.email,
          role: 'guide',
          name: full_name.trim(),
          city,
          country,
          guide_code: guideCode,
          linked_guide_id: gData.id,
          bank_name: bankCard.bank_name,
          bank_card_number: bankCard.card_number,
          bank_card_holder: bankCard.holder_name,
          id_number: id_number.trim(),
          residency_type: residency_type.trim()
        });

      if (pError) {
        throw new Error(`同步用户档案 linked_guide_id 失败：${pError.message}`);
      }
    } else {
      await delay(320);
      const newGuideId = `g-${Date.now()}`;
      createdGuide = {
        id: newGuideId,
        user_id: user.id,
        guide_code: guideCode,
        full_name: full_name.trim(),
        city,
        country,
        avatar_url: user.avatar_url,
        rating: 5.0,
        review_count: 1,
        daily_rate: Number(daily_rate) || 150,
        has_car: Boolean(has_car),
        vehicle_model: has_car ? vehicle_model : '公共交通/徒步向导',
        driver_license: has_car ? driver_license.trim() : null,
        id_number: id_number.trim(),
        residency_type: residency_type.trim(),
        languages: langArray,
        tags: tags?.length ? tags : ['摄影达人', '资深吃货'],
        tagline: tagline?.trim() || `认证兼职地陪 · ${city}本地向导`,
        bio: bio.trim(),
        is_verified: true,
        status: 'active'
      };
      INITIAL_DB.guides.unshift(createdGuide);
    }

    const upgradedUser = {
      ...user,
      role: 'guide',
      name: full_name.trim(),
      city,
      country,
      guide_code: guideCode,
      linked_guide_id: createdGuide.id,
      id_number: id_number.trim(),
      residency_type: residency_type.trim(),
      tagline: createdGuide.tagline,
      daily_rate: createdGuide.daily_rate,
      has_car: createdGuide.has_car,
      vehicle_model: createdGuide.vehicle_model,
      languages: createdGuide.languages,
      tags: createdGuide.tags,
      bio: createdGuide.bio,
      bank_card: bankCard,
      account: {
        available_balance: 0,
        escrow_pending: 0,
        total_earned: 0,
        payout_method: payoutLabel,
        transactions: []
      }
    };

    const idx = REGISTERED_USERS.findIndex((u) => u.id === user.id);
    if (idx !== -1) {
      REGISTERED_USERS[idx] = upgradedUser;
    } else {
      REGISTERED_USERS.push(upgradedUser);
    }

    return { upgradedUser, createdGuide };
  },

  async getDemoUserByRole(role) {
    await delay(140);
    return { ...(REGISTERED_USERS.find((u) => u.role === role) || REGISTERED_USERS[0]) };
  },

  async updateProfile(userId, updates) {
    if (isSupabaseConfigured && supabase) {
      await supabase
        .from('profiles')
        .update({
          name: updates.name,
          city: updates.city,
          country: updates.country,
          avatar_url: updates.avatar_url
        })
        .eq('id', userId);
      return { ...updates };
    }

    await delay(240);
    const target = REGISTERED_USERS.find((u) => u.id === userId);
    if (target) Object.assign(target, updates);
    return { ...updates };
  },

  async logout() {
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut();
      return true;
    }
    await delay(120);
    return true;
  }
};
