import React, { useState, useEffect } from 'react';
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
  if (/\d/.test(pwd) && /[^A-Za-z0-9]/.test(pwd)) score += 1;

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
