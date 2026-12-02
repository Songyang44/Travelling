import React, { useState } from 'react';
import { Send } from 'lucide-react';
import Modal from '../ui/Modal';
import Button from '../ui/Button';

export default function DirectChatModal({ targetUser, messages = [], onSendMessage, onClose }) {
  const [text, setText] = useState('');

  if (!targetUser) return null;

  return (
    <Modal
      title={`私聊 ${targetUser.name}`}
      subtitle={`身份：${targetUser.role === 'guide' ? '认证兼职地陪' : '自由行旅客'} · ${targetUser.city || '自由行社区'}`}
      maxWidth="max-w-md"
      onClose={onClose}
    >
      <div className="space-y-4">
        <div className="h-64 overflow-y-auto bg-slate-50 rounded-2xl p-4 space-y-3 border border-slate-200/70">
          {messages.length === 0 ? (
            <p className="text-center text-xs text-slate-400 py-20">
              发送第一条站内私信，与 {targetUser.name} 交流行程或约伴吧~
            </p>
          ) : (
            messages.map((m, idx) => (
              <div key={idx} className={`flex ${m.sender === 'me' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[80%] px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed ${
                    m.sender === 'me'
                      ? 'bg-teal-500 text-white rounded-br-none'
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
            placeholder="输入私聊消息..."
            className="flex-1 border border-slate-200 rounded-xl px-3.5 py-2 text-xs focus:outline-none focus:border-teal-500"
          />
          <Button type="submit">
            <Send className="w-3.5 h-3.5" />
            <span>发送</span>
          </Button>
        </form>
      </div>
    </Modal>
  );
}
