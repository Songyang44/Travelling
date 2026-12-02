/**
 * ============================================================================
 * 自由行 (TravelCompanion) - 高复用企业级分层 React 脚手架生成器 (ESM 版)
 * ----------------------------------------------------------------------------
 * 分层架构：
 * 1. constants/ & utils/  -> 纯函数、格式化、筛选算法、常量配置（100% 脱离 UI 复用）
 * 2. services/            -> 按业务领域拆分的 Supabase Repository 仓库层
 * 3. hooks/               -> 封装状态管理与业务流程的 Custom Hooks
 * 4. components/ui/       -> 高度复用的原子级 UI 组件（Modal, Button, Badge, FormField）
 * 5. views/ & modals/     -> 轻量级展示层
 * ============================================================================
 */

import fs from 'fs';
import path from 'path';

console.log('🚀 开始生成高复用分层模块化工程...');

const files = {
  // ==========================================================================
  // LAYER 0: 构建、全局样式与 Supabase 数据库建表脚本
  // ==========================================================================
  'vite.config.js': `import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // 允许 Vite 在构建时同时识别 VITE_ 和 SUPABASE_ 前缀的环境变量
  envPrefix: ['VITE_', 'SUPABASE_'],
});
`,

  'src/index.css': `@import "tailwindcss";
`,

  'supabase/schema.sql': `-- ============================================================================
-- 自由行 (TravelCompanion) - Supabase 认证与用户档案初始化脚本
-- 使用方法：复制本文件全部内容 -> 打开 Supabase 控制台 -> SQL Editor -> Run
-- ============================================================================

-- 1. 用户档案表 (关联 Supabase 内置 auth.users)
create table if not exists public.profiles (
  id uuid references auth.users on delete cascade primary key,
  email text unique not null,
  name text not null,
  role text not null default 'traveler' check (role in ('traveler', 'guide')),
  avatar_url text,
  city text default '奥克兰',
  country text default '新西兰',
  guide_code text unique,
  linked_guide_id uuid,
  bank_name text,
  bank_card_number text,
  bank_card_holder text,
  id_number text,
  residency_type text,
  created_at timestamptz default now()
);

-- 兼容已建旧表：自动补齐新增字段
alter table public.profiles add column if not exists guide_code text unique;
alter table public.profiles add column if not exists linked_guide_id uuid;
alter table public.profiles add column if not exists bank_name text;
alter table public.profiles add column if not exists bank_card_number text;
alter table public.profiles add column if not exists bank_card_holder text;
alter table public.profiles add column if not exists id_number text;
alter table public.profiles add column if not exists residency_type text;

-- 2. 兼职地陪服务名片表
create table if not exists public.guides (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references public.profiles(id) on delete cascade,
  guide_code text unique not null,
  full_name text not null,
  city text not null,
  country text not null,
  avatar_url text,
  rating numeric(2,1) default 5.0,
  review_count integer default 1,
  daily_rate integer default 150,
  has_car boolean default true,
  vehicle_model text default '私家车 (认证通过)',
  driver_license text,
  id_number text,
  residency_type text,
  languages text[] default '{"中文", "英语"}',
  tags text[] default '{"司机兼导游", "资深吃货"}',
  tagline text,
  bio text,
  is_verified boolean default true,
  status text default 'active',
  available_balance numeric(10,2) default 0,
  escrow_pending numeric(10,2) default 0,
  total_earned numeric(10,2) default 0,
  payout_method text default '待绑定银行卡',
  created_at timestamptz default now()
);

alter table public.guides add column if not exists driver_license text;
alter table public.guides add column if not exists id_number text;
alter table public.guides add column if not exists residency_type text;
alter table public.guides add column if not exists available_balance numeric(10,2) default 0;
alter table public.guides add column if not exists escrow_pending numeric(10,2) default 0;
alter table public.guides add column if not exists total_earned numeric(10,2) default 0;
alter table public.guides add column if not exists payout_method text default '待绑定银行卡';

-- 3. 开启行级安全策略 (RLS)
alter table public.profiles enable row level security;
alter table public.guides enable row level security;

-- 允许所有人读取公开档案与地陪列表（便于展示主页与校验地陪编号）
drop policy if exists "Public profiles are viewable by everyone" on public.profiles;
create policy "Public profiles are viewable by everyone"
  on public.profiles for select using (true);

drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile"
  on public.profiles for insert with check (auth.uid() = id);

drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile"
  on public.profiles for update using (auth.uid() = id);

drop policy if exists "Public guides are viewable by everyone" on public.guides;
create policy "Public guides are viewable by everyone"
  on public.guides for select using (true);

drop policy if exists "Guides can update own guide card" on public.guides;
create policy "Guides can update own guide card"
  on public.guides for update using (auth.uid() = user_id);

drop policy if exists "Authenticated users can insert guide card" on public.guides;
create policy "Authenticated users can insert guide card"
  on public.guides for insert with check (auth.uid() = user_id);

-- 4. 注册触发器：当 auth.users 新增用户时，自动创建 profiles 与 guides 记录
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  v_role text := coalesce(new.raw_user_meta_data->>'role', 'traveler');
  v_name text := coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1));
  v_city text := coalesce(new.raw_user_meta_data->>'city', '奥克兰');
  v_country text := coalesce(new.raw_user_meta_data->>'country', '新西兰');
  v_avatar text := coalesce(new.raw_user_meta_data->>'avatar_url', '');
  v_guide_code text := new.raw_user_meta_data->>'guide_code';
  v_new_guide_id uuid;
begin
  -- 先写入 profiles 主表
  insert into public.profiles (
    id, email, name, role, avatar_url, city, country, guide_code
  )
  values (
    new.id,
    new.email,
    v_name,
    v_role,
    v_avatar,
    v_city,
    v_country,
    v_guide_code
  );

  -- 如果是地陪身份，同步创建 guides 名片并回填 linked_guide_id
  if v_role = 'guide' and v_guide_code is not null then
    insert into public.guides (
      user_id, guide_code, full_name, city, country, avatar_url, tagline, bio
    )
    values (
      new.id,
      v_guide_code,
      v_name,
      v_city,
      v_country,
      v_avatar,
      '新晋认证地陪 · ' || v_city || '本地向导',
      '刚加入自由行平台，熟悉本地小众玩法与地道美食，欢迎随时联系定制行程！'
    )
    returning id into v_new_guide_id;

    update public.profiles
    set linked_guide_id = v_new_guide_id
    where id = new.id;
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 5. 实时聊天消息表 (Supabase Realtime + 历史记录持久化)
create table if not exists public.messages (
  id uuid default gen_random_uuid() primary key,
  conversation_id text not null,
  sender_id text not null,
  sender_name text not null,
  sender_avatar text,
  sender_role text default 'traveler',
  receiver_id text not null,
  receiver_name text,
  receiver_avatar text,
  receiver_role text default 'traveler',
  content text not null,
  is_read boolean default false,
  created_at timestamptz default now()
);

create index if not exists idx_messages_conversation_id on public.messages(conversation_id);
create index if not exists idx_messages_sender_id on public.messages(sender_id);
create index if not exists idx_messages_receiver_id on public.messages(receiver_id);

alter table public.messages enable row level security;
alter table public.messages replica identity full;

drop policy if exists "Users can view own messages" on public.messages;
create policy "Users can view own messages"
  on public.messages for select
  using (auth.uid()::text = sender_id or auth.uid()::text = receiver_id);

drop policy if exists "Users can send messages" on public.messages;
create policy "Users can send messages"
  on public.messages for insert
  with check (auth.uid()::text = sender_id);

drop policy if exists "Users can mark received messages read" on public.messages;
create policy "Users can mark received messages read"
  on public.messages for update
  using (auth.uid()::text = receiver_id);

-- 开启 public.messages 表的 Supabase Realtime 实时推送（重复执行安全）
do $$
begin
  alter publication supabase_realtime add table public.messages;
exception
  when duplicate_object then null;
end $$;
`,

  // ==========================================================================
  // LAYER 1: 配置与常量层 (config/ & constants/)
  // ==========================================================================
  'src/config/supabase.js': `import { createClient } from '@supabase/supabase-js';

// 静态读取环境变量（同时兼容 Vercel 上的 SUPABASE_* 与本地 VITE_SUPABASE_*）
const supabaseUrl = (
  import.meta.env.VITE_SUPABASE_URL ||
  import.meta.env.SUPABASE_URL ||
  ''
).trim();

const supabaseAnonKey = (
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  import.meta.env.SUPABASE_ANON_KEY ||
  ''
).trim();

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    supabaseUrl.startsWith('http') &&
    !supabaseUrl.includes('your-project-id')
);

export const supabaseConfig = {
  url: supabaseUrl || 'https://your-project-id.supabase.co',
  anonKey: supabaseAnonKey || 'your-public-anon-key',
  isConnected: isSupabaseConfigured
};

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;
`,

  'src/constants/options.js': `import { Users, HandCoins, MessageSquare, BookOpen } from 'lucide-react';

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
`,

  // ==========================================================================
  // LAYER 2: 纯函数工具层 (utils/) - 独立于 React，可复用于 Web/App/小程序
  // ==========================================================================
  'src/utils/formatters.js': `/**
 * 格式化货币显示
 */
export const formatCurrency = (amount, currency = 'USD') => {
  return \`$\${Number(amount || 0).toLocaleString()} \${currency}\`;
};

/**
 * 信用体系核心算法：根据新评价重新计算地陪均分，并判断是否触发低于 4.0 分暂停接单机制
 */
export const calculateGuideRating = (currentRating, reviewCount, newScore) => {
  const nextCount = reviewCount + 1;
  const rawAvg = (currentRating * reviewCount + newScore) / nextCount;
  const nextRating = Math.round(rawAvg * 10) / 10;
  const isSuspended = nextRating < 4.0;

  return {
    rating: nextRating,
    review_count: nextCount,
    status: isSuspended ? 'suspended_low_rating' : 'active',
    isSuspended
  };
};

/**
 * 判断地陪是否处于低分限制状态
 */
export const isGuideSuspended = (guide) => {
  return guide.rating < 4.0 || guide.status === 'suspended_low_rating';
};
`,

  'src/utils/filters.js': `/**
 * 地陪多条件过滤（含关键词检索）与评分降序排列纯函数
 */
export const filterAndSortGuides = (guides, { city, lang, tag, maxPrice, keyword = '' }) => {
  const kw = keyword.trim().toLowerCase();
  return guides
    .filter((g) => {
      const matchCity = city === 'all' || g.city === city;
      const matchLang = lang === 'all' || g.languages.includes(lang);
      const matchTag = tag === 'all' || g.tags.includes(tag);
      const matchPrice = g.daily_rate <= maxPrice;
      const matchKeyword =
        !kw ||
        [
          g.full_name,
          g.city,
          g.country,
          g.tagline,
          g.bio,
          g.vehicle_model,
          ...(g.tags || []),
          ...(g.languages || [])
        ]
          .filter(Boolean)
          .some((field) => String(field).toLowerCase().includes(kw));

      return matchCity && matchLang && matchTag && matchPrice && matchKeyword;
    })
    .sort((a, b) => b.rating - a.rating);
};

/**
 * 游客悬赏大厅关键词检索纯函数（供地陪搜索符合自身条件的悬赏单）
 */
export const filterBountiesByKeyword = (bounties, keyword = '') => {
  const kw = keyword.trim().toLowerCase();
  if (!kw) return bounties;
  return bounties.filter((b) =>
    [b.title, b.city, b.requirements, b.description, b.traveler_name, b.travel_dates]
      .filter(Boolean)
      .some((field) => String(field).toLowerCase().includes(kw))
  );
};

/**
 * 互动社区帖子关键词检索纯函数（供游客与地陪搜索感兴趣的游记/攻略）
 */
export const filterPostsByKeyword = (posts, keyword = '') => {
  const kw = keyword.trim().toLowerCase();
  if (!kw) return posts;
  return posts.filter((p) =>
    [p.title, p.content, p.city, p.category, p.author_name]
      .filter(Boolean)
      .some((field) => String(field).toLowerCase().includes(kw))
  );
};
`,

  'src/utils/userResolver.js': `/**
 * 将点击的任意用户名（帖子作者、评论者、悬赏发布者、地陪）解析为标准公开主页数据对象
 */
export const resolvePublicUser = (userRef, guides = []) => {
  if (!userRef) return null;

  const matchedGuide = guides.find(
    (g) =>
      (userRef.linked_guide_id && g.id === userRef.linked_guide_id) ||
      (userRef.user_id && g.user_id === userRef.user_id) ||
      (userRef.id && (g.id === userRef.id || g.user_id === userRef.id)) ||
      (userRef.name && g.full_name === userRef.name)
  );

  if (matchedGuide) {
    return {
      id: matchedGuide.user_id || matchedGuide.id,
      user_id: matchedGuide.user_id || matchedGuide.id,
      linked_guide_id: matchedGuide.id,
      name: matchedGuide.full_name,
      avatar_url: matchedGuide.avatar_url,
      role: 'guide',
      city: \`\${matchedGuide.country} · \${matchedGuide.city}\`,
      tagline: matchedGuide.tagline,
      bio: matchedGuide.bio,
      guideData: matchedGuide
    };
  }

  const displayName = userRef.name || '自由行用户';
  const fallbackId = userRef.user_id || userRef.id || \`u-public-\${displayName}\`;

  return {
    id: fallbackId,
    user_id: fallbackId,
    linked_guide_id: null,
    name: displayName,
    avatar_url:
      userRef.avatar_url ||
      \`https://api.dicebear.com/9.x/avataaars/svg?seed=\${encodeURIComponent(displayName)}\`,
    role: userRef.role || 'traveler',
    city: userRef.city || '全球自由行探索者',
    tagline: '热爱深度自由行与结交同好',
    bio: userRef.bio || '喜欢在社区分享和讨论小众旅行体验，欢迎点击下方按钮私聊交流行程！',
    guideData: null
  };
};
`,

  // ==========================================================================
  // LAYER 3: 按业务领域拆分的 Supabase 服务仓库层 (services/)
  // ==========================================================================
  'src/services/mockData.js': `export const INITIAL_DB = {
  guides: [
    {
      id: 'g-101',
      user_id: 'u-001',
      guide_code: 'GD-2026-0101',
      full_name: '陈默 (Ethan)',
      city: '奥克兰',
      country: '新西兰',
      avatar_url: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=300&auto=format&fit=crop&q=80',
      rating: 4.9,
      review_count: 48,
      daily_rate: 160,
      has_car: true,
      vehicle_model: '丰田汉兰达 7座 SUV (全险)',
      languages: ['中文', '英语'],
      tags: ['司机兼导游', '摄影达人', '资深吃货'],
      tagline: '奥大研究生 · 旅居新西兰6年',
      bio: '熟悉奥克兰及北岛所有小众黑沙滩与酒庄，自带索尼全画幅微单，免费帮拍旅拍大片，老人小孩出行节奏把控极佳。',
      is_verified: true,
      status: 'active'
    },
    {
      id: 'g-102',
      user_id: 'u-002',
      guide_code: 'GD-2026-0102',
      full_name: '林夏 (Natsu)',
      city: '京都',
      country: '日本',
      avatar_url: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=300&auto=format&fit=crop&q=80',
      rating: 5.0,
      review_count: 62,
      daily_rate: 135,
      has_car: false,
      vehicle_model: '精熟京都电车与巴士路线',
      languages: ['中文', '日语'],
      tags: ['历史文化通', '资深吃货', '摄影达人'],
      tagline: '京都艺术大学在读 · 深度文化向导',
      bio: '带你避开清水寺人潮，深入岚山秘境与本地人排队的老牌怀石料理店，可协助电话预约米其林与和服体验。',
      is_verified: true,
      status: 'active'
    },
    {
      id: 'g-103',
      user_id: 'u-003',
      guide_code: 'GD-2026-0103',
      full_name: 'Marcus 马克',
      city: '皇后镇',
      country: '新西兰',
      avatar_url: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=300&auto=format&fit=crop&q=80',
      rating: 4.8,
      review_count: 35,
      daily_rate: 210,
      has_car: true,
      vehicle_model: '斯巴鲁傲虎四驱越野车',
      languages: ['中文', '英语'],
      tags: ['司机兼导游', '户外探险', '亲子友好'],
      tagline: '持证户外向导 · 冬季滑雪教练',
      bio: '皇后镇、瓦纳卡深度户外玩家，可代订跳伞、滑翔伞协议价，冬季可提供南山雪场一对一陪滑。',
      is_verified: true,
      status: 'active'
    },
    {
      id: 'g-104',
      user_id: 'u-004',
      guide_code: 'GD-2026-0104',
      full_name: 'Sora 苍井',
      city: '雷克雅未克',
      country: '冰岛',
      avatar_url: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=300&auto=format&fit=crop&q=80',
      rating: 4.9,
      review_count: 27,
      daily_rate: 240,
      has_car: true,
      vehicle_model: '路虎发现四驱防滑版',
      languages: ['中文', '英语'],
      tags: ['司机兼导游', '极光猎人', '摄影达人'],
      tagline: '冰岛极光摄影师 · 黄金圈专家',
      bio: '精通冰岛极端天气雪地驾驶，实时追踪太阳风与云层图，带你去无光污染秘境守候欧若拉极光。',
      is_verified: true,
      status: 'active'
    },
    {
      id: 'g-105',
      user_id: 'u-005',
      guide_code: 'GD-2026-0105',
      full_name: '张伟 (低分降权演示)',
      city: '奥克兰',
      country: '新西兰',
      avatar_url: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=300&auto=format&fit=crop&q=80',
      rating: 3.7,
      review_count: 14,
      daily_rate: 95,
      has_car: true,
      vehicle_model: '紧凑型两厢轿车',
      languages: ['中文'],
      tags: ['司机兼导游'],
      tagline: '兼职接送司机',
      bio: '提供机场接送与市区基础代步服务。',
      is_verified: true,
      status: 'suspended_low_rating'
    }
  ],
  bounties: [
    {
      id: 'b-201',
      traveler_name: '王女士 (北京)',
      title: '7月2日奥克兰周边3日游，带父母出行需有车+慢节奏',
      city: '奥克兰',
      travel_dates: '2026-07-02 至 2026-07-04 (3天)',
      budget: 540,
      requirements: '需7座舒适SUV · 司机兼导游 · 熟悉中餐',
      description: '一家四口（含两位60岁老人），不希望行程太赶，想去穆里怀黑沙滩、德文波特小镇和霍比特村，希望地陪耐心细心。',
      status: 'open',
      bids: [
        {
          id: 'bid-1',
          guide_id: 'g-101',
          guide_name: '陈默 (Ethan)',
          guide_rating: 4.9,
          proposed_price: 510,
          pitch: '王女士您好！我有7座汉兰达SUV，上下车非常方便老人，霍比特村门票我也可以提前帮您代订省去排队。'
        }
      ]
    },
    {
      id: 'b-202',
      traveler_name: '阿泽 (上海)',
      title: '京都红叶季双人情侣跟拍 + 小众寺庙一日游',
      city: '京都',
      travel_dates: '2026-11-20 (1天)',
      budget: 180,
      requirements: '摄影技术好 · 懂日语预约餐厅',
      description: '想避开游客拍一组和服写真，顺便找一家当地人常去的和牛烤肉店，需要地陪提前帮忙电话预约。',
      status: 'open',
      bids: []
    }
  ],
  posts: [
    {
      id: 'p-301',
      author_name: '陈默 (Ethan)',
      author_avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&auto=format&fit=crop&q=80',
      author_role: 'guide',
      linked_guide_id: 'g-101',
      city: '奥克兰',
      category: '私藏路线',
      title: '奥克兰本地人私藏！比天空塔更适合看日落的3个免费秘境',
      content: '很多游客来奥克兰只知道去伊甸山和天空塔，其实北岸的 Takapuna 海岸线和西区的 Piha 狮子岩日落才真正让人震撼。建议下午4点出发，顺路还能在当地鱼薯店买一份现炸 Snapper...',
      image_url: 'https://images.unsplash.com/photo-1507699622108-4be3abd695ad?w=800&auto=format&fit=crop&q=80',
      likes_count: 86,
      liked_by_me: false,
      created_at: '2小时前',
      comments: [{ id: 'c-1', user_name: '小鹿乱撞', content: '太实用了！下个月去奥克兰就准备找你带路~' }]
    },
    {
      id: 'p-302',
      author_name: '林夏 (Natsu)',
      author_avatar: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=100&auto=format&fit=crop&q=80',
      author_role: 'guide',
      linked_guide_id: 'g-102',
      city: '京都',
      category: '避坑指南',
      title: '京都清水寺早上6点半是什么体验？附最新交通与餐厅预约贴士',
      content: '想要拍出空无一人的二年坂、三年坂，一定要赶在早7点前抵达！另外提醒大家，京都现在很多网红餐厅不支持现场排队，必须提前两周用日语电话预约。',
      image_url: 'https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?w=800&auto=format&fit=crop&q=80',
      likes_count: 124,
      liked_by_me: false,
      created_at: '5小时前',
      comments: []
    }
  ],
  destinations: [
    {
      id: 'd-401',
      city: '奥克兰',
      english_name: 'Auckland',
      country: '新西兰 · 北岛',
      cover_url: 'https://images.unsplash.com/photo-1507699622108-4be3abd695ad?w=800&auto=format&fit=crop&q=80',
      best_months: ['12月', '1月', '2月', '3月'],
      season_summary: '12月 - 次年2月为南半球盛夏，阳光充沛、海水温暖，最适合出海观鲸、怀赫科岛品酒与黑沙滩日落徒步。',
      festivals: [
        { name: '奥克兰元宵灯节 (Lantern Festival)', date: '每年 2月', highlight: '南半球规模最大的文化庆典与烟花秀' },
        { name: '海港帆船节 (Anniversary Regatta)', date: '每年 1月底', highlight: '“千帆之都”数百艘帆船同框竞渡' }
      ],
      essential_tips: '市区公交可使用 AT HOP 卡；前往周边黑沙滩、霍比特村建议预约有车地陪，新西兰右舵靠左行驶需格外留意。'
    },
    {
      id: 'd-402',
      city: '京都',
      english_name: 'Kyoto',
      country: '日本 · 关西',
      cover_url: 'https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?w=800&auto=format&fit=crop&q=80',
      best_months: ['3月', '4月', '11月', '12月'],
      season_summary: '3月下旬-4月中旬为樱花季，11月中旬-12月初为红叶季，古刹与自然色彩交融，是京都颜值巅峰。',
      festivals: [
        { name: '京都祇园祭 (Gion Matsuri)', date: '每年 7月1日-31日', highlight: '日本三大祭典之一，华丽山鉾花车巡行' },
        { name: '岚山花灯路', date: '每年 12月', highlight: '竹林小径与渡月桥梦幻夜间点灯' }
      ],
      essential_tips: '怀石料理与人气烧肉店需提前2-4周日语电话预约；京都市内巴士旺季易堵车，建议地铁+步行结合。'
    },
    {
      id: 'd-403',
      city: '皇后镇',
      english_name: 'Queenstown',
      country: '新西兰 · 南岛',
      cover_url: 'https://images.unsplash.com/photo-1589802829985-817e51171b92?w=800&auto=format&fit=crop&q=80',
      best_months: ['6月', '7月', '8月', '12月', '1月'],
      season_summary: '四季皆宜：6-8月为世界级南半球反季滑雪胜地；11-4月适合高空跳伞、喷射快艇与高山徒步。',
      festivals: [
        { name: '皇后镇冬季嘉年华', date: '每年 6月下旬', highlight: '雪山派对、烟花秀与冰上趣味赛' },
        { name: '箭镇金秋节 (Arrowtown Autumn)', date: '每年 4月下旬', highlight: '南半球最绚烂的五彩秋叶盛典' }
      ],
      essential_tips: '跳伞与滑翔伞受高空风速影响大，务必安排在抵达皇后镇的前两天，留出天气改期余地。'
    },
    {
      id: 'd-404',
      city: '雷克雅未克',
      english_name: 'Reykjavik',
      country: '冰岛 · 首都圈',
      cover_url: 'https://images.unsplash.com/photo-1529963183134-61a90db47eaf?w=800&auto=format&fit=crop&q=80',
      best_months: ['9月', '10月', '11月', '2月', '3月'],
      season_summary: '9月至次年3月黑夜漫长，是观测北极光与探秘蓝冰洞的最佳窗口；6-8月则为午夜阳光与自驾环岛季。',
      festivals: [
        { name: '冰岛电波音乐节 (Iceland Airwaves)', date: '每年 11月', highlight: '全球独立音乐人在极光之城狂欢' },
        { name: '雷克雅未克冬季灯光节', date: '每年 2月初', highlight: '全城艺术灯光装置与免费博物馆之夜' }
      ],
      essential_tips: '冬季冰岛路面暗冰多、横风强，强烈建议雇佣熟悉本地路况的四驱车地陪担任司机兼向导。'
    }
  ],
  bookings: [
    {
      id: 'ord-8803',
      traveler_id: 'u-traveler-88',
      traveler_name: '周小姐 (成都)',
      guide_id: 'g-101',
      guide_name: '陈默 (Ethan)',
      city: '奥克兰',
      start_date: '2026-06-25',
      days: 2,
      total_amount: 320,
      status: 'in_progress', // 'in_progress' (正在进行) | 'escrow_held' (即将进行) | 'completed' (已经完成)
      rating_given: null
    },
    {
      id: 'ord-8801',
      traveler_id: 'u-traveler-01',
      traveler_name: '林小鹿 (自由行旅客)',
      guide_id: 'g-102',
      guide_name: '林夏 (Natsu)',
      city: '京都',
      start_date: '2026-06-18',
      days: 1,
      total_amount: 135,
      status: 'escrow_held',
      rating_given: null
    },
    {
      id: 'ord-8802',
      traveler_id: 'u-traveler-01',
      traveler_name: '林小鹿 (自由行旅客)',
      guide_id: 'g-101',
      guide_name: '陈默 (Ethan)',
      city: '奥克兰',
      start_date: '2026-07-05',
      days: 2,
      total_amount: 320,
      status: 'escrow_held',
      rating_given: null
    },
    {
      id: 'ord-8795',
      traveler_id: 'u-traveler-99',
      traveler_name: '王先生 (杭州)',
      guide_id: 'g-101',
      guide_name: '陈默 (Ethan)',
      city: '奥克兰',
      start_date: '2026-05-12',
      days: 3,
      total_amount: 480,
      status: 'completed',
      rating_given: 5
    },
    {
      id: 'ord-8790',
      traveler_id: 'u-traveler-77',
      traveler_name: '赵女士 (广州)',
      guide_id: 'g-101',
      guide_name: '陈默 (Ethan)',
      city: '奥克兰',
      start_date: '2026-04-18',
      days: 1,
      total_amount: 160,
      status: 'completed',
      rating_given: 5
    }
  ]
};
`,

  'src/services/guideService.js': `import { INITIAL_DB } from './mockData';
import { supabase, isSupabaseConfigured } from '../config/supabase';

const delay = (ms = 200) => new Promise((r) => setTimeout(r, ms));

export const guideService = {
  async getAll() {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from('guides')
        .select('*')
        .order('rating', { ascending: false });

      if (!error && Array.isArray(data)) {
        // 将云端真实注册的地陪与本地演示数据合并展示（避免刚建库时列表过空）
        const cloudCodes = new Set(data.map((g) => g.guide_code));
        const fallbackGuides = INITIAL_DB.guides.filter((g) => !cloudCodes.has(g.guide_code));
        return [...data, ...fallbackGuides];
      }
    }

    await delay();
    return [...INITIAL_DB.guides];
  },

  async create(payload) {
    if (isSupabaseConfigured && supabase) {
      const { data: sessionData } = await supabase.auth.getSession();
      const userId = sessionData?.session?.user?.id || null;
      const guideCode = payload.guide_code || \`GD-2026-\${Math.floor(1000 + Math.random() * 9000)}\`;

      const { data, error } = await supabase
        .from('guides')
        .insert([{ ...payload, user_id: userId, guide_code: guideCode }])
        .select()
        .single();

      if (!error && data) return data;
    }

    await delay(280);
    const newGuide = {
      id: \`g-\${Date.now()}\`,
      user_id: 'u-current',
      rating: 5.0,
      review_count: 1,
      is_verified: true,
      status: 'active',
      ...payload
    };
    INITIAL_DB.guides.unshift(newGuide);
    return newGuide;
  },

  async update(guideId, updates) {
    if (isSupabaseConfigured && supabase && !String(guideId).startsWith('g-')) {
      const { data, error } = await supabase
        .from('guides')
        .update(updates)
        .eq('id', guideId)
        .select()
        .single();

      if (!error && data) return data;
    }

    await delay(220);
    const target = INITIAL_DB.guides.find((g) => g.id === guideId);
    if (!target) return null;
    Object.assign(target, updates);
    return { ...target };
  }
};
`,

  'src/services/bookingService.js': `import { INITIAL_DB } from './mockData';
import { calculateGuideRating } from '../utils/formatters';
// import { supabase } from '../config/supabase';

const delay = (ms = 220) => new Promise((r) => setTimeout(r, ms));

export const bookingService = {
  async create(payload) {
    await delay();
    // TODO: const { data } = await supabase.from('bookings').insert([{ ...payload, status: 'escrow_held' }]).select().single();
    const order = {
      id: \`ord-\${Math.floor(1000 + Math.random() * 9000)}\`,
      status: 'escrow_held',
      rating_given: null,
      ...payload
    };
    INITIAL_DB.bookings.unshift(order);
    return order;
  },

  async startService(orderId) {
    await delay(180);
    // TODO: await supabase.from('bookings').update({ status: 'in_progress' }).eq('id', orderId);
    const order = INITIAL_DB.bookings.find((o) => o.id === orderId);
    if (order) {
      order.status = 'in_progress';
    }
    return order ? { ...order } : null;
  },

  async completeAndRate(orderId, guideId, score) {
    await delay();
    // TODO: 更新 bookings 表并触发 Supabase Trigger 重算 guides 评分
    const order = INITIAL_DB.bookings.find((o) => o.id === orderId);
    if (order) {
      order.status = 'completed';
      order.rating_given = score;
    }

    const guide = INITIAL_DB.guides.find((g) => g.id === guideId);
    if (guide) {
      const next = calculateGuideRating(guide.rating, guide.review_count, score);
      guide.rating = next.rating;
      guide.review_count = next.review_count;
      guide.status = next.status;
    }
    return { order, guide };
  }
};
`,

  'src/services/communityService.js': `import { INITIAL_DB } from './mockData';
// import { supabase } from '../config/supabase';

const delay = (ms = 200) => new Promise((r) => setTimeout(r, ms));

export const bountyService = {
  async getAll() {
    await delay();
    // TODO: const { data } = await supabase.from('bounties').select('*, bids:bounty_bids(*)');
    return [...INITIAL_DB.bounties];
  },
  async create(payload) {
    await delay();
    const item = { id: \`b-\${Date.now()}\`, status: 'open', bids: [], ...payload };
    INITIAL_DB.bounties.unshift(item);
    return item;
  },
  async addBid(bountyId, bidPayload) {
    await delay();
    const bounty = INITIAL_DB.bounties.find((b) => b.id === bountyId);
    const bid = { id: \`bid-\${Date.now()}\`, ...bidPayload };
    if (bounty) bounty.bids.push(bid);
    return bid;
  }
};

export const forumService = {
  async getAll() {
    await delay();
    // TODO: const { data } = await supabase.from('forum_posts').select('*, comments:post_comments(*)');
    return [...INITIAL_DB.posts];
  },
  async create(payload) {
    await delay();
    const post = {
      id: \`p-\${Date.now()}\`,
      likes_count: 1,
      liked_by_me: true,
      created_at: '刚刚',
      comments: [],
      ...payload
    };
    INITIAL_DB.posts.unshift(post);
    return post;
  }
};

export const wikiService = {
  async getAll() {
    await delay(150);
    // TODO: const { data } = await supabase.from('official_destinations').select('*');
    return [...INITIAL_DB.destinations];
  }
};
`,

  'src/services/authService.js': `import { INITIAL_DB } from './mockData';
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
    const candidate = \`GD-2026-\${rand}\`;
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
  return \`GD-2026-\${Date.now().toString().slice(-4)}\`;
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
      tagline: guideCard?.tagline || \`认证地陪 · \${baseUser.city}本地向导\`,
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
          (bankCard ? \`\${bankCard.bank_name} (尾号 \${bankCard.card_number.slice(-4)})\` : '待绑定银行卡'),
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

    const userId = \`u-\${Date.now()}\`;
    if (role === 'guide') {
      const guideId = \`g-\${Date.now()}\`;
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
        tagline: \`新晋认证地陪 · \${city}本地向导\`,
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
    const cleanDigits = String(card_number || '').replace(/\\s+/g, '');
    if (!bank_name || cleanDigits.length < 8 || !holder_name) {
      throw new Error('请填写完整的开户银行、持卡人姓名及有效银行卡号（至少8位）。');
    }
    const last4 = cleanDigits.slice(-4);
    const maskedNumber = \`\${cleanDigits.slice(0, 4)} **** **** \${last4}\`;
    const bankCardObj = {
      bank_name: bank_name.trim(),
      card_number: maskedNumber,
      holder_name: holder_name.trim(),
      last4
    };
    const payoutLabel = \`\${bankCardObj.bank_name} (尾号 \${last4})\`;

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
            tagline: tagline?.trim() || \`认证兼职地陪 · \${city}本地向导\`,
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
        throw new Error(\`同步用户档案 linked_guide_id 失败：\${pError.message}\`);
      }
    } else {
      await delay(320);
      const newGuideId = \`g-\${Date.now()}\`;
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
        tagline: tagline?.trim() || \`认证兼职地陪 · \${city}本地向导\`,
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
`,

  'src/services/chatService.js': `import { supabase, isSupabaseConfigured } from '../config/supabase';

/**
 * 统一解析聊天对象的通信 UID：
 * - 对于真实注册的地陪，优先使用其 auth.users 对应的 user_id，确保地陪登录后能实时收到消息
 * - 对于普通用户或演示账号，回退至 id
 */
export const getChatPeerId = (target) => {
  if (!target) return '';
  return String(target.user_id || target.id || '');
};

/**
 * 判断目标 ID 是否属于本地演示假账号（无真实登录端）
 */
export const isDemoPeerId = (peerId) => {
  const str = String(peerId || '');
  return !str || str.startsWith('u-') || str.startsWith('g-');
};

/**
 * 生成双人会话唯一 room ID（按字典序排序保证双向一致）
 */
export const getConversationId = (uidA, uidB) => {
  return [String(uidA), String(uidB)].sort().join('__');
};

/**
 * 格式化消息时间戳
 */
export const formatMessageTime = (isoString) => {
  if (!isoString) return '刚刚';
  try {
    const d = new Date(isoString);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '刚刚';
  }
};

export const chatService = {
  /**
   * 拉取当前登录用户在 Supabase 中的全部历史私信记录
   */
  async fetchUserMessages(currentUserId) {
    if (!isSupabaseConfigured || !supabase || !currentUserId || isDemoPeerId(currentUserId)) {
      return [];
    }

    const { data, error } = await supabase
      .from('messages')
      .select('*')
      .or(\`sender_id.eq.\${currentUserId},receiver_id.eq.\${currentUserId}\`)
      .order('created_at', { ascending: true });

    if (error) {
      console.warn('[chatService] 拉取历史消息失败:', error.message);
      return [];
    }
    return data || [];
  },

  /**
   * 发送一条消息并持久化到 Supabase public.messages 表
   */
  async sendMessage({ sender, receiver, content }) {
    const cleanText = String(content || '').trim();
    if (!cleanText) return null;

    const senderId = String(sender.id);
    const receiverId = getChatPeerId(receiver);
    const conversationId = getConversationId(senderId, receiverId);

    const payload = {
      conversation_id: conversationId,
      sender_id: senderId,
      sender_name: sender.name || '自由行用户',
      sender_avatar: sender.avatar_url || '',
      sender_role: sender.role || 'traveler',
      receiver_id: receiverId,
      receiver_name: receiver.full_name || receiver.name || '自由行用户',
      receiver_avatar: receiver.avatar_url || '',
      receiver_role: receiver.role || (receiver.daily_rate ? 'guide' : 'traveler'),
      content: cleanText,
      is_read: false
    };

    if (isSupabaseConfigured && supabase && !isDemoPeerId(senderId)) {
      const { data, error } = await supabase
        .from('messages')
        .insert([payload])
        .select()
        .single();

      if (error) {
        throw new Error(\`消息发送失败：\${error.message}\`);
      }
      return data;
    }

    // 本地演示模式回退
    return {
      id: \`local-\${Date.now()}-\${Math.random().toString(36).slice(2, 7)}\`,
      created_at: new Date().toISOString(),
      ...payload
    };
  },

  /**
   * 将来自某位联系人的未读消息批量标记为已读
   */
  async markConversationRead(currentUserId, peerId) {
    if (!isSupabaseConfigured || !supabase || !currentUserId || !peerId || isDemoPeerId(currentUserId)) {
      return;
    }
    await supabase
      .from('messages')
      .update({ is_read: true })
      .eq('sender_id', String(peerId))
      .eq('receiver_id', String(currentUserId))
      .eq('is_read', false);
  },

  /**
   * 订阅 Supabase Realtime Postgres Changes（实时接收新消息与多端同步）
   */
  subscribeToUserMessages(currentUserId, { onInsert, onStatusChange }) {
    if (!isSupabaseConfigured || !supabase || !currentUserId || isDemoPeerId(currentUserId)) {
      onStatusChange?.('local');
      return () => {};
    }

    onStatusChange?.('connecting');
    const uid = String(currentUserId);

    const channel = supabase
      .channel(\`realtime-im-\${uid}\`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        (payload) => {
          const row = payload.new;
          if (!row) return;
          if (String(row.sender_id) === uid || String(row.receiver_id) === uid) {
            onInsert?.(row);
          }
        }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          onStatusChange?.('connected');
        } else if (status === 'CLOSED' || status === 'CHANNEL_ERROR') {
          onStatusChange?.('disconnected');
        }
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }
};
`,

  // ==========================================================================
  // LAYER 4: 业务自定义 Hooks (hooks/) - 把状态与方法彻底从页面中抽离
  // ==========================================================================
  'src/hooks/useToast.js': `import { useState, useCallback } from 'react';

export function useToast() {
  const [toasts, setToasts] = useState([]);

  const notify = useCallback((message, type = 'success') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3500);
  }, []);

  return { toasts, notify };
}
`,

  'src/hooks/useGuides.js': `import { useState, useMemo, useCallback } from 'react';
import { guideService } from '../services/guideService';
import { filterAndSortGuides } from '../utils/filters';

export function useGuides(notify) {
  const [guides, setGuides] = useState([]);
  const [filters, setFilters] = useState({
    city: 'all',
    lang: 'all',
    tag: 'all',
    maxPrice: 9999,
    keyword: ''
  });

  const updateFilter = useCallback((key, value) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  }, []);

  const resetFilters = useCallback(() => {
    setFilters({ city: 'all', lang: 'all', tag: 'all', maxPrice: 9999, keyword: '' });
  }, []);

  const filteredGuides = useMemo(
    () => filterAndSortGuides(guides, filters),
    [guides, filters]
  );

  const registerGuide = async (formData) => {
    const created = await guideService.create(formData);
    setGuides((prev) => [created, ...prev]);
    notify(\`欢迎加入！地陪主页【\${created.full_name}】已同步上架。\`, 'success');
    return created;
  };

  const syncUpdatedGuide = useCallback((updatedGuide) => {
    if (!updatedGuide) return;
    setGuides((prev) => prev.map((g) => (g.id === updatedGuide.id ? { ...updatedGuide } : g)));
  }, []);

  return {
    guides,
    setGuides,
    filters,
    updateFilter,
    resetFilters,
    filteredGuides,
    registerGuide,
    syncUpdatedGuide
  };
}
`,

  'src/hooks/useBookings.js': `import { useState } from 'react';
import { bookingService } from '../services/bookingService';
import { INITIAL_DB } from '../services/mockData';

export function useBookings(notify, onGuideUpdated) {
  const [bookings, setBookings] = useState([...INITIAL_DB.bookings]);

  const createBooking = async (bookingData) => {
    const created = await bookingService.create(bookingData);
    setBookings((prev) => [created, ...prev]);
    notify(\`预约成功！$\${created.total_amount} 已从绑定银行卡扣款并存入平台托管账户。\`, 'success');
    return created;
  };

  const startOrderService = async (orderId) => {
    const updated = await bookingService.startService(orderId);
    if (updated) {
      setBookings((prev) => prev.map((o) => (o.id === orderId ? updated : o)));
      notify(\`订单 \${orderId} 已开始服务，状态变更为【正在进行】！\`, 'success');
    }
  };

  const rateOrder = async (orderId, guideId, score) => {
    const { order, guide } = await bookingService.completeAndRate(orderId, guideId, score);
    setBookings((prev) => prev.map((o) => (o.id === orderId ? { ...order } : o)));
    if (onGuideUpdated) onGuideUpdated(guide);

    if (score < 4) {
      notify(\`已提交低分评价，该地陪评分更新为 \${guide?.rating}。\`, 'warning');
    } else {
      notify(\`已确认完成行程！托管资金 $\${order?.total_amount} 已结算。\`, 'success');
    }
  };

  return { bookings, createBooking, startOrderService, rateOrder };
}
`,

  'src/hooks/useCommunity.js': `import { useState } from 'react';
import { bountyService, forumService } from '../services/communityService';

export function useCommunity(notify) {
  const [bounties, setBounties] = useState([]);
  const [posts, setPosts] = useState([]);

  const publishBounty = async (data) => {
    const created = await bountyService.create(data);
    setBounties((prev) => [created, ...prev]);
    notify('行程悬赏已发布，已推送给当地在线地陪！', 'success');
  };

  const submitBid = async (bountyId, bidData) => {
    const createdBid = await bountyService.addBid(bountyId, bidData);
    setBounties((prev) =>
      prev.map((b) => (b.id === bountyId ? { ...b, bids: [...b.bids, createdBid] } : b))
    );
    notify('抢单报价已发送给发布旅客！', 'success');
  };

  const publishPost = async (data) => {
    const created = await forumService.create(data);
    setPosts((prev) => [created, ...prev]);
    notify('社区攻略发布成功！', 'success');
  };

  const togglePostLike = (postId) => {
    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? {
              ...p,
              liked_by_me: !p.liked_by_me,
              likes_count: p.liked_by_me ? p.likes_count - 1 : p.likes_count + 1
            }
          : p
      )
    );
  };

  const addPostComment = (postId, text) => {
    if (!text.trim()) return;
    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? {
              ...p,
              comments: [
                ...p.comments,
                { id: \`c-\${Date.now()}\`, user_name: '我 (当前用户)', content: text }
              ]
            }
          : p
      )
    );
    notify('评论已发表', 'success');
  };

  return {
    bounties,
    setBounties,
    posts,
    setPosts,
    publishBounty,
    submitBid,
    publishPost,
    togglePostLike,
    addPostComment
  };
}
`,

  'src/hooks/useAuth.js': `import { useState, useCallback, useEffect } from 'react';
import { authService } from '../services/authService';
import { guideService } from '../services/guideService';

export function useAuth(notify) {
  const [user, setUser] = useState(null);
  // 浏览过的论坛帖子 ID 列表（倒序，最新浏览在前）
  const [viewedPostIds, setViewedPostIds] = useState(['p-301']);
  // 联系过的地陪 ID 列表
  const [contactedGuideIds, setContactedGuideIds] = useState(['g-101', 'g-102']);
  // 联系过的非地陪普通用户列表（如帖子评论者、悬赏旅客等）
  const [contactedTravelers, setContactedTravelers] = useState([]);

  // 页面刷新时自动恢复 Supabase 登录态，并订阅会话变化
  useEffect(() => {
    let mounted = true;
    authService.getCurrentUser().then((sessionUser) => {
      if (mounted && sessionUser) {
        setUser(sessionUser);
      }
    });

    const unsubscribe = authService.onAuthStateChange((nextUser) => {
      if (mounted) {
        setUser(nextUser);
      }
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, []);

  const login = useCallback(
    async ({ email, password, role, guideCode }) => {
      const loggedInUser = await authService.login({ email, password, role, guideCode });
      setUser(loggedInUser);
      notify(\`登录成功！欢迎回来，\${loggedInUser.name}\`, 'success');
      return loggedInUser;
    },
    [notify]
  );

  const register = useCallback(
    async ({ email, password, name, role, city }, onGuideCreated) => {
      const { user: createdUser, createdGuide } = await authService.register({
        email,
        password,
        name,
        role,
        city
      });

      // 如果不需要邮箱激活（直接拿到了 session），立即设为已登录状态
      if (!createdUser.needsEmailConfirm) {
        setUser(createdUser);
      }

      if (createdGuide && onGuideCreated) {
        onGuideCreated(createdGuide);
      }

      if (createdUser.role === 'guide') {
        notify(\`地陪注册成功！您的专属唯一编号为：\${createdUser.guide_code}\`, 'success');
      } else if (createdUser.needsEmailConfirm) {
        notify('注册成功！请前往邮箱点击验证链接后再登录。', 'info');
      } else {
        notify(\`注册成功！欢迎加入自由行，\${createdUser.name}\`, 'success');
      }
      return createdUser;
    },
    [notify]
  );

  const logout = useCallback(async () => {
    await authService.logout();
    setUser(null);
    notify('您已安全退出登录', 'info');
  }, [notify]);

  const switchDemoRole = useCallback(async () => {
    if (!user) return;
    const nextRole = user.role === 'traveler' ? 'guide' : 'traveler';
    const switched = await authService.getDemoUserByRole(nextRole);
    setUser(switched);
    notify(\`已切换至【\${nextRole === 'guide' ? \`认证地陪 (\${switched.guide_code})\` : '自由行游客'}】主页视角\`, 'info');
  }, [user, notify]);

  const recordPostView = useCallback((postId) => {
    setViewedPostIds((prev) => [postId, ...prev.filter((id) => id !== postId)]);
  }, []);

  const recordContactGuide = useCallback((guideId) => {
    setContactedGuideIds((prev) => [guideId, ...prev.filter((id) => id !== guideId)]);
  }, []);

  const recordContactUser = useCallback((targetUser) => {
    if (!targetUser) return;
    if (targetUser.linked_guide_id) {
      setContactedGuideIds((prev) => [
        targetUser.linked_guide_id,
        ...prev.filter((id) => id !== targetUser.linked_guide_id)
      ]);
      return;
    }
    setContactedTravelers((prev) => [
      targetUser,
      ...prev.filter((u) => u.id !== targetUser.id)
    ]);
  }, []);

  const withdrawBalance = useCallback(() => {
    if (!user || user.role !== 'guide' || !user.account?.available_balance) return;
    if (!user.bank_card) {
      notify('请先绑定收款银行卡后再申请提现！', 'warning');
      return;
    }
    const amt = user.account.available_balance;
    setUser((prev) => ({
      ...prev,
      account: {
        ...prev.account,
        available_balance: 0,
        transactions: [
          {
            id: \`tx-\${Date.now()}\`,
            title: \`提现至 \${prev.account.payout_method}\`,
            date: '刚刚',
            amount: -amt,
            status: 'settled'
          },
          ...prev.account.transactions
        ]
      }
    }));
    notify(\`已发起 $\${amt} USD 提现至银行卡，预计 1-2 个工作日到账！\`, 'success');
  }, [user, notify]);

  const bindBankCard = useCallback(
    async (cardPayload) => {
      if (!user) return;
      const { bankCard, payoutLabel } = await authService.bindBankCard(user, cardPayload);
      setUser((prev) => ({
        ...prev,
        bank_card: bankCard,
        account: prev.account
          ? { ...prev.account, payout_method: payoutLabel }
          : prev.account
      }));
      notify(\`银行卡【\${payoutLabel}】已成功绑定！\`, 'success');
      return bankCard;
    },
    [user, notify]
  );

  const upgradeToGuide = useCallback(
    async (verificationPayload, onGuideCreated) => {
      if (!user) return;
      const { upgradedUser, createdGuide } = await authService.upgradeTravelerToGuide(
        user,
        verificationPayload
      );
      setUser(upgradedUser);
      if (createdGuide && onGuideCreated) {
        onGuideCreated(createdGuide);
      }
      notify(
        \`恭喜您通过严格认证升级为地陪！专属唯一编号：\${upgradedUser.guide_code}\`,
        'success'
      );
      return upgradedUser;
    },
    [user, notify]
  );

  const updateUserProfile = useCallback(
    async (updates, onGuideSynced) => {
      if (!user) return;
      await authService.updateProfile(user.id, updates);
      setUser((prev) => ({ ...prev, ...updates }));

      // 如果当前是认证地陪，同步更新地陪大厅里的服务名片
      if (user.role === 'guide' && user.linked_guide_id) {
        const updatedGuide = await guideService.update(user.linked_guide_id, {
          full_name: updates.name,
          city: updates.city,
          country: updates.country,
          avatar_url: updates.avatar_url,
          tagline: updates.tagline,
          daily_rate: updates.daily_rate,
          has_car: updates.has_car,
          vehicle_model: updates.vehicle_model,
          languages: updates.languages,
          tags: updates.tags,
          bio: updates.bio
        });
        if (updatedGuide && onGuideSynced) {
          onGuideSynced(updatedGuide);
        }
      }
      notify('个人资料已保存并实时同步！', 'success');
    },
    [user, notify]
  );

  return {
    user,
    login,
    register,
    logout,
    switchDemoRole,
    viewedPostIds,
    recordPostView,
    contactedGuideIds,
    contactedTravelers,
    recordContactGuide,
    recordContactUser,
    withdrawBalance,
    bindBankCard,
    upgradeToGuide,
    updateUserProfile
  };
}
`,

  'src/hooks/useChat.js': `import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { isSupabaseConfigured } from '../config/supabase';
import { chatService, getChatPeerId, isDemoPeerId } from '../services/chatService';

const DEFAULT_DEMO_LOGS = {
  'u-001': [
    {
      id: 'demo-msg-1',
      sender_id: 'u-001',
      sender_name: '陈默 (Ethan)',
      content: '你好！我是奥克兰地陪陈默，请问预计几号抵达？需要接机或7座车吗？',
      created_at: new Date(Date.now() - 3600 * 1000).toISOString(),
      is_read: true
    }
  ],
  'u-002': [
    {
      id: 'demo-msg-2',
      sender_id: 'u-002',
      sender_name: '林夏 (Natsu)',
      content: '哈喽~ 欢迎来京都！需要预约和服跟拍或怀石料理可以随时告诉我。',
      created_at: new Date(Date.now() - 1800 * 1000).toISOString(),
      is_read: true
    }
  ]
};

/**
 * 实时聊天 Hook：
 * - 自动从 Supabase 加载当前用户的全部历史私信
 * - 订阅 Supabase Realtime 通道，新消息秒级推送到前端并弹出提示
 * - 自动维护实时联系人列表与未读红点计数
 */
export function useChat(user, activeChatPeerId, notify) {
  const [messagesByPeer, setMessagesByPeer] = useState(DEFAULT_DEMO_LOGS);
  const [realtimeContacts, setRealtimeContacts] = useState([]);
  const [unreadCounts, setUnreadCounts] = useState({});
  const [connectionStatus, setConnectionStatus] = useState(
    isSupabaseConfigured ? 'idle' : 'local'
  );

  const activePeerRef = useRef(activeChatPeerId);
  useEffect(() => {
    activePeerRef.current = activeChatPeerId;
  }, [activeChatPeerId]);

  const upsertRealtimeContact = useCallback((contact) => {
    if (!contact?.id) return;
    setRealtimeContacts((prev) => {
      const exists = prev.find((c) => String(c.id) === String(contact.id));
      if (exists) {
        return [
          { ...exists, ...contact },
          ...prev.filter((c) => String(c.id) !== String(contact.id))
        ];
      }
      return [contact, ...prev];
    });
  }, []);

  const appendMessage = useCallback((peerId, messageRow) => {
    const key = String(peerId);
    setMessagesByPeer((prev) => {
      const list = prev[key] || [];
      if (list.some((m) => m.id === messageRow.id)) return prev;
      return {
        ...prev,
        [key]: [...list, messageRow]
      };
    });
  }, []);

  // 登录后拉取历史聊天记录并建立 Supabase Realtime 长连接
  useEffect(() => {
    if (!user?.id) {
      setConnectionStatus(isSupabaseConfigured ? 'idle' : 'local');
      setUnreadCounts({});
      return;
    }

    let mounted = true;
    const uid = String(user.id);

    async function loadHistory() {
      const rows = await chatService.fetchUserMessages(uid);
      if (!mounted) return;

      const grouped = { ...DEFAULT_DEMO_LOGS };
      const contactsMap = new Map();
      const unreadMap = {};

      rows.forEach((row) => {
        const isMe = String(row.sender_id) === uid;
        const peerId = String(isMe ? row.receiver_id : row.sender_id);

        if (!grouped[peerId]) grouped[peerId] = [];
        if (!grouped[peerId].some((m) => m.id === row.id)) {
          grouped[peerId].push(row);
        }

        contactsMap.set(peerId, {
          id: peerId,
          user_id: peerId,
          name: isMe ? row.receiver_name || '自由行用户' : row.sender_name || '自由行用户',
          avatar_url:
            (isMe ? row.receiver_avatar : row.sender_avatar) ||
            \`https://api.dicebear.com/9.x/avataaars/svg?seed=\${encodeURIComponent(peerId)}\`,
          role: isMe ? row.receiver_role || 'traveler' : row.sender_role || 'traveler',
          city: '实时私信联系人'
        });

        if (!isMe && !row.is_read) {
          unreadMap[peerId] = (unreadMap[peerId] || 0) + 1;
        }
      });

      setMessagesByPeer(grouped);
      setRealtimeContacts(Array.from(contactsMap.values()).reverse());
      setUnreadCounts(unreadMap);
    }

    loadHistory();

    const unsubscribe = chatService.subscribeToUserMessages(uid, {
      onStatusChange: (status) => {
        if (mounted) setConnectionStatus(status);
      },
      onInsert: (row) => {
        if (!mounted) return;
        const isMe = String(row.sender_id) === uid;
        const peerId = String(isMe ? row.receiver_id : row.sender_id);

        appendMessage(peerId, row);

        upsertRealtimeContact({
          id: peerId,
          user_id: peerId,
          name: isMe ? row.receiver_name || '自由行用户' : row.sender_name || '自由行用户',
          avatar_url:
            (isMe ? row.receiver_avatar : row.sender_avatar) ||
            \`https://api.dicebear.com/9.x/avataaars/svg?seed=\${encodeURIComponent(peerId)}\`,
          role: isMe ? row.receiver_role || 'traveler' : row.sender_role || 'traveler',
          city: '实时私信联系人'
        });

        if (!isMe) {
          if (String(activePeerRef.current) === peerId) {
            chatService.markConversationRead(uid, peerId);
          } else {
            setUnreadCounts((prev) => ({
              ...prev,
              [peerId]: (prev[peerId] || 0) + 1
            }));
            notify?.(\`收到来自 \${row.sender_name || '新联系人'} 的实时私信\`, 'info');
          }
        }
      }
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [user?.id, appendMessage, upsertRealtimeContact, notify]);

  const markAsRead = useCallback(
    (peerId) => {
      const key = String(peerId || '');
      if (!key) return;
      setUnreadCounts((prev) => {
        if (!prev[key]) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      });
      if (user?.id) {
        chatService.markConversationRead(user.id, key);
      }
    },
    [user?.id]
  );

  const sendMessage = useCallback(
    async (targetPeer, text) => {
      const cleanText = String(text || '').trim();
      if (!cleanText || !targetPeer) return;

      const peerId = getChatPeerId(targetPeer);
      const sender = user || {
        id: 'u-guest-demo',
        name: '游客体验账号',
        avatar_url: '',
        role: 'traveler'
      };

      const savedMsg = await chatService.sendMessage({
        sender,
        receiver: targetPeer,
        content: cleanText
      });

      if (savedMsg) {
        appendMessage(peerId, savedMsg);
        upsertRealtimeContact({
          id: peerId,
          user_id: peerId,
          name: targetPeer.full_name || targetPeer.name || '自由行用户',
          avatar_url: targetPeer.avatar_url || '',
          role: targetPeer.role || (targetPeer.daily_rate ? 'guide' : 'traveler'),
          city: targetPeer.city || '实时私信联系人'
        });
      }

      // 仅当对方是内置演示假账号，或未连接 Supabase 云端时，才触发演示自动回复；
      // 与真实注册用户聊天时，100% 走真实双向实时通讯！
      if (!isSupabaseConfigured || isDemoPeerId(peerId)) {
        const peerName = targetPeer.full_name || targetPeer.name || '对方';
        setTimeout(() => {
          appendMessage(peerId, {
            id: \`demo-reply-\${Date.now()}\`,
            sender_id: peerId,
            sender_name: peerName,
            receiver_id: String(sender.id),
            content: \`[演示账号自动回复] 你好！我是 \${peerName}，收到你的消息啦。若需体验双人真实实时聊天，请用两个浏览器窗口分别注册/登录真实账号互发消息~\`,
            created_at: new Date().toISOString(),
            is_read: true
          });
        }, 650);
      }
    },
    [user, appendMessage, upsertRealtimeContact]
  );

  const totalUnread = useMemo(
    () => Object.values(unreadCounts).reduce((sum, n) => sum + Number(n || 0), 0),
    [unreadCounts]
  );

  return {
    messagesByPeer,
    realtimeContacts,
    unreadCounts,
    totalUnread,
    connectionStatus,
    sendMessage,
    markAsRead
  };
}
`,

  // ==========================================================================
  // LAYER 5: 高复用原子级 UI 组件库 (components/ui/)
  // ==========================================================================
  'src/components/ui/Button.jsx': `import React from 'react';

const VARIANTS = {
  primary: 'bg-gradient-to-r from-teal-500 to-sky-500 hover:from-teal-600 hover:to-sky-600 text-white shadow-sm shadow-teal-500/15',
  secondary: 'bg-white hover:bg-sky-50 text-slate-700 border border-slate-200',
  soft: 'bg-teal-50 hover:bg-teal-100 text-teal-700 border border-teal-200/70',
  dark: 'bg-slate-900 hover:bg-teal-600 text-white',
  danger: 'bg-rose-500 hover:bg-rose-600 text-white',
  disabled: 'bg-slate-200 text-slate-400 cursor-not-allowed'
};

const SIZES = {
  sm: 'px-3 py-1.5 text-xs rounded-xl',
  md: 'px-4 py-2 text-xs rounded-xl',
  lg: 'px-5 py-3 text-sm rounded-2xl'
};

export default function Button({
  children,
  variant = 'primary',
  size = 'md',
  disabled = false,
  className = '',
  type = 'button',
  onClick,
  title
}) {
  const activeVariant = disabled ? VARIANTS.disabled : VARIANTS[variant] || VARIANTS.primary;
  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      title={title}
      className={\`inline-flex items-center justify-center gap-1.5 font-semibold transition-all \${activeVariant} \${SIZES[size]} \${className}\`}
    >
      {children}
    </button>
  );
}
`,

  'src/components/ui/Badge.jsx': `import React from 'react';

const TONES = {
  teal: 'bg-teal-50 text-teal-700 border-teal-200/60',
  emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200/60',
  sky: 'bg-sky-50 text-sky-700 border-sky-200/60',
  amber: 'bg-amber-50 text-amber-700 border-amber-200/60',
  rose: 'bg-rose-50 text-rose-600 border-rose-200/60',
  slate: 'bg-slate-100 text-slate-600 border-slate-200/60'
};

export default function Badge({ children, tone = 'teal', className = '' }) {
  return (
    <span className={\`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-semibold border \${TONES[tone]} \${className}\`}>
      {children}
    </span>
  );
}
`,

  'src/components/ui/Modal.jsx': `import React from 'react';
import { X } from 'lucide-react';

export default function Modal({ title, subtitle, maxWidth = 'max-w-lg', onClose, children }) {
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className={\`bg-white rounded-3xl \${maxWidth} w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 shadow-2xl border border-teal-100\`}>
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            {title && <h3 className="text-xl font-bold text-slate-900">{title}</h3>}
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 shrink-0 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
`,

  'src/components/ui/FormField.jsx': `import React from 'react';

export function InputField({ label, required, ...props }) {
  return (
    <div>
      {label && (
        <label className="block text-xs font-semibold text-slate-700 mb-1">
          {label} {required && '*'}
        </label>
      )}
      <input
        required={required}
        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-teal-500 transition"
        {...props}
      />
    </div>
  );
}

export function SelectField({ label, options, required, ...props }) {
  return (
    <div>
      {label && (
        <label className="block text-xs font-semibold text-slate-700 mb-1">
          {label} {required && '*'}
        </label>
      )}
      <select
        required={required}
        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-teal-500 transition"
        {...props}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function TextareaField({ label, required, rows = 3, ...props }) {
  return (
    <div>
      {label && (
        <label className="block text-xs font-semibold text-slate-700 mb-1">
          {label} {required && '*'}
        </label>
      )}
      <textarea
        rows={rows}
        required={required}
        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-teal-500 transition"
        {...props}
      />
    </div>
  );
}
`,

  'src/components/ui/UserAvatarButton.jsx': `import React from 'react';
import { User } from 'lucide-react';
import { useTranslation } from '../../i18n/LanguageContext';
export default function UserAvatarButton({ user, isActive, unreadCount = 0, compact = false, onClick }) {
  const { t } = useTranslation();

  return (
    <button
      onClick={onClick}
      title={user ? \`\${user.name} (\${t('navProfile')})\` : t('btnLogin')}
      className={\`relative group flex items-center gap-2 rounded-2xl p-1 \${compact ? 'pr-1' : 'pr-2.5'} border transition-all shrink-0 whitespace-nowrap \${
        isActive
          ? 'bg-teal-50 border-teal-300 shadow-sm'
          : 'bg-white/95 hover:bg-sky-50/80 border-teal-100 hover:border-teal-300'
      }\`}
    >
      <div className="relative w-8 h-8 rounded-xl overflow-hidden flex items-center justify-center bg-gradient-to-br from-teal-100 to-sky-100 text-teal-700 border border-teal-200/80 shrink-0">
        {user ? (
          <img src={user.avatar_url} alt={user.name} className="w-full h-full object-cover" />
        ) : (
          <User className="w-4 h-4 text-teal-600 group-hover:scale-110 transition" />
        )}
        {user && (
          <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-white" />
        )}
      </div>

      {unreadCount > 0 && (
        <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center shadow-sm">
          {unreadCount > 99 ? '99+' : unreadCount}
        </span>
      )}

      {!compact && (
        <div className="text-left hidden xl:block max-w-[84px]">
          <div className="text-xs font-bold text-slate-800 truncate leading-tight">
            {user ? user.name.split(' ')[0] : t('btnLogin')}
          </div>
          <div className="text-[10px] font-medium text-teal-600 truncate mt-0.5">
            {user ? (user.role === 'guide' ? t('roleGuide') : t('roleTraveler')) : t('notLoggedIn')}
          </div>
        </div>
      )}
    </button>
  );
}
`,

  'src/components/ui/SearchInput.jsx': `import React from 'react';
import { Search, X } from 'lucide-react';

/**
 * 通用关键词搜索框组件（复用于地陪大厅、悬赏大厅、互动社区）
 */
export default function SearchInput({ value, onChange, placeholder = '输入关键词搜索...', className = '' }) {
  return (
    <div className={\`relative flex items-center \${className}\`}>
      <Search className="w-4 h-4 text-teal-500 absolute left-3.5 pointer-events-none" />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full bg-white border border-teal-200/80 hover:border-teal-300 focus:border-teal-500 rounded-2xl pl-10 pr-9 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/15 transition"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          title="清空搜索"
          className="absolute right-2.5 p-1 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}
`,

  // ==========================================================================
  // LAYER 6: 多语言与布局组件 (i18n/ & components/layout/)
  // ==========================================================================
  'src/i18n/translations.js': `export const TRANSLATIONS = {
  zh: {
    brandName: '自由行',
    brandSub: 'TravelCompanion',
    navGuides: '地陪共享',
    navBounties: '游客悬赏',
    navForum: '互动社区',
    navWiki: '官方百科',
    navProfile: '我的',
    btnLogin: '点击登录',
    notLoggedIn: '未登录',
    roleTraveler: '自由行游客',
    roleGuide: '认证地陪',
    btnBecomeGuide: '成为地陪',
    btnOrders: '托管订单',
    btnSupabase: 'Supabase 接口',
    layoutTop: '顶部导航',
    layoutSide: '侧边导航',
    heroBadge: '实名认证 · 资金平台托管 · 低分自动降权保障',
    heroTitle: '与当地人同行，发现有温度的旅程',
    heroDesc: '连接全球兼职地陪（司机/向导/翻译）与自由行旅客，跳过传统旅行社套路，享受纯粹的本地深度体验。',
    filterCity: '目的地城市',
    filterLang: '沟通语言',
    filterTag: '服务标签',
    filterBudget: '日薪预算上限',
    filterAll: '全部',
    btnChat: '行前沟通',
    btnBook: '预约托管',
    btnSuspended: '低分暂停接单',
    perDay: '/ 天',
    bountyTitle: '游客行程悬赏大厅 (C2B)',
    bountyDesc: '发布你的定制出行想法与预算，让当地兼职地陪主动为你规划路线并抢单报价。',
    btnPostBounty: '发布行程悬赏',
    forumTitle: '旅行者与地陪互动社区',
    btnPostForum: '发布游记/攻略',
    wikiTitle: '官方全球目的地百科',
    wikiDesc: '行前必看：整理最佳旅行季节、当地特色节日日历、避坑贴士与关联认证地陪。'
  },
  en: {
    brandName: 'TravelCompanion',
    brandSub: 'P2P Local Guide',
    navGuides: 'Local Guides',
    navBounties: 'Trip Bounties',
    navForum: 'Community',
    navWiki: 'Official Wiki',
    navProfile: 'My Profile',
    btnLogin: 'Sign In',
    notLoggedIn: 'Guest',
    roleTraveler: 'Traveler',
    roleGuide: 'Verified Guide',
    btnBecomeGuide: 'Become a Guide',
    btnOrders: 'Escrow Orders',
    btnSupabase: 'Supabase API',
    layoutTop: 'Top Nav',
    layoutSide: 'Sidebar',
    heroBadge: 'ID Verified · Escrow Protection · Quality Rating Guard',
    heroTitle: 'Travel Like a Local, Anywhere in the World',
    heroDesc: 'Connect directly with verified local part-time guides, drivers, and translators. Skip rigid tour agencies.',
    filterCity: 'Destination',
    filterLang: 'Language',
    filterTag: 'Specialty Tag',
    filterBudget: 'Max Daily Rate',
    filterAll: 'All',
    btnChat: 'Chat',
    btnBook: 'Book Escrow',
    btnSuspended: 'Suspended (<4.0)',
    perDay: '/ day',
    bountyTitle: 'Traveler Trip Bounties (C2B)',
    bountyDesc: 'Post your custom itinerary and budget; local guides will pitch plans and bid for your trip.',
    btnPostBounty: 'Post a Bounty',
    forumTitle: 'Traveler & Guide Community',
    btnPostForum: 'Share Story',
    wikiTitle: 'Official Destination Wiki',
    wikiDesc: 'Essential pre-trip guide: best seasons, local festival calendars, tips, and verified guides.'
  },
  ja: {
    brandName: '自由行 · 旅仲間',
    brandSub: 'TravelCompanion',
    navGuides: '現地ガイド',
    navBounties: '旅程リクエスト',
    navForum: 'コミュニティ',
    navWiki: '公式観光百科',
    navProfile: 'マイページ',
    btnLogin: 'ログイン',
    notLoggedIn: '未ログイン',
    roleTraveler: '旅行者',
    roleGuide: '認定ガイド',
    btnBecomeGuide: 'ガイド登録',
    btnOrders: 'エスクロー注文',
    btnSupabase: 'Supabase連携',
    layoutTop: '上部ナビ',
    layoutSide: 'サイドバー',
    heroBadge: '本人確認済 · エスクロー決済 · 低評価自動制限',
    heroTitle: '現地の暮らしに溶け込む、新しい自由旅行',
    heroDesc: '世界中の現地ガイド・ドライバーと個人旅行者を直接マッチング。旅行会社を介さない自由な旅を。',
    filterCity: '目的地',
    filterLang: '対応言語',
    filterTag: 'スキルタグ',
    filterBudget: '日額予算上限',
    filterAll: 'すべて',
    btnChat: '事前チャット',
    btnBook: '予約する',
    btnSuspended: '受付停止中',
    perDay: '/ 日',
    bountyTitle: '旅行者リクエスト広場 (C2B)',
    bountyDesc: '希望のプランと予算を投稿すると、現地ガイドから直接提案と見積もりが届きます。',
    btnPostBounty: 'リクエスト投稿',
    forumTitle: '旅行者＆ガイド交流広場',
    btnPostForum: '投稿する',
    wikiTitle: '公式観光スポット百科',
    wikiDesc: 'ベストシーズン、現地の祭りカレンダー、基本情報とおすすめ現地ガイドを掲載。'
  }
};
`,

  'src/i18n/LanguageContext.jsx': `import React, { createContext, useContext, useState } from 'react';
import { TRANSLATIONS } from './translations';

const LanguageContext = createContext({ locale: 'zh', setLocale: () => {}, t: (k) => k });

export function LanguageProvider({ children }) {
  const [locale, setLocale] = useState('zh');
  const t = (key) => TRANSLATIONS[locale]?.[key] || TRANSLATIONS.zh[key] || key;

  return (
    <LanguageContext.Provider value={{ locale, setLocale, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export const useTranslation = () => useContext(LanguageContext);
`,

  'src/components/layout/UtilityBar.jsx': `import React from 'react';
import { LayoutTemplate, PanelLeft, Globe, Database, Receipt, UserPlus } from 'lucide-react';
import { useTranslation } from '../../i18n/LanguageContext';
import Button from '../ui/Button';
import UserAvatarButton from '../ui/UserAvatarButton';

export default function UtilityBar({
  navLayout,
  setNavLayout,
  bookingsCount,
  unreadCount = 0,
  user,
  isProfileActive,
  onAvatarClick,
  onOpenSupabase,
  onOpenOrders,
  onOpenBecomeGuide,
  onNotify
}) {
  const { locale, setLocale, t } = useTranslation();

  return (
    <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 flex-nowrap">
      {/* 紧凑型布局切换器（仅图标 + tooltip，节省顶部空间） */}
      <div
        className="hidden sm:inline-flex items-center bg-sky-50/90 border border-sky-200/80 rounded-xl p-0.5"
        title="切换顶部/侧边导航栏"
      >
        <button
          onClick={() => setNavLayout('top')}
          title={t('layoutTop')}
          className={\`p-1.5 rounded-lg transition \${
            navLayout === 'top' ? 'bg-white text-teal-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'
          }\`}
        >
          <LayoutTemplate className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => setNavLayout('sidebar')}
          title={t('layoutSide')}
          className={\`p-1.5 rounded-lg transition \${
            navLayout === 'sidebar' ? 'bg-white text-teal-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'
          }\`}
        >
          <PanelLeft className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* 紧凑多语言切换器 */}
      <div className="relative inline-flex items-center">
        <Globe className="w-3.5 h-3.5 text-sky-600 absolute left-2 pointer-events-none" />
        <select
          aria-label="Language"
          value={locale}
          onChange={(e) => {
            setLocale(e.target.value);
            onNotify(\`UI 语言接口已切换至: \${e.target.value.toUpperCase()}\`, 'info');
          }}
          className="appearance-none bg-white border border-sky-200/90 hover:border-teal-400 text-slate-700 text-xs font-semibold rounded-xl pl-6 pr-2.5 py-1.5 focus:outline-none cursor-pointer transition"
        >
          <option value="zh">中文</option>
          <option value="en">EN</option>
          <option value="ja">JP</option>
        </select>
      </div>

      {/* Supabase 接口图标按钮 */}
      <button
        onClick={onOpenSupabase}
        title={t('btnSupabase')}
        className="p-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/70 transition shrink-0"
      >
        <Database className="w-4 h-4" />
      </button>

      {/* 托管订单图标按钮（带角标） */}
      <button
        onClick={onOpenOrders}
        title={t('btnOrders')}
        className="relative p-2 rounded-xl bg-white hover:bg-sky-50 text-slate-700 border border-slate-200 transition shrink-0"
      >
        <Receipt className="w-4 h-4 text-sky-600" />
        {bookingsCount > 0 && (
          <span className="absolute -top-1 -right-1 bg-teal-500 text-white text-[10px] font-bold px-1.5 rounded-full leading-4">
            {bookingsCount}
          </span>
        )}
      </button>

      {/* 成为地陪按钮（地陪登录后不再显示“成为地陪”，仅显示专属唯一地陪编号） */}
      {user?.role === 'guide' ? (
        <Button
          variant="soft"
          size="sm"
          onClick={onAvatarClick}
          className="whitespace-nowrap shrink-0 font-mono"
          title="您已是认证兼职地陪，点击查看地陪工作台"
        >
          <span>🏅 {user.guide_code || '认证地陪'}</span>
        </Button>
      ) : (
        <Button variant="primary" size="sm" onClick={onOpenBecomeGuide} className="whitespace-nowrap shrink-0">
          <UserPlus className="w-3.5 h-3.5" />
          <span className="hidden md:inline">{t('btnBecomeGuide')}</span>
        </Button>
      )}

      <div className="h-5 w-px bg-teal-100 mx-0.5 hidden sm:block" />

      {/* 右上角：个人头像入口 */}
      <UserAvatarButton
        user={user}
        isActive={isProfileActive}
        unreadCount={unreadCount}
        onClick={onAvatarClick}
      />
    </div>
  );
}
`,

  'src/components/layout/Navbar.jsx': `import React from 'react';
import { Compass } from 'lucide-react';
import { useTranslation } from '../../i18n/LanguageContext';
import { NAV_ITEMS } from '../../constants/options';
import UtilityBar from './UtilityBar';

export default function Navbar({ activeTab, setActiveTab, utilityProps }) {
  const { t } = useTranslation();

  return (
    <header className="sticky top-0 z-30 bg-white/92 backdrop-blur-md border-b border-teal-100/80 shadow-sm">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-3">
          {/* 左上角：品牌 Logo（清爽不拥挤） */}
          <div onClick={() => setActiveTab('guides')} className="flex items-center gap-2.5 cursor-pointer shrink-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-teal-400 to-sky-500 flex items-center justify-center text-white shadow-md shadow-teal-500/15">
              <Compass className="w-5 h-5" />
            </div>
            <div className="whitespace-nowrap">
              <div className="font-bold text-base sm:text-lg text-slate-900 leading-none">{t('brandName')}</div>
              <div className="text-[10px] font-medium text-teal-600 mt-0.5 hidden sm:block">{t('brandSub')}</div>
            </div>
          </div>

          {/* 中间：四大主模块导航（强制单行不换行） */}
          <nav className="hidden lg:flex items-center gap-1 bg-slate-100/75 p-1 rounded-2xl border border-slate-200/60 shrink-0">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={\`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all \${
                    active ? 'bg-white text-teal-700 shadow-sm' : 'text-slate-600 hover:text-teal-700'
                  }\`}
                >
                  <Icon className={\`w-4 h-4 shrink-0 \${active ? 'text-teal-500' : 'text-slate-400'}\`} />
                  <span>{t(item.labelKey)}</span>
                  {item.badge && (
                    <span className="bg-sky-100 text-sky-700 text-[10px] px-1.5 py-0.2 rounded-full font-bold">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* 右上角：紧凑工具栏 + 个人头像 */}
          <UtilityBar {...utilityProps} />
        </div>
      </div>
    </header>
  );
}
`,

  'src/components/layout/Sidebar.jsx': `import React from 'react';
import { Compass, ChevronRight, ChevronLeft, UserPlus, Award } from 'lucide-react';
import { useTranslation } from '../../i18n/LanguageContext';
import { NAV_ITEMS } from '../../constants/options';
import Button from '../ui/Button';

export default function Sidebar({
  user,
  activeTab,
  setActiveTab,
  collapsed,
  setCollapsed,
  onOpenBecomeGuide,
  onGoToProfile
}) {
  const { t } = useTranslation();
  const isGuide = user?.role === 'guide';

  return (
    <aside
      className={\`hidden md:flex sticky top-0 h-screen bg-white/95 backdrop-blur-md border-r border-teal-100 shadow-sm flex-col justify-between transition-all duration-300 z-30 shrink-0 \${
        collapsed ? 'w-20' : 'w-64'
      }\`}
    >
      <div>
        <div className="h-16 px-4 border-b border-teal-50 flex items-center justify-between">
          <div onClick={() => setActiveTab('guides')} className="flex items-center gap-2.5 cursor-pointer overflow-hidden">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-teal-400 to-sky-500 flex items-center justify-center text-white shrink-0 shadow-sm">
              <Compass className="w-5 h-5" />
            </div>
            {!collapsed && (
              <div className="truncate">
                <div className="font-bold text-base text-slate-900 leading-none">{t('brandName')}</div>
                <div className="text-[10px] font-medium text-teal-600 mt-0.5">{t('brandSub')}</div>
              </div>
            )}
          </div>
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-teal-50 hover:text-teal-600 transition"
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        <nav className="p-3 space-y-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={\`w-full flex items-center justify-between px-3.5 py-3 rounded-2xl text-xs font-semibold transition-all \${
                  active ? 'bg-gradient-to-r from-teal-50 to-sky-50 text-teal-700 border border-teal-200/70' : 'text-slate-600 hover:bg-slate-50'
                }\`}
              >
                <div className="flex items-center gap-3">
                  <Icon className={\`w-4 h-4 shrink-0 \${active ? 'text-teal-600' : 'text-slate-400'}\`} />
                  {!collapsed && <span>{t(item.labelKey)}</span>}
                </div>
                {!collapsed && item.badge && (
                  <span className="bg-sky-100 text-sky-700 text-[10px] px-1.5 py-0.5 rounded-full font-bold">{item.badge}</span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="p-3 border-t border-teal-50">
        {isGuide ? (
          !collapsed ? (
            <div className="bg-gradient-to-br from-teal-50 to-sky-50 rounded-2xl p-3.5 border border-teal-200/80">
              <p className="text-xs font-bold text-teal-900 mb-1">🏅 认证兼职地陪</p>
              <p className="text-[11px] font-mono text-teal-700 mb-3">编号：{user.guide_code}</p>
              <Button variant="soft" onClick={onGoToProfile} className="w-full">进入地陪工作台</Button>
            </div>
          ) : (
            <Button variant="soft" onClick={onGoToProfile} className="w-full" title="进入地陪工作台">
              <Award className="w-4 h-4" />
            </Button>
          )
        ) : !collapsed ? (
          <div className="bg-gradient-to-br from-teal-50 to-sky-50 rounded-2xl p-3.5 border border-teal-100">
            <p className="text-xs font-bold text-slate-800 mb-1">闲暇时间赚取收益</p>
            <p className="text-[11px] text-slate-500 mb-3">上传本地生活技能，开启兼职接单。</p>
            <Button onClick={onOpenBecomeGuide} className="w-full">+ {t('btnBecomeGuide')}</Button>
          </div>
        ) : (
          <Button onClick={onOpenBecomeGuide} className="w-full"><UserPlus className="w-4 h-4" /></Button>
        )}
      </div>
    </aside>
  );
}
`,

  'src/components/layout/MobileBottomNav.jsx': `import React from 'react';
import { User } from 'lucide-react';
import { useTranslation } from '../../i18n/LanguageContext';
import { NAV_ITEMS } from '../../constants/options';

/**
 * 响应式移动端底部导航栏（仅在中小屏幕显示，确保手机和平板端操作顺手）
 */
export default function MobileBottomNav({ activeTab, setActiveTab, user, onAvatarClick }) {
  const { t } = useTranslation();

  return (
    <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-teal-100 shadow-[0_-4px_20px_rgba(15,23,42,0.06)] px-2 py-1.5">
      <div className="grid grid-cols-5 gap-1 max-w-md mx-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={\`flex flex-col items-center justify-center py-1.5 rounded-xl transition \${
                active ? 'text-teal-600 bg-teal-50/80 font-bold' : 'text-slate-500'
              }\`}
            >
              <Icon className="w-4 h-4 mb-0.5" />
              <span className="text-[10px] leading-none truncate max-w-full">{t(item.labelKey)}</span>
            </button>
          );
        })}

        <button
          onClick={onAvatarClick}
          className={\`flex flex-col items-center justify-center py-1.5 rounded-xl transition \${
            activeTab === 'profile' ? 'text-teal-600 bg-teal-50/80 font-bold' : 'text-slate-500'
          }\`}
        >
          {user ? (
            <img src={user.avatar_url} alt={user.name} className="w-4 h-4 rounded-full object-cover mb-0.5 border border-teal-300" />
          ) : (
            <User className="w-4 h-4 mb-0.5" />
          )}
          <span className="text-[10px] leading-none">{user ? t('navProfile') : t('btnLogin')}</span>
        </button>
      </div>
    </nav>
  );
}
`,

  // ==========================================================================
  // LAYER 7: 视图层 (views/) - 高度复用 Button, Badge, SelectField 与 utils
  // ==========================================================================
  'src/views/GuidesView.jsx': `import React from 'react';
import { ShieldCheck, SlidersHorizontal, Award, Search, Star, MapPin, AlertTriangle, Car } from 'lucide-react';
import { useTranslation } from '../i18n/LanguageContext';
import { CITY_OPTIONS, LANGUAGE_OPTIONS, TAG_OPTIONS, BUDGET_OPTIONS } from '../constants/options';
import { isGuideSuspended, formatCurrency } from '../utils/formatters';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import { SelectField } from '../components/ui/FormField';
import SearchInput from '../components/ui/SearchInput';

export default function GuidesView({
  guides,
  filters,
  updateFilter,
  resetFilters,
  onSelectGuide,
  onOpenUserProfile,
  onGoToBounties
}) {
  const { t } = useTranslation();

  return (
    <section className="space-y-8">
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-teal-600 via-teal-500 to-sky-500 p-6 sm:p-10 text-white shadow-lg">
        <div className="max-w-2xl mb-6">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-emerald-50 text-xs font-medium mb-4">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-200" />
            <span>{t('heroBadge')}</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-bold tracking-tight mb-3">{t('heroTitle')}</h1>
          <p className="text-teal-50/95 text-sm sm:text-base">{t('heroDesc')}</p>
        </div>

        <div className="bg-white/95 backdrop-blur-md rounded-2xl p-4 text-slate-800 shadow-xl space-y-3">
          {/* 关键词搜索框：支持搜地陪姓名、城市、车型、技能标签、简介 */}
          <SearchInput
            value={filters.keyword}
            onChange={(val) => updateFilter('keyword', val)}
            placeholder="搜索地陪关键词：如“奥克兰”、“汉兰达”、“摄影”、“滑雪”、“极光”..."
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <SelectField
              label={t('filterCity')}
              value={filters.city}
              onChange={(e) => updateFilter('city', e.target.value)}
              options={[{ value: 'all', label: \`\${t('filterAll')}城市\` }, ...CITY_OPTIONS]}
            />
            <SelectField
              label={t('filterLang')}
              value={filters.lang}
              onChange={(e) => updateFilter('lang', e.target.value)}
              options={[{ value: 'all', label: \`\${t('filterAll')}语言\` }, ...LANGUAGE_OPTIONS]}
            />
            <SelectField
              label={t('filterTag')}
              value={filters.tag}
              onChange={(e) => updateFilter('tag', e.target.value)}
              options={[{ value: 'all', label: \`\${t('filterAll')}技能\` }, ...TAG_OPTIONS]}
            />
            <SelectField
              label={t('filterBudget')}
              value={filters.maxPrice}
              onChange={(e) => updateFilter('maxPrice', Number(e.target.value))}
              options={BUDGET_OPTIONS}
            />
            <div className="flex items-end">
              <Button variant="soft" onClick={resetFilters} className="w-full py-2.5">
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>重置条件</span>
              </Button>
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-bold text-slate-800">在线认证地陪</h2>
          <Badge tone="teal">{guides.length} 位可选</Badge>
        </div>
        <Badge tone="sky" className="px-3.5 py-1.5 text-xs">
          <Award className="w-4 h-4 text-sky-500" />
          <span>服务质量保障：评分低于 4.0 分的地陪将自动降权并暂停接单</span>
        </Badge>
      </div>

      {guides.length === 0 ? (
        <div className="bg-white rounded-3xl p-12 text-center border border-teal-100">
          <Search className="w-10 h-10 text-teal-300 mx-auto mb-3" />
          <p className="text-slate-600 font-medium mb-3">暂无匹配该关键词或条件的地陪</p>
          <div className="flex justify-center gap-2">
            <Button variant="secondary" onClick={resetFilters}>清空搜索与筛选</Button>
            <Button onClick={onGoToBounties}>去发布悬赏单</Button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {guides.map((guide) => {
            const suspended = isGuideSuspended(guide);
            return (
              <div
                key={guide.id}
                className={\`bg-white rounded-3xl border transition-all duration-300 flex flex-col justify-between overflow-hidden \${
                  suspended ? 'border-rose-200 opacity-75' : 'border-teal-100/90 hover:border-teal-300 shadow-sm hover:shadow-xl'
                }\`}
              >
                <div className="p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div
                      onClick={() => onOpenUserProfile && onOpenUserProfile({ id: guide.id, linked_guide_id: guide.id, name: guide.full_name })}
                      className="flex items-center gap-3.5 cursor-pointer group"
                      title="点击查看 TA 的个人主页"
                    >
                      <img src={guide.avatar_url} alt={guide.full_name} className="w-16 h-16 rounded-2xl object-cover border-2 border-teal-50 group-hover:border-teal-300 transition" />
                      <div>
                        <div className="flex items-center gap-1.5">
                          <h3 className="font-bold text-base text-slate-900 group-hover:text-teal-600 transition">{guide.full_name}</h3>
                          {guide.is_verified && <ShieldCheck className="w-4 h-4 text-teal-500" />}
                        </div>
                        <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                          <MapPin className="w-3 h-3 text-sky-500" />
                          <span>{guide.country} · {guide.city}</span>
                        </p>
                        <p className="text-[11px] text-teal-700/80 mt-0.5">{guide.tagline}</p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <Badge tone={suspended ? 'rose' : 'amber'} className="text-xs">
                        <Star className="w-3.5 h-3.5 fill-current" />
                        <span>{guide.rating.toFixed(1)}</span>
                      </Badge>
                      <p className="text-[11px] text-slate-400 mt-1">{guide.review_count} 条评价</p>
                    </div>
                  </div>

                  {suspended && (
                    <div className="mt-3 px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-[11px] text-rose-600 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>评分低于 4.0 分，系统已限制接单以保障服务质量</span>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-1.5 mt-4">
                    <Badge tone={guide.has_car ? 'emerald' : 'sky'}>
                      <Car className="w-3 h-3" />
                      <span>{guide.has_car ? guide.vehicle_model : '公共交通/徒步向导'}</span>
                    </Badge>
                    {guide.tags.map((tag) => (
                      <Badge key={tag} tone="slate">{tag}</Badge>
                    ))}
                  </div>

                  <p className="text-xs text-slate-500 mt-3">
                    <strong className="text-slate-700">语言：</strong>{guide.languages.join(' / ')}
                  </p>
                  <p className="text-xs text-slate-600 mt-2 leading-relaxed line-clamp-2">{guide.bio}</p>
                </div>

                <div className="px-5 py-4 bg-gradient-to-r from-emerald-50/50 to-sky-50/50 border-t border-teal-100/60 flex items-center justify-between">
                  <div>
                    <span className="text-lg font-bold text-slate-900">{formatCurrency(guide.daily_rate, '')}</span>
                    <span className="text-xs text-slate-400 ml-1">USD {t('perDay')}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button variant="secondary" size="sm" onClick={() => onSelectGuide({ guide, mode: 'chat' })}>
                      {t('btnChat')}
                    </Button>
                    <Button disabled={suspended} size="sm" onClick={() => onSelectGuide({ guide, mode: 'book' })}>
                      {suspended ? t('btnSuspended') : t('btnBook')}
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
`,

  'src/views/BountiesView.jsx': `import React, { useState, useMemo } from 'react';
import { Sparkles, Plus, MapPin, Calendar, Briefcase, HandCoins, Search } from 'lucide-react';
import { useTranslation } from '../i18n/LanguageContext';
import { formatCurrency } from '../utils/formatters';
import { filterBountiesByKeyword } from '../utils/filters';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import SearchInput from '../components/ui/SearchInput';

export default function BountiesView({ bounties, onOpenPostBounty, onOpenBidModal, onOpenUserProfile }) {
  const { t } = useTranslation();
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
              <span>C2B 反向定制需求大厅</span>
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
            placeholder="搜索符合自己的悬赏单：如“奥克兰”、“SUV”、“摄影”、“日语”、“老人”..."
            className="flex-1"
          />
          <span className="text-xs text-slate-500 shrink-0">
            匹配悬赏：<strong className="text-teal-700">{filteredBounties.length}</strong> 条
          </span>
        </div>
      </div>

      {filteredBounties.length === 0 ? (
        <div className="bg-white rounded-3xl p-12 text-center border border-teal-100">
          <Search className="w-10 h-10 text-teal-300 mx-auto mb-3" />
          <p className="text-slate-600 font-medium mb-3">未找到包含“{keyword}”的悬赏帖子</p>
          <Button variant="soft" onClick={() => setKeyword('')}>清空搜索词</Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {filteredBounties.map((bounty) => (
            <div key={bounty.id} className="bg-white rounded-3xl p-6 border border-teal-100 shadow-sm flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-4 mb-3">
                  <Badge tone="teal" className="text-xs">
                    <MapPin className="w-3.5 h-3.5" />
                    {bounty.city}
                  </Badge>
                  <div className="text-right">
                    <span className="text-[11px] text-slate-400 block">悬赏总预算</span>
                    <span className="text-xl font-bold text-teal-600">{formatCurrency(bounty.budget)}</span>
                  </div>
                </div>

                <h3 className="text-lg font-bold text-slate-900 mb-2">{bounty.title}</h3>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed mb-4">{bounty.description}</p>

                <div className="bg-sky-50/60 border border-sky-100 rounded-2xl p-3.5 space-y-1.5 text-xs text-slate-600 mb-4">
                  <div className="flex items-center gap-2"><Calendar className="w-3.5 h-3.5 text-sky-500" /><span><strong>出行日期：</strong>{bounty.travel_dates}</span></div>
                  <div className="flex items-center gap-2"><Briefcase className="w-3.5 h-3.5 text-teal-500" /><span><strong>角色要求：</strong>{bounty.requirements}</span></div>
                  <div className="text-slate-500">
                    发布旅客：
                    <button
                      type="button"
                      onClick={() => onOpenUserProfile && onOpenUserProfile({ name: bounty.traveler_name, role: 'traveler', city: bounty.city })}
                      className="font-bold text-teal-700 hover:underline cursor-pointer"
                      title="点击查看 TA 的主页并私聊"
                    >
                      {bounty.traveler_name}
                    </button>
                  </div>
                </div>

                {bounty.bids.length > 0 && (
                  <div className="mb-4 space-y-2">
                    <p className="text-[11px] font-bold text-slate-500 uppercase">已收到的地陪抢单方案 ({bounty.bids.length})</p>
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
                        <p className="text-slate-600">{bid.pitch}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
                <span className="text-xs text-slate-500">已有 <strong className="text-slate-800">{bounty.bids.length}</strong> 位地陪投标</span>
                <Button variant="dark" onClick={() => onOpenBidModal(bounty)}>
                  <HandCoins className="w-3.5 h-3.5" />
                  <span>我是地陪 · 抢单报价</span>
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
`,

  'src/views/ForumView.jsx': `import React, { useState, useMemo } from 'react';
import { Plus, Heart, MessageSquare, Sparkles, Eye, Search } from 'lucide-react';
import { useTranslation } from '../i18n/LanguageContext';
import { filterPostsByKeyword } from '../utils/filters';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import SearchInput from '../components/ui/SearchInput';

export default function ForumView({
  user,
  posts,
  guides,
  viewedPostIds = [],
  onViewPost,
  onOpenPostModal,
  onToggleLike,
  onAddComment,
  onSelectGuide,
  onOpenUserProfile,
  onOpenBecomeGuide,
  onGoToProfile
}) {
  const { t } = useTranslation();
  const [keyword, setKeyword] = useState('');
  const isGuide = user?.role === 'guide';

  const filteredPosts = useMemo(
    () => filterPostsByKeyword(posts, keyword),
    [posts, keyword]
  );

  return (
    <section className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-8">
      <div className="lg:col-span-2 space-y-6">
        <div className="bg-white rounded-3xl p-5 border border-teal-100 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-bold text-lg text-slate-900">{t('forumTitle')}</h2>
              <p className="text-xs text-slate-500 mt-0.5">点击作者或评论者名字可进入 TA 的主页并私聊</p>
            </div>
            <Button onClick={onOpenPostModal} className="shrink-0">
              <Plus className="w-4 h-4" />
              <span>{t('btnPostForum')}</span>
            </Button>
          </div>

          {/* 社区帖子关键词搜索框 */}
          <SearchInput
            value={keyword}
            onChange={setKeyword}
            placeholder="搜索感兴趣的帖子：如“日落”、“清水寺”、“避坑”、“奥克兰”..."
          />
        </div>

        {filteredPosts.length === 0 ? (
          <div className="bg-white rounded-3xl p-12 text-center border border-teal-100">
            <Search className="w-10 h-10 text-teal-300 mx-auto mb-3" />
            <p className="text-slate-600 font-medium mb-3">没有找到包含“{keyword}”的社区帖子</p>
            <Button variant="soft" onClick={() => setKeyword('')}>清空搜索词</Button>
          </div>
        ) : (
          filteredPosts.map((post) => {
            const isViewed = viewedPostIds.includes(post.id);
            return (
              <article
                key={post.id}
                onClick={() => onViewPost && onViewPost(post.id)}
                className="bg-white rounded-3xl p-5 sm:p-6 border border-teal-100/90 hover:border-teal-300 shadow-sm space-y-4 transition cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <div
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
                    className="flex items-center gap-3 min-w-0 group cursor-pointer"
                    title="点击进入 TA 的个人主页并私聊"
                  >
                    <img src={post.author_avatar} alt={post.author_name} className="w-11 h-11 rounded-full object-cover border border-teal-100 group-hover:border-teal-400 shrink-0 transition" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm text-slate-900 group-hover:text-teal-600 group-hover:underline truncate">
                          {post.author_name}
                        </span>
                        <Badge tone={post.author_role === 'guide' ? 'teal' : 'sky'}>
                          {post.author_role === 'guide' ? '认证地陪' : '旅行达人'}
                        </Badge>
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">{post.created_at} · {post.city} · #{post.category}</p>
                    </div>
                  </div>

                  {post.linked_guide_id && (
                    <Button
                      variant="soft"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        const g = guides.find((item) => item.id === post.linked_guide_id);
                        if (g) onSelectGuide({ guide: g, mode: 'book' });
                      }}
                    >
                      预约TA带玩
                    </Button>
                  )}
                </div>

                <div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900 mb-2">{post.title}</h3>
                  <p className="text-sm text-slate-600 leading-relaxed">{post.content}</p>
                </div>

                {post.image_url && <img src={post.image_url} alt={post.title} className="w-full h-52 sm:h-64 object-cover rounded-2xl" />}

                <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-xs text-slate-500">
                  <div className="flex items-center gap-6">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleLike(post.id);
                      }}
                      className={\`flex items-center gap-1.5 transition \${post.liked_by_me ? 'text-rose-500 font-bold' : 'hover:text-teal-600'}\`}
                    >
                      <Heart className={\`w-4 h-4 \${post.liked_by_me ? 'fill-current' : ''}\`} />
                      <span>{post.likes_count} 赞</span>
                    </button>
                    <span className="flex items-center gap-1.5"><MessageSquare className="w-4 h-4" /><span>{post.comments.length} 评论</span></span>
                  </div>
                  <span className={\`inline-flex items-center gap-1 text-[11px] \${isViewed ? 'text-teal-600 font-medium' : 'text-slate-400'}\`}>
                    <Eye className="w-3.5 h-3.5" />
                    <span>{isViewed ? '已记录浏览历史' : '点击阅读'}</span>
                  </span>
                </div>

                {/* 评论区：点击任意评论者名字即可进入 TA 的主页并私聊 */}
                <div className="bg-slate-50/80 rounded-2xl p-3.5 space-y-2.5" onClick={(e) => e.stopPropagation()}>
                  {post.comments.map((c) => (
                    <div key={c.id} className="text-xs leading-relaxed">
                      <button
                        type="button"
                        onClick={() =>
                          onOpenUserProfile &&
                          onOpenUserProfile({
                            name: c.user_name,
                            role: 'traveler',
                            city: post.city
                          })
                        }
                        title="点击进入 TA 的主页并私聊"
                        className="font-bold text-teal-700 hover:text-teal-900 hover:underline cursor-pointer"
                      >
                        {c.user_name}
                      </button>
                      <span className="font-bold text-slate-800">：</span>
                      <span className="text-slate-600">{c.content}</span>
                    </div>
                  ))}
                  <CommentBox onSubmit={(txt) => onAddComment(post.id, txt)} />
                </div>
              </article>
            );
          })
        )}
      </div>

      <div className="space-y-6">
        <div className="bg-white rounded-3xl p-6 border border-teal-100 shadow-sm">
          <h3 className="font-bold text-sm text-slate-900 mb-3 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-teal-500" />
            <span>热门旅行话题（点击快速搜索）</span>
          </h3>
          <div className="flex flex-wrap gap-2">
            {['奥克兰', '京都', '日落', '避坑', '私藏路线'].map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setKeyword(tag)}
                className="px-3 py-1.5 rounded-xl bg-sky-50 text-sky-800 text-xs font-medium cursor-pointer hover:bg-teal-50 hover:text-teal-700 transition"
              >
                # {tag}
              </button>
            ))}
          </div>
        </div>
        <div className="bg-gradient-to-br from-teal-50 to-sky-50 rounded-3xl p-6 border border-teal-200/70">
          <h3 className="font-bold text-sm text-slate-900 mb-2">内容即服务名片</h3>
          {isGuide ? (
            <>
              <p className="text-xs text-slate-600 leading-relaxed mb-4">
                您已是认证地陪（<span className="font-mono font-bold text-teal-700">{user.guide_code}</span>），发布的本地攻略将自动挂载“预约带玩”名片转化订单。
              </p>
              <Button variant="soft" onClick={onGoToProfile} className="w-full">管理我的地陪主页</Button>
            </>
          ) : (
            <>
              <p className="text-xs text-slate-600 leading-relaxed mb-4">认证地陪发布的本地攻略会自动挂载“预约带玩”入口，直接转化订单。</p>
              <Button variant="secondary" onClick={onOpenBecomeGuide} className="w-full">立即入驻兼职地陪</Button>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

function CommentBox({ onSubmit }) {
  const [text, setText] = useState('');
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!text.trim()) return;
        onSubmit(text);
        setText('');
      }}
      className="flex gap-2 pt-1"
    >
      <input
        type="text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="写下评论或向地陪提问..."
        className="flex-1 bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs focus:outline-none focus:border-teal-500"
      />
      <Button type="submit" size="sm">发送</Button>
    </form>
  );
}
`,

  'src/views/WikiView.jsx': `import React from 'react';
import { Calendar, Sparkles, ChevronRight } from 'lucide-react';
import { useTranslation } from '../i18n/LanguageContext';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';

export default function WikiView({ destinations, guides, onExploreCityGuides }) {
  const { t } = useTranslation();

  return (
    <section className="space-y-6">
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-teal-100 shadow-sm">
        <span className="text-xs font-bold text-teal-600 uppercase tracking-wider">Official Destination Knowledge Base</span>
        <h2 className="text-2xl font-bold text-slate-900 mt-1">{t('wikiTitle')}</h2>
        <p className="text-sm text-slate-500 mt-1">{t('wikiDesc')}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {destinations.map((dest) => {
          const localCount = guides.filter((g) => g.city === dest.city && g.status === 'active').length;
          return (
            <div key={dest.id} className="bg-white rounded-3xl overflow-hidden border border-teal-100 shadow-sm flex flex-col justify-between">
              <div>
                <div className="relative h-56">
                  <img src={dest.cover_url} alt={dest.city} className="w-full h-full object-cover" />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-900/80 via-slate-900/20 to-transparent flex flex-col justify-end p-6 text-white">
                    <span className="text-xs font-medium text-teal-300">{dest.country}</span>
                    <div className="flex items-baseline gap-2">
                      <h3 className="text-2xl font-bold">{dest.city}</h3>
                      <span className="text-sm text-slate-300">{dest.english_name}</span>
                    </div>
                  </div>
                </div>

                <div className="p-6 space-y-5">
                  <div className="bg-emerald-50/70 border border-emerald-200/70 rounded-2xl p-4">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
                        <Calendar className="w-4 h-4 text-teal-600" />
                        <span>最佳旅行季节</span>
                      </span>
                      <div className="flex gap-1">
                        {dest.best_months.map((m) => (
                          <span key={m} className="px-2 py-0.5 rounded-md bg-teal-500 text-white text-[10px] font-bold">{m}</span>
                        ))}
                      </div>
                    </div>
                    <p className="text-xs text-emerald-900/80 leading-relaxed">{dest.season_summary}</p>
                  </div>

                  <div>
                    <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-sky-500" />
                      <span>当地特色节日与盛典日历</span>
                    </h4>
                    <div className="space-y-2">
                      {dest.festivals.map((fest) => (
                        <div key={fest.name} className="flex items-start justify-between gap-3 p-3 rounded-xl bg-sky-50/60 border border-sky-100 text-xs">
                          <div>
                            <div className="font-bold text-slate-800">{fest.name}</div>
                            <div className="text-slate-500 mt-0.5">{fest.highlight}</div>
                          </div>
                          <Badge tone="sky" className="shrink-0">{fest.date}</Badge>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-1">交通与行前贴士</h4>
                    <p className="text-xs text-slate-600 leading-relaxed">{dest.essential_tips}</p>
                  </div>
                </div>
              </div>

              <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
                <div className="text-xs text-slate-600">
                  当地认证地陪：<strong className="text-teal-700 ml-1">{localCount} 位在线</strong>
                </div>
                <Button onClick={() => onExploreCityGuides(dest.city)}>
                  <span>查看 {dest.city} 地陪</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
`,

  'src/views/ProfileView.jsx': `import React, { useState, useEffect } from 'react';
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
    { id: 'orders', label: isGuide ? '我的接单' : '我的订单', icon: Receipt, count: displayBookings.length },
    ...(!isGuide
      ? [{ id: 'bank_card', label: '银行卡支付', icon: CreditCard, count: user.bank_card ? 1 : 0 }]
      : []),
    { id: 'history', label: '浏览历史', icon: History, count: viewedPostIds.length },
    {
      id: 'contacts',
      label: totalUnread > 0 ? \`联系人 (\${totalUnread}条未读)\` : '联系人',
      icon: Users,
      count: contactedGuides.length + mergedNonGuideContacts.length
    },
    ...(isGuide
      ? [
          { id: 'account', label: '账户与提现', icon: Wallet, count: null },
          { id: 'edit_profile', label: '编辑资料', icon: Edit3, count: null }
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
                {isGuide ? '认证兼职地陪' : '自由行游客'}
              </Badge>
              {isGuide && user.guide_code && (
                <Badge tone="amber" className="font-mono">
                  唯一编号：{user.guide_code}
                </Badge>
              )}
              <Badge tone={user.bank_card ? 'emerald' : 'rose'}>
                <CreditCard className="w-3 h-3" />
                <span>{user.bank_card ? \`已绑卡 (\${user.bank_card.card_number.slice(-4)})\` : '未绑定银行卡'}</span>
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
            <span>退出登录</span>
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
              className={\`flex-1 min-w-[96px] flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-bold transition whitespace-nowrap \${
                active
                  ? 'bg-gradient-to-r from-teal-500 to-sky-500 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-sky-50 hover:text-teal-700'
              }\`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{tab.label}</span>
              {tab.count !== null && (
                <span className={\`px-1.5 py-0.2 rounded-full text-[10px] \${active ? 'bg-white/25 text-white' : 'bg-slate-100 text-slate-600'}\`}>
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
                className={\`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-xs font-bold transition \${
                  guideOrderFilter === 'in_progress'
                    ? 'bg-white text-sky-700 shadow-sm border border-sky-200'
                    : 'text-slate-500 hover:text-slate-800'
                }\`}
              >
                <PlayCircle className="w-4 h-4 text-sky-500 shrink-0" />
                <span>正在进行 ({ongoingOrders.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setGuideOrderFilter('escrow_held')}
                className={\`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-xs font-bold transition \${
                  guideOrderFilter === 'escrow_held'
                    ? 'bg-white text-amber-700 shadow-sm border border-amber-200'
                    : 'text-slate-500 hover:text-slate-800'
                }\`}
              >
                <Clock className="w-4 h-4 text-amber-500 shrink-0" />
                <span>即将进行 ({upcomingOrders.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setGuideOrderFilter('completed')}
                className={\`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-xs font-bold transition \${
                  guideOrderFilter === 'completed'
                    ? 'bg-white text-emerald-700 shadow-sm border border-emerald-200'
                    : 'text-slate-500 hover:text-slate-800'
                }\`}
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                <span>已经完成 ({completedOrders.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setGuideOrderFilter('my_trips')}
                className={\`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-xs font-bold transition \${
                  guideOrderFilter === 'my_trips'
                    ? 'bg-white text-teal-700 shadow-sm border border-teal-200'
                    : 'text-slate-500 hover:text-slate-800'
                }\`}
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
                    ? { tone: 'sky', label: '正在进行中' }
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
                              ? \`\${ord.city}行程 · 旅客：\${ord.traveler_name || '自由行旅客'}\`
                              : \`\${ord.city}地陪服务 · \${ord.guide_name}\`}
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
                            <span>开始服务</span>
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
              <span className="text-xs font-semibold text-teal-300 tracking-wider uppercase">TravelCompanion Pay</span>
              <CreditCard className="w-6 h-6 text-teal-300" />
            </div>
            {user.bank_card ? (
              <div className="my-4">
                <p className="text-xs text-slate-400">{user.bank_card.bank_name}</p>
                <p className="text-xl sm:text-2xl font-mono tracking-widest mt-1">{user.bank_card.card_number}</p>
              </div>
            ) : (
              <div className="my-4">
                <p className="text-base font-bold text-amber-300">尚未绑定银行卡</p>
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
                            {person.role === 'guide' ? '认证地陪' : '自由行用户'}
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
              当前绑定：{user.bank_card ? \`\${user.bank_card.bank_name} (\${user.bank_card.card_number}) · 持卡人：\${user.bank_card.holder_name}\` : '未绑定'}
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
                {bindingCard ? '保存中...' : '绑定 / 更换银行卡'}
              </Button>
            </form>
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
                      <p className={\`text-sm font-bold \${tx.amount >= 0 ? 'text-emerald-600' : 'text-slate-700'}\`}>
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
                      className={\`px-3 py-1.5 rounded-xl text-xs font-semibold border transition \${
                        selected
                          ? 'bg-teal-50 border-teal-400 text-teal-800 shadow-sm'
                          : 'bg-white border-slate-200 text-slate-600 hover:border-teal-200'
                      }\`}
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
`,

  'src/views/PublicProfileView.jsx': `import React from 'react';
import { ArrowLeft, MapPin, ShieldCheck, Star, Car, MessageSquare, CalendarCheck, FileText } from 'lucide-react';
import { formatCurrency, isGuideSuspended } from '../utils/formatters';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';

/**
 * 他人公开个人主页（点击帖子作者、评论者、悬赏旅客或地陪名字后进入）
 * 支持查看基本资料、发布的帖子，以及一键发起【私聊 TA】或【预约托管】
 */
export default function PublicProfileView({
  profileUser,
  posts = [],
  onBack,
  onStartDirectChat,
  onBookGuide,
  onGoToForum
}) {
  if (!profileUser) return null;

  const isGuide = profileUser.role === 'guide' && profileUser.guideData;
  const guide = profileUser.guideData;
  const suspended = isGuide ? isGuideSuspended(guide) : false;

  const userPosts = posts.filter(
    (p) =>
      p.author_name === profileUser.name ||
      (profileUser.linked_guide_id && p.linked_guide_id === profileUser.linked_guide_id)
  );

  return (
    <section className="space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-teal-700 bg-white border border-teal-100 px-3.5 py-2 rounded-xl shadow-sm transition"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>返回上一页</span>
      </button>

      {/* TA 的主页名片 */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-teal-100 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-start sm:items-center gap-4">
            <img
              src={profileUser.avatar_url}
              alt={profileUser.name}
              className="w-20 h-20 rounded-2xl object-cover border-2 border-teal-100 shadow-sm shrink-0 bg-teal-50"
            />
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900">{profileUser.name}</h1>
                <Badge tone={isGuide ? 'teal' : 'sky'}>
                  {isGuide ? '认证兼职地陪' : '自由行旅客'}
                </Badge>
                {isGuide && (
                  <Badge tone={suspended ? 'rose' : 'amber'}>
                    <Star className="w-3 h-3 fill-current" />
                    <span>{guide.rating.toFixed(1)} ({guide.review_count}条评价)</span>
                  </Badge>
                )}
              </div>
              <p className="text-xs text-slate-500 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-sky-500" />
                <span>{profileUser.city}</span>
                {isGuide && guide.is_verified && (
                  <span className="inline-flex items-center gap-1 text-teal-600 font-medium ml-2">
                    <ShieldCheck className="w-3.5 h-3.5" /> 实名资质已认证
                  </span>
                )}
              </p>
              {profileUser.tagline && (
                <p className="text-xs text-teal-700 font-medium">{profileUser.tagline}</p>
              )}
            </div>
          </div>

          {/* 核心交互：私聊 TA + 如果是地陪还可直接预约 */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Button
              variant={isGuide ? 'soft' : 'primary'}
              size="lg"
              onClick={() => onStartDirectChat(profileUser)}
            >
              <MessageSquare className="w-4 h-4" />
              <span>私聊 TA</span>
            </Button>

            {isGuide && (
              <Button
                disabled={suspended}
                size="lg"
                onClick={() => onBookGuide({ guide, mode: 'book' })}
              >
                <CalendarCheck className="w-4 h-4" />
                <span>{suspended ? '低分暂停接单' : \`预约托管 (\${formatCurrency(guide.daily_rate, '')}/天)\`}</span>
              </Button>
            )}
          </div>
        </div>

        <div className="mt-6 pt-5 border-t border-slate-100 space-y-4">
          <div>
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5">个人简介</h3>
            <p className="text-sm text-slate-600 leading-relaxed">{profileUser.bio}</p>
          </div>

          {isGuide && (
            <div className="flex flex-wrap gap-2">
              <Badge tone={guide.has_car ? 'emerald' : 'sky'}>
                <Car className="w-3.5 h-3.5" />
                <span>{guide.has_car ? guide.vehicle_model : '公共交通/徒步向导'}</span>
              </Badge>
              <Badge tone="slate">语言：{guide.languages.join(' / ')}</Badge>
              {guide.tags.map((tag) => (
                <Badge key={tag} tone="teal">{tag}</Badge>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* TA 发布的社区内容 */}
      <div className="bg-white rounded-3xl p-6 sm:p-7 border border-teal-100 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <FileText className="w-4 h-4 text-teal-500" />
            <span>TA 发布的社区攻略与动态</span>
          </h2>
          <Badge tone="slate">{userPosts.length} 篇</Badge>
        </div>

        {userPosts.length === 0 ? (
          <p className="text-center text-xs text-slate-400 py-10">TA 还没有发布过社区帖子，可以直接点击上方「私聊 TA」交流旅行想法~</p>
        ) : (
          <div className="space-y-3">
            {userPosts.map((post) => (
              <div
                key={post.id}
                onClick={onGoToForum}
                className="p-4 rounded-2xl border border-teal-100 hover:border-teal-300 bg-slate-50/40 hover:bg-sky-50/40 transition cursor-pointer flex flex-col sm:flex-row gap-4"
              >
                {post.image_url && (
                  <img src={post.image_url} alt={post.title} className="w-full sm:w-32 h-28 sm:h-24 object-cover rounded-xl shrink-0" />
                )}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <Badge tone="teal">{post.city}</Badge>
                    <span className="text-[11px] text-slate-400">#{post.category} · {post.created_at}</span>
                  </div>
                  <h3 className="font-bold text-sm text-slate-900 mb-1">{post.title}</h3>
                  <p className="text-xs text-slate-600 line-clamp-2">{post.content}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
`,

  // ==========================================================================
  // LAYER 8: 业务弹窗层 (components/modals/) - 全部复用 Modal, Button, FormField
  // ==========================================================================
  'src/components/modals/GuideModals.jsx': `import React, { useState, useEffect, useRef } from 'react';
import { ShieldCheck, Send, CreditCard, AlertCircle, CheckCircle2, Copy, Award, Wifi } from 'lucide-react';
import { CITY_OPTIONS, TAG_OPTIONS } from '../../constants/options';
import { formatCurrency } from '../../utils/formatters';
import { formatMessageTime, isDemoPeerId, getChatPeerId } from '../../services/chatService';
import { isSupabaseConfigured } from '../../config/supabase';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import Badge from '../ui/Badge';
import { InputField, SelectField, TextareaField } from '../ui/FormField';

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
          <p className="text-xs text-slate-500 mt-0.5">{guide.country} · {guide.city} | {guide.vehicle_model}</p>
        </div>
      </div>

      <div className="flex border-b border-slate-200 mb-5">
        <button
          onClick={() => setMode('book')}
          className={\`px-4 py-2.5 text-xs font-bold \${mode === 'book' ? 'text-teal-600 border-b-2 border-teal-500' : 'text-slate-500'}\`}
        >
          预约下单 (平台资金托管)
        </button>
        <button
          onClick={() => setMode('chat')}
          className={\`px-4 py-2.5 text-xs font-bold \${mode === 'chat' ? 'text-teal-600 border-b-2 border-teal-500' : 'text-slate-500'}\`}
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
            >
              确认支付并托管资金
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between text-[11px] px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200/70">
            <span className="inline-flex items-center gap-1.5 font-medium text-slate-600">
              <Wifi className={\`w-3.5 h-3.5 \${isRealtimeActive ? 'text-emerald-500' : 'text-amber-500'}\`} />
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
                  <div key={m.id || idx} className={\`flex flex-col \${isMe ? 'items-end' : 'items-start'}\`}>
                    <div
                      className={\`max-w-[80%] px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed \${
                        isMe
                          ? 'bg-teal-500 text-white rounded-br-none'
                          : 'bg-white border border-slate-200 text-slate-700 rounded-bl-none shadow-sm'
                      }\`}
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
                    className={\`px-3 py-1.5 rounded-xl text-xs font-semibold border transition \${
                      selected
                        ? 'bg-teal-50 border-teal-400 text-teal-800'
                        : 'bg-white border-slate-200 text-slate-600'
                    }\`}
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
`,

  'src/components/modals/DirectChatModal.jsx': `import React, { useState, useEffect, useRef } from 'react';
import { Send, Wifi } from 'lucide-react';
import { formatMessageTime, getChatPeerId, isDemoPeerId } from '../../services/chatService';
import { isSupabaseConfigured } from '../../config/supabase';
import Modal from '../ui/Modal';
import Button from '../ui/Button';

export default function DirectChatModal({
  user,
  targetUser,
  messages = [],
  connectionStatus = 'local',
  onRequireLogin,
  onSendMessage,
  onClose
}) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  if (!targetUser) return null;

  const peerId = getChatPeerId(targetUser);
  const isRealtimeActive = isSupabaseConfigured && connectionStatus === 'connected' && !isDemoPeerId(peerId);

  return (
    <Modal
      title={\`私聊 \${targetUser.name}\`}
      subtitle={\`身份：\${targetUser.role === 'guide' ? '认证兼职地陪' : '自由行旅客'} · \${targetUser.city || '自由行社区'}\`}
      maxWidth="max-w-md"
      onClose={onClose}
    >
      <div className="space-y-3">
        <div className="flex items-center justify-between text-[11px] px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200/70">
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-600">
            <Wifi className={\`w-3.5 h-3.5 \${isRealtimeActive ? 'text-emerald-500' : 'text-amber-500'}\`} />
            {isRealtimeActive ? 'Supabase Realtime 实时在线' : '实时通道待机 / 演示对象'}
          </span>
        </div>

        <div className="h-64 overflow-y-auto bg-slate-50 rounded-2xl p-4 space-y-3 border border-slate-200/70">
          {messages.length === 0 ? (
            <p className="text-center text-xs text-slate-400 py-20">
              发送第一条站内私信，与 {targetUser.name} 交流行程或约伴吧~
            </p>
          ) : (
            messages.map((m, idx) => {
              const isMe = user ? String(m.sender_id) === String(user.id) : m.sender === 'me' || m.sender_id === 'u-guest-demo';
              return (
                <div key={m.id || idx} className={\`flex flex-col \${isMe ? 'items-end' : 'items-start'}\`}>
                  <div
                    className={\`max-w-[80%] px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed \${
                      isMe
                        ? 'bg-teal-500 text-white rounded-br-none'
                        : 'bg-white border border-slate-200 text-slate-700 rounded-bl-none shadow-sm'
                    }\`}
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
          <div ref={bottomRef} />
        </div>

        {errorMsg && <p className="text-[11px] text-rose-600 font-medium px-1">{errorMsg}</p>}

        {isSupabaseConfigured && !user ? (
          <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-2 text-xs text-amber-900">
            <span>请先登录后发起云端实时私聊</span>
            <Button size="sm" onClick={onRequireLogin}>去登录</Button>
          </div>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!text.trim() || sending) return;
              setErrorMsg('');
              setSending(true);
              try {
                await onSendMessage(text.trim());
                setText('');
              } catch (err) {
                setErrorMsg(err?.message || '发送失败');
              } finally {
                setSending(false);
              }
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="输入实时私聊消息..."
              className="flex-1 border border-slate-200 rounded-xl px-3.5 py-2 text-xs focus:outline-none focus:border-teal-500"
            />
            <Button type="submit" disabled={sending}>
              <Send className="w-3.5 h-3.5" />
              <span>{sending ? '发送中' : '发送'}</span>
            </Button>
          </form>
        )}
      </div>
    </Modal>
  );
}
`,

  'src/components/modals/BountyModals.jsx': `import React, { useState } from 'react';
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
      subtitle={\`响应悬赏：\${bounty.title} (预算 $\${bounty.budget})\`}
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
`,

  'src/components/modals/OtherModals.jsx': `import React, { useState } from 'react';
import { Database, X } from 'lucide-react';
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
            author_avatar:
              'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80',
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
        <InputField
          label="文章标题"
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="输入攻略或游记标题..."
        />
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
        <TextareaField
          label="正文内容"
          rows={4}
          required
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="分享你的旅行经验或向当地地陪提问..."
        />
        <Button type="submit" size="lg" className="w-full">
          立即发布
        </Button>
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
      title={isGuide ? \`我的接单记录 (\${user.guide_code || '认证地陪'})\` : '我的资金托管订单'}
      subtitle={
        isGuide
          ? '此处展示关联您专属地陪编号的所有历史与进行中接单'
          : '行程结束后确认并评分，低分评价将实时触发地陪信用降权机制'
      }
      maxWidth="max-w-xl"
      onClose={onClose}
    >
      <div className="space-y-4">
        {visibleBookings.length === 0 ? (
          <p className="text-center text-sm text-slate-400 py-8">暂无相关订单记录</p>
        ) : (
          visibleBookings.map((ord) => (
            <div key={ord.id} className="p-4 rounded-2xl border border-teal-100 bg-sky-50/30">
              <div className="flex justify-between items-start mb-2">
                <div>
                  <span className="text-[11px] font-mono text-slate-400">{ord.id}</span>
                  <h4 className="font-bold text-sm text-slate-900 mt-0.5">
                    {isGuide
                      ? \`\${ord.city}地陪接单 · 预约旅客：\${ord.traveler_name || '自由行旅客'}\`
                      : \`\${ord.city}地陪服务 · \${ord.guide_name}\`}
                  </h4>
                </div>
                <Badge tone={ord.status === 'escrow_held' ? 'amber' : ord.status === 'in_progress' ? 'sky' : 'emerald'}>
                  {ord.status === 'escrow_held'
                    ? '资金平台托管中'
                    : ord.status === 'in_progress'
                    ? '服务进行中'
                    : '已完成并结算'}
                </Badge>
              </div>
              <p className="text-xs text-slate-600 mb-3">
                出发日期：{ord.start_date} (共 {ord.days} 天) · 托管金额：
                <strong className="text-teal-700 ml-1">{formatCurrency(ord.total_amount)}</strong>
              </p>

              {ord.status !== 'completed' ? (
                isGuide ? (
                  <div className="pt-2 border-t border-slate-200/70 text-xs text-slate-500">
                    {ord.status === 'escrow_held'
                      ? '待到约定日期在个人主页签到出发，行程结束由旅客确认评分后结算。'
                      : '行程服务进行中，完成后由预约旅客确认并评价。'}
                  </div>
                ) : (
                  <div className="pt-3 border-t border-slate-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <span className="text-xs text-slate-500">行程结束？确认并评价地陪服务：</span>
                    <div className="flex gap-2">
                      <Button size="sm" onClick={() => onRateOrder(ord.id, ord.guide_id, 5)}>
                        满意 (5.0分)
                      </Button>
                      <Button variant="danger" size="sm" onClick={() => onRateOrder(ord.id, ord.guide_id, 1)}>
                        差评 (1.0分)
                      </Button>
                    </div>
                  </div>
                )
              ) : (
                <div className="pt-2 border-t border-slate-200/70 text-xs text-slate-500">
                  {isGuide ? '旅客评分：' : '已提交评价：'}
                  <strong className="text-amber-600">★ {ord.rating_given}.0 分</strong>（资金已结算）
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
    {
      name: 'profiles & guides',
      desc: '用户档案（含 linked_guide_id 与唯一地陪编号）',
      columns: 'id, email, name, role, guide_code, linked_guide_id, bank_name, bank_card_number, id_number, residency_type'
    },
    {
      name: 'messages (Realtime)',
      desc: '双人实时私聊消息与未读状态表',
      columns: 'id, conversation_id, sender_id, sender_name, receiver_id, receiver_name, content, is_read, created_at'
    },
    {
      name: 'bookings',
      desc: '资金托管订单与评分表',
      columns: 'id, traveler_id, guide_id, start_date, days, total_amount, status (escrow_held | in_progress | completed), rating_given'
    },
    {
      name: 'bounties & bounty_bids',
      desc: 'C2B 游客悬赏与地陪抢单报价表',
      columns: 'id, traveler_id, title, city, travel_dates, budget, requirements, status'
    },
    {
      name: 'forum_posts & post_comments',
      desc: '互动社区游记与地陪导流表',
      columns: 'id, author_id, author_role, linked_guide_id, city, category, title, content, likes_count'
    }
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
                <p className="text-[11px] text-slate-500">已接入真实 Supabase Auth 与 profiles.linked_guide_id 同步</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500"
            >
              <X className="w-4 h-4" />
            </button>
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
        <Button variant="dark" size="lg" onClick={onClose} className="mt-6 w-full">
          关闭检视器
        </Button>
      </div>
    </div>
  );
}
`,

  'src/components/modals/AuthModal.jsx': `import React, { useState } from 'react';
import { Compass, UserCheck, ShieldCheck, KeyRound, CheckCircle2, Copy, AlertCircle, Database } from 'lucide-react';
import { CITY_OPTIONS } from '../../constants/options';
import { isSupabaseConfigured } from '../../config/supabase';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import { InputField, SelectField } from '../ui/FormField';

export default function AuthModal({ onLogin, onRegister, onFinishRegister, onClose }) {
  const [authMode, setAuthMode] = useState('login'); // 'login' | 'register'
  const [role, setRole] = useState('traveler'); // 'traveler' | 'guide'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('traveler@travelcompanion.demo');
  const [password, setPassword] = useState('123456');
  const [guideCode, setGuideCode] = useState('');
  const [city, setCity] = useState('奥克兰');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [registeredGuideInfo, setRegisteredGuideInfo] = useState(null);
  const [copied, setCopied] = useState(false);

  const handleSelectRole = (nextRole) => {
    setRole(nextRole);
    setErrorMsg('');
    if (authMode === 'login' && !isSupabaseConfigured) {
      if (nextRole === 'guide') {
        setEmail('guide@travelcompanion.demo');
        setGuideCode('GD-2026-0101');
      } else {
        setEmail('traveler@travelcompanion.demo');
        setGuideCode('');
      }
    } else if (authMode === 'login') {
      setGuideCode('');
    }
  };

  const handleSwitchMode = (nextMode) => {
    setAuthMode(nextMode);
    setErrorMsg('');
    setRegisteredGuideInfo(null);
    if (nextMode === 'register') {
      setName('');
      setEmail('');
      setPassword('');
    } else {
      handleSelectRole(role);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSubmitting(true);
    try {
      if (authMode === 'login') {
        await onLogin({ email, password, role, guideCode });
      } else {
        const createdUser = await onRegister({ email, password, name, role, city });
        if (createdUser.role === 'guide') {
          setRegisteredGuideInfo(createdUser);
        } else if (createdUser.needsEmailConfirm) {
          setAuthMode('login');
          setErrorMsg('注册成功！请先前往您的邮箱点击确认链接，然后在此输入密码登录。');
        } else {
          onFinishRegister();
        }
      }
    } catch (err) {
      setErrorMsg(err?.message || '操作失败，请检查输入信息');
    } finally {
      setSubmitting(false);
    }
  };

  if (registeredGuideInfo) {
    return (
      <Modal
        title="兼职地陪注册成功！"
        subtitle="请务必保存您的全站唯一地陪编号，用于后续登录验证"
        maxWidth="max-w-md"
        onClose={onFinishRegister}
      >
        <div className="text-center space-y-5 py-2">
          <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-8 h-8" />
          </div>

          <div className="p-4 rounded-2xl bg-gradient-to-br from-teal-50 to-sky-50 border border-teal-200">
            <p className="text-xs text-slate-500 mb-1">您的专属唯一地陪编号</p>
            <div className="flex items-center justify-center gap-2">
              <span className="text-2xl font-mono font-bold tracking-wider text-teal-700">
                {registeredGuideInfo.guide_code}
              </span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(registeredGuideInfo.guide_code);
                  setCopied(true);
                }}
                className="p-1.5 rounded-lg bg-white hover:bg-teal-100 text-teal-700 border border-teal-200 transition"
                title="复制地陪编号"
              >
                <Copy className="w-4 h-4" />
              </button>
            </div>
            {copied && <p className="text-[11px] text-emerald-600 mt-1 font-medium">已复制到剪贴板！</p>}
          </div>

          <p className="text-xs text-slate-500 leading-relaxed">
            以后每次以地陪身份登录时，除了输入邮箱和密码外，<strong>必须输入此唯一地陪编号</strong>进行身份关联校验。
          </p>

          <Button size="lg" className="w-full" onClick={onFinishRegister}>
            进入我的地陪主页
          </Button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal maxWidth="max-w-md" onClose={onClose}>
      <div className="text-center -mt-2 mb-4">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-teal-400 to-sky-500 text-white flex items-center justify-center mx-auto mb-3 shadow-md shadow-teal-500/20">
          <Compass className="w-6 h-6" />
        </div>
        <h3 className="text-xl font-bold text-slate-900">
          {authMode === 'login' ? '登录 自由行 TravelCompanion' : '注册 自由行 新账号'}
        </h3>
        <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-slate-100 text-slate-600">
          <Database className={\`w-3 h-3 \${isSupabaseConfigured ? 'text-emerald-500' : 'text-amber-500'}\`} />
          <span>
            {isSupabaseConfigured
              ? 'Supabase Auth 实时云端连接已激活'
              : '当前为本地演示模式（配置 .env.local 后自动连云端）'}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 bg-slate-100 p-1 rounded-2xl mb-4">
        <button
          type="button"
          onClick={() => handleSwitchMode('login')}
          className={\`py-2 rounded-xl text-xs font-bold transition \${
            authMode === 'login' ? 'bg-white text-teal-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'
          }\`}
        >
          账号登录
        </button>
        <button
          type="button"
          onClick={() => handleSwitchMode('register')}
          className={\`py-2 rounded-xl text-xs font-bold transition \${
            authMode === 'register' ? 'bg-white text-teal-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'
          }\`}
        >
          新用户注册
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2.5 mb-4">
        <button
          type="button"
          onClick={() => handleSelectRole('traveler')}
          className={\`p-3 rounded-2xl border text-left transition \${
            role === 'traveler' ? 'bg-sky-50 border-sky-400 text-sky-900 shadow-sm' : 'bg-white border-slate-200 text-slate-600'
          }\`}
        >
          <UserCheck className={\`w-4 h-4 mb-1 \${role === 'traveler' ? 'text-sky-600' : 'text-slate-400'}\`} />
          <div className="text-xs font-bold">自由行游客</div>
          <div className="text-[10px] opacity-75">约地陪 · 发悬赏 · 评价</div>
        </button>

        <button
          type="button"
          onClick={() => handleSelectRole('guide')}
          className={\`p-3 rounded-2xl border text-left transition \${
            role === 'guide' ? 'bg-teal-50 border-teal-400 text-teal-900 shadow-sm' : 'bg-white border-slate-200 text-slate-600'
          }\`}
        >
          <ShieldCheck className={\`w-4 h-4 mb-1 \${role === 'guide' ? 'text-teal-600' : 'text-slate-400'}\`} />
          <div className="text-xs font-bold">认证兼职地陪</div>
          <div className="text-[10px] opacity-75">专属地陪编号 · 接单提现</div>
        </button>
      </div>

      {errorMsg && (
        <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-600 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3.5">
        {authMode === 'register' && (
          <>
            <InputField
              label={role === 'guide' ? '地陪对外称呼' : '旅客昵称'}
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={role === 'guide' ? '例如：Leo 林同学' : '例如：旅行小达人'}
            />
            <SelectField
              label={role === 'guide' ? '常驻服务城市' : '常驻城市'}
              value={city}
              onChange={(e) => setCity(e.target.value)}
              options={CITY_OPTIONS}
            />
          </>
        )}

        <InputField
          label="邮箱地址"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="请输入邮箱账号"
        />

        <InputField
          label="登录密码"
          type="password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="至少 6 位密码"
        />

        {authMode === 'login' && role === 'guide' && (
          <div className="p-3 rounded-2xl bg-amber-50/70 border border-amber-200/80 space-y-1.5">
            <label className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
              <KeyRound className="w-3.5 h-3.5 text-amber-600" />
              <span>专属地陪编号（必填校验）*</span>
            </label>
            <input
              type="text"
              required
              value={guideCode}
              onChange={(e) => setGuideCode(e.target.value.toUpperCase())}
              placeholder="例如：GD-2026-0101"
              className="w-full bg-white border border-amber-300 rounded-xl px-3 py-2 text-sm font-mono uppercase focus:outline-none focus:border-teal-500"
            />
          </div>
        )}

        {authMode === 'register' && role === 'guide' && (
          <div className="p-3 rounded-2xl bg-teal-50/70 border border-teal-200 text-[11px] text-teal-800">
            注册地陪账号后，系统将自动为您生成并绑定全站唯一的 <strong>地陪编号 (GD-2026-XXXX)</strong>。
          </div>
        )}

        <Button type="submit" size="lg" disabled={submitting} className="w-full mt-1">
          {submitting
            ? '正在处理...'
            : authMode === 'login'
            ? role === 'guide'
              ? '核验地陪编号并登录'
              : '立即登录'
            : role === 'guide'
            ? '注册并生成唯一地陪编号'
            : '完成注册'}
        </Button>
      </form>
    </Modal>
  );
}
`,

  // ==========================================================================
  // LAYER 9: 主入口装配层 (src/App.jsx) - 极致精简，仅负责装配 Hooks 与视图
  // ==========================================================================
  'src/App.jsx': `import React, { useState, useEffect } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { LanguageProvider, useTranslation } from './i18n/LanguageContext';
import { NAV_ITEMS } from './constants/options';
import { resolvePublicUser } from './utils/userResolver';

import { guideService } from './services/guideService';
import { bountyService, forumService, wikiService } from './services/communityService';
import { getChatPeerId } from './services/chatService';

import { useToast } from './hooks/useToast';
import { useAuth } from './hooks/useAuth';
import { useChat } from './hooks/useChat';
import { useGuides } from './hooks/useGuides';
import { useBookings } from './hooks/useBookings';
import { useCommunity } from './hooks/useCommunity';

import Navbar from './components/layout/Navbar';
import Sidebar from './components/layout/Sidebar';
import UtilityBar from './components/layout/UtilityBar';
import MobileBottomNav from './components/layout/MobileBottomNav';

import GuidesView from './views/GuidesView';
import BountiesView from './views/BountiesView';
import ForumView from './views/ForumView';
import WikiView from './views/WikiView';
import ProfileView from './views/ProfileView';
import PublicProfileView from './views/PublicProfileView';

import { GuideInteractionModal, BecomeGuideModal } from './components/modals/GuideModals';
import { PostBountyModal, SubmitBidModal } from './components/modals/BountyModals';
import { PostForumModal, OrdersEscrowModal, SupabaseInspectorDrawer } from './components/modals/OtherModals';
import AuthModal from './components/modals/AuthModal';
import DirectChatModal from './components/modals/DirectChatModal';

function AppContent() {
  const { t } = useTranslation();

  // 布局与导航状态
  const [navLayout, setNavLayout] = useState('top');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [activeTab, setActiveTab] = useState('guides'); // 'guides' | 'bounties' | 'forum' | 'wiki' | 'profile' | 'public_profile'
  const [previousTab, setPreviousTab] = useState('forum');
  const [publicProfileUser, setPublicProfileUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [destinations, setDestinations] = useState([]);

  // 自定义业务 Hooks
  const { toasts, notify } = useToast();
  const {
    user,
    login,
    register,
    logout,
    viewedPostIds,
    recordPostView,
    contactedGuideIds,
    contactedTravelers,
    recordContactGuide,
    recordContactUser,
    withdrawBalance,
    bindBankCard,
    upgradeToGuide,
    updateUserProfile
  } = useAuth(notify);

  const {
    guides,
    setGuides,
    filters,
    updateFilter,
    resetFilters,
    filteredGuides,
    syncUpdatedGuide
  } = useGuides(notify);
  const { bookings, createBooking, startOrderService, rateOrder } = useBookings(notify, syncUpdatedGuide);
  const {
    bounties,
    setBounties,
    posts,
    setPosts,
    publishBounty,
    submitBid,
    publishPost,
    togglePostLike,
    addPostComment
  } = useCommunity(notify);

  // 弹窗与聊天状态
  const [selectedGuideModal, setSelectedGuideModal] = useState(null);
  const [directChatTarget, setDirectChatTarget] = useState(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showBecomeGuideModal, setShowBecomeGuideModal] = useState(false);
  const [showPostBountyModal, setShowPostBountyModal] = useState(false);
  const [showPostForumModal, setShowPostForumModal] = useState(false);
  const [showOrdersModal, setShowOrdersModal] = useState(false);
  const [showSupabaseDrawer, setShowSupabaseDrawer] = useState(false);
  const [biddingBounty, setBiddingBounty] = useState(null);

  // 当前正在打开的聊天对象 UID（用于自动已读，避免弹窗打开时还弹未读提醒）
  const activeChatPeerId = directChatTarget
    ? getChatPeerId(directChatTarget)
    : selectedGuideModal?.mode === 'chat'
    ? getChatPeerId(selectedGuideModal.guide)
    : null;

  // Supabase Realtime 实时聊天 Hook
  const {
    messagesByPeer,
    realtimeContacts,
    unreadCounts,
    totalUnread,
    connectionStatus,
    sendMessage,
    markAsRead
  } = useChat(user, activeChatPeerId, notify);

  // 点击右上角头像：未登录弹出登录框，已登录进入“我的”个人主页
  const handleAvatarClick = () => {
    if (!user) {
      setShowAuthModal(true);
    } else {
      setActiveTab('profile');
    }
  };

  // 点击任意用户名（评论者/帖子作者/悬赏旅客/地陪）进入 TA 的公开个人主页
  const handleOpenUserProfile = (userRef) => {
    const resolved = resolvePublicUser(userRef, guides);
    if (!resolved) return;
    if (activeTab !== 'public_profile') {
      setPreviousTab(activeTab);
    }
    setPublicProfileUser(resolved);
    setActiveTab('public_profile');
  };

  // 打开通用私聊弹窗，并自动把对方存入联系人列表 + 清除未读红点
  const handleStartDirectChat = (targetUser) => {
    if (!targetUser) return;
    recordContactUser(targetUser);
    markAsRead(getChatPeerId(targetUser));
    setDirectChatTarget(targetUser);
  };

  // 打开地陪沟通/预约弹窗时，自动将其加入“联系人”列表 + 清除未读红点
  const handleSelectGuide = (payload) => {
    if (payload?.guide?.id) {
      recordContactGuide(payload.guide.id);
      if (payload.mode === 'chat') {
        markAsRead(getChatPeerId(payload.guide));
      }
    }
    setSelectedGuideModal(payload);
  };

  // 初始化并行加载各领域服务数据
  useEffect(() => {
    let mounted = true;
    async function bootstrap() {
      setIsLoading(true);
      try {
        const [gData, bData, pData, dData] = await Promise.all([
          guideService.getAll(),
          bountyService.getAll(),
          forumService.getAll(),
          wikiService.getAll()
        ]);
        if (mounted) {
          setGuides(gData);
          setBounties(bData);
          setPosts(pData);
          setDestinations(dData);
        }
      } finally {
        if (mounted) setIsLoading(false);
      }
    }
    bootstrap();
    return () => {
      mounted = false;
    };
  }, []);

  const visibleBookingsCount =
    user?.role === 'guide'
      ? bookings.filter((o) => o.guide_id === user.linked_guide_id).length
      : bookings.filter((o) => !user || !o.traveler_id || o.traveler_id === user.id).length;

  const utilityProps = {
    navLayout,
    setNavLayout,
    bookingsCount: visibleBookingsCount,
    unreadCount: totalUnread,
    user,
    isProfileActive: activeTab === 'profile',
    onAvatarClick: handleAvatarClick,
    onOpenSupabase: () => setShowSupabaseDrawer(true),
    onOpenOrders: () => setShowOrdersModal(true),
    onOpenBecomeGuide: () => setShowBecomeGuideModal(true),
    onNotify: notify
  };

  const currentTabTitle =
    activeTab === 'profile'
      ? t('navProfile')
      : activeTab === 'public_profile'
      ? \`\${publicProfileUser?.name || '用户'} 的主页\`
      : t(NAV_ITEMS.find((i) => i.id === activeTab)?.labelKey || 'navGuides');

  return (
    <div className="min-h-screen bg-gradient-to-br from-emerald-50/60 via-sky-50/50 to-white text-slate-800 flex flex-col">
      {/* 全局 Toast 提示 */}
      <div className="fixed top-20 right-4 z-50 flex flex-col gap-2 pointer-events-none">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={\`pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-2xl shadow-lg bg-white border text-xs font-medium text-slate-800 max-w-sm \${
              toast.type === 'warning' ? 'border-amber-300 bg-amber-50' : 'border-emerald-300 bg-emerald-50'
            }\`}
          >
            {toast.type === 'warning' ? (
              <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
        ))}
      </div>

      {/* 顶部导航模式 */}
      {navLayout === 'top' && (
        <Navbar
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          utilityProps={utilityProps}
        />
      )}

      <div className="flex-1 flex">
        {/* 侧边栏导航模式（桌面/平板） */}
        {navLayout === 'sidebar' && (
          <Sidebar
            user={user}
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            collapsed={sidebarCollapsed}
            setCollapsed={setSidebarCollapsed}
            onOpenBecomeGuide={() => setShowBecomeGuideModal(true)}
            onGoToProfile={() => setActiveTab('profile')}
          />
        )}

        <div className="flex-1 min-w-0 flex flex-col">
          {navLayout === 'sidebar' && (
            <div className="sticky top-0 z-20 h-16 bg-white/85 backdrop-blur-md border-b border-teal-100/80 px-3 sm:px-8 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-700 whitespace-nowrap">
                <span className="w-2 h-2 rounded-full bg-teal-400"></span>
                <span>{currentTabTitle}</span>
              </div>
              <UtilityBar {...utilityProps} />
            </div>
          )}

          <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-24 lg:pb-10">
            {isLoading ? (
              <div className="flex flex-col items-center justify-center py-24 text-teal-600">
                <div className="w-10 h-10 border-4 border-teal-200 border-t-teal-500 rounded-full animate-spin mb-3"></div>
                <p className="text-xs font-medium text-slate-500">正在加载模块化服务数据...</p>
              </div>
            ) : (
              <>
                {activeTab === 'guides' && (
                  <GuidesView
                    guides={filteredGuides}
                    filters={filters}
                    updateFilter={updateFilter}
                    resetFilters={resetFilters}
                    onSelectGuide={handleSelectGuide}
                    onOpenUserProfile={handleOpenUserProfile}
                    onGoToBounties={() => setActiveTab('bounties')}
                  />
                )}
                {activeTab === 'bounties' && (
                  <BountiesView
                    bounties={bounties}
                    onOpenPostBounty={() => setShowPostBountyModal(true)}
                    onOpenBidModal={setBiddingBounty}
                    onOpenUserProfile={handleOpenUserProfile}
                  />
                )}
                {activeTab === 'forum' && (
                  <ForumView
                    user={user}
                    posts={posts}
                    guides={guides}
                    viewedPostIds={viewedPostIds}
                    onViewPost={recordPostView}
                    onOpenPostModal={() => setShowPostForumModal(true)}
                    onToggleLike={togglePostLike}
                    onAddComment={addPostComment}
                    onSelectGuide={handleSelectGuide}
                    onOpenUserProfile={handleOpenUserProfile}
                    onOpenBecomeGuide={() => setShowBecomeGuideModal(true)}
                    onGoToProfile={() => setActiveTab('profile')}
                  />
                )}
                {activeTab === 'wiki' && (
                  <WikiView
                    destinations={destinations}
                    guides={guides}
                    onExploreCityGuides={(city) => {
                      updateFilter('city', city);
                      setActiveTab('guides');
                    }}
                  />
                )}
                {activeTab === 'profile' && user && (
                  <ProfileView
                    user={user}
                    bookings={bookings}
                    posts={posts}
                    guides={guides}
                    viewedPostIds={viewedPostIds}
                    contactedGuideIds={contactedGuideIds}
                    contactedTravelers={contactedTravelers}
                    realtimeContacts={realtimeContacts}
                    unreadCounts={unreadCounts}
                    totalUnread={totalUnread}
                    chatLogs={messagesByPeer}
                    onStartOrderService={startOrderService}
                    onRateOrder={rateOrder}
                    onSelectGuide={handleSelectGuide}
                    onStartDirectChat={handleStartDirectChat}
                    onOpenUserProfile={handleOpenUserProfile}
                    onGoToForum={() => setActiveTab('forum')}
                    onOpenBecomeGuide={() => setShowBecomeGuideModal(true)}
                    onBindBankCard={bindBankCard}
                    onWithdraw={withdrawBalance}
                    onUpdateProfile={(updates) => updateUserProfile(updates, syncUpdatedGuide)}
                    onLogout={async () => {
                      await logout();
                      setActiveTab('guides');
                    }}
                  />
                )}
                {activeTab === 'public_profile' && publicProfileUser && (
                  <PublicProfileView
                    profileUser={publicProfileUser}
                    posts={posts}
                    onBack={() => setActiveTab(previousTab || 'forum')}
                    onStartDirectChat={handleStartDirectChat}
                    onBookGuide={handleSelectGuide}
                    onGoToForum={() => setActiveTab('forum')}
                  />
                )}
              </>
            )}
          </main>
        </div>
      </div>

      {/* 移动端响应式底部导航栏 */}
      <MobileBottomNav
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        user={user}
        onAvatarClick={handleAvatarClick}
      />

      {/* 业务弹窗集合 */}
      {showAuthModal && (
        <AuthModal
          onLogin={async (credentials) => {
            await login(credentials);
            setShowAuthModal(false);
            setActiveTab('profile');
          }}
          onRegister={(payload) =>
            register(payload, (createdGuide) => {
              setGuides((prev) => [createdGuide, ...prev]);
            })
          }
          onFinishRegister={() => {
            setShowAuthModal(false);
            setActiveTab('profile');
          }}
          onClose={() => setShowAuthModal(false)}
        />
      )}

      {selectedGuideModal && (
        <GuideInteractionModal
          user={user}
          guide={selectedGuideModal.guide}
          initialMode={selectedGuideModal.mode}
          messages={messagesByPeer[getChatPeerId(selectedGuideModal.guide)] || []}
          connectionStatus={connectionStatus}
          onBindBankCard={bindBankCard}
          onRequireLogin={() => {
            setSelectedGuideModal(null);
            setShowAuthModal(true);
          }}
          onSendMessage={async (text) => {
            recordContactGuide(selectedGuideModal.guide.id);
            await sendMessage(selectedGuideModal.guide, text);
          }}
          onConfirmBooking={async (data) => {
            await createBooking({
              ...data,
              traveler_id: user?.id || 'u-traveler-01',
              traveler_name: user?.name || '自由行旅客'
            });
            setSelectedGuideModal(null);
          }}
          onClose={() => setSelectedGuideModal(null)}
        />
      )}

      {showBecomeGuideModal && (
        <BecomeGuideModal
          user={user}
          onRequireLogin={() => {
            setShowBecomeGuideModal(false);
            setShowAuthModal(true);
          }}
          onUpgradeToGuide={(payload) =>
            upgradeToGuide(payload, (createdGuide) => {
              setGuides((prev) => [createdGuide, ...prev]);
            })
          }
          onFinishUpgrade={() => {
            setShowBecomeGuideModal(false);
            setActiveTab('profile');
          }}
          onClose={() => setShowBecomeGuideModal(false)}
        />
      )}

      {showPostBountyModal && (
        <PostBountyModal
          onSubmit={async (data) => {
            await publishBounty(data);
            setShowPostBountyModal(false);
          }}
          onClose={() => setShowPostBountyModal(false)}
        />
      )}

      {biddingBounty && (
        <SubmitBidModal
          bounty={biddingBounty}
          onSubmit={async (data) => {
            await submitBid(biddingBounty.id, data);
            setBiddingBounty(null);
          }}
          onClose={() => setBiddingBounty(null)}
        />
      )}

      {showPostForumModal && (
        <PostForumModal
          onSubmit={async (data) => {
            await publishPost(data);
            setShowPostForumModal(false);
          }}
          onClose={() => setShowPostForumModal(false)}
        />
      )}

      {showOrdersModal && (
        <OrdersEscrowModal
          user={user}
          bookings={bookings}
          onRateOrder={rateOrder}
          onClose={() => setShowOrdersModal(false)}
        />
      )}

      {showSupabaseDrawer && (
        <SupabaseInspectorDrawer onClose={() => setShowSupabaseDrawer(false)} />
      )}

      {directChatTarget && (
        <DirectChatModal
          user={user}
          targetUser={directChatTarget}
          messages={messagesByPeer[getChatPeerId(directChatTarget)] || []}
          connectionStatus={connectionStatus}
          onRequireLogin={() => {
            setDirectChatTarget(null);
            setShowAuthModal(true);
          }}
          onSendMessage={async (text) => {
            recordContactUser(directChatTarget);
            await sendMessage(directChatTarget, text);
          }}
          onClose={() => setDirectChatTarget(null)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <AppContent />
    </LanguageProvider>
  );
}
`
};

// ============================================================================
// 自动创建目录并写入全部模块化文件
// ============================================================================
let createdCount = 0;

for (const [relativePath, content] of Object.entries(files)) {
  const fullPath = path.resolve(process.cwd(), relativePath);
  const dir = path.dirname(fullPath);

  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  fs.writeFileSync(fullPath, content, 'utf8');
  console.log(`✅ 已生成模块: ${relativePath}`);
  createdCount++;
}

console.log(`\n🎉 全部 ${createdCount} 个高复用分层模块已生成完毕！`);
console.log('👉 下一步：在终端运行 npm run dev 即可启动预览。');