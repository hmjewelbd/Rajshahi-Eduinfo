import { useCallback, useEffect, useMemo, useState } from 'react';
import { ModalBackButton } from './ModalBackButton';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  Timestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  Award,
  Ban,
  Bell,
  Bookmark,
  BookmarkCheck,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Crown,
  Download,
  Eye,
  EyeOff,
  FileCheck2,
  FileDown,
  Flame,
  GraduationCap,
  LayoutDashboard,
  Loader2,
  Lock,
  Phone,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Settings,
  Shuffle,
  Sparkles,
  Timer,
  Trash2,
  Trophy,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { db } from '../firebase';
import {
  getExcludedQuizQuestionIds,
  getPreviousDateKey,
  getTodayDhakaKey,
  getUniqueQuizQuestions,
  recordSeenQuizQuestions,
  type DailyQuizQuestion,
  type LearningProgressState,
  type QuizAttemptRecord,
  type SavedQuizQuestion,
} from '../data/dailyQuizBank';
import {
  APP_BRAND_NAME,
  CLASS_LEVELS,
  DEFAULT_LIVE_EXAM_TITLE,
  EXAM_DIFFICULTY_LABELS,
  EXAM_MEDIUM_LABELS,
  normalizeExamTitle,
  toBengaliDigits,
  type AutoExamAdminOverview,
  type AutoExamPublicPayload,
  type AutoExamSettings,
  type ExamDifficulty,
  type ExamMedium,
  type LiveExamConfig,
  type LiveExamPublicResult,
  type LiveExamQuestion,
  type LiveExamSubmission,
} from '../types';
import { downloadExamResultsHtml, downloadExamResultsPdf } from '../utils/examPdfExport';
import { QuickShareBar } from './QuickShareBar';
import { SmartEmptyState } from './UxPolish';

export type DailyQuizModalTab = 'quiz' | 'live_exam' | 'results' | 'dashboard' | 'exam_admin';

interface DailyQuizModalProps {
  initialTab?: DailyQuizModalTab;
  userUid?: string | null;
  userDisplayName?: string;
  progress: LearningProgressState;
  hasProAccess: boolean;
  isAdmin?: boolean;
  liveExam?: LiveExamConfig | null;
  allExams?: LiveExamConfig[];
  autoExamSchedule?: AutoExamPublicPayload | null;
  autoExamAdminOverview?: AutoExamAdminOverview | null;
  onUpdateAutoSettings?: (patch: Partial<AutoExamSettings>) => Promise<void>;
  onOverrideAutoExam?: (payload: {
    dateKey: string;
    isCancelled?: boolean;
    title?: string;
    classLevel?: string;
    subject?: string;
    topic?: string;
    startTime?: string;
    endTime?: string;
    resultTime?: string;
    durationSec?: number;
    difficulty?: 'hard' | 'medium';
    questions?: LiveExamQuestion[];
  }) => Promise<void>;
  onRegenerateAutoExam?: (dateKey: string) => Promise<void>;
  onPublishAutoExamNow?: (dateKey: string) => Promise<void>;
  onFetchAutoSubmissions?: (examId: string) => Promise<LiveExamSubmission[]>;
  onRefreshAutoExam?: () => void;
  onSaveLiveExam?: (config: LiveExamConfig) => Promise<LiveExamConfig | void>;
  onGenerateExamQuestions?: (input: {
    classLevel: string;
    subject: string;
    topic?: string;
    medium?: ExamMedium;
    difficulty?: ExamDifficulty;
  }) => Promise<LiveExamQuestion[]>;
  onPublishResultsNow?: (exam: LiveExamConfig) => Promise<void>;
  onFetchExamSubmissions?: (examId: string) => Promise<LiveExamSubmission[]>;
  onToggleHideExam?: (examId: string, nextHidden: boolean) => Promise<void>;
  onDeleteExam?: (examId: string) => Promise<void>;
  onClose: () => void;
  onUpdateProgress: (next: LearningProgressState) => Promise<void> | void;
  onOpenPayment: () => void;
  onNotify: (msg: string) => void;
}

const OPTION_LABELS = ['ক', 'খ', 'গ', 'ঘ'] as const;
const LEGACY_EXAM_RECEIPTS_KEY = 'reh_live_exam_receipts_v1';
const LEGACY_STUDENT_PROFILE_CACHE_KEY = 'reh_exam_student_prefill_v1';
const EXAM_RECEIPTS_KEY_PREFIX = 'reh_live_exam_receipts_v2_';
const STUDENT_PROFILE_CACHE_KEY_PREFIX = 'reh_exam_student_prefill_v2_';
const BD_MOBILE_REGEX = /^01[3-9][0-9]{8}$/;

interface LocalExamReceipt {
  ownerKey?: string;
  examCycleKey: string;
  examTitle: string;
  studentName: string;
  mobileMasked: string;
  studentClass: string;
  score: number;
  totalMarks: number;
  durationSec: number;
  submittedAtMs: number;
  answers: number[];
}

interface StoredStudentPrefill {
  ownerKey?: string;
  name?: string;
  mobile?: string;
  classLevel?: string;
}

function getExamOwnerKey(userUid?: string | null): string {
  const clean = (userUid || '').trim();
  return clean ? `uid_${clean}` : 'guest';
}

function getExamStorage(ownerKey: string): Storage | null {
  try {
    return ownerKey === 'guest' ? window.sessionStorage : window.localStorage;
  } catch {
    return null;
  }
}

function clearLegacyGlobalExamCaches() {
  try {
    window.localStorage.removeItem(LEGACY_EXAM_RECEIPTS_KEY);
    window.localStorage.removeItem(LEGACY_STUDENT_PROFILE_CACHE_KEY);
  } catch {
    // ignore
  }
}

function readStudentPrefill(ownerKey: string): StoredStudentPrefill | null {
  try {
    const store = getExamStorage(ownerKey);
    if (!store) return null;
    const raw = store.getItem(`${STUDENT_PROFILE_CACHE_KEY_PREFIX}${ownerKey}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredStudentPrefill;
    if (!parsed || typeof parsed !== 'object' || parsed.ownerKey !== ownerKey) return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveStudentPrefill(
  ownerKey: string,
  data: { name: string; mobile: string; classLevel: string }
) {
  try {
    const store = getExamStorage(ownerKey);
    if (!store) return;
    store.setItem(
      `${STUDENT_PROFILE_CACHE_KEY_PREFIX}${ownerKey}`,
      JSON.stringify({ ownerKey, ...data })
    );
  } catch {
    // ignore
  }
}

export function dhakaDateAndTimeToMs(dateStr: string, timeStr: string): number {
  const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? dateStr : getTodayDhakaKey();
  const cleanTime = /^\d{2}:\d{2}$/.test(timeStr) ? timeStr : '09:00';
  const parsed = Date.parse(`${cleanDate}T${cleanTime}:00+06:00`);
  return Number.isFinite(parsed) ? parsed : Date.now();
}

export function buildDefaultLiveExamConfig(): LiveExamConfig {
  const today = getTodayDhakaKey();
  const startTime = '10:00';
  const endTime = '22:00';
  const resultTime = '22:15';
  return {
    id: 'new',
    title: DEFAULT_LIVE_EXAM_TITLE,
    classLevel: '৯ম-১০ম (SSC)',
    subject: 'গণিত ও সাধারণ বিজ্ঞান',
    topic: '',
    medium: 'bn',
    examDate: today,
    startTime,
    endTime,
    resultTime,
    startAtMs: dhakaDateAndTimeToMs(today, startTime),
    endAtMs: dhakaDateAndTimeToMs(today, endTime),
    resultAtMs: dhakaDateAndTimeToMs(today, resultTime),
    durationSec: 300,
    totalMarks: 20,
    difficulty: 'very_hard',
    isEnabled: false,
    resultPublished: false,
    questionSource: 'online_ai',
    questions: [],
  };
}

function formatCountdownBn(ms: number): string {
  const safe = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(safe / 86400);
  const hours = Math.floor((safe % 86400) / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const parts: string[] = [];
  if (days > 0) parts.push(`${toBengaliDigits(days)} দিন`);
  if (hours > 0 || days > 0) parts.push(`${toBengaliDigits(hours)} ঘণ্টা`);
  parts.push(`${toBengaliDigits(String(mins).padStart(2, '0'))} মি.`);
  parts.push(`${toBengaliDigits(String(secs).padStart(2, '0'))} সে.`);
  return parts.join(' ');
}

function formatMmSsBn(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const mins = Math.floor(safe / 60);
  const rem = safe % 60;
  return `${toBengaliDigits(String(mins).padStart(2, '0'))}:${toBengaliDigits(String(rem).padStart(2, '0'))}`;
}

function formatDhakaTimeLabelBn(time24: string): string {
  const m = /^(\d{2}):(\d{2})$/.exec(time24 || '');
  if (!m) return time24;
  const hh = Number(m[1]);
  const mm = m[2];
  const period = hh < 5 ? 'ভোর' : hh < 12 ? 'সকাল' : hh < 16 ? 'দুপুর' : hh < 18 ? 'বিকাল' : 'রাত';
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return `${period} ${toBengaliDigits(h12)}:${toBengaliDigits(mm)}`;
}

function formatDhakaDateBn(dateIso: string): string {
  try {
    const d = new Date(`${dateIso}T12:00:00+06:00`);
    return new Intl.DateTimeFormat('bn-BD', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(d);
  } catch {
    return dateIso;
  }
}

function formatDhakaDateTimeBn(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '—';
  try {
    return new Intl.DateTimeFormat('bn-BD', {
      timeZone: 'Asia/Dhaka',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(ms));
  } catch {
    return '—';
  }
}

function readLocalReceipts(ownerKey: string): Record<string, LocalExamReceipt> {
  try {
    const store = getExamStorage(ownerKey);
    if (!store) return {};
    const raw = store.getItem(`${EXAM_RECEIPTS_KEY_PREFIX}${ownerKey}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const filtered: Record<string, LocalExamReceipt> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, LocalExamReceipt>)) {
      if (v && typeof v === 'object' && v.ownerKey === ownerKey) {
        filtered[k] = v;
      }
    }
    return filtered;
  } catch {
    return {};
  }
}

function saveLocalReceipt(ownerKey: string, cycleKey: string, receipt: LocalExamReceipt) {
  try {
    const store = getExamStorage(ownerKey);
    if (!store) return;
    const prev = readLocalReceipts(ownerKey);
    const next = { ...prev, [cycleKey]: { ...receipt, ownerKey } };
    store.setItem(`${EXAM_RECEIPTS_KEY_PREFIX}${ownerKey}`, JSON.stringify(next));
  } catch {
    // ignore
  }
}

function removeLocalReceipt(ownerKey: string, cycleKey: string) {
  try {
    const store = getExamStorage(ownerKey);
    if (!store) return;
    const prev = readLocalReceipts(ownerKey);
    if (!(cycleKey in prev)) return;
    delete prev[cycleKey];
    store.setItem(`${EXAM_RECEIPTS_KEY_PREFIX}${ownerKey}`, JSON.stringify(prev));
  } catch {
    // ignore
  }
}

function normalizeExamCycleKey(exam: LiveExamConfig): string {
  const idPart = (exam.id || 'exam').replace(/[^a-zA-Z0-9]/g, '').slice(0, 24);
  const datePart = (exam.examDate || 'exam').replace(/[^a-zA-Z0-9]/g, '');
  return `${idPart}_${datePart}_${exam.startAtMs || 0}`;
}

// Preserves Super Admin unsaved exam edits across accidental modal closes until saved or page refreshed
let unsavedExamAdminDraftCache: { draft: LiveExamConfig; dirty: boolean } | null = null;

