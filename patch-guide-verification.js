/**
 * ============================================================================
 * 带玩 (TripPal) - 地陪资质认证、真人验证与人工审核工作台补丁
 * 文件名：patch-guide-verification.js
 * ----------------------------------------------------------------------------
 * 本脚本将自动完成以下增量升级（原文件自动备份至 .patch-backup/kyc/）：
 *   1. 生成 supabase/guide_verification_schema.sql（申请表 + 私有存储桶 + RLS + 审批 RPC）
 *   2. 创建 src/services/verificationService.js（加密上传、签名预览、提交与审核服务）
 *   3. 创建 src/components/modals/GuideVerificationModal.jsx（三步式证件/语言/真人核验弹窗）
 *   4. 创建 src/components/modals/AdminReviewModal.jsx（站内轻量人工审核工作台）
 *   5. 补充 zh / en / ja 三语词典至 src/i18n/translations.js
 *   6. 增量接入 src/App.jsx（替换旧地陪申请弹窗并挂载管理员审核入口）
 *
 * 运行步骤：
 *   1. 在项目根目录新建 patch-guide-verification.js 并粘贴本代码保存
 *   2. 终端执行：node patch-guide-verification.js
 *   3. 在 Supabase SQL Editor 执行新生成的 supabase/guide_verification_schema.sql
 * ============================================================================
 */

import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';

const ROOT = process.cwd();
const BACKUP_DIR = path.join(ROOT, '.patch-backup', 'kyc');

function backupFile(relPath) {
  const srcPath = path.join(ROOT, relPath);
  if (!fs.existsSync(srcPath)) return;
  const destPath = path.join(BACKUP_DIR, relPath);
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  fs.copyFileSync(srcPath, destPath);
}

function writeFileSafe(relPath, content) {
  backupFile(relPath);
  const fullPath = path.join(ROOT, relPath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, content, 'utf8');
  console.log('  [写入] ' + relPath);
}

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

// ============================================================================
// 1. 生成 Supabase 审核数据库表、私有存储桶与安全策略 SQL
// ============================================================================
function createVerificationSql() {
  const sql = `-- ============================================================================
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
`;
  writeFileSafe('supabase/guide_verification_schema.sql', sql);
}

// ============================================================================
// 2. 创建 src/services/verificationService.js（证件上传、签名预览、申请与人工审批）
// ============================================================================
function createVerificationService() {
  const code = `import { supabase, isSupabaseConfigured } from '../config/supabase';

const BUCKET_NAME = 'guide-verifications';
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB

// 演示模式内存队列（未配置 Supabase 或演示测试时使用）
let demoApplications = [
  {
    id: 'app-demo-1001',
    user_id: 'demo-applicant-01',
    applicant_email: 'mio.tanaka@trippal.demo',
    full_name: '田中美绪 (Mio)',
    city: '京都',
    country: '日本',
    daily_rate: 145,
    has_car: false,
    vehicle_model: '公共交通/徒步向导',
    languages: ['中文', '日语', '英语'],
    tags: ['历史文化通', '摄影达人', '资深吃货'],
    bio: '京都大学研究生在读，熟悉祇园与岚山私藏路线，可协助预订怀石料理与和服跟拍。',
    id_doc_type: 'passport',
    id_number: 'E92****81',
    residency_status: '海外留学生 (合法签证)',
    id_doc_path: 'https://images.unsplash.com/photo-1544717305-2782549b5136?w=600&auto=format&fit=crop&q=80',
    language_certs: [
      {
        language: '日语',
        cert_type: 'JLPT N1 满分证书',
        file_name: 'JLPT_N1_Certificate.jpg',
        file_path: 'https://images.unsplash.com/photo-1589330694653-ded6df03f754?w=600&auto=format&fit=crop&q=80'
      },
      {
        language: '英语',
        cert_type: 'IELTS 7.5 成绩单',
        file_name: 'IELTS_Report.jpg',
        file_path: 'https://images.unsplash.com/photo-1450101499163-c8848c66ca85?w=600&auto=format&fit=crop&q=80'
      }
    ],
    liveness_pose: '请正对镜头比出 ✌️ 手势并保持面部光线清晰',
    liveness_selfie_path: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=500&auto=format&fit=crop&q=80',
    bank_name: 'MUFG Bank',
    bank_card_holder: 'Mio Tanaka',
    bank_card_last4: '4821',
    status: 'pending_review',
    review_note: '',
    issued_guide_code: null,
    created_at: new Date(Date.now() - 3600 * 1000 * 2).toISOString()
  }
];

function generateDemoCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return 'GD-2026-' + suffix;
}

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
 * 上传单个审核证明文件到私有 Storage（未配置云端时自动回退本地预览 DataURL）
 */
export async function uploadVerificationFile(fileOrBlob, userId, category, extHint = 'jpg') {
  const safeUid = userId || 'guest';
  const fileName =
    (fileOrBlob && fileOrBlob.name) ||
    category + '_' + Date.now() + '.' + extHint;
  const cleanName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');

  if (isSupabaseConfigured && supabase) {
    try {
      const { data: authData } = await supabase.auth.getUser();
      const authUid = authData?.user?.id || safeUid;
      const storagePath = authUid + '/' + category + '/' + Date.now() + '_' + cleanName;
      const { error } = await supabase.storage
        .from(BUCKET_NAME)
        .upload(storagePath, fileOrBlob, { upsert: true });

      if (!error) {
        return { path: storagePath, fileName: cleanName };
      }
      console.warn('[KYC Storage] 云端上传受限，降级为本地演示数据：', error.message);
    } catch (err) {
      console.warn('[KYC Storage] 上传异常，降级为本地演示数据：', err);
    }
  }

  // 演示模式或未建桶时回退 DataURL
  const dataUrl = await fileToDataUrl(fileOrBlob);
  return { path: dataUrl, fileName: cleanName };
}

/**
 * 将私有 Storage 路径转换为 10 分钟有效的安全签名预览 URL
 */
export async function getSignedVerificationUrl(filePath) {
  if (!filePath) return '';
  if (filePath.startsWith('data:') || filePath.startsWith('http://') || filePath.startsWith('https://')) {
    return filePath;
  }
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.storage
      .from(BUCKET_NAME)
      .createSignedUrl(filePath, 600);
    if (!error && data?.signedUrl) {
      return data.signedUrl;
    }
  }
  return '';
}

/**
 * 提交地陪人工审核申请
 */
export async function submitGuideApplication(payload) {
  if (isSupabaseConfigured && supabase) {
    const { data: authData } = await supabase.auth.getUser();
    const authUser = authData?.user;
    if (authUser) {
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

      if (!error && data) {
        return { application: data, source: 'supabase' };
      }
      console.warn('[KYC] 写入 guide_applications 失败，回退演示队列：', error?.message);
    }
  }

  const demoRecord = {
    id: 'app-' + Date.now(),
    status: 'pending_review',
    review_note: '',
    issued_guide_code: null,
    created_at: new Date().toISOString(),
    ...payload
  };
  demoApplications = [demoRecord, ...demoApplications];
  return { application: demoRecord, source: 'demo' };
}

/**
 * 获取当前用户最近一次申请状态
 */
export async function fetchMyLatestApplication(userId) {
  if (isSupabaseConfigured && supabase && userId) {
    try {
      const { data, error } = await supabase
        .from('guide_applications')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(1);
      if (!error && data && data.length > 0) {
        return data[0];
      }
    } catch {
      // ignore
    }
  }
  return demoApplications.find((a) => a.user_id === userId) || null;
}

/**
 * 管理员获取所有待审核与历史申请列表（自动附带安全签名预览链接）
 */
export async function fetchAllApplicationsForAdmin() {
  let rows = [...demoApplications];

  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase
        .from('guide_applications')
        .select('*')
        .order('created_at', { ascending: false });
      if (!error && Array.isArray(data)) {
        rows = data;
      }
    } catch {
      // fallback to demo rows
    }
  }

  // 为所有私有文件生成短期签名 URL
  const enriched = await Promise.all(
    rows.map(async (row) => {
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

  return enriched;
}

/**
 * 管理员执行审批（通过 -> 自动颁发唯一编号并生成地陪名片；驳回 -> 写入原因）
 */
export async function reviewGuideApplication({ application, decision, reviewNote }) {
  if (isSupabaseConfigured && supabase && !String(application.id).startsWith('app-')) {
    const { data, error } = await supabase.rpc('review_guide_application', {
      p_application_id: application.id,
      p_decision: decision,
      p_review_note: reviewNote || ''
    });
    if (error) {
      throw new Error(error.message || '审批操作失败，请确认当前账号拥有 admin 权限');
    }
    return {
      decision,
      guideCode: data?.guide_code || null,
      guideId: data?.guide_id || null,
      reviewNote: reviewNote || ''
    };
  }

  // 演示模式本地审批
  const guideCode = decision === 'approved' ? generateDemoCode() : null;
  demoApplications = demoApplications.map((item) =>
    item.id === application.id
      ? {
          ...item,
          status: decision,
          review_note: reviewNote || '',
          issued_guide_code: guideCode,
          reviewed_at: new Date().toISOString()
        }
      : item
  );

  const createdGuide =
    decision === 'approved'
      ? {
          id: 'g-' + Date.now(),
          user_id: application.user_id,
          guide_code: guideCode,
          full_name: application.full_name,
          city: application.city,
          country: application.country,
          avatar_url:
            application.liveness_selfie_url ||
            application.liveness_selfie_path ||
            'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=300&auto=format&fit=crop&q=80',
          rating: 5.0,
          review_count: 1,
          daily_rate: Number(application.daily_rate) || 150,
          has_car: Boolean(application.has_car),
          vehicle_model: application.vehicle_model || '公共交通/徒步向导',
          languages: application.languages || ['中文'],
          tags: application.tags || ['资深吃货'],
          tagline: '官方人工审核认证地陪 · ' + application.city,
          bio: application.bio,
          is_verified: true,
          status: 'active'
        }
      : null;

  return {
    decision,
    guideCode,
    createdGuide,
    reviewNote: reviewNote || ''
  };
}
`;
  writeFileSafe('src/services/verificationService.js', code);
}

