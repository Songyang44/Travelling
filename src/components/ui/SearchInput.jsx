import React from 'react';
import { Search, X } from 'lucide-react';

/**
 * 通用关键词搜索框组件（复用于地陪大厅、悬赏大厅、互动社区）
 */
export default function SearchInput({ value, onChange, placeholder = '输入关键词搜索...', className = '' }) {
  return (
    <div className={`relative flex items-center ${className}`}>
      <Search className="w-4 h-4 text-teal-500 absolute left-3.5 pointer-events-none" />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full bg-white border border-teal-200/80 hover:border-teal-300 focus:border-teal-500 rounded-2xl pl-10 pr-9 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/15 transition"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          title="清空搜索"
          className="absolute right-2.5 p-1 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}
