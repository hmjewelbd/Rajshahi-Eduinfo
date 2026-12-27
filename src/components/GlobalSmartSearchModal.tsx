import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CornerDownLeft,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { toBengaliDigits } from '../types';
import {
  GLOBAL_SEARCH_CATEGORY_LABELS,
  normalizeSearchText,
  runGlobalInstantSearch,
  type GlobalSearchCategory,
  type GlobalSearchItem,
} from '../utils/globalSearchEngine';

interface GlobalSmartSearchModalProps {
  index: GlobalSearchItem[];
  onSelect: (item: GlobalSearchItem) => void;
  onClose: () => void;
}

const QUICK_CHIPS = [
  'মোরশেদ',
  '999',
  'রাবি',
  'O+',
  'তালাইমারী',
  'বিরিয়ানি',
  'লাইভ পরীক্ষা',
  'SSC',
  'পপুলার',
];

const BN_TO_EN: Record<string, string> = {
  '০': '0', '১': '1', '২': '2', '৩': '3', '৪': '4',
  '৫': '5', '৬': '6', '৭': '7', '৮': '8', '৯': '9',
};

function normChar(ch: string): string {
  return (BN_TO_EN[ch] || ch).toLowerCase();
}

/**
 * Safely highlight partial word/digit matches in JSX without using raw HTML injection.
 * Supports matching Bengali digits (`০-৯`) against English digits (`0-9`) seamlessly.
 */
function HighlightText({ text, query }: { text: string; query: string }) {
  if (!text) return null;
  const normQ = normalizeSearchText(query);
  if (!normQ) return <>{text}</>;
  const tokens = normQ.split(' ').filter((t) => t.length >= 1);
  if (tokens.length === 0) return <>{text}</>;

  const chars = Array.from(text);
  const normChars = chars.map(normChar);
  const normFull = normChars.join('');
  const flags = new Array<boolean>(chars.length).fill(false);

  for (const tok of tokens) {
    let from = 0;
    while (from < normFull.length) {
      const idx = normFull.indexOf(tok, from);
      if (idx === -1) break;
      for (let i = idx; i < Math.min(chars.length, idx + tok.length); i += 1) {
        flags[i] = true;
      }
      from = idx + Math.max(1, tok.length);
    }
  }

  const segments: Array<{ str: string; hit: boolean }> = [];
  for (let i = 0; i < chars.length; i += 1) {
    const last = segments[segments.length - 1];
    if (last && last.hit === flags[i]) {
      last.str += chars[i];
    } else {
      segments.push({ str: chars[i], hit: flags[i] });
    }
  }

  return (
    <>
      {segments.map((seg, idx) =>
        seg.hit ? (
          <mark
            key={idx}
            className="bg-amber-200/90 dark:bg-amber-500/35 text-slate-950 dark:text-amber-100 rounded px-0.5 font-semibold"
          >
            {seg.str}
          </mark>
        ) : (
          <span key={idx}>{seg.str}</span>
        )
      )}
    </>
  );
}

const ORDERED_CATEGORIES: GlobalSearchCategory[] = [
  'all',
  'institution',
  'doctor',
  'hub',
  'admission',
  'lifestyle',
  'offer_news',
  'study',
  'community',
  'menu',
];

