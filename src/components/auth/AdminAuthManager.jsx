import React, { useState, useEffect } from 'react';
import AdminLoginModal from '../modals/AdminLoginModal';
import { detectIsEnglish } from './AdminLoginTrigger';

/**
 * 全局管理员登录管理器
 * 监听登录页中「管理员登录 / Are you our employee?」按钮派发的 open-admin-login 事件
 */
export default function AdminAuthManager() {
  const [isOpen, setIsOpen] = useState(false);
  const [isEnglish, setIsEnglish] = useState(false);

  useEffect(() => {
    const handleOpenAdminLogin = (event) => {
      const fromEvent = event?.detail?.isEnglish;
      setIsEnglish(typeof fromEvent === 'boolean' ? fromEvent : detectIsEnglish());
      setIsOpen(true);
    };

    window.addEventListener('open-admin-login', handleOpenAdminLogin);
    return () => {
      window.removeEventListener('open-admin-login', handleOpenAdminLogin);
    };
  }, []);

  return (
    <AdminLoginModal
      isOpen={isOpen}
      isEnglish={isEnglish}
      onClose={() => setIsOpen(false)}
    />
  );
}
