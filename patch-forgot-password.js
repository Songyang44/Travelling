/**
 * 忘记密码与重置密码功能自动化补丁脚本
 * 运行方式: node patch-forgot-password.js
 *
 * 功能说明:
 * 1. 自动探测项目中的 Supabase 客户端配置路径
 * 2. 创建 src/services/passwordResetService.js（封装发送重置邮件、更新密码与链接状态解析）
 * 3. 创建 src/components/modals/ForgotPasswordModal.jsx（支持申请重置、60秒防刷倒计时、设置新密码与强度校验、链接过期处理）
 * 4. 创建 src/components/auth/PasswordRecoveryListener.jsx（全局监听 Supabase PASSWORD_RECOVERY 事件与自定义唤起事件）
 * 5. 自动将全局监听器挂载到 App.jsx，并在登录组件中安全注入「忘记密码？」入口按钮
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = __dirname;
const SRC_DIR = path.join(ROOT_DIR, 'src');

// ============================================================
// 工具函数：文件读写、备份与项目结构探测
// ============================================================

/**
 * 递归扫描目录中的所有指定扩展名文件
 */
function walkFiles(dir, extensions = ['.js', '.jsx', '.ts', '.tsx']) {
  const results = [];
  if (!fs.existsSync(dir)) return results;

  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (['node_modules', 'dist', 'build', '.git'].includes(entry.name)) continue;
      results.push(...walkFiles(fullPath, extensions));
    } else if (extensions.includes(path.extname(entry.name))) {
      results.push(fullPath);
    }
  }
  return results;
}

/**
 * 安全写入文件（自动创建父目录）
 */
function writeFileSafely(relativePath, content) {
  const fullPath = path.join(ROOT_DIR, relativePath);
  const dir = path.dirname(fullPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(fullPath, content, 'utf8');
  console.log(`  [写入] ${relativePath}`);
}

/**
 * 修改现有文件前自动创建 .bak 备份（仅首次备份）
 */
function backupFile(fullPath) {
  const bakPath = `${fullPath}.bak`;
  if (!fs.existsSync(bakPath) && fs.existsSync(fullPath)) {
    fs.copyFileSync(fullPath, bakPath);
  }
}

/**
 * 自动探测项目中的 Supabase 客户端文件及其导出方式
 */
function detectSupabaseClient() {
  const candidates = [
    'src/lib/supabase.js',
    'src/lib/supabase.ts',
    'src/lib/supabaseClient.js',
    'src/lib/supabaseClient.ts',
    'src/services/supabase.js',
    'src/services/supabaseClient.js',
    'src/supabaseClient.js',
    'src/supabase.js',
    'src/utils/supabase.js',
  ];

  let foundPath = null;
  for (const rel of candidates) {
    const full = path.join(ROOT_DIR, rel);
    if (fs.existsSync(full)) {
      foundPath = full;
      break;
    }
  }

  // 若常见路径未命中，则全局扫描包含 createClient 的文件
  if (!foundPath) {
    const allFiles = walkFiles(SRC_DIR);
    for (const file of allFiles) {
      const content = fs.readFileSync(file, 'utf8');
      if (content.includes('createClient(') && content.includes('@supabase/supabase-js')) {
        foundPath = file;
        break;
      }
    }
  }

  if (!foundPath) {
    throw new Error('未在 src/ 目录下找到 Supabase 客户端文件（createClient），请确认项目路径是否正确。');
  }

  const content = fs.readFileSync(foundPath, 'utf8');
  const hasNamedExport = /export\s+(const|let|var)\s+supabase\b/.test(content) || /export\s*\{[^}]*\bsupabase\b[^}]*\}/.test(content);
  const hasDefaultExport = /export\s+default\b/.test(content);

  return {
    fullPath: foundPath,
    relativePath: path.relative(ROOT_DIR, foundPath).replace(/\\/g, '/'),
    isNamedExport: hasNamedExport || !hasDefaultExport,
  };
}

/**
 * 计算从目标文件到 Supabase 客户端文件的相对导入路径
 */
function getRelativeImport(fromRelPath, toFullPath) {
  const fromDir = path.dirname(path.join(ROOT_DIR, fromRelPath));
  let rel = path.relative(fromDir, toFullPath).replace(/\\/g, '/');
  rel = rel.replace(/\.(js|jsx|ts|tsx)$/, '');
  if (!rel.startsWith('.')) {
    rel = './' + rel;
  }
  return rel;
}