export function GlobalSmartSearchModal({
  index,
  onSelect,
  onClose,
}: GlobalSmartSearchModalProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<GlobalSearchCategory>('all');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 20);
    return () => window.clearTimeout(timer);
  }, []);

  const { matches, countsByCategory } = useMemo(
    () => runGlobalInstantSearch(index, query, category, 70),
    [index, query, category]
  );

  useEffect(() => {
    setActiveIdx(0);
  }, [query, category]);

  useEffect(() => {
    const el = listRef.current?.querySelector(`[data-search-idx="${activeIdx}"]`);
    if (el instanceof HTMLElement) {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIdx]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIdx((prev) => (matches.length ? Math.min(matches.length - 1, prev + 1) : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIdx((prev) => Math.max(0, prev - 1));
      } else if (e.key === 'Enter' && matches[activeIdx]) {
        e.preventDefault();
        onSelect(matches[activeIdx].item);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [matches, activeIdx, onSelect, onClose]);

  const visibleCategories = useMemo(() => {
    if (!query.trim()) return [];
    return ORDERED_CATEGORIES.filter((cat) => cat === 'all' || countsByCategory[cat] > 0);
  }, [query, countsByCategory]);

  return (
    <div
      className="fixed inset-0 z-[90] flex items-start justify-center bg-slate-950/60 backdrop-blur-sm p-2.5 pt-4 sm:p-6 sm:pt-[8vh]"
      role="dialog"
      aria-modal="true"
      aria-label="ইউনিভার্সাল স্মার্ট সার্চ"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl sm:rounded-3xl bg-white dark:bg-[#111C1A] border border-slate-200 dark:border-[#243734] shadow-2xl overflow-hidden flex flex-col max-h-[88dvh] sm:max-h-[80vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Instant Search Input */}
        <div className="flex items-center gap-2.5 px-3.5 sm:px-4 py-3 border-b border-slate-200 dark:border-[#1E2E2B]">
          <Search className="w-5 h-5 text-teal-700 dark:text-teal-300 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="যেকোনো শব্দ, নাম, নম্বর, রক্তের গ্রুপ, ডাক্তার, রুট, অফার লিখুন..."
            className="flex-1 min-w-0 bg-transparent text-sm sm:text-base text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setCategory('all');
                inputRef.current?.focus();
              }}
              aria-label="মুছে ফেলুন"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1C2B28]"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="hidden sm:inline-flex items-center px-2 py-1 rounded-lg border border-slate-200 dark:border-[#2B403C] text-[10px] font-bold text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1C2B28]"
          >
            Esc
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="sm:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-[#1C2B28]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Quick Chips when empty OR Live Category Tabs when searching */}
        {!query.trim() ? (
          <div className="px-3.5 sm:px-4 py-2.5 border-b border-slate-100 dark:border-[#1B2A27] flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400 mr-1">
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              দ্রুত খুঁজুন:
            </span>
            {QUICK_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => {
                  setQuery(chip);
                  setCategory('all');
                  inputRef.current?.focus();
                }}
                className="px-2.5 py-1 rounded-full bg-slate-100 dark:bg-[#192825] hover:bg-teal-100 dark:hover:bg-teal-900/50 text-[11px] font-semibold text-slate-700 dark:text-slate-200 transition-colors"
              >
                {chip}
              </button>
            ))}
          </div>
        ) : (
          <div className="px-3.5 sm:px-4 py-2 border-b border-slate-100 dark:border-[#1B2A27] flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {visibleCategories.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-teal-700 text-white'
                      : 'bg-slate-100 dark:bg-[#192825] text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-[#223632]'
                  }`}
                >
                  {GLOBAL_SEARCH_CATEGORY_LABELS[cat]} ({toBengaliDigits(countsByCategory[cat])})
                </button>
              );
            })}
          </div>
        )}

        {/* Instant Results List */}
        <div ref={listRef} className="flex-1 overflow-y-auto p-2 space-y-1">
          {!query.trim() && (
            <p className="px-2.5 pt-1 pb-1.5 text-[11px] font-bold text-slate-400 dark:text-slate-500">
              সকল সেকশন ও দ্রুত নেভিগেশন ({toBengaliDigits(index.length)}টি তথ্য ইনডেক্স করা আছে)
            </p>
          )}

          {matches.length === 0 ? (
            <div className="py-12 px-4 text-center space-y-1.5">
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                “{query}” দিয়ে কোনো ফলাফল পাওয়া যায়নি
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                বানান একটু ছোট করে বা ইংরেজি/বাংলা সংখ্যা বদলে চেষ্টা করুন।
              </p>
            </div>
          ) : (
            matches.map(({ item, matchedField }, idx) => {
              const isSelected = idx === activeIdx;
              return (
                <button
                  key={item.id}
                  data-search-idx={idx}
                  type="button"
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => onSelect(item)}
                  className={`w-full text-left px-3 py-2.5 rounded-xl flex items-start justify-between gap-3 transition-colors ${
                    isSelected
                      ? 'bg-teal-50 dark:bg-teal-950/55 ring-1 ring-teal-500/35'
                      : 'hover:bg-slate-50 dark:hover:bg-[#172623]'
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold shrink-0 ${item.badgeColor}`}
                      >
                        {item.typeLabel}
                      </span>
                      {item.meta && (
                        <span className="text-[10.5px] font-semibold text-teal-700 dark:text-teal-300 tabular-nums truncate">
                          <HighlightText text={item.meta} query={query} />
                        </span>
                      )}
                    </div>
                    <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-snug">
                      <HighlightText text={item.title} query={query} />
                    </p>
                    {item.subtitle && (
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                        <HighlightText text={item.subtitle} query={query} />
                      </p>
                    )}
                    {query.trim() && matchedField && matchedField !== item.subtitle && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                        <HighlightText text={matchedField} query={query} />
                      </p>
                    )}
                  </div>
                  <div className="self-center shrink-0 text-slate-400 dark:text-slate-500">
                    {isSelected ? (
                      <CornerDownLeft className="w-4 h-4 text-teal-600 dark:text-teal-300" />
                    ) : (
                      <ArrowRight className="w-4 h-4" />
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Footer Hint */}
        <div className="px-4 py-2 border-t border-slate-100 dark:border-[#1B2A27] bg-slate-50/70 dark:bg-[#0D1614] flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-slate-500 dark:text-slate-400">
          <span>
            {query.trim()
              ? `মোট ${toBengaliDigits(countsByCategory.all)}টি মিল পাওয়া গেছে`
              : 'বাংলা ও ইংরেজি সংখ্যায় (যেমন 999 / ৯৯৯) আংশিক লিখেও খুঁজতে পারবেন'}
          </span>
          <span className="hidden sm:inline">↑↓ নির্বাচন · Enter খুলুন · Esc বন্ধ</span>
        </div>
      </div>
    </div>
  );
}
