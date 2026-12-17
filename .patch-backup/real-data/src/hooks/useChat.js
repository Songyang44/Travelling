import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { isSupabaseConfigured } from '../config/supabase';
import { chatService, getChatPeerId, isDemoPeerId } from '../services/chatService';

const DEFAULT_DEMO_LOGS = {
  'u-001': [
    {
      id: 'demo-msg-1',
      sender_id: 'u-001',
      sender_name: '陈默 (Ethan)',
      content: '你好！我是奥克兰地陪陈默，请问预计几号抵达？需要接机或7座车吗？',
      created_at: new Date(Date.now() - 3600 * 1000).toISOString(),
      is_read: true
    }
  ],
  'u-002': [
    {
      id: 'demo-msg-2',
      sender_id: 'u-002',
      sender_name: '林夏 (Natsu)',
      content: '哈喽~ 欢迎来京都！需要预约和服跟拍或怀石料理可以随时告诉我。',
      created_at: new Date(Date.now() - 1800 * 1000).toISOString(),
      is_read: true
    }
  ]
};

/**
 * 实时聊天 Hook：
 * - 自动从 Supabase 加载当前用户的全部历史私信
 * - 订阅 Supabase Realtime 通道，新消息秒级推送到前端并弹出提示
 * - 自动维护实时联系人列表与未读红点计数
 */
