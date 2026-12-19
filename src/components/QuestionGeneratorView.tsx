import { useState } from 'react';
import {
  BookmarkCheck,
  CheckCircle2,
  Eye,
  EyeOff,
  FileText,
  Loader2,
  Play,
  Printer,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { CLASS_LEVELS, toBengaliDigits, type QuestionPaper } from '../types';

interface Props {
  user: User | null;
  savedPapers: QuestionPaper[];
  onSavePaper: (paper: QuestionPaper) => Promise<void>;
  onDeletePaper: (id: string) => Promise<void>;
  onRequireLogin: () => void;
}

const BANG_OPT = ['ক', 'খ', 'গ', 'ঘ'];

export function QuestionGeneratorView({
  user,
  savedPapers,
  onSavePaper,
  onDeletePaper,
  onRequireLogin,
}: Props) {
  const [institutionHeader, setInstitutionHeader] = useState('');
  const [classLevel, setClassLevel] = useState('৯ম-১০ম (SSC)');
  const [subject, setSubject] = useState('গণিত');
  const [topic, setTopic] = useState('ত্রিকোণমিতি ও পরিমিতি');
  const [paperType, setPaperType] = useState<'mcq' | 'short' | 'creative' | 'mixed'>('mcq');
  const [questionCount, setQuestionCount] = useState(10);
  const [difficulty, setDifficulty] = useState('মাঝারি');
  const [duration, setDuration] = useState('৩০ মিনিট');

  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');
  const [paper, setPaper] = useState<QuestionPaper | null>(null);
  const [showAnswers, setShowAnswers] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  // Interactive Quiz mode
  const [quizMode, setQuizMode] = useState(false);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, string>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSavedNotice(false);
    setQuizMode(false);
    setQuizSubmitted(false);
    setSelectedAnswers({});
    setShowAnswers(false);
    setGenerating(true);

    try {
      const res = await fetch('/api/generate-questions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          institutionHeader: institutionHeader.trim(),
          classLevel,
          subject: subject.trim(),
          topic: topic.trim(),
          paperType,
          questionCount,
          difficulty,
          duration: duration.trim(),
        }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        setError(
          'এই সাইটে প্রশ্নপত্র তৈরির ব্যাকএন্ড সার্ভার সক্রিয় নেই (যেমন: স্ট্যাটিক GitHub Pages)। প্রশ্নপত্র জেনারেটর ব্যবহার করতে Publish করা লাইভ অ্যাপ লিংকটি ব্যবহার করুন।'
        );
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || 'প্রশ্নপত্র তৈরি করতে সমস্যা হয়েছে।');
        return;
      }
      setPaper(data as QuestionPaper);
    } catch {
      setError('সার্ভারের সাথে সংযোগ স্থাপন করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।');
    } finally {
      setGenerating(false);
    }
  }

  async function handleSave() {
    if (!paper) return;
    if (!user) {
      onRequireLogin();
      return;
    }
    setSaving(true);
    try {
      await onSavePaper(paper);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3000);
    } catch {
      setError('প্রশ্নপত্র সংরক্ষণ করতে সমস্যা হয়েছে।');
    } finally {
      setSaving(false);
    }
  }

  const mcqQuestions = paper?.questions.filter((q) => q.type === 'mcq' && q.options && q.options.length > 0) || [];
  const quizScore = mcqQuestions.reduce((acc, q) => {
    const picked = selectedAnswers[q.number];
    return acc + (picked && picked.trim() === q.answer.trim() ? 1 : 0);
  }, 0);

  const inputCls =
    'w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#0F1817] px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600';

  return (
    <section className="space-y-6">
      <div className="no-print space-y-1">
        <h2 className="text-2xl md:text-3xl font-bold tracking-tight">প্রশ্নপত্র জেনারেটর ও পরীক্ষা</h2>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          শ্রেণি, বিষয় ও অধ্যায় নির্ধারণ করে তাৎক্ষণিক বাংলা প্রশ্নপত্র তৈরি করুন, প্রিন্ট করুন অথবা অনলাইনে পরীক্ষা নিন।
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Form Column */}
        <form
          onSubmit={handleGenerate}
          className="no-print lg:col-span-4 rounded-2xl border border-slate-200 dark:border-[#223330] bg-white dark:bg-[#131E1C] p-5 space-y-4"
        >
          <div>
            <label className="block text-xs font-semibold mb-1.5">প্রতিষ্ঠানের নাম (প্রশ্নপত্রের শিরোনামে)</label>
            <input
              type="text"
              value={institutionHeader}
              onChange={(e) => setInstitutionHeader(e.target.value)}
              placeholder="যেমন: পদ্মা একাডেমিক কোচিং, রাজশাহী"
              maxLength={160}
              className={inputCls}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5">শ্রেণি</label>
            <select
              value={classLevel}
              onChange={(e) => setClassLevel(e.target.value)}
              className={inputCls}
            >
              {CLASS_LEVELS.filter((c) => c !== 'সকল শ্রেণি').map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5">বিষয়</label>
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="যেমন: পদার্থবিজ্ঞান, গণিত, বাংলা"
              className={inputCls}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5">অধ্যায় / টপিক</label>
            <input
              type="text"
              required
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="যেমন: গতিবিদ্যা, সমাস, আলোর প্রতিফলন"
              className={inputCls}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1.5">প্রশ্নের ধরন</label>
              <select
                value={paperType}
                onChange={(e) => {
                  const val = e.target.value as 'mcq' | 'short' | 'creative' | 'mixed';
                  setPaperType(val);
                  if (val === 'creative') {
                    setQuestionCount(3);
                    setDuration('২ ঘণ্টা ৩০ মিনিট');
                  } else if (val === 'mixed') {
                    setQuestionCount(10);
                    setDuration('১ ঘণ্টা ৩০ মিনিট');
                  } else {
                    setQuestionCount(10);
                    setDuration('৩০ মিনিট');
                  }
                }}
                className={inputCls}
              >
                <option value="mcq">বহুনির্বাচনী (MCQ)</option>
                <option value="short">সংক্ষিপ্ত প্রশ্ন</option>
                <option value="creative">সৃজনশীল (CQ)</option>
                <option value="mixed">মিশ্র প্রশ্নপত্র</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">কাঠিন্য</label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
                className={inputCls}
              >
                <option value="সহজ">সহজ</option>
                <option value="মাঝারি">মাঝারি</option>
                <option value="কঠিন">কঠিন</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1.5">প্রশ্ন সংখ্যা</label>
              <input
                type="number"
                min={paperType === 'creative' ? 1 : 3}
                max={paperType === 'creative' ? 6 : 25}
                value={questionCount}
                onChange={(e) => setQuestionCount(Number(e.target.value) || 5)}
                className={`${inputCls} tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">সময়</label>
              <input
                type="text"
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                placeholder="৩০ মিনিট"
                className={inputCls}
              />
            </div>
          </div>

          {error && (
            <p className="text-xs text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 rounded-xl px-3 py-2.5">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={generating}
            className="w-full min-h-[48px] px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
          >
            {generating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                প্রশ্নপত্র তৈরি হচ্ছে...
              </>
            ) : (
              <>
                <FileText className="w-4 h-4" />
                প্রশ্নপত্র তৈরি করুন
              </>
            )}
          </button>

          {/* Saved Papers List */}
          {user && savedPapers.length > 0 && (
            <div className="pt-4 border-t border-slate-200 dark:border-[#223330] space-y-2.5">
              <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400">
                সংরক্ষিত প্রশ্নপত্র ({toBengaliDigits(savedPapers.length)})
              </h3>
              <ul className="space-y-1.5">
                {savedPapers.map((sp) => (
                  <li
                    key={sp.id}
                    className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 dark:bg-[#0F1817] px-3 py-2"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setPaper(sp);
                        setQuizMode(false);
                        setQuizSubmitted(false);
                        setSelectedAnswers({});
                        setShowAnswers(false);
                      }}
                      className="text-left text-xs font-semibold truncate hover:text-teal-700 dark:hover:text-teal-300"
                    >
                      {sp.title}
                    </button>
                    {sp.id && (
                      <button
                        type="button"
                        onClick={() => onDeletePaper(sp.id!)}
                        aria-label="মুছুন"
                        className="p-1 text-slate-400 hover:text-rose-600 shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </form>

        {/* Output / Exam Paper Column */}
        <div className="lg:col-span-8 space-y-4">
          {!paper ? (
            <div className="no-print rounded-2xl border border-dashed border-slate-300 dark:border-[#2B403C] bg-white/70 dark:bg-[#131E1C]/60 p-10 md:p-16 text-center space-y-3">
              <FileText className="w-10 h-10 mx-auto text-teal-700/60 dark:text-teal-400/60" />
              <h3 className="text-lg font-bold">আপনার প্রশ্নপত্র এখানে প্রদর্শিত হবে</h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                বাম পাশের ফর্মে শ্রেণি, বিষয় ও অধ্যায় লিখে “প্রশ্নপত্র তৈরি করুন” বাটনে ক্লিক করুন। তৈরি হলে সহজেই প্রিন্ট বা অনলাইন কুইজ পরীক্ষা নিতে পারবেন।
              </p>
            </div>
          ) : (
            <>
              {/* Toolbar */}
              <div className="no-print flex flex-wrap items-center gap-2">
                {mcqQuestions.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuizMode((v) => !v);
                      setQuizSubmitted(false);
                      setSelectedAnswers({});
                    }}
                    className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                      quizMode
                        ? 'bg-amber-600 text-white hover:bg-amber-700'
                        : 'bg-teal-700 text-white hover:bg-teal-800'
                    }`}
                  >
                    <Play className="w-3.5 h-3.5" />
                    {quizMode ? 'প্রশ্নপত্রে ফিরুন' : 'অনলাইনে পরীক্ষা দিন'}
                  </button>
                )}

                {!quizMode && (
                  <button
                    type="button"
                    onClick={() => setShowAnswers((v) => !v)}
                    className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#131E1C] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-[#1C2B28]"
                  >
                    {showAnswers ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    {showAnswers ? 'উত্তর লুকান' : 'উত্তরপত্র দেখুন'}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => window.print()}
                  className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#131E1C] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-[#1C2B28]"
                >
                  <Printer className="w-3.5 h-3.5" />
                  প্রিন্ট / PDF
                </button>

                <button
                  type="button"
                  onClick={handleSave}
                  disabled={saving}
                  className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#131E1C] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-[#1C2B28]"
                >
                  <BookmarkCheck className="w-3.5 h-3.5 text-teal-700 dark:text-teal-300" />
                  {savedNotice ? 'সংরক্ষিত হয়েছে!' : saving ? 'সংরক্ষণ হচ্ছে...' : 'সংরক্ষণ করুন'}
                </button>
              </div>

              {/* Paper Sheet */}
              <div className="print-paper rounded-2xl border border-slate-200 dark:border-[#223330] bg-white dark:bg-[#131E1C] p-6 md:p-8 space-y-6">
                <div className="text-center border-b-2 border-slate-900 dark:border-slate-300 pb-4 space-y-1">
                  {paper.institutionHeader && (
                    <p className="text-base font-bold text-slate-800 dark:text-slate-100">
                      {paper.institutionHeader}
                    </p>
                  )}
                  <h3 className="text-xl md:text-2xl font-bold">{paper.title}</h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    শ্রেণি: {paper.classLevel} · বিষয়: {paper.subject}
                    {paper.topic ? ` · অধ্যায়: ${paper.topic}` : ''}
                  </p>
                  <div className="flex items-center justify-between text-xs font-semibold pt-2 tabular-nums">
                    <span>সময়: {paper.duration || '৩০ মিনিট'}</span>
                    <span>পূর্ণমান: {toBengaliDigits(paper.totalMarks || paper.questions.length)}</span>
                  </div>
                </div>

                {paper.instructions && (
                  <p className="text-xs italic text-slate-600 dark:text-slate-400">
                    নির্দেশনা: {paper.instructions}
                  </p>
                )}

                {quizMode && quizSubmitted && (
                  <div className="rounded-2xl bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <CheckCircle2 className="w-7 h-7 text-teal-700 dark:text-teal-300 shrink-0" />
                      <div>
                        <p className="font-bold text-base text-teal-900 dark:text-teal-100 tabular-nums">
                          আপনার স্কোর: {toBengaliDigits(quizScore)} / {toBengaliDigits(mcqQuestions.length)}
                        </p>
                        <p className="text-xs text-teal-800 dark:text-teal-300">
                          {quizScore === mcqQuestions.length
                            ? 'অসাধারণ! সবগুলো উত্তর সঠিক হয়েছে।'
                            : 'নিচে প্রতিটি প্রশ্নের সঠিক উত্তর ও ব্যাখ্যা দেখে নিন।'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedAnswers({});
                        setQuizSubmitted(false);
                      }}
                      className="min-h-[38px] px-3.5 rounded-xl bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      আবার দিন
                    </button>
                  </div>
                )}

                <ol className="space-y-6">
                  {paper.questions.map((q) => {
                    const userPick = selectedAnswers[q.number];
                    const isMcq = q.type === 'mcq' && Array.isArray(q.options) && q.options.length > 0;
                    if (quizMode && !isMcq) return null;

                    return (
                      <li key={q.number} className="space-y-2.5 text-sm">
                        <div className="flex items-baseline justify-between gap-3">
                          <p className="font-semibold text-base leading-relaxed">
                            {toBengaliDigits(q.number)}। {q.question}
                          </p>
                          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                            ({toBengaliDigits(q.marks)})
                          </span>
                        </div>

                        {q.stem && (
                          <p className="text-sm text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-[#0F1817] rounded-xl p-3.5 leading-relaxed">
                            {q.stem}
                          </p>
                        )}

                        {isMcq && q.options && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pl-2">
                            {q.options.map((opt, idx) => {
                              const picked = userPick === opt;
                              const isCorrect = opt.trim() === q.answer.trim();
                              let style =
                                'border-slate-200 dark:border-[#243734] bg-white dark:bg-[#0F1817]';

                              if (quizMode) {
                                if (quizSubmitted) {
                                  if (isCorrect) {
                                    style =
                                      'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200 font-semibold';
                                  } else if (picked && !isCorrect) {
                                    style =
                                      'border-rose-500 bg-rose-50 dark:bg-rose-950/50 text-rose-900 dark:text-rose-200';
                                  }
                                } else if (picked) {
                                  style =
                                    'border-teal-700 bg-teal-50 dark:bg-teal-950/60 text-teal-900 dark:text-teal-100 font-semibold';
                                }
                              }

                              return quizMode ? (
                                <button
                                  key={`${q.number}-${idx}`}
                                  type="button"
                                  disabled={quizSubmitted}
                                  onClick={() =>
                                    setSelectedAnswers((prev) => ({
                                      ...prev,
                                      [q.number]: opt,
                                    }))
                                  }
                                  className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-left text-sm transition-colors ${style}`}
                                >
                                  <span className="font-semibold mr-2">{BANG_OPT[idx] || idx + 1})</span>
                                  {opt}
                                </button>
                              ) : (
                                <div key={`${q.number}-${idx}`} className="py-0.5 text-sm">
                                  <span className="font-semibold mr-1.5">{BANG_OPT[idx] || idx + 1})</span>
                                  {opt}
                                  {showAnswers && isCorrect && (
                                    <span className="ml-2 text-xs font-bold text-teal-700 dark:text-teal-300">
                                      ✓ সঠিক
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {Array.isArray(q.subQuestions) && q.subQuestions.length > 0 && (
                          <div className="space-y-1.5 pl-4 text-sm text-slate-800 dark:text-slate-200">
                            {q.subQuestions.map((sq, idx) => (
                              <p key={idx}>{sq}</p>
                            ))}
                          </div>
                        )}

                        {((!quizMode && showAnswers) || (quizMode && quizSubmitted)) && (
                          <div className="rounded-xl bg-slate-50 dark:bg-[#0F1817] border border-slate-200 dark:border-[#223330] p-3 text-xs space-y-1">
                            <p className="font-semibold text-teal-800 dark:text-teal-300">
                              উত্তর: {q.answer}
                            </p>
                            {q.explanation && (
                              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                                ব্যাখ্যা: {q.explanation}
                              </p>
                            )}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ol>

                {quizMode && !quizSubmitted && mcqQuestions.length > 0 && (
                  <div className="pt-4 border-t border-slate-200 dark:border-[#223330] flex justify-end">
                    <button
                      type="button"
                      onClick={() => setQuizSubmitted(true)}
                      className="min-h-[46px] px-6 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold"
                    >
                      পরীক্ষা জমা দিন
                    </button>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
