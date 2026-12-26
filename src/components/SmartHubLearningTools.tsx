import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Eye,
  Flame,
  Lightbulb,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  getPreviousDateKey,
  getTodayDhakaKey,
  type LearningProgressState,
  type SavedQuizQuestion,
} from '../data/dailyQuizBank';
import {
  BRAIN_BITE_ITEMS,
  DEFAULT_EXAM_COUNTDOWNS,
  getDaysRemaining,
  HIGH_YIELD_FLASHCARDS,
  RAJSHAHI_TRIVIA_ITEMS,
  type BrainBiteKind,
  type ExamCountdownItem,
} from '../data/smartHubData';
import { toBengaliDigits } from '../types';

export type LearningToolKey = 'brain_bite' | 'focus' | 'trivia' | 'flashcards';

interface SmartHubLearningToolsProps {
  learningProgress: LearningProgressState;
  activeSubTool?: LearningToolKey | 'all';
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const BRAIN_STREAK_KEY = 'reh_brain_bite_streak_v1';
const CUSTOM_EXAMS_KEY = 'reh_custom_exams_v1';
const MASTERED_CARDS_KEY = 'reh_mastered_cards_v1';
const LOCAL_MISTAKES_KEY = 'reh_hub_mistakes_v1';

interface LocalMistakeItem {
  id: string;
  subject: string;
  question: string;
  answer: string;
  explanation?: string;
}

interface BrainStreakState {
  streak: number;
  lastDateKey: string;
  solvedIds: string[];
}

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function saveJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

function formatTimer(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${toBengaliDigits(String(m).padStart(2, '0'))}:${toBengaliDigits(String(s).padStart(2, '0'))}`;
}

export function SmartHubLearningTools({
  learningProgress,
  activeSubTool = 'all',
  onNotify,
}: SmartHubLearningToolsProps) {
  /* -------------------- 1. Daily Brain Bite -------------------- */
  const todayKey = getTodayDhakaKey();
  const dailyIndex = useMemo(() => {
    const sum = todayKey.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    return sum % BRAIN_BITE_ITEMS.length;
  }, [todayKey]);

  const [biteFilter, setBiteFilter] = useState<'all' | BrainBiteKind>('all');
  const [biteIndex, setBiteIndex] = useState<number>(dailyIndex);
  const [biteSelectedOpt, setBiteSelectedOpt] = useState<string | null>(null);
  const [biteRevealed, setBiteRevealed] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [brainStreak, setBrainStreak] = useState<BrainStreakState>(() =>
    loadJson<BrainStreakState>(BRAIN_STREAK_KEY, { streak: 0, lastDateKey: '', solvedIds: [] })
  );

  const filteredBites = useMemo(
    () =>
      biteFilter === 'all'
        ? BRAIN_BITE_ITEMS
        : BRAIN_BITE_ITEMS.filter((item) => item.kind === biteFilter),
    [biteFilter]
  );

  const currentBite = filteredBites[biteIndex % filteredBites.length] || BRAIN_BITE_ITEMS[0];

  function markBrainSolved(id: string) {
    setBrainStreak((prev) => {
      if (prev.solvedIds.includes(id) && prev.lastDateKey === todayKey) return prev;
      let nextStreak = prev.streak;
      if (prev.lastDateKey !== todayKey) {
        const yesterday = getPreviousDateKey(todayKey);
        nextStreak = prev.lastDateKey === yesterday ? prev.streak + 1 : 1;
      }
      const nextSolved = Array.from(new Set([...prev.solvedIds, id])).slice(-60);
      const next: BrainStreakState = {
        streak: nextStreak,
        lastDateKey: todayKey,
        solvedIds: nextSolved,
      };
      saveJson(BRAIN_STREAK_KEY, next);
      return next;
    });
  }

  function handleSelectBiteOption(opt: string) {
    setBiteSelectedOpt(opt);
    setBiteRevealed(true);
    markBrainSolved(currentBite.id);
    if (opt !== currentBite.answer) {
      addLocalMistake({
        id: `bb-${currentBite.id}`,
        subject: currentBite.badge,
        question: currentBite.prompt,
        answer: currentBite.answer,
        explanation: currentBite.explanation,
      });
    }
  }

  function handleStepBite(delta: number) {
    setBiteIndex((prev) => (prev + delta + filteredBites.length) % filteredBites.length);
    setBiteSelectedOpt(null);
    setBiteRevealed(false);
    setShowHint(false);
  }

  /* -------------------- 2. Study Buddy Pomodoro & Countdown -------------------- */
  const [presetMin, setPresetMin] = useState<number>(25);
  const [secondsLeft, setSecondsLeft] = useState<number>(25 * 60);
  const [timerRunning, setTimerRunning] = useState(false);
  const [completedSessions, setCompletedSessions] = useState(0);
  const [ambientOn, setAmbientOn] = useState(false);
  const [ambientMode, setAmbientMode] = useState<'rain' | 'soft'>('rain');

  const audioCtxRef = useRef<AudioContext | null>(null);
  const ambientNodeRef = useRef<{ source: AudioBufferSourceNode; gain: GainNode } | null>(null);

  const [customExams, setCustomExams] = useState<ExamCountdownItem[]>(() =>
    loadJson<ExamCountdownItem[]>(CUSTOM_EXAMS_KEY, [])
  );
  const [showAddExam, setShowAddExam] = useState(false);
  const [newExamLabel, setNewExamLabel] = useState('');
  const [newExamDate, setNewExamDate] = useState('');

  const allCountdowns = useMemo(
    () =>
      [...customExams, ...DEFAULT_EXAM_COUNTDOWNS]
        .map((e) => ({ ...e, days: getDaysRemaining(e.dateIso) }))
        .sort((a, b) => {
          if (a.days >= 0 && b.days < 0) return -1;
          if (a.days < 0 && b.days >= 0) return 1;
          return a.days - b.days;
        }),
    [customExams]
  );

  function playGentleChime() {
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = audioCtxRef.current || new Ctx();
      audioCtxRef.current = ctx;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(528, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(660, ctx.currentTime + 0.35);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.9);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.95);
    } catch {
      // ignore audio context errors on restricted devices
    }
  }

  function stopAmbientSound() {
    try {
      ambientNodeRef.current?.source.stop();
      ambientNodeRef.current?.source.disconnect();
      ambientNodeRef.current?.gain.disconnect();
    } catch {
      // ignore
    }
    ambientNodeRef.current = null;
  }

  function startAmbientSound(mode: 'rain' | 'soft') {
    stopAmbientSound();
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = audioCtxRef.current || new Ctx();
      audioCtxRef.current = ctx;
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      const bufferSize = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        // Brown/soft pink filtering for calm rain or room noise
        lastOut = mode === 'rain' ? (lastOut + 0.04 * white) / 1.04 : (lastOut + 0.015 * white) / 1.015;
        data[i] = lastOut * 2.2;
      }
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = mode === 'rain' ? 920 : 420;

      const gain = ctx.createGain();
      gain.gain.value = mode === 'rain' ? 0.14 : 0.18;

      source.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      source.start();
      ambientNodeRef.current = { source, gain };
    } catch {
      onNotify('এই ব্রাউজারে ফোকাস সাউন্ড চালু করা যায়নি।', 'info');
      setAmbientOn(false);
    }
  }

  useEffect(() => {
    if (ambientOn) {
      startAmbientSound(ambientMode);
    } else {
      stopAmbientSound();
    }
    return () => {
      stopAmbientSound();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ambientOn, ambientMode]);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          setCompletedSessions((c) => c + 1);
          playGentleChime();
          onNotify('দারুণ! একটি ফোকাস সেশন সম্পন্ন হয়েছে—একটু বিশ্রাম নিন।', 'success');
          return presetMin * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timerRunning, presetMin]);

  function handleChangePreset(minutes: number) {
    setTimerRunning(false);
    setPresetMin(minutes);
    setSecondsLeft(minutes * 60);
  }

  function handleAddCustomExam(e: React.FormEvent) {
    e.preventDefault();
    const label = newExamLabel.trim();
    if (!label || !newExamDate) {
      onNotify('পরীক্ষার নাম ও তারিখ লিখুন।', 'error');
      return;
    }
    const nextItem: ExamCountdownItem = {
      id: `custom-${Date.now()}`,
      label,
      subLabel: 'ব্যক্তিগত কাউন্টডাউন',
      dateIso: newExamDate,
      tone: 'teal',
    };
    const next = [nextItem, ...customExams].slice(0, 6);
    setCustomExams(next);
    saveJson(CUSTOM_EXAMS_KEY, next);
    setNewExamLabel('');
    setNewExamDate('');
    setShowAddExam(false);
    onNotify('পরীক্ষার কাউন্টডাউন যুক্ত হয়েছে।', 'success');
  }

  function handleRemoveCustomExam(id: string) {
    const next = customExams.filter((item) => item.id !== id);
    setCustomExams(next);
    saveJson(CUSTOM_EXAMS_KEY, next);
  }

  const totalPresetSec = presetMin * 60;
  const progressRatio = totalPresetSec > 0 ? 1 - secondsLeft / totalPresetSec : 0;
  const ringRadius = 56;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - Math.min(1, Math.max(0, progressRatio)));

  /* -------------------- 3. Rajshahi Buzz Trivia -------------------- */
  const [triviaIndex, setTriviaIndex] = useState(0);
  const [triviaSelected, setTriviaSelected] = useState<number | null>(null);
  const [triviaScore, setTriviaScore] = useState({ correct: 0, total: 0 });
  const currentTrivia = RAJSHAHI_TRIVIA_ITEMS[triviaIndex % RAJSHAHI_TRIVIA_ITEMS.length];

  function handleSelectTrivia(optIdx: number) {
    if (triviaSelected !== null) return;
    setTriviaSelected(optIdx);
    const isRight = optIdx === currentTrivia.correctIndex;
    setTriviaScore((prev) => ({
      correct: prev.correct + (isRight ? 1 : 0),
      total: prev.total + 1,
    }));
    if (!isRight) {
      addLocalMistake({
        id: `rj-${currentTrivia.id}`,
        subject: 'রাজশাহী ট্রিভিয়া',
        question: currentTrivia.quizQuestion,
        answer: currentTrivia.options[currentTrivia.correctIndex] || '',
        explanation: currentTrivia.fact,
      });
    }
  }

  function handleNextTrivia(delta: number) {
    setTriviaIndex((prev) => (prev + delta + RAJSHAHI_TRIVIA_ITEMS.length) % RAJSHAHI_TRIVIA_ITEMS.length);
    setTriviaSelected(null);
  }

  /* -------------------- 4. Flashcards & Mistakes Box -------------------- */
  const [cardMode, setCardMode] = useState<'flashcards' | 'mistakes'>('flashcards');
  const [cardSubject, setCardSubject] = useState<string>('সব');
  const [cardIdx, setCardIdx] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [masteredIds, setMasteredIds] = useState<string[]>(() =>
    loadJson<string[]>(MASTERED_CARDS_KEY, [])
  );
  const [localMistakes, setLocalMistakes] = useState<LocalMistakeItem[]>(() =>
    loadJson<LocalMistakeItem[]>(LOCAL_MISTAKES_KEY, [])
  );

  function addLocalMistake(item: LocalMistakeItem) {
    setLocalMistakes((prev) => {
      if (prev.some((m) => m.id === item.id)) return prev;
      const next = [item, ...prev].slice(0, 40);
      saveJson(LOCAL_MISTAKES_KEY, next);
      return next;
    });
  }

  function removeLocalMistake(id: string) {
    setLocalMistakes((prev) => {
      const next = prev.filter((m) => m.id !== id);
      saveJson(LOCAL_MISTAKES_KEY, next);
      return next;
    });
  }

  const flashcardSubjects = useMemo(() => {
    const uniq = Array.from(new Set(HIGH_YIELD_FLASHCARDS.map((c) => c.subject)));
    return ['সব', ...uniq];
  }, []);

  const visibleFlashcards = useMemo(
    () =>
      cardSubject === 'সব'
        ? HIGH_YIELD_FLASHCARDS
        : HIGH_YIELD_FLASHCARDS.filter((c) => c.subject === cardSubject),
    [cardSubject]
  );

  const activeCard = visibleFlashcards[cardIdx % visibleFlashcards.length] || HIGH_YIELD_FLASHCARDS[0];
  const isCardMastered = masteredIds.includes(activeCard.id);

  function toggleMastered(id: string) {
    setMasteredIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      saveJson(MASTERED_CARDS_KEY, next);
      return next;
    });
  }

  const savedQuizQuestions: SavedQuizQuestion[] = learningProgress.savedQuestions || [];
  const totalMistakeItems = localMistakes.length + savedQuizQuestions.length;

  const showBrain = activeSubTool === 'all' || activeSubTool === 'brain_bite';
  const showFocus = activeSubTool === 'all' || activeSubTool === 'focus';
  const showTrivia = activeSubTool === 'all' || activeSubTool === 'trivia';
  const showCards = activeSubTool === 'all' || activeSubTool === 'flashcards';

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 1. Daily Brain Bite */}
        {showBrain && (
          <section className="rounded-3xl border border-slate-200/90 dark:border-[#1E2E2B] bg-white dark:bg-[#131E1C] p-4 sm:p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-9 h-9 rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 inline-flex items-center justify-center shrink-0">
                    <Lightbulb className="w-4.5 h-4.5" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                      ১ মিনিটের ব্রেন বাইট
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      আজকের শব্দ, ধাঁধা ও ম্যাথ চ্যালেঞ্জ
                    </p>
                  </div>
                </div>
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
                  <Flame className="w-3.5 h-3.5" />
                  <span>স্ট্রিক: {toBengaliDigits(brainStreak.streak)} দিন</span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {(
                  [
                    { id: 'all', label: 'সব' },
                    { id: 'word', label: 'শব্দ-বিভ্রাট' },
                    { id: 'riddle', label: 'ধাঁধা' },
                    { id: 'math', label: 'ম্যাথ' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setBiteFilter(t.id);
                      setBiteIndex(0);
                      setBiteSelectedOpt(null);
                      setBiteRevealed(false);
                      setShowHint(false);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                      biteFilter === t.id
                        ? 'bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-[#192825] dark:text-slate-300 dark:hover:bg-[#223632]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="rounded-2xl bg-slate-50 dark:bg-[#0E1715] border border-slate-200/70 dark:border-[#1E2E2B] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <span>{currentBite.badge}</span>
                  <span className="tabular-nums">
                    {toBengaliDigits((biteIndex % filteredBites.length) + 1)} / {toBengaliDigits(filteredBites.length)}
                  </span>
                </div>
                <p className="text-sm sm:text-[15px] font-semibold text-slate-900 dark:text-slate-100 leading-relaxed">
                  {currentBite.prompt}
                </p>

                {currentBite.hint && showHint && (
                  <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/35 border border-amber-200/70 dark:border-amber-800/40 rounded-xl px-3 py-2">
                    ইঙ্গিত: {currentBite.hint}
                  </p>
                )}

                {currentBite.options && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {currentBite.options.map((opt) => {
                      const isPicked = biteSelectedOpt === opt;
                      const isCorrect = opt === currentBite.answer;
                      let btnClass =
                        'bg-white dark:bg-[#131E1C] border-slate-200 dark:border-[#243834] text-slate-800 dark:text-slate-100 hover:border-teal-500/70';
                      if (biteRevealed) {
                        if (isCorrect) {
                          btnClass =
                            'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500 text-emerald-800 dark:text-emerald-200 font-bold';
                        } else if (isPicked) {
                          btnClass =
                            'bg-rose-50 dark:bg-rose-950/45 border-rose-400 text-rose-800 dark:text-rose-200';
                        }
                      }
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => handleSelectBiteOption(opt)}
                          className={`text-left text-xs sm:text-sm px-3 py-2.5 rounded-xl border transition-all ${btnClass}`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                )}

                {biteRevealed && (
                  <div className="rounded-xl bg-teal-50/80 dark:bg-teal-950/40 border border-teal-200/70 dark:border-teal-800/40 p-3 space-y-1">
                    <p className="text-xs font-bold text-teal-800 dark:text-teal-200">
                      উত্তর: {currentBite.answer}
                    </p>
                    <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                      {currentBite.explanation}
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2">
                {currentBite.hint && !biteRevealed && (
                  <button
                    type="button"
                    onClick={() => setShowHint((v) => !v)}
                    className="px-3 py-2 rounded-xl text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-950/70 whitespace-nowrap shrink-0"
                  >
                    {showHint ? 'ইঙ্গিত লুকান' : 'ছোট্ট ইঙ্গিত'}
                  </button>
                )}
                {!biteRevealed && (
                  <button
                    type="button"
                    onClick={() => {
                      setBiteRevealed(true);
                      markBrainSolved(currentBite.id);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/45 hover:bg-teal-100 dark:hover:bg-teal-950/70 whitespace-nowrap shrink-0"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    উত্তর দেখুন
                  </button>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleStepBite(-1)}
                  aria-label="আগের প্রশ্ন"
                  className="p-2 rounded-xl border border-slate-200 dark:border-[#243834] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#192825]"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleStepBite(1)}
                  aria-label="পরের প্রশ্ন"
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-900 dark:bg-teal-600 text-white text-xs font-semibold hover:opacity-90 whitespace-nowrap shrink-0"
                >
                  পরেরটি
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </section>
        )}

        {/* 2. Study Buddy Pomodoro & Exam Countdown */}
        {showFocus && (
          <section className="rounded-3xl border border-slate-200/90 dark:border-[#1E2E2B] bg-white dark:bg-[#131E1C] p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-9 h-9 rounded-2xl bg-teal-100 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 inline-flex items-center justify-center shrink-0">
                  <CalendarClock className="w-4.5 h-4.5" />
                </span>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                    পড়ার বন্ধু ও কাউন্টডাউন
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    পোমোডোরো ফোকাস টাইমার ও পরীক্ষার বাকি দিন
                  </p>
                </div>
              </div>
              <span className="text-xs font-semibold text-teal-700 dark:text-teal-300 tabular-nums">
                সম্পন্ন: {toBengaliDigits(completedSessions)} সেশন
              </span>
            </div>

            <div className="rounded-2xl bg-slate-50 dark:bg-[#0E1715] border border-slate-200/70 dark:border-[#1E2E2B] p-4 flex flex-col sm:flex-row items-center gap-4">
              <div className="relative w-32 h-32 shrink-0 flex items-center justify-center">
                <svg className="w-full h-full -rotate-90" viewBox="0 0 132 132">
                  <circle
                    cx="66"
                    cy="66"
                    r={ringRadius}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="8"
                    className="text-slate-200 dark:text-slate-800"
                  />
                  <circle
                    cx="66"
                    cy="66"
                    r={ringRadius}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                    className="text-teal-600 dark:text-teal-400 transition-[stroke-dashoffset] duration-700"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums tracking-tight">
                    {formatTimer(secondsLeft)}
                  </span>
                  <span className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400">
                    {timerRunning ? 'মনোযোগ চলছে' : 'প্রস্তুত'}
                  </span>
                </div>
              </div>

              <div className="flex-1 w-full space-y-3">
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { m: 25, label: '২৫ মি. ফোকাস' },
                    { m: 50, label: '৫০ মি. ডিপ' },
                    { m: 5, label: '৫ মি. বিরতি' },
                    { m: 15, label: '১৫ মি. বিরতি' },
                  ].map((p) => (
                    <button
                      key={p.m}
                      type="button"
                      onClick={() => handleChangePreset(p.m)}
                      className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                        presetMin === p.m
                          ? 'bg-teal-700 text-white'
                          : 'bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#243834] text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setTimerRunning((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold whitespace-nowrap shrink-0"
                  >
                    {timerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    {timerRunning ? 'থামান' : 'শুরু করুন'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTimerRunning(false);
                      setSecondsLeft(presetMin * 60);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-[#243834] bg-white dark:bg-[#131E1C] text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    রিসেট
                  </button>
                  <button
                    type="button"
                    onClick={() => setAmbientOn((v) => !v)}
                    className={`inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 border ${
                      ambientOn
                        ? 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-400 text-indigo-700 dark:text-indigo-200'
                        : 'bg-white dark:bg-[#131E1C] border-slate-200 dark:border-[#243834] text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {ambientOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                    {ambientOn ? (ambientMode === 'rain' ? 'বৃষ্টির শব্দ' : 'শান্ত নয়েজ') : 'হালকা সাউন্ড'}
                  </button>
                  {ambientOn && (
                    <button
                      type="button"
                      onClick={() => setAmbientMode((m) => (m === 'rain' ? 'soft' : 'rain'))}
                      className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-300 underline whitespace-nowrap shrink-0"
                    >
                      {ambientMode === 'rain' ? 'নয়েজে যান' : 'বৃষ্টিতে যান'}
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  আসন্ন পরীক্ষার কাউন্টডাউন
                </p>
                <button
                  type="button"
                  onClick={() => setShowAddExam((v) => !v)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 dark:text-teal-300 hover:underline whitespace-nowrap shrink-0"
                >
                  {showAddExam ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                  {showAddExam ? 'বন্ধ' : 'নিজের পরীক্ষা যোগ করুন'}
                </button>
              </div>

              {showAddExam && (
                <form onSubmit={handleAddCustomExam} className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={newExamLabel}
                    onChange={(e) => setNewExamLabel(e.target.value)}
                    placeholder="যেমন: টেস্ট পরীক্ষা"
                    className="flex-1 px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-[#0E1715] border border-slate-200 dark:border-[#243834] text-slate-900 dark:text-white"
                    maxLength={50}
                  />
                  <input
                    type="date"
                    value={newExamDate}
                    onChange={(e) => setNewExamDate(e.target.value)}
                    className="px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-[#0E1715] border border-slate-200 dark:border-[#243834] text-slate-900 dark:text-white"
                  />
                  <button
                    type="submit"
                    className="px-3.5 py-2 rounded-xl bg-teal-700 text-white text-xs font-semibold whitespace-nowrap shrink-0"
                  >
                    যোগ
                  </button>
                </form>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {allCountdowns.slice(0, 6).map((exam) => {
                  const isCustom = exam.id.startsWith('custom-');
                  return (
                    <div
                      key={exam.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 dark:border-[#1E2E2B] bg-slate-50/70 dark:bg-[#0E1715] px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                          {exam.label}
                        </p>
                        <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                          {exam.subLabel}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-xs font-bold text-teal-700 dark:text-teal-300 tabular-nums whitespace-nowrap">
                          {exam.days > 0
                            ? `${toBengaliDigits(exam.days)} দিন`
                            : exam.days === 0
                              ? 'আজ!'
                              : 'সম্পন্ন'}
                        </span>
                        {isCustom && (
                          <button
                            type="button"
                            onClick={() => handleRemoveCustomExam(exam.id)}
                            aria-label="মুছুন"
                            className="p-1 rounded-lg text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* 3. Rajshahi Buzz Trivia */}
        {showTrivia && (
          <section className="rounded-3xl border border-slate-200/90 dark:border-[#1E2E2B] bg-white dark:bg-[#131E1C] p-4 sm:p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="w-9 h-9 rounded-2xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 inline-flex items-center justify-center shrink-0">
                    <Compass className="w-4.5 h-4.5" />
                  </span>
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                      রাজশাহী বাজ ও ট্রিভিয়া
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      অজানা ইতিহাস, পদ্মা ও ক্যাম্পাস তথ্য
                    </p>
                  </div>
                </div>
                <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums">
                  স্কোর: {toBengaliDigits(triviaScore.correct)}/{toBengaliDigits(triviaScore.total)}
                </span>
              </div>

              <div className="rounded-2xl bg-emerald-50/60 dark:bg-[#0E1715] border border-emerald-200/60 dark:border-[#1E2E2B] p-4 space-y-2">
                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                  <span>{currentTrivia.tag}</span>
                  <span className="tabular-nums">
                    {toBengaliDigits((triviaIndex % RAJSHAHI_TRIVIA_ITEMS.length) + 1)} /{' '}
                    {toBengaliDigits(RAJSHAHI_TRIVIA_ITEMS.length)}
                  </span>
                </div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  {currentTrivia.title}
                </h4>
                <p className="text-xs sm:text-[13px] text-slate-700 dark:text-slate-300 leading-relaxed">
                  {currentTrivia.fact}
                </p>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  মিনি কুইজ: {currentTrivia.quizQuestion}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {currentTrivia.options.map((opt, idx) => {
                    const isPicked = triviaSelected === idx;
                    const isCorrect = idx === currentTrivia.correctIndex;
                    let cls =
                      'border-slate-200 dark:border-[#243834] bg-white dark:bg-[#0E1715] text-slate-700 dark:text-slate-200 hover:border-emerald-500';
                    if (triviaSelected !== null) {
                      if (isCorrect) {
                        cls =
                          'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 font-bold';
                      } else if (isPicked) {
                        cls =
                          'border-rose-400 bg-rose-50 dark:bg-rose-950/45 text-rose-800 dark:text-rose-200';
                      }
                    }
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => handleSelectTrivia(idx)}
                        className={`text-left text-xs px-3 py-2.5 rounded-xl border transition-colors ${cls}`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => handleNextTrivia(-1)}
                aria-label="আগের ট্রিভিয়া"
                className="p-2 rounded-xl border border-slate-200 dark:border-[#243834] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#192825]"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleNextTrivia(1)}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold whitespace-nowrap shrink-0"
              >
                পরের তথ্য
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </section>
        )}

        {/* 4. Flashcards & Mistakes Box */}
        {showCards && (
          <section className="rounded-3xl border border-slate-200/90 dark:border-[#1E2E2B] bg-white dark:bg-[#131E1C] p-4 sm:p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="w-9 h-9 rounded-2xl bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 inline-flex items-center justify-center shrink-0">
                    <BookOpen className="w-4.5 h-4.5" />
                  </span>
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                      ফ্ল্যাশ-কার্ড ও ভুলের বাক্স
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      কার্ড উল্টে ঝটপট রিভিশন করুন
                    </p>
                  </div>
                </div>
                <span className="text-xs font-semibold text-indigo-700 dark:text-indigo-300 tabular-nums">
                  আয়ত্তে: {toBengaliDigits(masteredIds.length)}/{toBengaliDigits(HIGH_YIELD_FLASHCARDS.length)}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setCardMode('flashcards')}
                  className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                    cardMode === 'flashcards'
                      ? 'bg-indigo-700 text-white'
                      : 'bg-slate-100 dark:bg-[#192825] text-slate-600 dark:text-slate-300'
                  }`}
                >
                  ফ্ল্যাশ-কার্ড
                </button>
                <button
                  type="button"
                  onClick={() => setCardMode('mistakes')}
                  className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                    cardMode === 'mistakes'
                      ? 'bg-rose-700 text-white'
                      : 'bg-slate-100 dark:bg-[#192825] text-slate-600 dark:text-slate-300'
                  }`}
                >
                  ভুল থেকে শেখো ({toBengaliDigits(totalMistakeItems)})
                </button>
              </div>

              {cardMode === 'flashcards' ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                    {flashcardSubjects.map((sub) => (
                      <button
                        key={sub}
                        type="button"
                        onClick={() => {
                          setCardSubject(sub);
                          setCardIdx(0);
                          setIsFlipped(false);
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                          cardSubject === sub
                            ? 'bg-slate-900 text-white dark:bg-indigo-500'
                            : 'bg-slate-100 dark:bg-[#192825] text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {sub}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsFlipped((v) => !v)}
                    className="w-full text-left rounded-2xl border border-indigo-200/80 dark:border-indigo-900/50 bg-indigo-50/55 dark:bg-[#0E1715] p-5 min-h-[146px] flex flex-col justify-between gap-3 transition-colors hover:border-indigo-400"
                  >
                    <div className="flex items-center justify-between gap-2 w-full text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                      <span>{activeCard.subject}</span>
                      <span>{isFlipped ? 'উত্তর' : 'প্রশ্ন (ট্যাপ করে উল্টান)'}</span>
                    </div>
                    <p className="text-sm sm:text-[15px] font-bold text-slate-900 dark:text-white leading-relaxed">
                      {isFlipped ? activeCard.back : activeCard.front}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {isFlipped && activeCard.tip ? `টিপস: ${activeCard.tip}` : 'উত্তর দেখতে কার্ডে ট্যাপ করুন'}
                    </p>
                  </button>
                </div>
              ) : (
                <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
                  {totalMistakeItems === 0 ? (
                    <div className="rounded-2xl bg-slate-50 dark:bg-[#0E1715] border border-dashed border-slate-200 dark:border-[#243834] p-5 text-center space-y-1.5">
                      <Sparkles className="w-5 h-5 mx-auto text-teal-600 dark:text-teal-400" />
                      <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                        এখনো কোনো ভুল প্রশ্ন জমা হয়নি
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        ব্রেন বাইট, ট্রিভিয়া বা ডেইলি কুইজে ভুল/সেভ করা প্রশ্ন স্বয়ংক্রিয়ভাবে এখানে জমবে।
                      </p>
                    </div>
                  ) : (
                    <>
                      {localMistakes.map((m) => (
                        <div
                          key={m.id}
                          className="rounded-xl border border-slate-200/80 dark:border-[#1E2E2B] bg-slate-50 dark:bg-[#0E1715] p-3 space-y-1"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-[10.5px] font-semibold text-rose-700 dark:text-rose-300">
                              {m.subject}
                            </span>
                            <button
                              type="button"
                              onClick={() => removeLocalMistake(m.id)}
                              className="text-[10.5px] font-semibold text-emerald-700 dark:text-emerald-300 hover:underline whitespace-nowrap shrink-0"
                            >
                              শিখেছি ✓
                            </button>
                          </div>
                          <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                            {m.question}
                          </p>
                          <p className="text-xs font-bold text-teal-700 dark:text-teal-300">
                            সঠিক উত্তর: {m.answer}
                          </p>
                        </div>
                      ))}
                      {savedQuizQuestions.map((sq) => (
                        <div
                          key={sq.questionId}
                          className="rounded-xl border border-slate-200/80 dark:border-[#1E2E2B] bg-slate-50 dark:bg-[#0E1715] p-3 space-y-1"
                        >
                          <span className="text-[10.5px] font-semibold text-indigo-700 dark:text-indigo-300">
                            কুইজ সংরক্ষণ · {sq.subject}
                          </span>
                          <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                            {sq.question}
                          </p>
                          <p className="text-xs font-bold text-teal-700 dark:text-teal-300">
                            উত্তর: {sq.options[sq.correctIndex]}
                          </p>
                        </div>
                      ))}
                    </>
                  )}
                </div>
              )}
            </div>

            {cardMode === 'flashcards' && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => toggleMastered(activeCard.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 border ${
                    isCardMastered
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-400 text-emerald-800 dark:text-emerald-200'
                      : 'bg-white dark:bg-[#0E1715] border-slate-200 dark:border-[#243834] text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {isCardMastered ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Check className="w-3.5 h-3.5" />}
                  {isCardMastered ? 'আয়ত্তে আছে' : 'শিখেছি'}
                </button>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setCardIdx((p) => (p - 1 + visibleFlashcards.length) % visibleFlashcards.length);
                      setIsFlipped(false);
                    }}
                    aria-label="আগের কার্ড"
                    className="p-2 rounded-xl border border-slate-200 dark:border-[#243834] text-slate-600 dark:text-slate-300"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCardIdx((p) => (p + 1) % visibleFlashcards.length);
                      setIsFlipped(false);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-semibold whitespace-nowrap shrink-0"
                  >
                    পরের কার্ড
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
