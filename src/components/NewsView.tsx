import { useMemo, useState } from 'react';
import { ExternalLink, Newspaper, Plus, Trash2, X } from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  NEWS_LABELS,
  toBengaliDigits,
  type NewsArticle,
  type NewsCategory,
} from '../types';
import { IMAGE_ASSETS } from '../data/seedData';

export interface NewNewsInput {
  title: string;
  category: NewsCategory;
  source: string;
  publishedLabel: string;
  excerpt: string;
  body: string;
  externalUrl: string;
}

interface Props {
  articles: NewsArticle[];
  user: User | null;
  isAdmin: boolean;
  onAddNews: (data: NewNewsInput) => Promise<void>;
  onDeleteNews: (id: string) => Promise<void>;
  onRequireLogin: () => void;
}

export function NewsView({
  articles,
  user,
  isAdmin,
  onAddNews,
  onDeleteNews,
}: Props) {
  const [selectedCategory, setSelectedCategory] = useState<'all' | NewsCategory>('all');
  const [activeArticle, setActiveArticle] = useState<NewsArticle | null>(null);
  const [showAdd, setShowAdd] = useState(false);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<NewsCategory>('admission');
  const [source, setSource] = useState('রাজশাহী শিক্ষা ডেস্ক');
  const [excerpt, setExcerpt] = useState('');
  const [body, setBody] = useState('');
  const [externalUrl, setExternalUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const filtered = useMemo(() => {
    if (selectedCategory === 'all') return articles;
    return articles.filter((a) => a.category === selectedCategory);
  }, [articles, selectedCategory]);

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
    'w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#0F1817] px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600';

  return (
    <section className="space-y-6">
      {/* Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-slate-900 text-white min-h-[190px] flex items-end">
        <img
          src={IMAGE_ASSETS.news}
          alt="রাজশাহী শিক্ষা সংবাদ পোর্টাল"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover opacity-60"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/15" />
        <div className="relative z-10 p-6 md:p-8 flex flex-col md:flex-row md:items-end justify-between gap-4 w-full">
          <div className="space-y-1.5 max-w-xl">
            <p className="text-xs font-semibold text-amber-300">শিক্ষা সংবাদ পোর্টাল</p>
            <h2 className="text-2xl md:text-3xl font-bold tracking-tight">
              ভর্তি, রুটিন, ফলাফল ও বৃত্তির সর্বশেষ খবর
            </h2>
            <p className="text-sm text-white/85">
              রাজশাহী অঞ্চল ও সারাদেশের শিক্ষাসংক্রান্ত গুরুত্বপূর্ণ আপডেট এক জায়গায়।
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white text-slate-900 hover:bg-slate-100 text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            নিউজ প্রকাশ করুন
          </button>
        </div>
      </div>

      {/* Category Filter */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
        {(
          [
            { id: 'all', label: 'সকল সংবাদ' },
            { id: 'admission', label: 'ভর্তি বিজ্ঞপ্তি' },
            { id: 'routine', label: 'পরীক্ষার রুটিন' },
            { id: 'result', label: 'ফলাফল' },
            { id: 'scholarship', label: 'বৃত্তি' },
            { id: 'campus', label: 'ক্যাম্পাস নিউজ' },
            { id: 'notice', label: 'নির্দেশিকা' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSelectedCategory(tab.id)}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              selectedCategory === tab.id
                ? 'bg-teal-700 text-white'
                : 'bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#223330] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#1A2825]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
        মোট {toBengaliDigits(filtered.length)}টি সংবাদ
      </p>

      {/* Articles List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-[#223330] bg-white dark:bg-[#131E1C] p-10 text-center space-y-2">
          <Newspaper className="w-8 h-8 mx-auto text-slate-400" />
          <p className="font-semibold">এই বিভাগে এখনো কোনো সংবাদ নেই</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((art) => (
            <article
              key={art.id}
              onClick={() => setActiveArticle(art)}
              className="cursor-pointer rounded-2xl border border-slate-200 dark:border-[#223330] bg-white dark:bg-[#131E1C] p-5 space-y-2.5 hover:border-teal-500/60 transition-colors"
            >
              <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-semibold text-teal-700 dark:text-teal-300">
                  {NEWS_LABELS[art.category]}
                </span>
                <span aria-hidden="true">·</span>
                <span>{art.source}</span>
                {art.publishedLabel && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{art.publishedLabel}</span>
                  </>
                )}
              </div>
              <h3 className="text-lg font-bold leading-snug text-slate-900 dark:text-slate-100">
                {art.title}
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3">
                {art.excerpt}
              </p>
              <p className="text-xs font-semibold text-teal-700 dark:text-teal-300 pt-1">
                বিস্তারিত পড়ুন →
              </p>
            </article>
          ))}
        </div>
      )}

      {/* Reading Modal */}
      {activeArticle && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/55 backdrop-blur-sm md:p-6"
          role="dialog"
          aria-modal="true"
          onClick={() => setActiveArticle(null)}
        >
          <div
            className="animate-sheet-up w-full md:max-w-2xl max-h-[90vh] overflow-y-auto rounded-t-3xl md:rounded-3xl bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#223330] p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {NEWS_LABELS[activeArticle.category]} · {activeArticle.source}
                  {activeArticle.publishedLabel ? ` · ${activeArticle.publishedLabel}` : ''}
                </p>
                <h3 className="text-xl md:text-2xl font-bold leading-snug">
                  {activeArticle.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveArticle(null)}
                aria-label="বন্ধ করুন"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-[#1C2B28] shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="border-t border-slate-200 dark:border-[#223330] pt-4 text-sm md:text-base leading-7 whitespace-pre-wrap text-slate-800 dark:text-slate-200">
              {activeArticle.body}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200 dark:border-[#223330]">
              {activeArticle.externalUrl ? (
                <a
                  href={activeArticle.externalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[40px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  মূল সূত্র দেখুন
                </a>
              ) : (
                <span />
              )}

              {(activeArticle.id.startsWith('local-') ||
                (!activeArticle.isSample && user && (activeArticle.authorId === user.uid || isAdmin))) && (
                <button
                  type="button"
                  onClick={async () => {
                    await onDeleteNews(activeArticle.id);
                    setActiveArticle(null);
                  }}
                  className="min-h-[40px] px-3 rounded-xl text-xs font-semibold text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  মুছুন
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add News Modal */}
      {showAdd && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/55 backdrop-blur-sm md:p-6"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowAdd(false)}
        >
          <div
            className="animate-sheet-up w-full md:max-w-xl max-h-[92vh] overflow-y-auto rounded-t-3xl md:rounded-3xl bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#223330]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 flex items-center justify-between px-5 py-4 bg-white/95 dark:bg-[#131E1C]/95 border-b border-slate-200 dark:border-[#223330]">
              <h3 className="text-lg font-bold">নতুন শিক্ষা সংবাদ প্রকাশ করুন</h3>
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
                  className="w-full rounded-xl border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#0F1817] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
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
                  className="min-h-[44px] px-6 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold"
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
