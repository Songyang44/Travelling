import { supabase, isSupabaseConfigured } from '../config/supabase';

/**
 * 统一解析聊天对象的通信 UID：
 * - 对于真实注册的地陪，优先使用其 auth.users 对应的 user_id，确保地陪登录后能实时收到消息
 * - 对于普通用户或演示账号，回退至 id
 */
export const getChatPeerId = (target) => {
  if (!target) return '';
  return String(target.user_id || target.id || '');
};

/**
 * 判断目标 ID 是否属于本地演示假账号（无真实登录端）
 */
export const isDemoPeerId = (peerId) => {
  const str = String(peerId || '');
  return !str || str.startsWith('u-') || str.startsWith('g-');
};

/**
 * 生成双人会话唯一 room ID（按字典序排序保证双向一致）
 */
export const getConversationId = (uidA, uidB) => {
  return [String(uidA), String(uidB)].sort().join('__');
};

/**
 * 格式化消息时间戳
 */
export const formatMessageTime = (isoString) => {
  if (!isoString) return '刚刚';
  try {
    const d = new Date(isoString);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '刚刚';
  }
};

export const chatService = {
  /**
   * 拉取当前登录用户在 Supabase 中的全部历史私信记录
   */
  async fetchUserMessages(currentUserId) {
    if (!isSupabaseConfigured || !supabase || !currentUserId || isDemoPeerId(currentUserId)) {
      return [];
    }

    const { data, error } = await supabase
      .from('messages')
      .select('*')
      .or(`sender_id.eq.${currentUserId},receiver_id.eq.${currentUserId}`)
      .order('created_at', { ascending: true });

    if (error) {
      console.warn('[chatService] 拉取历史消息失败:', error.message);
      return [];
    }
    return data || [];
  },

  /**
   * 发送一条消息并持久化到 Supabase public.messages 表
   */
  async sendMessage({ sender, receiver, content }) {
    const cleanText = String(content || '').trim();
    if (!cleanText) return null;

    const senderId = String(sender.id);
    const receiverId = getChatPeerId(receiver);
    const conversationId = getConversationId(senderId, receiverId);

    const payload = {
      conversation_id: conversationId,
      sender_id: senderId,
      sender_name: sender.name || '自由行用户',
      sender_avatar: sender.avatar_url || '',
      sender_role: sender.role || 'traveler',
      receiver_id: receiverId,
      receiver_name: receiver.full_name || receiver.name || '自由行用户',
      receiver_avatar: receiver.avatar_url || '',
      receiver_role: receiver.role || (receiver.daily_rate ? 'guide' : 'traveler'),
      content: cleanText,
      is_read: false
    };

    if (isSupabaseConfigured && supabase && !isDemoPeerId(senderId)) {
      const { data, error } = await supabase
        .from('messages')
        .insert([payload])
        .select()
        .single();

      if (error) {
        throw new Error(`消息发送失败：${error.message}`);
      }
      return data;
    }

    // 本地演示模式回退
    return {
      id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      created_at: new Date().toISOString(),
      ...payload
    };
  },

  /**
   * 将来自某位联系人的未读消息批量标记为已读
   */
  async markConversationRead(currentUserId, peerId) {
    if (!isSupabaseConfigured || !supabase || !currentUserId || !peerId || isDemoPeerId(currentUserId)) {
      return;
    }
    await supabase
      .from('messages')
      .update({ is_read: true })
      .eq('sender_id', String(peerId))
      .eq('receiver_id', String(currentUserId))
      .eq('is_read', false);
  },

  /**
   * 订阅 Supabase Realtime Postgres Changes（实时接收新消息与多端同步）
   */
  subscribeToUserMessages(currentUserId, { onInsert, onStatusChange }) {
    if (!isSupabaseConfigured || !supabase || !currentUserId || isDemoPeerId(currentUserId)) {
      onStatusChange?.('local');
      return () => {};
    }

    onStatusChange?.('connecting');
    const uid = String(currentUserId);

    const channel = supabase
      .channel(`realtime-im-${uid}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        (payload) => {
          const row = payload.new;
          if (!row) return;
          if (String(row.sender_id) === uid || String(row.receiver_id) === uid) {
            onInsert?.(row);
          }
        }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          onStatusChange?.('connected');
        } else if (status === 'CLOSED' || status === 'CHANNEL_ERROR') {
          onStatusChange?.('disconnected');
        }
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }
};
