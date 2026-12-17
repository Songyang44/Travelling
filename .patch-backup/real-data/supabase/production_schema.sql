-- ============================================================================
-- 带玩 (TripPal) - 真实生产环境业务表全套建表脚本 (production_schema.sql)
-- 涵盖：真实托管订单、游客悬赏与地陪报价、社区游记与评论、钱包流水与自动评分结算
-- 请在 Supabase 控制台 -> SQL Editor 中粘贴运行（幂等安全，可重复执行）
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. 真实资金托管订单表 (public.bookings)
create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  traveler_id uuid references auth.users(id) on delete set null,
  traveler_name text not null default '带玩旅客',
  guide_id uuid references public.guides(id) on delete set null,
  guide_user_id uuid references auth.users(id) on delete set null,
  guide_name text not null,
  city text not null,
  start_date text not null,
  days integer not null default 1 check (days >= 1),
  total_amount numeric(10, 2) not null default 0,
  notes text default '',
  status text not null default 'upcoming'
    check (status in ('upcoming', 'escrow_held', 'in_progress', 'completed', 'cancelled')),
  rating_given integer check (rating_given is null or (rating_given >= 1 and rating_given <= 5)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_bookings_traveler_id on public.bookings(traveler_id);
create index if not exists idx_bookings_guide_user_id on public.bookings(guide_user_id);

-- 2. 真实游客行程悬赏表 (public.bounties)
create table if not exists public.bounties (
  id uuid primary key default gen_random_uuid(),
  traveler_id uuid references auth.users(id) on delete set null,
  traveler_name text not null,
  traveler_avatar text default '',
  title text not null,
  city text not null,
  travel_dates text not null,
  budget numeric(10, 2) not null default 0,
  requirements text default '',
  description text not null,
  status text not null default 'open' check (status in ('open', 'matched', 'closed')),
  created_at timestamptz not null default now()
);

create index if not exists idx_bounties_city on public.bounties(city);

-- 3. 真实地陪抢单报价表 (public.bounty_bids)
create table if not exists public.bounty_bids (
  id uuid primary key default gen_random_uuid(),
  bounty_id uuid not null references public.bounties(id) on delete cascade,
  guide_id text,
  guide_user_id uuid references auth.users(id) on delete set null,
  guide_name text not null,
  guide_rating numeric(3, 1) not null default 5.0,
  proposed_price numeric(10, 2) not null,
  pitch text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_bounty_bids_bounty_id on public.bounty_bids(bounty_id);

-- 4. 真实互动社区帖子表 (public.forum_posts)
create table if not exists public.forum_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid references auth.users(id) on delete set null,
  author_name text not null,
  author_avatar text default '',
  author_role text not null default 'traveler',
  linked_guide_id text,
  city text not null default '',
  category text not null default '私藏路线',
  title text not null,
  content text not null,
  image_url text default '',
  likes_count integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_forum_posts_created_at on public.forum_posts(created_at desc);

-- 5. 真实社区帖子评论表 (public.post_comments)
create table if not exists public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.forum_posts(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  user_name text not null,
  user_avatar text default '',
  content text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_post_comments_post_id on public.post_comments(post_id);

-- 6. 真实账户资金与提现流水表 (public.wallet_transactions)
create table if not exists public.wallet_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (type in ('income', 'withdraw', 'escrow_pay')),
  title text not null,
  amount numeric(10, 2) not null,
  status text not null default 'completed',
  created_at timestamptz not null default now()
);

create index if not exists idx_wallet_tx_user_id on public.wallet_transactions(user_id);

-- 7. 开启 RLS 安全策略
alter table public.bookings enable row level security;
alter table public.bounties enable row level security;
alter table public.bounty_bids enable row level security;
alter table public.forum_posts enable row level security;
alter table public.post_comments enable row level security;
alter table public.wallet_transactions enable row level security;

-- Bookings RLS：仅订单旅客、接单地陪或管理员可见可改
drop policy if exists "bookings_select_participants" on public.bookings;
create policy "bookings_select_participants" on public.bookings for select
  using (
    auth.uid() = traveler_id
    or auth.uid() = guide_user_id
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin')
  );

drop policy if exists "bookings_insert_authenticated" on public.bookings;
create policy "bookings_insert_authenticated" on public.bookings for insert
  with check (auth.uid() = traveler_id);

drop policy if exists "bookings_update_participants" on public.bookings;
create policy "bookings_update_participants" on public.bookings for update
  using (auth.uid() = traveler_id or auth.uid() = guide_user_id);

-- Bounties & Bids RLS：全站公开浏览，登录用户可发布
drop policy if exists "bounties_select_all" on public.bounties;
create policy "bounties_select_all" on public.bounties for select using (true);

drop policy if exists "bounties_insert_auth" on public.bounties;
create policy "bounties_insert_auth" on public.bounties for insert
  with check (auth.uid() = traveler_id);

drop policy if exists "bounty_bids_select_all" on public.bounty_bids;
create policy "bounty_bids_select_all" on public.bounty_bids for select using (true);

drop policy if exists "bounty_bids_insert_auth" on public.bounty_bids;
create policy "bounty_bids_insert_auth" on public.bounty_bids for insert
  with check (auth.uid() = guide_user_id);

-- Forum Posts & Comments RLS：全站公开阅读，登录用户可发帖与评论
drop policy if exists "forum_posts_select_all" on public.forum_posts;
create policy "forum_posts_select_all" on public.forum_posts for select using (true);

drop policy if exists "forum_posts_insert_auth" on public.forum_posts;
create policy "forum_posts_insert_auth" on public.forum_posts for insert
  with check (auth.uid() = author_id);

drop policy if exists "forum_posts_update_likes" on public.forum_posts;
create policy "forum_posts_update_likes" on public.forum_posts for update
  using (auth.uid() is not null);

drop policy if exists "post_comments_select_all" on public.post_comments;
create policy "post_comments_select_all" on public.post_comments for select using (true);

drop policy if exists "post_comments_insert_auth" on public.post_comments;
create policy "post_comments_insert_auth" on public.post_comments for insert
  with check (auth.uid() = user_id);

-- Wallet Transactions RLS：仅本人可读写
drop policy if exists "wallet_tx_select_own" on public.wallet_transactions;
create policy "wallet_tx_select_own" on public.wallet_transactions for select
  using (auth.uid() = user_id);

drop policy if exists "wallet_tx_insert_own" on public.wallet_transactions;
create policy "wallet_tx_insert_own" on public.wallet_transactions for insert
  with check (auth.uid() = user_id);

-- 8. 行程完结评分与自动结算 RPC（旅客确认评分 -> 重算地陪评分 -> 低于4.0自动暂停接单 -> 写入地陪收入流水）
create or replace function public.complete_and_rate_booking(
  p_booking_id uuid,
  p_score integer
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_booking public.bookings%rowtype;
  v_guide public.guides%rowtype;
  v_new_rating numeric(3, 1);
  v_new_status text;
begin
  if p_score < 1 or p_score > 5 then
    raise exception 'Score must be between 1 and 5';
  end if;

  select * into v_booking from public.bookings where id = p_booking_id for update;
  if not found then
    raise exception 'Booking not found';
  end if;

  if v_booking.traveler_id is distinct from auth.uid() then
    raise exception 'Only the traveler who booked can confirm and rate this order';
  end if;

  update public.bookings
  set status = 'completed', rating_given = p_score, updated_at = now()
  where id = p_booking_id
  returning * into v_booking;

  if v_booking.guide_id is not null then
    select * into v_guide from public.guides where id = v_booking.guide_id for update;
    if found then
      v_new_rating := round(((v_guide.rating * v_guide.review_count) + p_score) / (v_guide.review_count + 1), 1);
      v_new_status := case when v_new_rating < 4.0 then 'suspended_low_rating' else 'active' end;

      update public.guides
      set rating = v_new_rating, review_count = v_guide.review_count + 1, status = v_new_status
      where id = v_guide.id
      returning * into v_guide;
    end if;
  end if;

  if v_booking.guide_user_id is not null then
    insert into public.wallet_transactions (user_id, type, title, amount, status)
    values (
      v_booking.guide_user_id,
      'income',
      v_booking.city || ' 地陪订单结算 (' || v_booking.traveler_name || ')',
      v_booking.total_amount,
      'completed'
    );
  end if;

  return jsonb_build_object(
    'booking', to_jsonb(v_booking),
    'guide', case when v_guide.id is not null then to_jsonb(v_guide) else null end
  );
end;
$$;
