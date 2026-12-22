import { useState, useEffect } from 'react';
import { Check, X } from 'lucide-react';
import { CUSTOM_AREA_OPTION, RAJSHAHI_AREAS } from '../types';

interface AreaSelectProps {
  value: string;
  onChange: (area: string) => void;
  areas?: string[];
  includeAllOption?: boolean;
  includeEmptyOption?: boolean;
  emptyOptionLabel?: string;
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
  wrapperClassName?: string;
  inputClassName?: string;
  placeholder?: string;
  commitOnButton?: boolean;
}

export function AreaSelect({
  value,
  onChange,
  areas = RAJSHAHI_AREAS,
  includeAllOption = false,
  includeEmptyOption = false,
  emptyOptionLabel = 'নির্বাচন করুন',
  ariaLabel = 'এলাকা নির্বাচন করুন',
  disabled = false,
  className = '',
  wrapperClassName = '',
  inputClassName = '',
  placeholder = 'যেকোনো এলাকার নাম লিখুন...',
  commitOnButton = false,
}: AreaSelectProps) {
  const baseList = includeAllOption
    ? areas
    : areas.filter((a) => a !== 'সকল এলাকা');

  const isCustomValue =
    Boolean(value) &&
    value !== 'সকল এলাকা' &&
    !baseList.includes(value);

  const [customMode, setCustomMode] = useState<boolean>(isCustomValue);
  const [draft, setDraft] = useState<string>(isCustomValue ? value : '');

  useEffect(() => {
    if (isCustomValue) {
      setCustomMode(true);
      setDraft(value);
    } else if (!value || value === 'সকল এলাকা') {
      setCustomMode(false);
    }
  }, [value, isCustomValue]);

  function commitCustom() {
    const clean = draft.trim().replace(/\s+/g, ' ').slice(0, 100);
    if (!clean) {
      setCustomMode(false);
      setDraft('');
      onChange(includeAllOption ? 'সকল এলাকা' : includeEmptyOption ? '' : (baseList[0] || ''));
      return;
    }
    onChange(clean);
  }

  function exitCustom() {
    setCustomMode(false);
    setDraft('');
    if (includeAllOption) onChange('সকল এলাকা');
    else if (includeEmptyOption) onChange('');
    else if (baseList[0]) onChange(baseList[0]);
  }

  if (customMode) {
    return (
      <div className={`flex items-center gap-1 min-w-0 ${wrapperClassName}`}>
        <input
          type="text"
          maxLength={100}
          disabled={disabled}
          value={draft}
          autoFocus
          onChange={(e) => {
            const v = e.target.value;
            setDraft(v);
            if (!commitOnButton) {
              onChange(v);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commitCustom();
            } else if (e.key === 'Escape') {
              exitCustom();
            }
          }}
          placeholder={placeholder}
          aria-label={ariaLabel}
          className={
            inputClassName ||
            'w-full min-w-0 min-h-[42px] px-3 rounded-xl border border-teal-500 bg-white dark:bg-[#131E1C] text-sm focus:outline-none focus:ring-2 focus:ring-teal-600'
          }
        />
        {commitOnButton && (
          <button
            type="button"
            disabled={disabled}
            onClick={commitCustom}
            aria-label="এলাকা প্রয়োগ করুন"
            className="min-h-[38px] min-w-[34px] rounded-lg bg-teal-700 hover:bg-teal-800 text-white inline-flex items-center justify-center shrink-0"
          >
            <Check className="w-4 h-4" />
          </button>
        )}
        <button
          type="button"
          disabled={disabled}
          onClick={exitCustom}
          aria-label="তালিকায় ফিরে যান"
          title="তালিকায় ফিরে যান"
          className="min-h-[38px] min-w-[32px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#131E1C] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1C2B28] inline-flex items-center justify-center shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    );
  }

  return (
    <select
      disabled={disabled}
      value={value}
      aria-label={ariaLabel}
      onChange={(e) => {
        const selected = e.target.value;
        if (selected === CUSTOM_AREA_OPTION) {
          setCustomMode(true);
          setDraft('');
          return;
        }
        onChange(selected);
      }}
      className={`${wrapperClassName} ${className}`.trim()}
    >
      {includeEmptyOption && <option value="">{emptyOptionLabel}</option>}
      {baseList.map((area) => (
        <option key={area} value={area}>
          {area}
        </option>
      ))}
      <option value={CUSTOM_AREA_OPTION}>+ অন্যান্য এলাকা (নিজে লিখুন)</option>
    </select>
  );
}
