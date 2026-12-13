import React, { useState, useEffect } from 'react';
import { subscribeAdminAuth } from '../../services/adminAuthService';

/**
 * 管理员权限守卫组件
 * 平时完全隐藏内部包裹的审核入口，仅在管理员账号登录成功后才渲染显示。
 */
export default function AdminOnly({ children }) {
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    const unsubscribe = subscribeAdminAuth((adminStatus) => {
      setIsAdmin(adminStatus);
    });
    return unsubscribe;
  }, []);

  if (!isAdmin) return null;
  return <>{children}</>;
}
