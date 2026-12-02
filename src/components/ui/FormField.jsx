import React from 'react';

export function InputField({ label, required, ...props }) {
  return (
    <div>
      {label && (
        <label className="block text-xs font-semibold text-slate-700 mb-1">
          {label} {required && '*'}
        </label>
      )}
      <input
        required={required}
        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-teal-500 transition"
        {...props}
      />
    </div>
  );
}

export function SelectField({ label, options, required, ...props }) {
  return (
    <div>
      {label && (
        <label className="block text-xs font-semibold text-slate-700 mb-1">
          {label} {required && '*'}
        </label>
      )}
      <select
        required={required}
        className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-teal-500 transition"
        {...props}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function TextareaField({ label, required, rows = 3, ...props }) {
  return (
    <div>
      {label && (
        <label className="block text-xs font-semibold text-slate-700 mb-1">
          {label} {required && '*'}
        </label>
      )}
      <textarea
        rows={rows}
        required={required}
        className="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-teal-500 transition"
        {...props}
      />
    </div>
  );
}
