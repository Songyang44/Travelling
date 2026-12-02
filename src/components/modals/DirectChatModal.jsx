import React, { useState } from 'react';
import { Send } from 'lucide-react';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import Badge from '../ui/Badge';

/**
 * 通用站内私聊弹窗（支持与任意地陪或社区评论者/游客一对一聊天）
 * TODO: 接入 Supabase Realtime 时订阅 public.messages 表
 */
export default function DirectChatModal({ targetUser, messages = [], onSendMessage, onClose }) {
  const [text, setText] = useState('');

  if (!targetUser) return null;

  return (
    <Modal maxWidth="max-w-lg" onClose={onClose}>
      <div className="flex items-center gap-3 -mt-2 mb-4 pb-4 border-b border-slate-100">
        <img
          src={targetUser.avatar_url}
          alt={targetUser.name}
          className="w-12 h-12 rounded-2xl object-cover border border-teal-100 bg-teal-50"
        />
        <div>
          <div className="flex items-center gap-2">
            <h3 className="font-bold text-base text-slate-900">{targetUser.name}</h3>
            <Badge tone={targetUser.role === 'guide' ? 'teal' : 'sky'}>
              {targetUser.role === 'guide' ? '认证地陪' : '社区用户'}
            </Badge>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">{targetUser.city} · 站内私聊通道</p>
        </div>
      </div>

      <div className="h-64 overflow-y-auto bg-slate-50 rounded-2xl p-4 space-y-3 border border-slate-200/70 mb-4">
        {messages.length === 0 ? (
          <p className="text-center text-xs text-slate-400 py-20">
            打个招呼吧！消息记录将自动保存至「我的 → 联系人」中
          </p>
        ) : (
          messages.map((m, idx) => (
            <div key={idx} className={`flex ${m.sender === 'me' ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[80%] px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed ${
                  m.sender === 'me'
                    ? 'bg-gradient-to-r from-teal-500 to-sky-500 text-white rounded-br-none'
                    : 'bg-white border border-slate-200 text-slate-700 rounded-bl-none shadow-sm'
                }`}
              >
                {m.text}
              </div>
            </div>
          ))
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          onSendMessage(text.trim());
          setText('');
        }}
        className="flex gap-2"
      >
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={`发私信给 ${targetUser.name}...`}
          className="flex-1 bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 text-xs focus:outline-none focus:border-teal-500"
        />
        <Button type="submit">
          <Send className="w-3.5 h-3.5" />
          <span>发送</span>
        </Button>
      </form>
    </Modal>
  );
}