export function DailyQuizModal({
  initialTab = 'quiz',
  userUid = null,
  userDisplayName = '',
  progress,
  hasProAccess,
  isAdmin = false,
  liveExam,
  allExams = [],
  autoExamSchedule = null,
  autoExamAdminOverview = null,
  onUpdateAutoSettings,
  onOverrideAutoExam,
  onRegenerateAutoExam,
  onPublishAutoExamNow,
  onFetchAutoSubmissions,
  onRefreshAutoExam,
  onSaveLiveExam,
  onGenerateExamQuestions,
  onPublishResultsNow,
  onFetchExamSubmissions,
  onToggleHideExam,
  onDeleteExam,
  onClose,
  onUpdateProgress,
  onOpenPayment,
  onNotify,
}: DailyQuizModalProps) {
  const ownerKey = useMemo(() => getExamOwnerKey(userUid), [userUid]);
  useEffect(() => {
    clearLegacyGlobalExamCaches();
  }, []);
  const todayKey = useMemo(() => getTodayDhakaKey(), []);
  const [activeTab, setActiveTab] = useState<DailyQuizModalTab>(() =>
    initialTab === 'exam_admin' && !isAdmin ? 'live_exam' : initialTab
  );
  const [tabHistory, setTabHistory] = useState<DailyQuizModalTab[]>([]);
  function navigateTab(next: DailyQuizModalTab) {
    if (next === activeTab) return;
    setTabHistory((prev) => [...prev.slice(-15), activeTab]);
    setActiveTab(next);
  }

  // -------------------- 1. DAILY PRACTICE QUIZ STATE --------------------
  const [roundNumber, setRoundNumber] = useState(1);
  const [questions, setQuestions] = useState<DailyQuizQuestion[]>(() => {
    const excludedIds = getExcludedQuizQuestionIds(progress, isAdmin);
    return getUniqueQuizQuestions({
      seedKey: `${getTodayDhakaKey()}-${Date.now()}-1`,
      count: 20,
      excludedIds,
    });
  });
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [finished, setFinished] = useState(false);
  const [expandedSavedId, setExpandedSavedId] = useState<string | null>(null);

  // -------------------- 2. LIVE ONLINE CLASS EXAM STATE --------------------
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const [autoBusy, setAutoBusy] = useState(false);
  const [autoNotifState, setAutoNotifState] = useState<string>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission;
  });

  const archiveExams = useMemo(() => {
    const seen = new Set<string>();
    const combined: LiveExamConfig[] = [];
    const autoList: LiveExamConfig[] = [];
    if (isAdmin && autoExamAdminOverview) {
      if (autoExamAdminOverview.todayExam) autoList.push(autoExamAdminOverview.todayExam);
      if (autoExamAdminOverview.tomorrowExam) autoList.push(autoExamAdminOverview.tomorrowExam);
    } else if (autoExamSchedule?.currentAutoExam) {
      autoList.push(autoExamSchedule.currentAutoExam);
    }
    if (autoExamSchedule?.completedAutoExams?.length) {
      autoList.push(...autoExamSchedule.completedAutoExams);
    }

    for (const ex of [...(allExams || []), ...(liveExam ? [liveExam] : []), ...autoList]) {
      if (!ex?.id || seen.has(ex.id)) continue;
      if (!isAdmin && ex.isHidden) continue;
      if (!isAdmin && ex.isAutoScheduled && ex.isCancelled) continue;
      seen.add(ex.id);
      combined.push({ ...ex, title: normalizeExamTitle(ex.title) });
    }
    return combined.sort(
      (a, b) =>
        String(b.examDate || '').localeCompare(String(a.examDate || '')) ||
        (b.startAtMs || 0) - (a.startAtMs || 0)
    );
  }, [allExams, liveExam, autoExamSchedule, autoExamAdminOverview, isAdmin]);

  const archiveExamsByClass = useMemo(() => {
    const map = new Map<string, LiveExamConfig[]>();
    for (const ex of archiveExams) {
      const cls = (ex.classLevel || 'অন্যান্য শ্রেণি').trim();
      const group = map.get(cls) || [];
      group.push(ex);
      map.set(cls, group);
    }
    const entries = Array.from(map.entries()).map(([classLevel, exams]) => ({
      classLevel,
      exams: exams.sort(
        (a, b) =>
          String(b.examDate || '').localeCompare(String(a.examDate || '')) ||
          (b.startAtMs || 0) - (a.startAtMs || 0)
      ),
    }));
    const order = CLASS_LEVELS as readonly string[];
    return entries.sort((a, b) => {
      const idxA = order.indexOf(a.classLevel);
      const idxB = order.indexOf(b.classLevel);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return a.classLevel.localeCompare(b.classLevel, 'bn');
    });
  }, [archiveExams]);

  // Roll over automatically to the NEXT upcoming exam the exact moment an exam's result release finishes!
  const activeExam: LiveExamConfig = useMemo(() => {
    const visible = archiveExams.filter((e) => !e.isHidden && !e.isCancelled);
    const enabled = visible.filter((e) => e.isEnabled);

    const liveNow = enabled
      .filter((e) => nowMs >= e.startAtMs && nowMs <= e.endAtMs)
      .sort((a, b) => a.endAtMs - b.endAtMs)[0];

    const awaitingResult = enabled
      .filter((e) => !e.resultPublished && nowMs > e.endAtMs && nowMs < e.resultAtMs)
      .sort((a, b) => a.resultAtMs - b.resultAtMs)[0];

    const nextUpcoming = enabled
      .filter((e) => nowMs < e.startAtMs)
      .sort((a, b) => a.startAtMs - b.startAtMs)[0];

    const picked =
      liveNow ||
      awaitingResult ||
      nextUpcoming ||
      visible[0] ||
      liveExam ||
      buildDefaultLiveExamConfig();
    return { ...picked, title: normalizeExamTitle(picked.title) };
  }, [archiveExams, liveExam, nowMs]);

  const examCycleKey = useMemo(() => normalizeExamCycleKey(activeExam), [activeExam]);

  const [lastAutoSyncAt, setLastAutoSyncAt] = useState(0);
  useEffect(() => {
    if (!onRefreshAutoExam) return;
    if (nowMs - lastAutoSyncAt < 8_000) return;
    const autoCurrent = autoExamSchedule?.currentAutoExam;
    const needsLiveQuestions =
      activeExam.isAutoScheduled &&
      activeExam.isEnabled &&
      !activeExam.isCancelled &&
      nowMs >= activeExam.startAtMs &&
      nowMs <= activeExam.endAtMs &&
      activeExam.questions.length === 0;
    const crossedResultRelease =
      Boolean(autoCurrent) &&
      nowMs >= (autoCurrent?.resultAtMs || Infinity);
    if (needsLiveQuestions || crossedResultRelease) {
      setLastAutoSyncAt(nowMs);
      onRefreshAutoExam();
    }
  }, [
    activeExam.endAtMs,
    activeExam.isAutoScheduled,
    activeExam.isCancelled,
    activeExam.isEnabled,
    activeExam.questions.length,
    activeExam.startAtMs,
    autoExamSchedule?.currentAutoExam,
    lastAutoSyncAt,
    nowMs,
    onRefreshAutoExam,
  ]);

  const [selectedResultExamId, setSelectedResultExamId] = useState<string>(() => activeExam.id);
  useEffect(() => {
    if (archiveExams.length === 0) return;
    if (!archiveExams.some((e) => e.id === selectedResultExamId)) {
      const latestReleased =
        archiveExams.find((e) => !e.isHidden && (e.resultPublished || (e.isEnabled && Date.now() >= e.resultAtMs))) ||
        archiveExams[0];
      if (latestReleased) setSelectedResultExamId(latestReleased.id);
    }
  }, [archiveExams, selectedResultExamId]);

  const targetExam = useMemo(() => {
    return archiveExams.find((e) => e.id === selectedResultExamId) || activeExam;
  }, [archiveExams, selectedResultExamId, activeExam]);
  const targetExamCycleKey = useMemo(() => normalizeExamCycleKey(targetExam), [targetExam]);

  const [studentName, setStudentName] = useState<string>(() => {
    const prefill = readStudentPrefill(ownerKey);
    return prefill?.name || (userUid ? userDisplayName.trim() : '');
  });
  const [studentMobile, setStudentMobile] = useState<string>(() => {
    const prefill = readStudentPrefill(ownerKey);
    return prefill?.mobile || '';
  });
  const [studentClass, setStudentClass] = useState<string>(() => {
    const prefill = readStudentPrefill(ownerKey);
    return prefill?.classLevel || activeExam.classLevel || '৯ম-১০ম (SSC)';
  });
  const [regError, setRegError] = useState('');

  const [examStarted, setExamStarted] = useState(false);
  const [examIndex, setExamIndex] = useState(0);
  const [examAnswers, setExamAnswers] = useState<number[]>([]);
  const [examStartedAtMs, setExamStartedAtMs] = useState(0);
  const [remainingSec, setRemainingSec] = useState(300);
  const [submittingExam, setSubmittingExam] = useState(false);
  const [localReceipt, setLocalReceipt] = useState<LocalExamReceipt | null>(
    () => readLocalReceipts(ownerKey)[examCycleKey] || null
  );
  const targetLocalReceipt = useMemo(
    () => readLocalReceipts(ownerKey)[targetExamCycleKey] || null,
    [ownerKey, targetExamCycleKey, localReceipt]
  );

  // Strictly reset exam receipt and student fields whenever account changes (login/logout/switch Gmail)
  useEffect(() => {
    const prefill = readStudentPrefill(ownerKey);
    setStudentName(prefill?.name || (userUid ? userDisplayName.trim() : ''));
    setStudentMobile(prefill?.mobile || '');
    setStudentClass(prefill?.classLevel || activeExam.classLevel || '৯ম-১০ম (SSC)');
    setRegError('');
    setLocalReceipt(readLocalReceipts(ownerKey)[examCycleKey] || null);
  }, [ownerKey, userUid, userDisplayName, examCycleKey, activeExam.classLevel]);

  const isExamBeforeStart = activeExam.isEnabled && nowMs < activeExam.startAtMs;
  const isExamOpenWindow =
    activeExam.isEnabled &&
    activeExam.questions.length > 0 &&
    nowMs >= activeExam.startAtMs &&
    nowMs <= activeExam.endAtMs;
  const isExamClosed = activeExam.isEnabled && nowMs > activeExam.endAtMs;
  const isResultReleased =
    activeExam.resultPublished || (activeExam.isEnabled && nowMs >= activeExam.resultAtMs);

  const isTargetResultReleased =
    targetExam.resultPublished || (targetExam.isEnabled && nowMs >= targetExam.resultAtMs);

  // -------------------- 3. PUBLIC RESULTS STATE (REAL-TIME WITHOUT LOGIN) --------------------
  const [publicResults, setPublicResults] = useState<LiveExamPublicResult[]>([]);
  const [autoResultAnswerKey, setAutoResultAnswerKey] = useState<LiveExamQuestion[]>([]);
  const [loadingResults, setLoadingResults] = useState(false);
  const [resultsError, setResultsError] = useState('');
  const [showAnswerKeyInResults, setShowAnswerKeyInResults] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [resultsRetryTick, setResultsRetryTick] = useState(0);
  const [showArchiveList, setShowArchiveList] = useState(false);
  useEffect(() => {
    if (!isAdmin && showArchiveList) {
      setShowArchiveList(false);
    }
  }, [isAdmin, showArchiveList]);
  const [confirmDeleteExamId, setConfirmDeleteExamId] = useState<string | null>(null);
  const [adminSubExamId, setAdminSubExamId] = useState<string>(() => activeExam.id);
  const [submissionsLoadedFor, setSubmissionsLoadedFor] = useState<string>('');

  const buildPublicResultsQuery = useCallback(() => {
    const colRef = collection(db, 'liveExams', targetExam.id, 'publicResults');
    if (isAdmin || targetExam.resultPublished) {
      return query(colRef, limit(200));
    }
    const safeMs = Math.min(Date.now() - 1000, targetExam.resultAtMs || Date.now());
    return query(colRef, where('releaseAt', '<=', Timestamp.fromMillis(safeMs)), limit(200));
  }, [targetExam.id, targetExam.resultAtMs, targetExam.resultPublished, isAdmin]);

  const loadPublicResults = useCallback(async () => {
    if (!isTargetResultReleased) {
      setPublicResults([]);
      setAutoResultAnswerKey([]);
      return;
    }
    setLoadingResults(true);
    setResultsError('');
    try {
      if (targetExam.isAutoScheduled) {
        const res = await fetch(`/api/exam/auto-results?examId=${encodeURIComponent(targetExam.id)}`, {
          cache: 'no-store',
        });
        const data = (await res.json().catch(() => null)) as {
          ok?: boolean;
          released?: boolean;
          results?: LiveExamPublicResult[];
          answerKey?: LiveExamQuestion[];
          error?: string;
        } | null;
        if (!res.ok || !data?.ok) {
          throw new Error(data?.error || 'ফলাফল লোড করা যায়নি।');
        }
        setPublicResults(Array.isArray(data.results) ? data.results : []);
        setAutoResultAnswerKey(Array.isArray(data.answerKey) ? data.answerKey : []);
        return;
      }
      setAutoResultAnswerKey([]);
      const snap = await getDocs(buildPublicResultsQuery());
      const list = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<LiveExamPublicResult, 'id'>) }))
        .sort((a, b) => b.score - a.score || a.durationSec - b.durationSec || a.submittedAtMs - b.submittedAtMs);
      setPublicResults(list);
    } catch (err) {
      console.error('Load live exam results error:', err);
      setResultsError('ফলাফল লোড করা যায়নি। কয়েক সেকেন্ড পর আবার চেষ্টা করুন।');
    } finally {
      setLoadingResults(false);
    }
  }, [buildPublicResultsQuery, isTargetResultReleased, targetExam.id, targetExam.isAutoScheduled]);

  useEffect(() => {
    if (activeTab !== 'results') return;
    if (!isTargetResultReleased) {
      setPublicResults([]);
      setAutoResultAnswerKey([]);
      setLoadingResults(false);
      setResultsError('');
      return;
    }
    if (targetExam.isAutoScheduled) {
      void loadPublicResults();
      const pollId = window.setInterval(() => void loadPublicResults(), 30_000);
      return () => window.clearInterval(pollId);
    }
    setAutoResultAnswerKey([]);
    setPublicResults([]);
    setLoadingResults(true);
    setResultsError('');
    let retryTimer: number | undefined;
    const unsub = onSnapshot(
      buildPublicResultsQuery(),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<LiveExamPublicResult, 'id'>) }))
          .sort((a, b) => b.score - a.score || a.durationSec - b.durationSec || a.submittedAtMs - b.submittedAtMs);
        setPublicResults(list);
        setLoadingResults(false);
        setResultsError('');
      },
      (err) => {
        console.error('Realtime publicResults listener error:', err);
        setLoadingResults(false);
        retryTimer = window.setTimeout(() => setResultsRetryTick((t) => t + 1), 2000);
        setResultsError('ফলাফল আপডেট হচ্ছে... অনুগ্রহ করে ১–২ সেকেন্ড অপেক্ষা করুন।');
      }
    );
    return () => {
      unsub();
      if (retryTimer) window.clearTimeout(retryTimer);
    };
  }, [activeTab, isTargetResultReleased, targetExam.id, targetExam.isAutoScheduled, loadPublicResults, buildPublicResultsQuery, resultsRetryTick]);

  // Independent dashboard KPIs for the currently selected archived/current exam
  const targetExamStats = useMemo(() => {
    const count = publicResults.length;
    if (count === 0) {
      return { count: 0, topScore: 0, avgScore: 0, passCount: 0, passRate: 0 };
    }
    let sum = 0;
    let top = 0;
    let passCount = 0;
    for (const r of publicResults) {
      const sc = Number(r.score) || 0;
      const tot = Math.max(1, Number(r.totalMarks) || targetExam.totalMarks || 20);
      sum += sc;
      if (sc > top) top = sc;
      if (sc / tot >= 0.4) passCount += 1;
    }
    return {
      count,
      topScore: top,
      avgScore: sum / count,
      passCount,
      passRate: Math.round((passCount / count) * 100),
    };
  }, [publicResults, targetExam.totalMarks]);

  // -------------------- 4. SUPER ADMIN EXAM CONTROLLER STATE --------------------
  const [adminDraft, setAdminDraft] = useState<LiveExamConfig>(() =>
    isAdmin && unsavedExamAdminDraftCache?.dirty ? unsavedExamAdminDraftCache.draft : activeExam
  );
  const [adminDirty, setAdminDirty] = useState<boolean>(() =>
    Boolean(isAdmin && unsavedExamAdminDraftCache?.dirty)
  );
  const [generatingAi, setGeneratingAi] = useState(false);
  const [candidatePool, setCandidatePool] = useState<LiveExamQuestion[]>([]);
  const [selectedCandidateIds, setSelectedCandidateIds] = useState<string[]>([]);
  const [savingAdminExam, setSavingAdminExam] = useState(false);
  const [publishingNow, setPublishingNow] = useState(false);
  const [adminSubmissions, setAdminSubmissions] = useState<LiveExamSubmission[]>([]);
  const [loadingSubmissions, setLoadingSubmissions] = useState(false);
  const [editingQuestionIdx, setEditingQuestionIdx] = useState<number | null>(null);

  useEffect(() => {
    if (!isAdmin) return;
    if (adminDirty) {
      unsavedExamAdminDraftCache = { draft: adminDraft, dirty: true };
    }
  }, [isAdmin, adminDirty, adminDraft]);

  useEffect(() => {
    if (!adminDirty && liveExam) {
      setAdminDraft({ ...liveExam, title: normalizeExamTitle(liveExam.title) });
    }
  }, [liveExam, adminDirty]);

  useEffect(() => {
    if (archiveExams.length === 0) return;
    if (!archiveExams.some((e) => e.id === adminSubExamId)) {
      setAdminSubExamId(activeExam.id);
    }
  }, [archiveExams, adminSubExamId, activeExam.id]);

  const handleSubmitLiveExam = useCallback(
    async (isAutoSubmit = false) => {
      if (submittingExam || !examStarted) return;
      setSubmittingExam(true);
      const questionsList = activeExam.questions;
      const finalAnswers = questionsList.map((_, i) =>
        typeof examAnswers[i] === 'number' ? examAnswers[i] : -1
      );
      let score = 0;
      for (let i = 0; i < questionsList.length; i++) {
        if (finalAnswers[i] === questionsList[i].correctIndex) score++;
      }
      const elapsedSec = Math.max(
        1,
        Math.min(activeExam.durationSec, Math.round((Date.now() - examStartedAtMs) / 1000))
      );
      const cleanMobile = studentMobile.trim();
      const cleanName = studentName.trim().slice(0, 80);
      const cleanClass = studentClass.trim().slice(0, 80);
      const submittedAtMs = Date.now();
      const docId = `${examCycleKey}_${cleanMobile}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);

      try {
        if (activeExam.isAutoScheduled) {
          const res = await fetch('/api/exam/auto-submit', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              examId: activeExam.id,
              studentName: cleanName,
              mobile: cleanMobile,
              studentClass: cleanClass,
              answers: finalAnswers,
              durationSec: elapsedSec,
            }),
          });
          const data = (await res.json().catch(() => null)) as {
            ok?: boolean;
            error?: string;
            submission?: { score: number; totalMarks: number; submittedAtMs: number };
          } | null;
          if (!res.ok || !data?.ok || !data.submission) {
            throw new Error(data?.error || 'উত্তরপত্র জমা দেওয়া যায়নি।');
          }
          const receipt: LocalExamReceipt = {
            ownerKey,
            examCycleKey,
            examTitle: activeExam.title,
            studentName: cleanName,
            mobileMasked: `${cleanMobile.slice(0, 3)}•••••${cleanMobile.slice(-3)}`,
            studentClass: cleanClass,
            score: data.submission.score,
            totalMarks: data.submission.totalMarks,
            durationSec: elapsedSec,
            submittedAtMs: data.submission.submittedAtMs,
            answers: finalAnswers,
          };
          saveLocalReceipt(ownerKey, examCycleKey, receipt);
          setLocalReceipt(receipt);
          setExamStarted(false);
          onRefreshAutoExam?.();
          onNotify(
            isAutoSubmit
              ? 'সময় শেষ! আপনার উত্তরপত্র স্বয়ংক্রিয়ভাবে জমা হয়েছে।'
              : 'অভিনন্দন! আপনার পরীক্ষা সফলভাবে জমা হয়েছে।'
          );
          return;
        }

        // Fetch live exam doc so releaseAt matches rule: incoming().releaseAt == get(...).data.resultAt
        const liveSnap = await getDoc(doc(db, 'liveExams', activeExam.id));
        if (!liveSnap.exists()) {
          throw new Error('পরীক্ষার কনফিগারেশন পাওয়া যায়নি।');
        }
        const liveData = liveSnap.data() as Record<string, unknown>;
        if (liveData.isEnabled !== true) {
          throw new Error('পরীক্ষাটি এই মুহূর্তে চালু নেই।');
        }
        const exactReleaseAt = liveData.resultAt || Timestamp.fromMillis(activeExam.resultAtMs);

        const batch = writeBatch(db);
        batch.set(doc(db, 'liveExamSubmissions', docId), {
          examId: activeExam.id,
          examTitle: activeExam.title.slice(0, 180),
          classLevel: activeExam.classLevel.slice(0, 80),
          subject: activeExam.subject.slice(0, 100),
          studentName: cleanName,
          mobile: cleanMobile,
          studentClass: cleanClass,
          answers: finalAnswers,
          score,
          totalMarks: activeExam.totalMarks || questionsList.length || 20,
          durationSec: elapsedSec,
          submittedAtMs,
          createdAt: serverTimestamp(),
        });
        batch.set(doc(db, 'liveExams', activeExam.id, 'publicResults', docId), {
          examId: activeExam.id,
          studentName: cleanName,
          studentClass: cleanClass,
          score,
          totalMarks: activeExam.totalMarks || questionsList.length || 20,
          durationSec: elapsedSec,
          submittedAtMs,
          releaseAt: exactReleaseAt,
          createdAt: serverTimestamp(),
        });
        await batch.commit();

        const receipt: LocalExamReceipt = {
          ownerKey,
          examCycleKey,
          examTitle: activeExam.title,
          studentName: cleanName,
          mobileMasked: `${cleanMobile.slice(0, 3)}•••••${cleanMobile.slice(-3)}`,
          studentClass: cleanClass,
          score,
          totalMarks: activeExam.totalMarks || questionsList.length || 20,
          durationSec: elapsedSec,
          submittedAtMs,
          answers: finalAnswers,
        };
        saveLocalReceipt(ownerKey, examCycleKey, receipt);
        setLocalReceipt(receipt);
        setExamStarted(false);
        onNotify(
          isAutoSubmit
            ? 'সময় শেষ! আপনার উত্তরপত্র স্বয়ংক্রিয়ভাবে জমা হয়েছে।'
            : 'অভিনন্দন! আপনার পরীক্ষা সফলভাবে জমা হয়েছে।'
        );
      } catch (err: unknown) {
        const code = (err as { code?: string })?.code || '';
        if (code === 'permission-denied') {
          setRegError(
            'এই মোবাইল নম্বর দিয়ে ইতিমধ্যেই এই পরীক্ষায় অংশ নেওয়া হয়েছে অথবা পরীক্ষার সময় শেষ হয়েছে।'
          );
          setExamStarted(false);
        } else {
          setRegError(err instanceof Error ? err.message : 'উত্তরপত্র জমা দেওয়া যায়নি। আবার চেষ্টা করুন।');
        }
      } finally {
        setSubmittingExam(false);
      }
    },
    [
      activeExam.classLevel,
      activeExam.durationSec,
      activeExam.id,
      activeExam.isAutoScheduled,
      activeExam.questions,
      activeExam.resultAtMs,
      activeExam.subject,
      activeExam.title,
      activeExam.totalMarks,
      examAnswers,
      examCycleKey,
      examStarted,
      examStartedAtMs,
      onNotify,
      onRefreshAutoExam,
      ownerKey,
      studentClass,
      studentMobile,
      studentName,
      submittingExam,
    ]
  );

  // Strict 5-minute countdown timer while exam is active
  useEffect(() => {
    if (!examStarted) return;
    const id = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - examStartedAtMs) / 1000);
      const rem = Math.max(0, (activeExam.durationSec || 300) - elapsed);
      setRemainingSec(rem);
      if (rem <= 0) {
        window.clearInterval(id);
        void handleSubmitLiveExam(true);
      }
    }, 500);
    return () => window.clearInterval(id);
  }, [examStarted, examStartedAtMs, activeExam.durationSec, handleSubmitLiveExam]);

  function handleBeginLiveExam(e: React.FormEvent) {
    e.preventDefault();
    setRegError('');
    const cleanName = studentName.trim();
    const cleanMobile = studentMobile.replace(/\s+/g, '').trim();
    if (cleanName.length < 2) {
      setRegError('আপনার পূর্ণ নাম লিখুন (কমপক্ষে ২ অক্ষর)।');
      return;
    }
    if (!BD_MOBILE_REGEX.test(cleanMobile)) {
      setRegError('সঠিক ১১ সংখ্যার বাংলাদেশি মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)।');
      return;
    }
    if (!studentClass.trim()) {
      setRegError('আপনার শ্রেণি নির্বাচন করুন।');
      return;
    }
    if (!isExamOpenWindow) {
      setRegError('পরীক্ষার নির্ধারিত সময়সূচি এখনও শুরু হয়নি বা শেষ হয়ে গেছে।');
      return;
    }
    if (localReceipt) {
      setRegError('এই ডিভাইস থেকে ইতিমধ্যেই এই পরীক্ষায় অংশ নেওয়া হয়েছে।');
      return;
    }

    saveStudentPrefill(ownerKey, {
      name: cleanName,
      mobile: cleanMobile,
      classLevel: studentClass,
    });

    setStudentMobile(cleanMobile);
    setExamAnswers(new Array(activeExam.questions.length).fill(-1));
    setExamIndex(0);
    setExamStartedAtMs(Date.now());
    setRemainingSec(activeExam.durationSec || 300);
    setExamStarted(true);
  }

  // -------------------- DIRECT TEXT-BASED A4 PDF & HTML EXPORT (PER SELECTED EXAM) --------------------
  async function handleDownloadResultPdf() {
    if (downloadingPdf) return;
    setDownloadingPdf(true);
    try {
      const outcome = await downloadExamResultsPdf({
        exam: targetExam,
        results: publicResults,
        dateLabelBn: formatDhakaDateBn(targetExam.examDate),
        myReceipt: targetLocalReceipt,
      });
      onNotify(
        outcome === 'printed'
          ? 'A4 টেক্সট-বেইজড PDF প্রিন্ট/সেভ ডায়ালগ খোলা হয়েছে! “Save as PDF” সিলেক্ট করুন।'
          : outcome === 'shared'
          ? 'প্রিন্ট-রেডি A4 ফলাফল ফাইল শেয়ার/সংরক্ষণ হয়েছে!'
          : 'প্রিন্ট-রেডি A4 ফলাফল HTML ফাইল ডাউনলোড হয়েছে!'
      );
    } catch (err) {
      console.error('PDF export error:', err);
      onNotify('PDF তৈরি করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।');
    } finally {
      setDownloadingPdf(false);
    }
  }

  async function handleDownloadOfflineResultHtml() {
    await downloadExamResultsHtml({
      exam: targetExam,
      results: publicResults,
      dateLabelBn: formatDhakaDateBn(targetExam.examDate),
      myReceipt: targetLocalReceipt,
    });
    onNotify('ফলাফল HTML ফাইল (A4 প্রিন্ট-রেডি) ডাউনলোড হয়েছে!');
  }

  // -------------------- DAILY QUIZ HELPERS --------------------
  const currentQuestion: DailyQuizQuestion | undefined = questions[currentIndex];
  const selectedForCurrent = currentQuestion ? answers[currentQuestion.id] : undefined;
  const answeredCount = Object.keys(answers).length;

  const liveScore = useMemo(() => {
    let score = 0;
    for (const q of questions) {
      if (answers[q.id] === q.correctIndex) score++;
    }
    return score;
  }, [questions, answers]);

  const todayAttempt = useMemo(
    () => progress.attempts.find((a) => a.dateKey === todayKey),
    [progress.attempts, todayKey]
  );

  const savedIdSet = useMemo(
    () => new Set(progress.savedQuestions.map((s) => s.questionId)),
    [progress.savedQuestions]
  );

  const avgAccuracy = useMemo(() => {
    if (progress.totalQuestions <= 0) return 0;
    return Math.round((progress.totalScore / progress.totalQuestions) * 100);
  }, [progress.totalScore, progress.totalQuestions]);

  const subjectMastery = useMemo(() => {
    const map = new Map<string, { correct: number; total: number }>();
    for (const att of progress.attempts) {
      for (const [subj, stat] of Object.entries(att.subjectStats || {})) {
        const cur = map.get(subj) || { correct: 0, total: 0 };
        map.set(subj, {
          correct: cur.correct + (stat.correct || 0),
          total: cur.total + (stat.total || 0),
        });
      }
    }
    return [...map.entries()]
      .map(([subject, stat]) => ({
        subject,
        correct: stat.correct,
        total: stat.total,
        pct: stat.total > 0 ? Math.round((stat.correct / stat.total) * 100) : 0,
      }))
      .sort((a, b) => b.total - a.total);
  }, [progress.attempts]);

  function handleSelectOption(optIndex: number) {
    if (!currentQuestion || answers[currentQuestion.id] !== undefined) return;
    setAnswers((prev) => ({ ...prev, [currentQuestion.id]: optIndex }));
  }

  function handleFinishQuiz() {
    const subjectStats: Record<string, { correct: number; total: number }> = {};
    let score = 0;
    for (const q of questions) {
      const st = subjectStats[q.subject] || { correct: 0, total: 0 };
      st.total += 1;
      if (answers[q.id] === q.correctIndex) {
        score += 1;
        st.correct += 1;
      }
      subjectStats[q.subject] = st;
    }

    const questionIds = questions.map((q) => q.id);
    const total = questions.length;
    const accuracy = total > 0 ? Math.round((score / total) * 100) : 0;
    const attempt: QuizAttemptRecord = {
      id: `${todayKey}-${Date.now()}`,
      dateKey: todayKey,
      score,
      total,
      accuracy,
      completedAtIso: new Date().toISOString(),
      subjectStats,
      questionIds,
    };

    recordSeenQuizQuestions(questionIds);

    const prevDayKey = getPreviousDateKey(todayKey);
    const nextStreak =
      progress.lastQuizDateKey === todayKey
        ? Math.max(1, progress.streakDays)
        : progress.lastQuizDateKey === prevDayKey
        ? progress.streakDays + 1
        : 1;

    const nextState: LearningProgressState = {
      ...progress,
      totalAttempts: progress.totalAttempts + 1,
      totalScore: progress.totalScore + score,
      totalQuestions: progress.totalQuestions + total,
      streakDays: nextStreak,
      lastQuizDateKey: todayKey,
      attempts: [attempt, ...progress.attempts].slice(0, 90),
    };

    setFinished(true);
    void onUpdateProgress(nextState);
    onNotify(`কুইজ সম্পন্ন! প্রাপ্ত নম্বর: ${toBengaliDigits(score)}/${toBengaliDigits(total)}`);
  }

  function handleNext() {
    if (currentIndex < questions.length - 1) {
      setCurrentIndex((i) => i + 1);
    } else {
      handleFinishQuiz();
    }
  }

  function handleStartNewUniqueQuiz() {
    const nextRound = roundNumber + 1;
    const excludedIds = getExcludedQuizQuestionIds(
      progress,
      isAdmin,
      questions.map((q) => q.id)
    );
    const nextQuestions = getUniqueQuizQuestions({
      seedKey: `${todayKey}-${Date.now()}-${nextRound}`,
      count: 20,
      excludedIds,
    });
    setRoundNumber(nextRound);
    setQuestions(nextQuestions);
    setCurrentIndex(0);
    setAnswers({});
    setFinished(false);
    setActiveTab('quiz');
  }

  function handleToggleSaveQuestion(q: DailyQuizQuestion) {
    const exists = savedIdSet.has(q.id);
    let nextSaved: SavedQuizQuestion[];
    if (exists) {
      nextSaved = progress.savedQuestions.filter((s) => s.questionId !== q.id);
      onNotify('প্রশ্নটি সংরক্ষিত তালিকা থেকে সরানো হয়েছে।');
    } else {
      const entry: SavedQuizQuestion = {
        questionId: q.id,
        classLevel: q.classLevel,
        subject: q.subject,
        question: q.question,
        options: q.options,
        correctIndex: q.correctIndex,
        explanation: q.explanation,
        savedAtIso: new Date().toISOString(),
      };
      nextSaved = [entry, ...progress.savedQuestions].slice(0, 120);
      onNotify('প্রশ্নটি লার্নিং ড্যাশবোর্ডে সংরক্ষিত হয়েছে!');
    }
    void onUpdateProgress({ ...progress, savedQuestions: nextSaved });
  }

  function handleRemoveSaved(questionId: string) {
    const nextSaved = progress.savedQuestions.filter((s) => s.questionId !== questionId);
    void onUpdateProgress({ ...progress, savedQuestions: nextSaved });
    onNotify('সংরক্ষিত প্রশ্ন মুছে ফেলা হয়েছে।');
  }

  const formatDateBn = (iso: string, fallbackKey?: string) => {
    try {
      const d = new Date(iso);
      return new Intl.DateTimeFormat('bn-BD', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      }).format(d);
    } catch {
      return fallbackKey || '';
    }
  };

  // -------------------- ADMIN EXAM ACTIONS --------------------
  async function handleAdminGenerateOnlineQuestions() {
    if (!onGenerateExamQuestions) return;
    setGeneratingAi(true);
    try {
      const generated = await onGenerateExamQuestions({
        classLevel: adminDraft.classLevel,
        subject: adminDraft.subject,
        topic: adminDraft.topic,
        medium: adminDraft.medium || 'bn',
        difficulty: adminDraft.difficulty || 'very_hard',
      });
      setCandidatePool(generated);
      // Pre-clear selection so Admin explicitly reviews & picks 20 (or uses 1-tap helpers)
      setSelectedCandidateIds([]);
      const diffLabel = EXAM_DIFFICULTY_LABELS[adminDraft.difficulty || 'very_hard'];
      onNotify(
        `অনলাইন থেকে ${toBengaliDigits(generated.length)}টি ${diffLabel} MCQ সংগ্রহ হয়েছে! নিচ থেকে যাচাই করে ২০টি প্রশ্ন বাছাই করুন।`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'অনলাইন থেকে প্রশ্ন সংগ্রহ করা যায়নি।');
    } finally {
      setGeneratingAi(false);
    }
  }

  function handleToggleCandidateQuestion(qId: string) {
    setSelectedCandidateIds((prev) => {
      if (prev.includes(qId)) {
        return prev.filter((id) => id !== qId);
      }
      if (prev.length >= 20) {
        onNotify('সর্বোচ্চ ২০টি প্রশ্ন বাছাই করা যাবে। নতুন প্রশ্ন নিতে আগের একটি আনচেক করুন।');
        return prev;
      }
      return [...prev, qId];
    });
  }

  function handleSelectFirst20Candidates() {
    setSelectedCandidateIds(candidatePool.slice(0, 20).map((q) => q.id));
  }

  function handleSelectRandom20Candidates() {
    const shuffled = [...candidatePool].sort(() => Math.random() - 0.5);
    setSelectedCandidateIds(shuffled.slice(0, 20).map((q) => q.id));
  }

  function handleApplySelectedCandidatesToExam() {
    const chosenSet = new Set(selectedCandidateIds);
    const chosen = candidatePool.filter((q) => chosenSet.has(q.id)).slice(0, 20);
    if (chosen.length === 0) {
      onNotify('কমপক্ষে একটি (সর্বোচ্চ ২০টি) প্রশ্ন বাছাই করুন।');
      return;
    }
    setAdminDirty(true);
    setAdminDraft((prev) => ({
      ...prev,
      questionSource: 'online_ai',
      questions: chosen,
      totalMarks: chosen.length,
    }));
    setCandidatePool([]);
    setSelectedCandidateIds([]);
    onNotify(`নির্বাচিত ${toBengaliDigits(chosen.length)}টি প্রশ্ন পরীক্ষার সেটে যোগ করা হয়েছে! এখন সংরক্ষণ করুন।`);
  }

  async function handleAdminSaveExamConfig(e: React.FormEvent) {
    e.preventDefault();
    if (adminDraft.isAutoScheduled && onOverrideAutoExam) {
      setSavingAdminExam(true);
      try {
        await onOverrideAutoExam({
          dateKey: adminDraft.dateKey || adminDraft.examDate,
          title: adminDraft.title,
          classLevel: adminDraft.classLevel,
          subject: adminDraft.subject,
          topic: adminDraft.topic,
          startTime: adminDraft.startTime,
          endTime: adminDraft.endTime,
          resultTime: adminDraft.resultTime,
          durationSec: Math.max(60, Math.min(3600, Number(adminDraft.durationSec) || 300)),
          difficulty: adminDraft.difficulty === 'medium' ? 'medium' : 'hard',
          questions: adminDraft.questions,
        });
        unsavedExamAdminDraftCache = null;
        setAdminDirty(false);
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'অটো পরীক্ষা আপডেট করা যায়নি।');
      } finally {
        setSavingAdminExam(false);
      }
      return;
    }
    if (!onSaveLiveExam) return;
    const startAtMs = dhakaDateAndTimeToMs(adminDraft.examDate, adminDraft.startTime);
    const endAtMs = Math.max(startAtMs + 60_000, dhakaDateAndTimeToMs(adminDraft.examDate, adminDraft.endTime));
    const resultAtMs = Math.max(endAtMs, dhakaDateAndTimeToMs(adminDraft.examDate, adminDraft.resultTime));
    const nextConfig: LiveExamConfig = {
      ...adminDraft,
      id: adminDraft.id && adminDraft.id.trim() ? adminDraft.id.trim() : 'new',
      medium: adminDraft.medium === 'en' ? 'en' : 'bn',
      startAtMs,
      endAtMs,
      resultAtMs,
      durationSec: Math.max(60, Math.min(7200, Number(adminDraft.durationSec) || 300)),
      totalMarks: Math.max(1, Math.min(100, adminDraft.questions.length || Number(adminDraft.totalMarks) || 20)),
      difficulty: adminDraft.difficulty || 'very_hard',
      questions: adminDraft.questions.slice(0, 25),
    };
    setSavingAdminExam(true);
    try {
      const saved = await onSaveLiveExam(nextConfig);
      if (saved && saved.id) {
        setAdminDraft(saved);
        setSelectedResultExamId(saved.id);
        setAdminSubExamId(saved.id);
      }
      unsavedExamAdminDraftCache = null;
      setAdminDirty(false);
    } finally {
      setSavingAdminExam(false);
    }
  }

  const handleLoadAdminSubmissions = useCallback(
    async (explicitExamId?: string) => {
      const targetId = (explicitExamId || adminSubExamId || activeExam.id || '').trim();
      if (!targetId || targetId === 'new') {
        setAdminSubmissions([]);
        return;
      }
      const isAuto = targetId.startsWith('auto_');
      if (isAuto && !onFetchAutoSubmissions) return;
      if (!isAuto && !onFetchExamSubmissions) return;
      setLoadingSubmissions(true);
      try {
        const list = isAuto
          ? await onFetchAutoSubmissions!(targetId)
          : await onFetchExamSubmissions!(targetId);
        setAdminSubmissions(list);
        setSubmissionsLoadedFor(targetId);
      } catch {
        onNotify('অংশগ্রহণকারী তালিকা লোড করা যায়নি।');
      } finally {
        setLoadingSubmissions(false);
      }
    },
    [onFetchAutoSubmissions, onFetchExamSubmissions, adminSubExamId, activeExam.id, onNotify]
  );

  // Auto-load submissions when Super Admin opens exam_admin or switches exam
  useEffect(() => {
    if (!isAdmin || activeTab !== 'exam_admin' || !onFetchExamSubmissions) return;
    if (!adminSubExamId || adminSubExamId === 'new') return;
    void handleLoadAdminSubmissions(adminSubExamId);
  }, [isAdmin, activeTab, adminSubExamId, onFetchExamSubmissions, handleLoadAdminSubmissions]);

  const inputCls =
    'w-full min-h-[40px] rounded-xl border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#0F1817] px-3 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600';

  const activeDifficultyLabel = EXAM_DIFFICULTY_LABELS[activeExam.difficulty || 'very_hard'] || 'খুব কঠিন';
  const activeMediumLabel = EXAM_MEDIUM_LABELS[activeExam.medium || 'bn'] || 'বাংলা মাধ্যম';

  return (
    <div
      className="fixed inset-0 z-[72] flex items-end md:items-center justify-center bg-black/60 backdrop-blur-sm p-0 md:p-4 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="কুইজ, অনলাইন ক্লাসভিত্তিক পরীক্ষা ও লার্নিং ড্যাশবোর্ড"
    >
      <div
        className="animate-sheet-up w-full max-w-full min-w-0 md:max-w-2xl lg:max-w-3xl max-h-[93dvh] flex flex-col rounded-t-3xl md:rounded-3xl bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#223330] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="w-full min-w-0 shrink-0 px-3.5 sm:px-6 pt-3.5 sm:pt-4 pb-3 border-b border-slate-200 dark:border-[#223330] bg-gradient-to-r from-teal-700 via-emerald-700 to-cyan-800 text-white space-y-3">
          <div className="flex items-center justify-between gap-2 min-w-0">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <ModalBackButton
                variant="onDark"
                onClick={() => {
                  if (activeTab === 'exam_admin' && editingQuestionIdx !== null) {
                    setEditingQuestionIdx(null);
                  } else if (activeTab === 'results' && showArchiveList) {
                    setShowArchiveList(false);
                  } else if (activeTab === 'results' && showAnswerKeyInResults) {
                    setShowAnswerKeyInResults(false);
                  } else if (activeTab === 'dashboard' && expandedSavedId !== null) {
                    setExpandedSavedId(null);
                  } else if (tabHistory.length > 0 && !examStarted) {
                    const prevTab = tabHistory[tabHistory.length - 1];
                    setTabHistory((prev) => prev.slice(0, -1));
                    setActiveTab(prevTab);
                  } else {
                    onClose();
                  }
                }}
              />
              <div className="hidden sm:flex w-9 h-9 rounded-xl bg-white/20 items-center justify-center shrink-0">
                <GraduationCap className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-base sm:text-lg font-bold leading-tight truncate">
                  {activeTab === 'quiz'
                    ? 'আজকের প্র্যাকটিস কুইজ (২০টি MCQ)'
                    : activeTab === 'live_exam'
                    ? 'অনলাইন ক্লাসভিত্তিক লাইভ পরীক্ষা'
                    : activeTab === 'results'
                    ? 'ফলাফল ও মেধা তালিকা (PDF)'
                    : activeTab === 'exam_admin'
                    ? 'সুপার এডমিন — পরীক্ষা নিয়ন্ত্রণ প্যানেল'
                    : 'পার্সোনাল লার্নিং ড্যাশবোর্ড'}
                </h2>
                <p className="text-[11px] text-teal-100 truncate">
                  {activeTab === 'results'
                    ? `${targetExam.classLevel} · ${targetExam.subject} · ${toBengaliDigits(targetExam.totalMarks)} মার্ক · ${toBengaliDigits(Math.round(targetExam.durationSec / 60))} মিনিট`
                    : activeTab === 'live_exam'
                    ? `${activeExam.classLevel} · ${activeExam.subject} · ${toBengaliDigits(activeExam.totalMarks)} মার্ক · ${toBengaliDigits(Math.round(activeExam.durationSec / 60))} মিনিট`
                    : isAdmin
                    ? 'সুপার এডমিন · ৭ দিনের মধ্যে প্রতিটি প্রশ্ন ইউনিক'
                    : `তারিখ: ${todayKey} · প্রতিদিন নতুন প্রশ্ন`}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {isAdmin && (
                <button
                  type="button"
                  onClick={() =>
                    navigateTab(activeTab === 'exam_admin' ? 'live_exam' : 'exam_admin')
                  }
                  className={`min-h-[34px] px-2.5 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 transition-colors ${
                    activeTab === 'exam_admin'
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-white/15 hover:bg-white/25 text-white'
                  }`}
                >
                  <Settings className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">এডমিন কন্ট্রোল</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="বন্ধ করুন"
                className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Mode Tabs */}
          <div className="w-full min-w-0 grid grid-cols-4 gap-1 p-1 rounded-xl bg-black/20">
            <button
              type="button"
              disabled={examStarted}
              onClick={() => navigateTab('quiz')}
              className={`min-h-[36px] min-w-0 px-1.5 sm:px-2 rounded-lg text-[10.5px] sm:text-[11px] font-bold inline-flex items-center justify-center gap-1 transition-colors ${
                activeTab === 'quiz' ? 'bg-white text-teal-900 shadow-xs' : 'text-white/90 hover:bg-white/10'
              }`}
            >
              <GraduationCap className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">কুইজ</span>
            </button>
            <button
              type="button"
              onClick={() => navigateTab('live_exam')}
              className={`relative min-h-[36px] min-w-0 px-1.5 sm:px-2 rounded-lg text-[10.5px] sm:text-[11px] font-bold inline-flex items-center justify-center gap-1 transition-colors ${
                activeTab === 'live_exam' ? 'bg-white text-teal-900 shadow-xs' : 'text-white/90 hover:bg-white/10'
              }`}
            >
              <Timer className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">লাইভ পরীক্ষা</span>
              {activeExam.isEnabled && (
                <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse shrink-0" />
              )}
            </button>
            <button
              type="button"
              disabled={examStarted}
              onClick={() => navigateTab('results')}
              className={`min-h-[36px] min-w-0 px-1.5 sm:px-2 rounded-lg text-[10.5px] sm:text-[11px] font-bold inline-flex items-center justify-center gap-1 transition-colors ${
                activeTab === 'results' ? 'bg-white text-teal-900 shadow-xs' : 'text-white/90 hover:bg-white/10'
              }`}
            >
              <Trophy className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">ফলাফল</span>
            </button>
            <button
              type="button"
              disabled={examStarted}
              onClick={() => navigateTab('dashboard')}
              className={`min-h-[36px] min-w-0 px-1.5 sm:px-2 rounded-lg text-[10.5px] sm:text-[11px] font-bold inline-flex items-center justify-center gap-1 transition-colors ${
                activeTab === 'dashboard' ? 'bg-white text-teal-900 shadow-xs' : 'text-white/90 hover:bg-white/10'
              }`}
            >
              <LayoutDashboard className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">ড্যাশবোর্ড</span>
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden p-3.5 sm:p-6 space-y-4">
          {/* ======================= TAB 1: DAILY PRACTICE QUIZ ======================= */}
          {activeTab === 'quiz' &&
            (finished ? (
              <div className="space-y-4">
                <div className="rounded-2xl bg-gradient-to-br from-emerald-50 to-teal-50 dark:from-emerald-950/35 dark:to-teal-950/35 border border-emerald-200 dark:border-emerald-800/60 p-5 text-center space-y-2.5">
                  <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-md">
                    <Award className="w-8 h-8" />
                  </div>
                  <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                    অভিনন্দন! কুইজ সম্পন্ন হয়েছে
                  </h3>
                  <p className="text-3xl font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums">
                    {toBengaliDigits(liveScore)} / {toBengaliDigits(questions.length)}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    নির্ভুলতা: <strong>{toBengaliDigits(Math.round((liveScore / questions.length) * 100))}%</strong>
                    {hasProAccess && (
                      <> · চলমান স্ট্রিক: <strong>{toBengaliDigits(Math.max(1, progress.streakDays))} দিন</strong></>
                    )}
                  </p>
                </div>

                {!hasProAccess && (
                  <div className="rounded-2xl border border-amber-300 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/25 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <p className="text-xs font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                        <Crown className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                        দৈনিক অংশগ্রহণের রেকর্ড (প্রো)
                      </p>
                      <p className="text-[11px] text-amber-800/90 dark:text-amber-300/90">
                        প্রতিদিনের অংশগ্রহণের পূর্ণ ইতিহাস, স্ট্রিক ও বিষয়ভিত্তিক অগ্রগতি আনলক করতে প্রো প্ল্যান নিন।
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenPayment();
                      }}
                      className="min-h-[36px] px-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold whitespace-nowrap shrink-0"
                    >
                      প্রো প্ল্যান দেখুন
                    </button>
                  </div>
                )}

                <div className="rounded-2xl border border-slate-200 dark:border-[#223330] p-3.5">
                  <QuickShareBar
                    title="Rajshahi Edu Hub — আজকের কুইজ"
                    text={`আমি Rajshahi Edu Hub-এর আজকের কুইজে ${toBengaliDigits(questions.length)}-এর মধ্যে ${toBengaliDigits(liveScore)} নম্বর পেয়েছি! আপনিও চেষ্টা করুন:`}
                    onCopied={onNotify}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab('dashboard')}
                    className="min-h-[42px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                  >
                    <LayoutDashboard className="w-4 h-4" />
                    ড্যাশবোর্ড দেখুন
                  </button>
                  <button
                    type="button"
                    onClick={handleStartNewUniqueQuiz}
                    className="min-h-[42px] px-4 rounded-xl bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                  >
                    <RotateCcw className="w-4 h-4" />
                    নতুন ২০টি ইউনিক প্রশ্ন
                  </button>
                </div>
              </div>
            ) : currentQuestion ? (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span className="text-slate-600 dark:text-slate-300 tabular-nums">
                      প্রশ্ন {toBengaliDigits(currentIndex + 1)} / {toBengaliDigits(questions.length)}
                    </span>
                    <span className="text-emerald-700 dark:text-emerald-300 tabular-nums font-bold">
                      প্রাপ্ত নম্বর: {toBengaliDigits(liveScore)} / {toBengaliDigits(answeredCount)}
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-[#1E2E2B] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-teal-600 to-emerald-500 transition-all duration-300"
                      style={{ width: `${((currentIndex + 1) / questions.length) * 100}%` }}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 flex-wrap text-[11px] font-semibold">
                    <span className="px-2.5 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-200 border border-teal-200/70 dark:border-teal-800/50">
                      {currentQuestion.subject}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-[#1C2B28] text-slate-700 dark:text-slate-300">
                      {currentQuestion.classLevel}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleSaveQuestion(currentQuestion)}
                    className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 border transition-colors ${
                      savedIdSet.has(currentQuestion.id)
                        ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 border-amber-300 dark:border-amber-700'
                        : 'bg-white dark:bg-[#131E1C] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-[#243734] hover:border-amber-400'
                    }`}
                  >
                    {savedIdSet.has(currentQuestion.id) ? (
                      <>
                        <BookmarkCheck className="w-3.5 h-3.5" />
                        সংরক্ষিত
                      </>
                    ) : (
                      <>
                        <Bookmark className="w-3.5 h-3.5" />
                        প্রশ্ন সংরক্ষণ
                      </>
                    )}
                  </button>
                </div>

                <div className="rounded-2xl bg-slate-50 dark:bg-[#0E1715] border border-slate-200 dark:border-[#223330] p-4 sm:p-5 space-y-3">
                  <p className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-snug">
                    {currentQuestion.question}
                  </p>

                  <div className="space-y-2">
                    {currentQuestion.options.map((opt, idx) => {
                      const answered = selectedForCurrent !== undefined;
                      const isSelected = selectedForCurrent === idx;
                      const isCorrect = idx === currentQuestion.correctIndex;

                      let cls =
                        'border-slate-200 dark:border-[#243734] bg-white dark:bg-[#131E1C] hover:border-teal-500 text-slate-800 dark:text-slate-100';
                      if (answered) {
                        if (isCorrect) {
                          cls =
                            'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/45 text-emerald-900 dark:text-emerald-200 font-bold';
                        } else if (isSelected && !isCorrect) {
                          cls =
                            'border-rose-500 bg-rose-50 dark:bg-rose-950/45 text-rose-900 dark:text-rose-200';
                        } else {
                          cls =
                            'border-slate-200/70 dark:border-[#1E2E2B] bg-white/60 dark:bg-[#131E1C]/60 text-slate-400 dark:text-slate-500';
                        }
                      }

                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={answered}
                          onClick={() => handleSelectOption(idx)}
                          className={`w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border text-left text-sm flex items-center justify-between gap-2.5 transition-all ${cls}`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <span className="w-6 h-6 rounded-full bg-slate-100 dark:bg-[#1E2E2B] text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center justify-center shrink-0">
                              {OPTION_LABELS[idx]}
                            </span>
                            <span className="leading-snug">{opt}</span>
                          </span>
                          {answered && isCorrect && (
                            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          )}
                          {answered && isSelected && !isCorrect && (
                            <XCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {selectedForCurrent !== undefined && (
                    <div
                      className={`rounded-xl p-3 text-xs leading-relaxed border ${
                        selectedForCurrent === currentQuestion.correctIndex
                          ? 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800/60 text-emerald-900 dark:text-emerald-200'
                          : 'bg-rose-50 dark:bg-rose-950/35 border-rose-200 dark:border-rose-800/60 text-rose-900 dark:text-rose-200'
                      }`}
                    >
                      <p className="font-bold">
                        {selectedForCurrent === currentQuestion.correctIndex
                          ? 'সঠিক উত্তর!'
                          : `ভুল উত্তর। সঠিক উত্তর: (${OPTION_LABELS[currentQuestion.correctIndex]}) ${currentQuestion.options[currentQuestion.correctIndex]}`}
                      </p>
                      <p className="mt-1 opacity-90">{currentQuestion.explanation}</p>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {todayAttempt && roundNumber === 1 && currentIndex === 0 && answeredCount === 0 ? (
                      <span className="text-emerald-700 dark:text-emerald-300 font-semibold">
                        নতুন ইউনিক সেট প্রস্তুত (সর্বশেষ স্কোর: {toBengaliDigits(todayAttempt.score)}/{toBengaliDigits(todayAttempt.total)})
                      </span>
                    ) : (
                      <span>উত্তর দিলে তাৎক্ষণিক সঠিক উত্তর দেখাবে</span>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={selectedForCurrent === undefined}
                    onClick={handleNext}
                    className="btn-cta-hover min-h-[42px] px-5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-45 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
                  >
                    {currentIndex === questions.length - 1 ? 'ফলাফল দেখুন' : 'পরবর্তী প্রশ্ন'}
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : null)}

          {/* ======================= TAB 2: LIVE CLASS-WISE HARD EXAM ======================= */}
          {activeTab === 'live_exam' && (
            <div className="space-y-4">
              {!activeExam.isEnabled || activeExam.questions.length === 0 ? (
                <SmartEmptyState
                  icon={<CalendarClock className="w-6 h-6" />}
                  title="এই মুহূর্তে কোনো লাইভ পরীক্ষা চালু নেই"
                  description={
                    isAdmin
                      ? 'উপরের “এডমিন কন্ট্রোল” বাটনে ট্যাপ করে শ্রেণি, বিষয় ও সময় নির্ধারণ করুন এবং অনলাইন থেকে ২০টি কঠিন প্রশ্ন সংগ্রহ করে পরীক্ষা চালু করুন।'
                      : 'সুপার এডমিন পরবর্তী ক্লাসভিত্তিক অনলাইন পরীক্ষা চালু করলে এখানে সময়সূচি ও কাউন্টডাউন দেখা যাবে।'
                  }
                  actionLabel={isAdmin ? 'পরীক্ষা সেটআপ করুন' : 'ফলাফল আর্কাইভ দেখুন'}
                  onAction={() => setActiveTab(isAdmin ? 'exam_admin' : 'results')}
                />
              ) : examStarted ? (
                /* ACTIVE 5-MINUTE HARD EXAM IN PROGRESS */
                <div className="space-y-4">
                  {/* Sticky Countdown & Question Navigator */}
                  <div className="rounded-2xl bg-slate-900 text-white p-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[11px] text-teal-300 font-semibold truncate">
                        {studentName} · {studentClass}
                      </p>
                      <p className="text-xs font-bold">
                        উত্তর দিয়েছেন: {toBengaliDigits(examAnswers.filter((a) => a >= 0).length)} /{' '}
                        {toBengaliDigits(activeExam.questions.length)}টি
                      </p>
                    </div>
                    <div
                      className={`px-3.5 py-2 rounded-xl font-extrabold text-sm tabular-nums inline-flex items-center gap-1.5 ${
                        remainingSec <= 60
                          ? 'bg-rose-600 text-white animate-pulse'
                          : 'bg-amber-400 text-slate-950'
                      }`}
                    >
                      <Timer className="w-4 h-4" />
                      বাকি সময়: {formatMmSsBn(remainingSec)}
                    </div>
                  </div>

                  {/* Quick Question Palette Dots */}
                  <div className="flex flex-wrap gap-1.5">
                    {activeExam.questions.map((q, idx) => {
                      const answered = typeof examAnswers[idx] === 'number' && examAnswers[idx] >= 0;
                      const current = idx === examIndex;
                      return (
                        <button
                          key={q.id || idx}
                          type="button"
                          onClick={() => setExamIndex(idx)}
                          className={`w-7 h-7 rounded-lg text-[11px] font-bold tabular-nums transition-colors ${
                            current
                              ? 'bg-teal-700 text-white ring-2 ring-teal-400'
                              : answered
                              ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 border border-emerald-400'
                              : 'bg-slate-100 dark:bg-[#1A2825] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-[#243734]'
                          }`}
                        >
                          {toBengaliDigits(idx + 1)}
                        </button>
                      );
                    })}
                  </div>

                  {activeExam.questions[examIndex] && (
                    <div className="rounded-2xl bg-slate-50 dark:bg-[#0E1715] border border-slate-200 dark:border-[#223330] p-4 sm:p-5 space-y-3">
                      <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400">
                        <span>
                          প্রশ্ন {toBengaliDigits(examIndex + 1)} / {toBengaliDigits(activeExam.questions.length)}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-rose-100 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300">
                          মান: {activeDifficultyLabel} · ১ মার্ক
                        </span>
                      </div>
                      <p className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-white leading-snug">
                        {activeExam.questions[examIndex].question}
                      </p>

                      <div className="space-y-2">
                        {activeExam.questions[examIndex].options.map((opt, oIdx) => {
                          const selected = examAnswers[examIndex] === oIdx;
                          return (
                            <button
                              key={oIdx}
                              type="button"
                              onClick={() =>
                                setExamAnswers((prev) => {
                                  const next = [...prev];
                                  next[examIndex] = oIdx;
                                  return next;
                                })
                              }
                              className={`w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border text-left text-sm flex items-center gap-2.5 transition-all ${
                                selected
                                  ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/50 text-teal-900 dark:text-teal-100 font-bold ring-1 ring-teal-500'
                                  : 'border-slate-200 dark:border-[#243734] bg-white dark:bg-[#131E1C] hover:border-teal-500'
                              }`}
                            >
                              <span
                                className={`w-6 h-6 rounded-full text-xs font-bold inline-flex items-center justify-center shrink-0 ${
                                  selected
                                    ? 'bg-teal-700 text-white'
                                    : 'bg-slate-100 dark:bg-[#1E2E2B] text-slate-700 dark:text-slate-200'
                                }`}
                              >
                                {OPTION_LABELS[oIdx]}
                              </span>
                              <span className="leading-snug">{opt}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {regError && (
                    <p className="text-xs font-semibold text-rose-600 dark:text-rose-300">{regError}</p>
                  )}

                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={examIndex === 0}
                      onClick={() => setExamIndex((i) => Math.max(0, i - 1))}
                      className="min-h-[42px] px-4 rounded-xl border border-slate-300 dark:border-[#2B403C] disabled:opacity-40 text-xs font-bold inline-flex items-center gap-1"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      আগের প্রশ্ন
                    </button>

                    {examIndex < activeExam.questions.length - 1 ? (
                      <button
                        type="button"
                        onClick={() =>
                          setExamIndex((i) => Math.min(activeExam.questions.length - 1, i + 1))
                        }
                        className="btn-cta-hover min-h-[42px] px-5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center gap-1"
                      >
                        পরবর্তী প্রশ্ন
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={submittingExam}
                        onClick={() => void handleSubmitLiveExam(false)}
                        className="min-h-[42px] px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-md"
                      >
                        {submittingExam ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <FileCheck2 className="w-4 h-4" />
                        )}
                        পরীক্ষা জমা দিন
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                /* SCHEDULE BOARD + STUDENT REGISTRATION FORM OR SUBMITTED RECEIPT */
                <div className="space-y-4">
                  {/* Upcoming / Active Schedule Banner */}
                  <div className="rounded-2xl bg-gradient-to-br from-[#0F3D5E] to-[#0B2A42] text-white p-4 sm:p-5 space-y-3 border border-cyan-500/30">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-extrabold">
                            {isExamOpenWindow
                              ? '● পরীক্ষা এখন চলছে'
                              : isExamBeforeStart
                              ? 'আসন্ন পরীক্ষা'
                              : 'পরীক্ষার সময় শেষ'}
                          </span>
                          {activeExam.isAutoScheduled && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-cyan-400/20 text-cyan-200 border border-cyan-300/30 text-[10px] font-bold">
                              দৈনিক অটো সূচি · রাত ১০:০০
                            </span>
                          )}
                        </div>
                        <h3 className="font-display text-lg sm:text-xl font-bold mt-1.5">
                          {activeExam.title}
                        </h3>
                      </div>
                      <span className="px-2.5 py-1 rounded-xl bg-white/15 text-xs font-bold tabular-nums">
                        {toBengaliDigits(activeExam.totalMarks)} মার্ক · {toBengaliDigits(Math.round(activeExam.durationSec / 60))} মিনিট
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                      <div className="rounded-xl bg-white/10 p-2.5">
                        <p className="text-[10px] text-cyan-200">শ্রেণি ও বিষয়</p>
                        <p className="font-bold truncate">{activeExam.classLevel}</p>
                        <p className="text-[11px] text-cyan-100 truncate">{activeExam.subject}</p>
                      </div>
                      <div className="rounded-xl bg-white/10 p-2.5">
                        <p className="text-[10px] text-cyan-200">পরীক্ষার তারিখ ও মান</p>
                        <p className="font-bold">{formatDhakaDateBn(activeExam.examDate)}</p>
                        <p className="text-[11px] text-cyan-100">
                          {activeMediumLabel} · {activeDifficultyLabel}
                        </p>
                      </div>
                      <div className="rounded-xl bg-white/10 p-2.5">
                        <p className="text-[10px] text-cyan-200">পরীক্ষার সময়</p>
                        <p className="font-bold">
                          {formatDhakaTimeLabelBn(activeExam.startTime)} – {formatDhakaTimeLabelBn(activeExam.endTime)}
                        </p>
                      </div>
                      <div className="rounded-xl bg-white/10 p-2.5">
                        <p className="text-[10px] text-cyan-200">ফলাফল প্রকাশ</p>
                        <p className="font-bold">{formatDhakaTimeLabelBn(activeExam.resultTime)}</p>
                        <p className="text-[11px] text-amber-300">PDF ডাউনলোড সুবিধা</p>
                      </div>
                    </div>

                    {/* Live Countdown Strip */}
                    <div className="rounded-xl bg-black/25 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 text-cyan-100 font-semibold">
                        <Clock className="w-4 h-4 text-amber-300" />
                        {isExamBeforeStart
                          ? 'পরীক্ষা শুরু হতে বাকি:'
                          : isExamOpenWindow
                          ? 'পরীক্ষা শেষ হতে বাকি:'
                          : isResultReleased
                          ? 'ফলাফল প্রকাশিত হয়েছে!'
                          : 'ফলাফল প্রকাশ হতে বাকি:'}
                      </span>
                      <span className="font-extrabold text-amber-300 tabular-nums">
                        {isExamBeforeStart
                          ? formatCountdownBn(activeExam.startAtMs - nowMs)
                          : isExamOpenWindow
                          ? formatCountdownBn(activeExam.endAtMs - nowMs)
                          : isResultReleased
                          ? 'মেধা তালিকা এখন উন্মুক্ত →'
                          : formatCountdownBn(activeExam.resultAtMs - nowMs)}
                      </span>
                    </div>
                  </div>

                  {localReceipt ? (
                    <div className="rounded-2xl border border-emerald-300 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-5 space-y-3 text-center">
                      <div className="mx-auto w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center">
                        <CheckCircle2 className="w-7 h-7" />
                      </div>
                      <h4 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                        আপনার পরীক্ষা সফলভাবে জমা হয়েছে!
                      </h4>
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        শিক্ষার্থী: <strong>{localReceipt.studentName}</strong> ({localReceipt.studentClass}) · মোবাইল: {localReceipt.mobileMasked}
                      </p>

                      {isResultReleased ? (
                        <div className="space-y-3 pt-1">
                          <p className="text-2xl font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums">
                            প্রাপ্ত নম্বর: {toBengaliDigits(localReceipt.score)} /{' '}
                            {toBengaliDigits(localReceipt.totalMarks)}
                          </p>
                          <button
                            type="button"
                            onClick={() => setActiveTab('results')}
                            className="btn-cta-hover min-h-[42px] px-5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center gap-1.5"
                          >
                            <Trophy className="w-4 h-4" />
                            পূর্ণ মেধা তালিকা ও PDF দেখুন
                          </button>
                        </div>
                      ) : (
                        <div className="rounded-xl bg-white/80 dark:bg-[#0E1715] border border-emerald-200 dark:border-emerald-800/50 p-3 text-xs text-slate-700 dark:text-slate-200 space-y-1">
                          <p className="font-bold flex items-center justify-center gap-1.5 text-amber-700 dark:text-amber-300">
                            <Lock className="w-3.5 h-3.5" />
                            নির্ধারিত সময়ের আগে স্কোর গোপন রাখা হয়েছে
                          </p>
                          <p>
                            {formatDhakaTimeLabelBn(activeExam.resultTime)} ({formatCountdownBn(activeExam.resultAtMs - nowMs)} পর) ফলাফল ও মেধা তালিকা প্রকাশিত হবে।
                          </p>
                        </div>
                      )}
                      {isExamOpenWindow && (
                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              removeLocalReceipt(ownerKey, examCycleKey);
                              setLocalReceipt(null);
                              setStudentName(userUid ? userDisplayName.trim() : '');
                              setStudentMobile('');
                              setRegError('');
                            }}
                            className="min-h-[36px] px-3.5 rounded-xl border border-slate-300 dark:border-[#2B403C] bg-white/80 dark:bg-[#0E1715] text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1C2B28]"
                          >
                            অন্য শিক্ষার্থী হিসেবে পরীক্ষা দিন
                          </button>
                        </div>
                      )}
                    </div>
                  ) : isExamOpenWindow ? (
                    <form
                      onSubmit={handleBeginLiveExam}
                      className="rounded-2xl border border-slate-200 dark:border-[#243734] bg-slate-50/80 dark:bg-[#0E1715] p-4 sm:p-5 space-y-3.5"
                    >
                      <div className="space-y-0.5">
                        <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                          পরীক্ষায় অংশ নিতে আপনার তথ্য দিন (বাধ্যতামূলক)
                        </h4>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          শুরু করার পর ঠিক {toBengaliDigits(Math.round(activeExam.durationSec / 60))} মিনিট সময় পাবেন এবং {toBengaliDigits(activeExam.totalMarks)}টি {activeDifficultyLabel} মানের MCQ সমাধান করতে হবে।
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-xs font-semibold mb-1">শিক্ষার্থীর নাম *</label>
                          <input
                            type="text"
                            required
                            maxLength={80}
                            value={studentName}
                            onChange={(e) => setStudentName(e.target.value)}
                            placeholder="আপনার পূর্ণ নাম..."
                            className={inputCls}
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold mb-1">মোবাইল নং (১১ সংখ্যা) *</label>
                          <input
                            type="tel"
                            required
                            maxLength={14}
                            value={studentMobile}
                            onChange={(e) => setStudentMobile(e.target.value)}
                            placeholder="017XXXXXXXX"
                            className={inputCls}
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold mb-1">শ্রেণি *</label>
                          <select
                            required
                            value={studentClass}
                            onChange={(e) => setStudentClass(e.target.value)}
                            className={inputCls}
                          >
                            {CLASS_LEVELS.filter((c) => c !== 'সকল শ্রেণি').map((cls) => (
                              <option key={cls} value={cls}>
                                {cls}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {regError && (
                        <p className="text-xs font-semibold text-rose-600 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/30 rounded-xl px-3 py-2">
                          {regError}
                        </p>
                      )}

                      <button
                        type="submit"
                        className="btn-cta-hover w-full min-h-[44px] px-5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-bold inline-flex items-center justify-center gap-2"
                      >
                        <Timer className="w-4 h-4" />
                        ৫ মিনিটের লাইভ পরীক্ষা শুরু করুন
                      </button>
                    </form>
                  ) : (
                    <div className="rounded-2xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/25 p-4 text-center space-y-2">
                      <p className="text-sm font-bold text-amber-900 dark:text-amber-200">
                        {isExamBeforeStart
                          ? `পরীক্ষা শুরু হবে ${formatDhakaTimeLabelBn(activeExam.startTime)}-এ।`
                          : 'এই পরীক্ষার অংশগ্রহণের নির্ধারিত সময় শেষ হয়ে গেছে।'}
                      </p>
                      {isExamClosed && (
                        <button
                          type="button"
                          onClick={() => setActiveTab('results')}
                          className="min-h-[38px] px-4 rounded-xl bg-teal-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
                        >
                          <Trophy className="w-3.5 h-3.5" />
                          ফলাফল ট্যাবে যান
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ======================= TAB 3: PUBLIC RESULT SHEET + PDF ======================= */}
          {activeTab === 'results' && (
            <div className="space-y-4">
              {/* Action Strip: Refresh + 1-Click PDF Download + HTML Download + Single Yellow রেজাল্ট আর্কাইভ Button */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => void loadPublicResults()}
                  className="min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-[#2B403C] text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  রিফ্রেশ
                </button>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={downloadingPdf || !isTargetResultReleased}
                    onClick={() => void handleDownloadResultPdf()}
                    className="btn-cta-hover min-h-[38px] px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    {downloadingPdf ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <FileDown className="w-3.5 h-3.5" />
                    )}
                    {downloadingPdf ? 'PDF তৈরি হচ্ছে...' : 'PDF ডাউনলোড'}
                  </button>
                  <button
                    type="button"
                    disabled={!isTargetResultReleased}
                    onClick={() => void handleDownloadOfflineResultHtml()}
                    className="min-h-[38px] px-3.5 rounded-xl bg-slate-900 dark:bg-slate-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    HTML ডাউনলোড
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => setShowArchiveList((v) => !v)}
                      aria-expanded={showArchiveList}
                      className={`min-h-[38px] px-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition ${
                        showArchiveList ? 'ring-2 ring-amber-700/40' : ''
                      }`}
                    >
                      <Trophy className="w-3.5 h-3.5" />
                      রেজাল্ট আর্কাইভ
                      {showArchiveList ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                </div>
              </div>

              {/* Class-wise Chronological Result Archive Panel (STRICTLY Super Admin only) */}
              {isAdmin && showArchiveList && (
                <div className="rounded-2xl border border-amber-300/80 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/20 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-bold text-slate-900 dark:text-amber-100">
                      ক্লাসভিত্তিক পরীক্ষার আর্কাইভ — তারিখের ক্রম অনুসারে (মোট {toBengaliDigits(archiveExams.length)}টি পরীক্ষা)
                    </p>
                    <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                      যেকোনো পরীক্ষায় ট্যাপ করলে ফলাফল ও PDF ডাউনলোড বাটন খুলবে
                    </span>
                  </div>

                  {archiveExamsByClass.length === 0 ? (
                    <p className="text-xs text-slate-600 dark:text-slate-400 py-2">
                      এখনো কোনো পরীক্ষার রেকর্ড আর্কাইভে পাওয়া যায়নি।
                    </p>
                  ) : (
                    <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                      {archiveExamsByClass.map((group) => (
                        <div key={group.classLevel} className="space-y-2">
                          <div className="flex items-center justify-between gap-2 border-b border-amber-300/60 dark:border-amber-800/50 pb-1">
                            <h5 className="text-xs font-extrabold text-teal-800 dark:text-teal-300">
                              {group.classLevel}
                            </h5>
                            <span className="text-[10.5px] font-semibold text-slate-600 dark:text-slate-400">
                              {toBengaliDigits(group.exams.length)}টি পরীক্ষা
                            </span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {group.exams.map((ex) => {
                              const isSelected = targetExam.id === ex.id;
                              const isConfirmingDel = confirmDeleteExamId === ex.id;
                              const released =
                                ex.resultPublished || (ex.isEnabled && nowMs >= ex.resultAtMs);
                              return (
                                <div
                                  key={ex.id}
                                  className={`rounded-xl border p-3 text-left text-xs space-y-2 transition-all ${
                                    isSelected
                                      ? 'border-teal-700 bg-teal-50 dark:bg-teal-900/50 ring-1 ring-teal-600'
                                      : 'border-slate-200 dark:border-[#223330] bg-white dark:bg-[#0E1715] hover:border-teal-500'
                                  } ${ex.isHidden ? 'opacity-75 border-dashed border-amber-400' : ''}`}
                                >
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedResultExamId(ex.id);
                                      setShowArchiveList(false);
                                      setShowAnswerKeyInResults(false);
                                    }}
                                    className="w-full text-left space-y-1"
                                  >
                                    <div className="flex items-start justify-between gap-2">
                                      <p className="font-bold text-slate-900 dark:text-white leading-snug">
                                        {ex.title}
                                      </p>
                                      <span
                                        className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold shrink-0 ${
                                          ex.isHidden
                                            ? 'bg-amber-200 text-amber-950'
                                            : released
                                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-200'
                                            : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                                        }`}
                                      >
                                        {ex.isHidden ? 'হাইড করা' : released ? 'প্রকাশিত' : 'আসন্ন'}
                                      </span>
                                    </div>
                                    <p className="text-[11px] font-semibold text-teal-700 dark:text-teal-300">
                                      তারিখ: {formatDhakaDateBn(ex.examDate)}
                                    </p>
                                    <p className="text-[11px] text-slate-600 dark:text-slate-300">
                                      বিষয়: {ex.subject} · মোট মার্ক: {toBengaliDigits(ex.totalMarks)}
                                    </p>
                                  </button>

                                  {isAdmin && (onToggleHideExam || onDeleteExam) && (
                                    <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1.5 border-t border-slate-200/70 dark:border-[#1E2E2B]">
                                      {onToggleHideExam && (
                                        <button
                                          type="button"
                                          onClick={() => void onToggleHideExam(ex.id, !ex.isHidden)}
                                          className="px-2 py-1 rounded-lg border border-amber-400/80 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 text-[10.5px] font-bold inline-flex items-center gap-1"
                                        >
                                          {ex.isHidden ? (
                                            <Eye className="w-3 h-3" />
                                          ) : (
                                            <EyeOff className="w-3 h-3" />
                                          )}
                                          {ex.isHidden ? 'দৃশ্যমান করুন' : 'হাইড'}
                                        </button>
                                      )}
                                      {onDeleteExam &&
                                        (isConfirmingDel ? (
                                          <>
                                            <button
                                              type="button"
                                              onClick={async () => {
                                                setConfirmDeleteExamId(null);
                                                await onDeleteExam(ex.id);
                                              }}
                                              className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[10.5px] font-bold"
                                            >
                                              নিশ্চিত মুছুন
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => setConfirmDeleteExamId(null)}
                                              className="px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-600 text-[10.5px] font-semibold"
                                            >
                                              বাতিল
                                            </button>
                                          </>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() => setConfirmDeleteExamId(ex.id)}
                                            className="px-2 py-1 rounded-lg border border-rose-300 dark:border-rose-800/70 text-rose-600 dark:text-rose-300 text-[10.5px] font-bold inline-flex items-center gap-1"
                                          >
                                            <Trash2 className="w-3 h-3" />
                                            ডিলিট
                                          </button>
                                        ))}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {!isTargetResultReleased ? (
                <div className="rounded-2xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/25 p-6 text-center space-y-3">
                  <div className="mx-auto w-12 h-12 rounded-2xl bg-amber-500/20 text-amber-700 dark:text-amber-300 flex items-center justify-center">
                    <Lock className="w-6 h-6" />
                  </div>
                  <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    এই পরীক্ষার ফলাফল প্রকাশের সময় এখনো হয়নি
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    ঘোষিত সময়: <strong>{formatDhakaDateBn(targetExam.examDate)}</strong> ·{' '}
                    <strong>{formatDhakaTimeLabelBn(targetExam.resultTime)}</strong>
                  </p>
                  {targetExam.isEnabled && targetExam.resultAtMs > nowMs && (
                    <p className="text-sm font-extrabold text-teal-700 dark:text-teal-300 tabular-nums">
                      বাকি সময়: {formatCountdownBn(targetExam.resultAtMs - nowMs)}
                    </p>
                  )}
                  {isAdmin && targetExam.isEnabled && (targetExam.isAutoScheduled ? onPublishAutoExamNow : onPublishResultsNow) && (
                    <button
                      type="button"
                      disabled={publishingNow}
                      onClick={async () => {
                        setPublishingNow(true);
                        try {
                          if (targetExam.isAutoScheduled && onPublishAutoExamNow) {
                            await onPublishAutoExamNow(targetExam.dateKey || targetExam.examDate);
                          } else if (onPublishResultsNow) {
                            await onPublishResultsNow(targetExam);
                          }
                        } finally {
                          setPublishingNow(false);
                        }
                      }}
                      className="min-h-[40px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      {publishingNow ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trophy className="w-4 h-4" />}
                      এখনই ফলাফল প্রকাশ করুন (সুপার এডমিন)
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-4">

                  {/* Merit List Sheet */}
                  <div className="rounded-2xl border border-slate-200 dark:border-[#243734] bg-white dark:bg-[#0E1715] p-4 sm:p-5 space-y-4">
                    <div className="border-b border-slate-200 dark:border-[#223330] pb-3 text-center space-y-1">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-teal-700 dark:text-teal-300">
                        {APP_BRAND_NAME} · চূড়ান্ত ফলাফল ও মেধা তালিকা
                      </p>
                      <h3 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                        {targetExam.title}
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        শ্রেণি: {targetExam.classLevel} · বিষয়: {targetExam.subject} · তারিখ:{' '}
                        {formatDhakaDateBn(targetExam.examDate)} · মোট মার্ক: {toBengaliDigits(targetExam.totalMarks)}
                      </p>
                    </div>

                    {/* Per-Exam Independent Mini Dashboard KPIs */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <div className="rounded-xl border border-slate-200 dark:border-[#223330] bg-slate-50/80 dark:bg-[#131E1C] p-2.5 text-center">
                        <p className="text-base sm:text-lg font-extrabold text-teal-700 dark:text-teal-300 tabular-nums">
                          {toBengaliDigits(targetExamStats.count)}
                        </p>
                        <p className="text-[10.5px] text-slate-500 dark:text-slate-400">মোট পরীক্ষার্থী</p>
                      </div>
                      <div className="rounded-xl border border-slate-200 dark:border-[#223330] bg-slate-50/80 dark:bg-[#131E1C] p-2.5 text-center">
                        <p className="text-base sm:text-lg font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums">
                          {toBengaliDigits(targetExamStats.topScore)} / {toBengaliDigits(targetExam.totalMarks)}
                        </p>
                        <p className="text-[10.5px] text-slate-500 dark:text-slate-400">সর্বোচ্চ নম্বর</p>
                      </div>
                      <div className="rounded-xl border border-slate-200 dark:border-[#223330] bg-slate-50/80 dark:bg-[#131E1C] p-2.5 text-center">
                        <p className="text-base sm:text-lg font-extrabold text-indigo-700 dark:text-indigo-300 tabular-nums">
                          {toBengaliDigits(targetExamStats.avgScore.toFixed(1))}
                        </p>
                        <p className="text-[10.5px] text-slate-500 dark:text-slate-400">গড় নম্বর</p>
                      </div>
                      <div className="rounded-xl border border-slate-200 dark:border-[#223330] bg-slate-50/80 dark:bg-[#131E1C] p-2.5 text-center">
                        <p className="text-base sm:text-lg font-extrabold text-amber-600 dark:text-amber-300 tabular-nums">
                          {toBengaliDigits(targetExamStats.passRate)}%
                        </p>
                        <p className="text-[10.5px] text-slate-500 dark:text-slate-400">উত্তীর্ণের হার (৪০%+)</p>
                      </div>
                    </div>

                    {targetLocalReceipt && (
                      <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800/50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span>
                          আপনার স্কোর ({targetLocalReceipt.studentName}):{' '}
                          <strong className="text-emerald-800 dark:text-emerald-200">
                            {toBengaliDigits(targetLocalReceipt.score)} / {toBengaliDigits(targetLocalReceipt.totalMarks)}
                          </strong>
                        </span>
                        <span className="tabular-nums text-slate-600 dark:text-slate-300">
                          ব্যয়িত সময়: {toBengaliDigits(targetLocalReceipt.durationSec)} সেকেন্ড
                        </span>
                      </div>
                    )}

                    {loadingResults ? (
                      <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        মেধা তালিকা লোড হচ্ছে...
                      </div>
                    ) : resultsError ? (
                      <p className="text-xs text-center text-rose-600 py-6">{resultsError}</p>
                    ) : publicResults.length === 0 ? (
                      <p className="text-xs text-center text-slate-500 py-6">
                        এখনো কোনো শিক্ষার্থীর ফলাফল জমা পড়েনি।
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs border-collapse">
                          <thead>
                            <tr className="bg-slate-100 dark:bg-[#172623] text-slate-700 dark:text-slate-200">
                              <th className="p-2.5 text-left rounded-l-lg">মেধাক্রম</th>
                              <th className="p-2.5 text-left">শিক্ষার্থীর নাম</th>
                              <th className="p-2.5 text-left">শ্রেণি</th>
                              <th className="p-2.5 text-right">নম্বর</th>
                              <th className="p-2.5 text-right rounded-r-lg">সময়</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-[#1E2E2B]">
                            {publicResults.map((row, idx) => (
                              <tr
                                key={row.id}
                                className={
                                  idx < 3
                                    ? 'bg-amber-50/45 dark:bg-amber-950/15 font-semibold'
                                    : ''
                                }
                              >
                                <td className="p-2.5 tabular-nums font-bold">
                                  {idx === 0 ? '🥇 ১ম' : idx === 1 ? '🥈 ২য়' : idx === 2 ? '🥉 ৩য়' : `${toBengaliDigits(idx + 1)}`}
                                </td>
                                <td className="p-2.5 text-slate-900 dark:text-slate-100">{row.studentName}</td>
                                <td className="p-2.5 text-slate-600 dark:text-slate-300">{row.studentClass}</td>
                                <td className="p-2.5 text-right tabular-nums font-extrabold text-teal-800 dark:text-teal-300">
                                  {toBengaliDigits(row.score)} / {toBengaliDigits(row.totalMarks)}
                                </td>
                                <td className="p-2.5 text-right tabular-nums text-slate-500">
                                  {toBengaliDigits(row.durationSec)} সে.
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* Answer Key & Explanations (Strictly scoped to selected targetExam) */}
                  {(() => {
                    const keyQuestions =
                      targetExam.isAutoScheduled && autoResultAnswerKey.length > 0
                        ? autoResultAnswerKey
                        : targetExam.questions;
                    if (keyQuestions.length === 0) return null;
                    return (
                      <div className="space-y-2">
                        <button
                          type="button"
                          onClick={() => setShowAnswerKeyInResults((v) => !v)}
                          className="w-full min-h-[40px] px-4 rounded-xl border border-slate-200 dark:border-[#243734] text-xs font-bold flex items-center justify-between"
                        >
                          <span>সঠিক উত্তর ও ব্যাখ্যাসমূহ ({toBengaliDigits(keyQuestions.length)}টি প্রশ্ন)</span>
                          <span>{showAnswerKeyInResults ? 'লুকান ▲' : 'দেখুন ▼'}</span>
                        </button>
                        {showAnswerKeyInResults && (
                          <div className="space-y-2.5">
                            {keyQuestions.map((q, idx) => (
                              <div
                                key={q.id || idx}
                                className="rounded-xl border border-slate-200 dark:border-[#243734] p-3 text-xs space-y-1.5"
                              >
                                <p className="font-bold text-slate-900 dark:text-white">
                                  {toBengaliDigits(idx + 1)}. {q.question}
                                </p>
                                <p className="text-emerald-700 dark:text-emerald-300 font-bold">
                                  সঠিক উত্তর: ({OPTION_LABELS[q.correctIndex]}) {q.options[q.correctIndex]}
                                </p>
                                {q.explanation && (
                                  <p className="text-slate-600 dark:text-slate-300">{q.explanation}</p>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>
          )}

          {/* ======================= TAB 4: PERSONAL LEARNING DASHBOARD ======================= */}
          {activeTab === 'dashboard' && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-2xl bg-slate-50 dark:bg-[#0E1715] border border-slate-200 dark:border-[#223330] p-3.5 text-center">
                  <p className="text-xl font-extrabold text-teal-700 dark:text-teal-300 tabular-nums">
                    {toBengaliDigits(progress.totalAttempts)}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    মোট পরীক্ষা দিয়েছেন
                  </p>
                </div>
                <div className="rounded-2xl bg-slate-50 dark:bg-[#0E1715] border border-slate-200 dark:border-[#223330] p-3.5 text-center">
                  <p className="text-xl font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums">
                    {toBengaliDigits(progress.totalScore)}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    মোট প্রাপ্ত নম্বর
                  </p>
                </div>
                <div className="rounded-2xl bg-slate-50 dark:bg-[#0E1715] border border-slate-200 dark:border-[#223330] p-3.5 text-center">
                  <p className="text-xl font-extrabold text-indigo-700 dark:text-indigo-300 tabular-nums">
                    {toBengaliDigits(avgAccuracy)}%
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    শেখার অগ্রগতি
                  </p>
                </div>
                <div className="rounded-2xl bg-slate-50 dark:bg-[#0E1715] border border-slate-200 dark:border-[#223330] p-3.5 text-center">
                  <p className="text-xl font-extrabold text-amber-600 dark:text-amber-300 tabular-nums inline-flex items-center justify-center gap-1">
                    <Flame className="w-4 h-4" />
                    {hasProAccess ? toBengaliDigits(progress.streakDays) : '—'}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    দৈনিক স্ট্রিক {hasProAccess ? '(দিন)' : '(প্রো)'}
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  বিষয়ভিত্তিক শেখার অগ্রগতি
                </h3>
                {subjectMastery.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 rounded-xl bg-slate-50 dark:bg-[#0E1715] border border-slate-200 dark:border-[#223330] p-4">
                    এখনো কোনো কুইজ দেননি। “কুইজ” শেষ করলে এখানে বিষয়ভিত্তিক অগ্রগতি দেখা যাবে।
                  </p>
                ) : (
                  <div className="space-y-2 rounded-2xl bg-slate-50 dark:bg-[#0E1715] border border-slate-200 dark:border-[#223330] p-4">
                    {subjectMastery.slice(0, 6).map((row) => (
                      <div key={row.subject} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-700 dark:text-slate-200">
                            {row.subject}
                          </span>
                          <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                            {toBengaliDigits(row.correct)}/{toBengaliDigits(row.total)} ({toBengaliDigits(row.pct)}%)
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-200 dark:bg-[#1E2E2B] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-teal-600 to-emerald-500"
                            style={{ width: `${Math.min(100, row.pct)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    সাম্প্রতিক ফলাফল ও দৈনিক রেকর্ড
                    {!hasProAccess && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 text-[10px] font-bold inline-flex items-center gap-1">
                        <Crown className="w-3 h-3" /> প্রো
                      </span>
                    )}
                  </h3>
                  {!hasProAccess && progress.attempts.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenPayment();
                      }}
                      className="text-[11px] font-bold text-amber-700 dark:text-amber-300 hover:underline"
                    >
                      পূর্ণ রেকর্ড খুলুন →
                    </button>
                  )}
                </div>
                {progress.attempts.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 rounded-xl bg-slate-50 dark:bg-[#0E1715] border border-slate-200 dark:border-[#223330] p-4">
                    এখনো কোনো ফলাফল জমা হয়নি। আজকের কুইজে অংশ নিন!
                  </p>
                ) : (
                  <div className="space-y-2">
                    {(hasProAccess ? progress.attempts.slice(0, 15) : progress.attempts.slice(0, 1)).map(
                      (att) => (
                        <div
                          key={att.id}
                          className="rounded-xl border border-slate-200 dark:border-[#223330] bg-white dark:bg-[#131E1C] px-3.5 py-2.5 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                              {formatDateBn(att.completedAtIso, att.dateKey)}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                              নির্ভুলতা {toBengaliDigits(att.accuracy)}%
                            </p>
                          </div>
                          <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 text-xs font-extrabold tabular-nums shrink-0">
                            {toBengaliDigits(att.score)} / {toBengaliDigits(att.total)}
                          </span>
                        </div>
                      )
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-2.5">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  সংরক্ষিত প্রশ্ন ({toBengaliDigits(progress.savedQuestions.length)})
                </h3>
                {progress.savedQuestions.length === 0 ? (
                  <SmartEmptyState
                    icon={<Bookmark className="w-6 h-6" />}
                    title="কোনো প্রশ্ন সংরক্ষিত নেই"
                    description="কুইজ দেওয়ার সময় যেকোনো প্রশ্নের “প্রশ্ন সংরক্ষণ” বাটনে চাপ দিলে সেটি পরে রিভিশনের জন্য এখানে জমা থাকবে।"
                    actionLabel="আজকের কুইজ শুরু করুন"
                    onAction={() => setActiveTab('quiz')}
                  />
                ) : (
                  <div className="space-y-2">
                    {progress.savedQuestions.map((sq) => {
                      const open = expandedSavedId === sq.questionId;
                      return (
                        <div
                          key={sq.questionId}
                          className="rounded-2xl border border-slate-200 dark:border-[#223330] bg-white dark:bg-[#131E1C] p-3.5 space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => setExpandedSavedId(open ? null : sq.questionId)}
                              className="text-left flex-1 min-w-0 space-y-1"
                            >
                              <div className="flex items-center gap-1.5 flex-wrap text-[10.5px] font-semibold">
                                <span className="px-2 py-0.5 rounded-md bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-200">
                                  {sq.subject}
                                </span>
                                <span className="text-slate-500 dark:text-slate-400">
                                  {sq.classLevel}
                                </span>
                              </div>
                              <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-snug">
                                {sq.question}
                              </p>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveSaved(sq.questionId)}
                              aria-label="সংরক্ষিত প্রশ্ন মুছুন"
                              className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 shrink-0"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                          {open && (
                            <div className="rounded-xl bg-emerald-50/80 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800/60 p-2.5 text-xs text-emerald-900 dark:text-emerald-200 space-y-1">
                              <p className="font-bold">
                                সঠিক উত্তর: ({OPTION_LABELS[sq.correctIndex]}) {sq.options[sq.correctIndex]}
                              </p>
                              <p className="opacity-90">{sq.explanation}</p>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ======================= TAB 5: SUPER ADMIN EXAM CONTROLLER ======================= */}
          {activeTab === 'exam_admin' && isAdmin && (
            <div className="space-y-5">
              {/* Daily 10:00 PM Automatic Exam Control Card */}
              {autoExamAdminOverview && (
                <div className="rounded-2xl border border-cyan-300/80 dark:border-cyan-800/60 bg-gradient-to-br from-cyan-50/80 via-white to-teal-50/60 dark:from-cyan-950/35 dark:via-[#0F1817] dark:to-teal-950/25 p-4 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-cyan-700 text-white text-[10px] font-bold">
                          <Bell className="w-3 h-3" />
                          অটো দৈনিক পরীক্ষা (রাত {toBengaliDigits(autoExamAdminOverview.settings.startTime)})
                        </span>
                        {autoExamAdminOverview.isPreExamNoticeWindow && !autoExamAdminOverview.todayExam.isCancelled && (
                          <span className="px-2 py-0.5 rounded-lg bg-amber-400 text-slate-950 text-[10px] font-extrabold">
                            ৩০ মি. প্রাক-নোটিশ সক্রিয়
                          </span>
                        )}
                        {autoExamAdminOverview.todayExam.isCancelled && (
                          <span className="px-2 py-0.5 rounded-lg bg-rose-600 text-white text-[10px] font-bold">
                            আজ বাতিল করা হয়েছে
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-bold text-slate-900 dark:text-white">
                        আজকের ({formatDhakaDateBn(autoExamAdminOverview.todayDateKey)}) নির্বাচিত শ্রেণি:{' '}
                        <span className="text-teal-700 dark:text-teal-300">
                          {autoExamAdminOverview.todayExam.classLevel}
                        </span>{' '}
                        · মান: {autoExamAdminOverview.todayExam.difficultyLabel || 'মাঝারি কঠিন'}
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300">
                        {autoExamAdminOverview.todayExam.subject} · প্রশ্ন:{' '}
                        {toBengaliDigits(autoExamAdminOverview.todayExam.questions.length)}টি · ৭ দিনে পুনরাবৃত্তি ব্লক:{' '}
                        {toBengaliDigits(autoExamAdminOverview.active7DayUniqueQuestionsCount)}টি প্রশ্ন
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                        {autoExamAdminOverview.settings.enabled ? 'অটো চালু' : 'অটো বন্ধ'}
                      </span>
                      <button
                        type="button"
                        role="switch"
                        disabled={autoBusy || !onUpdateAutoSettings}
                        aria-checked={autoExamAdminOverview.settings.enabled}
                        onClick={async () => {
                          if (!onUpdateAutoSettings) return;
                          setAutoBusy(true);
                          try {
                            await onUpdateAutoSettings({ enabled: !autoExamAdminOverview.settings.enabled });
                          } catch (err) {
                            onNotify(err instanceof Error ? err.message : 'পরিবর্তন ব্যর্থ হয়েছে।');
                          } finally {
                            setAutoBusy(false);
                          }
                        }}
                        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${
                          autoExamAdminOverview.settings.enabled ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-700'
                        }`}
                      >
                        <span
                          className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white transition-transform ${
                            autoExamAdminOverview.settings.enabled ? 'translate-x-5.5' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setAdminDraft(autoExamAdminOverview.todayExam);
                        setAdminDirty(true);
                        setAdminSubExamId(autoExamAdminOverview.todayExam.id);
                        onNotify('আজকের অটো পরীক্ষাটি নিচের এডিটরে লোড করা হয়েছে।');
                      }}
                      className="min-h-[34px] px-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-bold"
                    >
                      আজকের পরীক্ষা এডিট করুন
                    </button>
                    <button
                      type="button"
                      disabled={autoBusy || !onRegenerateAutoExam}
                      onClick={async () => {
                        if (!onRegenerateAutoExam) return;
                        setAutoBusy(true);
                        try {
                          await onRegenerateAutoExam(autoExamAdminOverview.todayDateKey);
                        } catch (err) {
                          onNotify(err instanceof Error ? err.message : 'প্রশ্ন পুনর্গঠন ব্যর্থ হয়েছে।');
                        } finally {
                          setAutoBusy(false);
                        }
                      }}
                      className="min-h-[34px] px-3 rounded-xl border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#13201E] text-[11px] font-bold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${autoBusy ? 'animate-spin' : ''}`} />
                      নতুন প্রশ্ন বানান (৭ দিন বাদে)
                    </button>
                    <button
                      type="button"
                      disabled={autoBusy || !onOverrideAutoExam}
                      onClick={async () => {
                        if (!onOverrideAutoExam) return;
                        setAutoBusy(true);
                        try {
                          await onOverrideAutoExam({
                            dateKey: autoExamAdminOverview.todayDateKey,
                            isCancelled: !autoExamAdminOverview.todayExam.isCancelled,
                          });
                        } catch (err) {
                          onNotify(err instanceof Error ? err.message : 'আপডেট ব্যর্থ হয়েছে।');
                        } finally {
                          setAutoBusy(false);
                        }
                      }}
                      className={`min-h-[34px] px-3 rounded-xl text-[11px] font-bold inline-flex items-center gap-1.5 disabled:opacity-50 ${
                        autoExamAdminOverview.todayExam.isCancelled
                          ? 'bg-emerald-600 text-white'
                          : 'border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                      }`}
                    >
                      <Ban className="w-3.5 h-3.5" />
                      {autoExamAdminOverview.todayExam.isCancelled
                        ? 'আজকের পরীক্ষা পুনরায় চালু করুন'
                        : 'আজকের পরীক্ষা বাতিল করুন'}
                    </button>
                    {onPublishAutoExamNow && !autoExamAdminOverview.todayExam.resultPublished && (
                      <button
                        type="button"
                        disabled={autoBusy}
                        onClick={async () => {
                          setAutoBusy(true);
                          try {
                            await onPublishAutoExamNow(autoExamAdminOverview.todayDateKey);
                          } catch (err) {
                            onNotify(err instanceof Error ? err.message : 'ফলাফল প্রকাশ ব্যর্থ হয়েছে।');
                          } finally {
                            setAutoBusy(false);
                          }
                        }}
                        className="min-h-[34px] px-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-[11px] font-bold disabled:opacity-50"
                      >
                        ফলাফল এখনই প্রকাশ
                      </button>
                    )}
                    {autoNotifState !== 'unsupported' && autoNotifState !== 'granted' && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const perm = await Notification.requestPermission();
                            setAutoNotifState(perm);
                            if (perm === 'granted') {
                              onNotify('রাত ৯:৩০টার প্রাক-পরীক্ষা ব্রাউজার নোটিফিকেশন চালু হয়েছে!');
                            }
                          } catch {
                            onNotify('এই ব্রাউজারে নোটিফিকেশন অনুমতি নেওয়া যায়নি।');
                          }
                        }}
                        className="min-h-[34px] px-3 rounded-xl border border-amber-300 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/30 text-[11px] font-bold text-amber-800 dark:text-amber-200 inline-flex items-center gap-1"
                      >
                        <Bell className="w-3.5 h-3.5" />
                        নোটিফিকেশন চালু
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Create New Exam vs Edit Existing Exam Switcher */}
              <div className="rounded-2xl border border-teal-200 dark:border-teal-800/60 bg-teal-50/70 dark:bg-teal-950/25 p-3.5 flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
                  <label className="text-xs font-bold text-slate-800 dark:text-teal-100 shrink-0">
                    সম্পাদনার পরীক্ষা:
                  </label>
                  <select
                    value={adminDraft.id}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === 'new') {
                        setAdminDraft({ ...buildDefaultLiveExamConfig(), id: 'new' });
                        setAdminDirty(true);
                      } else {
                        const found = archiveExams.find((ex) => ex.id === val);
                        if (found) {
                          setAdminDraft(found);
                          setAdminDirty(true);
                          setAdminSubExamId(found.id);
                        }
                      }
                      setCandidatePool([]);
                      setSelectedCandidateIds([]);
                    }}
                    className="min-h-[36px] rounded-xl border border-teal-300 dark:border-teal-700 bg-white dark:bg-[#0F1817] px-2.5 text-xs font-semibold max-w-full"
                  >
                    <option value="new">+ নতুন পরীক্ষা তৈরি করুন (আলাদা আর্কাইভ)</option>
                    {archiveExams.map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        {ex.examDate} · {ex.subject} · {ex.title} {ex.isHidden ? '(হাইড)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAdminDraft({ ...buildDefaultLiveExamConfig(), id: 'new' });
                    setAdminDirty(true);
                    setCandidatePool([]);
                    setSelectedCandidateIds([]);
                    onNotify('নতুন পরীক্ষার ফর্ম প্রস্তুত! সংরক্ষণ করলে আলাদাভাবে আর্কাইভে জমা হবে।');
                  }}
                  className="min-h-[36px] px-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  নতুন পরীক্ষা
                </button>
              </div>

              <form onSubmit={handleAdminSaveExamConfig} className="space-y-4">
                {/* Master Enable/Disable Toggle */}
                <div className="rounded-2xl border border-amber-300 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/25 p-4 flex items-center justify-between gap-4">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-amber-100">
                      অনলাইন ক্লাসভিত্তিক পরীক্ষা চালু / বন্ধ
                    </h4>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      {adminDraft.isEnabled
                        ? 'বর্তমানে চালু — নির্ধারিত সময়ে শিক্ষার্থীরা অংশ নিতে পারবে।'
                        : 'বর্তমানে বন্ধ — শিক্ষার্থীরা পরীক্ষা দিতে পারবে না।'}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={adminDraft.isEnabled}
                    onClick={() => {
                      setAdminDirty(true);
                      setAdminDraft((p) => ({ ...p, isEnabled: !p.isEnabled }));
                    }}
                    className={`relative inline-flex h-7 w-13 shrink-0 items-center rounded-full transition-colors ${
                      adminDraft.isEnabled ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                        adminDraft.isEnabled ? 'translate-x-7' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                {/* Metadata & Schedule */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold mb-1">পরীক্ষার শিরোনাম *</label>
                    <input
                      type="text"
                      required
                      maxLength={180}
                      value={adminDraft.title}
                      onChange={(e) => {
                        setAdminDirty(true);
                        setAdminDraft({ ...adminDraft, title: e.target.value });
                      }}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">মাধ্যম (Medium) *</label>
                    <select
                      value={adminDraft.medium || 'bn'}
                      onChange={(e) => {
                        setAdminDirty(true);
                        setAdminDraft({ ...adminDraft, medium: e.target.value as ExamMedium });
                      }}
                      className={inputCls}
                    >
                      <option value="bn">বাংলা মাধ্যম</option>
                      <option value="en">ইংরেজি মাধ্যম (English Version)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">প্রশ্নের কঠিনতা (Difficulty) *</label>
                    <select
                      value={adminDraft.difficulty || 'very_hard'}
                      onChange={(e) => {
                        setAdminDirty(true);
                        setAdminDraft({ ...adminDraft, difficulty: e.target.value as ExamDifficulty });
                      }}
                      className={inputCls}
                    >
                      <option value="easy">সহজ (Easy)</option>
                      <option value="medium">মধ্যম (Medium)</option>
                      <option value="hard">কঠিন (Hard)</option>
                      <option value="very_hard">খুব কঠিন (Very Hard)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">শ্রেণি *</label>
                    <select
                      value={adminDraft.classLevel}
                      onChange={(e) => {
                        setAdminDirty(true);
                        setAdminDraft({ ...adminDraft, classLevel: e.target.value });
                      }}
                      className={inputCls}
                    >
                      {CLASS_LEVELS.filter((c) => c !== 'সকল শ্রেণি').map((cls) => (
                        <option key={cls} value={cls}>
                          {cls}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">বিষয় *</label>
                    <input
                      type="text"
                      required
                      maxLength={100}
                      value={adminDraft.subject}
                      onChange={(e) => {
                        setAdminDirty(true);
                        setAdminDraft({ ...adminDraft, subject: e.target.value });
                      }}
                      placeholder="যেমন: গণিত, পদার্থবিজ্ঞান, ইংরেজি"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">অধ্যায় / টপিক (ঐচ্ছিক)</label>
                    <input
                      type="text"
                      maxLength={160}
                      value={adminDraft.topic || ''}
                      onChange={(e) => {
                        setAdminDirty(true);
                        setAdminDraft({ ...adminDraft, topic: e.target.value });
                      }}
                      placeholder="যেমন: ত্রিকোণমিতি, ভেক্টর..."
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">তারিখ (YYYY-MM-DD) *</label>
                    <input
                      type="date"
                      required
                      value={adminDraft.examDate}
                      onChange={(e) => {
                        setAdminDirty(true);
                        setAdminDraft({ ...adminDraft, examDate: e.target.value });
                      }}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">শুরুর সময় *</label>
                    <input
                      type="time"
                      required
                      value={adminDraft.startTime}
                      onChange={(e) => {
                        setAdminDirty(true);
                        setAdminDraft({ ...adminDraft, startTime: e.target.value });
                      }}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">শেষ সময় *</label>
                    <input
                      type="time"
                      required
                      value={adminDraft.endTime}
                      onChange={(e) => {
                        setAdminDirty(true);
                        setAdminDraft({ ...adminDraft, endTime: e.target.value });
                      }}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">ফলাফল প্রকাশের সময় *</label>
                    <input
                      type="time"
                      required
                      value={adminDraft.resultTime}
                      onChange={(e) => {
                        setAdminDirty(true);
                        setAdminDraft({ ...adminDraft, resultTime: e.target.value });
                      }}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">পরীক্ষার সময়সীমা (মিনিট)</label>
                    <input
                      type="number"
                      min={1}
                      max={120}
                      value={Math.round((adminDraft.durationSec || 300) / 60)}
                      onChange={(e) => {
                        setAdminDirty(true);
                        const mins = Math.max(1, Math.min(120, Number(e.target.value) || 5));
                        setAdminDraft({ ...adminDraft, durationSec: mins * 60 });
                      }}
                      className={inputCls}
                    />
                  </div>
                </div>

                {/* Online AI Fetch (40+ Pool -> Pick 20) + Manual Question Controls */}
                <div className="rounded-2xl border border-teal-200 dark:border-teal-800/60 bg-teal-50/60 dark:bg-teal-950/20 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-teal-100">
                        প্রশ্ন ব্যবস্থাপনা ({toBengaliDigits(adminDraft.questions.length)} / ২০টি প্রশ্ন)
                      </h4>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300">
                        মাধ্যম, শ্রেণি, বিষয় ও কঠিনতা সেট করে অনলাইন থেকে অন্তত ৪০টি MCQ সংগ্রহ করুন ও যাচাই করে সেরা ২০টি বাছাই করুন।
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {onGenerateExamQuestions && (
                        <button
                          type="button"
                          disabled={generatingAi}
                          onClick={() => void handleAdminGenerateOnlineQuestions()}
                          className="btn-cta-hover min-h-[38px] px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5"
                        >
                          {generatingAi ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="w-3.5 h-3.5" />
                          )}
                          {generatingAi ? '৪০+ প্রশ্ন সংগ্রহ হচ্ছে...' : 'অনলাইন থেকে ৪০+ প্রশ্ন সংগ্রহ করুন'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setAdminDirty(true);
                          const newIdx = adminDraft.questions.length;
                          setAdminDraft((prev) => ({
                            ...prev,
                            questionSource: 'manual',
                            questions: [
                              ...prev.questions,
                              {
                                id: `mq_${Date.now()}`,
                                question: '',
                                options: ['', '', '', ''],
                                correctIndex: 0,
                                explanation: '',
                              },
                            ],
                          }));
                          setEditingQuestionIdx(newIdx);
                        }}
                        className="min-h-[38px] px-3 rounded-xl border border-teal-600 text-teal-800 dark:text-teal-200 text-xs font-bold inline-flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        নিজে প্রশ্ন যোগ
                      </button>
                    </div>
                  </div>

                  {/* 40+ Candidate Selection Pool (Admin picks 20 verified questions) */}
                  {candidatePool.length > 0 && (
                    <div className="rounded-2xl border-2 border-amber-400/70 bg-white dark:bg-[#0E1715] p-3.5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-xs sm:text-sm font-extrabold text-amber-800 dark:text-amber-300">
                            সংগৃহীত {toBengaliDigits(candidatePool.length)}টি প্রশ্ন থেকে যাচাই করে ২০টি বাছাই করুন
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            নির্বাচিত: <strong className="text-teal-700 dark:text-teal-300">{toBengaliDigits(selectedCandidateIds.length)} / ২০টি</strong>
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={handleSelectFirst20Candidates}
                            className="min-h-[32px] px-2.5 rounded-lg bg-slate-100 dark:bg-[#1C2B28] text-[11px] font-bold hover:bg-slate-200"
                          >
                            প্রথম ২০টি
                          </button>
                          <button
                            type="button"
                            onClick={handleSelectRandom20Candidates}
                            className="min-h-[32px] px-2.5 rounded-lg bg-slate-100 dark:bg-[#1C2B28] text-[11px] font-bold inline-flex items-center gap-1 hover:bg-slate-200"
                          >
                            <Shuffle className="w-3 h-3" />
                            র‍্যান্ডম ২০টি
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedCandidateIds([])}
                            className="min-h-[32px] px-2.5 rounded-lg text-[11px] font-bold text-rose-600 hover:bg-rose-50"
                          >
                            মুছুন
                          </button>
                          <button
                            type="button"
                            onClick={() => setCandidatePool([])}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
                            aria-label="পুল বন্ধ করুন"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                        {candidatePool.map((cq, cIdx) => {
                          const checked = selectedCandidateIds.includes(cq.id);
                          return (
                            <label
                              key={cq.id}
                              className={`block rounded-xl border p-2.5 text-xs cursor-pointer transition-colors ${
                                checked
                                  ? 'border-teal-600 bg-teal-50/70 dark:bg-teal-950/35'
                                  : 'border-slate-200 dark:border-[#223330] hover:border-teal-400'
                              }`}
                            >
                              <div className="flex items-start gap-2">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => handleToggleCandidateQuestion(cq.id)}
                                  className="mt-0.5 h-4 w-4 accent-teal-700 shrink-0"
                                />
                                <div className="min-w-0 flex-1 space-y-1">
                                  <p className="font-bold text-slate-900 dark:text-white leading-snug">
                                    {toBengaliDigits(cIdx + 1)}. {cq.question}
                                  </p>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[11px]">
                                    {cq.options.map((opt, oIdx) => (
                                      <span
                                        key={oIdx}
                                        className={
                                          cq.correctIndex === oIdx
                                            ? 'font-bold text-emerald-700 dark:text-emerald-300'
                                            : 'text-slate-600 dark:text-slate-300'
                                        }
                                      >
                                        ({OPTION_LABELS[oIdx]}) {opt}
                                        {cq.correctIndex === oIdx ? ' ✓' : ''}
                                      </span>
                                    ))}
                                  </div>
                                  {cq.explanation && (
                                    <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
                                      ব্যাখ্যা: {cq.explanation}
                                    </p>
                                  )}
                                </div>
                              </div>
                            </label>
                          );
                        })}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          {selectedCandidateIds.length === 20
                            ? 'ঠিক ২০টি প্রশ্ন নির্বাচন সম্পন্ন!'
                            : 'আরও প্রশ্ন নির্বাচন করুন অথবা ২০টি পূর্ণ হলে সেটে যোগ করুন।'}
                        </span>
                        <button
                          type="button"
                          disabled={selectedCandidateIds.length === 0}
                          onClick={handleApplySelectedCandidatesToExam}
                          className="btn-cta-hover min-h-[38px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          নির্বাচিত {toBengaliDigits(selectedCandidateIds.length)}টি প্রশ্ন পরীক্ষার সেটে যোগ করুন
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Question List / Editor */}
                  {adminDraft.questions.length > 0 && (
                    <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                      {adminDraft.questions.map((q, idx) => {
                        const isEditing = editingQuestionIdx === idx;
                        return (
                          <div
                            key={q.id || idx}
                            className="rounded-xl bg-white dark:bg-[#0E1715] border border-slate-200 dark:border-[#223330] p-3 text-xs space-y-2"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => setEditingQuestionIdx(isEditing ? null : idx)}
                                className="text-left flex-1 font-bold text-slate-900 dark:text-white"
                              >
                                {toBengaliDigits(idx + 1)}. {q.question || '(প্রশ্ন লিখুন...)'}
                              </button>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => setEditingQuestionIdx(isEditing ? null : idx)}
                                  className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-[#1C2B28] text-[10px] font-bold"
                                >
                                  {isEditing ? 'সম্পন্ন' : 'এডিট'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAdminDirty(true);
                                    setAdminDraft((prev) => ({
                                      ...prev,
                                      questions: prev.questions.filter((_, i) => i !== idx),
                                    }));
                                  }}
                                  className="p-1 text-rose-500"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            {isEditing && (
                              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-[#1E2E2B]">
                                <input
                                  type="text"
                                  value={q.question}
                                  placeholder="প্রশ্ন লিখুন..."
                                  onChange={(e) => {
                                    setAdminDirty(true);
                                    const val = e.target.value;
                                    setAdminDraft((prev) => ({
                                      ...prev,
                                      questions: prev.questions.map((item, i) =>
                                        i === idx ? { ...item, question: val } : item
                                      ),
                                    }));
                                  }}
                                  className={inputCls}
                                />
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  {q.options.map((opt, oIdx) => (
                                    <div key={oIdx} className="flex items-center gap-1.5">
                                      <input
                                        type="radio"
                                        name={`correct_${idx}`}
                                        checked={q.correctIndex === oIdx}
                                        onChange={() => {
                                          setAdminDirty(true);
                                          setAdminDraft((prev) => ({
                                            ...prev,
                                            questions: prev.questions.map((item, i) =>
                                              i === idx
                                                ? { ...item, correctIndex: oIdx as 0 | 1 | 2 | 3 }
                                                : item
                                            ),
                                          }));
                                        }}
                                      />
                                      <input
                                        type="text"
                                        value={opt}
                                        placeholder={`অপশন ${OPTION_LABELS[oIdx]}`}
                                        onChange={(e) => {
                                          setAdminDirty(true);
                                          const val = e.target.value;
                                          setAdminDraft((prev) => ({
                                            ...prev,
                                            questions: prev.questions.map((item, i) => {
                                              if (i !== idx) return item;
                                              const nextOpts = [...item.options] as [string, string, string, string];
                                              nextOpts[oIdx] = val;
                                              return { ...item, options: nextOpts };
                                            }),
                                          }));
                                        }}
                                        className={inputCls}
                                      />
                                    </div>
                                  ))}
                                </div>
                                <input
                                  type="text"
                                  value={q.explanation}
                                  placeholder="সংক্ষিপ্ত ব্যাখ্যা..."
                                  onChange={(e) => {
                                    setAdminDirty(true);
                                    const val = e.target.value;
                                    setAdminDraft((prev) => ({
                                      ...prev,
                                      questions: prev.questions.map((item, i) =>
                                        i === idx ? { ...item, explanation: val } : item
                                      ),
                                    }));
                                  }}
                                  className={inputCls}
                                />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Save & Early Release Action Buttons */}
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="submit"
                    disabled={savingAdminExam}
                    className="btn-cta-hover min-h-[42px] px-5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    {savingAdminExam ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    {savingAdminExam ? 'সংরক্ষণ হচ্ছে...' : 'পরীক্ষা কনফিগারেশন সেভ ও প্রকাশ করুন'}
                  </button>
                  {(adminDraft.isAutoScheduled ? onPublishAutoExamNow : onPublishResultsNow) && (
                    <button
                      type="button"
                      disabled={publishingNow}
                      onClick={async () => {
                        setPublishingNow(true);
                        try {
                          if (adminDraft.isAutoScheduled && onPublishAutoExamNow) {
                            await onPublishAutoExamNow(adminDraft.dateKey || adminDraft.examDate);
                          } else if (onPublishResultsNow) {
                            await onPublishResultsNow(adminDraft);
                          }
                        } finally {
                          setPublishingNow(false);
                        }
                      }}
                      className="min-h-[42px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      {publishingNow ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trophy className="w-4 h-4" />}
                      এখনই ফলাফল প্রকাশ করুন
                    </button>
                  )}
                </div>
              </form>

              {/* Admin Submissions List with Mobile Numbers (Selectable per Exam) */}
              <div className="rounded-2xl border border-slate-200 dark:border-[#243734] bg-slate-50/70 dark:bg-[#0E1715] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-teal-700 dark:text-teal-300" />
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                      অংশগ্রহণকারী শিক্ষার্থী (মোবাইল নম্বরসহ — শুধুমাত্র সুপার এডমিন)
                    </h4>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {archiveExams.length > 0 && (
                      <select
                        value={adminSubExamId}
                        onChange={(e) => setAdminSubExamId(e.target.value)}
                        aria-label="পরীক্ষা নির্বাচন"
                        className="min-h-[34px] rounded-xl border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#0F1817] px-2.5 text-xs font-semibold max-w-[260px]"
                      >
                        {archiveExams.map((ex) => (
                          <option key={ex.id} value={ex.id}>
                            {formatDhakaDateBn(ex.examDate)} · {ex.classLevel} · {ex.subject}
                          </option>
                        ))}
                      </select>
                    )}
                    <button
                      type="button"
                      disabled={loadingSubmissions}
                      onClick={() => void handleLoadAdminSubmissions(adminSubExamId)}
                      className="min-h-[34px] px-3 rounded-xl bg-slate-900 dark:bg-teal-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      {loadingSubmissions ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Users className="w-3.5 h-3.5" />}
                      রিফ্রেশ
                    </button>
                  </div>
                </div>

                {loadingSubmissions ? (
                  <p className="text-xs text-slate-500 py-3 inline-flex items-center gap-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    পরীক্ষার্থীদের তালিকা লোড হচ্ছে...
                  </p>
                ) : adminSubmissions.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                    {submissionsLoadedFor
                      ? 'নির্বাচিত এই পরীক্ষায় এখনো কোনো শিক্ষার্থীর সাবমিশন পাওয়া যায়নি।'
                      : 'তালিকা দেখতে “রিফ্রেশ” বাটনে ট্যাপ করুন।'}
                  </p>
                ) : (
                  <div className="overflow-x-auto max-h-72">
                    <p className="text-[11px] font-semibold text-teal-800 dark:text-teal-300 mb-2">
                      {(() => {
                        const sel = archiveExams.find((e) => e.id === adminSubExamId);
                        return sel ? `পরীক্ষার তারিখ: ${formatDhakaDateBn(sel.examDate)} · ` : '';
                      })()}
                      মোট অংশগ্রহণকারী: {toBengaliDigits(adminSubmissions.length)} জন
                    </p>
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="bg-slate-200/70 dark:bg-[#192825] text-left">
                          <th className="p-2">#</th>
                          <th className="p-2 whitespace-nowrap">তারিখ ও সময়</th>
                          <th className="p-2 whitespace-nowrap">নাম</th>
                          <th className="p-2 whitespace-nowrap">মোবাইল নং</th>
                          <th className="p-2 whitespace-nowrap">শ্রেণি</th>
                          <th className="p-2 text-right whitespace-nowrap">নম্বর</th>
                          <th className="p-2 text-right whitespace-nowrap">ব্যয়িত সময়</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-[#1E2E2B]">
                        {adminSubmissions.map((sub, i) => (
                          <tr key={sub.id}>
                            <td className="p-2 tabular-nums">{toBengaliDigits(i + 1)}</td>
                            <td className="p-2 whitespace-nowrap tabular-nums text-slate-600 dark:text-slate-300">
                              {sub.submittedAtMs ? formatDhakaDateTimeBn(sub.submittedAtMs) : '—'}
                            </td>
                            <td className="p-2 font-semibold whitespace-nowrap">{sub.studentName}</td>
                            <td className="p-2 tabular-nums whitespace-nowrap">
                              <a
                                href={`tel:${sub.mobile}`}
                                className="inline-flex items-center gap-1 text-teal-700 dark:text-teal-300 font-bold"
                              >
                                <Phone className="w-3 h-3 shrink-0" />
                                {sub.mobile}
                              </a>
                            </td>
                            <td className="p-2 whitespace-nowrap">{sub.studentClass}</td>
                            <td className="p-2 text-right font-bold tabular-nums whitespace-nowrap">
                              {toBengaliDigits(sub.score)}/{toBengaliDigits(sub.totalMarks)}
                            </td>
                            <td className="p-2 text-right tabular-nums whitespace-nowrap">{toBengaliDigits(sub.durationSec)} সে.</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
