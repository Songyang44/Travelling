/**
 * ============================================================================
 * 带玩 (TripPal) - 清除全部虚假模拟数据并切换至真实 Supabase 云端数据补丁
 * 文件名：patch-real-data.js
 * ----------------------------------------------------------------------------
 * 本脚本将自动完成以下生产级改造（原文件自动备份至 .patch-backup/real-data/）：
 *   1. 生成 supabase/production_schema.sql（真实业务全套建表 + RLS + 评分结算 RPC）
 *   2. 升级 src/services/apiService.js 为 100% 真实 Supabase CRUD（无任何编造地陪/订单/帖子/悬赏）
 *   3. 升级 src/services/verificationService.js（删除虚假待审记录“田中美绪”，纯云端读写）
 *   4. 扫描清空 src/data/ 及服务层中的虚假用户、虚假地陪、虚假订单、虚假聊天记录与自动假回复
 *   5. 清理 AuthModal.jsx 中的演示账号默认填充与一键演示按钮
 *   6. 收紧 App.jsx 中管理员「审核工作台」按钮权限（仅真实 role === 'admin' 可见）
 *   7. 补充三语空状态文案，让空表冷启动时页面依然美观、可引导真实用户发布首条内容
 *   8. 为「成为地陪」入口增加强制登录校验（未登录时提示并自动弹出登录/注册弹窗）
 *   9. 深度补全 AuthModal / ForumView / BountiesView / WikiView 遗漏的多语言切换与空搜索态
 *
 * 运行步骤：
 *   1. 在项目根目录新建 patch-real-data.js，粘贴本代码并保存 (Ctrl + S)
 *   2. 终端执行：node patch-real-data.js
 *   3. 在 Supabase 控制台 SQL Editor 中执行新生成的 supabase/production_schema.sql
 * ============================================================================
 */

import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';

const ROOT = process.cwd();
const BACKUP_DIR = path.join(ROOT, '.patch-backup', 'real-data');

/**
 * 首次运行前从 .patch-backup/real-data/ 恢复原始干净文件，避免重复打补丁叠加错误
 */
function restoreFromBackupIfPresent() {
  if (!fs.existsSync(BACKUP_DIR)) return;
  console.log('  [恢复] 检测到首次备份，先还原为补丁前干净状态...');
  const stack = [BACKUP_DIR];
  while (stack.length > 0) {
    const current = stack.pop();
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const fullBackup = path.join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(fullBackup);
      } else {
        const rel = path.relative(BACKUP_DIR, fullBackup);
        const target = path.join(ROOT, rel);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.copyFileSync(fullBackup, target);
      }
    }
  }
}

/**
 * 备份被修改的原文件（仅保留首次原始快照，防止重跑时覆盖干净备份）
 */
function backupFile(relPath) {
  const srcPath = path.join(ROOT, relPath);
  if (!fs.existsSync(srcPath)) return;
  const destPath = path.join(BACKUP_DIR, relPath);
  if (fs.existsSync(destPath)) return;
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  fs.copyFileSync(srcPath, destPath);
}

/**
 * 安全写入文件
 */
function writeFileSafe(relPath, content) {
  backupFile(relPath);
  const fullPath = path.join(ROOT, relPath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, content, 'utf8');
  console.log('  [更新] ' + relPath);
}

/**
 * 递归查找 src 目录下的目标文件
 */
function findFileInSrc(fileName) {
  const srcDir = path.join(ROOT, 'src');
  if (!fs.existsSync(srcDir)) return null;
  const stack = [srcDir];
  while (stack.length > 0) {
    const current = stack.pop();
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) stack.push(full);
      else if (entry.name === fileName) {
        return path.relative(ROOT, full).replace(/\\/g, '/');
      }
    }
  }
  return null;
}

/**
 * 递归列出指定目录下全部 .js / .jsx 文件
 */
function listJsFiles(dirRel) {
  const startDir = path.join(ROOT, dirRel);
  if (!fs.existsSync(startDir)) return [];
  const results = [];
  const stack = [startDir];
  while (stack.length > 0) {
    const current = stack.pop();
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) stack.push(full);
      else if (/\.(jsx?|tsx?)$/.test(entry.name)) {
        results.push(path.relative(ROOT, full).replace(/\\/g, '/'));
      }
    }
  }
  return results;
}

/**
 * 词法安全的括号配对查找器（正确跳过单双引号、模板字符串与注释）
 */
