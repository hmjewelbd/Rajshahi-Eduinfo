import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Calendar,
  CalendarPlus,
  CheckCircle2,
  Clock,
  ExternalLink,
  Globe,
  GraduationCap,
  LayoutGrid,
  List,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  ADMISSION_CATEGORY_LABELS,
  ADMISSION_CIRCULARS,
} from '../data/admissionData';
import { toBengaliDigits, type AdmissionCircular } from '../types';
import { sanitizeExternalUrl } from '../utils/security';

const BOOKMARK_KEY = 'reh_saved_admissions_v1';
const LIVE_CACHE_KEY = 'reh_live_admissions_v1';
const AUTO_RESYNC_MS = 30 * 60 * 1000; // Re-check silently when returning after 30+ mins

interface LiveSourceLink {
  url: string;
  title?: string;
}

interface LiveAdmissionPatch {
  id: string;
  shortCode: string;
  name: string;
  nameEn?: string;
  category: AdmissionCircular['category'];
  session?: string;
  applyStart?: string;
  applyEnd?: string;
  applyWindowLabel: string;
  examDate?: string;
  examDateLabel: string;
  feeLabel: string;
  officialUrl: string;
  officialDomain: string;
  portalNote?: string;
  highlights?: string[];
  admitCardNote?: string;
  isRajshahi?: boolean;
}

interface LiveCachePayload {
  items: LiveAdmissionPatch[];
  sources: LiveSourceLink[];
  syncedAt: string;
}

