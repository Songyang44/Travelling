import React from 'react';

const VARIANTS = {
  primary: 'bg-gradient-to-r from-teal-500 to-sky-500 hover:from-teal-600 hover:to-sky-600 text-white shadow-sm shadow-teal-500/15',
  secondary: 'bg-white hover:bg-sky-50 text-slate-700 border border-slate-200',
  soft: 'bg-teal-50 hover:bg-teal-100 text-teal-700 border border-teal-200/70',
  dark: 'bg-slate-900 hover:bg-teal-600 text-white',
  danger: 'bg-rose-500 hover:bg-rose-600 text-white',
  disabled: 'bg-slate-200 text-slate-400 cursor-not-allowed'
};

const SIZES = {
  sm: 'px-3 py-1.5 text-xs rounded-xl',
  md: 'px-4 py-2 text-xs rounded-xl',
  lg: 'px-5 py-3 text-sm rounded-2xl'
};

export default function Button({
  children,
  variant = 'primary',
  size = 'md',
  disabled = false,
  className = '',
  type = 'button',
  onClick,
  title
}) {
  const activeVariant = disabled ? VARIANTS.disabled : VARIANTS[variant] || VARIANTS.primary;
  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      title={title}
      className={`inline-flex items-center justify-center gap-1.5 font-semibold transition-all ${activeVariant} ${SIZES[size]} ${className}`}
    >
      {children}
    </button>
  );
}
