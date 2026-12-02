import React, { useState, useEffect, useRef } from 'react';
import { Send, Wifi } from 'lucide-react';
import { formatMessageTime, getChatPeerId, isDemoPeerId } from '../../services/chatService';
import { isSupabaseConfigured } from '../../config/supabase';
import Modal from '../ui/Modal';
import Button from '../ui/Button';

export default function DirectChatModal({
  user,
  targetUser,
  messages = [],
  connectionStatus = 'local',
  onRequireLogin,
  onSendMessage,
  onClose
}) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  if (!targetUser) return null;

  const peerId = getChatPeerId(targetUser);
  const isRealtimeActive = isSupabaseConfigured && connectionStatus === 'connected' && !isDemoPeerId(peerId);

  return (
    <Modal
      title={`私聊 ${targetUser.name}`}
      subtitle={`身份：${targetUser.role === 'guide' ? '认证兼职地陪' : '自由行旅客'} · ${targetUser.city || '自由行社区'}`}
      maxWidth="max-w-md"
      onClose={onClose}
    >
      <div className="space-y-3">
        <div className="flex items-center justify-between text-[11px] px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200/70">
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-600">
            <Wifi className={`w-3.5 h-3.5 ${isRealtimeActive ? 'text-emerald-500' : 'text-amber-500'}`} />
            {isRealtimeActive ? 'Supabase Realtime 实时在线' : '实时通道待机 / 演示对象'}
          </span>
        </div>

        <div className="h-64 overflow-y-auto bg-slate-50 rounded-2xl p-4 space-y-3 border border-slate-200/70">
          {messages.length === 0 ? (
            <p className="text-center text-xs text-slate-400 py-20">
              发送第一条站内私信，与 {targetUser.name} 交流行程或约伴吧~
            </p>
          ) : (
            messages.map((m, idx) => {
              const isMe = user ? String(m.sender_id) === String(user.id) : m.sender === 'me' || m.sender_id === 'u-guest-demo';
              return (
                <div key={m.id || idx} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                  <div
                    className={`max-w-[80%] px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed ${
                      isMe
                        ? 'bg-teal-500 text-white rounded-br-none'
                        : 'bg-white border border-slate-200 text-slate-700 rounded-bl-none shadow-sm'
                    }`}
                  >
                    {m.content || m.text}
                  </div>
                  <span className="text-[10px] text-slate-400 mt-1 px-1">
                    {formatMessageTime(m.created_at)}
                  </span>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        {errorMsg && <p className="text-[11px] text-rose-600 font-medium px-1">{errorMsg}</p>}

        {isSupabaseConfigured && !user ? (
          <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-2 text-xs text-amber-900">
            <span>请先登录后发起云端实时私聊</span>
            <Button size="sm" onClick={onRequireLogin}>去登录</Button>
          </div>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!text.trim() || sending) return;
              setErrorMsg('');
              setSending(true);
              try {
                await onSendMessage(text.trim());
                setText('');
              } catch (err) {
                setErrorMsg(err?.message || '发送失败');
              } finally {
                setSending(false);
              }
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="输入实时私聊消息..."
              className="flex-1 border border-slate-200 rounded-xl px-3.5 py-2 text-xs focus:outline-none focus:border-teal-500"
            />
            <Button type="submit" disabled={sending}>
              <Send className="w-3.5 h-3.5" />
              <span>{sending ? '发送中' : '发送'}</span>
            </Button>
          </form>
        )}
      </div>
    </Modal>
  );
}
