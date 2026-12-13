import React, { useState, useEffect } from 'react';
import { supabase } from '../../config/supabase';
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
