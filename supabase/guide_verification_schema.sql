-- ============================================================================
-- 带玩 (TripPal) - 地陪实名资质审核 + 私有证件存储桶 + 管理员审批 RPC
-- 请在 Supabase 控制台 -> SQL Editor 中粘贴并点击 Run 执行（幂等安全，可重复运行）
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1) 允许 profiles.role 支持 'admin' 管理员角色
do $$
declare
  c_name text;
begin
  select conname into c_name
  from pg_constraint
  where conrelid = 'public.profiles'::regclass
    and contype = 'c'
    and pg_get_constraintdef(oid) like '%role%';
  if c_name is not null then
    execute format('alter table public.profiles drop constraint %I', c_name);
  end if;
exception
  when undefined_table then null;
end $$;

alter table public.profiles
  add constraint profiles_role_check check (role in ('traveler', 'guide', 'admin'));

-- 2) 创建地陪人工审核申请表 (public.guide_applications)
create table if not exists public.guide_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  applicant_email text,
  full_name text not null,
  city text not null default '奥克兰',
  country text not null default '新西兰',
  daily_rate integer not null default 150,
  has_car boolean not null default false,
  vehicle_model text default '公共交通/徒步向导',
  languages text[] not null default array['中文', '英语'],
  tags text[] not null default array['资深吃货'],
  bio text not null default '',
  -- 官方身份证明
  id_doc_type text not null default 'passport',
  id_number text not null,
  residency_status text not null default '海外留学生',
  id_doc_path text not null,
  -- 对应语言资质证明 (JSON 数组: [{ language, cert_type, file_path, file_name }])
  language_certs jsonb not null default '[]'::jsonb,
  -- 真人验证
  liveness_pose text not null,
  liveness_selfie_path text not null,
  -- 收款银行卡脱敏摘要
  bank_name text,
  bank_card_holder text,
  bank_card_last4 text,
  -- 审核状态机: pending_review | approved | rejected
  status text not null default 'pending_review'
    check (status in ('pending_review', 'approved', 'rejected')),
  reviewer_id uuid references auth.users(id),
  review_note text,
  issued_guide_code text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_guide_apps_status on public.guide_applications(status);
create index if not exists idx_guide_apps_user_id on public.guide_applications(user_id);

-- 3) 开启 RLS：仅申请人本人和管理员可查看申请记录
alter table public.guide_applications enable row level security;

drop policy if exists "guide_apps_select_own_or_admin" on public.guide_applications;
create policy "guide_apps_select_own_or_admin"
  on public.guide_applications for select
  using (
    auth.uid() = user_id
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'admin'
    )
  );

drop policy if exists "guide_apps_insert_own" on public.guide_applications;
create policy "guide_apps_insert_own"
  on public.guide_applications for insert
  with check (auth.uid() = user_id);

drop policy if exists "guide_apps_update_admin" on public.guide_applications;
create policy "guide_apps_update_admin"
  on public.guide_applications for update
  using (
    exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'admin'
    )
  );

-- 4) 创建私有证件存储桶 guide-verifications (public = false，严禁公开直链访问)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'guide-verifications',
  'guide-verifications',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do nothing;

-- 仅允许登录用户上传至自己 uid 命名的子目录
drop policy if exists "kyc_storage_upload_own" on storage.objects;
create policy "kyc_storage_upload_own"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'guide-verifications'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- 仅允许本人或管理员通过 Signed URL 读取证件照片
drop policy if exists "kyc_storage_read_own_or_admin" on storage.objects;
create policy "kyc_storage_read_own_or_admin"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'guide-verifications'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or exists (
        select 1 from public.profiles p
        where p.id = auth.uid() and p.role = 'admin'
      )
    )
  );

-- 5) 管理员一键审批 RPC 函数（原子化更新申请状态、颁发唯一地陪编号并上架 guides 表）
create or replace function public.review_guide_application(
  p_application_id uuid,
  p_decision text,
  p_review_note text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_is_admin boolean;
  v_app public.guide_applications%rowtype;
  v_guide_code text;
  v_new_guide_id uuid;
begin
  select exists(
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  ) into v_is_admin;

  if not v_is_admin then
    raise exception 'Permission denied: admin role required';
  end if;

  if p_decision not in ('approved', 'rejected') then
    raise exception 'Invalid decision: must be approved or rejected';
  end if;

  select * into v_app
  from public.guide_applications
  where id = p_application_id
  for update;

  if not found then
    raise exception 'Application not found';
  end if;

  if p_decision = 'approved' then
    v_guide_code := 'GD-2026-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 4));

    insert into public.guides (
      user_id, guide_code, full_name, city, country,
      daily_rate, has_car, vehicle_model, languages, tags,
      tagline, bio, id_number, residency_status, is_verified, status
    )
    values (
      v_app.user_id,
      v_guide_code,
      v_app.full_name,
      v_app.city,
      v_app.country,
      v_app.daily_rate,
      v_app.has_car,
      v_app.vehicle_model,
      v_app.languages,
      v_app.tags,
      '官方人工审核认证地陪 · ' || v_app.city,
      v_app.bio,
      v_app.id_number,
      v_app.residency_status,
      true,
      'active'
    )
    returning id into v_new_guide_id;

    update public.profiles
    set
      role = 'guide',
      guide_code = v_guide_code,
      linked_guide_id = v_new_guide_id,
      city = v_app.city,
      bio = v_app.bio,
      id_number = v_app.id_number,
      residency_status = v_app.residency_status,
      updated_at = now()
    where id = v_app.user_id;

    update public.guide_applications
    set
      status = 'approved',
      reviewer_id = auth.uid(),
      review_note = coalesce(p_review_note, ''),
      issued_guide_code = v_guide_code,
      reviewed_at = now(),
      updated_at = now()
    where id = p_application_id;

    return jsonb_build_object(
      'status', 'approved',
      'guide_code', v_guide_code,
      'guide_id', v_new_guide_id
    );
  else
    update public.guide_applications
    set
      status = 'rejected',
      reviewer_id = auth.uid(),
      review_note = coalesce(p_review_note, ''),
      reviewed_at = now(),
      updated_at = now()
    where id = p_application_id;

    return jsonb_build_object(
      'status', 'rejected',
      'review_note', coalesce(p_review_note, '')
    );
  end if;
end;
$$;

-- ============================================================================
-- 【重要】把您自己的注册账号设为平台管理员（替换下方邮箱后单独执行一次即可）：
-- update public.profiles set role = 'admin' where email = '你的管理员邮箱@example.com';
-- ============================================================================
