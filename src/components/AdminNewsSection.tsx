import { useMemo, useState } from 'react';
import { ModalBackButton } from './ModalBackButton';
import {
  CheckCircle2,
  Clock,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Newspaper,
  Pin,
  Plus,
  RefreshCw,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  computeNewsFingerprint,
  DEFAULT_NEWS_CONFIG,
  NEWS_LABELS,
  sortNewsArticles,
  toBengaliDigits,
  type NewsArticle,
  type NewsCategory,
  type NewsConfig,
  type NewsStatus,
} from '../types';
import type { NewNewsInput } from './NewsView';
import { sanitizeExternalUrl } from '../utils/security';

export interface NewsCollectResult {
  addedCount: number;
  skippedDuplicates: number;
  message: string;
}

export interface NewsEnhanceResult {
  ok: boolean;
  mode?: 'ai_grounded' | 'ai' | 'clean';
  title: string;
  source: string;
  excerpt: string;
  body: string;
  resolvedUrl?: string;
  error?: string;
}

interface Props {
  articles: NewsArticle[];
  newsConfig: NewsConfig;
  isNewsMenuActive?: boolean;
  onToggleNewsMenu?: (enabled: boolean) => Promise<void> | void;
  onAddNews: (data: NewNewsInput) => Promise<void>;
  onUpdateNews: (id: string, patch: Partial<NewNewsInput>) => Promise<void>;
  onDeleteNews: (id: string) => Promise<void>;
  onSaveNewsConfig: (config: NewsConfig) => Promise<void>;
  onCollectLatestNews: () => Promise<NewsCollectResult>;
  onEnhanceNews?: (input: {
    title: string;
    source: string;
    excerpt: string;
    body: string;
    externalUrl?: string;
  }) => Promise<NewsEnhanceResult>;
}

type NewsFilterKey = 'all' | 'pending' | 'published' | 'draft';

interface DraftForm {
  id: string | null;
  title: string;
  category: NewsCategory;
  source: string;
  publishedLabel: string;
  externalUrl: string;
  excerpt: string;
  body: string;
  status: NewsStatus;
  isPinned: boolean;
  isFeatured: boolean;
}

const EMPTY_FORM: DraftForm = {
  id: null,
  title: '',
  category: 'admission',
  source: 'রাজশাহী শিক্ষা ডেস্ক',
  publishedLabel: 'আজ',
  externalUrl: '',
  excerpt: '',
  body: '',
  status: 'published',
  isPinned: false,
  isFeatured: false,
};

function getStatus(art: NewsArticle): NewsStatus {
  if (art.status === 'pending' || art.status === 'draft' || art.status === 'published') {
    return art.status;
  }
  return 'published';
}