function loadLiveCache(): LiveCachePayload | null {
  try {
    const raw = localStorage.getItem(LIVE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LiveCachePayload>;
    if (!Array.isArray(parsed.items) || typeof parsed.syncedAt !== 'string') return null;
    return {
      items: parsed.items,
      sources: Array.isArray(parsed.sources) ? parsed.sources : [],
      syncedAt: parsed.syncedAt,
    };
  } catch {
    return null;
  }
}

function formatSyncTimeBn(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  const diffMin = Math.max(0, Math.floor((Date.now() - ms) / 60000));
  if (diffMin < 1) return 'এইমাত্র আপডেট';
  if (diffMin < 60) return `${toBengaliDigits(diffMin)} মিনিট আগে`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${toBengaliDigits(diffHr)} ঘণ্টা আগে`;
  const diffDay = Math.floor(diffHr / 24);
  return `${toBengaliDigits(diffDay)} দিন আগে`;
}

function mergeCirculars(base: AdmissionCircular[], patches: LiveAdmissionPatch[]): AdmissionCircular[] {
  if (!patches.length) return base;
  const byId = new Map<string, AdmissionCircular>();
  for (const b of base) byId.set(b.id, b);

  const merged: AdmissionCircular[] = base.map((b) => {
    const p = patches.find((x) => x.id === b.id);
    if (!p) return b;
    const safeUrl = sanitizeExternalUrl(p.officialUrl);
    return {
      ...b,
      name: p.name || b.name,
      nameEn: p.nameEn || b.nameEn,
      session: p.session || b.session,
      applyStart: p.applyStart || b.applyStart,
      applyEnd: p.applyEnd || b.applyEnd,
      applyWindowLabel: p.applyWindowLabel || b.applyWindowLabel,
      examDate: p.examDate || b.examDate,
      examDateLabel: p.examDateLabel || b.examDateLabel,
      feeLabel: p.feeLabel || b.feeLabel,
      officialUrl: safeUrl || b.officialUrl,
      officialDomain: safeUrl ? p.officialDomain || b.officialDomain : b.officialDomain,
      portalNote: p.portalNote || b.portalNote,
      admitCardNote: p.admitCardNote || b.admitCardNote,
      highlights: p.highlights && p.highlights.length > 0 ? p.highlights : b.highlights,
    };
  });

  // Append any newly discovered verified official circulars
  for (const p of patches) {
    if (byId.has(p.id)) continue;
    const safeUrl = sanitizeExternalUrl(p.officialUrl);
    if (!safeUrl) continue;
    merged.push({
      id: p.id,
      shortCode: p.shortCode,
      name: p.name,
      nameEn: p.nameEn || p.name,
      category: p.category,
      session: p.session || '২০২৬–২৭',
      applyStart: p.applyStart,
      applyEnd: p.applyEnd,
      applyWindowLabel: p.applyWindowLabel,
      examDate: p.examDate,
      examDateLabel: p.examDateLabel,
      feeLabel: p.feeLabel,
      officialUrl: safeUrl,
      officialDomain: p.officialDomain,
      portalNote: p.portalNote || 'Google Search ও অফিসিয়াল পোর্টাল থেকে প্রাপ্ত।',
      highlights: p.highlights || ['অফিসিয়াল সার্কুলার দেখে আবেদন করুন'],
      admitCardNote: p.admitCardNote,
      isRajshahi: p.isRajshahi,
      accentColor:
        p.category === 'engineering'
          ? 'from-slate-800 to-cyan-800'
          : p.category === 'medical'
          ? 'from-rose-800 to-teal-800'
          : p.category === 'rajshahi_board'
          ? 'from-amber-700 to-orange-700'
          : 'from-[#0F3D5E] to-[#136F8A]',
      verifiedYear: p.session || '২০২৬–২৭',
    });
  }
  return merged;
}

type FilterKey = keyof typeof ADMISSION_CATEGORY_LABELS;
type ComputedStatus = 'open' | 'exam_soon' | 'upcoming' | 'info' | 'closed';

interface EnrichedCircular extends AdmissionCircular {
  status: ComputedStatus;
  statusLabel: string;
  countdownLabel: string;
  sortWeight: number;
  sortDate: number;
}

function parseIsoDate(iso?: string): number | null {
  if (!iso) return null;
  const ms = Date.parse(`${iso}T23:59:59+06:00`);
  return Number.isFinite(ms) ? ms : null;
}

function parseIsoStart(iso?: string): number | null {
  if (!iso) return null;
  const ms = Date.parse(`${iso}T00:00:00+06:00`);
  return Number.isFinite(ms) ? ms : null;
}

function daysBetween(targetMs: number, nowMs: number): number {
  return Math.ceil((targetMs - nowMs) / (1000 * 60 * 60 * 24));
}

function loadSavedIds(): string[] {
  try {
    const raw = localStorage.getItem(BOOKMARK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function enrichCircular(item: AdmissionCircular, nowMs: number): EnrichedCircular {
  const startMs = parseIsoStart(item.applyStart);
  const endMs = parseIsoDate(item.applyEnd);
  const examMs = parseIsoStart(item.examDate);

  // 1. Application currently open
  if (endMs && endMs >= nowMs && (!startMs || startMs <= nowMs)) {
    const daysLeft = daysBetween(endMs, nowMs);
    return {
      ...item,
      status: 'open',
      statusLabel: daysLeft <= 1 ? 'আজই শেষ!' : 'আবেদন চলছে',
      countdownLabel: daysLeft <= 1 ? 'শেষ সময় আজ/কাল' : `বাকি ${toBengaliDigits(daysLeft)} দিন`,
      sortWeight: 0,
      sortDate: endMs,
    };
  }

  // 2. Upcoming application window (not started yet)
  if (startMs && startMs > nowMs) {
    const daysToStart = daysBetween(startMs, nowMs);
    return {
      ...item,
      status: 'upcoming',
      statusLabel: 'শীঘ্রই শুরু',
      countdownLabel: `${toBengaliDigits(daysToStart)} দিন পর শুরু`,
      sortWeight: 2,
      sortDate: startMs,
    };
  }

  // 3. Application closed, exam upcoming
  if (examMs && examMs >= nowMs - 86400000) {
    const daysToExam = Math.max(0, daysBetween(examMs, nowMs));
    return {
      ...item,
      status: 'exam_soon',
      statusLabel: 'পরীক্ষা আসন্ন',
      countdownLabel: daysToExam === 0 ? 'আজই পরীক্ষা!' : `পরীক্ষা ${toBengaliDigits(daysToExam)} দিন পর`,
      sortWeight: 1,
      sortDate: examMs,
    };
  }

  // 4. Ongoing portal / notice tracker without fixed closing date
  if (!startMs && !endMs && !examMs) {
    return {
      ...item,
      status: 'info',
      statusLabel: 'পোর্টাল চালু',
      countdownLabel: 'নোটিশ দেখুন',
      sortWeight: 3,
      sortDate: Number.MAX_SAFE_INTEGER,
    };
  }

  // 5. Completed
  return {
    ...item,
    status: 'closed',
    statusLabel: 'সমাপ্ত',
    countdownLabel: 'ফলাফল/পরবর্তী ধাপ',
    sortWeight: 4,
    sortDate: examMs || endMs || Number.MAX_SAFE_INTEGER,
  };
}

const STATUS_BADGE_CLS: Record<ComputedStatus, string> = {
  open: 'bg-emerald-100 text-emerald-900 ring-1 ring-emerald-500/30 dark:bg-emerald-950/70 dark:text-emerald-200',
  exam_soon: 'bg-sky-100 text-sky-900 ring-1 ring-sky-500/30 dark:bg-sky-950/70 dark:text-sky-200',
  upcoming: 'bg-amber-100 text-amber-900 ring-1 ring-amber-500/30 dark:bg-amber-950/70 dark:text-amber-200',
  info: 'bg-slate-100 text-slate-800 ring-1 ring-slate-300 dark:bg-slate-800 dark:text-slate-200',
  closed: 'bg-slate-100 text-slate-500 dark:bg-slate-900 dark:text-slate-400',
};

function buildCalendarUrl(item: AdmissionCircular): string {
  const dateStr = item.applyEnd || item.examDate;
  if (!dateStr) return '';
  const compact = dateStr.replace(/-/g, '');
  const title = encodeURIComponent(
    item.applyEnd
      ? `${item.shortCode} আবেদনের শেষ দিন — ${item.name}`
      : `${item.shortCode} ভর্তি পরীক্ষা — ${item.name}`
  );
  const details = encodeURIComponent(
    `${item.portalNote}\nঅফিসিয়াল পোর্টাল: ${item.officialUrl}\nফি: ${item.feeLabel}`
  );
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&dates=${compact}/${compact}&details=${details}`;
}

interface Props {
  onNotify: (msg: string) => void;
}

export function AdmissionView({ onNotify }: Props) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterKey>('all');
  const [onlySaved, setOnlySaved] = useState(false);
  const [viewMode, setViewMode] = useState<'grid' | 'timeline'>('grid');
  const [savedIds, setSavedIds] = useState<string[]>(() => loadSavedIds());
  const [selected, setSelected] = useState<EnrichedCircular | null>(null);
  const [liveData, setLiveData] = useState<LiveCachePayload | null>(() => loadLiveCache());
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const lastCheckMsRef = useRef<number>(0);

  const syncFromLiveWeb = useCallback(
    async (force = false) => {
      if (syncing) return;
      setSyncing(true);
      setSyncError(null);
      lastCheckMsRef.current = Date.now();
      try {
        const res = await fetch(force ? '/api/admissions/live?force=1' : '/api/admissions/live', {
          headers: { Accept: 'application/json' },
        });
        const data = (await res.json()) as {
          ok?: boolean;
          items?: LiveAdmissionPatch[];
          sources?: LiveSourceLink[];
          syncedAt?: string;
          error?: string;
          throttled?: boolean;
        };
        if (!res.ok || !data.ok) {
          setSyncError(data.error || 'লাইভ আপডেট এখন পাওয়া যায়নি।');
          if (force) onNotify(data.error || 'লাইভ আপডেট এখন পাওয়া যায়নি।');
          return;
        }
        const payload: LiveCachePayload = {
          items: Array.isArray(data.items) ? data.items : [],
          sources: Array.isArray(data.sources) ? data.sources : [],
          syncedAt: data.syncedAt || new Date().toISOString(),
        };
        setLiveData(payload);
        try {
          localStorage.setItem(LIVE_CACHE_KEY, JSON.stringify(payload));
        } catch {
          // ignore storage quota errors
        }
        if (force) {
          onNotify(
            data.throttled
              ? 'সর্বশেষ যাচাইকৃত তথ্যই দেখানো হচ্ছে।'
              : 'গুগল ও অফিসিয়াল ওয়েবসাইট থেকে ভর্তি তথ্য আপডেট হয়েছে!'
          );
        }
      } catch {
        setSyncError('ইন্টারনেট বা সার্ভার সংযোগে সমস্যা — স্থানীয় তালিকা দেখানো হচ্ছে।');
        if (force) onNotify('লাইভ আপডেট আনা যায়নি। ইন্টারনেট সংযোগ পরীক্ষা করুন।');
      } finally {
        setSyncing(false);
      }
    },
    [onNotify, syncing]
  );

  // Automatic silent sync on mount + visibility return (after 30m) + hourly timer
  useEffect(() => {
    const cachedMs = liveData?.syncedAt ? Date.parse(liveData.syncedAt) : 0;
    if (!cachedMs || Date.now() - cachedMs > AUTO_RESYNC_MS) {
      void syncFromLiveWeb(false);
    }

    const onVisible = () => {
      if (
        document.visibilityState === 'visible' &&
        Date.now() - lastCheckMsRef.current > AUTO_RESYNC_MS
      ) {
        void syncFromLiveWeb(false);
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void syncFromLiveWeb(false);
      }
    }, 60 * 60 * 1000);

    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const mergedCirculars = useMemo(
    () => mergeCirculars(ADMISSION_CIRCULARS, liveData?.items || []),
    [liveData?.items]
  );

  const enriched = useMemo(() => {
    const nowMs = Date.now();
    return mergedCirculars.map((c) => enrichCircular(c, nowMs)).sort((a, b) => {
      if (a.sortWeight !== b.sortWeight) return a.sortWeight - b.sortWeight;
      return a.sortDate - b.sortDate;
    });
  }, [mergedCirculars]);

  const counts = useMemo(() => {
    return {
      open: enriched.filter((x) => x.status === 'open').length,
      exam: enriched.filter((x) => x.status === 'exam_soon').length,
      upcoming: enriched.filter((x) => x.status === 'upcoming').length,
      total: enriched.length,
    };
  }, [enriched]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enriched.filter((item) => {
      if (onlySaved && !savedIds.includes(item.id)) return false;
      if (filter === 'open' && item.status !== 'open') return false;
      if (filter !== 'all' && filter !== 'open' && item.category !== filter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.nameEn.toLowerCase().includes(q) ||
        item.shortCode.toLowerCase().includes(q) ||
        item.officialDomain.toLowerCase().includes(q) ||
        item.applyWindowLabel.toLowerCase().includes(q)
      );
    });
  }, [enriched, filter, onlySaved, savedIds, search]);

  const timelineItems = useMemo(() => {
    return filtered.filter((x) => x.applyEnd || x.applyStart || x.examDate);
  }, [filtered]);

  function toggleSave(id: string) {
    setSavedIds((prev) => {
      const exists = prev.includes(id);
      const next = exists ? prev.filter((x) => x !== id) : [...prev, id];
      try {
        localStorage.setItem(BOOKMARK_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      onNotify(exists ? 'বুকমার্ক থেকে সরানো হয়েছে।' : 'ভর্তি তালিকায় সংরক্ষণ করা হয়েছে!');
      return next;
    });
  }

  return (
    <div className="space-y-5">
      {/* Compact High-Trust Academic Hero */}
      <section className="rounded-3xl bg-gradient-to-br from-[#0F3D5E] via-[#135A7A] to-[#0B2A42] text-white p-5 sm:p-7 shadow-lg border border-cyan-500/20">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/12 border border-white/15 text-[11px] font-semibold text-cyan-100">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />
                অফিসিয়াল .ac.bd / .edu.bd / .gov.bd পোর্টাল
              </div>
              <button
                type="button"
                onClick={() => void syncFromLiveWeb(true)}
                disabled={syncing}
                className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-300/35 text-[11px] font-semibold text-emerald-100 disabled:opacity-65"
              >
                <RefreshCw className={`w-3 h-3 ${syncing ? 'animate-spin' : ''}`} />
                <span>
                  {syncing
                    ? 'গুগল থেকে আপডেট হচ্ছে...'
                    : liveData?.syncedAt
                    ? `লাইভ সিঙ্ক · ${formatSyncTimeBn(liveData.syncedAt)}`
                    : 'লাইভ আপডেট করুন'}
                </span>
              </button>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight leading-snug">
              ভর্তি ক্যালেন্ডার ও ফরম পূরণ ২০২৬–২৭
            </h1>
            <p className="text-xs sm:text-sm text-cyan-50/85 leading-relaxed">
              সকল সরকারি বিশ্ববিদ্যালয়, ইঞ্জিনিয়ারিং, মেডিকেল ও রাজশাহীর শীর্ষ প্রতিষ্ঠানের এক-ক্লিক আবেদন, ফি ও পরীক্ষার তারিখ — গুগল ও অফিসিয়াল ওয়েবসাইট থেকে স্বয়ংক্রিয়ভাবে আপডেটেড।
            </p>
          </div>

          {/* Live 4-KPI Strip */}
          <div className="grid grid-cols-4 gap-2 shrink-0 text-center">
            <button
              type="button"
              onClick={() => {
                setFilter('open');
                setOnlySaved(false);
              }}
              className="rounded-2xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-300/35 px-2.5 py-2 transition-colors"
            >
              <p className="text-lg sm:text-xl font-extrabold tabular-nums text-emerald-200">
                {toBengaliDigits(counts.open)}
              </p>
              <p className="text-[10px] text-emerald-100 whitespace-nowrap">চলমান</p>
            </button>
            <div className="rounded-2xl bg-white/10 border border-white/15 px-2.5 py-2">
              <p className="text-lg sm:text-xl font-extrabold tabular-nums text-sky-200">
                {toBengaliDigits(counts.exam)}
              </p>
              <p className="text-[10px] text-cyan-100 whitespace-nowrap">পরীক্ষা</p>
            </div>
            <div className="rounded-2xl bg-white/10 border border-white/15 px-2.5 py-2">
              <p className="text-lg sm:text-xl font-extrabold tabular-nums text-amber-200">
                {toBengaliDigits(counts.upcoming)}
              </p>
              <p className="text-[10px] text-cyan-100 whitespace-nowrap">আসন্ন</p>
            </div>
            <div className="rounded-2xl bg-white/10 border border-white/15 px-2.5 py-2">
              <p className="text-lg sm:text-xl font-extrabold tabular-nums text-white">
                {toBengaliDigits(counts.total)}
              </p>
              <p className="text-[10px] text-cyan-100 whitespace-nowrap">মোট</p>
            </div>
          </div>
        </div>
      </section>

      {/* Minimal Search & Category Filter Bar */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ঢাবি, রাবি, বুয়েট, রুয়েট, GST, মেডিকেল, রাজশাহী কলেজ..."
              className="w-full min-h-[44px] pl-10 pr-4 rounded-2xl border border-slate-200 dark:border-[#223330] bg-white dark:bg-[#131E1C] text-sm focus:outline-none focus:ring-2 focus:ring-cyan-700"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setOnlySaved((v) => !v)}
              className={`min-h-[44px] px-3.5 rounded-2xl border text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
                onlySaved
                  ? 'bg-[#0F3D5E] text-white border-[#0F3D5E]'
                  : 'bg-white dark:bg-[#131E1C] border-slate-200 dark:border-[#223330] text-slate-700 dark:text-slate-200'
              }`}
            >
              <Bookmark className={`w-3.5 h-3.5 ${onlySaved ? 'fill-current' : ''}`} />
              <span>সংরক্ষিত ({toBengaliDigits(savedIds.length)})</span>
            </button>

            <div className="flex items-center p-1 rounded-2xl border border-slate-200 dark:border-[#223330] bg-white dark:bg-[#131E1C]">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                aria-label="কার্ড ভিউ"
                className={`min-h-[34px] px-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 ${
                  viewMode === 'grid'
                    ? 'bg-[#0F3D5E] text-white'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">কার্ড</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('timeline')}
                aria-label="টাইমলাইন ভিউ"
                className={`min-h-[34px] px-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 ${
                  viewMode === 'timeline'
                    ? 'bg-[#0F3D5E] text-white'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">টাইমলাইন</span>
              </button>
            </div>
          </div>
        </div>

        {/* Clean Single-Row Filter Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {(Object.keys(ADMISSION_CATEGORY_LABELS) as FilterKey[]).map((key) => {
            const active = filter === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`min-h-[36px] px-3.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-all ${
                  active
                    ? 'bg-gradient-to-r from-[#0F3D5E] to-[#136F8A] text-white shadow-sm'
                    : 'bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#223330] text-slate-700 dark:text-slate-200 hover:border-cyan-600/50'
                }`}
              >
                {ADMISSION_CATEGORY_LABELS[key]}
                {key === 'open' && (
                  <span className="ml-1.5 inline-block w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Results View */}
      {filtered.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#131E1C] border border-dashed border-slate-300 dark:border-[#2B403C] p-10 text-center space-y-2">
          <GraduationCap className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
            কোনো ভর্তি বিজ্ঞপ্তি পাওয়া যায়নি
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            অন্য কোনো নাম লিখে খুঁজুন অথবা ফিল্টার রিসেট করুন।
          </p>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filtered.map((item) => {
            const safeUrl = sanitizeExternalUrl(item.officialUrl);
            const isSaved = savedIds.includes(item.id);
            return (
              <article
                key={item.id}
                className="group rounded-2xl bg-white dark:bg-[#131E1C] border border-slate-200/90 dark:border-[#223330] hover:border-cyan-700/60 dark:hover:border-cyan-500/50 p-4 flex flex-col gap-3.5 transition-all hover:shadow-md"
              >
                {/* Header Row: Monogram + Title + Live Countdown */}
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div
                      className={`w-11 h-11 rounded-xl bg-gradient-to-br ${item.accentColor} text-white text-[11px] font-extrabold tracking-tight flex items-center justify-center shrink-0 shadow-xs`}
                    >
                      {item.shortCode}
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-sm font-bold leading-snug text-slate-900 dark:text-white line-clamp-2">
                        {item.name}
                      </h2>
                      <div className="flex items-center gap-1.5 flex-wrap mt-1">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold ${STATUS_BADGE_CLS[item.status]}`}>
                          {item.status === 'open' && (
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                          )}
                          {item.statusLabel}
                        </span>
                        <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                          {item.countdownLabel}
                        </span>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleSave(item.id)}
                    aria-label={isSaved ? 'সংরক্ষণ সরান' : 'সংরক্ষণ করুন'}
                    className={`p-1.5 rounded-lg shrink-0 transition-colors ${
                      isSaved
                        ? 'text-[#0F3D5E] dark:text-cyan-300 bg-cyan-50 dark:bg-cyan-950/60'
                        : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1C2B28]'
                    }`}
                  >
                    <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
                  </button>
                </div>

                {/* Minimal 3-Cell Info Grid */}
                <div className="grid grid-cols-1 gap-1.5 rounded-xl bg-slate-50 dark:bg-[#0E1715] border border-slate-100 dark:border-[#1E2E2B] px-3 py-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400 inline-flex items-center gap-1 shrink-0">
                      <Clock className="w-3 h-3" />
                      আবেদন
                    </span>
                    <span className="font-semibold text-slate-800 dark:text-slate-100 text-right truncate">
                      {item.applyWindowLabel}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400 inline-flex items-center gap-1 shrink-0">
                      <Calendar className="w-3 h-3" />
                      পরীক্ষা
                    </span>
                    <span className="font-semibold text-slate-800 dark:text-slate-100 text-right truncate">
                      {item.examDateLabel}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 dark:text-slate-400 shrink-0">ফি</span>
                    <span className="font-bold text-[#0F3D5E] dark:text-cyan-300 text-right truncate tabular-nums">
                      {item.feeLabel}
                    </span>
                  </div>
                </div>

                {/* Clean 1-Click Action Row */}
                <div className="mt-auto flex items-center gap-2">
                  {safeUrl && (
                    <a
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`flex-1 min-h-[40px] px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
                        item.status === 'open'
                          ? 'bg-emerald-700 hover:bg-emerald-800 text-white shadow-xs'
                          : 'bg-[#0F3D5E] hover:bg-[#135A7A] text-white'
                      }`}
                    >
                      {item.status === 'open' ? 'আবেদন করুন' : 'পোর্টাল খুলুন'}
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelected(item)}
                    className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-[#2B403C] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1C2B28] shrink-0"
                  >
                    বিস্তারিত
                  </button>
                </div>

                <p className="text-[10px] text-slate-400 dark:text-slate-500 flex items-center gap-1 -mt-2 truncate">
                  <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                  <span className="truncate">{item.officialDomain}</span>
                  {item.isRajshahi && (
                    <span className="ml-auto px-1.5 py-0.5 rounded bg-amber-100/80 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 text-[9px] font-bold shrink-0">
                      রাজশাহী
                    </span>
                  )}
                </p>
              </article>
            );
          })}
        </div>
      ) : (
        /* Chronological Timeline View (Cleaner than admission-calendar.com) */
        <div className="rounded-3xl bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#223330] divide-y divide-slate-100 dark:divide-[#1E2E2B] overflow-hidden">
          {timelineItems.map((item) => {
            const safeUrl = sanitizeExternalUrl(item.officialUrl);
            return (
              <div
                key={item.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-[#0E1715]/70 transition-colors"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div
                    className={`w-11 h-11 rounded-xl bg-gradient-to-br ${item.accentColor} text-white text-[11px] font-extrabold flex items-center justify-center shrink-0`}
                  >
                    {item.shortCode}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        {item.name}
                      </h3>
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${STATUS_BADGE_CLS[item.status]}`}>
                        {item.statusLabel} · {item.countdownLabel}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      আবেদন: <strong className="text-slate-700 dark:text-slate-200">{item.applyWindowLabel}</strong> · পরীক্ষা:{' '}
                      <strong className="text-slate-700 dark:text-slate-200">{item.examDateLabel}</strong> · ফি:{' '}
                      <strong className="text-[#0F3D5E] dark:text-cyan-300 tabular-nums">{item.feeLabel}</strong>
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0 sm:ml-2">
                  <button
                    type="button"
                    onClick={() => setSelected(item)}
                    className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-[#2B403C] text-xs font-semibold"
                  >
                    বিস্তারিত
                  </button>
                  {safeUrl && (
                    <a
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[38px] px-3.5 rounded-xl bg-[#0F3D5E] hover:bg-[#135A7A] text-white text-xs font-bold inline-flex items-center gap-1"
                    >
                      আবেদন
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Live Grounded Web Sources & Subtle Authenticity Footnote */}
      {liveData?.sources && liveData.sources.length > 0 && (
        <div className="rounded-2xl bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#223330] p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5 text-emerald-600" />
              গুগল ও অফিসিয়াল ওয়েবসাইট সূত্র (সর্বশেষ যাচাইকৃত)
            </p>
            {liveData.syncedAt && (
              <span className="text-[10px] text-slate-400">
                {formatSyncTimeBn(liveData.syncedAt)}
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {liveData.sources.map((src) => {
              const safe = sanitizeExternalUrl(src.url);
              if (!safe) return null;
              return (
                <a
                  key={safe}
                  href={safe}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-[#0E1715] border border-slate-200 dark:border-[#223330] text-[10px] font-semibold text-[#0F3D5E] dark:text-cyan-300 hover:border-cyan-600/50 max-w-full truncate"
                >
                  <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                  <span className="truncate max-w-[200px]">{src.title || safe}</span>
                </a>
              );
            })}
          </div>
        </div>
      )}

      {syncError && !liveData?.syncedAt && (
        <p className="text-[11px] text-amber-700 dark:text-amber-300 text-center px-2">
          {syncError}
        </p>
      )}

      <p className="text-[11px] text-slate-500 dark:text-slate-400 text-center leading-relaxed px-2">
        সকল লিংক সরাসরি সংশ্লিষ্ট প্রতিষ্ঠানের অফিসিয়াল ওয়েবসাইটে নিয়ে যায়। চূড়ান্ত আবেদন বা পেমেন্টের আগে অবশ্যই মূল সার্কুলারের তারিখ ও ফি যাচাই করুন।
      </p>

      {/* Detail Bottom Sheet / Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/55 backdrop-blur-sm md:p-6"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelected(null)}
        >
          <div
            className="animate-sheet-up w-full md:max-w-lg max-h-[88vh] overflow-y-auto rounded-t-3xl md:rounded-3xl bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#223330]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className={`bg-gradient-to-br ${selected.accentColor} text-white p-5 flex items-start justify-between gap-3 rounded-t-3xl`}>
              <div className="space-y-1 min-w-0">
                <p className="text-[11px] font-bold text-white/80">
                  {selected.shortCode} · সেশন {selected.session}
                </p>
                <h2 className="font-display text-lg font-bold leading-snug">{selected.name}</h2>
                <p className="text-xs text-white/80">{selected.nameEn}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="বন্ধ করুন"
                className="min-h-[38px] min-w-[38px] rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`px-2.5 py-1 rounded-lg text-xs font-bold ${STATUS_BADGE_CLS[selected.status]}`}>
                  {selected.statusLabel} · {selected.countdownLabel}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-[#0E1715] text-xs font-semibold text-slate-600 dark:text-slate-300 inline-flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  {selected.officialDomain}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2 rounded-2xl bg-slate-50 dark:bg-[#0E1715] border border-slate-200 dark:border-[#223330] p-3.5 text-xs">
                <div className="flex justify-between gap-3">
                  <span className="text-slate-500">আবেদনের সময়</span>
                  <span className="font-bold text-right">{selected.applyWindowLabel}</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-slate-500">পরীক্ষার তারিখ</span>
                  <span className="font-bold text-right">{selected.examDateLabel}</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-slate-500">আবেদন ফি</span>
                  <span className="font-extrabold text-[#0F3D5E] dark:text-cyan-300 tabular-nums text-right">
                    {selected.feeLabel}
                  </span>
                </div>
                {selected.admitCardNote && (
                  <div className="flex justify-between gap-3">
                    <span className="text-slate-500">প্রবেশপত্র</span>
                    <span className="font-semibold text-emerald-700 dark:text-emerald-300 text-right">
                      {selected.admitCardNote}
                    </span>
                  </div>
                )}
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {selected.portalNote}
              </p>

              {selected.unitSchedule && selected.unitSchedule.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white">ইউনিটভিত্তিক সময়সূচি</h3>
                  <div className="rounded-2xl border border-slate-200 dark:border-[#223330] divide-y divide-slate-100 dark:divide-[#1E2E2B] text-xs">
                    {selected.unitSchedule.map((u) => (
                      <div key={u.unit} className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                        <span className="font-semibold text-slate-800 dark:text-slate-100">{u.unit}</span>
                        <div className="text-right shrink-0">
                          <p className="font-bold text-slate-900 dark:text-white">{u.date}</p>
                          {u.fee && <p className="text-[11px] text-[#0F3D5E] dark:text-cyan-300 tabular-nums">{u.fee}</p>}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-200">
                {selected.highlights.map((h) => (
                  <li key={h} className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{h}</span>
                  </li>
                ))}
              </ul>

              <div className="flex flex-wrap gap-2 pt-2">
                {sanitizeExternalUrl(selected.officialUrl) && (
                  <a
                    href={sanitizeExternalUrl(selected.officialUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 min-h-[44px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold inline-flex items-center justify-center gap-1.5"
                  >
                    মূল ওয়েবসাইটে আবেদন করুন
                    <ExternalLink className="w-4 h-4" />
                  </a>
                )}
                {buildCalendarUrl(selected) && (
                  <a
                    href={sanitizeExternalUrl(buildCalendarUrl(selected))}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-[#2B403C] text-xs font-bold inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-[#1C2B28]"
                  >
                    <CalendarPlus className="w-4 h-4 text-[#0F3D5E] dark:text-cyan-300" />
                    রিমাইন্ডার
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
