import { supabase, isSupabaseConfigured, supabaseConfig } from '../config/supabase';

// 官方全球目的地百科（客观旅行参考资料，保留作为常驻知识库）
export const OFFICIAL_DESTINATIONS = [
  {
    id: 'd-401',
    city: '奥克兰',
    english_name: 'Auckland',
    country: '新西兰 · 北岛',
    cover_url: 'https://images.unsplash.com/photo-1507699622108-4be3abd695ad?w=800&auto=format&fit=crop&q=80',
    best_months: ['12月', '1月', '2月', '3月'],
    season_summary: '12月 - 次年2月为南半球盛夏，阳光充沛、海水温暖，最适合出海观鲸、怀赫科岛品酒与黑沙滩日落徒步。',
    festivals: [
      { name: '奥克兰元宵灯节 (Lantern Festival)', date: '每年 2月', highlight: '南半球规模最大的文化庆典与烟花秀' },
      { name: '海港帆船节 (Anniversary Regatta)', date: '每年 1月底', highlight: '“千帆之都”数百艘帆船同框竞渡' }
    ],
    essential_tips: '市区公交可使用 AT HOP 卡；前往周边黑沙滩、霍比特村建议预约有车地陪，新西兰右舵靠左行驶需格外留意。'
  },
  {
    id: 'd-402',
    city: '京都',
    english_name: 'Kyoto',
    country: '日本 · 关西',
    cover_url: 'https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?w=800&auto=format&fit=crop&q=80',
    best_months: ['3月', '4月', '11月', '12月'],
    season_summary: '3月下旬-4月中旬为樱花季，11月中旬-12月初为红叶季，古刹与自然色彩交融，是京都颜值巅峰。',
    festivals: [
      { name: '京都祇园祭 (Gion Matsuri)', date: '每年 7月1日-31日', highlight: '日本三大祭典之一，华丽山鉾花车巡行' },
      { name: '岚山花灯路', date: '每年 12月', highlight: '竹林小径与渡月桥梦幻夜间点灯' }
    ],
    essential_tips: '怀石料理与人气烧肉店需提前2-4周日语电话预约；京都市内巴士旺季易堵车，建议地铁+步行结合。'
  },
  {
    id: 'd-403',
    city: '皇后镇',
    english_name: 'Queenstown',
    country: '新西兰 · 南岛',
    cover_url: 'https://images.unsplash.com/photo-1589802829985-817e51171b92?w=800&auto=format&fit=crop&q=80',
    best_months: ['6月', '7月', '8月', '12月', '1月'],
    season_summary: '四季皆宜：6-8月为世界级南半球反季滑雪胜地；11-4月适合高空跳伞、喷射快艇与高山徒步。',
    festivals: [
      { name: '皇后镇冬季嘉年华', date: '每年 6月下旬', highlight: '雪山派对、烟花秀与冰上趣味赛' },
      { name: '箭镇金秋节 (Arrowtown Autumn)', date: '每年 4月下旬', highlight: '南半球最绚烂的五彩秋叶盛典' }
    ],
    essential_tips: '跳伞与滑翔伞受高空风速影响大，务必安排在抵达皇后镇的前两天，留出天气改期余地。'
  },
  {
    id: 'd-404',
    city: '雷克雅未克',
    english_name: 'Reykjavik',
    country: '冰岛 · 首都圈',
    cover_url: 'https://images.unsplash.com/photo-1529963183134-61a90db47eaf?w=800&auto=format&fit=crop&q=80',
    best_months: ['9月', '10月', '11月', '2月', '3月'],
    season_summary: '9月至次年3月黑夜漫长，是观测北极光与探秘蓝冰洞的最佳窗口；6-8月则为午夜阳光与自驾环岛季。',
    festivals: [
      { name: '冰岛电波音乐节 (Iceland Airwaves)', date: '每年 11月', highlight: '全球独立音乐人在极光之城狂欢' },
      { name: '雷克雅未克冬季灯光节', date: '每年 2月初', highlight: '全城艺术灯光装置与免费博物馆之夜' }
    ],
    essential_tips: '冬季冰岛路面暗冰多、横风强，强烈建议雇佣熟悉本地路况的四驱车地陪担任司机兼向导。'
  }
];

// 兼容旧导入：所有业务集合清空为空数组，仅保留官方百科
export const INITIAL_DB = {
  guides: [],
  bounties: [],
  posts: [],
  bookings: [],
  destinations: OFFICIAL_DESTINATIONS
};

export { supabaseConfig };

function formatRelativeDate(iso) {
  if (!iso) return '刚刚';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString();
}

