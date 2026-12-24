import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Megaphone,
  Sparkles,
  X,
} from 'lucide-react';
import type { AppTab, PromotionItem, PromotionTheme } from '../types';
import { getTodayDhakaKey } from '../data/dailyQuizBank';

const DISMISS_STORAGE_KEY = 'reh_dismissed_promos_v1';
const DISMISS_TTL_MS = 24 * 60 * 60 * 1000;

const THEME_STYLES: Record<
  PromotionTheme,
  {
    banner: string;
    card: string;
    badgeAdmin: string;
    badgeSponsored: string;
    cta: string;
  }
> = {
  teal: {
    banner:
      'bg-gradient-to-r from-teal-700 to-emerald-700 text-white border-teal-600/60',
    card:
      'bg-gradient-to-br from-teal-50 via-white to-emerald-50/70 dark:from-teal-950/40 dark:via-[#131E1C] dark:to-emerald-950/25 border-teal-200 dark:border-teal-800/60 text-slate-900 dark:text-slate-100',
    badgeAdmin: 'bg-teal-700 text-white',
    badgeSponsored: 'bg-amber-500 text-slate-950',
    cta: 'bg-teal-700 hover:bg-teal-800 text-white',
  },
  amber: {
    banner:
      'bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 border-amber-400/70',
    card:
      'bg-gradient-to-br from-amber-50 via-white to-orange-50/70 dark:from-amber-950/35 dark:via-[#131E1C] dark:to-orange-950/20 border-amber-200 dark:border-amber-800/60 text-slate-900 dark:text-slate-100',
    badgeAdmin: 'bg-slate-900 text-amber-300',
    badgeSponsored: 'bg-amber-500 text-slate-950',
    cta: 'bg-amber-500 hover:bg-amber-400 text-slate-950',
  },
  indigo: {
    banner:
      'bg-gradient-to-r from-indigo-700 to-blue-700 text-white border-indigo-600/60',
    card:
      'bg-gradient-to-br from-indigo-50 via-white to-blue-50/70 dark:from-indigo-950/40 dark:via-[#131E1C] dark:to-blue-950/25 border-indigo-200 dark:border-indigo-800/60 text-slate-900 dark:text-slate-100',
    badgeAdmin: 'bg-indigo-700 text-white',
    badgeSponsored: 'bg-amber-500 text-slate-950',
    cta: 'bg-indigo-700 hover:bg-indigo-800 text-white',
  },
  rose: {
    banner:
      'bg-gradient-to-r from-rose-600 to-pink-600 text-white border-rose-500/60',
    card:
      'bg-gradient-to-br from-rose-50 via-white to-pink-50/70 dark:from-rose-950/40 dark:via-[#131E1C] dark:to-pink-950/25 border-rose-200 dark:border-rose-800/60 text-slate-900 dark:text-slate-100',
    badgeAdmin: 'bg-rose-600 text-white',
    badgeSponsored: 'bg-amber-500 text-slate-950',
    cta: 'bg-rose-600 hover:bg-rose-700 text-white',
  },
};

