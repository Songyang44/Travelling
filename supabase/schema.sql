-- ============================================================================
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
