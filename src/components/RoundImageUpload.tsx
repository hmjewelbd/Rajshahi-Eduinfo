import { useRef, useState } from 'react';
import { Camera, Crop, Trash2, Upload } from 'lucide-react';
import { ImageCropModal, type CropPresetId } from './ImageCropModal';

interface Props {
  label: string;
  hint?: string;
  value: string;
  onChange: (val: string) => void;
  shape?: 'circle' | 'rounded';
  initialPreset?: CropPresetId;
  allowAspectSwitch?: boolean;
  maxSize?: number;
  maxChars?: number;
}

export function RoundImageUpload({
  label,
  hint,
  value,
  onChange,
  shape = 'circle',
  initialPreset = 'circle',
  allowAspectSwitch = true,
  maxSize = 520,
  maxChars = 150000,
}: Props) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [cropSrc, setCropSrc] = useState<string | null>(null);
  const [error, setError] = useState('');

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('অনুগ্রহ করে একটি সঠিক ছবি (JPG/PNG/WebP) নির্বাচন করুন।');
      e.target.value = '';
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setError('ছবির সাইজ ১৫ MB এর নিচে হতে হবে।');
      e.target.value = '';
      return;
    }
    setError('');
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCropSrc(reader.result);
      } else {
        setError('ছবি পড়তে সমস্যা হয়েছে।');
      }
    };
    reader.onerror = () => {
      setError('ছবি পড়তে সমস্যা হয়েছে। অন্য ছবি চেষ্টা করুন।');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  }

  return (
    <div className="flex items-start gap-3.5 rounded-2xl border border-slate-200 dark:border-[#243734] bg-slate-50/70 dark:bg-[#0F1817] p-3.5 transition-colors hover:border-teal-500/60">
      <button
        type="button"
        onClick={() => (value ? setCropSrc(value) : inputRef.current?.click())}
        aria-label={label}
        title={value ? 'ক্রপ বা অবস্থান পরিবর্তন করুন' : 'ছবি নির্বাচন করুন'}
        className={`relative shrink-0 w-20 h-20 overflow-hidden border-2 border-dashed border-teal-600/50 bg-white dark:bg-[#131E1C] flex items-center justify-center hover:border-teal-600 transition-all ${
          shape === 'circle' ? 'rounded-full' : 'rounded-2xl'
        }`}
      >
        {value ? (
          <img
            src={value}
            alt={label}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="flex flex-col items-center gap-1 text-slate-400">
            <Camera className="w-5 h-5" />
            <span className="text-[10px] font-medium">ছবি দিন</span>
          </div>
        )}
      </button>

      <div className="flex-1 min-w-0 space-y-1.5">
        <p className="text-xs font-bold text-slate-900 dark:text-slate-100">{label}</p>
        {hint && <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">{hint}</p>}

        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="min-h-[34px] px-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Upload className="w-3.5 h-3.5" />
            {value ? 'পরিবর্তন' : 'ছবি আপলোড'}
          </button>
          {value && (
            <>
              <button
                type="button"
                onClick={() => setCropSrc(value)}
                className="min-h-[34px] px-2.5 rounded-xl border border-teal-300 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/30 text-teal-800 dark:text-teal-200 text-xs font-semibold inline-flex items-center gap-1"
              >
                <Crop className="w-3.5 h-3.5" />
                ক্রপ
              </button>
              <button
                type="button"
                onClick={() => onChange('')}
                className="min-h-[34px] px-2.5 rounded-xl border border-slate-300 dark:border-[#2B403C] text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 inline-flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                সরান
              </button>
            </>
          )}
        </div>

        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          className="hidden"
        />
        {error && <p className="text-[11px] text-rose-600 dark:text-rose-400">{error}</p>}
      </div>

      {cropSrc && (
        <ImageCropModal
          src={cropSrc}
          title={label}
          initialPreset={initialPreset}
          allowAspectSwitch={allowAspectSwitch}
          maxSize={maxSize}
          maxChars={maxChars}
          onCancel={() => setCropSrc(null)}
          onConfirm={(croppedDataUrl) => {
            onChange(croppedDataUrl);
            setCropSrc(null);
          }}
        />
      )}
    </div>
  );
}
