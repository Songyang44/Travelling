-- ============================================================================
-- 带玩 (TripPal) 生产级全量真实业务数据表、RLS 安全策略与评分结算 RPC
-- 说明：请在 Supabase 控制台 -> SQL Editor 中粘贴执行（幂等安全，可重复运行）
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1) 资金托管预约订单表 (public.bookings)
create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  traveler_id uuid references auth.users(id) on delete set null,
  traveler_name text not null default '自由行游客',
  guide_id uuid references public.guides(id) on delete set null,
  guide_user_id uuid references auth.users(id) on delete set null,
  guide_name text not null,
  city text not null,
  start_date text not null,
  days integer not null default 1 check (days > 0),
  total_amount numeric(10, 2) not null default 0,
  notes text default '',
  status text not null default 'escrow_held'
    check (status in ('escrow_held', 'in_progress', 'completed', 'cancelled')),
  rating_given integer check (rating_given is null or (rating_given >= 1 and rating_given <= 5)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_bookings_traveler on public.bookings(traveler_id);
create index if not exists idx_bookings_guide on public.bookings(guide_id);

-- 2) 游客悬赏表 (public.bounties) 与 地陪抢单报价表 (public.bounty_bids)
create table if not exists public.bounties (
  id uuid primary key default gen_random_uuid(),
  traveler_id uuid references auth.users(id) on delete set null,
  traveler_name text not null default '自由行游客',
  title text not null,
  city text not null,
  travel_dates text not null,
  budget numeric(10, 2) not null default 0,
  requirements text default '',
  description text not null,
  status text not null default 'open' check (status in ('open', 'matched', 'closed')),
  created_at timestamptz not null default now()
);

create table if not exists public.bounty_bids (
  id uuid primary key default gen_random_uuid(),
  bounty_id uuid not null references public.bounties(id) on delete cascade,
  guide_id text,
  guide_user_id uuid references auth.users(id) on delete set null,
  guide_name text not null,
  guide_rating numeric(3, 1) not null default 5.0,
  proposed_price numeric(10, 2) not null default 0,
  pitch text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_bounty_bids_bounty_id on public.bounty_bids(bounty_id);

-- 3) 互动社区攻略表 (public.forum_posts) 与 评论表 (public.post_comments)
create table if not exists public.forum_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid references auth.users(id) on delete set null,
  author_name text not null,
  author_avatar text,
  author_role text not null default 'traveler',
  linked_guide_id text,
  city text not null default '奥克兰',
  category text not null default '私藏路线',
  title text not null,
  content text not null,
  image_url text default '',
  likes_count integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.forum_posts(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  user_name text not null,
  content text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_post_comments_post_id on public.post_comments(post_id);

-- 4) 钱包与提现流水表 (public.wallet_transactions)
create table if not exists public.wallet_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type text not null check (type in ('escrow_release', 'withdrawal', 'booking_payment')),
  amount numeric(10, 2) not null,
  description text not null,
  status text not null default 'completed',
  created_at timestamptz not null default now()
);

create index if not exists idx_wallet_tx_user_id on public.wallet_transactions(user_id);

-- 5) 开启全部表的 RLS 行级安全策略
alter table public.bookings enable row level security;
alter table public.bounties enable row level security;
alter table public.bounty_bids enable row level security;
alter table public.forum_posts enable row level security;
alter table public.post_comments enable row level security;
alter table public.wallet_transactions enable row level security;

-- Bookings RLS
drop policy if exists "bookings_select_own" on public.bookings;
create policy "bookings_select_own" on public.bookings
  for select using (auth.uid() = traveler_id or auth.uid() = guide_user_id);

drop policy if exists "bookings_insert_auth" on public.bookings;
create policy "bookings_insert_auth" on public.bookings
  for insert to authenticated with check (auth.uid() = traveler_id);

drop policy if exists "bookings_update_participants" on public.bookings;
create policy "bookings_update_participants" on public.bookings
  for update using (auth.uid() = traveler_id or auth.uid() = guide_user_id);

