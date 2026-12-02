import { useState } from 'react';
import { bountyService, forumService } from '../services/communityService';

export function useCommunity(notify) {
  const [bounties, setBounties] = useState([]);
  const [posts, setPosts] = useState([]);

  const publishBounty = async (data) => {
    const created = await bountyService.create(data);
    setBounties((prev) => [created, ...prev]);
    notify('行程悬赏已发布，已推送给当地在线地陪！', 'success');
  };

  const submitBid = async (bountyId, bidData) => {
    const createdBid = await bountyService.addBid(bountyId, bidData);
    setBounties((prev) =>
      prev.map((b) => (b.id === bountyId ? { ...b, bids: [...b.bids, createdBid] } : b))
    );
    notify('抢单报价已发送给发布旅客！', 'success');
  };

  const publishPost = async (data) => {
    const created = await forumService.create(data);
    setPosts((prev) => [created, ...prev]);
    notify('社区攻略发布成功！', 'success');
  };

  const togglePostLike = (postId) => {
    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? {
              ...p,
              liked_by_me: !p.liked_by_me,
              likes_count: p.liked_by_me ? p.likes_count - 1 : p.likes_count + 1
            }
          : p
      )
    );
  };

  const addPostComment = (postId, text) => {
    if (!text.trim()) return;
    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? {
              ...p,
              comments: [
                ...p.comments,
                { id: `c-${Date.now()}`, user_name: '我 (当前用户)', content: text }
              ]
            }
          : p
      )
    );
    notify('评论已发表', 'success');
  };

  return {
    bounties,
    setBounties,
    posts,
    setPosts,
    publishBounty,
    submitBid,
    publishPost,
    togglePostLike,
    addPostComment
  };
}