// ============================================================
// 1. 生成密码找回服务: src/services/passwordResetService.js
// ============================================================

function createPasswordResetService(supabaseInfo) {
  const targetRelPath = 'src/services/passwordResetService.js';
  const supabaseImportPath = getRelativeImport(targetRelPath, supabaseInfo.fullPath);
  const importStatement = supabaseInfo.isNamedExport
    ? `import { supabase } from '${supabaseImportPath}';`
    : `import supabase from '${supabaseImportPath}';`;

  const content = `/**
 * 密码找回与重置服务
 * 封装 Supabase Auth 的邮件重置与密码更新逻辑，并提供友好的中文错误提示。
 */

${importStatement}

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
  const emailRegex = /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/;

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
`;

  writeFileSafely(targetRelPath, content);
}

// ============================================================
// 2. 生成忘记密码与重置密码弹窗: ForgotPasswordModal.jsx
// ============================================================

function createForgotPasswordModal() {
  const targetRelPath = 'src/components/modals/ForgotPasswordModal.jsx';

  const content = `import React, { useState, useEffect } from 'react';
import {
  requestPasswordReset,
  updateUserPassword,
  clearRecoveryUrlHash,
} from '../../services/passwordResetService';

/**
 * 计算密码强度（0-4分）
 */
function evaluatePasswordStrength(pwd) {
  if (!pwd) return { score: 0, label: '', color: 'bg-slate-200' };
  let score = 0;
  if (pwd.length >= 8) score += 1;
  if (pwd.length >= 12) score += 1;
  if (/[a-z]/.test(pwd) && /[A-Z]/.test(pwd)) score += 1;
  if (/\\d/.test(pwd) && /[^A-Za-z0-9]/.test(pwd)) score += 1;

  if (score <= 1) return { score: 1, label: '较弱', color: 'bg-rose-500' };
  if (score === 2) return { score: 2, label: '一般', color: 'bg-amber-500' };
  if (score === 3) return { score: 3, label: '良好', color: 'bg-emerald-500' };
  return { score: 4, label: '极强', color: 'bg-emerald-600' };
}

/**
 * 忘记密码与重置密码弹窗
 * 支持五种视图模式：
 * - request: 输入邮箱发送重置链接
 * - sent: 邮件已发送（含 60 秒重发倒计时）
 * - reset: 点击邮件链接后设置新密码
 * - success: 密码修改成功
 * - expired: 重置链接已过期或无效
 */
export default function ForgotPasswordModal({
  isOpen,
  initialMode = 'request',
  initialEmail = '',
  initialMessage = '',
  onClose,
}) {
  const [mode, setMode] = useState(initialMode);
  const [email, setEmail] = useState(initialEmail);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPwd, setShowNewPwd] = useState(false);
  const [showConfirmPwd, setShowConfirmPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [cooldown, setCooldown] = useState(0);

  // 打开弹窗或外部切换模式时同步状态
  useEffect(() => {
    if (isOpen) {
      setMode(initialMode || 'request');
      setEmail(initialEmail || '');
      setNewPassword('');
      setConfirmPassword('');
      setShowNewPwd(false);
      setShowConfirmPwd(false);
      setError(initialMode === 'expired' ? initialMessage || '' : '');
    }
  }, [isOpen, initialMode, initialEmail, initialMessage]);

  // 60 秒防刷重发倒计时
  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  // ESC 键关闭弹窗
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !loading) {
        handleClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, loading]);

  if (!isOpen) return null;

  const strength = evaluatePasswordStrength(newPassword);

  const handleClose = () => {
    if (loading) return;
    if (mode === 'expired' || mode === 'success') {
      clearRecoveryUrlHash();
    }
    onClose?.();
  };

  // 发送密码重置邮件
  const handleSendResetEmail = async (e) => {
    if (e) e.preventDefault();
    if (loading || cooldown > 0) return;

    setError('');
    setLoading(true);
    try {
      const result = await requestPasswordReset(email);
      setEmail(result.email);
      setCooldown(60);
      setMode('sent');
    } catch (err) {
      setError(err?.message || '发送失败，请稍后重试。');
    } finally {
      setLoading(false);
    }
  };

  // 提交新密码
  const handleUpdatePassword = async (e) => {
    e.preventDefault();
    if (loading) return;

    setError('');
    if (newPassword.length < 8) {
      setError('新密码长度至少需要 8 位字符。');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('两次输入的密码不一致，请重新确认。');
      return;
    }

    setLoading(true);
    try {
      await updateUserPassword(newPassword);
      clearRecoveryUrlHash();
      setMode('success');
    } catch (err) {
      setError(err?.message || '密码更新失败，请重试。');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="relative w-full max-w-md rounded-2xl bg-white shadow-2xl border border-slate-100 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 顶部关闭按钮 */}
        <button
          type="button"
          onClick={handleClose}
          disabled={loading}
          aria-label="关闭弹窗"
          className="absolute right-4 top-4 rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors"
        >
          <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>

        <div className="p-6 sm:p-7">
          {/* 模式 1：申请重置密码 */}
          {mode === 'request' && (
            <>
              <div className="mb-5">
                <div className="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                  <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
                  </svg>
                </div>
                <h3 className="text-xl font-bold text-slate-900">找回密码</h3>
                <p className="mt-1 text-sm text-slate-500">
                  输入您注册时使用的电子邮箱，我们将向您发送一封密码重置邮件。
                </p>
              </div>

              {error && (
                <div className="mb-4 rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-sm text-rose-600">
                  {error}
                </div>
              )}

              <form onSubmit={handleSendResetEmail} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">
                    注册邮箱
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    autoFocus
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading || !email.trim()}
                  className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
                >
                  {loading ? '正在发送邮件...' : '发送重置邮件'}
                </button>
              </form>
            </>
          )}

          {/* 模式 2：邮件发送成功 */}
          {mode === 'sent' && (
            <div className="text-center py-2">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                <svg className="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                </svg>
              </div>
              <h3 className="text-xl font-bold text-slate-900">重置邮件已发送</h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                我们已向 <span className="font-semibold text-slate-900">{email}</span> 发送了密码重置链接。请查收邮件（如未收到，请检查垃圾邮件箱）。
              </p>

              {error && (
                <div className="mt-4 rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2 text-sm text-rose-600 text-left">
                  {error}
                </div>
              )}

              <div className="mt-6 flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={handleSendResetEmail}
                  disabled={loading || cooldown > 0}
                  className="w-full rounded-xl border border-slate-200 bg-white py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
                >
                  {cooldown > 0 ? cooldown + ' 秒后可重新发送' : loading ? '正在重新发送...' : '重新发送邮件'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setMode('request');
                  }}
                  className="text-xs font-medium text-emerald-600 hover:text-emerald-700 hover:underline py-1"
                >
                  更换其他邮箱
                </button>
              </div>
            </div>
          )}

          {/* 模式 3：设置新密码 */}
          {mode === 'reset' && (
            <>
              <div className="mb-5">
                <div className="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                  <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                  </svg>
                </div>
                <h3 className="text-xl font-bold text-slate-900">设置新密码</h3>
                <p className="mt-1 text-sm text-slate-500">
                  请输入您的新密码，长度不少于 8 位字符。
                </p>
              </div>

              {error && (
                <div className="mb-4 rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-sm text-rose-600">
                  {error}
                </div>
              )}

              <form onSubmit={handleUpdatePassword} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">
                    新密码
                  </label>
                  <div className="relative">
                    <input
                      type={showNewPwd ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="至少 8 位字符"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 pr-12 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPwd((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-500 hover:text-slate-700"
                    >
                      {showNewPwd ? '隐藏' : '显示'}
                    </button>
                  </div>

                  {/* 实时密码强度条 */}
                  {newPassword && (
                    <div className="mt-2">
                      <div className="flex gap-1.5 h-1.5">
                        {[1, 2, 3, 4].map((level) => (
                          <div
                            key={level}
                            className={
                              'flex-1 rounded-full transition-colors ' +
                              (strength.score >= level ? strength.color : 'bg-slate-200')
                            }
                          />
                        ))}
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        密码强度：<span className="font-medium text-slate-700">{strength.label}</span>
                      </p>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">
                    确认新密码
                  </label>
                  <div className="relative">
                    <input
                      type={showConfirmPwd ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="再次输入新密码"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 pr-12 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPwd((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-500 hover:text-slate-700"
                    >
                      {showConfirmPwd ? '隐藏' : '显示'}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading || !newPassword || !confirmPassword}
                  className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
                >
                  {loading ? '正在保存新密码...' : '确认修改密码'}
                </button>
              </form>
            </>
          )}

          {/* 模式 4：密码修改成功 */}
          {mode === 'success' && (
            <div className="text-center py-2">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                <svg className="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <h3 className="text-xl font-bold text-slate-900">密码修改成功</h3>
              <p className="mt-2 text-sm text-slate-600">
                您的登录密码已更新，现在可以使用新密码继续使用服务。
              </p>
              <button
                type="button"
                onClick={handleClose}
                className="mt-6 w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 transition-colors"
              >
                完成并返回
              </button>
            </div>
          )}

          {/* 模式 5：链接过期或无效 */}
          {mode === 'expired' && (
            <div className="text-center py-2">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-amber-50 text-amber-600">
                <svg className="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              </div>
              <h3 className="text-xl font-bold text-slate-900">重置链接已失效</h3>
              <p className="mt-2 text-sm text-slate-600">
                {error || '该密码重置链接已过期或已被使用，请重新发送重置邮件。'}
              </p>
              <button
                type="button"
                onClick={() => {
                  clearRecoveryUrlHash();
                  setError('');
                  setMode('request');
                }}
                className="mt-6 w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 transition-colors"
              >
                重新获取重置邮件
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
`;

  writeFileSafely(targetRelPath, content);
}