export function loadDismissedPromoIds(): Set<string> {
  try {
    const raw = localStorage.getItem(DISMISS_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as Record<string, number>;
    const now = Date.now();
    const out = new Set<string>();
    for (const [id, ts] of Object.entries(parsed)) {
      if (typeof ts === 'number' && now - ts < DISMISS_TTL_MS) {
        out.add(id);
      }
    }
    return out;
  } catch {
    return new Set();
  }
}

export function dismissPromoId(id: string): void {
  try {
    const raw = localStorage.getItem(DISMISS_STORAGE_KEY);
    const parsed: Record<string, number> = raw ? JSON.parse(raw) : {};
    const now = Date.now();
    const next: Record<string, number> = {};
    for (const [k, ts] of Object.entries(parsed)) {
      if (typeof ts === 'number' && now - ts < DISMISS_TTL_MS) {
        next[k] = ts;
      }
    }
    next[id] = now;
    localStorage.setItem(DISMISS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
}

export function isPromotionCurrentlyActive(promo: PromotionItem, todayKey?: string): boolean {
  if (!promo.isActive) return false;
  const today = todayKey || getTodayDhakaKey();
  if (promo.startDate && /^\d{4}-\d{2}-\d{2}$/.test(promo.startDate) && promo.startDate > today) {
    return false;
  }
  if (promo.endDate && /^\d{4}-\d{2}-\d{2}$/.test(promo.endDate) && promo.endDate < today) {
    return false;
  }
  return true;
}

function getSafeExternalUrl(raw?: string): string | null {
  const url = (raw || '').trim();
  if (/^https:\/\//i.test(url)) return url;
  return null;
}

function handleInternalPromoAction(
  promo: PromotionItem,
  onNavigateTab: (tab: AppTab) => void,
  onOpenQuiz: () => void,
  onShareApp: () => void
) {
  const url = (promo.ctaUrl || '').trim();
  if (!url) {
    onShareApp();
    return;
  }
  if (url === 'tab:quiz') {
    onOpenQuiz();
    return;
  }
  if (url === 'tab:share') {
    onShareApp();
    return;
  }
  if (url.startsWith('tab:')) {
    const tab = url.slice(4) as AppTab;
    const valid: AppTab[] = [
      'directory',
      'offers',
      'compare',
      'admission',
      'notes',
      'generator',
      'mess',
      'house',
      'food',
      'news',
    ];
    if (valid.includes(tab)) {
      onNavigateTab(tab);
    }
  }
}

function PromoCta({
  promo,
  className,
  iconSize,
  fallbackLabel,
  onNavigateTab,
  onOpenQuiz,
  onShareApp,
}: {
  promo: PromotionItem;
  className: string;
  iconSize: string;
  fallbackLabel: string;
  onNavigateTab: (tab: AppTab) => void;
  onOpenQuiz: () => void;
  onShareApp: () => void;
}) {
  const externalUrl = getSafeExternalUrl(promo.ctaUrl);
  if (externalUrl) {
    return (
      <a
        href={externalUrl}
        target="_blank"
        rel="noopener noreferrer"
        className={className}
      >
        {promo.ctaLabel || fallbackLabel}
        <ExternalLink className={iconSize} />
      </a>
    );
  }
  return (
    <button
      type="button"
      onClick={() => handleInternalPromoAction(promo, onNavigateTab, onOpenQuiz, onShareApp)}
      className={className}
    >
      {promo.ctaLabel || fallbackLabel}
      <ArrowRight className={iconSize} />
    </button>
  );
}

interface CommonActionProps {
  onNavigateTab: (tab: AppTab) => void;
  onOpenQuiz: () => void;
  onShareApp: () => void;
}

interface TopPromoBannerProps extends CommonActionProps {
  promotions: PromotionItem[];
}

export function TopPromoBanner({
  promotions,
  onNavigateTab,
  onOpenQuiz,
  onShareApp,
}: TopPromoBannerProps) {
  const [dismissed, setDismissed] = useState<Set<string>>(() => loadDismissedPromoIds());
  const [index, setIndex] = useState(0);

  const visible = useMemo(() => {
    const today = getTodayDhakaKey();
    return promotions
      .filter((p) => p.placement === 'top_banner' && isPromotionCurrentlyActive(p, today) && !dismissed.has(p.id))
      .sort((a, b) => (b.priority || 0) - (a.priority || 0));
  }, [promotions, dismissed]);

  useEffect(() => {
    if (visible.length <= 1) return;
    const t = window.setInterval(() => {
      setIndex((i) => (i + 1) % visible.length);
    }, 7000);
    return () => window.clearInterval(t);
  }, [visible.length]);

  if (visible.length === 0) return null;
  const active = visible[index % visible.length];
  const theme = THEME_STYLES[active.theme] || THEME_STYLES.teal;

  return (
    <div className={`rounded-2xl border px-3.5 py-2.5 sm:px-4 sm:py-3 shadow-xs transition-colors ${theme.banner}`}>
      <div className="flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div className="w-8 h-8 rounded-xl bg-black/15 flex items-center justify-center shrink-0">
            {active.kind === 'sponsored' ? (
              <Sparkles className="w-4 h-4" />
            ) : (
              <Megaphone className="w-4 h-4" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="px-2 py-0.5 rounded-md bg-black/20 text-[10px] font-bold">
                {active.kind === 'sponsored'
                  ? `স্পন্সরড${active.sponsorName ? ` · ${active.sponsorName}` : ''}`
                  : 'ঘোষণা'}
              </span>
              <p className="text-xs sm:text-sm font-bold leading-snug truncate">{active.title}</p>
            </div>
            {active.message && (
              <p className="text-[11px] sm:text-xs opacity-90 line-clamp-1 mt-0.5">{active.message}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {visible.length > 1 && (
            <div className="hidden sm:flex items-center gap-0.5">
              <button
                type="button"
                aria-label="আগের ঘোষণা"
                onClick={() => setIndex((i) => (i - 1 + visible.length) % visible.length)}
                className="w-7 h-7 rounded-lg bg-black/15 hover:bg-black/25 flex items-center justify-center"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="পরের ঘোষণা"
                onClick={() => setIndex((i) => (i + 1) % visible.length)}
                className="w-7 h-7 rounded-lg bg-black/15 hover:bg-black/25 flex items-center justify-center"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          <PromoCta
            promo={active}
            fallbackLabel="দেখুন"
            iconSize="w-3 h-3"
            className="min-h-[32px] px-3 rounded-xl bg-white text-slate-950 hover:bg-slate-100 text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap"
            onNavigateTab={onNavigateTab}
            onOpenQuiz={onOpenQuiz}
            onShareApp={onShareApp}
          />
          <button
            type="button"
            aria-label="ব্যানার বন্ধ করুন"
            onClick={() => {
              dismissPromoId(active.id);
              setDismissed((prev) => new Set([...prev, active.id]));
            }}
            className="w-7 h-7 rounded-lg bg-black/15 hover:bg-black/25 flex items-center justify-center shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

interface InlineSponsoredCardProps extends CommonActionProps {
  promo: PromotionItem;
  onDismiss: (id: string) => void;
}

export function InlineSponsoredCard({
  promo,
  onDismiss,
  onNavigateTab,
  onOpenQuiz,
  onShareApp,
}: InlineSponsoredCardProps) {
  const theme = THEME_STYLES[promo.theme] || THEME_STYLES.amber;

  return (
    <article
      className={`rounded-2xl border overflow-hidden flex flex-col justify-between p-4 gap-3 relative ${theme.card}`}
    >
      <button
        type="button"
        aria-label="বিজ্ঞাপন লুকান"
        onClick={() => {
          dismissPromoId(promo.id);
          onDismiss(promo.id);
        }}
        className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-black/10 hover:bg-black/20 flex items-center justify-center text-slate-600 dark:text-slate-300"
      >
        <X className="w-3.5 h-3.5" />
      </button>

      <div className="space-y-2.5 pr-6">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span
            className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
              promo.kind === 'sponsored' ? theme.badgeSponsored : theme.badgeAdmin
            }`}
          >
            {promo.kind === 'sponsored' ? 'স্পন্সরড বিজ্ঞাপন' : 'সুপার এডমিন প্রচার'}
          </span>
          {promo.sponsorName && (
            <span className="text-[11px] font-semibold opacity-75">{promo.sponsorName}</span>
          )}
        </div>

        {promo.imageUrl && (
          <img
            src={promo.imageUrl}
            alt={promo.title}
            loading="lazy"
            decoding="async"
            className="w-full h-32 object-cover rounded-xl border border-black/5"
          />
        )}

        <div className="space-y-1">
          <h3 className="font-display text-base font-bold leading-snug">{promo.title}</h3>
          <p className="text-xs opacity-85 leading-relaxed line-clamp-3">{promo.message}</p>
        </div>
      </div>

      <PromoCta
        promo={promo}
        fallbackLabel="বিস্তারিত দেখুন"
        iconSize="w-3.5 h-3.5"
        className={`min-h-[40px] w-full px-4 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${theme.cta}`}
        onNavigateTab={onNavigateTab}
        onOpenQuiz={onOpenQuiz}
        onShareApp={onShareApp}
      />
    </article>
  );
}

interface FloatingPromoCardProps extends CommonActionProps {
  promotions: PromotionItem[];
}

export function FloatingPromoCard({
  promotions,
  onNavigateTab,
  onOpenQuiz,
  onShareApp,
}: FloatingPromoCardProps) {
  const [dismissed, setDismissed] = useState<Set<string>>(() => loadDismissedPromoIds());
  const [ready, setReady] = useState(false);

  const active = useMemo(() => {
    const today = getTodayDhakaKey();
    return promotions
      .filter((p) => p.placement === 'floating_card' && isPromotionCurrentlyActive(p, today) && !dismissed.has(p.id))
      .sort((a, b) => (b.priority || 0) - (a.priority || 0))[0];
  }, [promotions, dismissed]);

  useEffect(() => {
    if (!active) return;
    const t = window.setTimeout(() => setReady(true), 3500);
    return () => window.clearTimeout(t);
  }, [active]);

  if (!active || !ready) return null;
  const theme = THEME_STYLES[active.theme] || THEME_STYLES.teal;

  return (
    <aside
      aria-live="polite"
      className={`no-print fixed left-3.5 lg:left-4 bottom-[calc(8.1rem+env(safe-area-inset-bottom))] lg:bottom-[4.25rem] z-30 w-[calc(100vw-4.5rem)] max-w-xs rounded-2xl border shadow-xl p-3.5 space-y-2 animate-sheet-up ${theme.card}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span
            className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
              active.kind === 'sponsored' ? theme.badgeSponsored : theme.badgeAdmin
            }`}
          >
            {active.kind === 'sponsored' ? 'স্পন্সরড' : 'বিশেষ নোটিশ'}
          </span>
          {active.sponsorName && (
            <span className="text-[10.5px] font-semibold opacity-75 truncate">{active.sponsorName}</span>
          )}
        </div>
        <button
          type="button"
          aria-label="বন্ধ করুন"
          onClick={() => {
            dismissPromoId(active.id);
            setDismissed((prev) => new Set([...prev, active.id]));
          }}
          className="w-6 h-6 rounded-full bg-black/10 hover:bg-black/20 flex items-center justify-center shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
      <p className="text-xs font-bold leading-snug">{active.title}</p>
      {active.message && <p className="text-[11px] opacity-85 line-clamp-2 leading-relaxed">{active.message}</p>}
      <PromoCta
        promo={active}
        fallbackLabel="বিস্তারিত দেখুন"
        iconSize="w-3 h-3"
        className={`min-h-[34px] w-full px-3 rounded-xl text-[11px] font-bold inline-flex items-center justify-center gap-1.5 ${theme.cta}`}
        onNavigateTab={onNavigateTab}
        onOpenQuiz={onOpenQuiz}
        onShareApp={onShareApp}
      />
    </aside>
  );
}
