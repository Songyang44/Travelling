/**
 * 管理员登录与权限校验服务
 * 支持通过以下任一方式识别管理员身份：
 * 1. Supabase Auth 的 app_metadata.role === 'admin' 或 user_metadata.role === 'admin'
 * 2. profiles 表中 role === 'admin' 或 is_admin === true
 * 3. 前端环境变量 VITE_ADMIN_EMAILS（逗号分隔的管理员邮箱白名单）
 */

import { supabase } from '../config/supabase';

const ADMIN_EVENT_NAME = 'admin-auth-changed';

/**
 * 读取 .env 中配置的管理员邮箱白名单（可选）
 */
function getConfiguredAdminEmails() {
  try {
    const raw = import.meta?.env?.VITE_ADMIN_EMAILS || '';
    return raw
      .split(',')
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean);
  } catch {
    return [];
  }
}

/**
 * 判断指定 Supabase 用户是否拥有管理员权限
 */
export async function verifyUserIsAdmin(user) {
  if (!user) return false;

  // 1. 检查 Auth Metadata
  const metaRole = (user.app_metadata?.role || user.user_metadata?.role || '').toLowerCase();
  if (metaRole === 'admin' || metaRole === 'super_admin' || metaRole === 'reviewer') {
    return true;
  }

  // 2. 检查环境变量白名单
  const adminEmails = getConfiguredAdminEmails();
  const userEmail = (user.email || '').toLowerCase();
  if (userEmail && adminEmails.includes(userEmail)) {
    return true;
  }

  // 3. 查询 profiles 表（容错处理：不同项目字段名可能为 role 或 is_admin）
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle();

    if (!error && data) {
      const profileRole = String(data.role || '').toLowerCase();
      if (
        data.is_admin === true ||
        profileRole === 'admin' ||
        profileRole === 'super_admin' ||
        profileRole === 'reviewer'
      ) {
        return true;
      }
    }
  } catch {
    // 忽略表结构差异导致的异常
  }

  return false;
}

/**
 * 广播管理员登录状态变更，通知所有 <AdminOnly> 组件刷新显示状态
 */
export function broadcastAdminAuthState(isAdmin, user = null) {
  try {
    window.dispatchEvent(
      new CustomEvent(ADMIN_EVENT_NAME, {
        detail: { isAdmin: Boolean(isAdmin), user },
      })
    );
  } catch {
    // 忽略非浏览器环境异常
  }
}

/**
 * 检查当前已登录会话是否为管理员
 */
export async function checkCurrentUserIsAdmin() {
  try {
    const { data } = await supabase.auth.getUser();
    const user = data?.user || null;
    if (!user) return { isAdmin: false, user: null };
    const isAdmin = await verifyUserIsAdmin(user);
    return { isAdmin, user };
  } catch {
    return { isAdmin: false, user: null };
  }
}

/**
 * 管理员账号密码登录
 */
export async function signInAsAdmin(email, password, isEnglish = false) {
  const normalizedEmail = (email || '').trim().toLowerCase();
  if (!normalizedEmail || !password) {
    throw new Error(
      isEnglish
        ? 'Please enter both your employee email and password.'
        : '请输入管理员邮箱和密码。'
    );
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email: normalizedEmail,
    password,
  });

  if (error) {
    const msg = (error.message || '').toLowerCase();
    if (msg.includes('invalid login credentials')) {
      throw new Error(
        isEnglish
          ? 'Invalid email or password.'
          : '管理员邮箱或密码错误，请重新输入。'
      );
    }
    throw new Error(error.message || (isEnglish ? 'Login failed.' : '登录失败，请稍后重试。'));
  }

  const user = data?.user;
  const isAdmin = await verifyUserIsAdmin(user);

  if (!isAdmin) {
    // 非管理员账号禁止通过管理员通道进入，立即退出当前会话
    await supabase.auth.signOut();
    broadcastAdminAuthState(false, null);
    throw new Error(
      isEnglish
        ? 'This account does not have administrator privileges.'
        : '该账号没有管理员审核权限（请在 profiles 表将 role 设为 admin 或配置 VITE_ADMIN_EMAILS）。'
    );
  }

  broadcastAdminAuthState(true, user);
  return { success: true, user };
}

/**
 * 订阅管理员权限状态变更
 */
export function subscribeAdminAuth(callback) {
  let active = true;

  const refresh = async () => {
    const result = await checkCurrentUserIsAdmin();
    if (active) {
      callback(result.isAdmin, result.user);
    }
  };

  refresh();

  const {
    data: { subscription },
  } = supabase.auth.onAuthStateChange((_event, session) => {
    if (!session?.user) {
      if (active) callback(false, null);
      return;
    }
    verifyUserIsAdmin(session.user).then((isAdmin) => {
      if (active) callback(isAdmin, session.user);
    });
  });

  const handleCustomEvent = (event) => {
    if (active && event?.detail) {
      callback(Boolean(event.detail.isAdmin), event.detail.user || null);
    }
  };

  window.addEventListener(ADMIN_EVENT_NAME, handleCustomEvent);

  return () => {
    active = false;
    subscription?.unsubscribe();
    window.removeEventListener(ADMIN_EVENT_NAME, handleCustomEvent);
  };
}