// ============================================================
// 3. 生成全局密码恢复监听器: PasswordRecoveryListener.jsx
// ============================================================

function createPasswordRecoveryListener(supabaseInfo) {
  const targetRelPath = 'src/components/auth/PasswordRecoveryListener.jsx';
  const supabaseImportPath = getRelativeImport(targetRelPath, supabaseInfo.fullPath);
  const importStatement = supabaseInfo.isNamedExport
    ? `import { supabase } from '${supabaseImportPath}';`
    : `import supabase from '${supabaseImportPath}';`;

  const content = `import React, { useState, useEffect } from 'react';
${importStatement}
import ForgotPasswordModal from '../modals/ForgotPasswordModal';
import { parseRecoveryUrlStatus } from '../../services/passwordResetService';

/**
 * 全局密码找回与恢复监听器
 * 1. 监听页面自定义事件 open-forgot-password（由登录表单中的「忘记密码？」按钮触发）
 * 2. 监听 Supabase Auth 的 PASSWORD_RECOVERY 事件（用户点击重置邮件链接回到站点时自动触发）
 * 3. 解析 URL 中的错误/过期状态，自动引导用户重新申请重置邮件
 */
export default function PasswordRecoveryListener() {
  const [isOpen, setIsOpen] = useState(false);
  const [mode, setMode] = useState('request');
  const [prefillEmail, setPrefillEmail] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  useEffect(() => {
    // 1. 页面初始化时检查 URL 中是否携带恢复参数或链接过期错误
    const urlStatus = parseRecoveryUrlStatus();
    if (urlStatus.status === 'expired' || urlStatus.status === 'error') {
      setMode('expired');
      setStatusMessage(urlStatus.message);
      setIsOpen(true);
    } else if (urlStatus.status === 'recovery') {
      setMode('reset');
      setStatusMessage('');
      setIsOpen(true);
    }

    // 2. 监听 Supabase Auth 状态变化，捕获 PASSWORD_RECOVERY 事件
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        setMode('reset');
        setStatusMessage('');
        setIsOpen(true);
      }
    });

    // 3. 监听登录弹窗派发的自定义事件 open-forgot-password
    const handleOpenForgotModal = (event) => {
      const emailFromEvent = event?.detail?.email || '';
      setPrefillEmail(emailFromEvent);
      setMode('request');
      setStatusMessage('');
      setIsOpen(true);
    };

    window.addEventListener('open-forgot-password', handleOpenForgotModal);

    return () => {
      subscription?.unsubscribe();
      window.removeEventListener('open-forgot-password', handleOpenForgotModal);
    };
  }, []);

  return (
    <ForgotPasswordModal
      isOpen={isOpen}
      initialMode={mode}
      initialEmail={prefillEmail}
      initialMessage={statusMessage}
      onClose={() => setIsOpen(false)}
    />
  );
}
`;

  writeFileSafely(targetRelPath, content);
}

