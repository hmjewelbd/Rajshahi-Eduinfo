import { useEffect, useState, type ReactNode } from 'react';
import { ArrowUp } from 'lucide-react';

/** Responsive shimmer skeleton cards for smooth initial directory loading. */
export function SkeletonCardGrid({ count = 6 }: { count?: number }) {
  return (
    <div
      className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
      aria-busy="true"
      aria-label="তথ্য লোড হচ্ছে"
    >
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="rounded-2xl border border-slate-200/80 dark:border-[#1E2E2B] bg-white dark:bg-[#131E1C] p-4 space-y-3"
        >
          <div className="reh-skeleton h-36 w-full rounded-xl" />
          <div className="flex items-center justify-between gap-3">
            <div className="reh-skeleton h-4 w-2/3 rounded-lg" />
            <div className="reh-skeleton h-5 w-14 rounded-full" />
          </div>
          <div className="reh-skeleton h-3 w-1/2 rounded-md" />
          <div className="grid grid-cols-2 gap-2 pt-1">
            <div className="reh-skeleton h-9 rounded-xl" />
            <div className="reh-skeleton h-9 rounded-xl" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Smart Empty State with clear visual guidance and optional primary action. */
export function SmartEmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="rounded-3xl border border-dashed border-slate-300 dark:border-[#2A3F3B] bg-white dark:bg-[#131E1C] px-6 py-10 sm:py-12 text-center space-y-3">
      <div className="mx-auto w-12 h-12 rounded-2xl bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 flex items-center justify-center">
        {icon}
      </div>
      <div className="space-y-1 max-w-md mx-auto">
        <p className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
          {title}
        </p>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
          {description}
        </p>
      </div>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="btn-cta-hover min-h-[40px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center justify-center"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

/** Floating Back-to-Top button positioned cleanly above the right Quick Menu FAB. */
export function BackToTopButton({ isAdmin = false }: { isAdmin?: boolean }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setVisible(window.scrollY > 420);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  if (!visible) return null;

  return (
    <button
      type="button"
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      aria-label="উপরে ফিরে যান"
      title="উপরে ফিরে যান"
      className={`no-print fixed bottom-[calc(8.1rem+env(safe-area-inset-bottom))] lg:bottom-[4.25rem] right-4 lg:right-[18px] z-30 w-10 h-10 rounded-full shadow-md border flex items-center justify-center transition-all duration-200 ${
        isAdmin
          ? 'bg-[#1D1710]/95 hover:bg-[#2E2418] text-amber-300 border-amber-400/50'
          : 'bg-white/95 hover:bg-teal-50 dark:bg-[#131E1C]/95 dark:hover:bg-[#1C2B28] text-teal-800 dark:text-teal-300 border-slate-200 dark:border-[#243734]'
      }`}
    >
      <ArrowUp className="w-4 h-4" />
    </button>
  );
}
