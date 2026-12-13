import { supabase, isSupabaseConfigured } from '../config/supabase';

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
