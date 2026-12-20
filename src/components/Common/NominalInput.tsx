import React, { useState, useEffect, useRef } from 'react';
import { Sparkles, X, RotateCcw } from 'lucide-react';
import { parseFlexiblePrice, formatPriceForInput, formatMoney } from '../../utils/numberParser';

interface NominalInputProps {
  id?: string;
  value: number;
  onChange: (value: number) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  prefix?: string;
  showPresets?: boolean;
  presetIncrements?: number[];
  size?: 'sm' | 'md' | 'lg';
  autoSelectOnFocus?: boolean;
  min?: number;
  max?: number;
}

export const NominalInput: React.FC<NominalInputProps> = ({
  id,
  value,
  onChange,
  placeholder = '0',
  disabled = false,
  className = '',
  prefix = 'Rp',
  showPresets = false,
  presetIncrements = [10000, 50000, 100000],
  size = 'md',
  autoSelectOnFocus = true,
  min = 0,
  max,
}) => {
  const [displayValue, setDisplayValue] = useState<string>('');
  const [isFocused, setIsFocused] = useState<boolean>(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Synchronize display value with prop value when not actively typing or focused
  useEffect(() => {
    if (!isFocused) {
      if (value === 0 || isNaN(value) || value === null || value === undefined) {
        setDisplayValue('');
      } else {
        setDisplayValue(formatMoney(value));
      }
    }
  }, [value, isFocused]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawInput = e.target.value;
    setDisplayValue(rawInput);

    const parsedNum = parseFlexiblePrice(rawInput);
    const clampedNum = Math.max(min, max !== undefined ? Math.min(max, parsedNum) : parsedNum);
    onChange(clampedNum);
  };

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    setIsFocused(true);
    // When focused, show formatted input for effortless editing of integers or decimals
    if (value > 0) {
      setDisplayValue(formatPriceForInput(value, false));
    }
    if (autoSelectOnFocus) {
      setTimeout(() => e.target.select(), 10);
    }
  };

  const handleBlur = () => {
    setIsFocused(false);
    const parsedNum = parseFlexiblePrice(displayValue);
    const clamped = Math.max(min, max !== undefined ? Math.min(max, parsedNum) : parsedNum);
    onChange(clamped);
    if (clamped === 0) {
      setDisplayValue('');
    } else {
      setDisplayValue(formatMoney(clamped));
    }
  };

  const handleAddPreset = (inc: number) => {
    const newVal = Math.round(((value || 0) + inc) * 100) / 100;
    const clamped = Math.max(min, max !== undefined ? Math.min(max, newVal) : newVal);
    onChange(clamped);
    setDisplayValue(formatMoney(clamped));
  };

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange(0);
    setDisplayValue('');
    inputRef.current?.focus();
  };

  const sizeClasses = {
    sm: 'py-1.5 px-2.5 text-xs',
    md: 'py-2 px-3 text-xs',
    lg: 'py-2.5 px-3.5 text-sm',
  };

  return (
    <div className="w-full space-y-1">
      <div className="relative flex items-center group">
        {prefix && (
          <span className="absolute left-2.5 text-slate-400 font-mono font-medium text-[11px] pointer-events-none select-none">
            {prefix}
          </span>
        )}
        <input
          ref={inputRef}
          id={id}
          type="text"
          inputMode="decimal"
          value={displayValue}
          onChange={handleChange}
          onFocus={handleFocus}
          onBlur={handleBlur}
          disabled={disabled}
          placeholder={placeholder}
          className={`w-full bg-slate-900/70 border border-white/10 rounded-xl font-mono font-bold text-white transition placeholder-slate-500 focus:outline-hidden focus:border-indigo-400 focus:bg-slate-900 focus:ring-1 focus:ring-indigo-400/30 ${
            prefix ? 'pl-8' : ''
          } ${value > 0 ? 'pr-7' : 'pr-3'} text-right ${sizeClasses[size]} ${className}`}
        />
        {value > 0 && !disabled && (
          <button
            type="button"
            tabIndex={-1}
            onClick={handleClear}
            className="absolute right-2 text-slate-400 hover:text-rose-400 p-0.5 rounded transition cursor-pointer"
            title="Reset ke 0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Optional Preset Quick Buttons */}
      {showPresets && !disabled && (
        <div className="flex flex-wrap items-center gap-1 pt-0.5">
          {presetIncrements.map((inc) => (
            <button
              key={inc}
              type="button"
              tabIndex={-1}
              onClick={() => handleAddPreset(inc)}
              className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/30 border border-indigo-400/30 text-indigo-200 transition cursor-pointer active:scale-95"
            >
              +{inc >= 1000000 ? `${inc / 1000000}jt` : `${inc / 1000}rb`}
            </button>
          ))}
          {value > 0 && (
            <button
              type="button"
              tabIndex={-1}
              onClick={() => onChange(0)}
              className="text-[10px] px-1.5 py-0.5 rounded-lg bg-white/5 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 border border-white/10 transition cursor-pointer flex items-center gap-0.5"
              title="Reset"
            >
              <RotateCcw className="w-2.5 h-2.5" /> 0
            </button>
          )}
        </div>
      )}
    </div>
  );
};

interface PercentageInputProps {
  id?: string;
  value: number;
  onChange: (value: number) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  showPresets?: boolean;
}

export const PercentageInput: React.FC<PercentageInputProps> = ({
  id,
  value,
  onChange,
  placeholder = '0',
  disabled = false,
  className = '',
  size = 'md',
  showPresets = false,
}) => {
  const [displayValue, setDisplayValue] = useState<string>('');
  const [isFocused, setIsFocused] = useState<boolean>(false);

  useEffect(() => {
    if (!isFocused) {
      if (value === 0 || isNaN(value) || value === null || value === undefined) {
        setDisplayValue('');
      } else {
        const isInt = Math.abs(value - Math.round(value)) < 0.001;
        setDisplayValue(isInt ? String(Math.round(value)) : value.toString().replace('.', ','));
      }
    }
  }, [value, isFocused]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setDisplayValue(raw);
    const parsed = parseFlexiblePrice(raw);
    if (!isNaN(parsed)) {
      const clamped = Math.max(0, Math.min(100, Math.round(parsed * 100) / 100));
      onChange(clamped);
    } else {
      onChange(0);
    }
  };

  const handleBlur = () => {
    setIsFocused(false);
    const parsed = parseFlexiblePrice(displayValue);
    if (!isNaN(parsed) && parsed > 0) {
      const clamped = Math.max(0, Math.min(100, Math.round(parsed * 100) / 100));
      onChange(clamped);
      const isInt = Math.abs(clamped - Math.round(clamped)) < 0.001;
      setDisplayValue(isInt ? String(Math.round(clamped)) : clamped.toString().replace('.', ','));
    } else {
      onChange(0);
      setDisplayValue('');
    }
  };

  const sizeClasses = {
    sm: 'py-1.5 px-2 text-xs',
    md: 'py-2 px-2.5 text-xs',
    lg: 'py-2.5 px-3 text-sm',
  };

  return (
    <div className="w-full space-y-1">
      <div className="relative flex items-center">
        <input
          id={id}
          type="text"
          inputMode="decimal"
          value={displayValue}
          onChange={handleChange}
          onFocus={(e) => {
            setIsFocused(true);
            setTimeout(() => e.target.select(), 10);
          }}
          onBlur={handleBlur}
          disabled={disabled}
          placeholder={placeholder}
          className={`w-full bg-slate-900/70 border border-white/10 rounded-xl font-mono font-bold text-amber-300 text-center transition placeholder-slate-500 focus:outline-hidden focus:border-amber-400 focus:bg-slate-900 focus:ring-1 focus:ring-amber-400/30 pr-6 ${sizeClasses[size]} ${className}`}
        />
        <span className="absolute right-2 text-amber-400/80 font-mono font-bold text-xs pointer-events-none">
          %
        </span>
      </div>

      {showPresets && !disabled && (
        <div className="flex flex-wrap items-center justify-center gap-1 pt-0.5">
          {[0, 2.5, 5, 10, 15].map((pct) => (
            <button
              key={pct}
              type="button"
              tabIndex={-1}
              onClick={() => {
                onChange(pct);
                setDisplayValue(pct === 0 ? '' : pct.toString());
              }}
              className={`text-[10px] font-mono px-1.5 py-0.5 rounded border transition cursor-pointer ${
                value === pct
                  ? 'bg-amber-500/30 border-amber-400 text-amber-200 font-bold'
                  : 'bg-white/5 border-white/10 text-slate-400 hover:text-slate-200'
              }`}
            >
              {pct}%
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
