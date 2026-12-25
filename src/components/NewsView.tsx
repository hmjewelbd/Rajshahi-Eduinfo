import { useMemo, useState } from 'react';
import { ModalBackButton } from './ModalBackButton';
import {
  Check,
  Copy,
  ExternalLink,
  Newspaper,
  Pin,
  Plus,
  Search,
  Settings2,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  isNewsPublished,
  NEWS_LABELS,
  sortNewsArticles,
  toBengaliDigits,
  type NewsArticle,
  type NewsCategory,
  type NewsStatus,
} from '../types';
import { IMAGE_ASSETS, getNewsImage } from '../data/seedData';
import { sanitizeExternalUrl } from '../utils/security';
import { cleanNewsForDisplay } from '../utils/cleanNews';
import type { NewsEnhanceResult } from './AdminNewsSection';

export interface NewNewsInput {
  title: string;
  category: NewsCategory;
  source: string;
  sourceDomain?: string;
  publishedLabel: string;
  publishedAtMs?: number;
  excerpt: string;
  body: string;
  externalUrl: string;
  status?: NewsStatus;
  isPinned?: boolean;
  isFeatured?: boolean;
  isAutoCollected?: boolean;
  fingerprint?: string;
}

interface Props {
  articles: NewsArticle[];
  user: User | null;
  isAdmin: boolean;
  onAddNews: (data: NewNewsInput) => Promise<void>;
  onUpdateNews?: (id: string, patch: Partial<NewNewsInput>) => Promise<void>;
  onDeleteNews: (id: string) => Promise<void>;
  onEnhanceNews?: (input: {
    title: string;
    source: string;
    excerpt: string;
    body: string;
    externalUrl?: string;
  }) => Promise<NewsEnhanceResult>;
  onOpenAdminNews?: () => void;
  onRequireLogin: () => void;
}

type SortMode = 'newest' | 'oldest' | 'title';

const CATEGORY_ALIASES: Record<NewsCategory, string[]> = {
  admission: ['ভর্তি', 'ভর্তি বিজ্ঞপ্তি', 'admission', 'admit', 'exam', 'বিশ্ববিদ্যালয়', 'মেডিকেল'],
  routine: ['রুটিন', 'পরীক্ষার রুটিন', 'সময়সূচি', 'routine', 'schedule', 'plan'],
  result: ['ফলাফল', 'রেজাল্ট', 'মার্কশিট', 'cgpa', 'gpa', 'result', 'marksheet'],
  institution: ['শিক্ষাপ্রতিষ্ঠান', 'স্কুল', 'কলেজ', 'মাদ্রাসা', 'প্রতিষ্ঠান', 'school', 'college'],
  recruitment: ['নিয়োগ', 'শিক্ষক নিয়োগ', 'ntrca', 'চাকরি', 'job', 'recruitment'],
  scholarship: ['বৃত্তি', 'উপবৃত্তি', 'মেধাবৃত্তি', 'অলিম্পিয়াড', 'scholarship', 'stipend'],
  board: ['শিক্ষা বোর্ড', 'বোর্ড', 'রাজশাহী বোর্ড', 'board', 'rajshahiboard'],
  ministry: ['মন্ত্রণালয়', 'শিক্ষা মন্ত্রণালয়', 'মাউশি', 'dshe', 'ministry', 'policy'],
  campus: ['ক্যাম্পাস', 'উৎসব', 'ল্যাব', 'পাঠাগার', 'campus', 'fest', 'college'],
  notice: ['নির্দেশিকা', 'নোটিশ', 'সতর্কবার্তা', 'বিজ্ঞপ্তি', 'notice', 'guideline'],
};

const QUICK_SEARCH_TERMS = [
  'ভর্তি',
  'রুটিন',
  'ফলাফল',
  'বৃত্তি',
  'নিয়োগ',
  'শিক্ষা বোর্ড',
  'রুয়েট',
  'রাজশাহী কলেজ',
];

function normalizeSearch(value: string): string {
  const bn = '০১২৩৪৫৬৭৮৯';
  return value
    .toLowerCase()
    .replace(/[০-৯]/g, (d) => String(bn.indexOf(d)))
    .replace(/[।,:;!?()[\]{}"'“”‘’—–|/\\-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function estimateReadMinutes(body: string): number {
  const words = body.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 110));
}

function NewsThumb({
  article,
  className,
  broken,
  onError,
}: {
  article: NewsArticle;
  className: string;
  broken: boolean;
  onError: () => void;
}) {
  if (broken) {
    return (
      <div
        className={`${className} bg-gradient-to-br from-slate-200 to-teal-100 dark:from-[#1B2B28] dark:to-[#0F1F1C] flex flex-col items-center justify-center gap-2 p-4 text-center`}
      >
        <Newspaper className="w-8 h-8 text-teal-800/70 dark:text-teal-300/70" />
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 line-clamp-2">
          {NEWS_LABELS[article.category]}
        </span>
      </div>
    );
  }
  return (
    <img
      src={getNewsImage(article.imageKey, article.category, article.id)}
      alt={article.title}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={onError}
      className={`${className} object-cover transition-transform duration-300 group-hover:scale-[1.03]`}
    />
  );
}

