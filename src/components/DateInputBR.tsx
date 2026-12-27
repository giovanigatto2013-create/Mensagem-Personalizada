import React, { useEffect, useRef, useState } from 'react';
import { Calendar } from 'lucide-react';
import { formatDateBR, parseDateBRToISO } from '../utils/format';

interface DateInputBRProps {
  value: string; // ISO YYYY-MM-DD
  onChange: (isoDate: string) => void;
  id?: string;
  label?: string;
  placeholder?: string;
  className?: string;
  allowEmpty?: boolean;
}

export const DateInputBR: React.FC<DateInputBRProps> = ({
  value,
  onChange,
  id,
  placeholder = 'DD/MM/AAAA',
  className = '',
  allowEmpty = false,
}) => {
  const [text, setText] = useState(() => (value ? formatDateBR(value) : ''));
  const nativePickerRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setText(value ? formatDateBR(value) : '');
  }, [value]);

  const applyMask = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 8);
    if (digits.length <= 2) return digits;
    if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
    return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4, 8)}`;
  };

  const handleTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const masked = applyMask(e.target.value);
    setText(masked);
    if (masked === '' && allowEmpty) {
      onChange('');
      return;
    }
    if (masked.length === 10) {
      const iso = parseDateBRToISO(masked);
      if (iso) {
        onChange(iso);
      }
    }
  };

  const handleBlur = () => {
    if (text === '') {
      if (allowEmpty) onChange('');
      else if (value) setText(formatDateBR(value));
      return;
    }
    const iso = parseDateBRToISO(text);
    if (iso) {
      onChange(iso);
    } else {
      // Revert invalid manual input to last valid date
      setText(value ? formatDateBR(value) : '');
    }
  };

  const openPicker = () => {
    const picker = nativePickerRef.current;
    if (!picker) return;
    if (typeof picker.showPicker === 'function') {
      try {
        picker.showPicker();
        return;
      } catch {
        // Fallback to focus/click
      }
    }
    picker.click();
  };

  return (
    <div className={`relative flex items-center ${className}`}>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        value={text}
        onChange={handleTextChange}
        onBlur={handleBlur}
        placeholder={placeholder}
        className="w-full h-10 pl-3 pr-9 rounded-lg border border-slate-200 bg-white text-sm font-mono tabular-nums text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-colors"
      />
      <button
        type="button"
        onClick={openPicker}
        className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
        title="Selecionar data no calendário"
        aria-label="Selecionar data no calendário"
      >
        <Calendar className="w-4 h-4" />
      </button>
      <input
        ref={nativePickerRef}
        type="date"
        value={value || ''}
        onChange={(e) => {
          onChange(e.target.value);
        }}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
      />
    </div>
  );
};