// ============================================================
// 4. 自动挂载到 App.jsx 并向登录弹窗注入「忘记密码？」入口
// ============================================================

/**
 * 将 <PasswordRecoveryListener /> 自动挂载到 App.jsx / App.tsx
 */
function patchAppFile() {
  const candidates = ['src/App.jsx', 'src/App.tsx', 'src/App.js'];
  let appRelPath = null;
  for (const rel of candidates) {
    if (fs.existsSync(path.join(ROOT_DIR, rel))) {
      appRelPath = rel;
      break;
    }
  }

  if (!appRelPath) {
    console.log('  [跳过] 未找到 src/App.jsx，请手动挂载 <PasswordRecoveryListener />。');
    return false;
  }

  const fullPath = path.join(ROOT_DIR, appRelPath);
  let content = fs.readFileSync(fullPath, 'utf8');

  if (content.includes('PasswordRecoveryListener')) {
    console.log(`  [跳过] ${appRelPath} 已挂载 PasswordRecoveryListener。`);
    return true;
  }

  backupFile(fullPath);

  // 添加 import 语句（放在最后一个 import 之后）
  const importLine = `import PasswordRecoveryListener from './components/auth/PasswordRecoveryListener';`;
  const importMatches = [...content.matchAll(/^import\s+[\s\S]*?;?\s*$/gm)];
  if (importMatches.length > 0) {
    const lastMatch = importMatches[importMatches.length - 1];
    const insertPos = lastMatch.index + lastMatch[0].length;
    content = content.slice(0, insertPos) + '\n' + importLine + content.slice(insertPos);
  } else {
    content = importLine + '\n' + content;
  }

  // 在最后一个 return (...) 的根闭合标签前挂载 <PasswordRecoveryListener />（兼容末尾的 export default）
  const fragmentEndRegex = /(<\/>\s*\)\s*;?\s*\})(\s*(?:export\s+default\s+[A-Za-z0-9_]+\s*;?\s*)?)$/;
  const returnEndRegex = /(<\/[A-Za-z0-9_.]*>\s*\)\s*;?\s*\})(\s*(?:export\s+default\s+[A-Za-z0-9_]+\s*;?\s*)?)$/;

  if (fragmentEndRegex.test(content)) {
    content = content.replace(fragmentEndRegex, '      <PasswordRecoveryListener />\n    $1$2');
  } else if (returnEndRegex.test(content)) {
    content = content.replace(returnEndRegex, '      <PasswordRecoveryListener />\n    $1$2');
  } else {
    console.log(`  [提示] ${appRelPath} 结构较特殊，已添加 import，请手动在 JSX 根节点内放入 <PasswordRecoveryListener />。`);
    fs.writeFileSync(fullPath, content, 'utf8');
    return false;
  }

  fs.writeFileSync(fullPath, content, 'utf8');
  console.log(`  [更新] ${appRelPath}（已挂载全局 PasswordRecoveryListener）`);
  return true;
}

