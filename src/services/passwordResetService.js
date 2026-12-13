/**
 * 密码找回与重置服务
 * 封装 Supabase Auth 的邮件重置与密码更新逻辑，并提供友好的中文错误提示。
 */

import { supabase } from '../config/supabase';

/**
 * 将 Supabase Auth 的常见英文错误映射为友好的中文提示
 */
function mapAuthErrorMessage(error) {
  const raw = (error?.message || '').toLowerCase();

  if (raw.includes('rate limit') || raw.includes('security purposes') || raw.includes('only request this after')) {
    return '请求过于频繁，请等待 60 秒后再试。';
  }
  if (raw.includes('invalid email') || raw.includes('unable to validate email')) {
    return '邮箱格式不正确，请检查后重新输入。';
  }
  if (raw.includes('same password') || raw.includes('different from the old password')) {
    return '新密码不能与旧密码相同，请设置一个新密码。';
  }
  if (raw.includes('at least') || raw.includes('weak password') || raw.includes('password should be')) {
    return '密码强度不足，请至少输入 8 位字符（建议包含字母与数字）。';
  }
  if (raw.includes('expired') || raw.includes('invalid') || raw.includes('auth session missing')) {
    return '重置链接已失效或已过期，请重新发送密码重置邮件。';
  }
  if (raw.includes('network') || raw.includes('fetch')) {
    return '网络连接异常，请检查网络后重试。';
  }

  return error?.message || '操作失败，请稍后重试。';
}

/**
 * 发送密码重置邮件
 * @param {string} email 用户注册邮箱
 */
export async function requestPasswordReset(email) {
  const normalizedEmail = (email || '').trim().toLowerCase();
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (!normalizedEmail || !emailRegex.test(normalizedEmail)) {
    throw new Error('请输入有效的电子邮箱地址。');
  }

  try {
    // 使用当前站点根地址作为回调地址，Supabase 会自动附带恢复凭证
    const redirectTo = window.location.origin;
    const { error } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
      redirectTo,
    });

    if (error) {
      throw new Error(mapAuthErrorMessage(error));
    }

    return { success: true, email: normalizedEmail };
  } catch (err) {
    throw new Error(mapAuthErrorMessage(err));
  }
}

/**
 * 更新当前用户的登录密码（用于用户点击重置邮件链接回到站点后）
 * @param {string} newPassword 新密码
 */
export async function updateUserPassword(newPassword) {
  if (!newPassword || newPassword.length < 8) {
    throw new Error('新密码长度至少需要 8 位字符。');
  }

  try {
    const { data, error } = await supabase.auth.updateUser({
      password: newPassword,
    });

    if (error) {
      throw new Error(mapAuthErrorMessage(error));
    }

    return { success: true, user: data?.user || null };
  } catch (err) {
    throw new Error(mapAuthErrorMessage(err));
  }
}

/**
 * 解析当前 URL 中的密码恢复状态（支持 Hash 隐式流与错误回调检测）
 */
export function parseRecoveryUrlStatus() {
  try {
    const hash = window.location.hash || '';
    const search = window.location.search || '';
    const hashParams = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
    const searchParams = new URLSearchParams(search);

    const errorCode = hashParams.get('error_code') || searchParams.get('error_code');
    const errorDesc = hashParams.get('error_description') || searchParams.get('error_description');
    const type = hashParams.get('type') || searchParams.get('type');

    if (errorCode || errorDesc) {
      const descLower = (errorDesc || '').toLowerCase();
      if (descLower.includes('expired') || errorCode === 'otp_expired' || descLower.includes('invalid')) {
        return {
          status: 'expired',
          message: '密码重置链接已过期或已被使用，请重新获取重置邮件。',
        };
      }
      return {
        status: 'error',
        message: errorDesc || '验证链接无效，请重新申请。',
      };
    }

    if (type === 'recovery') {
      return { status: 'recovery', message: '' };
    }

    return { status: 'none', message: '' };
  } catch {
    return { status: 'none', message: '' };
  }
}

/**
 * 清理地址栏中的恢复 token 参数，避免刷新后重复触发
 */
export function clearRecoveryUrlHash() {
  try {
    if (
      window.location.hash ||
      window.location.search.includes('type=recovery') ||
      window.location.search.includes('code=') ||
      window.location.search.includes('error_code=')
    ) {
      const cleanUrl = window.location.origin + window.location.pathname;
      window.history.replaceState({}, document.title, cleanUrl);
    }
  } catch {
    // 忽略浏览器历史记录 API 限制
  }
}
