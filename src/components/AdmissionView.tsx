import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ModalBackButton } from './ModalBackButton';
import {
  Bookmark,
  Calendar,
  CalendarPlus,
  CheckCircle2,
  Clock,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  GraduationCap,
  LayoutGrid,
  List,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  ADMISSION_CATEGORY_LABELS,
  ADMISSION_CIRCULARS,
} from '../data/admissionData';
import {
  ADMISSION_ACCENT_OPTIONS,
  toBengaliDigits,
  type AdmissionCategory,
  type AdmissionCircular,
  type AdmissionOverrideDoc,
} from '../types';
import { sanitizeExternalUrl } from '../utils/security';
import {
  ADMISSION_LIVE_CACHE_KEY,
  extractSafeDomain,
  getAccentForCategory,
  loadAdmissionLiveCache,
  mergeAdmissionCirculars,
  type LiveAdmissionCachePayload,
  type LiveAdmissionPatch,
  type LiveAdmissionSourceLink,
  type MergedAdmissionCircular,
} from '../utils/admissionMerge';

const BOOKMARK_KEY = 'reh_saved_admissions_v1';
const AUTO_RESYNC_MS = 30 * 60 * 1000; // Re-check silently when returning after 30+ mins

type FilterKey = keyof typeof ADMISSION_CATEGORY_LABELS;
type ComputedStatus = 'open' | 'exam_soon' | 'upcoming' | 'info' | 'closed';

interface EnrichedCircular extends MergedAdmissionCircular {
  status: ComputedStatus;
  statusLabel: string;
  countdownLabel: string;
  sortWeight: number;
  sortDate: number;
}

const ADMISSION_EDIT_CATEGORY_OPTIONS: { id: AdmissionCategory; label: string }[] = [
  { id: 'university', label: 'বিশ্ববিদ্যালয়' },
  { id: 'engineering', label: 'ইঞ্জিনিয়ারিং' },
  { id: 'medical', label: 'মেডিকেল ও নার্সিং' },
  { id: 'rajshahi_school', label: 'রাজশাহী স্কুল ও কলেজ' },
  { id: 'madrasa', label: 'মাদ্রাসা ও বোর্ড' },
  { id: 'rajshahi_board', label: 'বোর্ড ফরম পূরণ' },
];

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

function enrichCircular(item: MergedAdmissionCircular, nowMs: number): EnrichedCircular {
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

function buildNewAdmissionId(shortCode: string): string {
  const slug = shortCode
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 10);
  const rand = Math.random().toString(36).slice(2, 8);
  return `adm-c-${slug || 'new'}-${rand}`;
}

interface EditorDraft {
  id: string | null;
  isCustom: boolean;
  isHidden: boolean;
  shortCode: string;
  name: string;
  nameEn: string;
  category: AdmissionCategory;
  session: string;
  applyStart: string;
  applyEnd: string;
  applyWindowLabel: string;
  examDate: string;
  examDateLabel: string;
  feeLabel: string;
  officialUrl: string;
  applyUrl: string;
  applyDisabled: boolean;
  portalNote: string;
  admitCardNote: string;
  highlightsText: string;
  isRajshahi: boolean;
  accentColor: string;
}

const EMPTY_DRAFT: EditorDraft = {
  id: null,
  isCustom: true,
  isHidden: false,
  shortCode: '',
  name: '',
  nameEn: '',
  category: 'rajshahi_school',
  session: '২০২৬–২৭',
  applyStart: '',
  applyEnd: '',
  applyWindowLabel: '',
  examDate: '',
  examDateLabel: '',
  feeLabel: '',
  officialUrl: '',
  applyUrl: '',
  applyDisabled: false,
  portalNote: '',
  admitCardNote: '',
  highlightsText: '',
  isRajshahi: true,
  accentColor: ADMISSION_ACCENT_OPTIONS[1].value,
};

function draftFromItem(item: EnrichedCircular): EditorDraft {
  return {
    id: item.id,
    isCustom: Boolean(item.isCustom),
    isHidden: Boolean(item.isHidden),
    shortCode: item.shortCode,
    name: item.name,
    nameEn: item.nameEn || '',
    category: item.category,
    session: item.session || '২০২৬–২৭',
    applyStart: item.applyStart || '',
    applyEnd: item.applyEnd || '',
    applyWindowLabel: item.applyWindowLabel,
    examDate: item.examDate || '',
    examDateLabel: item.examDateLabel,
    feeLabel: item.feeLabel,
    officialUrl: item.officialUrl,
    applyUrl: item.applyUrl || '',
    applyDisabled: Boolean(item.applyDisabled),
    portalNote: item.portalNote || '',
    admitCardNote: item.admitCardNote || '',
    highlightsText: (item.highlights || []).join('\n'),
    isRajshahi: Boolean(item.isRajshahi),
    accentColor: item.accentColor || getAccentForCategory(item.category),
  };
}

export type AdmissionOverrideInput = Omit<AdmissionOverrideDoc, 'id' | 'createdAt' | 'updatedAt'>;

interface Props {
  isAdmin?: boolean;
  admissionOverrides?: Record<string, AdmissionOverrideDoc>;
  onSaveAdmissionOverride?: (id: string, data: AdmissionOverrideInput) => Promise<void>;
  onDeleteAdmissionOverride?: (id: string) => Promise<void>;
  onNotify: (msg: string) => void;
}