// ============================================================================
// 3. 创建 src/components/modals/GuideVerificationModal.jsx（三步式证件+语言+真人核验）
// ============================================================================
function createGuideVerificationModal() {
  const code = `import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  ShieldCheck,
  Upload,
  Camera,
  CheckCircle2,
  AlertCircle,
  FileText,
  Languages,
  UserCheck,
  RefreshCw,
  ChevronRight,
  ChevronLeft,
  Clock,
  Lock,
  Trash2
} from 'lucide-react';
import { useTranslation } from '../../i18n/LanguageContext';
import {
  validateUploadFile,
  fileToDataUrl,
  uploadVerificationFile,
  submitGuideApplication,
  fetchMyLatestApplication
} from '../../services/verificationService';

const CITY_COUNTRY_MAP = {
  奥克兰: '新西兰',
  皇后镇: '新西兰',
  京都: '日本',
  雷克雅未克: '冰岛',
  巴黎: '法国'
};

const AVAILABLE_LANGUAGES = ['中文', '英语', '日语', '法语'];

const LIVENESS_POSES = [
  { id: 'peace', key: 'kycPosePeace' },
  { id: 'id_hold', key: 'kycPoseHoldId' },
  { id: 'thumbs_up', key: 'kycPoseThumbsUp' }
];

export default function GuideVerificationModal({ currentUser, onClose, onSubmitted, onSubmit }) {
  const { t, td } = useTranslation();

  // 步骤：1 基础资料与收款卡 | 2 官方身份证明与语言资质 | 3 真人验证 | 4 已提交待审核
  const [step, setStep] = useState(1);
  const [existingApp, setExistingApp] = useState(null);
  const [checkingExisting, setCheckingExisting] = useState(true);

  // Step 1 表单状态
  const [fullName, setFullName] = useState(currentUser?.name || '');
  const [city, setCity] = useState(currentUser?.city || '奥克兰');
  const [dailyRate, setDailyRate] = useState(150);
  const [hasCar, setHasCar] = useState(true);
  const [vehicleModel, setVehicleModel] = useState('SUV 5座舒适型 (全险)');
  const [selectedLangs, setSelectedLangs] = useState(['中文', '英语']);
  const [bio, setBio] = useState('');
  const [bankHolder, setBankHolder] = useState(currentUser?.bank_card_holder || currentUser?.name || '');
  const [bankName, setBankName] = useState(currentUser?.bank_name || '');
  const [bankCardNumber, setBankCardNumber] = useState(currentUser?.bank_card_number || '');

  // Step 2 官方身份证明 + 语言资质证明
  const [idDocType, setIdDocType] = useState('passport');
  const [idNumber, setIdNumber] = useState('');
  const [residencyStatus, setResidencyStatus] = useState('海外留学生 (合法签证)');
  const [idFile, setIdFile] = useState(null);
  const [idPreviewUrl, setIdPreviewUrl] = useState('');

  // 语言证明映射：{ [lang]: { certType, file, previewUrl, fileName, isPdf } }
  const [langCerts, setLangCerts] = useState({});

  // Step 3 真人摄像头核验
  const [poseIdx, setPoseIdx] = useState(() => Math.floor(Math.random() * LIVENESS_POSES.length));
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [selfieBlob, setSelfieBlob] = useState(null);
  const [selfiePreviewUrl, setSelfiePreviewUrl] = useState('');
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);

  // 提交状态
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedApp, setSubmittedApp] = useState(null);

  const currentPoseText = t(LIVENESS_POSES[poseIdx].key);

  // 检查是否已有待审核申请
  useEffect(() => {
    let active = true;
    async function loadExisting() {
      if (currentUser?.id) {
        const latest = await fetchMyLatestApplication(currentUser.id);
        if (active && latest) {
          setExistingApp(latest);
        }
      }
      if (active) setCheckingExisting(false);
    }
    loadExisting();
    return () => {
      active = false;
      stopCamera();
    };
  }, [currentUser?.id]);

  // 安全关闭摄像头
  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  // 开启浏览器前置摄像头
  const startCamera = async () => {
    setCameraError('');
    setFormError('');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(t('kycCameraUnsupported'));
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false
      });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 80);
    } catch (err) {
      setCameraError(t('kycCameraDenied'));
    }
  };

  // 实时抓拍当前帧作为真人验证照
  const captureSelfie = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    const w = video.videoWidth || 640;
    const h = video.videoHeight || 480;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    // 水平镜像矫正
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, w, h);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        setSelfieBlob(blob);
        setSelfiePreviewUrl(canvas.toDataURL('image/jpeg', 0.88));
        stopCamera();
      },
      'image/jpeg',
      0.88
    );
  };

  // 无摄像头降级：手动选择真人自拍照
  const handleFallbackSelfieUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const check = validateUploadFile(file, false);
    if (!check.ok) {
      setFormError(check.error);
      return;
    }
    setFormError('');
    setSelfieBlob(file);
    setSelfiePreviewUrl(await fileToDataUrl(file));
  };

  // 上传官方身份证明
  const handleIdFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const check = validateUploadFile(file, false);
    if (!check.ok) {
      setFormError(check.error);
      return;
    }
    setFormError('');
    setIdFile(file);
    setIdPreviewUrl(await fileToDataUrl(file));
  };

  // 切换勾选语言
  const toggleLanguage = (lang) => {
    setSelectedLangs((prev) =>
      prev.includes(lang) ? (prev.length > 1 ? prev.filter((l) => l !== lang) : prev) : [...prev, lang]
    );
  };

  // 上传单门语言资质证明
  const handleLangCertFile = async (lang, e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const check = validateUploadFile(file, true);
    if (!check.ok) {
      setFormError(check.error);
      return;
    }
    setFormError('');
    const isPdf = file.type === 'application/pdf';
    const previewUrl = isPdf ? '' : await fileToDataUrl(file);
    setLangCerts((prev) => ({
      ...prev,
      [lang]: {
        certType: prev[lang]?.certType || t('kycLangCertDefaultType'),
        file,
        fileName: file.name,
        previewUrl,
        isPdf
      }
    }));
  };

  const handleLangCertTypeChange = (lang, certType) => {
    setLangCerts((prev) => ({
      ...prev,
      [lang]: { ...(prev[lang] || {}), certType }
    }));
  };

  // 步骤校验
  const goNextStep = () => {
    setFormError('');
    if (step === 1) {
      if (!fullName.trim()) return setFormError(t('kycErrNameRequired'));
      if (!bio.trim() || bio.trim().length < 10) return setFormError(t('kycErrBioRequired'));
      const digits = String(bankCardNumber || '').replace(/[^0-9]/g, '');
      if (!bankHolder.trim() || !bankName.trim() || digits.length < 12) {
        return setFormError(t('kycErrBankRequired'));
      }
      setStep(2);
      return;
    }
    if (step === 2) {
      if (!idNumber.trim()) return setFormError(t('kycErrIdNumRequired'));
      if (!idFile) return setFormError(t('kycErrIdFileRequired'));
      const missingLang = selectedLangs.find((lang) => !langCerts[lang]?.file);
      if (missingLang) {
        return setFormError(t('kycErrLangCertRequired', { lang: td(missingLang) }));
      }
      setStep(3);
    }
  };

  // 提交审核申请
  const handleFinalSubmit = async () => {
    setFormError('');
    if (!selfieBlob) {
      setFormError(t('kycErrSelfieRequired'));
      return;
    }

    setIsSubmitting(true);
    try {
      const uid = currentUser?.id || 'guest-' + Date.now();
      const uploadedId = await uploadVerificationFile(idFile, uid, 'id_doc', 'jpg');
      const uploadedSelfie = await uploadVerificationFile(selfieBlob, uid, 'liveness_selfie', 'jpg');

      const uploadedCerts = [];
      for (const lang of selectedLangs) {
        const entry = langCerts[lang];
        const uploaded = await uploadVerificationFile(entry.file, uid, 'lang_cert', 'jpg');
        uploadedCerts.push({
          language: lang,
          cert_type: entry.certType || t('kycLangCertDefaultType'),
          file_path: uploaded.path,
          file_name: uploaded.fileName
        });
      }

      const digits = String(bankCardNumber || '').replace(/[^0-9]/g, '');
      const payload = {
        user_id: uid,
        applicant_email: currentUser?.email || '',
        full_name: fullName.trim(),
        city,
        country: CITY_COUNTRY_MAP[city] || '海外',
        daily_rate: Number(dailyRate) || 150,
        has_car: hasCar,
        vehicle_model: hasCar ? vehicleModel.trim() : '公共交通/徒步向导',
        languages: selectedLangs,
        tags: hasCar ? ['司机兼导游', '资深吃货'] : ['摄影达人', '资深吃货'],
        bio: bio.trim(),
        id_doc_type: idDocType,
        id_number: idNumber.trim(),
        residency_status: residencyStatus,
        id_doc_path: uploadedId.path,
        language_certs: uploadedCerts,
        liveness_pose: currentPoseText,
        liveness_selfie_path: uploadedSelfie.path,
        bank_name: bankName.trim(),
        bank_card_holder: bankHolder.trim(),
        bank_card_last4: digits.slice(-4)
      };

      const { application } = await submitGuideApplication(payload);
      setSubmittedApp(application);
      setStep(4);
      if (typeof onSubmitted === 'function') {
        onSubmitted(application);
      }
    } catch (err) {
      setFormError(err?.message || t('kycSubmitFailed'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[92vh] overflow-y-auto shadow-2xl border border-teal-100 flex flex-col">
        {/* 顶部标题与步骤条 */}
        <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-md px-5 sm:px-7 pt-5 pb-4 border-b border-slate-100">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-700 text-[11px] font-bold mb-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{t('kycBadgeManualReview')}</span>
              </div>
              <h3 className="text-lg sm:text-xl font-bold text-slate-900">{t('kycModalTitle')}</h3>
            </div>
            <button
              onClick={() => {
                stopCamera();
                onClose();
              }}
              className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {step <= 3 && !existingApp && (
            <div className="grid grid-cols-3 gap-2 mt-4">
              {[
                { num: 1, label: t('kycStep1Title') },
                { num: 2, label: t('kycStep2Title') },
                { num: 3, label: t('kycStep3Title') }
              ].map((s) => (
                <div
                  key={s.num}
                  className={
                    'flex items-center gap-2 px-2.5 py-2 rounded-xl border text-xs font-semibold transition ' +
                    (step === s.num
                      ? 'bg-teal-50 border-teal-300 text-teal-800'
                      : step > s.num
                      ? 'bg-emerald-50/70 border-emerald-200 text-emerald-700'
                      : 'bg-slate-50 border-slate-200/70 text-slate-400')
                  }
                >
                  <span
                    className={
                      'w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ' +
                      (step >= s.num ? 'bg-teal-600 text-white' : 'bg-slate-200 text-slate-500')
                    }
                  >
                    {step > s.num ? '✓' : s.num}
                  </span>
                  <span className="truncate">{s.label}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 主体区域 */}
        <div className="p-5 sm:p-7 space-y-5 flex-1">
          {checkingExisting ? (
            <div className="py-12 text-center text-xs text-slate-400">{t('kycCheckingStatus')}</div>
          ) : existingApp && existingApp.status === 'pending_review' && step !== 4 ? (
            /* 已有审核中申请状态卡片 */
            <div className="text-center py-6 space-y-4">
              <div className="w-16 h-16 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto">
                <Clock className="w-8 h-8" />
              </div>
              <h4 className="text-lg font-bold text-slate-900">{t('kycPendingTitle')}</h4>
              <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
                {t('kycPendingDesc')}
              </p>
              <div className="bg-slate-50 rounded-2xl p-4 text-left text-xs space-y-1.5 max-w-md mx-auto border border-slate-200">
                <div>
                  <span className="text-slate-400">{t('kycAppIdLabel')}</span>
                  <span className="font-mono font-semibold text-slate-700 ml-1">{existingApp.id}</span>
                </div>
                <div>
                  <span className="text-slate-400">{t('kycStatusLabel')}</span>
                  <span className="ml-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold">
                    {t('kycStatusPending')}
                  </span>
                </div>
              </div>
              <button
                onClick={onClose}
                className="px-6 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-semibold"
              >
                {t('modalCloseBtn')}
              </button>
            </div>
          ) : (
            <>
              {/* 如果上次被驳回，顶部提示驳回原因 */}
              {existingApp && existingApp.status === 'rejected' && step === 1 && (
                <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">{t('kycRejectedNoticeTitle')}</p>
                    <p className="mt-0.5">{existingApp.review_note || t('kycRejectedDefaultReason')}</p>
                  </div>
                </div>
              )}

              {formError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {/* ==================== STEP 1: 基础信息 & 语言选择 & 收款银行卡 ==================== */}
              {step === 1 && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {t('kycFieldFullName')} *
                      </label>
                      <input
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder={t('kycPlaceholderName')}
                        className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-teal-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {t('kycFieldCity')} *
                      </label>
                      <select
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-teal-500"
                      >
                        <option value="奥克兰">{t('optCityAuckland')}</option>
                        <option value="皇后镇">{t('optCityQueenstown')}</option>
                        <option value="京都">{t('optCityKyoto')}</option>
                        <option value="雷克雅未克">{t('optCityReykjavik')}</option>
                        <option value="巴黎">{t('optCityParis')}</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {t('kycFieldDailyRate')} *
                      </label>
                      <input
                        type="number"
                        min={30}
                        value={dailyRate}
                        onChange={(e) => setDailyRate(e.target.value)}
                        className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {t('kycFieldHasCar')} *
                      </label>
                      <select
                        value={String(hasCar)}
                        onChange={(e) => setHasCar(e.target.value === 'true')}
                        className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
                      >
                        <option value="true">{t('kycOptHasCar')}</option>
                        <option value="false">{t('kycOptNoCar')}</option>
                      </select>
                    </div>
                  </div>

                  {hasCar && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {t('kycFieldVehicle')}
                      </label>
                      <input
                        type="text"
                        value={vehicleModel}
                        onChange={(e) => setVehicleModel(e.target.value)}
                        className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
                      />
                    </div>
                  )}

                  {/* 勾选沟通语言（将决定 Step 2 需要上传哪些语言证明） */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      {t('kycFieldLanguages')} *
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {AVAILABLE_LANGUAGES.map((lang) => {
                        const checked = selectedLangs.includes(lang);
                        return (
                          <button
                            type="button"
                            key={lang}
                            onClick={() => toggleLanguage(lang)}
                            className={
                              'px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition ' +
                              (checked
                                ? 'bg-teal-600 text-white border-teal-600 shadow-sm'
                                : 'bg-white text-slate-600 border-slate-200 hover:border-teal-300')
                            }
                          >
                            {checked ? '✓ ' : '+ '}
                            {td(lang)}
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1">{t('kycLangSelectHint')}</p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {t('kycFieldBio')} *
                    </label>
                    <textarea
                      rows={3}
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      placeholder={t('kycPlaceholderBio')}
                      className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-teal-500"
                    />
                  </div>

                  {/* 收款银行卡 */}
                  <div className="bg-sky-50/60 border border-sky-200/70 rounded-2xl p-4 space-y-3">
                    <div className="text-xs font-bold text-slate-800">{t('kycBankSectionTitle')}</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        value={bankHolder}
                        onChange={(e) => setBankHolder(e.target.value)}
                        placeholder={t('profileCardHolder')}
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs"
                      />
                      <input
                        type="text"
                        value={bankName}
                        onChange={(e) => setBankName(e.target.value)}
                        placeholder={t('profileBankName')}
                        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs"
                      />
                    </div>
                    <input
                      type="text"
                      value={bankCardNumber}
                      onChange={(e) => setBankCardNumber(e.target.value)}
                      placeholder={t('profileCardNumber')}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono"
                    />
                  </div>
                </div>
              )}

              {/* ==================== STEP 2: 官方身份证明 + 语言资质证明上传 ==================== */}
              {step === 2 && (
                <div className="space-y-5">
                  <div className="p-3 rounded-2xl bg-emerald-50/70 border border-emerald-200/80 text-xs text-emerald-900 flex items-start gap-2">
                    <Lock className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
                    <span>{t('kycPrivacyBanner')}</span>
                  </div>

                  {/* 2A. 官方身份证明 */}
                  <div className="border border-slate-200 rounded-2xl p-4 space-y-3.5">
                    <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
                      <FileText className="w-4 h-4 text-teal-600" />
                      <span>{t('kycIdSectionTitle')}</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          {t('kycIdTypeLabel')} *
                        </label>
                        <select
                          value={idDocType}
                          onChange={(e) => setIdDocType(e.target.value)}
                          className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs"
                        >
                          <option value="passport">{t('kycDocPassport')}</option>
                          <option value="national_id">{t('kycDocNationalId')}</option>
                          <option value="driver_license">{t('kycDocDriverLicense')}</option>
                          <option value="residence_permit">{t('kycDocResidencePermit')}</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          {t('kycIdNumberLabel')} *
                        </label>
                        <input
                          type="text"
                          value={idNumber}
                          onChange={(e) => setIdNumber(e.target.value)}
                          placeholder={t('kycIdNumberPlaceholder')}
                          className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs font-mono"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {t('kycResidencyLabel')} *
                      </label>
                      <select
                        value={residencyStatus}
                        onChange={(e) => setResidencyStatus(e.target.value)}
                        className="w-full border border-slate-200 rounded-xl px-3 py-2 text-xs"
                      >
                        <option value="海外留学生 (合法签证)">{t('kycResidencyStudent')}</option>
                        <option value="当地永久居民 / 公民">{t('kycResidencyPR')}</option>
                        <option value="当地工作签证 (Work Visa)">{t('kycResidencyWork')}</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        {t('kycUploadIdPhotoLabel')} *
                      </label>
                      {idPreviewUrl ? (
                        <div className="relative rounded-2xl overflow-hidden border border-teal-200 bg-slate-50">
                          <img
                            src={idPreviewUrl}
                            alt="ID Proof"
                            className="w-full max-h-48 object-contain bg-slate-100"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setIdFile(null);
                              setIdPreviewUrl('');
                            }}
                            className="absolute top-2 right-2 px-2.5 py-1 rounded-lg bg-slate-900/75 text-white text-[11px] flex items-center gap-1 hover:bg-rose-600"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>{t('kycReuploadBtn')}</span>
                          </button>
                        </div>
                      ) : (
                        <label className="flex flex-col items-center justify-center border-2 border-dashed border-teal-200 hover:border-teal-400 bg-teal-50/30 rounded-2xl p-5 cursor-pointer transition">
                          <Upload className="w-6 h-6 text-teal-600 mb-1.5" />
                          <span className="text-xs font-semibold text-slate-700">
                            {t('kycClickToUploadId')}
                          </span>
                          <span className="text-[11px] text-slate-400 mt-0.5">{t('kycUploadImgLimit')}</span>
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            onChange={handleIdFileChange}
                            className="hidden"
                          />
                        </label>
                      )}
                    </div>
                  </div>

                  {/* 2B. 对应语言资质证明上传 */}
                  <div className="border border-slate-200 rounded-2xl p-4 space-y-3.5">
                    <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
                      <Languages className="w-4 h-4 text-sky-600" />
                      <span>{t('kycLangSectionTitle')}</span>
                    </div>
                    <p className="text-xs text-slate-500">{t('kycLangSectionDesc')}</p>

                    <div className="space-y-3">
                      {selectedLangs.map((lang) => {
                        const cert = langCerts[lang];
                        return (
                          <div
                            key={lang}
                            className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2.5"
                          >
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800">
                                <span className="w-2 h-2 rounded-full bg-teal-500"></span>
                                {td(lang)}
                              </span>
                              <input
                                type="text"
                                value={cert?.certType || ''}
                                onChange={(e) => handleLangCertTypeChange(lang, e.target.value)}
                                placeholder={t('kycLangCertTypePlaceholder')}
                                className="sm:w-64 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs"
                              />
                            </div>

                            {cert?.file ? (
                              <div className="flex items-center justify-between gap-3 bg-white border border-teal-200 rounded-xl p-2.5">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  {cert.previewUrl ? (
                                    <img
                                      src={cert.previewUrl}
                                      alt={lang}
                                      className="w-12 h-12 rounded-lg object-cover border shrink-0"
                                    />
                                  ) : (
                                    <div className="w-12 h-12 rounded-lg bg-sky-50 text-sky-700 flex items-center justify-center text-[10px] font-bold shrink-0">
                                      PDF
                                    </div>
                                  )}
                                  <div className="min-w-0">
                                    <p className="text-xs font-semibold text-slate-800 truncate">
                                      {cert.fileName}
                                    </p>
                                    <p className="text-[11px] text-emerald-600">{t('kycFileReady')}</p>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setLangCerts((prev) => {
                                      const copy = { ...prev };
                                      delete copy[lang];
                                      return copy;
                                    })
                                  }
                                  className="text-xs text-rose-600 hover:underline shrink-0"
                                >
                                  {t('kycRemoveBtn')}
                                </button>
                              </div>
                            ) : (
                              <label className="flex items-center justify-center gap-2 border border-dashed border-sky-300 hover:border-teal-500 bg-white rounded-xl py-2.5 px-3 cursor-pointer text-xs font-medium text-sky-700 transition">
                                <Upload className="w-4 h-4" />
                                <span>{t('kycUploadLangCertBtn', { lang: td(lang) })}</span>
                                <input
                                  type="file"
                                  accept="image/jpeg,image/png,image/webp,application/pdf"
                                  onChange={(e) => handleLangCertFile(lang, e)}
                                  className="hidden"
                                />
                              </label>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* ==================== STEP 3: 真人活体自拍验证 ==================== */}
              {step === 3 && (
                <div className="space-y-4">
                  <div className="bg-gradient-to-r from-teal-50 to-sky-50 border border-teal-200/80 rounded-2xl p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-teal-900 flex items-center gap-1.5">
                        <UserCheck className="w-4 h-4 text-teal-600" />
                        <span>{t('kycPoseChallengeTitle')}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setPoseIdx((prev) => (prev + 1) % LIVENESS_POSES.length)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-700 hover:text-teal-700"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>{t('kycChangePoseBtn')}</span>
                      </button>
                    </div>
                    <p className="text-sm font-bold text-slate-900 bg-white/90 rounded-xl px-3.5 py-2.5 border border-teal-100">
                      {currentPoseText}
                    </p>
                  </div>

                  {cameraError && (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
                      {cameraError}
                    </div>
                  )}

                  {/* 摄像头实时预览 / 抓拍结果 */}
                  <div className="rounded-2xl overflow-hidden border border-slate-200 bg-slate-950 relative min-h-[260px] flex items-center justify-center">
                    {selfiePreviewUrl ? (
                      <div className="w-full relative">
                        <img
                          src={selfiePreviewUrl}
                          alt="Live Verification Selfie"
                          className="w-full max-h-72 object-contain mx-auto"
                        />
                        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setSelfieBlob(null);
                              setSelfiePreviewUrl('');
                              startCamera();
                            }}
                            className="px-4 py-2 rounded-xl bg-white/95 text-slate-800 text-xs font-semibold shadow-md"
                          >
                            {t('kycRetakeBtn')}
                          </button>
                        </div>
                      </div>
                    ) : cameraActive ? (
                      <div className="w-full relative">
                        <video
                          ref={videoRef}
                          autoPlay
                          playsInline
                          muted
                          className="w-full max-h-72 object-cover -scale-x-100"
                        />
                        {/* 椭圆形人脸对齐引导框 */}
                        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                          <div className="w-40 h-52 rounded-full border-2 border-dashed border-teal-300/90 shadow-[0_0_0_9999px_rgba(15,23,42,0.35)]"></div>
                        </div>
                        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex gap-2">
                          <button
                            type="button"
                            onClick={captureSelfie}
                            className="px-5 py-2.5 rounded-full bg-teal-500 hover:bg-teal-600 text-white text-xs font-bold shadow-lg flex items-center gap-1.5"
                          >
                            <Camera className="w-4 h-4" />
                            <span>{t('kycCaptureNowBtn')}</span>
                          </button>
                          <button
                            type="button"
                            onClick={stopCamera}
                            className="px-3.5 py-2.5 rounded-full bg-slate-800/80 text-white text-xs font-semibold"
                          >
                            {t('btnCancel')}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="p-8 text-center space-y-4">
                        <div className="w-14 h-14 rounded-2xl bg-teal-500/20 text-teal-300 flex items-center justify-center mx-auto">
                          <Camera className="w-7 h-7" />
                        </div>
                        <p className="text-xs text-slate-300 max-w-xs mx-auto leading-relaxed">
                          {t('kycCameraReadyHint')}
                        </p>
                        <div className="flex flex-wrap items-center justify-center gap-2.5">
                          <button
                            type="button"
                            onClick={startCamera}
                            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-teal-500 to-sky-500 text-white text-xs font-semibold shadow-md flex items-center gap-1.5"
                          >
                            <Camera className="w-4 h-4" />
                            <span>{t('kycOpenCameraBtn')}</span>
                          </button>
                          <label className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-medium cursor-pointer transition flex items-center gap-1.5">
                            <Upload className="w-3.5 h-3.5" />
                            <span>{t('kycUploadSelfieFallback')}</span>
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              capture="user"
                              onChange={handleFallbackSelfieUpload}
                              className="hidden"
                            />
                          </label>
                        </div>
                      </div>
                    )}
                    <canvas ref={canvasRef} className="hidden" />
                  </div>
                </div>
              )}

              {/* ==================== STEP 4: 提交成功，进入人工审核队列 ==================== */}
              {step === 4 && (
                <div className="py-6 text-center space-y-4">
                  <div className="w-16 h-16 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-9 h-9" />
                  </div>
                  <h4 className="text-xl font-bold text-slate-900">{t('kycSubmittedTitle')}</h4>
                  <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto leading-relaxed">
                    {t('kycSubmittedDesc')}
                  </p>
                  {submittedApp && (
                    <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-xs text-left max-w-md mx-auto space-y-1.5">
                      <div>
                        <span className="text-slate-400">{t('kycAppIdLabel')}</span>
                        <span className="font-mono font-bold text-slate-700 ml-1">{submittedApp.id}</span>
                      </div>
                      <div>
                        <span className="text-slate-400">{t('kycStatusLabel')}</span>
                        <span className="ml-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold">
                          {t('kycStatusPending')}
                        </span>
                      </div>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-7 py-2.5 rounded-xl bg-gradient-to-r from-teal-500 to-sky-500 text-white text-xs font-semibold shadow-md"
                  >
                    {t('kycDoneBtn')}
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* 底部步骤导航按钮 */}
        {!checkingExisting && (!existingApp || existingApp.status === 'rejected') && step <= 3 && (
          <div className="sticky bottom-0 bg-white/95 backdrop-blur-md px-5 sm:px-7 py-4 border-t border-slate-100 flex items-center justify-between gap-3">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  setFormError('');
                  setStep(step - 1);
                }}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-semibold flex items-center gap-1"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>{t('kycPrevBtn')}</span>
              </button>
            ) : (
              <div />
            )}

            {step < 3 ? (
              <button
                type="button"
                onClick={goNextStep}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-teal-500 to-sky-500 hover:from-teal-600 hover:to-sky-600 text-white text-xs font-semibold shadow-md flex items-center gap-1"
              >
                <span>{t('kycNextBtn')}</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleFinalSubmit}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-teal-600 to-sky-600 hover:from-teal-700 hover:to-sky-700 disabled:opacity-60 text-white text-xs font-semibold shadow-md"
              >
                {isSubmitting ? t('kycSubmittingBtn') : t('kycFinalSubmitBtn')}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
`;
  writeFileSafe('src/components/modals/GuideVerificationModal.jsx', code);
}