export function useChat(user, activeChatPeerId, notify) {
  const [messagesByPeer, setMessagesByPeer] = useState(DEFAULT_DEMO_LOGS);
  const [realtimeContacts, setRealtimeContacts] = useState([]);
  const [unreadCounts, setUnreadCounts] = useState({});
  const [connectionStatus, setConnectionStatus] = useState(
    isSupabaseConfigured ? 'idle' : 'local'
  );

  const activePeerRef = useRef(activeChatPeerId);
  useEffect(() => {
    activePeerRef.current = activeChatPeerId;
  }, [activeChatPeerId]);

  const upsertRealtimeContact = useCallback((contact) => {
    if (!contact?.id) return;
    setRealtimeContacts((prev) => {
      const exists = prev.find((c) => String(c.id) === String(contact.id));
      if (exists) {
        return [
          { ...exists, ...contact },
          ...prev.filter((c) => String(c.id) !== String(contact.id))
        ];
      }
      return [contact, ...prev];
    });
  }, []);

  const appendMessage = useCallback((peerId, messageRow) => {
    const key = String(peerId);
    setMessagesByPeer((prev) => {
      const list = prev[key] || [];
      if (list.some((m) => m.id === messageRow.id)) return prev;
      return {
        ...prev,
        [key]: [...list, messageRow]
      };
    });
  }, []);

  // 登录后拉取历史聊天记录并建立 Supabase Realtime 长连接
  useEffect(() => {
    if (!user?.id) {
      setConnectionStatus(isSupabaseConfigured ? 'idle' : 'local');
      setUnreadCounts({});
      return;
    }

    let mounted = true;
    const uid = String(user.id);

    async function loadHistory() {
      const rows = await chatService.fetchUserMessages(uid);
      if (!mounted) return;

      const grouped = { ...DEFAULT_DEMO_LOGS };
      const contactsMap = new Map();
      const unreadMap = {};

      rows.forEach((row) => {
        const isMe = String(row.sender_id) === uid;
        const peerId = String(isMe ? row.receiver_id : row.sender_id);

        if (!grouped[peerId]) grouped[peerId] = [];
        if (!grouped[peerId].some((m) => m.id === row.id)) {
          grouped[peerId].push(row);
        }

        contactsMap.set(peerId, {
          id: peerId,
          user_id: peerId,
          name: isMe ? row.receiver_name || '自由行用户' : row.sender_name || '自由行用户',
          avatar_url:
            (isMe ? row.receiver_avatar : row.sender_avatar) ||
            `https://api.dicebear.com/9.x/avataaars/svg?seed=${encodeURIComponent(peerId)}`,
          role: isMe ? row.receiver_role || 'traveler' : row.sender_role || 'traveler',
          city: '实时私信联系人'
        });

        if (!isMe && !row.is_read) {
          unreadMap[peerId] = (unreadMap[peerId] || 0) + 1;
        }
      });

      setMessagesByPeer(grouped);
      setRealtimeContacts(Array.from(contactsMap.values()).reverse());
      setUnreadCounts(unreadMap);
    }

    loadHistory();

    const unsubscribe = chatService.subscribeToUserMessages(uid, {
      onStatusChange: (status) => {
        if (mounted) setConnectionStatus(status);
      },
      onInsert: (row) => {
        if (!mounted) return;
        const isMe = String(row.sender_id) === uid;
        const peerId = String(isMe ? row.receiver_id : row.sender_id);

        appendMessage(peerId, row);

        upsertRealtimeContact({
          id: peerId,
          user_id: peerId,
          name: isMe ? row.receiver_name || '自由行用户' : row.sender_name || '自由行用户',
          avatar_url:
            (isMe ? row.receiver_avatar : row.sender_avatar) ||
            `https://api.dicebear.com/9.x/avataaars/svg?seed=${encodeURIComponent(peerId)}`,
          role: isMe ? row.receiver_role || 'traveler' : row.sender_role || 'traveler',
          city: '实时私信联系人'
        });

        if (!isMe) {
          if (String(activePeerRef.current) === peerId) {
            chatService.markConversationRead(uid, peerId);
          } else {
            setUnreadCounts((prev) => ({
              ...prev,
              [peerId]: (prev[peerId] || 0) + 1
            }));
            notify?.(`收到来自 ${row.sender_name || '新联系人'} 的实时私信`, 'info');
          }
        }
      }
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [user?.id, appendMessage, upsertRealtimeContact, notify]);

  const markAsRead = useCallback(
    (peerId) => {
      const key = String(peerId || '');
      if (!key) return;
      setUnreadCounts((prev) => {
        if (!prev[key]) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      });
      if (user?.id) {
        chatService.markConversationRead(user.id, key);
      }
    },
    [user?.id]
  );

  const sendMessage = useCallback(
    async (targetPeer, text) => {
      const cleanText = String(text || '').trim();
      if (!cleanText || !targetPeer) return;

      const peerId = getChatPeerId(targetPeer);
      const sender = user || {
        id: 'u-guest-demo',
        name: '游客体验账号',
        avatar_url: '',
        role: 'traveler'
      };

      const savedMsg = await chatService.sendMessage({
        sender,
        receiver: targetPeer,
        content: cleanText
      });

      if (savedMsg) {
        appendMessage(peerId, savedMsg);
        upsertRealtimeContact({
          id: peerId,
          user_id: peerId,
          name: targetPeer.full_name || targetPeer.name || '自由行用户',
          avatar_url: targetPeer.avatar_url || '',
          role: targetPeer.role || (targetPeer.daily_rate ? 'guide' : 'traveler'),
          city: targetPeer.city || '实时私信联系人'
        });
      }

      // 仅当对方是内置演示假账号，或未连接 Supabase 云端时，才触发演示自动回复；
      // 与真实注册用户聊天时，100% 走真实双向实时通讯！
      if (!isSupabaseConfigured || isDemoPeerId(peerId)) {
        const peerName = targetPeer.full_name || targetPeer.name || '对方';
        setTimeout(() => {
          appendMessage(peerId, {
            id: `demo-reply-${Date.now()}`,
            sender_id: peerId,
            sender_name: peerName,
            receiver_id: String(sender.id),
            content: `[演示账号自动回复] 你好！我是 ${peerName}，收到你的消息啦。若需体验双人真实实时聊天，请用两个浏览器窗口分别注册/登录真实账号互发消息~`,
            created_at: new Date().toISOString(),
            is_read: true
          });
        }, 650);
      }
    },
    [user, appendMessage, upsertRealtimeContact]
  );

  const totalUnread = useMemo(
    () => Object.values(unreadCounts).reduce((sum, n) => sum + Number(n || 0), 0),
    [unreadCounts]
  );

  return {
    messagesByPeer,
    realtimeContacts,
    unreadCounts,
    totalUnread,
    connectionStatus,
    sendMessage,
    markAsRead
  };
}