export function NewsView({
  articles,
  user,
  isAdmin,
  onAddNews,
  onUpdateNews,
  onDeleteNews,
  onEnhanceNews,
  onOpenAdminNews,
}: Props) {
  const [selectedCategory, setSelectedCategory] = useState<'all' | NewsCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('newest');
  const [activeArticle, setActiveArticle] = useState<NewsArticle | null>(null);
  const [readerScale, setReaderScale] = useState<0 | 1 | 2>(1);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [enhancingId, setEnhancingId] = useState<string | null>(null);
  const [enhanceError, setEnhanceError] = useState('');
  const [publishingDraft, setPublishingDraft] = useState(false);
  const [enhancedDraft, setEnhancedDraft] = useState<{
    articleId: string;
    mode: 'ai_grounded' | 'ai' | 'clean';
    title: string;
    source: string;
    excerpt: string;
    body: string;
    resolvedUrl?: string;
    editing: boolean;
  } | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [showAdd, setShowAdd] = useState(false);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<NewsCategory>('admission');
  const [source, setSource] = useState('রাজশাহী শিক্ষা ডেস্ক');
  const [excerpt, setExcerpt] = useState('');
  const [body, setBody] = useState('');
  const [externalUrl, setExternalUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Public feed strictly displays published articles (pinned -> featured -> newest)
  const publishedArticles = useMemo(
    () => sortNewsArticles(articles.filter((art) => isNewsPublished(art))),
    [articles]
  );

  const pendingCount = useMemo(
    () => articles.filter((art) => art.status === 'pending').length,
    [articles]
  );

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: publishedArticles.length };
    for (const key of Object.keys(NEWS_LABELS) as NewsCategory[]) {
      counts[key] = 0;
    }
    for (const art of publishedArticles) {
      counts[art.category] = (counts[art.category] || 0) + 1;
    }
    return counts;
  }, [publishedArticles]);

  const filtered = useMemo(() => {
    const qNorm = normalizeSearch(searchQuery);
    const tokens = qNorm ? qNorm.split(' ').filter(Boolean) : [];

    const matched = publishedArticles.filter((art) => {
      if (selectedCategory !== 'all' && art.category !== selectedCategory) {
        return false;
      }
      if (tokens.length === 0) return true;
      const haystack = normalizeSearch(
        [
          art.title,
          NEWS_LABELS[art.category],
          ...(CATEGORY_ALIASES[art.category] || []),
          art.source,
          art.sourceDomain || '',
          art.publishedLabel || '',
          art.excerpt,
          art.body,
        ].join(' ')
      );
      return tokens.every((tok) => haystack.includes(tok));
    });

    if (sortMode === 'oldest') {
      return [...matched].reverse();
    }
    if (sortMode === 'title') {
      return [...matched].sort((a, b) => a.title.localeCompare(b.title, 'bn'));
    }
    return matched;
  }, [publishedArticles, selectedCategory, searchQuery, sortMode]);

  const showLeadStory =
    selectedCategory === 'all' && !searchQuery.trim() && sortMode === 'newest' && filtered.length > 3;
  const leadArticle = showLeadStory ? filtered[0] : null;
  const gridArticles = showLeadStory ? filtered.slice(1) : filtered;

  const relatedArticles = useMemo(() => {
    if (!activeArticle) return [];
    const sameCat = publishedArticles.filter(
      (a) => a.id !== activeArticle.id && a.category === activeArticle.category
    );
    const fallback = publishedArticles.filter(
      (a) => a.id !== activeArticle.id && a.category !== activeArticle.category
    );
    return [...sameCat, ...fallback].slice(0, 3);
  }, [activeArticle, publishedArticles]);

  function markBroken(id: string) {
    setBrokenImages((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
  }

  async function handleCopyArticle(art: NewsArticle) {
    const clean = cleanNewsForDisplay(art);
    const parts = [clean.title];
    if (clean.source) parts.push(`সূত্র: ${clean.source}`);
    if (clean.bodyParagraphs.length > 0) {
      parts.push(clean.bodyParagraphs.join('\n\n'));
    } else if (clean.excerpt) {
      parts.push(clean.excerpt);
    }
    if (art.externalUrl && /^https?:\/\//i.test(art.externalUrl)) {
      parts.push(`মূল সূত্র: ${art.externalUrl}`);
    }
    try {
      await navigator.clipboard.writeText(parts.join('\n\n'));
      setCopiedId(art.id);
      setTimeout(() => setCopiedId(null), 2200);
    } catch {
      // clipboard unavailable
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (title.trim().length < 4 || excerpt.trim().length < 4 || body.trim().length < 10) {
      setError('শিরোনাম, সংক্ষিপ্ত সারসংক্ষেপ এবং বিস্তারিত সংবাদ সঠিকভাবে লিখুন।');
      return;
    }
    if (externalUrl.trim() && !/^https?:\/\//i.test(externalUrl.trim())) {
      setError('সোর্স লিংক অবশ্যই https:// দিয়ে শুরু হতে হবে।');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await onAddNews({
        title: title.trim().slice(0, 200),
        category,
        source: (source.trim() || 'রাজশাহী শিক্ষা').slice(0, 100),
        publishedLabel: 'আজ',
        excerpt: excerpt.trim().slice(0, 400),
        body: body.trim().slice(0, 8000),
        externalUrl: externalUrl.trim().slice(0, 500),
      });
      setTitle('');
      setExcerpt('');
      setBody('');
      setExternalUrl('');
      setShowAdd(false);
    } catch {
      setError('সংবাদ প্রকাশ করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।');
    } finally {
      setSaving(false);
    }
  }

  const inputCls =
    'w-full min-h-[44px] rounded-xl border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-[#1E1015] px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-600';

  const readerTextClass =
    readerScale === 0
      ? 'text-sm leading-7'
      : readerScale === 2
      ? 'text-lg leading-8'
      : 'text-[15.5px] leading-7';

  return (
    <section className="space-y-6">
      {/* Editorial Hero Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-rose-950 text-white min-h-[190px] flex items-end border border-rose-500/30 shadow-lg">
        <img
          src={IMAGE_ASSETS.news}
          alt="রাজশাহী শিক্ষা সংবাদ পোর্টাল"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover opacity-50"
        />
        <div className="absolute inset-0 bg-gradient-to-tr from-[#4C0519]/92 via-[#881337]/72 to-[#BE123C]/40" />
        <div className="relative z-10 p-6 md:p-8 flex flex-col md:flex-row md:items-end justify-between gap-4 w-full">
          <div className="space-y-1.5 max-w-2xl">
            <p className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-300/20 border border-amber-300/40 text-xs font-bold text-amber-200">
              শিক্ষা সংবাদ পোর্টাল
            </p>
            <h2 className="text-2xl md:text-3xl font-bold tracking-tight text-balance">
              ভর্তি, রুটিন, ফলাফল, বৃত্তি ও ক্যাম্পাসের সর্বশেষ খবর
            </h2>
            <p className="text-sm text-rose-50/90">
              রাজশাহী অঞ্চল ও সারাদেশের শিক্ষাসংক্রান্ত গুরুত্বপূর্ণ আপডেট — প্রতিটি সংবাদে চিত্র ও সহজ অনুসন্ধান সুবিধা।
            </p>
          </div>
          {isAdmin && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {onOpenAdminNews && (
                <button
                  type="button"
                  onClick={onOpenAdminNews}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl bg-amber-400 text-slate-950 hover:bg-amber-300 text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shadow"
                >
                  <Settings2 className="w-4 h-4" />
                  সংবাদ ড্যাশবোর্ড
                  {pendingCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-rose-700 text-white text-[10px] font-bold tabular-nums">
                      {toBengaliDigits(pendingCount)}
                    </span>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowAdd(true)}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white text-rose-900 hover:bg-rose-50 text-sm font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap shadow"
              >
                <Plus className="w-4 h-4" />
                নিউজ প্রকাশ করুন
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Modern Smart Search + Quick Terms + Sort Bar */}
      <div className="rounded-2xl border border-rose-100 dark:border-rose-900/45 bg-white dark:bg-[#1E1015] p-4 space-y-3 shadow-xs">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-rose-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="শিরোনাম, বিষয়, ভর্তি, রুটিন, রুয়েট, বৃত্তি বা যেকোনো শব্দ লিখুন..."
              aria-label="শিক্ষা সংবাদ খুঁজুন"
              className="w-full min-h-[46px] pl-10 pr-10 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/40 dark:bg-[#140B0E] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-600 focus:bg-white dark:focus:bg-[#1E1015]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="সার্চ মুছুন"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full flex items-center justify-center text-slate-500 hover:bg-rose-100 dark:hover:bg-rose-950/60"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <select
            aria-label="সংবাদ সাজানোর ক্রম"
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value as SortMode)}
            className="min-h-[46px] sm:w-44 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/40 dark:bg-[#140B0E] px-3 text-sm font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-600"
          >
            <option value="newest">সর্বশেষ প্রথমে</option>
            <option value="oldest">পুরাতন প্রথমে</option>
            <option value="title">শিরোনাম অনুযায়ী</option>
          </select>
        </div>

        {/* Quick 1-tap Keyword Suggestions */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs">
          <span className="text-slate-500 dark:text-slate-400 font-medium">দ্রুত খুঁজুন:</span>
          {QUICK_SEARCH_TERMS.map((term) => {
            const active = searchQuery.trim() === term;
            return (
              <button
                key={term}
                type="button"
                onClick={() => setSearchQuery(active ? '' : term)}
                className={`min-h-[30px] px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-gradient-to-r from-rose-700 to-pink-600 text-white'
                    : 'bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 hover:bg-rose-100 dark:hover:bg-rose-900/50'
                }`}
              >
                {term}
              </button>
            );
          })}
        </div>
      </div>

      {/* Category Filter Tabs with Live Counts */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {(
          [
            { id: 'all', label: 'সকল সংবাদ' },
            { id: 'admission', label: 'ভর্তি বিজ্ঞপ্তি' },
            { id: 'routine', label: 'পরীক্ষার রুটিন' },
            { id: 'result', label: 'ফলাফল' },
            { id: 'institution', label: 'শিক্ষাপ্রতিষ্ঠান' },
            { id: 'recruitment', label: 'শিক্ষক নিয়োগ' },
            { id: 'scholarship', label: 'বৃত্তি' },
            { id: 'board', label: 'শিক্ষা বোর্ড' },
            { id: 'ministry', label: 'শিক্ষা মন্ত্রণালয়' },
            { id: 'campus', label: 'ক্যাম্পাস নিউজ' },
            { id: 'notice', label: 'নির্দেশিকা' },
          ] as const
        ).map((tab) => {
          const isActive = selectedCategory === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSelectedCategory(tab.id)}
              className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 tabular-nums transition-colors ${
                isActive
                  ? 'bg-gradient-to-r from-rose-700 to-pink-600 text-white shadow-xs'
                  : 'bg-white dark:bg-[#1E1015] border border-rose-200/80 dark:border-rose-900/50 text-rose-900 dark:text-rose-200 hover:bg-rose-50 dark:hover:bg-rose-950/40'
              }`}
            >
              {tab.label} ({toBengaliDigits(categoryCounts[tab.id] || 0)})
            </button>
          );
        })}
      </div>

      {/* Live Result Summary */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <p className="tabular-nums">
          মোট {toBengaliDigits(filtered.length)}টি সংবাদ পাওয়া গেছে
          {selectedCategory !== 'all' ? ` · ${NEWS_LABELS[selectedCategory]}` : ''}
          {searchQuery.trim() ? ` · অনুসন্ধান: “${searchQuery.trim()}”` : ''}
        </p>
        {(selectedCategory !== 'all' || searchQuery.trim()) && (
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('all');
              setSearchQuery('');
            }}
            className="font-semibold text-rose-700 dark:text-rose-300 hover:underline whitespace-nowrap"
          >
            ফিল্টার মুছে ফেলুন
          </button>
        )}
      </div>

      {/* Empty State */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-rose-100 dark:border-rose-900/45 bg-white dark:bg-[#1E1015] p-10 text-center space-y-3">
          <Newspaper className="w-9 h-9 mx-auto text-rose-400" />
          <p className="font-semibold text-slate-800 dark:text-slate-100">
            কোনো সংবাদ খুঁজে পাওয়া যায়নি
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            অন্য কোনো শব্দ দিয়ে সার্চ করুন অথবা উপরের ক্যাটাগরি পরিবর্তন করে দেখুন।
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('all');
              setSearchQuery('');
            }}
            className="min-h-[40px] px-4 rounded-xl bg-gradient-to-r from-rose-700 to-pink-600 hover:from-rose-800 hover:to-pink-700 text-white text-xs font-bold"
          >
            সব সংবাদ দেখুন
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Tier 1: Lead Featured Illustrated Story */}
          {leadArticle && (
            <article
              onClick={() => {
                setConfirmDeleteId(null);
                setActiveArticle(leadArticle);
              }}
              className="group cursor-pointer overflow-hidden rounded-2xl border border-rose-100 dark:border-rose-900/45 bg-white dark:bg-[#1E1015] grid grid-cols-1 lg:grid-cols-12 items-stretch hover:border-rose-400/80 shadow-xs hover:shadow-md transition-all"
            >
              <div className="lg:col-span-6 overflow-hidden bg-rose-50 dark:bg-[#140B0E] aspect-[4/3] lg:aspect-auto">
                <NewsThumb
                  article={leadArticle}
                  broken={!!brokenImages[leadArticle.id]}
                  onError={() => markBroken(leadArticle.id)}
                  className="w-full h-full lg:min-h-[290px]"
                />
              </div>
              <div className="lg:col-span-6 p-6 md:p-8 flex flex-col justify-center space-y-3">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                  {leadArticle.isPinned && (
                    <span className="inline-flex items-center gap-1 font-bold text-amber-700 dark:text-amber-300">
                      <Pin className="w-3 h-3" />
                      পিনকৃত
                    </span>
                  )}
                  {leadArticle.isFeatured && (
                    <span className="inline-flex items-center gap-1 font-bold text-rose-700 dark:text-rose-300">
                      <Star className="w-3 h-3 fill-current" />
                      বিশেষ
                    </span>
                  )}
                  <span className="font-bold text-rose-700 dark:text-rose-300">
                    প্রধান সংবাদ
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    {NEWS_LABELS[leadArticle.category]}
                  </span>
                  {leadArticle.publishedLabel && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{leadArticle.publishedLabel}</span>
                    </>
                  )}
                </div>
                <h3 className="text-2xl md:text-[26px] font-bold leading-snug text-slate-900 dark:text-slate-100 group-hover:text-rose-700 dark:group-hover:text-rose-300 transition-colors text-balance">
                  {leadArticle.title}
                </h3>
                <p className="text-sm md:text-[15px] text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3">
                  {leadArticle.excerpt}
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs text-slate-500 dark:text-slate-400 border-t border-rose-100 dark:border-rose-900/35">
                  <span>
                    {leadArticle.source} · {toBengaliDigits(estimateReadMinutes(leadArticle.body))} মিনিট পড়া
                  </span>
                  <span className="font-bold text-rose-700 dark:text-rose-300">
                    বিস্তারিত পড়ুন →
                  </span>
                </div>
              </div>
            </article>
          )}

          {/* Tier 2: Illustrated News Grid (Every card has a 4:3 image!) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {gridArticles.map((art) => (
              <article
                key={art.id}
                onClick={() => {
                  setConfirmDeleteId(null);
                  setActiveArticle(art);
                }}
                className="group cursor-pointer overflow-hidden rounded-2xl border border-rose-100 dark:border-rose-900/45 bg-white dark:bg-[#1E1015] flex flex-col hover:border-rose-400/80 shadow-xs hover:shadow-md transition-all"
              >
                <div className="aspect-[4/3] w-full overflow-hidden bg-rose-50 dark:bg-[#140B0E]">
                  <NewsThumb
                    article={art}
                    broken={!!brokenImages[art.id]}
                    onError={() => markBroken(art.id)}
                    className="w-full h-full"
                  />
                </div>
                <div className="p-4 flex flex-col flex-1 gap-2">
                  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {art.isPinned && (
                      <Pin className="w-3 h-3 text-amber-600 dark:text-amber-300 shrink-0" aria-label="পিনকৃত" />
                    )}
                    {art.isFeatured && (
                      <Star className="w-3 h-3 text-rose-600 dark:text-rose-300 fill-current shrink-0" aria-label="বিশেষ" />
                    )}
                    <span className="font-bold text-rose-700 dark:text-rose-300">
                      {NEWS_LABELS[art.category]}
                    </span>
                    {art.publishedLabel && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{art.publishedLabel}</span>
                      </>
                    )}
                  </div>
                  <h3 className="text-[16px] font-bold leading-snug text-slate-900 dark:text-slate-100 group-hover:text-rose-700 dark:group-hover:text-rose-300 transition-colors line-clamp-2">
                    {cleanNewsForDisplay(art).title}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-2 flex-1">
                    {cleanNewsForDisplay(art).excerpt}
                  </p>
                  <div className="flex items-center justify-between gap-2 pt-2 mt-auto border-t border-rose-100/80 dark:border-rose-900/35 text-xs text-slate-500 dark:text-slate-400">
                    <span className="truncate">{cleanNewsForDisplay(art).source}</span>
                    <span className="font-bold text-rose-700 dark:text-rose-300 whitespace-nowrap shrink-0">
                      পড়ুন →
                    </span>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* Rich Illustrated Reading Modal */}
      {activeArticle && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/60 backdrop-blur-sm p-0 md:p-6 overflow-hidden"
          role="dialog"
          aria-modal="true"
          onClick={() => {
            setConfirmDeleteId(null);
            setActiveArticle(null);
          }}
        >
          <div
            className="animate-sheet-up w-full max-w-full min-w-0 md:max-w-2xl max-h-[92dvh] overflow-y-auto overflow-x-hidden rounded-t-3xl md:rounded-3xl bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#223330]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Cover Image */}
            <div className="relative aspect-[16/9] w-full overflow-hidden bg-slate-900">
              <NewsThumb
                article={activeArticle}
                broken={!!brokenImages[activeArticle.id]}
                onError={() => markBroken(activeArticle.id)}
                className="w-full h-full"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-black/25 pointer-events-none" />
              <ModalBackButton
                variant="overlay"
                onClick={() => {
                  setConfirmDeleteId(null);
                  setActiveArticle(null);
                }}
                className="absolute top-3 left-3 min-h-[40px] min-w-[40px]"
              />
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteId(null);
                  setActiveArticle(null);
                }}
                aria-label="বন্ধ করুন"
                className="absolute top-3 right-3 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-black/55 hover:bg-black/75 text-white backdrop-blur-sm"
              >
                <X className="w-5 h-5" />
              </button>
              <div className="absolute bottom-3 left-5 right-5 text-xs text-white/90 font-medium">
                {NEWS_LABELS[activeArticle.category]}
                {activeArticle.publishedLabel ? ` · ${activeArticle.publishedLabel}` : ''}
                {` · ${toBengaliDigits(estimateReadMinutes(cleanNewsForDisplay(activeArticle).cleanBody))} মিনিট পড়া`}
              </div>
            </div>

            {(() => {
              const cleaned = cleanNewsForDisplay(activeArticle);
              const draftForThis =
                enhancedDraft && enhancedDraft.articleId === activeArticle.id ? enhancedDraft : null;
              const displayTitle = draftForThis ? draftForThis.title : cleaned.title;
              const displaySource = draftForThis ? draftForThis.source : cleaned.source;
              const displayParagraphs = draftForThis
                ? draftForThis.body
                    .split(/\n{2,}|\n/)
                    .map((p) => p.trim())
                    .filter(Boolean)
                : cleaned.bodyParagraphs;

              return (
            <div className="p-5 md:p-7 space-y-5">
              {draftForThis && (
                <div className="rounded-2xl border border-teal-300 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/35 p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-900 dark:text-teal-200">
                      <Sparkles className="w-4 h-4" />
                      {draftForThis.mode === 'ai_grounded'
                        ? 'AI যাচাইকৃত পরিপূর্ণ সংবাদ প্রস্তুত — যাচাই করে পাবলিশ করুন'
                        : draftForThis.mode === 'ai'
                        ? 'AI পরিমার্জিত পরিপূর্ণ সংবাদ প্রস্তুত — যাচাই করে পাবলিশ করুন'
                        : 'পরিষ্কারকৃত সংবাদ প্রস্তুত'}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setEnhancedDraft((prev) =>
                          prev ? { ...prev, editing: !prev.editing } : prev
                        )
                      }
                      className="min-h-[32px] px-2.5 rounded-lg border border-teal-500/60 bg-white dark:bg-[#0F1817] text-[11px] font-bold text-teal-800 dark:text-teal-200"
                    >
                      {draftForThis.editing ? 'প্রিভিউ দেখুন' : 'সম্পাদনা করুন'}
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={publishingDraft}
                      onClick={async () => {
                        if (!onUpdateNews) return;
                        setPublishingDraft(true);
                        setEnhanceError('');
                        try {
                          const nextUrl = draftForThis.resolvedUrl || activeArticle.externalUrl || '';
                          const patch = {
                            title: draftForThis.title.trim().slice(0, 200),
                            source: (draftForThis.source.trim() || cleaned.source).slice(0, 100),
                            excerpt: draftForThis.excerpt.trim().slice(0, 400),
                            body: draftForThis.body.trim().slice(0, 8000),
                            ...(nextUrl && nextUrl !== activeArticle.externalUrl ? { externalUrl: nextUrl } : {}),
                            status: 'published' as const,
                            publishedAtMs: Date.now(),
                          };
                          await onUpdateNews(activeArticle.id, patch);
                          setActiveArticle({ ...activeArticle, ...patch });
                          setEnhancedDraft(null);
                        } catch (err) {
                          setEnhanceError(
                            err instanceof Error ? err.message : 'সংবাদ প্রকাশ করা যায়নি।'
                          );
                        } finally {
                          setPublishingDraft(false);
                        }
                      }}
                      className="min-h-[38px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60"
                    >
                      <Check className="w-3.5 h-3.5" />
                      {publishingDraft ? 'প্রকাশ হচ্ছে...' : 'পাবলিশ করুন (সবার জন্য উন্মুক্ত)'}
                    </button>
                    <button
                      type="button"
                      disabled={publishingDraft}
                      onClick={() => setEnhancedDraft(null)}
                      className="min-h-[38px] px-3.5 rounded-xl border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#0F1817] text-xs font-semibold"
                    >
                      বাতিল
                    </button>
                  </div>
                </div>
              )}

              {enhanceError && (
                <p className="text-xs font-semibold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-xl px-3.5 py-2.5">
                  {enhanceError}
                </p>
              )}

              {draftForThis && draftForThis.editing ? (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold mb-1">সংবাদের শিরোনাম</label>
                    <input
                      type="text"
                      maxLength={200}
                      value={draftForThis.title}
                      onChange={(e) =>
                        setEnhancedDraft({ ...draftForThis, title: e.target.value })
                      }
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1">সূত্র</label>
                    <input
                      type="text"
                      maxLength={100}
                      value={draftForThis.source}
                      onChange={(e) =>
                        setEnhancedDraft({ ...draftForThis, source: e.target.value })
                      }
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1">সংক্ষিপ্ত সারসংক্ষেপ</label>
                    <input
                      type="text"
                      maxLength={400}
                      value={draftForThis.excerpt}
                      onChange={(e) =>
                        setEnhancedDraft({ ...draftForThis, excerpt: e.target.value })
                      }
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1">পরিপূর্ণ বিস্তারিত সংবাদ</label>
                    <textarea
                      rows={11}
                      maxLength={8000}
                      value={draftForThis.body}
                      onChange={(e) =>
                        setEnhancedDraft({ ...draftForThis, body: e.target.value })
                      }
                      className="w-full rounded-xl border border-teal-300 dark:border-teal-800 bg-white dark:bg-[#0F1817] px-3.5 py-2.5 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </div>
                </div>
              ) : (
                <>
                  {/* 1. সংবাদের শিরোনাম */}
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <h3 className="text-xl md:text-2xl font-bold leading-snug text-slate-900 dark:text-slate-100 text-balance">
                      {displayTitle}
                    </h3>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        aria-label="লেখা ছোট করুন"
                        onClick={() => setReaderScale((s) => (s > 0 ? ((s - 1) as 0 | 1 | 2) : s))}
                        className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-[#2B403C] text-xs font-bold hover:bg-slate-100 dark:hover:bg-[#1C2B28]"
                      >
                        অ−
                      </button>
                      <button
                        type="button"
                        aria-label="লেখা বড় করুন"
                        onClick={() => setReaderScale((s) => (s < 2 ? ((s + 1) as 0 | 1 | 2) : s))}
                        className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 dark:border-[#2B403C] text-xs font-bold hover:bg-slate-100 dark:hover:bg-[#1C2B28]"
                      >
                        অ+
                      </button>
                    </div>
                  </div>

                  {/* 2. সূত্র */}
                  <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm pb-3.5 border-b border-slate-200 dark:border-[#223330] text-slate-600 dark:text-slate-300">
                    <span className="font-bold text-rose-700 dark:text-rose-300">সূত্র:</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">{displaySource}</span>
                    {activeArticle.publishedLabel && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{activeArticle.publishedLabel}</span>
                      </>
                    )}
                  </div>

                  {/* 3. বিস্তারিত মূল অংশ (AI পরিমার্জিত, কোড-মুক্ত ও পুনরাবৃত্তিহীন) */}
                  <div className={`${readerTextClass} space-y-3.5 text-slate-800 dark:text-slate-200 max-w-prose leading-relaxed`}>
                    {displayParagraphs.map((para, i) => (
                      <p key={i}>{para}</p>
                    ))}
                  </div>
                </>
              )}

              {/* 4. মূল উৎসের লিংক বাটন ও অ্যাকশনসমূহ */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-4 border-t border-slate-200 dark:border-[#223330]">
                <div className="flex flex-wrap items-center gap-2">
                  {sanitizeExternalUrl(activeArticle.externalUrl) && (
                    <a
                      href={sanitizeExternalUrl(activeArticle.externalUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[40px] px-4 rounded-xl bg-gradient-to-r from-rose-700 to-pink-600 hover:from-rose-800 hover:to-pink-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      মূল উৎস দেখুন
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => handleCopyArticle(activeArticle)}
                    className="min-h-[40px] px-4 rounded-xl border border-slate-300 dark:border-[#2B403C] hover:bg-slate-50 dark:hover:bg-[#1C2B28] text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    {copiedId === activeArticle.id ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        কপি হয়েছে
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        সংবাদ কপি
                      </>
                    )}
                  </button>
                  {isAdmin && !activeArticle.isSample && onUpdateNews && user && (
                    <button
                      type="button"
                      disabled={enhancingId === activeArticle.id}
                      onClick={async () => {
                        setEnhancingId(activeArticle.id);
                        setEnhanceError('');
                        try {
                          let data: NewsEnhanceResult;
                          if (onEnhanceNews) {
                            data = await onEnhanceNews({
                              title: cleaned.title,
                              source: cleaned.source,
                              excerpt: cleaned.excerpt,
                              body: cleaned.cleanBody,
                              externalUrl: activeArticle.externalUrl || '',
                            });
                          } else {
                            const token = await user.getIdToken();
                            const resp = await fetch('/api/news/enhance', {
                              method: 'POST',
                              headers: {
                                'Content-Type': 'application/json',
                                Authorization: `Bearer ${token}`,
                              },
                              body: JSON.stringify({
                                title: cleaned.title,
                                source: cleaned.source,
                                excerpt: cleaned.excerpt,
                                body: cleaned.cleanBody,
                                externalUrl: activeArticle.externalUrl || '',
                              }),
                            });
                            data = (await resp.json()) as NewsEnhanceResult;
                          }
                          if (data.ok && data.body) {
                            setEnhancedDraft({
                              articleId: activeArticle.id,
                              mode: data.mode || 'ai',
                              title: data.title || cleaned.title,
                              source: data.source || cleaned.source,
                              excerpt: data.excerpt || cleaned.excerpt,
                              body: data.body,
                              resolvedUrl: data.resolvedUrl || activeArticle.externalUrl || '',
                              editing: false,
                            });
                          } else {
                            setEnhanceError(data.error || 'AI দিয়ে সংবাদ পরিমার্জন করা যায়নি।');
                          }
                        } catch (err) {
                          setEnhanceError(
                            err instanceof Error ? err.message : 'সংবাদ পরিমার্জন করা যায়নি।'
                          );
                        } finally {
                          setEnhancingId(null);
                        }
                      }}
                      className="min-h-[40px] px-3.5 rounded-xl border border-teal-500/70 bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-200 text-xs font-bold inline-flex items-center gap-1.5 hover:bg-teal-100 dark:hover:bg-teal-900/50 disabled:opacity-60"
                    >
                      <Sparkles className={`w-3.5 h-3.5 ${enhancingId === activeArticle.id ? 'animate-pulse' : ''}`} />
                      {enhancingId === activeArticle.id ? 'পরিপূর্ণ সংবাদ তৈরি হচ্ছে...' : 'AI দিয়ে পরিমার্জন'}
                    </button>
                  )}
                </div>

                {isAdmin && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {!activeArticle.isSample && onUpdateNews && (
                      <>
                        <button
                          type="button"
                          onClick={async () => {
                            const nextPinned = !activeArticle.isPinned;
                            await onUpdateNews(activeArticle.id, { isPinned: nextPinned });
                            setActiveArticle({ ...activeArticle, isPinned: nextPinned });
                          }}
                          className={`min-h-[38px] px-2.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 ${
                            activeArticle.isPinned
                              ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200'
                              : 'border-slate-300 dark:border-[#2B403C]'
                          }`}
                        >
                          <Pin className="w-3.5 h-3.5" />
                          {activeArticle.isPinned ? 'আনপিন' : 'পিন'}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const nextFeatured = !activeArticle.isFeatured;
                            await onUpdateNews(activeArticle.id, { isFeatured: nextFeatured });
                            setActiveArticle({ ...activeArticle, isFeatured: nextFeatured });
                          }}
                          className={`min-h-[38px] px-2.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 ${
                            activeArticle.isFeatured
                              ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200'
                              : 'border-slate-300 dark:border-[#2B403C]'
                          }`}
                        >
                          <Star className={`w-3.5 h-3.5 ${activeArticle.isFeatured ? 'fill-current' : ''}`} />
                          বিশেষ
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await onUpdateNews(activeArticle.id, { status: 'draft' });
                            setActiveArticle(null);
                          }}
                          className="min-h-[38px] px-2.5 rounded-xl border border-slate-300 dark:border-[#2B403C] text-xs font-semibold"
                        >
                          আনপাবলিশ
                        </button>
                      </>
                    )}
                    {confirmDeleteId === activeArticle.id ? (
                      <>
                        <button
                          type="button"
                          onClick={async () => {
                            await onDeleteNews(activeArticle.id);
                            setConfirmDeleteId(null);
                            setActiveArticle(null);
                          }}
                          className="min-h-[38px] px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
                        >
                          নিশ্চিত মুছুন
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-[#2B403C] text-xs font-semibold"
                        >
                          বাতিল
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(activeArticle.id)}
                        className="min-h-[40px] px-3 rounded-xl text-xs font-semibold text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        মুছুন
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Related Illustrated News */}
              {relatedArticles.length > 0 && (
                <div className="pt-4 border-t border-slate-200 dark:border-[#223330] space-y-3">
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    সম্পর্কিত আরও সংবাদ
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {relatedArticles.map((rel) => (
                      <button
                        key={rel.id}
                        type="button"
                        onClick={() => {
                          setConfirmDeleteId(null);
                          setActiveArticle(rel);
                        }}
                        className="group text-left rounded-xl border border-rose-100 dark:border-rose-900/45 overflow-hidden hover:border-rose-400 transition-colors bg-rose-50/40 dark:bg-[#140B0E]"
                      >
                        <div className="aspect-[16/10] w-full overflow-hidden">
                          <NewsThumb
                            article={rel}
                            broken={!!brokenImages[rel.id]}
                            onError={() => markBroken(rel.id)}
                            className="w-full h-full"
                          />
                        </div>
                        <div className="p-2.5 space-y-1">
                          <p className="text-[11px] text-rose-700 dark:text-rose-300 font-bold">
                            {NEWS_LABELS[rel.category]}
                          </p>
                          <p className="text-xs font-bold leading-snug line-clamp-2 text-slate-900 dark:text-slate-100">
                            {cleanNewsForDisplay(rel).title}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* Add News Modal */}
      {showAdd && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/55 backdrop-blur-sm p-0 md:p-6 overflow-hidden"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="animate-sheet-up w-full max-w-full min-w-0 md:max-w-xl max-h-[92dvh] overflow-y-auto overflow-x-hidden rounded-t-3xl md:rounded-3xl bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#223330]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 z-10 flex items-center justify-between gap-2.5 px-4 sm:px-5 py-4 bg-white/95 dark:bg-[#131E1C]/95 border-b border-slate-200 dark:border-[#223330]">
              <div className="flex items-center gap-2.5 min-w-0">
                <ModalBackButton onClick={() => setShowAdd(false)} />
                <h3 className="text-base sm:text-lg font-bold truncate">নতুন শিক্ষা সংবাদ প্রকাশ করুন</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                aria-label="বন্ধ করুন"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-[#1C2B28]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              {/* Auto Category Thumbnail Preview */}
              <div className="relative aspect-[16/7] w-full overflow-hidden rounded-xl border border-slate-200 dark:border-[#223330]">
                <img
                  src={getNewsImage(undefined, category)}
                  alt={`${NEWS_LABELS[category]} প্রিভিউ চিত্র`}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent" />
                <p className="absolute bottom-2 left-3 text-xs font-semibold text-white">
                  বিভাগ অনুযায়ী স্বয়ংক্রিয় কভার চিত্র: {NEWS_LABELS[category]}
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1.5">সংবাদের শিরোনাম *</label>
                <input
                  type="text"
                  required
                  maxLength={200}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1.5">বিভাগ *</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as NewsCategory)}
                    className={inputCls}
                  >
                    {(Object.keys(NEWS_LABELS) as NewsCategory[]).map((key) => (
                      <option key={key} value={key}>
                        {NEWS_LABELS[key]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1.5">সূত্র / প্রকাশক *</label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={source}
                    onChange={(e) => setSource(e.target.value)}
                    className={inputCls}
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1.5">সংক্ষিপ্ত সারসংক্ষেপ *</label>
                <input
                  type="text"
                  required
                  maxLength={400}
                  value={excerpt}
                  onChange={(e) => setExcerpt(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1.5">বিস্তারিত সংবাদ *</label>
                <textarea
                  rows={5}
                  required
                  maxLength={8000}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  className="w-full rounded-xl border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-[#1E1015] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-rose-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1.5">মূল সোর্স লিংক (ঐচ্ছিক)</label>
                <input
                  type="url"
                  maxLength={500}
                  value={externalUrl}
                  onChange={(e) => setExternalUrl(e.target.value)}
                  placeholder="https://..."
                  className={inputCls}
                />
              </div>
              {error && (
                <p className="text-xs text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 rounded-xl px-3 py-2">
                  {error}
                </p>
              )}
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-[#2B403C] text-sm font-semibold"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[44px] px-6 rounded-xl bg-gradient-to-r from-rose-700 to-pink-600 hover:from-rose-800 hover:to-pink-700 text-white text-sm font-bold"
                >
                  {saving ? 'প্রকাশ হচ্ছে...' : 'প্রকাশ করুন'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
