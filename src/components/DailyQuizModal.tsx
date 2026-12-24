import { useMemo, useState } from 'react';
import {
  Award,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  ChevronRight,
  Crown,
  Flame,
  GraduationCap,
  LayoutDashboard,
  RotateCcw,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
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
import { toBengaliDigits } from '../types';
import { QuickShareBar } from './QuickShareBar';
import { SmartEmptyState } from './UxPolish';

export type DailyQuizModalTab = 'quiz' | 'dashboard';

interface DailyQuizModalProps {
  initialTab?: DailyQuizModalTab;
  progress: LearningProgressState;
  hasProAccess: boolean;
  isAdmin?: boolean;
  onClose: () => void;
  onUpdateProgress: (next: LearningProgressState) => Promise<void> | void;
  onOpenPayment: () => void;
  onNotify: (msg: string) => void;
}

const OPTION_LABELS = ['ক', 'খ', 'গ', 'ঘ'] as const;

export function DailyQuizModal({
  initialTab = 'quiz',
  progress,
  hasProAccess,
  isAdmin = false,
  onClose,
  onUpdateProgress,
  onOpenPayment,
  onNotify,
}: DailyQuizModalProps) {
  const todayKey = useMemo(() => getTodayDhakaKey(), []);
  const [activeTab, setActiveTab] = useState<DailyQuizModalTab>(initialTab);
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

  return (
    <div
      className="fixed inset-0 z-[72] flex items-end md:items-center justify-center bg-black/60 backdrop-blur-sm md:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="আজকের কুইজ ও পার্সোনাল লার্নিং ড্যাশবোর্ড"
      onClick={onClose}
    >
      <div
        className="animate-sheet-up w-full md:max-w-2xl max-h-[92dvh] flex flex-col rounded-t-3xl md:rounded-3xl bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#223330] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 px-4 sm:px-6 pt-4 pb-3 border-b border-slate-200 dark:border-[#223330] bg-gradient-to-r from-teal-700 to-emerald-700 text-white space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                <GraduationCap className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-base sm:text-lg font-bold leading-tight truncate">
                  {activeTab === 'quiz' ? 'আজকের কুইজ (২০টি MCQ)' : 'পার্সোনাল লার্নিং ড্যাশবোর্ড'}
                </h2>
                <p className="text-[11px] text-teal-100 truncate">
                  {isAdmin
                    ? 'সুপার এডমিন · ৭ দিনের মধ্যে প্রতিটি প্রশ্ন ইউনিক'
                    : `তারিখ: ${todayKey} · একই দিনে কোনো প্রশ্ন পুনরাবৃত্তি হয় না`}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="বন্ধ করুন"
              className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Mode Tabs */}
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-black/15">
            <button
              type="button"
              onClick={() => setActiveTab('quiz')}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
                activeTab === 'quiz' ? 'bg-white text-teal-900 shadow-xs' : 'text-white/90 hover:bg-white/10'
              }`}
            >
              <GraduationCap className="w-3.5 h-3.5" />
              আজকের কুইজ
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('dashboard')}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
                activeTab === 'dashboard' ? 'bg-white text-teal-900 shadow-xs' : 'text-white/90 hover:bg-white/10'
              }`}
            >
              <LayoutDashboard className="w-3.5 h-3.5" />
              লার্নিং ড্যাশবোর্ড
              {progress.savedQuestions.length > 0 && (
                <span className="px-1.5 py-0 rounded-full bg-amber-400 text-slate-950 text-[10px] font-extrabold tabular-nums">
                  {toBengaliDigits(progress.savedQuestions.length)}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {activeTab === 'quiz' ? (
            finished ? (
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

                {/* Pro Daily Record notice for free users */}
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
                {/* Progress & Score Bar */}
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

                {/* Question Meta & Bookmark */}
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

                {/* Question Card */}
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

                  {/* Instant Correct Answer Explanation */}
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

                {/* Controls */}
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
            ) : null
          ) : (
            /* Personal Learning Dashboard */
            <div className="space-y-5">
              {/* 4 Key KPI Cards */}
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

              {/* Subject-wise Learning Progress */}
              <div className="space-y-2.5">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  বিষয়ভিত্তিক শেখার অগ্রগতি
                </h3>
                {subjectMastery.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 rounded-xl bg-slate-50 dark:bg-[#0E1715] border border-slate-200 dark:border-[#223330] p-4">
                    এখনো কোনো কুইজ দেননি। “আজকের কুইজ” শেষ করলে এখানে বিষয়ভিত্তিক অগ্রগতি দেখা যাবে।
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

              {/* Recent Results / Daily Participation Record (Pro) */}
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

              {/* Saved Questions */}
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
                              onClick={() =>
                                setExpandedSavedId(open ? null : sq.questionId)
                              }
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
        </div>
      </div>
    </div>
  );
}
