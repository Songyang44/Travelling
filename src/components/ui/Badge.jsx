import React from 'react';

const TONES = {
  teal: 'bg-teal-50 text-teal-700 border-teal-200/60',
  emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200/60',
  sky: 'bg-sky-50 text-sky-700 border-sky-200/60',
  amber: 'bg-amber-50 text-amber-700 border-amber-200/60',
  rose: 'bg-rose-50 text-rose-600 border-rose-200/60',
  slate: 'bg-slate-100 text-slate-600 border-slate-200/60'
};

export default function Badge({ children, tone = 'teal', className = '' }) {
  return (
    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-[11px] font-semibold border ${TONES[tone]} ${className}`}>
      {children}
    </span>
  );
}
