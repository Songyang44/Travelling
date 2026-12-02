import React from 'react';
import { X } from 'lucide-react';

export default function Modal({ title, subtitle, maxWidth = 'max-w-lg', onClose, children }) {
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className={`bg-white rounded-3xl ${maxWidth} w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 shadow-2xl border border-teal-100`}>
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            {title && <h3 className="text-xl font-bold text-slate-900">{title}</h3>}
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 shrink-0 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