export function AdminNewsSection({
  articles,
  newsConfig = DEFAULT_NEWS_CONFIG,
  isNewsMenuActive = false,
  onToggleNewsMenu,
  onAddNews,
  onUpdateNews,
  onDeleteNews,
  onSaveNewsConfig,
  onCollectLatestNews,
  onEnhanceNews,
}: Props) {
  const [filter, setFilter] = useState<NewsFilterKey>('all');
  const [togglingVisibility, setTogglingVisibility] = useState(false);
  const [collecting, setCollecting] = useState(false);
  const [collectFeedback, setCollectFeedback] = useState<string>('');
  const [savingConfig, setSavingConfig] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [enhancingId, setEnhancingId] = useState<string | null>(null);
  const [enhancePreview, setEnhancePreview] = useState<{
    article: NewsArticle;
    mode: 'ai_grounded' | 'ai' | 'clean';
    title: string;
    source: string;
    excerpt: string;
    body: string;
    resolvedUrl?: string;
    editing: boolean;
  } | null>(null);
  const [publishingPreview, setPublishingPreview] = useState(false);
  const [enhanceError, setEnhanceError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [form, setForm] = useState<DraftForm | null>(null);
  const [formError, setFormError] = useState('');
  const [savingForm, setSavingForm] = useState(false);

  const managedArticles = useMemo(
    () => sortNewsArticles(articles.filter((a) => !a.isSample)),
    [articles]
  );

  const counts = useMemo(() => {
    let pending = 0;
    let published = 0;
    let draft = 0;
    for (const a of managedArticles) {
      const st = getStatus(a);
      if (st === 'pending') pending++;
      else if (st === 'draft') draft++;
      else published++;
    }
    return { all: managedArticles.length, pending, published, draft };
  }, [managedArticles]);

  const filtered = useMemo(() => {
    if (filter === 'all') return managedArticles;
    return managedArticles.filter((a) => getStatus(a) === filter);
  }, [managedArticles, filter]);

  async function runBusy(id: string, fn: () => Promise<void>) {
    setBusyId(id);
    try {
      await fn();
    } finally {
      setBusyId(null);
    }
  }

  async function handleEnhanceArticle(art: NewsArticle) {
    if (!onEnhanceNews) return;
    setEnhanceError('');
    setEnhancingId(art.id);
    try {
      const res = await onEnhanceNews({
        title: art.title,
        source: art.source,
        excerpt: art.excerpt,
        body: art.body,
        externalUrl: art.externalUrl || '',
      });
      if (!res.ok || !res.body) {
        setEnhanceError(res.error || 'AI দিয়ে সংবাদ পরিমার্জন করা যায়নি। আবার চেষ্টা করুন।');
        return;
      }
      setEnhancePreview({
        article: art,
        mode: res.mode || 'ai',
        title: res.title || art.title,
        source: res.source || art.source,
        excerpt: res.excerpt || art.excerpt,
        body: res.body,
        resolvedUrl: res.resolvedUrl || art.externalUrl || '',
        editing: false,
      });
    } catch (err) {
      setEnhanceError(err instanceof Error ? err.message : 'সংবাদ পরিমার্জন করা যায়নি।');
    } finally {
      setEnhancingId(null);
    }
  }

  async function handleEnhanceInlineForm() {
    if (!onEnhanceNews || !form) return;
    if (form.title.trim().length < 4) {
      setFormError('AI পরিমার্জনের আগে অন্তত সংবাদের শিরোনাম লিখুন।');
      return;
    }
    setFormError('');
    setEnhancingId('__form__');
    try {
      const res = await onEnhanceNews({
        title: form.title,
        source: form.source || 'রাজশাহী শিক্ষা ডেস্ক',
        excerpt: form.excerpt,
        body: form.body,
        externalUrl: form.externalUrl || '',
      });
      if (!res.ok || !res.body) {
        setFormError(res.error || 'AI দিয়ে সংবাদ পরিমার্জন করা যায়নি।');
        return;
      }
      setForm((prev) =>
        prev
          ? {
              ...prev,
              title: res.title || prev.title,
              source: res.source || prev.source,
              excerpt: res.excerpt || prev.excerpt,
              body: res.body,
              externalUrl: res.resolvedUrl || prev.externalUrl,
            }
          : prev
      );
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'সংবাদ পরিমার্জন করা যায়নি।');
    } finally {
      setEnhancingId(null);
    }
  }

  async function handleCommitPreview(publishNow: boolean) {
    if (!enhancePreview) return;
    const title = enhancePreview.title.trim().slice(0, 200);
    const source = (enhancePreview.source.trim() || enhancePreview.article.source).slice(0, 100);
    const excerpt = enhancePreview.excerpt.trim().slice(0, 400);
    const body = enhancePreview.body.trim().slice(0, 8000);
    if (title.length < 4 || excerpt.length < 4 || body.length < 10) {
      setEnhanceError('শিরোনাম, সারসংক্ষেপ ও বিস্তারিত সংবাদ সঠিকভাবে থাকা প্রয়োজন।');
      return;
    }
    setPublishingPreview(true);
    setEnhanceError('');
    try {
      const nextUrl = enhancePreview.resolvedUrl || enhancePreview.article.externalUrl || '';
      await onUpdateNews(enhancePreview.article.id, {
        title,
        source,
        excerpt,
        body,
        ...(nextUrl && nextUrl !== enhancePreview.article.externalUrl ? { externalUrl: nextUrl } : {}),
        status: publishNow ? 'published' : getStatus(enhancePreview.article),
        ...(publishNow ? { publishedAtMs: Date.now() } : {}),
      });
      setEnhancePreview(null);
      if (publishNow) setFilter('published');
    } catch (err) {
      setEnhanceError(err instanceof Error ? err.message : 'সংবাদ সংরক্ষণ বা প্রকাশ করা যায়নি।');
    } finally {
      setPublishingPreview(false);
    }
  }

  async function handleCollect() {
    setCollecting(true);
    setCollectFeedback('');
    try {
      const res = await onCollectLatestNews();
      setCollectFeedback(res.message);
      if (res.addedCount > 0) setFilter('pending');
    } catch (err) {
      setCollectFeedback(
        err instanceof Error ? err.message : 'সংবাদ সংগ্রহ করা যায়নি। পরে আবার চেষ্টা করুন।'
      );
    } finally {
      setCollecting(false);
    }
  }

  async function handleConfigUpdate(patch: Partial<NewsConfig>) {
    setSavingConfig(true);
    try {
      await onSaveNewsConfig({
        ...newsConfig,
        ...patch,
        requireApproval: true,
      });
    } finally {
      setSavingConfig(false);
    }
  }

  function openEdit(art: NewsArticle) {
    setFormError('');
    setForm({
      id: art.id,
      title: art.title,
      category: art.category,
      source: art.source,
      publishedLabel: art.publishedLabel || 'আজ',
      externalUrl: art.externalUrl || '',
      excerpt: art.excerpt,
      body: art.body,
      status: getStatus(art),
      isPinned: Boolean(art.isPinned),
      isFeatured: Boolean(art.isFeatured),
    });
  }

  async function handleSubmitForm(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    setFormError('');

    const title = form.title.trim().slice(0, 200);
    const source = (form.source.trim() || 'রাজশাহী শিক্ষা ডেস্ক').slice(0, 100);
    const excerpt = form.excerpt.trim().slice(0, 400);
    const body = form.body.trim().slice(0, 8000);
    const rawUrl = form.externalUrl.trim();

    if (title.length < 4 || excerpt.length < 4 || body.length < 10) {
      setFormError('শিরোনাম, সারসংক্ষেপ ও বিস্তারিত সংবাদ সঠিকভাবে লিখুন।');
      return;
    }

    let safeUrl = '';
    let sourceDomain = '';
    if (rawUrl) {
      const checked = sanitizeExternalUrl(rawUrl);
      if (!checked) {
        setFormError('মূল সোর্স লিংক অবশ্যই বৈধ https:// ঠিকানা হতে হবে।');
        return;
      }
      safeUrl = checked.slice(0, 500);
      try {
        sourceDomain = new URL(safeUrl).hostname.replace(/^www\./i, '');
      } catch {
        sourceDomain = '';
      }
    }

    const payload: NewNewsInput = {
      title,
      category: form.category,
      source,
      sourceDomain,
      publishedLabel: (form.publishedLabel.trim() || 'আজ').slice(0, 60),
      publishedAtMs: Date.now(),
      excerpt,
      body,
      externalUrl: safeUrl,
      status: form.status,
      isPinned: form.isPinned,
      isFeatured: form.isFeatured,
      fingerprint: computeNewsFingerprint(title, safeUrl),
    };

    setSavingForm(true);
    try {
      if (form.id) {
        await onUpdateNews(form.id, payload);
      } else {
        await onAddNews(payload);
      }
      setForm(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'সংবাদ সংরক্ষণ করা যায়নি।');
    } finally {
      setSavingForm(false);
    }
  }

  const inputCls =
    'w-full min-h-[40px] rounded-xl border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#0F1817] px-3 text-xs focus:outline-none focus:ring-2 focus:ring-teal-600';

  return (
    <div className="space-y-4">
      {/* Super Admin News Menu Public Visibility Toggle */}
      {onToggleNewsMenu && (
        <div
          className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
            isNewsMenuActive
              ? 'border-emerald-300 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/25'
              : 'border-slate-300 dark:border-[#2B403C] bg-slate-100/80 dark:bg-[#131E1C]'
          }`}
        >
          <div className="space-y-0.5 min-w-0 flex-1">
            <p className="text-xs sm:text-sm font-bold flex items-center gap-1.5 text-slate-900 dark:text-white">
              {isNewsMenuActive ? (
                <Eye className="w-4 h-4 text-emerald-700 dark:text-emerald-300 shrink-0" />
              ) : (
                <EyeOff className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
              )}
              <span>
                পাবলিক নিউজ মেনু: {isNewsMenuActive ? 'সক্রিয় (সবার জন্য উন্মুক্ত)' : 'স্থায়ীভাবে অদৃশ্য (লুকানো)'}
              </span>
            </p>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
              {isNewsMenuActive
                ? 'বর্তমানে সাধারণ ব্যবহারকারীরা মেনুবার, ফুটার ও কুইক উইজেটে নিউজ দেখতে পাচ্ছেন। চাইলে যেকোনো সময় বন্ধ করতে পারেন।'
                : 'সাধারণ ব্যবহারকারীদের জন্য নিউজ মেনু সম্পূর্ণ অদৃশ্য আছে। কেবলমাত্র আপনি চাইলে নিচের বাটনে সক্রিয় করতে পারবেন।'}
            </p>
          </div>
          <button
            type="button"
            disabled={togglingVisibility}
            onClick={async () => {
              setTogglingVisibility(true);
              try {
                await onToggleNewsMenu(!isNewsMenuActive);
              } finally {
                setTogglingVisibility(false);
              }
            }}
            className={`min-h-[38px] px-4 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 shrink-0 disabled:opacity-60 transition-colors ${
              isNewsMenuActive
                ? 'bg-slate-800 hover:bg-slate-900 text-white'
                : 'bg-teal-700 hover:bg-teal-800 text-white'
            }`}
          >
            {isNewsMenuActive ? (
              <>
                <EyeOff className="w-3.5 h-3.5" />
                নিউজ মেনু অদৃশ্য করুন
              </>
            ) : (
              <>
                <Eye className="w-3.5 h-3.5" />
                নিউজ মেনু সক্রিয় করুন
              </>
            )}
          </button>
        </div>
      )}

      {/* Smart Collector Control Box */}
      <div className="rounded-2xl border border-rose-200 dark:border-rose-900/50 bg-rose-50/50 dark:bg-rose-950/20 p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h3 className="text-sm font-bold flex items-center gap-1.5 text-slate-900 dark:text-white">
              <Newspaper className="w-4 h-4 text-rose-700 dark:text-rose-300" />
              স্মার্ট রাজশাহী শিক্ষা সংবাদ সংগ্রহ ও অনুমোদন
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
              সংগৃহীত সকল সংবাদ সরাসরি <strong>“অনুমোদনের অপেক্ষায়”</strong> তালিকায় জমা হয়। আপনার অনুমোদন ছাড়া কোনো সংবাদ সাধারণ ব্যবহারকারীর কাছে প্রকাশিত হয় না।
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={collecting}
              onClick={() => void handleCollect()}
              className="min-h-[38px] px-3.5 rounded-xl bg-rose-700 hover:bg-rose-800 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${collecting ? 'animate-spin' : ''}`} />
              {collecting ? 'সংগ্রহ হচ্ছে...' : 'এখনই সংবাদ সংগ্রহ করুন'}
            </button>
            <button
              type="button"
              onClick={() => {
                setFormError('');
                setForm({ ...EMPTY_FORM });
              }}
              className="min-h-[38px] px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              নতুন সংবাদ লিখুন
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-rose-200/70 dark:border-rose-900/40 text-xs">
          <label className="inline-flex items-center gap-2 cursor-pointer font-semibold">
            <input
              type="checkbox"
              disabled={savingConfig}
              checked={Boolean(newsConfig.autoCollectEnabled)}
              onChange={(e) => void handleConfigUpdate({ autoCollectEnabled: e.target.checked })}
              className="w-4 h-4 accent-rose-700"
            />
            <span>অটো-কালেকশন চালু রাখুন</span>
          </label>
          <div className="flex items-center gap-1.5">
            <span className="text-slate-600 dark:text-slate-400 inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              ব্যবধান:
            </span>
            <select
              aria-label="সংবাদ সংগ্রহের সময় ব্যবধান"
              disabled={savingConfig}
              value={newsConfig.intervalHours || 12}
              onChange={(e) =>
                void handleConfigUpdate({
                  intervalHours: Number(e.target.value) as 6 | 12 | 24,
                })
              }
              className="min-h-[34px] rounded-lg border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-[#0F1817] px-2.5 text-xs font-semibold"
            >
              <option value={6}>প্রতি ৬ ঘণ্টা</option>
              <option value={12}>প্রতি ১২ ঘণ্টা</option>
              <option value={24}>প্রতি ২৪ ঘণ্টা</option>
            </select>
          </div>
          {newsConfig.lastCollectedAt && (
            <span className="text-[11px] text-slate-500 dark:text-slate-400 ml-auto">
              সর্বশেষ সংগ্রহ: {new Date(newsConfig.lastCollectedAt).toLocaleString('bn-BD')}
            </span>
          )}
        </div>

        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          দ্রষ্টব্য: স্বয়ংক্রিয় সিডিউলার সার্ভার সক্রিয় থাকাকালীন মেমরিতে চলে; যেকোনো সময় “এখনই সংবাদ সংগ্রহ করুন” বাটনে চাপ দিয়ে তাৎক্ষণিকভাবে যাচাইকৃত সংবাদ সংগ্রহ করা যাবে।
        </p>

        {collectFeedback && (
          <div className="rounded-xl bg-white dark:bg-[#131E1C] border border-rose-200 dark:border-rose-900/50 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
            {collectFeedback}
          </div>
        )}
      </div>

      {/* Add / Edit Inline Form */}
      {form && (
        <form
          onSubmit={handleSubmitForm}
          className="rounded-2xl border border-teal-300 dark:border-teal-800 bg-teal-50/40 dark:bg-teal-950/20 p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
              {form.id ? 'সংবাদ এডিট করুন' : 'নতুন সংবাদ যুক্ত করুন'}
            </h4>
            <button
              type="button"
              onClick={() => setForm(null)}
              className="p-1.5 rounded-lg hover:bg-black/10"
              aria-label="ফর্ম বন্ধ করুন"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {formError && (
            <p className="text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 px-3 py-2 rounded-xl font-semibold">
              {formError}
            </p>
          )}

          <div>
            <label className="block text-[11px] font-semibold mb-1">শিরোনাম *</label>
            <input
              type="text"
              required
              maxLength={200}
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className={inputCls}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold mb-1">বিভাগ *</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as NewsCategory })}
                className={inputCls}
              >
                {(Object.keys(NEWS_LABELS) as NewsCategory[]).map((k) => (
                  <option key={k} value={k}>
                    {NEWS_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">সূত্র / প্রকাশক *</label>
              <input
                type="text"
                required
                maxLength={100}
                value={form.source}
                onChange={(e) => setForm({ ...form, source: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">প্রকাশের অবস্থা</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as NewsStatus })}
                className={inputCls}
              >
                <option value="published">প্রকাশিত</option>
                <option value="pending">অনুমোদনের অপেক্ষায়</option>
                <option value="draft">ড্রাফট / বন্ধ</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold mb-1">মূল সোর্স লিংক (HTTPS, ঐচ্ছিক)</label>
              <input
                type="url"
                maxLength={500}
                placeholder="https://..."
                value={form.externalUrl}
                onChange={(e) => setForm({ ...form, externalUrl: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">তারিখ লেবেল</label>
              <input
                type="text"
                maxLength={60}
                placeholder="আজ / ২৩ ডিসে ২০২৬"
                value={form.publishedLabel}
                onChange={(e) => setForm({ ...form, publishedLabel: e.target.value })}
                className={inputCls}
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold mb-1">সংক্ষিপ্ত সারসংক্ষেপ *</label>
            <input
              type="text"
              required
              maxLength={400}
              value={form.excerpt}
              onChange={(e) => setForm({ ...form, excerpt: e.target.value })}
              className={inputCls}
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold mb-1">বিস্তারিত সংবাদ *</label>
            <textarea
              rows={4}
              required
              maxLength={8000}
              value={form.body}
              onChange={(e) => setForm({ ...form, body: e.target.value })}
              className="w-full rounded-xl border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#0F1817] p-3 text-xs focus:outline-none focus:ring-2 focus:ring-teal-600"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-4 text-xs font-semibold">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isPinned}
                  onChange={(e) => setForm({ ...form, isPinned: e.target.checked })}
                  className="w-4 h-4 accent-amber-600"
                />
                <span>শীর্ষে পিন করুন</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.isFeatured}
                  onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })}
                  className="w-4 h-4 accent-rose-600"
                />
                <span>বিশেষ সংবাদ (Featured)</span>
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {onEnhanceNews && (
                <button
                  type="button"
                  disabled={enhancingId === '__form__'}
                  onClick={() => void handleEnhanceInlineForm()}
                  className="min-h-[38px] px-3.5 rounded-xl border border-teal-500 bg-white dark:bg-[#0F1817] text-teal-800 dark:text-teal-200 text-xs font-bold inline-flex items-center gap-1.5 hover:bg-teal-50 dark:hover:bg-teal-950/50 disabled:opacity-60"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {enhancingId === '__form__' ? 'AI লিখছে...' : 'AI পরিপূর্ণ নিউজ লিখুন'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setForm(null)}
                className="min-h-[38px] px-3.5 rounded-xl border border-slate-300 dark:border-[#2B403C] text-xs font-semibold"
              >
                বাতিল
              </button>
              <button
                type="submit"
                disabled={savingForm}
                className="min-h-[38px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-bold"
              >
                {savingForm
                  ? 'সংরক্ষণ হচ্ছে...'
                  : form.status === 'published'
                  ? 'সংরক্ষণ ও প্রকাশ করুন'
                  : 'সংরক্ষণ করুন'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1.5">
        {(
          [
            { id: 'all', label: 'সব সংবাদ' },
            { id: 'pending', label: 'অনুমোদনের অপেক্ষায়' },
            { id: 'published', label: 'প্রকাশিত' },
            { id: 'draft', label: 'ড্রাফট / বন্ধ' },
          ] as const
        ).map((t) => {
          const active = filter === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilter(t.id)}
              className={`min-h-[34px] px-3 rounded-lg text-xs font-bold tabular-nums transition-colors ${
                active
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950'
                  : 'border border-slate-200 dark:border-[#2B403C] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#1C2B28]'
              }`}
            >
              {t.label} ({toBengaliDigits(counts[t.id])})
            </button>
          );
        })}
      </div>

      {/* Articles List */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-[#2B403C] p-8 text-center text-xs text-slate-500 dark:text-slate-400">
          এই তালিকায় কোনো সংবাদ নেই।
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((art) => {
            const st = getStatus(art);
            const safeUrl = sanitizeExternalUrl(art.externalUrl);
            const isBusy = busyId === art.id;
            return (
              <div
                key={art.id}
                className={`rounded-2xl border p-3.5 space-y-2.5 ${
                  st === 'pending'
                    ? 'border-amber-300 dark:border-amber-800/70 bg-amber-50/40 dark:bg-amber-950/15'
                    : st === 'draft'
                    ? 'border-slate-200 dark:border-[#243734] bg-slate-50/70 dark:bg-[#0E1715]'
                    : 'border-slate-200 dark:border-[#243734] bg-white dark:bg-[#131E1C]'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                      <span
                        className={`px-2 py-0.5 rounded-md ${
                          st === 'published'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200'
                            : st === 'pending'
                            ? 'bg-amber-200 text-amber-950 dark:bg-amber-900/70 dark:text-amber-100'
                            : 'bg-slate-200 text-slate-700 dark:bg-[#243734] dark:text-slate-300'
                        }`}
                      >
                        {st === 'published'
                          ? 'প্রকাশিত'
                          : st === 'pending'
                          ? 'অনুমোদনের অপেক্ষায়'
                          : 'ড্রাফট / বন্ধ'}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-rose-100 dark:bg-rose-950/50 text-rose-800 dark:text-rose-200">
                        {NEWS_LABELS[art.category]}
                      </span>
                      {art.isAutoCollected && (
                        <span className="px-2 py-0.5 rounded-md bg-cyan-100 dark:bg-cyan-950/50 text-cyan-800 dark:text-cyan-200">
                          স্বয়ংক্রিয় সংগ্রহ
                        </span>
                      )}
                      {art.isPinned && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200">
                          <Pin className="w-2.5 h-2.5" /> পিন
                        </span>
                      )}
                      {art.isFeatured && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-pink-100 dark:bg-pink-950/60 text-pink-800 dark:text-pink-200">
                          <Star className="w-2.5 h-2.5 fill-current" /> বিশেষ
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                      {art.title}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {art.source} {art.publishedLabel ? `· ${art.publishedLabel}` : ''}
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                      {art.excerpt}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-200/70 dark:border-[#243734]">
                  {st !== 'published' ? (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        void runBusy(art.id, () =>
                          onUpdateNews(art.id, { status: 'published', publishedAtMs: Date.now() })
                        )
                      }
                      className="min-h-[32px] px-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold inline-flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3 h-3" />
                      অনুমোদন ও প্রকাশ
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() =>
                        void runBusy(art.id, () => onUpdateNews(art.id, { status: 'draft' }))
                      }
                      className="min-h-[32px] px-2.5 rounded-lg border border-slate-300 dark:border-[#2B403C] text-[11px] font-semibold"
                    >
                      আনপাবলিশ
                    </button>
                  )}

                  {onEnhanceNews && (
                    <button
                      type="button"
                      disabled={isBusy || enhancingId === art.id}
                      onClick={() => void handleEnhanceArticle(art)}
                      className="min-h-[32px] px-2.5 rounded-lg border border-teal-500/70 bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-200 text-[11px] font-bold inline-flex items-center gap-1 hover:bg-teal-100 dark:hover:bg-teal-900/50 disabled:opacity-60"
                    >
                      <Sparkles className={`w-3 h-3 ${enhancingId === art.id ? 'animate-pulse' : ''}`} />
                      {enhancingId === art.id ? 'পরিমার্জন হচ্ছে...' : 'AI পরিমার্জন ও প্রকাশ'}
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      void runBusy(art.id, () => onUpdateNews(art.id, { isPinned: !art.isPinned }))
                    }
                    className={`min-h-[32px] px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 ${
                      art.isPinned
                        ? 'border-amber-500 bg-amber-100/70 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200'
                        : 'border-slate-300 dark:border-[#2B403C]'
                    }`}
                  >
                    <Pin className="w-3 h-3" />
                    {art.isPinned ? 'আনপিন' : 'পিন'}
                  </button>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      void runBusy(art.id, () =>
                        onUpdateNews(art.id, { isFeatured: !art.isFeatured })
                      )
                    }
                    className={`min-h-[32px] px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 ${
                      art.isFeatured
                        ? 'border-rose-500 bg-rose-100/70 dark:bg-rose-950/50 text-rose-900 dark:text-rose-200'
                        : 'border-slate-300 dark:border-[#2B403C]'
                    }`}
                  >
                    <Star className={`w-3 h-3 ${art.isFeatured ? 'fill-current' : ''}`} />
                    বিশেষ
                  </button>

                  <button
                    type="button"
                    onClick={() => openEdit(art)}
                    className="min-h-[32px] px-2.5 rounded-lg border border-slate-300 dark:border-[#2B403C] text-[11px] font-semibold inline-flex items-center gap-1"
                  >
                    <Edit3 className="w-3 h-3" />
                    এডিট
                  </button>

                  {safeUrl && (
                    <a
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[32px] px-2.5 rounded-lg border border-cyan-500/50 text-cyan-800 dark:text-cyan-200 text-[11px] font-semibold inline-flex items-center gap-1"
                    >
                      <ExternalLink className="w-3 h-3" />
                      সূত্র
                    </a>
                  )}

                  <div className="ml-auto flex items-center gap-1">
                    {confirmDeleteId === art.id ? (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void runBusy(art.id, async () => {
                              await onDeleteNews(art.id);
                              setConfirmDeleteId(null);
                            })
                          }
                          className="min-h-[32px] px-2.5 rounded-lg bg-rose-600 text-white text-[11px] font-bold"
                        >
                          নিশ্চিত মুছুন
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[32px] px-2 rounded-lg border border-slate-300 dark:border-[#2B403C] text-[11px]"
                        >
                          না
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(art.id)}
                        className="min-h-[32px] px-2.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-[11px] font-bold inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3 h-3" />
                        মুছুন
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
      {enhanceError && (
        <div className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
          <span>{enhanceError}</span>
          <button
            type="button"
            onClick={() => setEnhanceError('')}
            className="p-1 rounded-lg hover:bg-black/10"
            aria-label="বন্ধ করুন"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Full AI-Refined News Preview & Direct Publish Modal */}
      {enhancePreview && (
        <div
          className="fixed inset-0 z-[70] flex items-end md:items-center justify-center bg-black/65 backdrop-blur-sm p-0 md:p-6 overflow-hidden"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-full min-w-0 md:max-w-2xl max-h-[92dvh] overflow-y-auto overflow-x-hidden rounded-t-3xl md:rounded-3xl bg-white dark:bg-[#131E1C] border border-teal-300 dark:border-teal-800 shadow-2xl">
            <div className="sticky top-0 z-10 flex items-center justify-between gap-2 px-4 sm:px-5 py-4 bg-white/95 dark:bg-[#131E1C]/95 backdrop-blur border-b border-slate-200 dark:border-[#223330]">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <ModalBackButton
                  onClick={() => {
                    if (enhancePreview.editing) {
                      setEnhancePreview((prev) => (prev ? { ...prev, editing: false } : prev));
                    } else {
                      setEnhancePreview(null);
                    }
                  }}
                />
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-teal-50 dark:bg-teal-950/50 border border-teal-300 dark:border-teal-800 text-teal-800 dark:text-teal-200 text-xs font-bold">
                  <Sparkles className="w-3.5 h-3.5" />
                  {enhancePreview.mode === 'ai_grounded'
                    ? 'AI যাচাইকৃত পরিপূর্ণ সংবাদ'
                    : enhancePreview.mode === 'ai'
                    ? 'AI পরিমার্জিত পরিপূর্ণ সংবাদ'
                    : 'পরিষ্কারকৃত সংবাদ'}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setEnhancePreview((prev) => (prev ? { ...prev, editing: !prev.editing } : prev))
                  }
                  className="min-h-[32px] px-2.5 rounded-lg border border-slate-300 dark:border-[#2B403C] text-[11px] font-semibold inline-flex items-center gap-1"
                >
                  <Edit3 className="w-3 h-3" />
                  {enhancePreview.editing ? 'প্রিভিউ দেখুন' : 'সম্পাদনা করুন'}
                </button>
              </div>
              <button
                type="button"
                onClick={() => setEnhancePreview(null)}
                aria-label="বন্ধ করুন"
                className="min-h-[36px] min-w-[36px] rounded-full hover:bg-slate-100 dark:hover:bg-[#1C2B28] flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 md:p-6 space-y-4">
              {enhancePreview.editing ? (
                <div className="space-y-3">
                  <div>
                    <label className="block text-[11px] font-bold mb-1">সংবাদের শিরোনাম</label>
                    <input
                      type="text"
                      maxLength={200}
                      value={enhancePreview.title}
                      onChange={(e) =>
                        setEnhancePreview({ ...enhancePreview, title: e.target.value })
                      }
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold mb-1">সূত্র</label>
                    <input
                      type="text"
                      maxLength={100}
                      value={enhancePreview.source}
                      onChange={(e) =>
                        setEnhancePreview({ ...enhancePreview, source: e.target.value })
                      }
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold mb-1">সংক্ষিপ্ত সারসংক্ষেপ</label>
                    <input
                      type="text"
                      maxLength={400}
                      value={enhancePreview.excerpt}
                      onChange={(e) =>
                        setEnhancePreview({ ...enhancePreview, excerpt: e.target.value })
                      }
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold mb-1">পরিপূর্ণ বিস্তারিত সংবাদ</label>
                    <textarea
                      rows={12}
                      maxLength={8000}
                      value={enhancePreview.body}
                      onChange={(e) =>
                        setEnhancePreview({ ...enhancePreview, body: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#0F1817] p-3 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <h3 className="text-xl md:text-2xl font-bold leading-snug text-slate-900 dark:text-white">
                    {enhancePreview.title}
                  </h3>
                  <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm pb-3 border-b border-slate-200 dark:border-[#223330] text-slate-600 dark:text-slate-300">
                    <span className="font-bold text-rose-700 dark:text-rose-300">সূত্র:</span>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {enhancePreview.source}
                    </span>
                  </div>
                  <div className="space-y-3.5 text-sm sm:text-[15px] leading-relaxed text-slate-800 dark:text-slate-200 max-w-prose">
                    {enhancePreview.body
                      .split(/\n{2,}|\n/)
                      .map((p) => p.trim())
                      .filter(Boolean)
                      .map((para, idx) => (
                        <p key={idx}>{para}</p>
                      ))}
                  </div>
                  {sanitizeExternalUrl(enhancePreview.article.externalUrl) && (
                    <div className="pt-1">
                      <a
                        href={sanitizeExternalUrl(enhancePreview.article.externalUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-cyan-700 dark:text-cyan-300 hover:underline"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        মূল উৎসের লিংক যাচাই করুন
                      </a>
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-4 border-t border-slate-200 dark:border-[#223330]">
                <button
                  type="button"
                  disabled={publishingPreview}
                  onClick={() => setEnhancePreview(null)}
                  className="min-h-[42px] px-4 rounded-xl border border-slate-300 dark:border-[#2B403C] text-xs font-semibold"
                >
                  বাতিল
                </button>
                <button
                  type="button"
                  disabled={publishingPreview}
                  onClick={() => void handleCommitPreview(false)}
                  className="min-h-[42px] px-4 rounded-xl border border-teal-600 text-teal-800 dark:text-teal-200 text-xs font-bold hover:bg-teal-50 dark:hover:bg-teal-950/40 disabled:opacity-60"
                >
                  শুধু সংরক্ষণ করুন
                </button>
                <button
                  type="button"
                  disabled={publishingPreview}
                  onClick={() => void handleCommitPreview(true)}
                  className="min-h-[42px] px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {publishingPreview ? 'প্রকাশ হচ্ছে...' : 'পাবলিশ করুন (সবার জন্য উন্মুক্ত)'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
