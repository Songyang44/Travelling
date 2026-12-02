/**
 * 将点击的任意用户名（帖子作者、评论者、悬赏发布者、地陪）解析为标准公开主页数据对象
 */
export const resolvePublicUser = (userRef, guides = []) => {
  if (!userRef) return null;

  const matchedGuide = guides.find(
    (g) =>
      (userRef.linked_guide_id && g.id === userRef.linked_guide_id) ||
      (userRef.user_id && g.user_id === userRef.user_id) ||
      (userRef.id && (g.id === userRef.id || g.user_id === userRef.id)) ||
      (userRef.name && g.full_name === userRef.name)
  );

  if (matchedGuide) {
    return {
      id: matchedGuide.user_id || matchedGuide.id,
      user_id: matchedGuide.user_id || matchedGuide.id,
      linked_guide_id: matchedGuide.id,
      name: matchedGuide.full_name,
      avatar_url: matchedGuide.avatar_url,
      role: 'guide',
      city: `${matchedGuide.country} · ${matchedGuide.city}`,
      tagline: matchedGuide.tagline,
      bio: matchedGuide.bio,
      guideData: matchedGuide
    };
  }

  const displayName = userRef.name || '自由行用户';
  const fallbackId = userRef.user_id || userRef.id || `u-public-${displayName}`;

  return {
    id: fallbackId,
    user_id: fallbackId,
    linked_guide_id: null,
    name: displayName,
    avatar_url:
      userRef.avatar_url ||
      `https://api.dicebear.com/9.x/avataaars/svg?seed=${encodeURIComponent(displayName)}`,
    role: userRef.role || 'traveler',
    city: userRef.city || '全球自由行探索者',
    tagline: '热爱深度自由行与结交同好',
    bio: userRef.bio || '喜欢在社区分享和讨论小众旅行体验，欢迎点击下方按钮私聊交流行程！',
    guideData: null
  };
};
