import { useMemo, useState } from 'react';
import { ModalBackButton } from './ModalBackButton';
import {
  BookOpen,
  Check,
  Copy,
  Crown,
  Download,
  ExternalLink,
  FileDown,
  FileText,
  Lock,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  APP_BRAND_NAME,
  CLASS_LEVELS,
  MATERIAL_LABELS,
  toBengaliDigits,
  type MaterialType,
  type StudyNote,
} from '../types';
import { IMAGE_ASSETS } from '../data/seedData';
import { saveBlobFile } from '../utils/fileExport';
import { exportNoteToDocx, exportNoteToPdf } from '../utils/exportNote';

export interface NewNoteInput {
  title: string;
  classLevel: string;
  subject: string;
  materialType: MaterialType;
  authorName: string;
  summary: string;
  contentText: string;
  resourceUrl: string;
}

interface Props {
  notes: StudyNote[];
  user: User | null;
  isAdmin: boolean;
  hasProAccess: boolean;
  onAddNote: (data: NewNoteInput) => Promise<void>;
  onDeleteNote: (id: string) => Promise<void>;
  onRequireLogin: () => void;
  onOpenPayment: () => void;
  onNotify?: (msg: string) => void;
}

export function NotesView({
  notes,
  user,
  isAdmin,
  hasProAccess,
  onAddNote,
  onDeleteNote,
  onOpenPayment,
  onNotify,
}: Props) {
  const [selectedClass, setSelectedClass] = useState('সকল শ্রেণি');
  const [selectedType, setSelectedType] = useState<'all' | MaterialType>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeNote, setActiveNote] = useState<StudyNote | null>(null);
  const [printNote, setPrintNote] = useState<StudyNote | null>(null);
  const [exportingPdfId, setExportingPdfId] = useState<string | null>(null);
  const [exportingDocxId, setExportingDocxId] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [proGateTitle, setProGateTitle] = useState<string | null>(null);

  function requirePro(itemTitle?: string): boolean {
    if (hasProAccess || isAdmin) return true;
    setProGateTitle(itemTitle || 'এই স্টাডি ম্যাটেরিয়াল');
    return false;
  }

  // Add Form State
  const [title, setTitle] = useState('');
  const [classLevel, setClassLevel] = useState('৯ম-১০ম (SSC)');
  const [subject, setSubject] = useState('');
  const [materialType, setMaterialType] = useState<MaterialType>('lecture_sheet');
  const [authorName, setAuthorName] = useState('');
  const [summary, setSummary] = useState('');
  const [contentText, setContentText] = useState('');
  const [resourceUrl, setResourceUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return notes.filter((n) => {
      if (selectedClass !== 'সকল শ্রেণি' && n.classLevel !== selectedClass) return false;
      if (selectedType !== 'all' && n.materialType !== selectedType) return false;
      if (!q) return true;
      return (
        n.title.toLowerCase().includes(q) ||
        n.subject.toLowerCase().includes(q) ||
        (n.summary || '').toLowerCase().includes(q) ||
        n.classLevel.toLowerCase().includes(q)
      );
    });
  }, [notes, selectedClass, selectedType, searchQuery]);

  const [pickedFileInfo, setPickedFileInfo] = useState('');

  function handleOpenAdd() {
    setAuthorName(user?.displayName || '');
    setPickedFileInfo('');
    setFormError('');
    setShowAddForm(true);
  }

  function formatFileSize(bytes: number): string {
    if (bytes < 1024) return `${toBengaliDigits(bytes)} B`;
    if (bytes < 1024 * 1024) return `${toBengaliDigits((bytes / 1024).toFixed(1))} KB`;
    return `${toBengaliDigits((bytes / (1024 * 1024)).toFixed(2))} MB`;
  }

  function handleFilePick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError('');

    const lowerName = file.name.toLowerCase();
    const isTextFile =
      file.type.startsWith('text/') ||
      lowerName.endsWith('.txt') ||
      lowerName.endsWith('.md') ||
      lowerName.endsWith('.csv');

    if (!title.trim()) {
      setTitle(file.name.replace(/\.[^/.]+$/, ''));
    }

    if (isTextFile) {
      if (file.size > 200 * 1024) {
        setFormError(
          'টেক্সট ফাইলটি ২০০ KB-এর বেশি। ছোট .txt/.md ফাইল দিন অথবা Google Drive/PDF লিংক যুক্ত করুন।'
        );
        e.target.value = '';
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const txt = typeof reader.result === 'string' ? reader.result : '';
        setContentText(txt.slice(0, 14500));
        setPickedFileInfo(`লোড হয়েছে: ${file.name} (${formatFileSize(file.size)})`);
      };
      reader.readAsText(file);
    } else {
      const infoLine = `সংযুক্ত ফাইল: ${file.name} (${formatFileSize(file.size)})`;
      setPickedFileInfo(
        `${infoLine} — অন্যদের সাথে শেয়ার করতে ফাইলটি Google Drive-এ আপলোড করে লিংকটি নিচে দিন।`
      );
      setSummary((prev) =>
        prev.trim() ? `${prev.trim()} · ${infoLine}`.slice(0, 1000) : infoLine
      );
      setContentText((prev) =>
        prev.trim()
          ? prev
          : `${infoLine}\n\n(নোট: মোবাইল ফোনে নির্বাচিত PDF/ছবি ফাইলটি বড় হওয়ায় সরাসরি অনলাইনে সংরক্ষণ করা হয়নি। সবার সাথে শেয়ার করতে Google Drive লিংক যুক্ত করুন।)`
      );
    }
    e.target.value = '';
  }

  async function handleSubmitNote(e: React.FormEvent) {
    e.preventDefault();
    if (title.trim().length < 2 || subject.trim().length < 2) {
      setFormError('শিরোনাম ও বিষয়ের নাম অবশ্যই লিখুন।');
      return;
    }
    if (!contentText.trim() && !resourceUrl.trim()) {
      setFormError('নোটের লেখা লিখুন অথবা PDF/Google Drive লিংক যুক্ত করুন।');
      return;
    }
    if (resourceUrl.trim() && !/^https?:\/\//i.test(resourceUrl.trim())) {
      setFormError('লিংকটি অবশ্যই https:// দিয়ে শুরু হতে হবে।');
      return;
    }

    setFormError('');
    setSaving(true);
    try {
      await onAddNote({
        title: title.trim().slice(0, 180),
        classLevel,
        subject: subject.trim().slice(0, 80),
        materialType,
        authorName: (authorName.trim() || user?.displayName || 'শিক্ষক').slice(0, 100),
        summary: summary.trim().slice(0, 1000),
        contentText: contentText.trim().slice(0, 15000),
        resourceUrl: resourceUrl.trim().slice(0, 500),
      });
      setTitle('');
      setSubject('');
      setSummary('');
      setContentText('');
      setResourceUrl('');
      setPickedFileInfo('');
      setShowAddForm(false);
    } catch {
      setFormError('নোট সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।');
    } finally {
      setSaving(false);
    }
  }

  async function handleCopyNote(note: StudyNote) {
    if (!requirePro(note.title)) return;
    const text = `${note.title}\nশ্রেণি: ${note.classLevel} | বিষয়: ${note.subject}\n\n${note.summary || ''}\n\n${note.contentText || ''}`.trim();
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(note.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // ignore clipboard errors
    }
  }

  function handleDownloadTxt(note: StudyNote) {
    if (!requirePro(note.title)) return;
    const content = `${note.title}\nশ্রেণি: ${note.classLevel}\nবিষয়: ${note.subject}\nলেখক: ${note.authorName || ''}\n\n${note.summary || ''}\n\n${note.contentText || ''}\n`;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const safeName = `${note.title.slice(0, 40).replace(/[\\/:*?"<>|\s]+/g, '_')}.txt`;
    void saveBlobFile(blob, safeName, note.title);
  }

  async function handleDownloadPdf(note: StudyNote) {
    if (!requirePro(note.title)) return;
    if (exportingPdfId) return;
    setExportingPdfId(note.id);
    try {
      const result = await exportNoteToPdf(note);
      onNotify?.(
        result === 'shared'
          ? 'PDF ফাইল শেয়ার/সেভ শিট খোলা হয়েছে।'
          : 'PDF ফাইল সরাসরি ডাউনলোড হয়েছে!'
      );
    } catch {
      onNotify?.('সরাসরি PDF তৈরি করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।');
      // Quiet fallback print only if canvas fails unexpectedly
      setPrintNote(note);
      window.setTimeout(() => {
        try {
          window.print();
        } finally {
          window.setTimeout(() => setPrintNote(null), 5000);
        }
      }, 150);
    } finally {
      setExportingPdfId(null);
    }
  }

  async function handleDownloadDocx(note: StudyNote) {
    if (!requirePro(note.title)) return;
    if (exportingDocxId) return;
    setExportingDocxId(note.id);
    try {
      const result = await exportNoteToDocx(note);
      onNotify?.(
        result === 'shared'
          ? 'DOCX ফাইল শেয়ার/সেভ শিট খোলা হয়েছে।'
          : 'DOCX ফাইল সফলভাবে ডাউনলোড হয়েছে!'
      );
    } catch (err) {
      console.error('Note DOCX export error:', err);
      onNotify?.('DOCX ফাইল তৈরি করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।');
    } finally {
      setExportingDocxId(null);
    }
  }

  const inputCls =
    'w-full min-h-[44px] rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-white dark:bg-[#0D1A13] px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600';

  return (
    <>
      <section className="no-print space-y-6">
      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-emerald-950 text-white min-h-[180px] flex items-end border border-emerald-500/30 shadow-lg">
        <img
          src={IMAGE_ASSETS.notes}
          alt="লেকচার শীট ও নোটস লাইব্রেরি"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover opacity-50"
        />
        <div className="absolute inset-0 bg-gradient-to-tr from-[#052E16]/92 via-[#065F46]/70 to-[#15803D]/35" />
        <div className="relative z-10 p-6 md:p-8 flex flex-col md:flex-row md:items-end justify-between gap-4 w-full">
          <div className="space-y-1.5 max-w-xl">
            <p className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-400/20 border border-emerald-300/35 text-xs font-bold text-emerald-200">
              শ্রেণিভিত্তিক শিক্ষা ভান্ডার
            </p>
            <h2 className="text-2xl md:text-3xl font-bold tracking-tight">
              লেকচার শীট, বই ও হ্যান্ডনোট লাইব্রেরি
            </h2>
            <p className="text-sm text-emerald-50/90">
              ৬ষ্ঠ থেকে বিশ্ববিদ্যালয় ভর্তি পর্যন্ত প্রয়োজনীয় নোটস, সাজেশন ও লেকচার শীট পড়ুন, ডাউনলোড করুন বা নিজস্ব নোট যুক্ত করুন।
            </p>
          </div>
          <button
            type="button"
            onClick={handleOpenAdd}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-green-500 hover:from-emerald-400 hover:to-green-400 text-slate-950 text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 shadow"
          >
            <Plus className="w-4 h-4" />
            নোট / শীট আপলোড করুন
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-emerald-600 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="বিষয়, অধ্যায় বা নোটের নাম খুঁজুন..."
              className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-emerald-200 dark:border-emerald-900/55 bg-white dark:bg-[#0D1A13] text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <select
            value={selectedClass}
            onChange={(e) => setSelectedClass(e.target.value)}
            aria-label="শ্রেণি নির্বাচন করুন"
            className="min-h-[44px] sm:w-56 rounded-xl border border-emerald-200 dark:border-emerald-900/55 bg-white dark:bg-[#0D1A13] px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
          >
            {CLASS_LEVELS.map((cl) => (
              <option key={cl} value={cl}>
                {cl}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {(
            [
              { id: 'all', label: 'সব ধরন' },
              { id: 'lecture_sheet', label: 'লেকচার শীট' },
              { id: 'handnote', label: 'হ্যান্ডনোট' },
              { id: 'book', label: 'বই / PDF' },
              { id: 'suggestion', label: 'সাজেশন' },
              { id: 'model_test', label: 'মডেল টেস্ট' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSelectedType(tab.id)}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                selectedType === tab.id
                  ? 'bg-gradient-to-r from-emerald-700 to-green-600 text-white shadow-xs'
                  : 'bg-white dark:bg-[#0D1A13] border border-emerald-200/80 dark:border-emerald-900/50 text-emerald-900 dark:text-emerald-200 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Results Count */}
      <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
        মোট {toBengaliDigits(filteredNotes.length)}টি স্টাডি ম্যাটেরিয়াল পাওয়া গেছে
      </p>

      {/* Notes Grid */}
      {filteredNotes.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-[#223330] bg-white dark:bg-[#131E1C] p-10 text-center space-y-2">
          <BookOpen className="w-8 h-8 mx-auto text-slate-400" />
          <p className="font-semibold">কোনো নোট পাওয়া যায়নি</p>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            ফিল্টার পরিবর্তন করুন অথবা নতুন একটি লেকচার শীট যুক্ত করুন।
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredNotes.map((note) => (
            <article
              key={note.id}
              className="rounded-2xl border border-emerald-100 dark:border-emerald-900/45 bg-white dark:bg-[#0D1A13] p-5 flex flex-col justify-between gap-4 hover:border-emerald-500/70 dark:hover:border-emerald-500/60 shadow-xs hover:shadow-md transition-all"
            >
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-bold text-emerald-700 dark:text-emerald-300">
                    {MATERIAL_LABELS[note.materialType]}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{note.classLevel}</span>
                  <span aria-hidden="true">·</span>
                  <span>{note.subject}</span>
                </div>
                <h3 className="text-base font-bold leading-snug text-slate-900 dark:text-slate-100">
                  {note.title}
                </h3>
                {note.summary && (
                  <p className="text-sm text-slate-600 dark:text-slate-300 line-clamp-3 leading-relaxed">
                    {note.summary}
                  </p>
                )}
              </div>

              <div className="pt-3 border-t border-emerald-100/80 dark:border-emerald-900/35 space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="truncate">{note.authorName || 'শিক্ষক'}</span>
                  {note.resourceUrl && (
                    hasProAccess || isAdmin ? (
                      <a
                        href={note.resourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-emerald-700 dark:text-emerald-300 font-semibold inline-flex items-center gap-1 hover:underline shrink-0"
                      >
                        <ExternalLink className="w-3 h-3" />
                        ড্রাইভ লিংক
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => requirePro(note.title)}
                        className="text-amber-700 dark:text-amber-300 font-semibold inline-flex items-center gap-1 hover:underline shrink-0"
                      >
                        <Lock className="w-3 h-3" />
                        ড্রাইভ (প্রো)
                      </button>
                    )
                  )}
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (!requirePro(note.title)) return;
                      setActiveNote(note);
                    }}
                    className={`min-h-[36px] px-2.5 rounded-lg text-[11px] font-bold inline-flex items-center justify-center gap-1 transition-colors ${
                      hasProAccess || isAdmin
                        ? 'btn-cta-hover bg-gradient-to-r from-emerald-700 to-green-600 hover:from-emerald-800 hover:to-green-700 text-white'
                        : 'border border-amber-400/80 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/40'
                    }`}
                  >
                    {!(hasProAccess || isAdmin) && <Lock className="w-3 h-3 shrink-0" />}
                    পড়ুন
                  </button>
                  <button
                    type="button"
                    disabled={exportingPdfId === note.id}
                    onClick={() => void handleDownloadPdf(note)}
                    className={`min-h-[36px] px-2 rounded-lg disabled:opacity-60 text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-colors ${
                      hasProAccess || isAdmin
                        ? 'bg-rose-600 hover:bg-rose-700 text-white'
                        : 'border border-amber-400/80 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/40'
                    }`}
                  >
                    {hasProAccess || isAdmin ? (
                      <FileDown className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <Lock className="w-3 h-3 shrink-0" />
                    )}
                    {exportingPdfId === note.id ? '...' : 'PDF'}
                  </button>
                  <button
                    type="button"
                    disabled={exportingDocxId === note.id}
                    onClick={() => void handleDownloadDocx(note)}
                    title={hasProAccess || isAdmin ? 'Word (.docx) ডাউনলোড করুন' : 'প্রো ইউজারদের জন্য DOCX ডাউনলোড'}
                    className={`min-h-[36px] px-2 rounded-lg text-[11px] font-bold inline-flex items-center justify-center gap-1 transition-colors ${
                      hasProAccess || isAdmin
                        ? 'bg-blue-600 hover:bg-blue-700 text-white'
                        : 'border border-amber-400/80 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/40'
                    }`}
                  >
                    {hasProAccess || isAdmin ? (
                      <FileText className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <Lock className="w-3 h-3 shrink-0" />
                    )}
                    {exportingDocxId === note.id ? '...' : 'DOCX'}
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Reader Modal */}
      {activeNote && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/55 backdrop-blur-sm p-0 md:p-6 overflow-hidden"
          role="dialog"
          aria-modal="true"
          onClick={() => setActiveNote(null)}
        >
          <div
            className="animate-sheet-up w-full max-w-full min-w-0 md:max-w-2xl max-h-[90dvh] overflow-y-auto overflow-x-hidden rounded-t-3xl md:rounded-3xl bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#223330] p-4 sm:p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex items-start gap-2.5 min-w-0">
                <ModalBackButton onClick={() => setActiveNote(null)} />
                <div className="space-y-1 min-w-0">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {MATERIAL_LABELS[activeNote.materialType]} · {activeNote.classLevel} · {activeNote.subject}
                  </p>
                  <h3 className="text-lg sm:text-xl font-bold leading-snug">{activeNote.title}</h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveNote(null)}
                aria-label="বন্ধ করুন"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-[#1C2B28] shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {activeNote.summary && (
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {activeNote.summary}
              </p>
            )}

            {activeNote.contentText && (
              <div className="rounded-2xl bg-slate-50 dark:bg-[#0E1715] border border-slate-200 dark:border-[#223330] p-4 text-sm leading-7 whitespace-pre-wrap text-slate-800 dark:text-slate-200">
                {activeNote.contentText}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-[#223330]">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={exportingPdfId === activeNote.id}
                  onClick={() => void handleDownloadPdf(activeNote)}
                  className="btn-cta-hover min-h-[40px] px-3.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <FileDown className="w-4 h-4" />
                  {exportingPdfId === activeNote.id ? 'PDF তৈরি হচ্ছে...' : 'PDF ডাউনলোড'}
                </button>
                <button
                  type="button"
                  disabled={exportingDocxId === activeNote.id}
                  onClick={() => void handleDownloadDocx(activeNote)}
                  className={`min-h-[40px] px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 ${
                    hasProAccess
                      ? 'bg-blue-600 hover:bg-blue-700 text-white'
                      : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                  }`}
                >
                  {hasProAccess ? <FileText className="w-4 h-4" /> : <Crown className="w-4 h-4" />}
                  {exportingDocxId === activeNote.id
                    ? 'তৈরি হচ্ছে...'
                    : hasProAccess
                    ? 'DOCX ডাউনলোড'
                    : 'DOCX (প্রো)'}
                </button>
                {activeNote.contentText && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleCopyNote(activeNote)}
                      className="min-h-[40px] px-3.5 rounded-xl bg-slate-100 dark:bg-[#1C2B28] hover:bg-slate-200 dark:hover:bg-[#243734] text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      {copiedId === activeNote.id ? <Check className="w-4 h-4 text-teal-600" /> : <Copy className="w-4 h-4" />}
                      {copiedId === activeNote.id ? 'কপি হয়েছে' : 'কপি'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadTxt(activeNote)}
                      className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-[#2B403C] text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Download className="w-4 h-4" />
                      .txt
                    </button>
                  </>
                )}
                {activeNote.resourceUrl && (
                  <a
                    href={activeNote.resourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[40px] px-3.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-4 h-4" />
                    PDF / ড্রাইভ খুলুন
                  </a>
                )}
              </div>

              {(activeNote.id.startsWith('local-') ||
                (isAdmin && activeNote.isSample) ||
                (!activeNote.isSample && user && (activeNote.uploaderId === user.uid || isAdmin))) && (
                <button
                  type="button"
                  onClick={async () => {
                    await onDeleteNote(activeNote.id);
                    setActiveNote(null);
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

      {/* Pro Required Dialog for reading / downloading full notes */}
      {proGateTitle && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-sm p-5"
          role="alertdialog"
          aria-modal="true"
          onClick={() => setProGateTitle(null)}
        >
          <div
            className="relative animate-sheet-up w-full max-w-sm rounded-3xl bg-white dark:bg-[#131E1C] border border-amber-300/80 dark:border-amber-700/60 p-6 space-y-4 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <ModalBackButton
              onClick={() => setProGateTitle(null)}
              className="absolute top-3 left-3"
            />
            <div className="mx-auto w-12 h-12 rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 flex items-center justify-center">
              <Crown className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                প্রো প্যাকেজ আবশ্যক
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                “{proGateTitle}” এর মূল নোট/শীট/সাজেশন খুলে পড়তে বা ডাউনলোড করতে প্রো প্যাকেজ চালু করুন। তালিকা ও শিরোনাম দেখা সবার জন্য উন্মুক্ত।
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setProGateTitle(null)}
                className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-[#2B403C] text-xs font-semibold hover:bg-slate-50 dark:hover:bg-[#1C2B28]"
              >
                পরে দেখব
              </button>
              <button
                type="button"
                onClick={() => {
                  setProGateTitle(null);
                  onOpenPayment();
                }}
                className="min-h-[42px] px-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 text-xs font-extrabold inline-flex items-center justify-center gap-1"
              >
                <Crown className="w-3.5 h-3.5" />
                প্রো চালু করুন
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Upload Modal */}
      {showAddForm && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/55 backdrop-blur-sm p-0 md:p-6 overflow-hidden"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="animate-sheet-up w-full max-w-full min-w-0 md:max-w-2xl max-h-[92dvh] overflow-y-auto overflow-x-hidden rounded-t-3xl md:rounded-3xl bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#223330]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 z-10 flex items-center justify-between gap-2.5 px-4 sm:px-5 py-4 bg-white/95 dark:bg-[#131E1C]/95 backdrop-blur border-b border-slate-200 dark:border-[#223330]">
              <div className="flex items-center gap-2.5 min-w-0">
                <ModalBackButton onClick={() => setShowAddForm(false)} />
                <h3 className="text-base sm:text-lg font-bold truncate">নতুন লেকচার শীট / নোট আপলোড করুন</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                aria-label="বন্ধ করুন"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-[#1C2B28]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitNote} className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold mb-1.5">শিরোনাম *</label>
                  <input
                    type="text"
                    required
                    maxLength={180}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="যেমন: ৯ম-১০ম শ্রেণি জীববিজ্ঞান — কোষ বিভাজন শীট"
                    className={inputCls}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1.5">শ্রেণি *</label>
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
                  <label className="block text-xs font-semibold mb-1.5">ম্যাটেরিয়ালের ধরন *</label>
                  <select
                    value={materialType}
                    onChange={(e) => setMaterialType(e.target.value as MaterialType)}
                    className={inputCls}
                  >
                    {(Object.keys(MATERIAL_LABELS) as MaterialType[]).map((key) => (
                      <option key={key} value={key}>
                        {MATERIAL_LABELS[key]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1.5">বিষয় *</label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="যেমন: গণিত, পদার্থবিজ্ঞান, বাংলা"
                    className={inputCls}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1.5">শিক্ষক / লেখকের নাম</label>
                  <input
                    type="text"
                    maxLength={100}
                    value={authorName}
                    onChange={(e) => setAuthorName(e.target.value)}
                    placeholder="আপনার নাম"
                    className={inputCls}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold mb-1.5">সংক্ষিপ্ত বিবরণ</label>
                  <input
                    type="text"
                    maxLength={1000}
                    value={summary}
                    onChange={(e) => setSummary(e.target.value)}
                    placeholder="এই শীট বা বইটিতে কী কী অধ্যায় রয়েছে..."
                    className={inputCls}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold mb-1.5">PDF / Google Drive লিংক (ঐচ্ছিক)</label>
                  <input
                    type="url"
                    maxLength={500}
                    value={resourceUrl}
                    onChange={(e) => setResourceUrl(e.target.value)}
                    placeholder="https://drive.google.com/..."
                    className={inputCls}
                  />
                </div>

                <div className="sm:col-span-2 space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <label className="text-xs font-semibold">
                      ফাইল নির্বাচন করুন অথবা নোটের লেখা লিখুন
                    </label>
                    <label className="cursor-pointer min-h-[44px] px-4 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 inline-flex items-center justify-center gap-2 text-xs font-semibold transition-colors">
                      <Upload className="w-4 h-4 shrink-0" />
                      ফাইল বাছুন (.txt, .md, .csv, PDF, ছবি)
                      <input
                        type="file"
                        accept=".txt,.md,.csv,.pdf,image/*,text/plain"
                        onChange={handleFilePick}
                        className="sr-only"
                      />
                    </label>
                  </div>
                  {pickedFileInfo && (
                    <p className="text-xs text-emerald-800 dark:text-emerald-200 bg-emerald-50/80 dark:bg-emerald-950/40 rounded-xl px-3 py-2">
                      {pickedFileInfo}
                    </p>
                  )}
                  <textarea
                    rows={6}
                    maxLength={15000}
                    value={contentText}
                    onChange={(e) => setContentText(e.target.value)}
                    placeholder="এখানে আপনার লেকচার নোট, সূত্রাবলি বা সাজেশন পেস্ট করুন..."
                    className="w-full rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-white dark:bg-[#0D1A13] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              </div>

              {formError && (
                <p className="text-sm text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 rounded-xl px-3.5 py-2.5">
                  {formError}
                </p>
              )}

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 dark:border-[#2B403C] text-sm font-semibold"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[44px] px-6 py-2 rounded-xl bg-gradient-to-r from-emerald-700 to-green-600 hover:from-emerald-800 hover:to-green-700 disabled:opacity-60 text-white text-sm font-bold"
                >
                  {saving ? 'আপলোড হচ্ছে...' : 'প্রকাশ করুন'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>

      {/* Dedicated A4 Print-to-PDF Layout (Crisp Bengali Unicode rendering) */}
      {printNote && (
        <article className="hidden print:block print-paper bg-white text-black px-2 py-2 space-y-4">
          <header className="text-center border-b-2 border-teal-800 pb-3 space-y-1">
            <p className="text-xs font-bold text-teal-800 tracking-wide">
              {APP_BRAND_NAME} — স্টাডি নোটস ও লেকচার শীট
            </p>
            <h1 className="text-xl font-bold text-black leading-snug">
              {printNote.title}
            </h1>
            <p className="text-xs text-slate-700">
              {MATERIAL_LABELS[printNote.materialType]} · {printNote.classLevel} · {printNote.subject}
              {printNote.authorName ? ` · লেখক: ${printNote.authorName}` : ''}
            </p>
          </header>

          {printNote.summary && (
            <div className="rounded-lg border border-teal-700/40 bg-teal-50/70 px-4 py-2.5 text-sm leading-relaxed text-slate-900">
              <strong className="text-teal-900">সারসংক্ষেপ: </strong>
              {printNote.summary}
            </div>
          )}

          {printNote.contentText && (
            <div className="text-[11pt] leading-[1.7] whitespace-pre-wrap text-black">
              {printNote.contentText}
            </div>
          )}

          {printNote.resourceUrl && (
            <p className="text-xs text-slate-700 border-t border-slate-300 pt-2 break-all">
              <strong>সংযুক্ত রিসোর্স লিংক:</strong> {printNote.resourceUrl}
            </p>
          )}

          <footer className="text-center text-[9pt] text-slate-500 border-t border-slate-300 pt-2 mt-6">
            {APP_BRAND_NAME} · রাজশাহী, বাংলাদেশ
          </footer>
        </article>
      )}
    </>
  );
}
