import { useState, useCallback } from 'react';
import { authService } from '../services/authService';
import { guideService } from '../services/guideService';

export function useAuth(notify) {
  const [user, setUser] = useState(null);
  // 浏览过的论坛帖子 ID 列表（倒序，最新浏览在前）
  const [viewedPostIds, setViewedPostIds] = useState(['p-301']);
  // 联系过的地陪 ID 列表
  const [contactedGuideIds, setContactedGuideIds] = useState(['g-101', 'g-102']);
  // 联系过的非地陪普通用户列表（如帖子评论者、悬赏旅客等）
  const [contactedTravelers, setContactedTravelers] = useState([]);

  const login = useCallback(
    async ({ email, role, guideCode }) => {
      const loggedInUser = await authService.login({ email, role, guideCode });
      setUser(loggedInUser);
      notify(`登录成功！欢迎回来，${loggedInUser.name}`, 'success');
      return loggedInUser;
    },
    [notify]
  );

  const register = useCallback(
    async ({ email, name, role, city }, onGuideCreated) => {
      const { user: createdUser, createdGuide } = await authService.register({ email, name, role, city });
      setUser(createdUser);
      if (createdGuide && onGuideCreated) {
        onGuideCreated(createdGuide);
      }
      if (createdUser.role === 'guide') {
        notify(`地陪注册成功！您的专属唯一编号为：${createdUser.guide_code}（请妥善保存用于登录）`, 'success');
      } else {
        notify(`注册成功！欢迎加入自由行，${createdUser.name}`, 'success');
      }
      return createdUser;
    },
    [notify]
  );

  const logout = useCallback(async () => {
    await authService.logout();
    setUser(null);
    notify('您已安全退出登录', 'info');
  }, [notify]);

  const switchDemoRole = useCallback(async () => {
    if (!user) return;
    const nextRole = user.role === 'traveler' ? 'guide' : 'traveler';
    const switched = await authService.getDemoUserByRole(nextRole);
    setUser(switched);
    notify(`已切换至【${nextRole === 'guide' ? `认证地陪 (${switched.guide_code})` : '自由行游客'}】主页视角`, 'info');
  }, [user, notify]);

  const recordPostView = useCallback((postId) => {
    setViewedPostIds((prev) => [postId, ...prev.filter((id) => id !== postId)]);
  }, []);

  const recordContactGuide = useCallback((guideId) => {
    setContactedGuideIds((prev) => [guideId, ...prev.filter((id) => id !== guideId)]);
  }, []);

  const recordContactUser = useCallback((targetUser) => {
    if (!targetUser) return;
    if (targetUser.linked_guide_id) {
      setContactedGuideIds((prev) => [
        targetUser.linked_guide_id,
        ...prev.filter((id) => id !== targetUser.linked_guide_id)
      ]);
      return;
    }
    setContactedTravelers((prev) => [
      targetUser,
      ...prev.filter((u) => u.id !== targetUser.id)
    ]);
  }, []);

  const withdrawBalance = useCallback(() => {
    if (!user || user.role !== 'guide' || !user.account?.available_balance) return;
    const amt = user.account.available_balance;
    setUser((prev) => ({
      ...prev,
      account: {
        ...prev.account,
        available_balance: 0,
        transactions: [
          {
            id: `tx-${Date.now()}`,
            title: `提现至 ${prev.account.payout_method}`,
            date: '刚刚',
            amount: -amt,
            status: 'settled'
          },
          ...prev.account.transactions
        ]
      }
    }));
    notify(`已发起 $${amt} USD 提现申请，预计 1-2 个工作日到账！`, 'success');
  }, [user, notify]);

  const updateUserProfile = useCallback(
    async (updates, onGuideSynced) => {
      if (!user) return;
      await authService.updateProfile(user.id, updates);
      setUser((prev) => ({ ...prev, ...updates }));

      // 如果当前是认证地陪，同步更新地陪大厅里的服务名片
      if (user.role === 'guide' && user.linked_guide_id) {
        const updatedGuide = await guideService.update(user.linked_guide_id, {
          full_name: updates.name,
          city: updates.city,
          country: updates.country,
          avatar_url: updates.avatar_url,
          tagline: updates.tagline,
          daily_rate: updates.daily_rate,
          has_car: updates.has_car,
          vehicle_model: updates.vehicle_model,
          languages: updates.languages,
          tags: updates.tags,
          bio: updates.bio
        });
        if (updatedGuide && onGuideSynced) {
          onGuideSynced(updatedGuide);
        }
      }
      notify('个人资料已保存并实时同步！', 'success');
    },
    [user, notify]
  );

  return {
    user,
    login,
    register,
    logout,
    switchDemoRole,
    viewedPostIds,
    recordPostView,
    contactedGuideIds,
    contactedTravelers,
    recordContactGuide,
    recordContactUser,
    withdrawBalance,
    updateUserProfile
  };
}