/**
 * 扫描并向登录弹窗/页面自动注入「忘记密码？」入口按钮
 */
function patchLoginModal() {
  const allFiles = walkFiles(SRC_DIR, ['.jsx', '.tsx', '.js']);
  const loginFiles = [];

  for (const file of allFiles) {
    const normalized = file.replace(/\\/g, '/');
    // 跳过刚刚生成的组件和纯逻辑服务目录
    if (
      normalized.includes('ForgotPasswordModal') ||
      normalized.includes('PasswordRecoveryListener') ||
      normalized.includes('/services/')
    ) {
      continue;
    }

    const content = fs.readFileSync(file, 'utf8');
    const fileName = path.basename(file).toLowerCase();

    // 兼容静态 type="password"、单引号、以及带眼睛切换的动态表达式 type={show ? 'text' : 'password'}
    const hasPasswordInput =
      /type\s*=\s*(?:"password"|'password'|\{[^}]*['"]password['"][^}]*\})/i.test(content) ||
      /autoComplete\s*=\s*["']current-password["']/i.test(content);

    const hasLoginKeyword =
      /signInWithPassword|登录|Sign\s*In|Log\s*in/i.test(content) ||
      /auth|login|signin/i.test(fileName);

    if (hasPasswordInput && hasLoginKeyword) {
      loginFiles.push(file);
    }
  }

  if (loginFiles.length === 0) {
    console.log('  [提示] 未自动识别到登录组件，你可以手动在登录表单中添加以下按钮：');
    console.log('         <button type="button" onClick={() => window.dispatchEvent(new CustomEvent("open-forgot-password"))}>忘记密码？</button>');
    return;
  }

  for (const file of loginFiles) {
    const relPath = path.relative(ROOT_DIR, file).replace(/\\/g, '/');
    let content = fs.readFileSync(file, 'utf8');

    if (content.includes('open-forgot-password')) {
      console.log(`  [跳过] ${relPath} 已包含忘记密码入口。`);
      continue;
    }

    // 检测当前组件中是否有名为 email 的状态变量，用于点击时自动带入邮箱
    const hasEmailState = /\bemail\b/.test(content);
    const dispatchSnippet = hasEmailState
      ? `window.dispatchEvent(new CustomEvent('open-forgot-password', { detail: { email: typeof email === 'string' ? email : '' } }))`
      : `window.dispatchEvent(new CustomEvent('open-forgot-password'))`;

    const forgotButtonJSX = `
              <div className="flex justify-end mt-1.5">
                <button
                  type="button"
                  onClick={() => ${dispatchSnippet}}
                  className="text-xs font-medium text-emerald-600 hover:text-emerald-700 hover:underline transition-colors"
                >
                  忘记密码？
                </button>
              </div>`;

    // 优先匹配包含密码框的 relative 容器（避免破坏“显示/隐藏密码”图标的垂直居中）
    const relativeWrapperRegex =
      /(<div[^>]*relative[^>]*>(?:(?!<div)[\s\S])*?<input[\s\S]*?type\s*=\s*(?:"password"|'password'|\{[^}]*['"]password['"][^}]*\})[\s\S]*?\/>(?:(?!<div)[\s\S])*?<\/div>)/i;
    // 次选直接匹配密码输入框 <input ... />
    const passwordInputRegex =
      /(<input[\s\S]*?type\s*=\s*(?:"password"|'password'|\{[^}]*['"]password['"][^}]*\})[\s\S]*?\/>)/i;
    // 兜底匹配表单提交按钮，在其上方插入
    const submitBtnRegex = /(<button[\s\S]*?type\s*=\s*["']submit["'][\s\S]*?>)/i;

    let updated = false;
    if (relativeWrapperRegex.test(content)) {
      backupFile(file);
      content = content.replace(relativeWrapperRegex, `$1${forgotButtonJSX}`);
      updated = true;
    } else if (passwordInputRegex.test(content)) {
      backupFile(file);
      content = content.replace(passwordInputRegex, `$1${forgotButtonJSX}`);
      updated = true;
    } else if (submitBtnRegex.test(content)) {
      backupFile(file);
      content = content.replace(submitBtnRegex, `${forgotButtonJSX}\n              $1`);
      updated = true;
    }

    if (updated) {
      fs.writeFileSync(fullPathOrFile(file), content, 'utf8');
      console.log(`  [更新] ${relPath}（已自动注入「忘记密码？」按钮）`);
    } else {
      console.log(`  [提示] 在 ${relPath} 中未定位到插入位置，请把该文件内容发给我来精准定位。`);
    }
  }
}

function fullPathOrFile(file) {
  return file;
}

// ============================================================
// 主流程执行
// ============================================================

function main() {
  console.log('============================================================');
  console.log('🔑 开始接入「忘记密码与重置密码」完整流程');
  console.log('============================================================');

  try {
    const supabaseInfo = detectSupabaseClient();
    console.log(`  [探测] 已找到 Supabase 客户端: ${supabaseInfo.relativePath}`);

    createPasswordResetService(supabaseInfo);
    createForgotPasswordModal();
    createPasswordRecoveryListener(supabaseInfo);
    patchAppFile();
    patchLoginModal();

    console.log('============================================================');
    console.log('✅ 忘记密码与重置密码功能接入完成！');
    console.log('------------------------------------------------------------');
    console.log('📌 重要提醒（Supabase 后台配置）：');
    console.log('   请前往 Supabase Dashboard -> Authentication -> URL Configuration');
    console.log('   在 Redirect URLs 中添加你的本地开发地址（如 http://localhost:5173）');
    console.log('   以及线上域名，否则重置邮件链接可能会被拦截。');
    console.log('============================================================');
  } catch (err) {
    console.error('❌ 执行失败：', err.message || err);
    process.exit(1);
  }
}

main();