// ============================================================================
// 4. 创建 src/components/modals/AdminReviewModal.jsx（站内轻量人工审核工作台）
// ============================================================================
function createAdminReviewModal() {
  const code = `import React, { useState, useEffect } from 'react';
import {
  X,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Clock,
  FileText,
  Languages,
  UserCheck,
  RefreshCw,
  ExternalLink
} from 'lucide-react';
import { useTranslation } from '../../i18n/LanguageContext';
import {
  fetchAllApplicationsForAdmin,
  reviewGuideApplication
} from '../../services/verificationService';

export default function AdminReviewModal({ onClose, onGuideApproved, notify }) {
  const { t, td } = useTranslation();
  const [apps, setApps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState('pending_review');
  const [selectedId, setSelectedId] = useState(null);
  const [reviewNote, setReviewNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [previewImage, setPreviewImage] = useState('');

  const loadList = async () => {
    setLoading(true);
    try {
      const data = await fetchAllApplicationsForAdmin();
      setApps(data);
      if (data.length > 0 && !selectedId) {
        setSelectedId(data[0].id);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadList();
  }, []);

  const filteredApps = apps.filter((a) =>
    filterStatus === 'all' ? true : a.status === filterStatus
  );
  const activeApp =
    filteredApps.find((a) => a.id === selectedId) || filteredApps[0] || null;

  const handleDecision = async (decision) => {
    if (!activeApp) return;
    if (decision === 'rejected' && !reviewNote.trim()) {
      if (notify) notify(t('adminRejectReasonRequired'), 'warning');
      return;
    }
    setSubmitting(true);
    try {
      const result = await reviewGuideApplication({
        application: activeApp,
        decision,
        reviewNote: reviewNote.trim()
      });

      if (decision === 'approved') {
        if (notify) {
          notify(
            t('adminApprovedToast', { name: activeApp.full_name, code: result.guideCode || '' }),
            'success'
          );
        }
        if (result.createdGuide && typeof onGuideApproved === 'function') {
          onGuideApproved(result.createdGuide);
        }
      } else {
        if (notify) notify(t('adminRejectedToast', { name: activeApp.full_name }), 'info');
      }
      setReviewNote('');
      await loadList();
    } catch (err) {
      if (notify) notify(err?.message || '审批失败', 'warning');
    } finally {
      setSubmitting(false);
    }
  };

  const pendingCount = apps.filter((a) => a.status === 'pending_review').length;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white rounded-3xl max-w-5xl w-full h-[88vh] flex flex-col overflow-hidden shadow-2xl border border-teal-100">
        {/* 顶栏 */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3 bg-gradient-to-r from-slate-900 to-teal-900 text-white">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-teal-500/20 border border-teal-400/30 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5 text-teal-300" />
            </div>
            <div>
              <h3 className="font-bold text-base">{t('adminWorkbenchTitle')}</h3>
              <p className="text-[11px] text-teal-200/90">{t('adminWorkbenchSubtitle')}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={loadList}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition"
              title="Refresh"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 状态筛选条 */}
        <div className="px-6 py-3 bg-slate-50 border-b border-slate-200/70 flex flex-wrap items-center gap-2 text-xs">
          {[
            { id: 'pending_review', label: t('adminTabPending') + ' (' + pendingCount + ')' },
            { id: 'approved', label: t('adminTabApproved') },
            { id: 'rejected', label: t('adminTabRejected') },
            { id: 'all', label: t('adminTabAll') }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilterStatus(tab.id)}
              className={
                'px-3.5 py-1.5 rounded-xl font-semibold transition ' +
                (filterStatus === tab.id
                  ? 'bg-teal-600 text-white shadow-sm'
                  : 'bg-white text-slate-600 border border-slate-200 hover:border-teal-300')
              }
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* 左右分栏审核区 */}
        <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-hidden">
          {/* 左侧申请列表 */}
          <div className="md:w-72 border-b md:border-b-0 md:border-r border-slate-100 overflow-y-auto p-3 space-y-2 shrink-0 bg-slate-50/40">
            {loading ? (
              <p className="text-center text-xs text-slate-400 py-10">{t('adminLoadingList')}</p>
            ) : filteredApps.length === 0 ? (
              <p className="text-center text-xs text-slate-400 py-10">{t('adminEmptyList')}</p>
            ) : (
              filteredApps.map((app) => (
                <button
                  key={app.id}
                  onClick={() => setSelectedId(app.id)}
                  className={
                    'w-full text-left p-3.5 rounded-2xl border transition ' +
                    (activeApp?.id === app.id
                      ? 'bg-white border-teal-400 shadow-sm'
                      : 'bg-white/70 border-slate-200/70 hover:border-teal-200')
                  }
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-xs text-slate-900 truncate">{app.full_name}</span>
                    <span
                      className={
                        'px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ' +
                        (app.status === 'pending_review'
                          ? 'bg-amber-100 text-amber-800'
                          : app.status === 'approved'
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-rose-100 text-rose-700')
                      }
                    >
                      {app.status === 'pending_review'
                        ? t('kycStatusPending')
                        : app.status === 'approved'
                        ? t('adminTabApproved')
                        : t('adminTabRejected')}
                    </span>
                  </div>
                 <p className="text-[11px] text-slate-500 mt-1">
                    {td(app.country)} · {td(app.city)} | \${app.daily_rate}/day
                  </p>
                  <p className="text-[10px] text-slate-400 mt-0.5 font-mono truncate">{app.id}</p>
                </button>
              ))
            )}
          </div>

          {/* 右侧三证同屏审核详情 */}
          <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
            {!activeApp ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                {t('adminSelectOneHint')}
              </div>
            ) : (
              <>
                {/* 申请人概要 */}
                <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200/80 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div>
                    <span className="text-slate-400 block">{t('kycFieldFullName')}</span>
                    <strong className="text-slate-900">{activeApp.full_name}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block">{t('kycIdNumberLabel')}</span>
                    <strong className="font-mono text-slate-900">{activeApp.id_number}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block">{t('kycResidencyLabel')}</span>
                    <strong className="text-slate-800">{activeApp.residency_status}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block">{t('kycFieldLanguages')}</span>
                    <strong className="text-teal-700">
                      {(activeApp.languages || []).map((l) => td(l)).join(' / ')}
                    </strong>
                  </div>
                </div>

                {/* 三图同屏核验：官方身份证明 + 真人活体抓拍 + 语言资质证明 */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* 1. 官方身份证明 */}
                  <div className="border border-slate-200 rounded-2xl p-3.5 space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                      <span className="flex items-center gap-1.5">
                        <FileText className="w-4 h-4 text-teal-600" />
                        {t('kycIdSectionTitle')} ({activeApp.id_doc_type})
                      </span>
                      {activeApp.id_doc_url && (
                        <button
                          onClick={() => setPreviewImage(activeApp.id_doc_url)}
                          className="text-sky-600 hover:underline flex items-center gap-1 text-[11px]"
                        >
                          <ExternalLink className="w-3 h-3" /> {t('adminZoomBtn')}
                        </button>
                      )}
                    </div>
                    {activeApp.id_doc_url ? (
                      <img
                        src={activeApp.id_doc_url}
                        alt="ID"
                        onClick={() => setPreviewImage(activeApp.id_doc_url)}
                        className="w-full h-44 object-cover rounded-xl cursor-zoom-in border border-slate-100"
                      />
                    ) : (
                      <div className="h-44 rounded-xl bg-slate-100 flex items-center justify-center text-xs text-slate-400">
                        No Preview
                      </div>
                    )}
                  </div>

                  {/* 2. 真人验证自拍 + 指令比对 */}
                  <div className="border border-slate-200 rounded-2xl p-3.5 space-y-2">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                      <span className="flex items-center gap-1.5">
                        <UserCheck className="w-4 h-4 text-emerald-600" />
                        {t('kycStep3Title')}
                      </span>
                      {activeApp.liveness_selfie_url && (
                        <button
                          onClick={() => setPreviewImage(activeApp.liveness_selfie_url)}
                          className="text-sky-600 hover:underline flex items-center gap-1 text-[11px]"
                        >
                          <ExternalLink className="w-3 h-3" /> {t('adminZoomBtn')}
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] bg-amber-50 border border-amber-200/80 text-amber-900 rounded-lg px-2.5 py-1.5 font-medium">
                      {t('adminPoseLabel')}: {activeApp.liveness_pose}
                    </p>
                    {activeApp.liveness_selfie_url ? (
                      <img
                        src={activeApp.liveness_selfie_url}
                        alt="Selfie"
                        onClick={() => setPreviewImage(activeApp.liveness_selfie_url)}
                        className="w-full h-36 object-cover rounded-xl cursor-zoom-in border border-slate-100"
                      />
                    ) : (
                      <div className="h-36 rounded-xl bg-slate-100 flex items-center justify-center text-xs text-slate-400">
                        No Preview
                      </div>
                    )}
                  </div>
                </div>

                {/* 3. 语言资质证明列表 */}
                <div className="border border-slate-200 rounded-2xl p-4 space-y-3">
                  <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <Languages className="w-4 h-4 text-sky-600" />
                    <span>{t('kycLangSectionTitle')}</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {(activeApp.language_certs_signed || []).map((cert, i) => (
                      <div
                        key={i}
                        className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center gap-3"
                      >
                        {cert.signed_url && !String(cert.file_name).toLowerCase().endsWith('.pdf') ? (
                          <img
                            src={cert.signed_url}
                            alt={cert.language}
                            onClick={() => setPreviewImage(cert.signed_url)}
                            className="w-16 h-16 rounded-lg object-cover border cursor-zoom-in shrink-0"
                          />
                        ) : (
                          <a
                            href={cert.signed_url || '#'}
                            target="_blank"
                            rel="noreferrer"
                            className="w-16 h-16 rounded-lg bg-sky-100 text-sky-700 flex items-center justify-center text-xs font-bold shrink-0"
                          >
                            PDF
                          </a>
                        )}
                        <div className="min-w-0 text-xs">
                          <div className="font-bold text-slate-900">{td(cert.language)}</div>
                          <div className="text-slate-600 truncate">{cert.cert_type}</div>
                          <div className="text-[10px] text-slate-400 truncate">{cert.file_name}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 审批操作区 */}
                {activeApp.status === 'pending_review' ? (
                  <div className="bg-teal-50/50 border border-teal-200/80 rounded-2xl p-4 space-y-3">
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        t('adminQuickRejectBlur'),
                        t('adminQuickRejectLang'),
                        t('adminQuickRejectPose')
                      ].map((tpl) => (
                        <button
                          key={tpl}
                          type="button"
                          onClick={() => setReviewNote(tpl)}
                          className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:border-rose-300 text-[11px] text-slate-600"
                        >
                          {tpl}
                        </button>
                      ))}
                    </div>
                    <textarea
                      rows={2}
                      value={reviewNote}
                      onChange={(e) => setReviewNote(e.target.value)}
                      placeholder={t('adminNotePlaceholder')}
                      className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs"
                    />
                    <div className="flex flex-wrap items-center justify-end gap-2.5">
                      <button
                        disabled={submitting}
                        onClick={() => handleDecision('rejected')}
                        className="px-4 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200 text-xs font-semibold transition flex items-center gap-1.5"
                      >
                        <XCircle className="w-4 h-4" />
                        <span>{t('adminRejectBtn')}</span>
                      </button>
                      <button
                        disabled={submitting}
                        onClick={() => handleDecision('approved')}
                        className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 text-white text-xs font-semibold shadow-md transition flex items-center gap-1.5"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>{t('adminApproveBtn')}</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                    <div>
                      <strong>{t('kycStatusLabel')}</strong> {activeApp.status}
                    </div>
                    {activeApp.issued_guide_code && (
                      <div>
                        <strong>Guide Code:</strong>{' '}
                        <span className="font-mono font-bold text-teal-700">
                          {activeApp.issued_guide_code}
                        </span>
                      </div>
                    )}
                    {activeApp.review_note && (
                      <div>
                        <strong>Note:</strong> {activeApp.review_note}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* 点击放大查看原图遮罩 */}
      {previewImage && (
        <div
          onClick={() => setPreviewImage('')}
          className="fixed inset-0 z-[60] bg-black/85 flex items-center justify-center p-4 cursor-zoom-out"
        >
          <img
            src={previewImage}
            alt="Zoomed Document"
            className="max-w-full max-h-[90vh] object-contain rounded-2xl shadow-2xl"
          />
        </div>
      )}
    </div>
  );
}
`;
  writeFileSafe('src/components/modals/AdminReviewModal.jsx', code);
}