-- Bounties & Bids RLS
drop policy if exists "bounties_select_all" on public.bounties;
create policy "bounties_select_all" on public.bounties for select using (true);

drop policy if exists "bounties_insert_auth" on public.bounties;
create policy "bounties_insert_auth" on public.bounties
  for insert to authenticated with check (auth.uid() = traveler_id);

drop policy if exists "bounty_bids_select_all" on public.bounty_bids;
create policy "bounty_bids_select_all" on public.bounty_bids for select using (true);

drop policy if exists "bounty_bids_insert_auth" on public.bounty_bids;
create policy "bounty_bids_insert_auth" on public.bounty_bids
  for insert to authenticated with check (auth.uid() = guide_user_id);

-- Forum Posts & Comments RLS
drop policy if exists "forum_posts_select_all" on public.forum_posts;
create policy "forum_posts_select_all" on public.forum_posts for select using (true);

drop policy if exists "forum_posts_insert_auth" on public.forum_posts;
create policy "forum_posts_insert_auth" on public.forum_posts
  for insert to authenticated with check (auth.uid() = author_id);

drop policy if exists "forum_posts_update_likes" on public.forum_posts;
create policy "forum_posts_update_likes" on public.forum_posts
  for update to authenticated using (true);

drop policy if exists "post_comments_select_all" on public.post_comments;
create policy "post_comments_select_all" on public.post_comments for select using (true);

drop policy if exists "post_comments_insert_auth" on public.post_comments;
create policy "post_comments_insert_auth" on public.post_comments
  for insert to authenticated with check (auth.uid() = user_id);

-- Wallet Transactions RLS
drop policy if exists "wallet_tx_select_own" on public.wallet_transactions;
create policy "wallet_tx_select_own" on public.wallet_transactions
  for select using (auth.uid() = user_id);

drop policy if exists "wallet_tx_insert_own" on public.wallet_transactions;
create policy "wallet_tx_insert_own" on public.wallet_transactions
  for insert to authenticated with check (auth.uid() = user_id);

-- 6) 订单结算与地陪信用评分自动重算 RPC（评分低于 4.0 自动降权暂停接单）
create or replace function public.complete_and_rate_booking(
  p_order_id uuid,
  p_score integer
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.bookings%rowtype;
  v_guide public.guides%rowtype;
  v_new_rating numeric(3, 1);
  v_new_count integer;
  v_new_status text;
begin
  if p_score < 1 or p_score > 5 then
    raise exception 'Invalid score: must be between 1 and 5';
  end if;

  select * into v_order from public.bookings where id = p_order_id for update;
  if not found then
    raise exception 'Booking not found';
  end if;

  if v_order.traveler_id <> auth.uid() then
    raise exception 'Only the traveler can complete and rate this booking';
  end if;

  update public.bookings
  set status = 'completed', rating_given = p_score, updated_at = now()
  where id = p_order_id
  returning * into v_order;

  if v_order.guide_id is not null then
    select * into v_guide from public.guides where id = v_order.guide_id for update;
    if found then
      v_new_count := coalesce(v_guide.review_count, 0) + 1;
      v_new_rating := round(((coalesce(v_guide.rating, 5.0) * coalesce(v_guide.review_count, 0)) + p_score)::numeric / v_new_count, 1);
      v_new_status := case when v_new_rating < 4.0 then 'suspended_low_rating' else 'active' end;

      update public.guides
      set rating = v_new_rating, review_count = v_new_count, status = v_new_status
      where id = v_guide.id
      returning * into v_guide;

      if v_guide.user_id is not null then
        insert into public.wallet_transactions (user_id, type, amount, description)
        values (
          v_guide.user_id,
          'escrow_release',
          v_order.total_amount,
          '订单结算入账：' || v_order.city || ' (' || v_order.days || '天)'
        );
      end if;
    end if;
  end if;

  return jsonb_build_object(
    'order', to_jsonb(v_order),
    'guide', case when v_guide.id is not null then to_jsonb(v_guide) else null end
  );
end;
$$;
