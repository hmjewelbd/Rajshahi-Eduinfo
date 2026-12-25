import { ArrowLeft } from 'lucide-react';

interface ModalBackButtonProps {
  onClick: () => void;
  disabled?: boolean;
  label?: string;
  variant?: 'default' | 'onDark' | 'overlay';
  className?: string;
}

export function ModalBackButton({
  onClick,
  disabled = false,
  label = 'পেছনে যান',
  variant = 'default',
  className = '',
}: ModalBackButtonProps) {
  const variantCls =
    variant === 'onDark'
      ? 'bg-white/15 hover:bg-white/25 text-white'
      : variant === 'overlay'
      ? 'bg-black/45 hover:bg-black/65 text-white backdrop-blur-sm'
      : 'bg-slate-100/90 hover:bg-slate-200/90 dark:bg-[#1C2B28] dark:hover:bg-[#243734] text-slate-700 dark:text-slate-200';

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`min-h-[38px] min-w-[38px] rounded-full inline-flex items-center justify-center shrink-0 transition-colors disabled:opacity-50 ${variantCls} ${className}`}
    >
      <ArrowLeft className="w-4 h-4 sm:w-[18px] sm:h-[18px]" />
    </button>
  );
}