export const apiService = {
  // 1. 获取全部已通过审核的真实地陪
  async fetchGuides() {
    if (!isSupabaseConfigured || !supabase) return [];
    try {
      const { data, error } = await supabase
        .from('guides')
        .select('*')
        .order('rating', { ascending: false });
      if (error || !Array.isArray(data)) return [];
      return data.map((g) => ({
        ...g,
        rating: Number(g.rating ?? 5.0),
        review_count: Number(g.review_count ?? 0),
        daily_rate: Number(g.daily_rate ?? 150),
        languages: Array.isArray(g.languages) ? g.languages : ['中文'],
        tags: Array.isArray(g.tags) ? g.tags : []
      }));
    } catch {
      return [];
    }
  },

  // 2. 创建真实地陪记录
  async createGuide(payload) {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error('Supabase 未连接，无法创建地陪资料');
    }
    const { data: authData } = await supabase.auth.getUser();
    const uid = authData?.user?.id || payload.user_id || null;
    const { data, error } = await supabase
      .from('guides')
      .insert([{ ...payload, user_id: uid }])
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  },

  // 3. 更新真实地陪名片资料
  async updateGuide(guideId, updates) {
    if (!isSupabaseConfigured || !supabase || !guideId) return null;
    const { data, error } = await supabase
      .from('guides')
      .update(updates)
      .eq('id', guideId)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  },

  // 4. 获取当前登录用户的真实托管订单
  async fetchBookings(userId) {
    if (!isSupabaseConfigured || !supabase) return [];
    try {
      let uid = userId;
      if (!uid) {
        const { data: authData } = await supabase.auth.getUser();
        uid = authData?.user?.id;
      }
      if (!uid) return [];
      const { data, error } = await supabase
        .from('bookings')
        .select('*')
        .or('traveler_id.eq.' + uid + ',guide_user_id.eq.' + uid)
        .order('created_at', { ascending: false });
      if (error || !Array.isArray(data)) return [];
      return data;
    } catch {
      return [];
    }
  },

  // 5. 创建真实资金托管订单
  async createBooking(bookingPayload) {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error('请先连接 Supabase 云端数据库');
    }
    const { data: authData } = await supabase.auth.getUser();
    const authUser = authData?.user;
    if (!authUser) {
      throw new Error('请先登录后再预约地陪');
    }

    const row = {
      traveler_id: authUser.id,
      traveler_name: bookingPayload.traveler_name || authUser.user_metadata?.name || authUser.email,
      guide_id: bookingPayload.guide_id || null,
      guide_user_id: bookingPayload.guide_user_id || null,
      guide_name: bookingPayload.guide_name,
      city: bookingPayload.city,
      start_date: bookingPayload.start_date,
      days: Number(bookingPayload.days) || 1,
      total_amount: Number(bookingPayload.total_amount) || 0,
      notes: bookingPayload.notes || '',
      status: 'escrow_held'
    };

    const { data, error } = await supabase
      .from('bookings')
      .insert([row])
      .select()
      .single();
    if (error) throw new Error('下单失败：' + error.message);
    return data;
  },

  // 6. 地陪签到开始服务
  async startBookingService(orderId) {
    if (!isSupabaseConfigured || !supabase || !orderId) return null;
    const { data, error } = await supabase
      .from('bookings')
      .update({ status: 'in_progress', updated_at: new Date().toISOString() })
      .eq('id', orderId)
      .select()
      .single();
    if (error) throw new Error(error.message);
    return data;
  },

  // 7. 旅客确认完成并评分（自动通过数据库 RPC 重算地陪评分）
  async completeAndRateBooking(orderId, guideId, score) {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error('Supabase 未连接，无法完成订单结算');
    }
    const { data, error } = await supabase.rpc('complete_and_rate_booking', {
      p_order_id: orderId,
      p_score: Number(score)
    });
    if (error) throw new Error('结算评分失败：' + error.message);
    return {
      order: data?.order || null,
      guide: data?.guide || null
    };
  },

  // 8. 获取全部真实游客悬赏（含关联报价）
  async fetchBounties() {
    if (!isSupabaseConfigured || !supabase) return [];
    try {
      const { data, error } = await supabase
        .from('bounties')
        .select('*, bids:bounty_bids(*)')
        .order('created_at', { ascending: false });
      if (error || !Array.isArray(data)) return [];
      return data.map((b) => ({
        ...b,
        budget: Number(b.budget || 0),
        bids: Array.isArray(b.bids) ? b.bids : []
      }));
    } catch {
      return [];
    }
  },

  // 9. 发布真实游客悬赏
  async createBounty(bountyPayload) {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error('Supabase 未连接，无法发布悬赏');
    }
    const { data: authData } = await supabase.auth.getUser();
    const authUser = authData?.user;
    if (!authUser) throw new Error('请先登录后再发布行程悬赏');

    const row = {
      traveler_id: authUser.id,
      traveler_name: bountyPayload.traveler_name || authUser.user_metadata?.name || authUser.email,
      title: bountyPayload.title,
      city: bountyPayload.city,
      travel_dates: bountyPayload.travel_dates,
      budget: Number(bountyPayload.budget) || 0,
      requirements: bountyPayload.requirements || '',
      description: bountyPayload.description,
      status: 'open'
    };

    const { data, error } = await supabase
      .from('bounties')
      .insert([row])
      .select()
      .single();
    if (error) throw new Error('发布悬赏失败：' + error.message);
    return { ...data, bids: [] };
  },

  // 10. 地陪参与真实悬赏报价
  async submitBountyBid(bountyId, bidPayload) {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error('Supabase 未连接，无法提交报价');
    }
    const { data: authData } = await supabase.auth.getUser();
    const authUser = authData?.user;
    if (!authUser) throw new Error('请先登录后再参与抢单报价');

    const row = {
      bounty_id: bountyId,
      guide_id: bidPayload.guide_id || null,
      guide_user_id: authUser.id,
      guide_name: bidPayload.guide_name || authUser.user_metadata?.name || authUser.email,
      guide_rating: Number(bidPayload.guide_rating ?? 5.0),
      proposed_price: Number(bidPayload.proposed_price) || 0,
      pitch: bidPayload.pitch
    };

    const { data, error } = await supabase
      .from('bounty_bids')
      .insert([row])
      .select()
      .single();
    if (error) throw new Error('提交报价失败：' + error.message);
    return data;
  },

  // 11. 获取全部真实社区攻略帖子与评论
  async fetchPosts() {
    if (!isSupabaseConfigured || !supabase) return [];
    try {
      const { data, error } = await supabase
        .from('forum_posts')
        .select('*, comments:post_comments(*)')
        .order('created_at', { ascending: false });
      if (error || !Array.isArray(data)) return [];
      return data.map((p) => ({
        ...p,
        likes_count: Number(p.likes_count || 0),
        liked_by_me: false,
        created_at: formatRelativeDate(p.created_at),
        comments: Array.isArray(p.comments) ? p.comments : []
      }));
    } catch {
      return [];
    }
  },

  // 12. 发布真实社区动态
  async createPost(postPayload) {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error('Supabase 未连接，无法发布攻略');
    }
    const { data: authData } = await supabase.auth.getUser();
    const authUser = authData?.user;
    if (!authUser) throw new Error('请先登录后再发布社区攻略');

    const row = {
      author_id: authUser.id,
      author_name: postPayload.author_name || authUser.user_metadata?.name || authUser.email,
      author_avatar: postPayload.author_avatar || authUser.user_metadata?.avatar_url || '',
      author_role: postPayload.author_role || 'traveler',
      linked_guide_id: postPayload.linked_guide_id || null,
      city: postPayload.city || '奥克兰',
      category: postPayload.category || '私藏路线',
      title: postPayload.title,
      content: postPayload.content,
      image_url: postPayload.image_url || '',
      likes_count: 0
    };

    const { data, error } = await supabase
      .from('forum_posts')
      .insert([row])
      .select()
      .single();
    if (error) throw new Error('发布帖子失败：' + error.message);
    return {
      ...data,
      liked_by_me: false,
      created_at: '刚刚',
      comments: []
    };
  },

  // 13. 更新帖子点赞数
  async togglePostLike(postId, nextCount) {
    if (!isSupabaseConfigured || !supabase || !postId) return;
    try {
      await supabase
        .from('forum_posts')
        .update({ likes_count: Math.max(0, Number(nextCount) || 0) })
        .eq('id', postId);
    } catch {
      // ignore non-critical like sync error
    }
  },

  // 14. 发表真实社区评论
  async addPostComment(postId, commentPayload) {
    if (!isSupabaseConfigured || !supabase) {
      throw new Error('Supabase 未连接，无法发表评论');
    }
    const { data: authData } = await supabase.auth.getUser();
    const authUser = authData?.user;
    if (!authUser) throw new Error('请先登录后再发表评论');

    const row = {
      post_id: postId,
      user_id: authUser.id,
      user_name: commentPayload.user_name || authUser.user_metadata?.name || authUser.email,
      content: commentPayload.content
    };

    const { data, error } = await supabase
      .from('post_comments')
      .insert([row])
      .select()
      .single();
    if (error) throw new Error('评论发布失败：' + error.message);
    return data;
  },

  // 15. 获取官方目的地百科（客观城市资料）
  async fetchDestinations() {
    return [...OFFICIAL_DESTINATIONS];
  },

  // 16. 获取真实钱包流水
  async fetchWalletTransactions(userId) {
    if (!isSupabaseConfigured || !supabase || !userId) return [];
    try {
      const { data, error } = await supabase
        .from('wallet_transactions')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });
      if (error || !Array.isArray(data)) return [];
      return data;
    } catch {
      return [];
    }
  },

  // 17. 创建提现流水
  async createWithdrawal(userId, amount, payoutMethod) {
    if (!isSupabaseConfigured || !supabase || !userId) {
      throw new Error('Supabase 未连接，无法发起提现');
    }
    const { data, error } = await supabase
      .from('wallet_transactions')
      .insert([
        {
          user_id: userId,
          type: 'withdrawal',
          amount: -Math.abs(Number(amount) || 0),
          description: '提现至银行卡：' + (payoutMethod || '默认收款卡'),
          status: 'completed'
        }
      ])
      .select()
      .single();
    if (error) throw new Error('提现申请失败：' + error.message);
    return data;
  }
};

export default apiService;