// ============================================================================
// 5. 补充三语词条至 src/i18n/translations.js
// ============================================================================
async function mergeKycTranslations() {
  const transPath = path.join(ROOT, 'src/i18n/translations.js');
  if (!fs.existsSync(transPath)) return;

  const mod = await import(pathToFileURL(transPath).href + '?v=' + Date.now());
  const current = mod.TRANSLATIONS || {};

  const KYC_KEYS = {
    zh: {
      kycBadgeManualReview: '人工严格核验 · 隐私加密存储',
      kycModalTitle: '认证兼职地陪资质申请',
      kycStep1Title: '1. 基础与收款',
      kycStep2Title: '2. 证件与语言',
      kycStep3Title: '3. 真人验证',
      kycCheckingStatus: '正在查询您的审核进度...',
      kycPendingTitle: '您的地陪认证申请正在人工审核中',
      kycPendingDesc: '我们的审核团队正在核验您的官方身份证明、语言资质与真人自拍照，预计 1-24 小时内完成并通知结果。',
      kycAppIdLabel: '申请单号：',
      kycStatusLabel: '当前状态：',
      kycStatusPending: '待人工审核',
      kycRejectedNoticeTitle: '上次申请未通过审核，请根据下方原因补充修改后重提：',
      kycRejectedDefaultReason: '请确保证件清晰无反光、语言证明真实有效且真人动作符合要求。',
      kycFieldFullName: '真实姓名 / 展示称呼',
      kycPlaceholderName: '例如：陈默 (Ethan)',
      kycFieldCity: '常驻服务城市',
      kycFieldDailyRate: '日薪报价 (USD/天)',
      kycFieldHasCar: '是否提供车辆服务',
      kycOptHasCar: '有车 (司机兼导游)',
      kycOptNoCar: '无车 (公共交通/徒步向导)',
      kycFieldVehicle: '车型与全险说明',
      kycFieldLanguages: '可提供服务的语言 (将要求上传对应资质证明)',
      kycLangSelectHint: '提示：您在下一步需为勾选的每门语言上传对应资质证明（如雅思/托福/JLPT/母语学历证明）',
      kycFieldBio: '个人优势与带玩特色简介',
      kycPlaceholderBio: '至少 10 字，介绍你在当地的生活经历、擅长路线、摄影或美食推荐...',
      kycBankSectionTitle: '绑定提现收款银行卡 (仅用于行程结算打款)',
      kycPrivacyBanner: '安全承诺：所有身份与语言证件均上传至私有加密存储桶，仅限官方人工审核员通过临时签名链接核验，绝不对外公开。',
      kycIdSectionTitle: '官方身份证明',
      kycIdTypeLabel: '证件类型',
      kycDocPassport: '护照 (Passport)',
      kycDocNationalId: '居民身份证 (National ID)',
      kycDocDriverLicense: '当地驾照 (Driver License)',
      kycDocResidencePermit: '当地居留卡 / 签证页',
      kycIdNumberLabel: '证件号码',
      kycIdNumberPlaceholder: '请输入与照片一致的证件号',
      kycResidencyLabel: '当地合法居留身份',
      kycResidencyStudent: '海外留学生 (合法签证)',
      kycResidencyPR: '当地永久居民 / 公民',
      kycResidencyWork: '当地工作签证 (Work Visa)',
      kycUploadIdPhotoLabel: '上传官方身份证明清晰照片',
      kycClickToUploadId: '点击上传证件主页清晰照片',
      kycUploadImgLimit: '支持 JPG / PNG / WebP，单张不超过 5MB，请确保边角完整无反光',
      kycReuploadBtn: '重新上传',
      kycLangSectionTitle: '对应语言资质证明',
      kycLangSectionDesc: '请为所选每门语言上传对应的成绩单、等级证书或母语/当地院校证明（支持图片或 PDF）：',
      kycLangCertDefaultType: '语言等级证书 / 学历证明',
      kycLangCertTypePlaceholder: '证明名称（如：雅思 7.5 / JLPT N1 / 母语）',
      kycUploadLangCertBtn: '上传「{lang}」资质证明',
      kycFileReady: '文件已就绪',
      kycRemoveBtn: '移除',
      kycPoseChallengeTitle: '防作弊真人验证动作指令',
      kycChangePoseBtn: '换一个动作',
      kycPosePeace: '请正对镜头比出 ✌️ 剪刀手势，保持面部光线清晰',
      kycPoseHoldId: '请手持您的官方身份证明放在下巴旁，正视镜头拍摄',
      kycPoseThumbsUp: '请自然微笑并在脸颊旁比出 👍 点赞手势',
      kycCameraReadyHint: '请开启前置摄像头，按上方随机动作指令实时抓拍一张真人自拍照用于人工比对。',
      kycOpenCameraBtn: '开启摄像头实时抓拍',
      kycUploadSelfieFallback: '无摄像头？上传现拍自拍',
      kycCaptureNowBtn: '立即抓拍',
      kycRetakeBtn: '重新拍摄',
      kycCameraUnsupported: '当前浏览器不支持直接调用摄像头，请点击右侧按钮上传按指令拍摄的真人自拍照。',
      kycCameraDenied: '未获取到摄像头权限，请在浏览器地址栏允许权限，或直接上传按指令拍摄的真人自拍照。',
      kycSubmittedTitle: '地陪资质已提交，等待人工审核',
      kycSubmittedDesc: '审核人员将在 1-24 小时内核对您的身份证明、语言证书与真人抓拍照。通过后系统会自动为您颁发专属地陪编号并上架服务名片！',
      kycDoneBtn: '知道了，返回主页',
      kycPrevBtn: '上一步',
      kycNextBtn: '下一步',
      kycFinalSubmitBtn: '提交人工审核',
      kycSubmittingBtn: '正在加密上传并提交...',
      kycErrNameRequired: '请填写您的真实姓名或展示称呼',
      kycErrBioRequired: '请填写至少 10 字的个人优势与带玩特色简介',
      kycErrBankRequired: '请完整填写收款银行卡信息（持卡人、发卡行、卡号）',
      kycErrIdNumRequired: '请填写您的官方证件号码',
      kycErrIdFileRequired: '请上传清晰的官方身份证明照片',
      kycErrLangCertRequired: '请上传「{lang}」对应的语言资质证明文件',
      kycErrSelfieRequired: '请先完成真人实时抓拍（或上传符合动作要求的自拍照）',
      kycSubmitFailed: '提交失败，请稍后重试',
      // 人工审核工作台
      adminFloatBtn: '审核工作台',
      adminWorkbenchTitle: '带玩 TripPal · 地陪人工审核工作台',
      adminWorkbenchSubtitle: '三证同屏核验（官方证件 + 语言证明 + 真人随机动作抓拍）',
      adminTabPending: '待审核',
      adminTabApproved: '已通过',
      adminTabRejected: '已驳回',
      adminTabAll: '全部',
      adminLoadingList: '正在加载审核队列...',
      adminEmptyList: '当前分类下暂无申请记录',
      adminSelectOneHint: '请在左侧选择一条地陪申请进行核验',
      adminZoomBtn: '查看大图',
      adminPoseLabel: '当时验证动作指令',
      adminQuickRejectBlur: '证件照片模糊或反光，请重新拍摄上传',
      adminQuickRejectLang: '语言资质证明与所选语言不符或缺少成绩信息',
      adminQuickRejectPose: '真人自拍未按随机动作指令拍摄，请重新验证',
      adminNotePlaceholder: '输入审核备注（驳回时必填，将展示给申请人）...',
      adminRejectBtn: '驳回申请',
      adminApproveBtn: '通过审核并颁发编号',
      adminRejectReasonRequired: '驳回申请时请填写具体驳回原因',
      adminApprovedToast: '已通过【{name}】的认证！专属编号：{code}',
      adminRejectedToast: '已驳回【{name}】的申请并通知修改'
    },
    en: {
      kycBadgeManualReview: 'Manual KYC Review · Encrypted Storage',
      kycModalTitle: 'Verified Local Guide Application',
      kycStep1Title: '1. Profile & Bank',
      kycStep2Title: '2. ID & Language',
      kycStep3Title: '3. Live Check',
      kycCheckingStatus: 'Checking your application status...',
      kycPendingTitle: 'Application Under Manual Review',
      kycPendingDesc: 'Our trust & safety team is verifying your official ID, language certificates, and live selfie. Review typically completes within 1–24 hours.',
      kycAppIdLabel: 'Application ID: ',
      kycStatusLabel: 'Status: ',
      kycStatusPending: 'Pending Review',
      kycRejectedNoticeTitle: 'Your previous application was returned. Please update and resubmit:',
      kycRejectedDefaultReason: 'Please ensure documents are clear, language proof matches, and selfie follows the pose.',
      kycFieldFullName: 'Full Name / Display Name',
      kycPlaceholderName: 'e.g. Ethan Chen',
      kycFieldCity: 'Base City',
      kycFieldDailyRate: 'Daily Rate (USD/day)',
      kycFieldHasCar: 'Vehicle Service',
      kycOptHasCar: 'With Car (Driver & Guide)',
      kycOptNoCar: 'No Car (Transit / Walking Guide)',
      kycFieldVehicle: 'Vehicle Model & Insurance',
      kycFieldLanguages: 'Service Languages (Qualification proof required)',
      kycLangSelectHint: 'Note: In Step 2 you will upload a certificate or proof for each selected language.',
      kycFieldBio: 'Bio & Local Specialties',
      kycPlaceholderBio: 'At least 10 characters about your local experience, routes, and specialties...',
      kycBankSectionTitle: 'Payout Bank Card (For Escrow Settlements)',
      kycPrivacyBanner: 'Privacy Guarantee: All IDs and certificates are stored in a private encrypted bucket accessible only via short-lived signed URLs for manual review.',
      kycIdSectionTitle: 'Official Identity Document',
      kycIdTypeLabel: 'Document Type',
      kycDocPassport: 'Passport',
      kycDocNationalId: 'National ID Card',
      kycDocDriverLicense: 'Local Driver License',
      kycDocResidencePermit: 'Residence Permit / Visa',
      kycIdNumberLabel: 'Document Number',
      kycIdNumberPlaceholder: 'Enter ID number matching the photo',
      kycResidencyLabel: 'Legal Local Residency Status',
      kycResidencyStudent: 'International Student (Valid Visa)',
      kycResidencyPR: 'Permanent Resident / Citizen',
      kycResidencyWork: 'Work Visa Holder',
      kycUploadIdPhotoLabel: 'Upload Clear Photo of Official ID',
      kycClickToUploadId: 'Click to upload clear ID photo',
      kycUploadImgLimit: 'JPG / PNG / WebP up to 5MB. Keep all corners visible without glare.',
      kycReuploadBtn: 'Replace',
      kycLangSectionTitle: 'Language Qualification Proofs',
      kycLangSectionDesc: 'Upload score reports, certificates (IELTS/TOEFL/JLPT/DELF), or native/university proof for each language:',
      kycLangCertDefaultType: 'Language Certificate / Degree Proof',
      kycLangCertTypePlaceholder: 'Proof name (e.g. IELTS 7.5 / JLPT N1 / Native)',
      kycUploadLangCertBtn: 'Upload "{lang}" Proof',
      kycFileReady: 'File ready',
      kycRemoveBtn: 'Remove',
      kycPoseChallengeTitle: 'Anti-Spoofing Live Verification Prompt',
      kycChangePoseBtn: 'Switch Pose',
      kycPosePeace: 'Face the camera clearly and show a ✌️ peace sign',
      kycPoseHoldId: 'Hold your official ID next to your chin and look at the camera',
      kycPoseThumbsUp: 'Smile naturally and show a 👍 thumbs-up next to your cheek',
      kycCameraReadyHint: 'Open your front camera and capture a live selfie following the random pose above.',
      kycOpenCameraBtn: 'Open Camera & Verify',
      kycUploadSelfieFallback: 'No Camera? Upload Selfie',
      kycCaptureNowBtn: 'Capture Photo',
      kycRetakeBtn: 'Retake',
      kycCameraUnsupported: 'Camera API unavailable in this browser. Please upload a fresh selfie matching the pose.',
      kycCameraDenied: 'Camera access denied. Allow camera permission or upload a selfie matching the pose.',
      kycSubmittedTitle: 'Application Submitted for Manual Review',
      kycSubmittedDesc: 'Our reviewers will verify your ID, language certificates, and live selfie within 1–24 hours. Once approved, your unique Guide Code will be issued automatically.',
      kycDoneBtn: 'Done',
      kycPrevBtn: 'Previous',
      kycNextBtn: 'Next Step',
      kycFinalSubmitBtn: 'Submit for Manual Review',
      kycSubmittingBtn: 'Encrypting & Submitting...',
      kycErrNameRequired: 'Please enter your name',
      kycErrBioRequired: 'Please write a bio of at least 10 characters',
      kycErrBankRequired: 'Please complete your payout bank card details',
      kycErrIdNumRequired: 'Please enter your official document number',
      kycErrIdFileRequired: 'Please upload a clear photo of your official ID',
      kycErrLangCertRequired: 'Please upload language qualification proof for "{lang}"',
      kycErrSelfieRequired: 'Please complete the live selfie verification first',
      kycSubmitFailed: 'Submission failed. Please try again.',
      // Admin Workbench
      adminFloatBtn: 'Review Desk',
      adminWorkbenchTitle: 'TripPal · Guide Manual Review Workbench',
      adminWorkbenchSubtitle: 'Side-by-side verification: Official ID + Language Proofs + Live Selfie',
      adminTabPending: 'Pending',
      adminTabApproved: 'Approved',
      adminTabRejected: 'Rejected',
      adminTabAll: 'All',
      adminLoadingList: 'Loading review queue...',
      adminEmptyList: 'No applications in this category',
      adminSelectOneHint: 'Select an application on the left to inspect',
      adminZoomBtn: 'Zoom',
      adminPoseLabel: 'Requested Pose',
      adminQuickRejectBlur: 'ID photo is blurry or has glare; please re-upload clearly',
      adminQuickRejectLang: 'Language proof does not match selected languages',
      adminQuickRejectPose: 'Live selfie does not match the requested verification pose',
      adminNotePlaceholder: 'Add review note (required when rejecting)...',
      adminRejectBtn: 'Reject',
      adminApproveBtn: 'Approve & Issue Guide Code',
      adminRejectReasonRequired: 'Please enter a rejection reason',
      adminApprovedToast: 'Approved {name}! Issued Guide Code: {code}',
      adminRejectedToast: 'Rejected application for {name}'
    },
    ja: {
      kycBadgeManualReview: '厳格な手動審査 · 暗号化非公開保存',
      kycModalTitle: '認定現地ガイド 資格申請',
      kycStep1Title: '1. 基本・口座',
      kycStep2Title: '2. 身分・語学',
      kycStep3Title: '3. 本人確認',
      kycCheckingStatus: '申請状況を確認中...',
      kycPendingTitle: 'ただいま運営チームが手動審査中です',
      kycPendingDesc: '公的身分証明書、語学資格証明、本人確認セルフィーを照合しています。通常 1〜24 時間以内に結果をお知らせします。',
      kycAppIdLabel: '申請番号：',
      kycStatusLabel: '審査状況：',
      kycStatusPending: '審査待ち',
      kycRejectedNoticeTitle: '前回の申請は差し戻されました。内容をご確認の上再提出してください：',
      kycRejectedDefaultReason: '鮮明な書類写真と指定ポーズの自撮りをご提出ください。',
      kycFieldFullName: '氏名 / 表示名',
      kycPlaceholderName: '例：佐藤 (Ken)',
      kycFieldCity: '活動都市',
      kycFieldDailyRate: '日額料金 (USD/日)',
      kycFieldHasCar: '車両提供の有無',
      kycOptHasCar: '車あり (ドライバー兼ガイド)',
      kycOptNoCar: '車なし (公共交通・徒歩ガイド)',
      kycFieldVehicle: '車種・保険内容',
      kycFieldLanguages: '対応言語（各言語の資格証明が必要）',
      kycLangSelectHint: '次のステップで選択した各言語の資格証明書をアップロードします。',
      kycFieldBio: '自己紹介・得意な案内',
      kycPlaceholderBio: '現地滞在歴や得意なルートを10文字以上で記入してください...',
      kycBankSectionTitle: '報酬受取用銀行カード',
      kycPrivacyBanner: 'プライバシー保護：すべての書類は非公開暗号化ストレージに保存され、審査担当者のみが一時署名URLで閲覧します。',
      kycIdSectionTitle: '公的身分証明書',
      kycIdTypeLabel: '書類の種類',
      kycDocPassport: 'パスポート',
      kycDocNationalId: 'マイナンバーカード / 身分証',
      kycDocDriverLicense: '現地運転免許証',
      kycDocResidencePermit: '在留カード / ビザ',
      kycIdNumberLabel: '証明書番号',
      kycIdNumberPlaceholder: '書類記載の番号を入力',
      kycResidencyLabel: '現地滞在資格',
      kycResidencyStudent: '留学生 (有効な学生ビザ)',
      kycResidencyPR: '永住者 / 国籍保有者',
      kycResidencyWork: '就労ビザ',
      kycUploadIdPhotoLabel: '公的身分証明書の鮮明な写真をアップロード',
      kycClickToUploadId: 'クリックして身分証写真をアップロード',
      kycUploadImgLimit: 'JPG / PNG / WebP（5MB以内）。反射せず四隅が写るように撮影してください。',
      kycReuploadBtn: '差し替え',
      kycLangSectionTitle: '対応言語の資格証明',
      kycLangSectionDesc: '選択した各言語のスコア証明書（IELTS/TOEFL/JLPT等）や学位・母語証明をアップロードしてください：',
      kycLangCertDefaultType: '語学資格証明書 / 学位証明',
      kycLangCertTypePlaceholder: '証明名（例：JLPT N1 / IELTS 7.5 / 母語）',
      kycUploadLangCertBtn: '「{lang}」の証明をアップロード',
      kycFileReady: 'アップロード準備完了',
      kycRemoveBtn: '削除',
      kycPoseChallengeTitle: 'なりすまし防止・本人確認ポーズ指示',
      kycChangePoseBtn: 'ポーズを変更',
      kycPosePeace: 'カメラに向かって ✌️ ピースサインをして顔を鮮明に撮影してください',
      kycPoseHoldId: '公的身分証明書を顎の横に持ち、正面を見て撮影してください',
      kycPoseThumbsUp: '自然な笑顔で頬の横に 👍 グッドサインを出して撮影してください',
      kycCameraReadyHint: 'フロントカメラを起動し、上記のポーズ指示に従ってリアルタイムで撮影してください。',
      kycOpenCameraBtn: 'カメラを起動して撮影',
      kycUploadSelfieFallback: 'カメラなし？自撮りをアップロード',
      kycCaptureNowBtn: '今すぐ撮影',
      kycRetakeBtn: '撮り直す',
      kycCameraUnsupported: 'お使いのブラウザはカメラ起動に非対応です。指示ポーズの自撮り写真をアップロードしてください。',
      kycCameraDenied: 'カメラ権限が拒否されました。権限を許可するか、自撮り写真をアップロードしてください。',
      kycSubmittedTitle: '申請を受け付けました（手動審査中）',
      kycSubmittedDesc: '1〜24時間以内に審査を行います。承認されると専用ガイド番号が自動発行され、ガイド一覧に掲載されます。',
      kycDoneBtn: '完了',
      kycPrevBtn: '戻る',
      kycNextBtn: '次へ',
      kycFinalSubmitBtn: '審査を申請する',
      kycSubmittingBtn: '暗号化アップロード中...',
      kycErrNameRequired: '氏名または表示名を入力してください',
      kycErrBioRequired: '自己紹介を10文字以上入力してください',
      kycErrBankRequired: '受取用銀行カード情報をすべて入力してください',
      kycErrIdNumRequired: '身分証明書番号を入力してください',
      kycErrIdFileRequired: '公的身分証明書の写真をアップロードしてください',
      kycErrLangCertRequired: '「{lang}」の語学資格証明をアップロードしてください',
      kycErrSelfieRequired: '本人確認の自撮り撮影を完了してください',
      kycSubmitFailed: '送信に失敗しました。もう一度お試しください。',
      // Admin Workbench
      adminFloatBtn: '審査デスク',
      adminWorkbenchTitle: 'TripPal · ガイド手動審査ワークベンチ',
      adminWorkbenchSubtitle: '身分証・語学証明・本人確認セルフィーを一画面で照合',
      adminTabPending: '審査待ち',
      adminTabApproved: '承認済',
      adminTabRejected: '却下済',
      adminTabAll: 'すべて',
      adminLoadingList: '申請一覧を読み込み中...',
      adminEmptyList: '該当する申請はありません',
      adminSelectOneHint: '左側から審査する申請を選択してください',
      adminZoomBtn: '拡大表示',
      adminPoseLabel: '指定ポーズ指示',
      adminQuickRejectBlur: '身分証の写真が不鮮明または反射しています',
      adminQuickRejectLang: '選択した言語と語学証明書の内容が一致しません',
      adminQuickRejectPose: '自撮り写真が指定のポーズ指示と一致していません',
      adminNotePlaceholder: '審査メモを入力（却下時は理由の記入が必須です）...',
      adminRejectBtn: '却下する',
      adminApproveBtn: '承認して番号を発行',
      adminRejectReasonRequired: '却下理由を入力してください',
      adminApprovedToast: '{name} を承認しました！発行番号：{code}',
      adminRejectedToast: '{name} の申請を却下しました'
    }
  };

  const merged = {
    zh: { ...(current.zh || {}), ...KYC_KEYS.zh },
    en: { ...(current.en || {}), ...KYC_KEYS.en },
    ja: { ...(current.ja || {}), ...KYC_KEYS.ja }
  };

  const nextContent =
    '// 自动生成：带玩 TripPal 全站多语言词典 (zh / en / ja)\n' +
    'export const TRANSLATIONS = ' +
    JSON.stringify(merged, null, 2) +
    ';\n';

  writeFileSafe('src/i18n/translations.js', nextContent);
}

