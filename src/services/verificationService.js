import { supabase, isSupabaseConfigured } from '../config/supabase';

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