function findMatchingBracket(code, openIdx, openChar, closeChar) {
  let depth = 0;
  let inSingle = false;
  let inDouble = false;
  let inTemplate = false;
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = openIdx; i < code.length; i++) {
    const ch = code[i];
    const next = code[i + 1];

    if (inLineComment) {
      if (ch === '\n') inLineComment = false;
      continue;
    }
    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i++;
      }
      continue;
    }
    if (inSingle) {
      if (ch === '\\') { i++; continue; }
      if (ch === "'") inSingle = false;
      continue;
    }
    if (inDouble) {
      if (ch === '\\') { i++; continue; }
      if (ch === '"') inDouble = false;
      continue;
    }
    if (inTemplate) {
      if (ch === '\\') { i++; continue; }
      if (ch === '`') inTemplate = false;
      continue;
    }

    if (ch === '/' && next === '/') { inLineComment = true; i++; continue; }
    if (ch === '/' && next === '*') { inBlockComment = true; i++; continue; }
    if (ch === "'") { inSingle = true; continue; }
    if (ch === '"') { inDouble = true; continue; }
    if (ch === '`') { inTemplate = true; continue; }

    if (ch === openChar) depth++;
    else if (ch === closeChar) {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/**
 * 将指定名称的数组属性或变量定义安全清空为 []（例如 guides: [...] -> guides: []）
 */
function clearNamedContainer(code, names, openChar, closeChar, emptyLiteral) {
  let next = code;
  for (const name of names) {
    const pattern = new RegExp(
      '((?:(?:export\\s+)?(?:const|let|var)\\s+)?\\b' +
        name +
        '\\b\\s*(?:=|:)\\s*)\\' +
        openChar,
      'g'
    );

    let searchStart = 0;
    while (true) {
      pattern.lastIndex = searchStart;
      const match = pattern.exec(next);
      if (!match) break;

      const openIdx = match.index + match[0].length - 1;
      const closeIdx = findMatchingBracket(next, openIdx, openChar, closeChar);
      if (closeIdx === -1) break;

      next = next.slice(0, openIdx) + emptyLiteral + next.slice(closeIdx + 1);
      searchStart = openIdx + emptyLiteral.length;
    }
  }
  return next;
}

/**
 * 词法安全地移除包含假自动回复的 setTimeout(...)，绝不跨函数误吞正常代码
 */
function removeFakeAutoReplyTimeouts(code) {
  let next = code;
  let searchPos = 0;
  const keywordRe = /收到！|模拟地陪|自动回复|档期空闲/;

  while (true) {
    const idx = next.indexOf('setTimeout(', searchPos);
    if (idx === -1) break;
    const openParen = idx + 'setTimeout'.length;
    const closeParen = findMatchingBracket(next, openParen, '(', ')');
    if (closeParen === -1) break;

    let endIdx = closeParen + 1;
    if (next[endIdx] === ';') endIdx++;

    const snippet = next.slice(idx, endIdx);
    if (keywordRe.test(snippet)) {
      const replacement = '/* 已移除模拟自动回复：仅使用真实双人实时消息 */';
      next = next.slice(0, idx) + replacement + next.slice(endIdx);
      searchPos = idx + replacement.length;
    } else {
      searchPos = endIdx;
    }
  }
  return next;
}

/**
 * 词法安全地移除包含指定关键词的单个 <button>...</button> 标签（绝不误删周围 JSX）
 */
function removeJsxButtonsMatching(code, regex) {
  let next = code;
  let searchPos = 0;

  while (true) {
    const startIdx = next.indexOf('<button', searchPos);
    if (startIdx === -1) break;
    const closeTag = '</button>';
    const endIdx = next.indexOf(closeTag, startIdx);
    if (endIdx === -1) break;

    const fullEnd = endIdx + closeTag.length;
    const block = next.slice(startIdx, fullEnd);
    if (regex.test(block)) {
      next = next.slice(0, startIdx) + next.slice(fullEnd);
      searchPos = startIdx;
    } else {
      searchPos = fullEnd;
    }
  }
  return next;
}

// ============================================================================
// 1. 生成生产级真实业务建表 SQL (supabase/production_schema.sql)
// ============================================================================
function createProductionSql() {
  const sql = `-- ============================================================================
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
`;
  writeFileSafe('supabase/production_schema.sql', sql);
}

// ============================================================================
// 2. 升级 src/services/verificationService.js（移除虚假待审申请人，纯云端读写）
// ============================================================================
function upgradeVerificationServiceRealOnly() {
  const code = `import { supabase, isSupabaseConfigured } from '../config/supabase';

const BUCKET_NAME = 'guide-verifications';
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB

export function validateUploadFile(file, allowPdf = false) {
  if (!file) return { ok: false, error: '未选择文件' };
  if (file.size > MAX_FILE_SIZE) {
    return { ok: false, error: '文件大小不能超过 5MB' };
  }
  const allowed = allowPdf
    ? ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
    : ['image/jpeg', 'image/png', 'image/webp'];
  if (!allowed.includes(file.type)) {
    return {
      ok: false,
      error: allowPdf ? '仅支持 JPG / PNG / WebP 或 PDF 格式' : '仅支持 JPG / PNG / WebP 图片格式'
    };
  }
  return { ok: true };
}

export function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('文件读取失败'));
    reader.readAsDataURL(file);
  });
}

/**
 * 上传审核材料到 Supabase 私有 Storage 桶 (guide-verifications)
 */
export async function uploadVerificationFile(fileOrBlob, userId, category, extHint = 'jpg') {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('云端存储服务尚未连接，请先配置 Supabase 环境变量');
  }
  const { data: authData } = await supabase.auth.getUser();
  const authUid = authData?.user?.id || userId;
  if (!authUid) {
    throw new Error('请先登录后再上传认证材料');
  }

  const fileName =
    (fileOrBlob && fileOrBlob.name) ||
    category + '_' + Date.now() + '.' + extHint;
  const cleanName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storagePath = authUid + '/' + category + '/' + Date.now() + '_' + cleanName;

  const { error } = await supabase.storage
    .from(BUCKET_NAME)
    .upload(storagePath, fileOrBlob, { upsert: true });

  if (error) {
    throw new Error('证件加密上传失败：' + error.message);
  }
  return { path: storagePath, fileName: cleanName };
}

/**
 * 将私有 Storage 路径转换为 10 分钟有效的安全签名预览 URL
 */
export async function getSignedVerificationUrl(filePath) {
  if (!filePath) return '';
  if (filePath.startsWith('data:') || filePath.startsWith('http://') || filePath.startsWith('https://')) {
    return filePath;
  }
  if (!isSupabaseConfigured || !supabase) return '';
  const { data, error } = await supabase.storage
    .from(BUCKET_NAME)
    .createSignedUrl(filePath, 600);
  if (error || !data?.signedUrl) return '';
  return data.signedUrl;
}

/**
 * 提交真实地陪人工审核申请至 public.guide_applications
 */
export async function submitGuideApplication(payload) {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase 云端数据库未连接，无法提交审核申请');
  }
  const { data: authData } = await supabase.auth.getUser();
  const authUser = authData?.user;
  if (!authUser) {
    throw new Error('请先登录您的账号后再提交地陪申请');
  }

  const insertRow = {
    user_id: authUser.id,
    applicant_email: authUser.email || payload.applicant_email || '',
    full_name: payload.full_name,
    city: payload.city,
    country: payload.country,
    daily_rate: Number(payload.daily_rate) || 150,
    has_car: Boolean(payload.has_car),
    vehicle_model: payload.vehicle_model,
    languages: payload.languages,
    tags: payload.tags,
    bio: payload.bio,
    id_doc_type: payload.id_doc_type,
    id_number: payload.id_number,
    residency_status: payload.residency_status,
    id_doc_path: payload.id_doc_path,
    language_certs: payload.language_certs,
    liveness_pose: payload.liveness_pose,
    liveness_selfie_path: payload.liveness_selfie_path,
    bank_name: payload.bank_name,
    bank_card_holder: payload.bank_card_holder,
    bank_card_last4: payload.bank_card_last4,
    status: 'pending_review'
  };

  const { data, error } = await supabase
    .from('guide_applications')
    .insert([insertRow])
    .select()
    .single();

  if (error) {
    throw new Error('提交审核失败：' + error.message);
  }
  return { application: data, source: 'supabase' };
}

/**
 * 获取当前登录用户最近一次真实申请记录
 */
export async function fetchMyLatestApplication(userId) {
  if (!isSupabaseConfigured || !supabase || !userId) return null;
  try {
    const { data, error } = await supabase
      .from('guide_applications')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(1);
    if (error || !data || data.length === 0) return null;
    return data[0];
  } catch {
    return null;
  }
}

/**
 * 管理员拉取真实待审核与历史申请队列（无任何虚假样本）
 */
export async function fetchAllApplicationsForAdmin() {
  if (!isSupabaseConfigured || !supabase) return [];
  try {
    const { data, error } = await supabase
      .from('guide_applications')
      .select('*')
      .order('created_at', { ascending: false });
    if (error || !Array.isArray(data)) return [];

    return Promise.all(
      data.map(async (row) => {
        const idDocUrl = await getSignedVerificationUrl(row.id_doc_path);
        const selfieUrl = await getSignedVerificationUrl(row.liveness_selfie_path);
        const certs = await Promise.all(
          (row.language_certs || []).map(async (c) => ({
            ...c,
            signed_url: await getSignedVerificationUrl(c.file_path)
          }))
        );
        return {
          ...row,
          id_doc_url: idDocUrl,
          liveness_selfie_url: selfieUrl,
          language_certs_signed: certs
        };
      })
    );
  } catch {
    return [];
  }
}

/**
 * 管理员执行真实数据库 RPC 审批（通过后自动颁发唯一编号并上架 guides 表）
 */
export async function reviewGuideApplication({ application, decision, reviewNote }) {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase 未连接，无法执行审批操作');
  }
  const { data, error } = await supabase.rpc('review_guide_application', {
    p_application_id: application.id,
    p_decision: decision,
    p_review_note: reviewNote || ''
  });
  if (error) {
    throw new Error(error.message || '审批失败，请确认当前账号拥有管理员权限');
  }

  let createdGuide = null;
  if (decision === 'approved' && data?.guide_id) {
    const { data: gRow } = await supabase
      .from('guides')
      .select('*')
      .eq('id', data.guide_id)
      .single();
    if (gRow) createdGuide = gRow;
  }

  return {
    decision,
    guideCode: data?.guide_code || null,
    guideId: data?.guide_id || null,
    createdGuide,
    reviewNote: reviewNote || ''
  };
}
`;
  writeFileSafe('src/services/verificationService.js', code);
}

// ============================================================================
// 3. 升级 src/services/apiService.js（100% 真实 Supabase 读写，保留官方百科客观数据）
// ============================================================================
function upgradeApiServiceRealOnly() {
  const code = `import { supabase, isSupabaseConfigured, supabaseConfig } from '../config/supabase';

// 官方全球目的地百科（客观旅行参考资料，保留作为常驻知识库）
export const OFFICIAL_DESTINATIONS = [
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
];

// 兼容旧导入：所有业务集合清空为空数组，仅保留官方百科
export const INITIAL_DB = {
  guides: [],
  bounties: [],
  posts: [],
  bookings: [],
  destinations: OFFICIAL_DESTINATIONS
};

export { supabaseConfig };

function formatRelativeDate(iso) {
  if (!iso) return '刚刚';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString();
}

export const apiService = {
  // 1. 获取全部已通过审核的真实地陪
  async fetchGuides() {
    if (!isSupabaseConfigured || !supabase) return [];
    try {
      const { data, error } = await supabase
        .from('guides')
        .select('*')
        .order('rating', { ascending: false });
      if (error || !Array.isArray(data)) return [];
      return data.map((g) => ({
        ...g,
        rating: Number(g.rating ?? 5.0),
        review_count: Number(g.review_count ?? 0),
        daily_rate: Number(g.daily_rate ?? 150),
        languages: Array.isArray(g.languages) ? g.languages : ['中文'],
        tags: Array.isArray(g.tags) ? g.tags : []
      }));
    } catch {
      return [];
    }
  },

  // 2. 创建真实地陪记录
  async createGuide(payload) {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error('Supabase 未连接，无法创建地陪资料');
    }
    const { data: authData } = await supabase.auth.getUser();
    const uid = authData?.user?.id || payload.user_id || null;
    const { data, error } = await supabase
      .from('guides')
      .insert([{ ...payload, user_id: uid }])
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  },

  // 3. 更新真实地陪名片资料
  async updateGuide(guideId, updates) {
    if (!isSupabaseConfigured || !supabase || !guideId) return null;
    const { data, error } = await supabase
      .from('guides')
      .update(updates)
      .eq('id', guideId)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  },

  // 4. 获取当前登录用户的真实托管订单
  async fetchBookings(userId) {
    if (!isSupabaseConfigured || !supabase) return [];
    try {
      let uid = userId;
      if (!uid) {
        const { data: authData } = await supabase.auth.getUser();
        uid = authData?.user?.id;
      }
      if (!uid) return [];
      const { data, error } = await supabase
        .from('bookings')
        .select('*')
        .or('traveler_id.eq.' + uid + ',guide_user_id.eq.' + uid)
        .order('created_at', { ascending: false });
      if (error || !Array.isArray(data)) return [];
      return data;
    } catch {
      return [];
    }
  },

  // 5. 创建真实资金托管订单
  async createBooking(bookingPayload) {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error('请先连接 Supabase 云端数据库');
    }
    const { data: authData } = await supabase.auth.getUser();
    const authUser = authData?.user;
    if (!authUser) {
      throw new Error('请先登录后再预约地陪');
    }

    const row = {
      traveler_id: authUser.id,
      traveler_name: bookingPayload.traveler_name || authUser.user_metadata?.name || authUser.email,
      guide_id: bookingPayload.guide_id || null,
      guide_user_id: bookingPayload.guide_user_id || null,
      guide_name: bookingPayload.guide_name,
      city: bookingPayload.city,
      start_date: bookingPayload.start_date,
      days: Number(bookingPayload.days) || 1,
      total_amount: Number(bookingPayload.total_amount) || 0,
      notes: bookingPayload.notes || '',
      status: 'escrow_held'
    };

    const { data, error } = await supabase
      .from('bookings')
      .insert([row])
      .select()
      .single();
    if (error) throw new Error('下单失败：' + error.message);
    return data;
  },

  // 6. 地陪签到开始服务
  async startBookingService(orderId) {
    if (!isSupabaseConfigured || !supabase || !orderId) return null;
    const { data, error } = await supabase
      .from('bookings')
      .update({ status: 'in_progress', updated_at: new Date().toISOString() })
      .eq('id', orderId)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  },

  // 7. 旅客确认完成并评分（自动通过数据库 RPC 重算地陪评分）
  async completeAndRateBooking(orderId, guideId, score) {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error('Supabase 未连接，无法完成订单结算');
    }
    const { data, error } = await supabase.rpc('complete_and_rate_booking', {
      p_order_id: orderId,
      p_score: Number(score)
    });
    if (error) throw new Error('结算评分失败：' + error.message);
    return {
      order: data?.order || null,
      guide: data?.guide || null
    };
  },

  // 8. 获取全部真实游客悬赏（含关联报价）
  async fetchBounties() {
    if (!isSupabaseConfigured || !supabase) return [];
    try {
      const { data, error } = await supabase
        .from('bounties')
        .select('*, bids:bounty_bids(*)')
        .order('created_at', { ascending: false });
      if (error || !Array.isArray(data)) return [];
      return data.map((b) => ({
        ...b,
        budget: Number(b.budget || 0),
        bids: Array.isArray(b.bids) ? b.bids : []
      }));
    } catch {
      return [];
    }
  },

  // 9. 发布真实游客悬赏
  async createBounty(bountyPayload) {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error('Supabase 未连接，无法发布悬赏');
    }
    const { data: authData } = await supabase.auth.getUser();
    const authUser = authData?.user;
    if (!authUser) throw new Error('请先登录后再发布行程悬赏');

    const row = {
      traveler_id: authUser.id,
      traveler_name: bountyPayload.traveler_name || authUser.user_metadata?.name || authUser.email,
      title: bountyPayload.title,
      city: bountyPayload.city,
      travel_dates: bountyPayload.travel_dates,
      budget: Number(bountyPayload.budget) || 0,
      requirements: bountyPayload.requirements || '',
      description: bountyPayload.description,
      status: 'open'
    };

    const { data, error } = await supabase
      .from('bounties')
      .insert([row])
      .select()
      .single();
    if (error) throw new Error('发布悬赏失败：' + error.message);
    return { ...data, bids: [] };
  },

  // 10. 地陪参与真实悬赏报价
  async submitBountyBid(bountyId, bidPayload) {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error('Supabase 未连接，无法提交报价');
    }
    const { data: authData } = await supabase.auth.getUser();
    const authUser = authData?.user;
    if (!authUser) throw new Error('请先登录后再参与抢单报价');

    const row = {
      bounty_id: bountyId,
      guide_id: bidPayload.guide_id || null,
      guide_user_id: authUser.id,
      guide_name: bidPayload.guide_name || authUser.user_metadata?.name || authUser.email,
      guide_rating: Number(bidPayload.guide_rating ?? 5.0),
      proposed_price: Number(bidPayload.proposed_price) || 0,
      pitch: bidPayload.pitch
    };

    const { data, error } = await supabase
      .from('bounty_bids')
      .insert([row])
      .select()
      .single();
    if (error) throw new Error('提交报价失败：' + error.message);
    return data;
  },

  // 11. 获取全部真实社区攻略帖子与评论
  async fetchPosts() {
    if (!isSupabaseConfigured || !supabase) return [];
    try {
      const { data, error } = await supabase
        .from('forum_posts')
        .select('*, comments:post_comments(*)')
        .order('created_at', { ascending: false });
      if (error || !Array.isArray(data)) return [];
      return data.map((p) => ({
        ...p,
        likes_count: Number(p.likes_count || 0),
        liked_by_me: false,
        created_at: formatRelativeDate(p.created_at),
        comments: Array.isArray(p.comments) ? p.comments : []
      }));
    } catch {
      return [];
    }
  },

  // 12. 发布真实社区动态
  async createPost(postPayload) {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error('Supabase 未连接，无法发布攻略');
    }
    const { data: authData } = await supabase.auth.getUser();
    const authUser = authData?.user;
    if (!authUser) throw new Error('请先登录后再发布社区攻略');

    const row = {
      author_id: authUser.id,
      author_name: postPayload.author_name || authUser.user_metadata?.name || authUser.email,
      author_avatar: postPayload.author_avatar || authUser.user_metadata?.avatar_url || '',
      author_role: postPayload.author_role || 'traveler',
      linked_guide_id: postPayload.linked_guide_id || null,
      city: postPayload.city || '奥克兰',
      category: postPayload.category || '私藏路线',
      title: postPayload.title,
      content: postPayload.content,
      image_url: postPayload.image_url || '',
      likes_count: 0
    };

    const { data, error } = await supabase
      .from('forum_posts')
      .insert([row])
      .select()
      .single();
    if (error) throw new Error('发布帖子失败：' + error.message);
    return {
      ...data,
      liked_by_me: false,
      created_at: '刚刚',
      comments: []
    };
  },

  // 13. 更新帖子点赞数
  async togglePostLike(postId, nextCount) {
    if (!isSupabaseConfigured || !supabase || !postId) return;
    try {
      await supabase
        .from('forum_posts')
        .update({ likes_count: Math.max(0, Number(nextCount) || 0) })
        .eq('id', postId);
    } catch {
      // ignore non-critical like sync error
    }
  },

  // 14. 发表真实社区评论
  async addPostComment(postId, commentPayload) {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error('Supabase 未连接，无法发表评论');
    }
    const { data: authData } = await supabase.auth.getUser();
    const authUser = authData?.user;
    if (!authUser) throw new Error('请先登录后再发表评论');

    const row = {
      post_id: postId,
      user_id: authUser.id,
      user_name: commentPayload.user_name || authUser.user_metadata?.name || authUser.email,
      content: commentPayload.content
    };

    const { data, error } = await supabase
      .from('post_comments')
      .insert([row])
      .select()
      .single();
    if (error) throw new Error('评论发布失败：' + error.message);
    return data;
  },

  // 15. 获取官方目的地百科（客观城市资料）
  async fetchDestinations() {
    return [...OFFICIAL_DESTINATIONS];
  },

  // 16. 获取真实钱包流水
  async fetchWalletTransactions(userId) {
    if (!isSupabaseConfigured || !supabase || !userId) return [];
    try {
      const { data, error } = await supabase
        .from('wallet_transactions')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });
      if (error || !Array.isArray(data)) return [];
      return data;
    } catch {
      return [];
    }
  },

  // 17. 创建提现流水
  async createWithdrawal(userId, amount, payoutMethod) {
    if (!isSupabaseConfigured || !supabase || !userId) {
      throw new Error('Supabase 未连接，无法发起提现');
    }
    const { data, error } = await supabase
      .from('wallet_transactions')
      .insert([
        {
          user_id: userId,
          type: 'withdrawal',
          amount: -Math.abs(Number(amount) || 0),
          description: '提现至银行卡：' + (payoutMethod || '默认收款卡'),
          status: 'completed'
        }
      ])
      .select()
      .single();
    if (error) throw new Error('提现申请失败：' + error.message);
    return data;
  }
};

export default apiService;
`;
  writeFileSafe('src/services/apiService.js', code);
}

// ============================================================================
// 4. 扫描清空服务层、数据层与聊天 Hook 中残留的所有编造模拟数据与自动假回复
// ============================================================================
function purgeResidualMockData() {
  const candidateFiles = [
    ...listJsFiles('src/services'),
    ...listJsFiles('src/data'),
    ...listJsFiles('src/hooks')
  ];

  const arrayContainerNames = [
    'guides',
    'MOCK_GUIDES',
    'INITIAL_GUIDES',
    'bounties',
    'MOCK_BOUNTIES',
    'INITIAL_BOUNTIES',
    'posts',
    'MOCK_POSTS',
    'INITIAL_POSTS',
    'bookings',
    'orders',
    'MOCK_BOOKINGS',
    'MOCK_ORDERS',
    'INITIAL_BOOKINGS',
    'DEMO_USERS',
    'MOCK_USERS',
    'LOCAL_DEMO_ACCOUNTS',
    'INITIAL_TRANSACTIONS',
    'MOCK_TRANSACTIONS'
  ];

  const objectContainerNames = [
    'chatLogs',
    'chatHistories',
    'INITIAL_CHAT_LOGS',
    'DEMO_CHAT_LOGS',
    'MOCK_MESSAGES'
  ];

  for (const rel of candidateFiles) {
    if (
      rel.endsWith('apiService.js') ||
      rel.endsWith('verificationService.js')
    ) {
      continue;
    }

    const fullPath = path.join(ROOT, rel);
    let code = fs.readFileSync(fullPath, 'utf8');
    const orig = code;

    // 仅在文件包含明显虚构样本关键词时执行精准清空
    if (
      /陈默|林夏|Marcus|Sora|张伟|田中美绪|王女士|阿泽|travelcompanion\.demo|trippal\.demo|收到！|档期空闲|模拟地陪/.test(
        code
      )
    ) {
      code = clearNamedContainer(code, arrayContainerNames, '[', ']', '[]');
      code = clearNamedContainer(code, objectContainerNames, '{', '}', '{}');
      code = removeFakeAutoReplyTimeouts(code);
    }

    if (code !== orig) {
      writeFileSafe(rel, code);
    }
  }
}

// ============================================================================
// 5. 清理 AuthModal.jsx（移除演示账号预填与一键演示按钮 + 补全三语标签）
// ============================================================================
function cleanAuthModal() {
  const authRel = findFileInSrc('AuthModal.jsx');
  if (!authRel) return;

  let code = fs.readFileSync(path.join(ROOT, authRel), 'utf8');
  const orig = code;

  code = ensureTAndTdInFile(code, '../../i18n/LanguageContext');

  // 1) 清空演示账号的默认预填值
  code = code
    .replace(/useState\(\s*['"][^'"]*(?:travelcompanion|trippal)\.demo['"]\s*\)/g, "useState('')")
    .replace(/useState\(\s*['"]123456['"]\s*\)/g, "useState('')")
    .replace(/useState\(\s*['"]GD-2026-[^'"]*['"]\s*\)/g, "useState('')");

  // 2) 安全移除演示账号一键填充按钮
  code = removeJsxButtonsMatching(
    code,
    /authDemoFillTraveler|authDemoFillGuide|authDemoTravelerBtn|authDemoGuideBtn|填入演示游客|填入演示地陪|fillDemo/
  );

  // 3) 补全截图中遗漏的多语言标签与占位符
  code = code
    .replace(/placeholder="请输入邮箱账号"/g, "placeholder={t('authEmailAccountPlaceholder')}")
    .replace(/placeholder="traveler@travelcompanion\.demo"/g, "placeholder={t('authEmailAccountPlaceholder')}")
    .replace(/邮箱地址\s*(<span[^>]*>\*<\/span>)/g, "{t('authEmailAddrLabel')} $1")
    .replace(/登录密码\s*(<span[^>]*>\*<\/span>)/g, "{t('authLoginPwdLabel')} $1")
    .replace(/设置密码\s*(<span[^>]*>\*<\/span>)/g, "{t('authSetPwdLabel')} $1")
    .replace(/>\s*邮箱地址\s*\*\s*</g, ">{t('authEmailAddrLabel')} *<")
    .replace(/>\s*登录密码\s*\*\s*</g, ">{t('authLoginPwdLabel')} *<")
    .replace(/>\s*设置密码\s*\*\s*</g, ">{t('authSetPwdLabel')} *<")
    .replace(/>\s*忘记密码[?？]\s*</g, ">{t('authForgotPwd')}<")
    .replace(/>\s*Are you our employee\?\s*</g, ">{t('authEmployeeEntry')}<")
    .replace(/>\s*是我们的员工吗[?？]\s*</g, ">{t('authEmployeeEntry')}<");

  if (code !== orig) {
    writeFileSafe(authRel, code);
  }
}

// ============================================================================
// 6. 清理 App.jsx（自动识别真实用户变量名、清空假订单/假聊天、收紧管理员按钮权限与登录拦截）
// ============================================================================
function cleanAppJsx() {
  const appRel = findFileInSrc('App.jsx');
  if (!appRel) return;

  let code = fs.readFileSync(path.join(ROOT, appRel), 'utf8');
  const orig = code;

  // 1) 自动探测 App.jsx 中真实的用户状态变量名与登录弹窗控制函数名
  const userVar =
    (/\bcurrentUser\b/.test(code) && 'currentUser') ||
    (/\bauthUser\b/.test(code) && 'authUser') ||
    (/\buser\b/.test(code) && 'user') ||
    null;

  const authSetterMatch = code.match(
    /\b(setShowAuthModal|setAuthModalOpen|setIsAuthModalOpen|setShowLoginModal)\b/
  );
  const authSetter = authSetterMatch ? authSetterMatch[1] : null;
  const hasNotify = /\bnotify\s*\(/.test(code);

  // 2) 清空 App.jsx 中可能残留的本地假订单和假聊天记录
  code = code.replace(
    /useState\(\s*\[\s*\.\.\.INITIAL_DB\.bookings\s*\]\s*\)/g,
    'useState([])'
  );
  if (/陈默|林夏|档期空闲|收到！你提到的/.test(code)) {
    code = clearNamedContainer(code, ['chatLogs', 'chatHistories'], '{', '}', '{}');
    code = removeFakeAutoReplyTimeouts(code);
  }

  // 3) 严格收紧「审核工作台」入口权限：仅数据库中真实 role === 'admin' 可见
  const START_MARK = '{/* === TRIPPAL_KYC_ADMIN_START === */}';
  const END_MARK = '{/* === TRIPPAL_KYC_ADMIN_END === */}';
  if (code.includes(START_MARK) && code.includes(END_MARK) && userVar) {
    const startIdx = code.indexOf(START_MARK);
    const endIdx = code.indexOf(END_MARK) + END_MARK.length;
    const block = code.slice(startIdx, endIdx);
    const tightenedBlock = block.replace(
      /\{\(\([\s\S]*?\)\)\s*&&\s*\(/,
      `{(${userVar} && ${userVar}.role === 'admin') && (`
    );
    code = code.slice(0, startIdx) + tightenedBlock + code.slice(endIdx);
  }

  // 4) 为「成为地陪」所有入口注入强制登录拦截（未登录时提示并自动弹出登录弹窗）
  if (
    userVar &&
    authSetter &&
    code.includes('setShowBecomeGuideModal') &&
    !code.includes('handleOpenBecomeGuide')
  ) {
    // 先把所有触发回调替换为 handleOpenBecomeGuide
    code = code.replace(
      /\(\)\s*=>\s*setShowBecomeGuideModal\(\s*true\s*\)/g,
      'handleOpenBecomeGuide'
    );

    const guardFn =
      `\n  const handleOpenBecomeGuide = () => {\n` +
      `    if (!${userVar}) {\n` +
      (hasNotify ? `      notify(t('loginRequiredForGuide'), 'warning');\n` : '') +
      `      ${authSetter}(true);\n` +
      `      return;\n` +
      `    }\n` +
      `    setShowBecomeGuideModal(true);\n` +
      `  };`;

    code = code.replace(
      /(const\s*\[\s*showBecomeGuideModal\s*,\s*setShowBecomeGuideModal\s*\]\s*=\s*useState\([^)]*\);)/,
      `$1${guardFn}`
    );
  }

  // 5) 给 <GuideVerificationModal> 透传 onRequireLogin 回调，实现弹窗层双重兜底
  if (authSetter && code.includes('<GuideVerificationModal') && !code.includes('onRequireLogin=')) {
    code = code.replace(
      /<GuideVerificationModal\b/,
      `<GuideVerificationModal onRequireLogin={() => { setShowBecomeGuideModal(false); ${authSetter}(true); }}`
    );
  }

  if (code !== orig) {
    writeFileSafe(appRel, code);
  }
}

// ============================================================================
// 7. 为 GuideVerificationModal.jsx 增加未登录双重兜底拦截界面
// ============================================================================
function patchGuideVerificationLoginGate() {
  const modalRel = findFileInSrc('GuideVerificationModal.jsx');
  if (!modalRel) return;

  let code = fs.readFileSync(path.join(ROOT, modalRel), 'utf8');
  const orig = code;

  if (code.includes('kycLoginGateTitle')) return;

  // 1) 在 props 中接收 onRequireLogin
  code = code.replace(
    /export default function GuideVerificationModal\(\{\s*currentUser,\s*onClose,\s*onSubmitted,\s*onSubmit\s*\}\)/,
    'export default function GuideVerificationModal({ currentUser, onClose, onSubmitted, onSubmit, onRequireLogin })'
  );

  // 2) 未登录时隐藏顶部步骤条
  code = code.replace(
    /\{step <= 3 && !existingApp && \(/,
    '{currentUser && step <= 3 && !existingApp && ('
  );

  // 3) 未登录时在主体区域直接展示强制登录引导卡片
  const loginGateJsx = `{!currentUser ? (
            <div className="py-10 text-center space-y-4">
              <div className="w-16 h-16 rounded-2xl bg-teal-50 border border-teal-200 text-teal-600 flex items-center justify-center mx-auto">
                <Lock className="w-8 h-8" />
              </div>
              <h4 className="text-lg font-bold text-slate-900">{t('kycLoginGateTitle')}</h4>
              <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
                {t('kycLoginGateDesc')}
              </p>
              <button
                type="button"
                onClick={() => (typeof onRequireLogin === 'function' ? onRequireLogin() : onClose())}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-teal-500 to-sky-500 hover:from-teal-600 hover:to-sky-600 text-white text-xs font-semibold shadow-md transition"
              >
                {t('kycGoLoginBtn')}
              </button>
            </div>
          ) : checkingExisting ? (`;

  code = code.replace(/\{checkingExisting \? \(/, loginGateJsx);

  // 4) 未登录时隐藏底部上一步/下一步按钮
  code = code.replace(
    /\{!checkingExisting && \(!existingApp \|\| existingApp\.status === 'rejected'\) && step <= 3 && \(/,
    "{currentUser && !checkingExisting && (!existingApp || existingApp.status === 'rejected') && step <= 3 && ("
  );

  if (code !== orig) {
    writeFileSafe(modalRel, code);
  }
}

// ============================================================================
// 7.5 为 src/main.jsx 注入全局 ErrorBoundary（防止运行时异常静默白屏）
// ============================================================================
function addErrorBoundaryToMainJsx() {
  const mainRel = 'src/main.jsx';
  const mainFull = path.join(ROOT, mainRel);
  if (!fs.existsSync(mainFull)) return;

  let code = fs.readFileSync(mainFull, 'utf8');
  if (code.includes('GlobalErrorBoundary')) return;

  const boundaryClass = `
class GlobalErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }
  componentDidCatch(error, info) {
    console.error('[TripPal ErrorBoundary]', error, info);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: '32px', maxWidth: '640px', margin: '48px auto', fontFamily: 'sans-serif' }}>
          <h2 style={{ color: '#e11d48', marginBottom: '12px' }}>页面渲染遇到异常</h2>
          <pre style={{ background: '#fff1f2', padding: '16px', borderRadius: '12px', overflowX: 'auto', fontSize: '12px', color: '#881337' }}>
            {String(this.state.error && (this.state.error.stack || this.state.error.message || this.state.error))}
          </pre>
          <button
            onClick={() => window.location.reload()}
            style={{ marginTop: '16px', padding: '8px 16px', borderRadius: '8px', border: 'none', background: '#0d9488', color: '#fff', cursor: 'pointer' }}
          >
            刷新重试
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
`;

  const lastImp = [...code.matchAll(/^import\s.+?;?\s*$/gm)].pop();
  if (lastImp) {
    const pos = lastImp.index + lastImp[0].length;
    code = code.slice(0, pos) + '\n' + boundaryClass + code.slice(pos);
  } else {
    code = boundaryClass + code;
  }

  code = code.replace(/<App\s*\/>/, '<GlobalErrorBoundary><App /></GlobalErrorBoundary>');
  writeFileSafe(mainRel, code);
}

// ============================================================================
// 8. 为悬赏大厅与互动社区补充干净的空状态提示 + 合并三语词条 + 修复剩余漏译文案
// ============================================================================
function ensureTAndTdInFile(code, importPath) {
  let next = code;
  if (!next.includes('useTranslation')) {
    const stmt = `import { useTranslation } from '${importPath}';\n`;
    const lastImp = [...next.matchAll(/^import\s.+?;?\s*$/gm)].pop();
    if (lastImp) {
      const pos = lastImp.index + lastImp[0].length;
      next = next.slice(0, pos) + '\n' + stmt + next.slice(pos);
    } else {
      next = stmt + next;
    }
  }
  if (/const\s*\{([^}]*)\}\s*=\s*useTranslation\s*\(\s*\)/.test(next)) {
    next = next.replace(/const\s*\{([^}]*)\}\s*=\s*useTranslation\s*\(\s*\)/g, (m, inner) => {
      const parts = inner.split(',').map((s) => s.trim()).filter(Boolean);
      const hasT = parts.some((p) => p === 't' || p.startsWith('t:') || p.startsWith('t '));
      const hasTd = parts.some((p) => p === 'td' || p.startsWith('td:') || p.startsWith('td '));
      if (!hasT) parts.unshift('t');
      if (!hasTd) parts.push('td');
      return `const { ${parts.join(', ')} } = useTranslation()`;
    });
  } else {
    next = next.replace(
      /(export\s+default\s+function\s+[A-Za-z0-9_]+\s*\([^)]*\)\s*\{)/,
      '$1\n  const { t, td } = useTranslation();'
    );
  }
  return next;
}

function enrichDynamicDictInContext() {
  const ctxRel = 'src/i18n/LanguageContext.jsx';
  const ctxFull = path.join(ROOT, ctxRel);
  if (!fs.existsSync(ctxFull)) return;

  let code = fs.readFileSync(ctxFull, 'utf8');
  const orig = code;

  // 补充社区热门话题短词（日落 / 避坑）到 en 和 ja 动态词典中
  if (!code.includes("'日落': 'Sunset'")) {
    code = code.replace(
      /'私藏路线':\s*'Hidden Gems',/,
      "'私藏路线': 'Hidden Gems',\n    '日落': 'Sunset',\n    '避坑': 'Tips & Traps',"
    );
  }
  if (!code.includes("'日落': '夕日'")) {
    code = code.replace(
      /'私藏路线':\s*'穴場ルート',/,
      "'私藏路线': '穴場ルート',\n    '日落': '夕日',\n    '避坑': '注意点',"
    );
  }

  if (code !== orig) {
    writeFileSafe(ctxRel, code);
  }
}

async function addEmptyStateI18nAndViews() {
  const transPath = path.join(ROOT, 'src/i18n/translations.js');
  if (fs.existsSync(transPath)) {
    const mod = await import(pathToFileURL(transPath).href + '?v=' + Date.now());
    const current = mod.TRANSLATIONS || {};

    const EMPTY_KEYS = {
      zh: {
        emptyGuidesRealTitle: '暂无已通过审核的在线地陪',
        emptyGuidesRealDesc: '所有地陪均需通过官方人工实名与语言核验后上架，欢迎点击右上角申请成为首批认证地陪！',
        emptyBountiesTitle: '暂无游客行程悬赏',
        emptyBountiesDesc: '成为第一位发布定制行程需求的旅客，等待当地认证地陪为您规划报价吧！',
        emptyPostsTitle: '社区暂无攻略动态',
        emptyPostsDesc: '欢迎发布第一篇真实的旅途见闻、目的地避坑指南或本地私藏玩法！',
        loginRequiredForGuide: '请先登录或注册账号，再继续申请成为认证地陪',
        kycLoginGateTitle: '请先登录后再申请成为地陪',
        kycLoginGateDesc: '为了安全保存您的实名证件、语言资质与审核进度，请先登录或注册您的带玩 TripPal 账号。',
        kycGoLoginBtn: '立即前往登录 / 注册',
        // 补全截图遗漏词条
        authEmailAddrLabel: '邮箱地址',
        authEmailAccountPlaceholder: '请输入邮箱账号',
        authLoginPwdLabel: '登录密码',
        authSetPwdLabel: '设置密码',
        authForgotPwd: '忘记密码？',
        authEmployeeEntry: '是我们的员工吗？',
        forumSubtitleClickProfile: '点击作者或评论者名字可进入 TA 的主页并私聊',
        forumHotTopicsClickSearch: '热门旅行话题（点击快速搜索）',
        forumContentCardShortDesc: '认证地陪发布的本地攻略会自动挂载“预约带玩”入口，直接转化订单。',
        forumNoMatch: '没有找到包含“{query}”的社区帖子',
        bountyMatchCount: '匹配悬赏：{count} 条',
        bountyMatchPrefix: '匹配悬赏：',
        bountyMatchUnit: '条',
        bountyNoMatch: '未找到包含“{query}”的悬赏帖子',
        btnClearSearch: '清空搜索词',
        wikiOnlineCount: '{count} 位在线'
      },
      en: {
        emptyGuidesRealTitle: 'No Verified Local Guides Online Yet',
        emptyGuidesRealDesc: 'Every guide is manually verified for ID, language skills, and liveness. Apply now to become one of our founding verified guides!',
        emptyBountiesTitle: 'No Trip Bounties Posted Yet',
        emptyBountiesDesc: 'Be the first traveler to post a custom itinerary request and receive quotes from verified local guides.',
        emptyPostsTitle: 'No Community Stories Yet',
        emptyPostsDesc: 'Share the very first real travel story, local tips, or hidden gems with the TripPal community!',
        loginRequiredForGuide: 'Please sign in or create an account before applying to become a local guide.',
        kycLoginGateTitle: 'Sign In Required to Become a Guide',
        kycLoginGateDesc: 'To securely store your identity verification, language certificates, and review status, please sign in or register first.',
        kycGoLoginBtn: 'Sign In / Sign Up Now',
        // Missing keys from screenshots
        authEmailAddrLabel: 'Email Address',
        authEmailAccountPlaceholder: 'Enter your email address',
        authLoginPwdLabel: 'Password',
        authSetPwdLabel: 'Create Password',
        authForgotPwd: 'Forgot password?',
        authEmployeeEntry: 'Are you our employee?',
        forumSubtitleClickProfile: "Click any author or commenter's name to view their profile and chat live",
        forumHotTopicsClickSearch: 'Trending Travel Topics (Click to Search)',
        forumContentCardShortDesc: 'Local guides’ posts automatically include a "Book Guide" button to convert readers into bookings.',
        forumNoMatch: 'No community posts found matching "{query}"',
        bountyMatchCount: 'Matched Bounties: {count}',
        bountyMatchPrefix: 'Matched Bounties: ',
        bountyMatchUnit: '',
        bountyNoMatch: 'No trip bounties found matching "{query}"',
        btnClearSearch: 'Clear Search',
        wikiOnlineCount: '{count} online'
      },
      ja: {
        emptyGuidesRealTitle: '現在オンラインの認定ガイドはまだいません',
        emptyGuidesRealDesc: 'すべてのガイドは厳格な手動審査を通過して掲載されます。最初の認定ガイドとしてぜひご応募ください！',
        emptyBountiesTitle: 'まだ旅程リクエストはありません',
        emptyBountiesDesc: '最初のオーダーメイド旅程を投稿して、現地ガイドからの提案を待ちましょう！',
        emptyPostsTitle: 'コミュニティの投稿はまだありません',
        emptyPostsDesc: '最初のリアルな旅行記や現地の穴場情報をぜひシェアしてください！',
        loginRequiredForGuide: '認定ガイドへ申し込む前に、まずはログインまたは新規登録を行ってください。',
        kycLoginGateTitle: 'ガイド登録にはログインが必要です',
        kycLoginGateDesc: '身分証明や語学資格、審査状況を安全に紐づけるため、先に TripPal アカウントへログインまたは登録してください。',
        kycGoLoginBtn: '今すぐログイン / 新規登録',
        // Missing keys from screenshots
        authEmailAddrLabel: 'メールアドレス',
        authEmailAccountPlaceholder: 'メールアドレスを入力してください',
        authLoginPwdLabel: 'パスワード',
        authSetPwdLabel: 'パスワード設定',
        authForgotPwd: 'パスワードをお忘れですか？',
        authEmployeeEntry: 'スタッフの方はこちら',
        forumSubtitleClickProfile: '投稿者やコメント者の名前をクリックするとプロフィール閲覧・チャットができます',
        forumHotTopicsClickSearch: '人気の旅行トピック（クリックで検索）',
        forumContentCardShortDesc: '認定ガイドが投稿した現地攻略には「ガイドを予約」ボタンが自動表示され、予約につながります。',
        forumNoMatch: '「{query}」に一致するコミュニティ投稿は見つかりません',
        bountyMatchCount: '一致するリクエスト：{count} 件',
        bountyMatchPrefix: '一致するリクエスト：',
        bountyMatchUnit: '件',
        bountyNoMatch: '「{query}」に一致するリクエストは見つかりません',
        btnClearSearch: '検索をクリア',
        wikiOnlineCount: '{count} 名オンライン'
      }
    };

    const merged = {
      zh: { ...(current.zh || {}), ...EMPTY_KEYS.zh },
      en: { ...(current.en || {}), ...EMPTY_KEYS.en },
      ja: { ...(current.ja || {}), ...EMPTY_KEYS.ja }
    };

    writeFileSafe(
      'src/i18n/translations.js',
      '// 自动生成：带玩 TripPal 全站多语言词典 (zh / en / ja)\n' +
        'export const TRANSLATIONS = ' +
        JSON.stringify(merged, null, 2) +
        ';\n'
    );
  }

  enrichDynamicDictInContext();

  // 1) 修复 BountiesView.jsx（匹配悬赏统计、空态文案、清空搜索词）
  const bountiesRel = findFileInSrc('BountiesView.jsx');
  if (bountiesRel) {
    let code = fs.readFileSync(path.join(ROOT, bountiesRel), 'utf8');
    const orig = code;
    code = ensureTAndTdInFile(code, '../i18n/LanguageContext');
    code = code
      .replace(/匹配悬赏[：:]\s*\{([^{}]+)\}\s*条/g, "{t('bountyMatchCount', { count: $1 })}")
      .replace(/匹配悬赏[：:]/g, "{t('bountyMatchPrefix')}")
      .replace(/(<\/(?:strong|span)>\s*)条(\s*<)/g, "$1{t('bountyMatchUnit') ? ' ' + t('bountyMatchUnit') : ''}$2")
      .replace(
        /(?:未|没有)找到包含[“"]\{([^{}]+)\}[”"]的悬赏帖子/g,
        "{$1 && String($1).trim() ? t('bountyNoMatch', { query: $1 }) : t('emptyBountiesTitle')}"
      )
      .replace(/>\s*清空搜索词\s*</g, ">{t('btnClearSearch')}<");

    if (!code.includes('emptyBountiesTitle') && code.includes('bounties.map(')) {
      code = code.replace(
        /(\{bounties\.map\()/,
        `{bounties.length === 0 ? (
          <div className="col-span-full bg-white rounded-3xl p-12 text-center border border-teal-100">
            <p className="text-slate-700 font-bold text-base mb-1.5">{t('emptyBountiesTitle')}</p>
            <p className="text-xs text-slate-400 max-w-md mx-auto">{t('emptyBountiesDesc')}</p>
          </div>
        ) : null}
        $1`
      );
    }
    if (code !== orig) writeFileSafe(bountiesRel, code);
  }

  // 2) 修复 ForumView.jsx（副标题、热门话题标题与标签、侧栏简介、空搜索文案与清空按钮）
  const forumRel = findFileInSrc('ForumView.jsx');
  if (forumRel) {
    let code = fs.readFileSync(path.join(ROOT, forumRel), 'utf8');
    const orig = code;
    code = ensureTAndTdInFile(code, '../i18n/LanguageContext');
    code = code
      .replace(/>\s*点击作者或评论者名字可进入\s*TA\s*的主页并私聊\s*</g, ">{t('forumSubtitleClickProfile')}<")
      .replace(/>\s*热门旅行话题[（(]点击快速搜索[）)]\s*</g, ">{t('forumHotTopicsClickSearch')}<")
      .replace(
        />\s*认证地陪发布的本地攻略会自动挂载[“"]预约带玩[”"]入口，直接转化订单。\s*</g,
        ">{t('forumContentCardShortDesc')}<"
      )
      .replace(/>#\s*\{([A-Za-z0-9_]+)\}\s*</g, '># {td($1)}<')
      .replace(
        /(?:未|没有)找到包含[“"]\{([^{}]+)\}[”"]的社区帖子/g,
        "{$1 && String($1).trim() ? t('forumNoMatch', { query: $1 }) : t('emptyPostsTitle')}"
      )
      .replace(/>\s*清空搜索词\s*</g, ">{t('btnClearSearch')}<");

    if (!code.includes('emptyPostsTitle') && code.includes('posts.map(')) {
      code = code.replace(
        /(\{posts\.map\()/,
        `{posts.length === 0 ? (
          <div className="bg-white rounded-3xl p-12 text-center border border-teal-100">
            <p className="text-slate-700 font-bold text-base mb-1.5">{t('emptyPostsTitle')}</p>
            <p className="text-xs text-slate-400 max-w-md mx-auto">{t('emptyPostsDesc')}</p>
          </div>
        ) : null}
        $1`
      );
    }
    if (code !== orig) writeFileSafe(forumRel, code);
  }

  // 3) 修复 WikiView.jsx（任意变量名的 "{count} 位在线" 均接入三语）
  const wikiRel = findFileInSrc('WikiView.jsx');
  if (wikiRel) {
    let code = fs.readFileSync(path.join(ROOT, wikiRel), 'utf8');
    const orig = code;
    code = ensureTAndTdInFile(code, '../i18n/LanguageContext');
    code = code.replace(/\{([^{}]+)\}\s*位在线/g, "{t('wikiOnlineCount', { count: $1 })}");
    if (code !== orig) writeFileSafe(wikiRel, code);
  }
}

// ============================================================================
// 主流程
// ============================================================================
async function main() {
  console.log('============================================================');
  console.log('🧹 开始清除全部虚假模拟数据并切换为 100% 真实 Supabase 生产架构');
  console.log('============================================================');

  try {
    restoreFromBackupIfPresent();
    createProductionSql();
    upgradeVerificationServiceRealOnly();
    upgradeApiServiceRealOnly();
    purgeResidualMockData();
    cleanAuthModal();
    cleanAppJsx();
    patchGuideVerificationLoginGate();
    addErrorBoundaryToMainJsx();
    await addEmptyStateI18nAndViews();

    console.log('\n✅ 全部虚假模拟数据已清理完毕，所有模块已切换为真实云端读写！');
    console.log('📁 首次原始备份保留在：.patch-backup/real-data/');
    console.log('👉 第 1 步：打开 supabase/production_schema.sql 到 Supabase SQL Editor 点击 Run');
    console.log('👉 第 2 步：执行 npm run build && npm run dev 验证启动效果！\n');
  } catch (err) {
    console.error('❌ 执行清理脚本失败：', err);
    process.exit(1);
  }
}

main();