// ============================================================================
// 6. 增量接入 src/App.jsx（接入 GuideVerificationModal 与 AdminReviewModal）
// ============================================================================
function patchAppJsx() {
  const appRel = findFileInSrc('App.jsx');
  if (!appRel) {
    console.warn('  [跳过] 未找到 src/App.jsx');
    return;
  }

  let code = fs.readFileSync(path.join(ROOT, appRel), 'utf8');
  const orig = code;

  // 1) 注入新组件导入（防重复）
  if (!code.includes('GuideVerificationModal')) {
    const importLines =
      "import GuideVerificationModal from './components/modals/GuideVerificationModal';\n" +
      "import AdminReviewModal from './components/modals/AdminReviewModal';\n";
    const lastImport = [...code.matchAll(/^import\s.+?;?\s*$/gm)].pop();
    if (lastImport) {
      const pos = lastImport.index + lastImport[0].length;
      code = code.slice(0, pos) + '\n' + importLines + code.slice(pos);
    } else {
      code = importLines + code;
    }
  }

  // 2) 注入审核工作台弹窗开关状态（防重复）
  if (!code.includes('showAdminReviewModal')) {
    code = code.replace(
      /(const\s*\[\s*showBecomeGuideModal\s*,\s*setShowBecomeGuideModal\s*\]\s*=\s*useState\([^)]*\);)/,
      '$1\n  const [showAdminReviewModal, setShowAdminReviewModal] = useState(false);'
    );
  }

  // 3) 将旧的 <BecomeGuideModal 升级为 <GuideVerificationModal（保留原 props 并补充 currentUser / onSubmitted）
  const hasCurrentUser = /\bcurrentUser\b/.test(code);
  const hasNotify = /\bnotify\b/.test(code);
  if (code.includes('<BecomeGuideModal')) {
    code = code.replace(
      /<BecomeGuideModal\b/g,
      '<GuideVerificationModal' +
        (hasCurrentUser ? ' currentUser={currentUser}' : '') +
        (hasNotify
          ? " onSubmitted={() => notify(t('kycSubmittedTitle'), 'success')}"
          : '')
    );
  }

  // 4) 挂载站内管理员人工审核入口（仅管理员或本地演示模式可见，且不影响移动端顶栏布局）
  const START_MARK = '{/* === TRIPPAL_KYC_ADMIN_START === */}';
  const END_MARK = '{/* === TRIPPAL_KYC_ADMIN_END === */}';

  const userExpr = hasCurrentUser ? 'currentUser' : 'null';
  const setGuidesExpr = /\bsetGuides\b/.test(code)
    ? 'onGuideApproved={(g) => setGuides((prev) => [g, ...prev])}'
    : '';
  const notifyProp = hasNotify ? 'notify={notify}' : '';

  const adminWidget = `${START_MARK}
        {((${userExpr} && (${userExpr}.role === 'admin' || String(${userExpr}.email || '').toLowerCase().includes('admin'))) || !import.meta.env.VITE_SUPABASE_URL) && (
          <button
            onClick={() => setShowAdminReviewModal(true)}
            className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-slate-900 hover:bg-teal-700 text-white text-xs font-semibold shadow-xl border border-teal-400/30 transition"
            title={t('adminWorkbenchTitle')}
          >
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse"></span>
            <span>{t('adminFloatBtn')}</span>
          </button>
        )}
        {showAdminReviewModal && (
          <AdminReviewModal
            ${setGuidesExpr}
            ${notifyProp}
            onClose={() => setShowAdminReviewModal(false)}
          />
        )}
        ${END_MARK}`;

  if (code.includes(START_MARK) && code.includes(END_MARK)) {
    const s = code.indexOf(START_MARK);
    const e = code.indexOf(END_MARK) + END_MARK.length;
    code = code.slice(0, s) + adminWidget + code.slice(e);
  } else {
    // 精准插入在主 App 返回的最外层 </div> 闭合前
    const lastDivClose = code.lastIndexOf('</div>');
    if (lastDivClose !== -1) {
      code = code.slice(0, lastDivClose) + '\n' + adminWidget + '\n      ' + code.slice(lastDivClose);
    }
  }

  if (code !== orig) {
    writeFileSafe(appRel, code);
  }
}

// ============================================================================
// 主流程
// ============================================================================
async function main() {
  console.log('============================================================');
  console.log('🚀 开始升级地陪资质上传、真人活体验证与人工审核工作台');
  console.log('============================================================');

  try {
    createVerificationSql();
    createVerificationService();
    createGuideVerificationModal();
    createAdminReviewModal();
    await mergeKycTranslations();
    patchAppJsx();

    console.log('\n✅ 升级完成！原文件已自动备份至 .patch-backup/kyc/');
    console.log('👉 第 1 步：打开 supabase/guide_verification_schema.sql 在 Supabase SQL Editor 中运行');
    console.log('👉 第 2 步：运行 npm run build && npm run dev 测试完整核验与审核流程！\n');
  } catch (err) {
    console.error('❌ 执行失败：', err);
    process.exit(1);
  }
}

main();