// Keeps unsaved Admission editor drafts across accidental closes until saved, cancelled, or page refreshed
const admissionEditorDraftCache = new Map<string, EditorDraft>();

export function AdmissionView({
  isAdmin = false,
  admissionOverrides = {},
  onSaveAdmissionOverride,
  onDeleteAdmissionOverride,
  onNotify,
}: Props) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterKey>('all');
  const [onlySaved, setOnlySaved] = useState(false);
  const [showHidden, setShowHidden] = useState(false);
  const [viewMode, setViewMode] = useState<'grid' | 'timeline'>('grid');
  const [savedIds, setSavedIds] = useState<string[]>(() => loadSavedIds());
  const [selected, setSelected] = useState<EnrichedCircular | null>(null);
  const [liveData, setLiveData] = useState<LiveAdmissionCachePayload | null>(() => loadAdmissionLiveCache());
  const [editorDraft, setEditorDraft] = useState<EditorDraft | null>(null);
  const [editorError, setEditorError] = useState('');
  const [savingEditor, setSavingEditor] = useState(false);

  useEffect(() => {
    if (!editorDraft) return;
    const key = editorDraft.id || 'new';
    admissionEditorDraftCache.set(key, editorDraft);
  }, [editorDraft]);

  function openCreateEditor() {
    setEditorError('');
    const saved = admissionEditorDraftCache.get('new');
    setEditorDraft(saved ? { ...saved } : { ...EMPTY_DRAFT });
  }

  function openItemEditor(item: EnrichedCircular) {
    setEditorError('');
    const saved = admissionEditorDraftCache.get(item.id);
    setEditorDraft(saved ? { ...saved } : draftFromItem(item));
  }

  function closeEditorKeepingDraft() {
    setEditorDraft(null);
  }

  function cancelAndClearEditorDraft() {
    if (editorDraft) {
      admissionEditorDraftCache.delete(editorDraft.id || 'new');
    }
    setEditorError('');
    setEditorDraft(null);
  }
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const syncingRef = useRef(false);
  const lastCheckMsRef = useRef<number>(0);

  // Silent background auto-update service (stays fully active with zero visible loading badges)
  const syncFromLiveWeb = useCallback(async () => {
    if (syncingRef.current) return;
    syncingRef.current = true;
    lastCheckMsRef.current = Date.now();
    try {
      const res = await fetch('/api/admissions/live', {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        ok?: boolean;
        items?: LiveAdmissionPatch[];
        sources?: LiveAdmissionSourceLink[];
        syncedAt?: string;
      };
      if (!data.ok) return;
      const payload: LiveAdmissionCachePayload = {
        items: Array.isArray(data.items) ? data.items : [],
        sources: Array.isArray(data.sources) ? data.sources : [],
        syncedAt: data.syncedAt || new Date().toISOString(),
      };
      setLiveData(payload);
      try {
        localStorage.setItem(ADMISSION_LIVE_CACHE_KEY, JSON.stringify(payload));
      } catch {
        // ignore storage quota errors
      }
    } catch {
      // Silently keep verified local data active offline
    } finally {
      syncingRef.current = false;
    }
  }, []);

  // Automatic silent sync on mount + visibility return (after 30m) + hourly timer
  useEffect(() => {
    const cachedMs = liveData?.syncedAt ? Date.parse(liveData.syncedAt) : 0;
    if (!cachedMs || Date.now() - cachedMs > AUTO_RESYNC_MS) {
      void syncFromLiveWeb();
    }

    const onVisible = () => {
      if (
        document.visibilityState === 'visible' &&
        Date.now() - lastCheckMsRef.current > AUTO_RESYNC_MS
      ) {
        void syncFromLiveWeb();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void syncFromLiveWeb();
      }
    }, 60 * 60 * 1000);

    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const mergedCirculars = useMemo(
    () =>
      mergeAdmissionCirculars(
        ADMISSION_CIRCULARS,
        liveData?.items || [],
        liveData?.syncedAt,
        admissionOverrides
      ),
    [liveData?.items, liveData?.syncedAt, admissionOverrides]
  );

  const enrichedAll = useMemo(() => {
    const nowMs = Date.now();
    return mergedCirculars.map((c) => enrichCircular(c, nowMs)).sort((a, b) => {
      if (a.sortWeight !== b.sortWeight) return a.sortWeight - b.sortWeight;
      return a.sortDate - b.sortDate;
    });
  }, [mergedCirculars]);

  const hiddenCount = useMemo(
    () => enrichedAll.filter((x) => x.isHidden).length,
    [enrichedAll]
  );

  // Public KPI counts strictly count visible institutions only
  const visibleItems = useMemo(
    () => enrichedAll.filter((x) => !x.isHidden),
    [enrichedAll]
  );

  const counts = useMemo(() => {
    return {
      open: visibleItems.filter((x) => x.status === 'open').length,
      exam: visibleItems.filter((x) => x.status === 'exam_soon').length,
      upcoming: visibleItems.filter((x) => x.status === 'upcoming').length,
      total: visibleItems.length,
    };
  }, [visibleItems]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedAll.filter((item) => {
      if (item.isHidden) {
        if (!isAdmin || !showHidden) return false;
      } else if (isAdmin && showHidden) {
        // When Super Admin enables "লুকানো দেখুন", show hidden items cleanly (still searchable)
        return false;
      }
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
  }, [enrichedAll, filter, onlySaved, savedIds, search, isAdmin, showHidden]);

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

  async function handleToggleHide(item: EnrichedCircular) {
    if (!isAdmin || !onSaveAdmissionOverride) return;
    setBusyId(item.id);
    try {
      const existing = admissionOverrides[item.id];
      const nextHidden = !item.isHidden;
      const safeDomainObj = extractSafeDomain(existing?.officialUrl || item.officialUrl);
      const safeUrl = safeDomainObj?.url || item.officialUrl || 'https://educationboard.gov.bd';
      const safeDomain = safeDomainObj?.domain || item.officialDomain || 'educationboard.gov.bd';

      // Preserve existing editedAtMs (0 if never edited) so hiding/showing NEVER blocks auto-update!
      await onSaveAdmissionOverride(item.id, {
        isCustom: Boolean(existing?.isCustom ?? item.isCustom),
        isHidden: nextHidden,
        shortCode: (existing?.shortCode || item.shortCode).slice(0, 16),
        name: (existing?.name || item.name).slice(0, 180),
        nameEn: (existing?.nameEn ?? item.nameEn ?? '').slice(0, 180),
        category: existing?.category || item.category,
        session: (existing?.session || item.session || '২০২৬–২৭').slice(0, 40),
        applyStart: (existing?.applyStart ?? item.applyStart ?? '').slice(0, 10),
        applyEnd: (existing?.applyEnd ?? item.applyEnd ?? '').slice(0, 10),
        applyWindowLabel: (existing?.applyWindowLabel || item.applyWindowLabel).slice(0, 140),
        examDate: (existing?.examDate ?? item.examDate ?? '').slice(0, 10),
        examDateLabel: (existing?.examDateLabel || item.examDateLabel).slice(0, 140),
        feeLabel: (existing?.feeLabel || item.feeLabel).slice(0, 120),
        officialUrl: safeUrl.slice(0, 500),
        officialDomain: safeDomain.slice(0, 140),
        applyUrl: (existing?.applyUrl ?? item.applyUrl ?? '').slice(0, 500),
        applyDisabled: Boolean(existing?.applyDisabled ?? item.applyDisabled),
        portalNote: (existing?.portalNote ?? item.portalNote ?? '').slice(0, 500),
        admitCardNote: (existing?.admitCardNote ?? item.admitCardNote ?? '').slice(0, 220),
        highlights: (existing?.highlights || item.highlights || [])
          .map((h) => h.slice(0, 95))
          .slice(0, 8),
        isRajshahi: Boolean(existing?.isRajshahi ?? item.isRajshahi),
        accentColor: (existing?.accentColor || item.accentColor || getAccentForCategory(item.category)).slice(0, 80),
        editedAtMs: existing ? existing.editedAtMs : 0,
      });

      if (selected?.id === item.id) {
        setSelected({ ...selected, isHidden: nextHidden });
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleResetOrDelete(item: EnrichedCircular) {
    if (!isAdmin || !onDeleteAdmissionOverride) return;
    setBusyId(item.id);
    try {
      await onDeleteAdmissionOverride(item.id);
      setConfirmDeleteId(null);
      if (selected?.id === item.id) setSelected(null);
    } finally {
      setBusyId(null);
    }
  }

  async function handleSubmitEditor(e: React.FormEvent) {
    e.preventDefault();
    if (!editorDraft || !isAdmin || !onSaveAdmissionOverride) return;
    setEditorError('');

    const shortCode = editorDraft.shortCode.trim().slice(0, 16);
    const name = editorDraft.name.trim().slice(0, 180);
    const applyWindowLabel = editorDraft.applyWindowLabel.trim().slice(0, 140);
    const examDateLabel = editorDraft.examDateLabel.trim().slice(0, 140);
    const feeLabel = editorDraft.feeLabel.trim().slice(0, 120);

    if (shortCode.length < 1) {
      setEditorError('শর্ট কোড লিখুন (যেমন: RU, DU, RCS)।');
      return;
    }
    if (name.length < 2) {
      setEditorError('প্রতিষ্ঠান বা ভর্তি পরীক্ষার পূর্ণ নাম লিখুন।');
      return;
    }
    if (!applyWindowLabel || !examDateLabel || !feeLabel) {
      setEditorError('আবেদনের সময়, পরীক্ষার তারিখ ও ফি ঘরগুলো পূরণ করুন।');
      return;
    }
    const domainObj = extractSafeDomain(editorDraft.officialUrl);
    if (!domainObj) {
      setEditorError('সঠিক অফিসিয়াল ওয়েবসাইট লিংক দিন (https:// সহ)।');
      return;
    }

    const rawApplyUrl = editorDraft.applyUrl.trim();
    let safeApplyUrl = '';
    if (rawApplyUrl) {
      const applyObj = extractSafeDomain(rawApplyUrl);
      if (!applyObj) {
        setEditorError('সরাসরি আবেদন লিংক সঠিক নয় (https:// সহ দিন অথবা ফাঁকা রাখুন)।');
        return;
      }
      safeApplyUrl = applyObj.url.slice(0, 500);
    }

    const highlights = editorDraft.highlightsText
      .split('\n')
      .map((l) => l.trim().slice(0, 95))
      .filter(Boolean)
      .slice(0, 8);

    const id = editorDraft.id || buildNewAdmissionId(shortCode);

    setSavingEditor(true);
    try {
      await onSaveAdmissionOverride(id, {
        isCustom: editorDraft.isCustom,
        isHidden: editorDraft.isHidden,
        shortCode,
        name,
        nameEn: editorDraft.nameEn.trim().slice(0, 180),
        category: editorDraft.category,
        session: editorDraft.session.trim().slice(0, 40) || '২০২৬–২৭',
        applyStart: editorDraft.applyStart.trim().slice(0, 10),
        applyEnd: editorDraft.applyEnd.trim().slice(0, 10),
        applyWindowLabel,
        examDate: editorDraft.examDate.trim().slice(0, 10),
        examDateLabel,
        feeLabel,
        officialUrl: domainObj.url.slice(0, 500),
        officialDomain: domainObj.domain.slice(0, 140),
        applyUrl: safeApplyUrl,
        applyDisabled: Boolean(editorDraft.applyDisabled),
        portalNote: editorDraft.portalNote.trim().slice(0, 500),
        admitCardNote: editorDraft.admitCardNote.trim().slice(0, 220),
        highlights,
        isRajshahi: editorDraft.isRajshahi,
        accentColor: editorDraft.accentColor.slice(0, 80) || getAccentForCategory(editorDraft.category),
        // Stamp editedAtMs = now so admin edit shows immediately AND next live auto-update applies on top!
        editedAtMs: Date.now(),
      });
      admissionEditorDraftCache.delete(editorDraft.id || 'new');
      setEditorDraft(null);
      setSelected(null);
    } catch (err) {
      setEditorError(err instanceof Error ? err.message : 'সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।');
    } finally {
      setSavingEditor(false);
    }
  }

  const inputCls =
    'w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#0F1817] px-3 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-700';

  return (
    <div className="space-y-5">
      {/* Compact High-Trust Academic Hero */}
      <section className="rounded-3xl bg-gradient-to-br from-[#0F3D5E] via-[#135A7A] to-[#0B2A42] text-white p-5 sm:p-7 shadow-lg border border-cyan-500/20">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
          <div className="space-y-1.5 max-w-2xl">
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight leading-snug">
              এডমিশন ক্যালেন্ডার ও ফরম পূরণ ২০২৬–২৭
            </h1>
            <p className="text-xs sm:text-sm text-cyan-50/85 leading-relaxed">
              সকল সরকারি বিশ্ববিদ্যালয়, ইঞ্জিনিয়ারিং, মেডিকেল ও রাজশাহীর সরকারি-বেসরকারি স্কুল, কলেজ ও মাদ্রাসার এক-ক্লিক আবেদন, ফি ও পরীক্ষার তারিখ।
            </p>
          </div>

          {/* Live 4-KPI Strip */}
          <div className="grid grid-cols-4 gap-2 shrink-0 text-center">
            <button
              type="button"
              onClick={() => {
                setFilter('open');
                setOnlySaved(false);
                setShowHidden(false);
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

      {/* Super Admin Quick Action Bar (only visible to Super Admin) */}
      {isAdmin && onSaveAdmissionOverride && (
        <div className="rounded-2xl bg-amber-50/90 dark:bg-amber-950/30 border border-amber-300/70 dark:border-amber-700/50 px-4 py-3 flex flex-wrap items-center justify-between gap-2.5">
          <div className="min-w-0">
            <p className="text-xs font-bold text-amber-950 dark:text-amber-200">
              ভর্তি তথ্য ব্যবস্থাপনা (সুপার এডমিন)
            </p>
            <p className="text-[11px] text-amber-800/90 dark:text-amber-300/85">
              এডিটকৃত তথ্য এখন দেখাবে এবং পরবর্তী অটো-আপডেটে নতুন তথ্য অ্যাপ্লাই হবে। হাইড করা প্রতিষ্ঠানও অটো-আপডেট হতে থাকবে।
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowHidden((v) => !v)}
              className={`min-h-[38px] px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 border transition-colors ${
                showHidden
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-amber-200 dark:text-slate-950 dark:border-amber-200'
                  : 'bg-white dark:bg-[#131E1C] border-amber-400/70 text-amber-900 dark:text-amber-200 hover:bg-amber-100/70'
              }`}
            >
              {showHidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              <span>
                {showHidden
                  ? 'দৃশ্যমান তালিকা দেখুন'
                  : `লুকানো (${toBengaliDigits(hiddenCount)})`}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setEditorError('');
                openCreateEditor();
              }}
              className="min-h-[38px] px-3.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs"
            >
              <Plus className="w-4 h-4" />
              নতুন ভর্তি যুক্ত করুন
            </button>
          </div>
        </div>
      )}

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
            {showHidden ? 'কোনো লুকানো ভর্তি প্রতিষ্ঠান নেই' : 'কোনো ভর্তি বিজ্ঞপ্তি পাওয়া যায়নি'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {showHidden
              ? 'সবগুলো ভর্তি প্রতিষ্ঠান বর্তমানে সাধারণ ব্যবহারকারীদের জন্য দৃশ্যমান।'
              : 'অন্য কোনো নাম লিখে খুঁজুন অথবা ফিল্টার রিসেট করুন।'}
          </p>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filtered.map((item) => {
            const directApplyUrl = sanitizeExternalUrl(item.applyUrl);
            const isSaved = savedIds.includes(item.id);
            const isBusy = busyId === item.id;
            const hasOverride = Boolean(admissionOverrides[item.id]);
            return (
              <article
                key={item.id}
                className={`group rounded-2xl p-4 flex flex-col gap-3.5 transition-all hover:shadow-md ${
                  item.isHidden
                    ? 'bg-amber-50/40 dark:bg-amber-950/15 border border-dashed border-amber-400/90 dark:border-amber-600/70'
                    : 'bg-white dark:bg-[#131E1C] border border-slate-200/90 dark:border-[#223330] hover:border-cyan-700/60 dark:hover:border-cyan-500/50'
                }`}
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
                        {isAdmin && item.isHidden && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-200/90 dark:bg-amber-900/70 text-amber-950 dark:text-amber-200 text-[9px] font-bold">
                            লুকানো
                          </span>
                        )}
                        {isAdmin && item.isCustom && (
                          <span className="px-1.5 py-0.5 rounded bg-cyan-100 dark:bg-cyan-950/70 text-cyan-900 dark:text-cyan-200 text-[9px] font-bold">
                            নতুন যুক্ত
                          </span>
                        )}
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

                {/* Clean 1-Click Direct Apply Action Row */}
                <div className="mt-auto flex items-center gap-2">
                  {item.applyDisabled ? (
                    <span className="flex-1 min-h-[40px] px-3 rounded-xl bg-slate-100 dark:bg-[#192623] border border-slate-200 dark:border-[#2B403C] text-xs font-bold text-slate-500 dark:text-slate-400 inline-flex items-center justify-center">
                      আবেদন বন্ধ
                    </span>
                  ) : directApplyUrl ? (
                    <a
                      href={directApplyUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`flex-1 min-h-[40px] px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
                        item.status === 'open'
                          ? 'bg-emerald-700 hover:bg-emerald-800 text-white shadow-xs'
                          : 'bg-[#0F3D5E] hover:bg-[#135A7A] text-white'
                      }`}
                    >
                      আবেদন করুন
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  ) : isAdmin && onSaveAdmissionOverride ? (
                    <button
                      type="button"
                      onClick={() => {
                        setEditorError('');
                        openItemEditor(item);
                      }}
                      className="flex-1 min-h-[40px] px-2.5 rounded-xl border border-dashed border-amber-500/80 text-amber-800 dark:text-amber-200 bg-amber-50/70 dark:bg-amber-950/25 hover:bg-amber-100/70 text-[11px] font-bold inline-flex items-center justify-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      আবেদন লিংক যুক্ত করুন
                    </button>
                  ) : (
                    <span className="flex-1 min-h-[40px] px-3 rounded-xl bg-slate-100 dark:bg-[#192623] border border-slate-200 dark:border-[#2B403C] text-xs font-semibold text-slate-500 dark:text-slate-400 inline-flex items-center justify-center">
                      লিংক নেই
                    </span>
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

                {/* Super Admin Per-Card Controls */}
                {isAdmin && onSaveAdmissionOverride && (
                  <div className="pt-2.5 border-t border-dashed border-amber-200 dark:border-amber-800/60 flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setEditorError('');
                          openItemEditor(item);
                        }}
                        className="min-h-[30px] px-2.5 rounded-lg border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#0F1817] hover:bg-slate-50 text-[11px] font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1"
                      >
                        <Edit3 className="w-3 h-3" />
                        এডিট
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleToggleHide(item)}
                        className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition-colors ${
                          item.isHidden
                            ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                            : 'border border-amber-400/80 text-amber-800 dark:text-amber-200 hover:bg-amber-100/70 dark:hover:bg-amber-950/50'
                        }`}
                      >
                        {item.isHidden ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                        {item.isHidden ? 'দৃশ্যমান করুন' : 'হাইড'}
                      </button>
                    </div>

                    {item.isCustom && onDeleteAdmissionOverride ? (
                      confirmDeleteId === item.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleResetOrDelete(item)}
                            className="min-h-[28px] px-2 rounded-lg bg-rose-600 text-white text-[10px] font-bold"
                          >
                            নিশ্চিত
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[28px] px-2 rounded-lg border border-slate-300 text-[10px] font-semibold"
                          >
                            না
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(item.id)}
                          className="min-h-[30px] px-2 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-[11px] font-bold inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3 h-3" />
                          মুছুন
                        </button>
                      )
                    ) : (
                      hasOverride &&
                      item.hasAdminEdit &&
                      onDeleteAdmissionOverride && (
                        <button
                          type="button"
                          disabled={isBusy}
                          title="এডিট রিসেট করে মূল/অটো-আপডেট তথ্য ফিরিয়ে আনুন"
                          onClick={() => void handleResetOrDelete(item)}
                          className="min-h-[30px] px-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1C2B28] text-[10px] font-bold inline-flex items-center gap-1"
                        >
                          <RotateCcw className="w-3 h-3" />
                          রিসেট
                        </button>
                      )
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      ) : (
        /* Chronological Timeline View */
        <div className="rounded-3xl bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#223330] divide-y divide-slate-100 dark:divide-[#1E2E2B] overflow-hidden">
          {timelineItems.map((item) => {
            const directApplyUrl = sanitizeExternalUrl(item.applyUrl);
            const isBusy = busyId === item.id;
            return (
              <div
                key={item.id}
                className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                  item.isHidden
                    ? 'bg-amber-50/45 dark:bg-amber-950/15'
                    : 'hover:bg-slate-50/70 dark:hover:bg-[#0E1715]/70'
                }`}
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
                      {isAdmin && item.isHidden && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-200 dark:bg-amber-900/70 text-amber-950 dark:text-amber-200 text-[9px] font-bold">
                          লুকানো
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      আবেদন: <strong className="text-slate-700 dark:text-slate-200">{item.applyWindowLabel}</strong> · পরীক্ষা:{' '}
                      <strong className="text-slate-700 dark:text-slate-200">{item.examDateLabel}</strong> · ফি:{' '}
                      <strong className="text-[#0F3D5E] dark:text-cyan-300 tabular-nums">{item.feeLabel}</strong>
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0 sm:ml-2">
                  {isAdmin && onSaveAdmissionOverride && (
                    <>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setEditorError('');
                          openItemEditor(item);
                        }}
                        aria-label="এডিট"
                        className="min-h-[38px] px-2.5 rounded-xl border border-slate-300 dark:border-[#2B403C] text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleToggleHide(item)}
                        aria-label={item.isHidden ? 'দৃশ্যমান করুন' : 'হাইড করুন'}
                        className={`min-h-[38px] px-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1 ${
                          item.isHidden
                            ? 'bg-emerald-700 text-white'
                            : 'border border-amber-400 text-amber-800 dark:text-amber-200'
                        }`}
                      >
                        {item.isHidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelected(item)}
                    className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-[#2B403C] text-xs font-semibold"
                  >
                    বিস্তারিত
                  </button>
                  {item.applyDisabled ? (
                    <span className="min-h-[38px] px-3 rounded-xl bg-slate-100 dark:bg-[#192623] border border-slate-200 dark:border-[#2B403C] text-slate-500 text-xs font-semibold inline-flex items-center">
                      আবেদন বন্ধ
                    </span>
                  ) : directApplyUrl ? (
                    <a
                      href={directApplyUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[38px] px-3.5 rounded-xl bg-[#0F3D5E] hover:bg-[#135A7A] text-white text-xs font-bold inline-flex items-center gap-1"
                    >
                      আবেদন করুন
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  ) : (
                    <span className="min-h-[38px] px-3 rounded-xl bg-slate-100 dark:bg-[#192623] border border-slate-200 dark:border-[#2B403C] text-slate-500 text-xs font-semibold inline-flex items-center">
                      লিংক নেই
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Clean minimal authenticity footnote */}
      <p className="text-[11px] text-slate-500 dark:text-slate-400 text-center leading-relaxed px-2">
        সকল লিংক সরাসরি সংশ্লিষ্ট প্রতিষ্ঠানের অফিসিয়াল ওয়েবসাইটে নিয়ে যায়। চূড়ান্ত আবেদন বা পেমেন্টের আগে অবশ্যই মূল সার্কুলারের তারিখ ও ফি যাচাই করুন।
      </p>

      {/* Detail Bottom Sheet / Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/55 backdrop-blur-sm p-0 md:p-6 overflow-hidden"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelected(null)}
        >
          <div
            className="animate-sheet-up w-full max-w-full min-w-0 md:max-w-lg max-h-[88dvh] overflow-y-auto overflow-x-hidden rounded-t-3xl md:rounded-3xl bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#223330]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className={`bg-gradient-to-br ${selected.accentColor} text-white p-4 sm:p-5 flex items-start justify-between gap-2.5 rounded-t-3xl`}>
              <div className="flex items-start gap-2.5 min-w-0">
                <ModalBackButton variant="onDark" onClick={() => setSelected(null)} />
                <div className="space-y-1 min-w-0">
                  <p className="text-[11px] font-bold text-white/80">
                    {selected.shortCode} · সেশন {selected.session}
                  </p>
                  <h2 className="font-display text-lg font-bold leading-snug">{selected.name}</h2>
                  <p className="text-xs text-white/80">{selected.nameEn}</p>
                </div>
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
                {isAdmin && selected.isHidden && (
                  <span className="px-2.5 py-1 rounded-lg bg-amber-200 dark:bg-amber-900/70 text-amber-950 dark:text-amber-200 text-xs font-bold">
                    লুকানো (অটো-আপডেট চালু)
                  </span>
                )}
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

              {selected.portalNote && (
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {selected.portalNote}
                </p>
              )}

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
                {selected.applyDisabled ? (
                  <span className="flex-1 min-h-[44px] px-4 rounded-xl bg-slate-100 dark:bg-[#192623] border border-slate-200 dark:border-[#2B403C] text-slate-500 text-sm font-bold inline-flex items-center justify-center">
                    আবেদন বন্ধ
                  </span>
                ) : sanitizeExternalUrl(selected.applyUrl) ? (
                  <a
                    href={sanitizeExternalUrl(selected.applyUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 min-h-[44px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold inline-flex items-center justify-center gap-1.5"
                  >
                    সরাসরি আবেদন করুন
                    <ExternalLink className="w-4 h-4" />
                  </a>
                ) : (
                  <span className="flex-1 min-h-[44px] px-4 rounded-xl bg-slate-100 dark:bg-[#192623] border border-slate-200 dark:border-[#2B403C] text-slate-500 text-xs font-bold inline-flex items-center justify-center">
                    সরাসরি আবেদন লিংক নেই
                  </span>
                )}
                {sanitizeExternalUrl(selected.officialUrl) && (
                  <a
                    href={sanitizeExternalUrl(selected.officialUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] px-3.5 rounded-xl border border-[#0F3D5E]/40 dark:border-cyan-500/40 text-[#0F3D5E] dark:text-cyan-300 text-xs font-bold inline-flex items-center gap-1.5 hover:bg-cyan-50/70 dark:hover:bg-cyan-950/30"
                  >
                    অফিসিয়াল ওয়েবসাইট
                    <ExternalLink className="w-3.5 h-3.5" />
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

              {isAdmin && onSaveAdmissionOverride && (
                <div className="flex flex-wrap gap-2 pt-3 border-t border-dashed border-amber-300/70 dark:border-amber-700/60">
                  <button
                    type="button"
                    onClick={() => {
                      setEditorError('');
                      openItemEditor(selected);
                    }}
                    className="min-h-[38px] px-3.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    তথ্য এডিট করুন
                  </button>
                  <button
                    type="button"
                    disabled={busyId === selected.id}
                    onClick={() => void handleToggleHide(selected)}
                    className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 ${
                      selected.isHidden
                        ? 'bg-emerald-700 text-white'
                        : 'border border-amber-500 text-amber-900 dark:text-amber-200'
                    }`}
                  >
                    {selected.isHidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    {selected.isHidden ? 'দৃশ্যমান করুন' : 'হাইড করুন'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Super Admin Add / Edit Admission Modal */}
      {isAdmin && editorDraft && (
        <div
          className="fixed inset-0 z-[60] flex items-end md:items-center justify-center bg-black/60 backdrop-blur-sm p-0 md:p-6 overflow-hidden"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSubmitEditor}
            onClick={(e) => e.stopPropagation()}
            className="animate-sheet-up w-full max-w-full min-w-0 md:max-w-2xl max-h-[92dvh] flex flex-col rounded-t-3xl md:rounded-3xl bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#223330] overflow-hidden"
          >
            <div className="px-4 sm:px-5 py-4 border-b border-slate-200 dark:border-[#223330] bg-amber-50/80 dark:bg-amber-950/25 flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <ModalBackButton disabled={savingEditor} onClick={closeEditorKeepingDraft} />
                <div className="min-w-0">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">
                    {editorDraft.id ? 'ভর্তি তথ্য এডিট করুন' : 'নতুন ভর্তি প্রতিষ্ঠান যুক্ত করুন'}
                  </h2>
                  <p className="text-[11px] text-amber-800 dark:text-amber-300 mt-0.5">
                    সংরক্ষণের পর আপনার এডিট সাথে সাথে দেখাবে; পরবর্তী অটো-আপডেটে নতুন তথ্য স্বয়ংক্রিয়ভাবে অ্যাপ্লাই হবে।
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={savingEditor}
                onClick={closeEditorKeepingDraft}
                aria-label="বন্ধ করুন"
                className="min-h-[38px] min-w-[38px] rounded-full hover:bg-black/10 flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-3.5 text-xs">
              {editorError && (
                <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 px-3.5 py-2.5 text-rose-800 dark:text-rose-200 font-semibold">
                  {editorError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">শর্ট কোড *</label>
                  <input
                    type="text"
                    required
                    maxLength={16}
                    placeholder="যেমন: RU, RC"
                    value={editorDraft.shortCode}
                    onChange={(e) => setEditorDraft({ ...editorDraft, shortCode: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold mb-1">প্রতিষ্ঠান / পরীক্ষার নাম (বাংলা) *</label>
                  <input
                    type="text"
                    required
                    maxLength={180}
                    placeholder="যেমন: রাজশাহী কলেজ ভর্তি"
                    value={editorDraft.name}
                    onChange={(e) => setEditorDraft({ ...editorDraft, name: e.target.value })}
                    className={inputCls}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">ইংরেজি নাম (ঐচ্ছিক)</label>
                  <input
                    type="text"
                    maxLength={180}
                    value={editorDraft.nameEn}
                    onChange={(e) => setEditorDraft({ ...editorDraft, nameEn: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">ক্যাটাগরি *</label>
                  <select
                    value={editorDraft.category}
                    onChange={(e) =>
                      setEditorDraft({
                        ...editorDraft,
                        category: e.target.value as AdmissionCategory,
                      })
                    }
                    className={inputCls}
                  >
                    {ADMISSION_EDIT_CATEGORY_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">সেশন / শিক্ষাবর্ষ</label>
                  <input
                    type="text"
                    maxLength={40}
                    placeholder="২০২৬–২৭"
                    value={editorDraft.session}
                    onChange={(e) => setEditorDraft({ ...editorDraft, session: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">আবেদন ফি *</label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    placeholder="যেমন: ৳১,০০০ / বোর্ড নির্ধারিত ফি"
                    value={editorDraft.feeLabel}
                    onChange={(e) => setEditorDraft({ ...editorDraft, feeLabel: e.target.value })}
                    className={inputCls}
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">আবেদনের সময় (বাংলা বিবরণ) *</label>
                <input
                  type="text"
                  required
                  maxLength={140}
                  placeholder="যেমন: ১ ডিসে ২০২৬ – ১০ জানু ২০২৭"
                  value={editorDraft.applyWindowLabel}
                  onChange={(e) =>
                    setEditorDraft({ ...editorDraft, applyWindowLabel: e.target.value })
                  }
                  className={inputCls}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1">আবেদন শুরু (ঐচ্ছিক)</label>
                  <input
                    type="date"
                    value={editorDraft.applyStart}
                    onChange={(e) => setEditorDraft({ ...editorDraft, applyStart: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">আবেদন শেষ (ঐচ্ছিক)</label>
                  <input
                    type="date"
                    value={editorDraft.applyEnd}
                    onChange={(e) => setEditorDraft({ ...editorDraft, applyEnd: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">পরীক্ষার তারিখ (ঐচ্ছিক)</label>
                  <input
                    type="date"
                    value={editorDraft.examDate}
                    onChange={(e) => setEditorDraft({ ...editorDraft, examDate: e.target.value })}
                    className={inputCls}
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">পরীক্ষার তারিখ (বাংলা বিবরণ) *</label>
                <input
                  type="text"
                  required
                  maxLength={140}
                  placeholder="যেমন: ১৫ জানু ২০২৭ / নোটিশ অনুযায়ী"
                  value={editorDraft.examDateLabel}
                  onChange={(e) =>
                    setEditorDraft({ ...editorDraft, examDateLabel: e.target.value })
                  }
                  className={inputCls}
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">অফিসিয়াল ওয়েবসাইট লিংক (HTTPS) *</label>
                <input
                  type="url"
                  required
                  maxLength={500}
                  placeholder="https://..."
                  value={editorDraft.officialUrl}
                  onChange={(e) => setEditorDraft({ ...editorDraft, officialUrl: e.target.value })}
                  className={inputCls}
                />
              </div>

              <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/60 dark:bg-emerald-950/20 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="block font-bold text-emerald-900 dark:text-emerald-200">
                    সরাসরি আবেদন URL (ঐচ্ছিক — “আবেদন করুন” বাটনের জন্য)
                  </label>
                  {editorDraft.applyUrl && (
                    <button
                      type="button"
                      onClick={() => setEditorDraft({ ...editorDraft, applyUrl: '' })}
                      className="text-[11px] font-bold text-rose-700 dark:text-rose-300 hover:underline inline-flex items-center gap-1"
                    >
                      <X className="w-3 h-3" />
                      লিংক মুছুন
                    </button>
                  )}
                </div>
                <input
                  type="url"
                  maxLength={500}
                  placeholder="https://admission.example.edu.bd (ফাঁকা রাখলে “লিংক নেই” দেখাবে)"
                  value={editorDraft.applyUrl}
                  onChange={(e) => setEditorDraft({ ...editorDraft, applyUrl: e.target.value })}
                  className={inputCls}
                />
                <label className="inline-flex items-center gap-2 cursor-pointer font-semibold text-slate-800 dark:text-slate-200 pt-0.5">
                  <input
                    type="checkbox"
                    checked={editorDraft.applyDisabled}
                    onChange={(e) =>
                      setEditorDraft({ ...editorDraft, applyDisabled: e.target.checked })
                    }
                    className="w-4 h-4 accent-rose-600"
                  />
                  <span>আবেদন বাটন বন্ধ রাখুন (এখন “আবেদন বন্ধ” দেখাবে)</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">প্রবেশপত্র তথ্য (ঐচ্ছিক)</label>
                  <input
                    type="text"
                    maxLength={220}
                    value={editorDraft.admitCardNote}
                    onChange={(e) =>
                      setEditorDraft({ ...editorDraft, admitCardNote: e.target.value })
                    }
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">কার্ডের কালার</label>
                  <select
                    value={editorDraft.accentColor}
                    onChange={(e) =>
                      setEditorDraft({ ...editorDraft, accentColor: e.target.value })
                    }
                    className={inputCls}
                  >
                    {ADMISSION_ACCENT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">সংক্ষিপ্ত নির্দেশনা / নোট</label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={editorDraft.portalNote}
                  onChange={(e) => setEditorDraft({ ...editorDraft, portalNote: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#0F1817] p-3 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-700"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">গুরুত্বপূর্ণ পয়েন্ট (প্রতি লাইনে একটি, সর্বোচ্চ ৮টি)</label>
                <textarea
                  rows={3}
                  value={editorDraft.highlightsText}
                  onChange={(e) =>
                    setEditorDraft({ ...editorDraft, highlightsText: e.target.value })
                  }
                  placeholder="অনলাইন আবেদন চালু&#10;বিকাশ/নগদ/টেলিটকে ফি"
                  className="w-full rounded-xl border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#0F1817] p-3 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-700"
                />
              </div>

              <div className="flex flex-wrap items-center gap-5 pt-1">
                <label className="inline-flex items-center gap-2 cursor-pointer font-semibold">
                  <input
                    type="checkbox"
                    checked={editorDraft.isRajshahi}
                    onChange={(e) =>
                      setEditorDraft({ ...editorDraft, isRajshahi: e.target.checked })
                    }
                    className="w-4 h-4 accent-teal-700"
                  />
                  <span>রাজশাহী ব্যাজ দেখান</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer font-semibold">
                  <input
                    type="checkbox"
                    checked={!editorDraft.isHidden}
                    onChange={(e) =>
                      setEditorDraft({ ...editorDraft, isHidden: !e.target.checked })
                    }
                    className="w-4 h-4 accent-emerald-700"
                  />
                  <span>সাধারণ ব্যবহারকারীর কাছে দৃশ্যমান</span>
                </label>
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 dark:border-[#223330] bg-slate-50/70 dark:bg-[#0E1715] flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={savingEditor}
                onClick={cancelAndClearEditorDraft}
                className="min-h-[42px] px-4 rounded-xl border border-slate-300 dark:border-[#2B403C] text-xs font-semibold"
              >
                বাতিল
              </button>
              <button
                type="submit"
                disabled={savingEditor}
                className="min-h-[42px] px-5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-xs font-bold"
              >
                {savingEditor ? 'সংরক্ষণ হচ্ছে...' : 'সংরক্ষণ করুন'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
