import { useEffect, useMemo, useState } from 'react';
import {
  BookmarkCheck,
  CheckCircle2,
  Columns2,
  Eye,
  EyeOff,
  FileDown,
  FileText,
  Loader2,
  PencilLine,
  Play,
  Printer,
  RotateCcw,
  Rows3,
  Shuffle,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  CLASS_LEVELS,
  toBengaliDigits,
  type GeneratedQuestion,
  type PaperFolder,
  type QuestionPaper,
} from '../types';
import { buildOfflineQuestionPaper } from '../data/offlineQuestions';
import { exportQuestionPaperDocx } from '../utils/exportDocx';
import { isNativeCapacitor, saveBlobFile } from '../utils/fileExport';
import { PaperFoldersPanel } from './PaperFoldersPanel';

interface Props {
  user: User | null;
  savedPapers: QuestionPaper[];
  onSavePaper: (paper: QuestionPaper) => Promise<string | undefined>;
  onDeletePaper: (id: string) => Promise<void>;
  onRequireLogin: () => void;
}

const BANG_OPT = ['ক', 'খ', 'গ', 'ঘ'];
const SET_OPTIONS = ['ক', 'খ', 'গ', 'ঘ', ''] as const;
const FOLDERS_KEY = 'rajshahi_paper_folders_v1';
const LOCAL_PAPERS_ARCHIVE_KEY = 'rajshahi_local_papers_meta_v1';
const IMPORTED_PAPERS_KEY = 'rajshahi_imported_papers_v1';

type FontChoice = 'Bornomala' | 'Noto Sans Bengali' | 'Hind Siliguri';

function readFolders(): PaperFolder[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(FOLDERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PaperFolder[]) : [];
  } catch {
    return [];
  }
}

function writeFolders(items: PaperFolder[]) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(FOLDERS_KEY, JSON.stringify(items));
  } catch {
    // ignore storage errors
  }
}

function readFolderMetaMap(): Record<string, { folderId?: string; folderName?: string; setCode?: string }> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(LOCAL_PAPERS_ARCHIVE_KEY);
    if (!raw) return {};
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function writeFolderMetaMap(map: Record<string, { folderId?: string; folderName?: string; setCode?: string }>) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LOCAL_PAPERS_ARCHIVE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

function readImportedPapers(): QuestionPaper[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(IMPORTED_PAPERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as QuestionPaper[]) : [];
  } catch {
    return [];
  }
}

function writeImportedPapers(items: QuestionPaper[]) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(IMPORTED_PAPERS_KEY, JSON.stringify(items));
  } catch {
    // ignore storage errors
  }
}

function getOptionGridClass(options: string[], columnLayout: 1 | 2): string {
  const maxLen = Math.max(...options.map((o) => o.trim().length), 0);
  if (columnLayout === 1) {
    if (maxLen <= 14) return 'grid-cols-2 sm:grid-cols-4';
    if (maxLen <= 32) return 'grid-cols-1 sm:grid-cols-2';
    return 'grid-cols-1';
  }
  if (maxLen <= 7) return 'grid-cols-4';
  if (maxLen <= 22) return 'grid-cols-2';
  return 'grid-cols-1';
}

function getCorrectOptionLabel(q: GeneratedQuestion): string {
  if (!Array.isArray(q.options) || q.options.length === 0) return q.answer;
  const idx = q.options.findIndex((o) => o.trim() === q.answer.trim());
  if (idx >= 0) return BANG_OPT[idx] || String(idx + 1);
  return q.answer;
}

function shuffleQuestionsPreserveGroups(questions: GeneratedQuestion[]): GeneratedQuestion[] {
  const mcqs = questions.filter((q) => q.type === 'mcq');
  const others = questions.filter((q) => q.type !== 'mcq');

  // Group linked context MCQs together so shared stems never detach
  const units: GeneratedQuestion[][] = [];
  const groupMap = new Map<string, GeneratedQuestion[]>();
  for (const q of mcqs) {
    if (q.groupId) {
      let arr = groupMap.get(q.groupId);
      if (!arr) {
        arr = [];
        groupMap.set(q.groupId, arr);
        units.push(arr);
      }
      arr.push(q);
    } else {
      units.push([q]);
    }
  }

  // Fisher-Yates shuffle units
  for (let i = units.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [units[i], units[j]] = [units[j], units[i]];
  }

  // Flatten and renumber sequentially, updating "X ও Y নং প্রশ্নের উত্তর দাও" text inside context stems!
  const out: GeneratedQuestion[] = [];
  let num = 1;
  for (const unit of units) {
    const startNum = num;
    const endNum = num + unit.length - 1;
    unit.forEach((q, idx) => {
      let updatedStem = q.stem;
      if (idx === 0 && unit.length > 1 && updatedStem && q.groupId) {
        updatedStem = updatedStem.replace(
          /পড়ে\s+[০-৯0-9\s,ও]+নং\s+প্রশ্নের/,
          `পড়ে ${toBengaliDigits(startNum)} ও ${toBengaliDigits(endNum)} নং প্রশ্নের`
        );
      }
      // Also shuffle options for simple MCQs (never for multi i/ii/iii where option order is standard)
      let options = q.options;
      if (q.mcqSubType !== 'multi' && Array.isArray(q.options) && q.options.length === 4) {
        options = [...q.options];
        for (let k = options.length - 1; k > 0; k--) {
          const r = Math.floor(Math.random() * (k + 1));
          [options[k], options[r]] = [options[r], options[k]];
        }
      }
      out.push({ ...q, number: num++, stem: updatedStem, options });
    });
  }

  for (const q of others) {
    out.push({ ...q, number: num++ });
  }
  return out;
}

export function QuestionGeneratorView({
  savedPapers,
  onSavePaper,
  onDeletePaper,
}: Props) {
  // Institution folders state (persistent free local archive + Drive links + JSON backup)
  const [folders, setFolders] = useState<PaperFolder[]>(() => readFolders());
  const [activeFolderId, setActiveFolderId] = useState('');
  const [folderMetaMap, setFolderMetaMap] = useState(() => readFolderMetaMap());
  const [importedExtras, setImportedExtras] = useState<QuestionPaper[]>(() => readImportedPapers());

  // Form basics
  const [institutionHeader, setInstitutionHeader] = useState('');
  const [classLevel, setClassLevel] = useState('৯ম-১০ম (SSC)');
  const [subject, setSubject] = useState('গণিত');
  const [subjectCode, setSubjectCode] = useState('১০৯');
  const [topic, setTopic] = useState('ত্রিকোণমিতি ও পরিমিতি');
  const [difficulty, setDifficulty] = useState('মাঝারি');
  const [duration, setDuration] = useState('৩০ মিনিট');

  // Granular Smart Question Breakdown
  const [simpleMcqCount, setSimpleMcqCount] = useState(14);
  const [multiMcqCount, setMultiMcqCount] = useState(4);
  const [contextMcqCount, setContextMcqCount] = useState(2);
  const [shortCount, setShortCount] = useState(0);
  const [cqCount, setCqCount] = useState(0);
  const [includeAnswerKey, setIncludeAnswerKey] = useState(true);
  const [answerKeyNewPage, setAnswerKeyNewPage] = useState(false);

  // Authentic A4 board exam print/export preferences
  const [columnLayout, setColumnLayout] = useState<1 | 2>(2);
  const [fontFamily, setFontFamily] = useState<FontChoice>('Bornomala');
  const [fontSizePt, setFontSizePt] = useState(9.5);
  const [marginMm, setMarginMm] = useState(9);
  const [setCode, setSetCode] = useState<(typeof SET_OPTIONS)[number]>('ক');
  const [showStudentLine, setShowStudentLine] = useState(true);
  const [footerNote, setFooterNote] = useState('');

  const [generating, setGenerating] = useState(false);
  const [exportingDocx, setExportingDocx] = useState(false);
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [backendUnavailable, setBackendUnavailable] = useState(false);
  const [paper, setPaper] = useState<QuestionPaper | null>(null);
  const [showAnswers, setShowAnswers] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  // Interactive Quiz mode
  const [quizMode, setQuizMode] = useState(false);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, string>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);

  // Merge local folder metadata onto saved papers (so Firestore papers stay linked to folders too)
  const mergedSavedPapers = useMemo(() => {
    const all = [...importedExtras, ...savedPapers];
    const seen = new Set<string>();
    return all
      .filter((p) => {
        const key = p.id || `${p.title}-${p.subject}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .map((p) => {
        const meta = p.id ? folderMetaMap[p.id] : undefined;
        return meta ? { ...p, ...meta } : p;
      });
  }, [savedPapers, importedExtras, folderMetaMap]);

  useEffect(() => {
    if (!statusMsg) return;
    const t = setTimeout(() => setStatusMsg(''), 3200);
    return () => clearTimeout(t);
  }, [statusMsg]);

  const totalMcqPlanned = simpleMcqCount + multiMcqCount + contextMcqCount;
  const totalQuestionsPlanned = totalMcqPlanned + shortCount + cqCount;
  const totalMarksPlanned = totalMcqPlanned * 1 + shortCount * 2 + cqCount * 10;

  function applyPreset(preset: 'ssc_full' | 'mcq_20' | 'mcq_30' | 'class_test' | 'cq_only') {
    if (preset === 'ssc_full') {
      setSimpleMcqCount(20);
      setMultiMcqCount(6);
      setContextMcqCount(4);
      setShortCount(0);
      setCqCount(4);
      setDuration('৩ ঘণ্টা');
      setColumnLayout(2);
      setFontSizePt(9);
    } else if (preset === 'mcq_30') {
      setSimpleMcqCount(20);
      setMultiMcqCount(6);
      setContextMcqCount(4);
      setShortCount(0);
      setCqCount(0);
      setDuration('৩০ মিনিট');
      setColumnLayout(2);
      setFontSizePt(9);
    } else if (preset === 'mcq_20') {
      setSimpleMcqCount(14);
      setMultiMcqCount(4);
      setContextMcqCount(2);
      setShortCount(0);
      setCqCount(0);
      setDuration('২০ মিনিট');
      setColumnLayout(2);
      setFontSizePt(9.5);
    } else if (preset === 'class_test') {
      setSimpleMcqCount(8);
      setMultiMcqCount(2);
      setContextMcqCount(0);
      setShortCount(3);
      setCqCount(1);
      setDuration('১ ঘণ্টা');
      setColumnLayout(2);
      setFontSizePt(9.5);
    } else if (preset === 'cq_only') {
      setSimpleMcqCount(0);
      setMultiMcqCount(0);
      setContextMcqCount(0);
      setShortCount(0);
      setCqCount(4);
      setDuration('২ ঘণ্টা ৩০ মিনিট');
      setColumnLayout(1);
      setFontSizePt(10.5);
    }
  }

  function applySmartLayoutDefaults(target: QuestionPaper) {
    const type = target.paperType || 'mcq';
    if (type === 'creative') {
      setColumnLayout(1);
      setFontSizePt(10.5);
    } else if (target.questions.length >= 22) {
      setColumnLayout(2);
      setFontSizePt(9);
    } else {
      setColumnLayout(2);
      setFontSizePt(9.5);
    }
    if (target.includeAnswerKey !== undefined) {
      setShowAnswers(false);
    }
  }

  function handleSelectFolder(folderId: string) {
    setActiveFolderId(folderId);
    const f = folders.find((item) => item.id === folderId);
    if (f) {
      setInstitutionHeader(f.name);
    }
  }

  function handleCreateFolder(name: string, note?: string): string {
    const newFolder: PaperFolder = {
      id: `fld-${Date.now()}`,
      name,
      note,
      driveLinks: [],
      createdAt: new Date().toISOString(),
    };
    const next = [newFolder, ...folders];
    setFolders(next);
    writeFolders(next);
    setInstitutionHeader(name);
    setStatusMsg(`“${name}” ফোল্ডার তৈরি হয়েছে!`);
    return newFolder.id;
  }

  function handleDeleteFolder(folderId: string) {
    const next = folders.filter((f) => f.id !== folderId);
    setFolders(next);
    writeFolders(next);
    if (activeFolderId === folderId) setActiveFolderId('');
    setStatusMsg('ফোল্ডার মুছে ফেলা হয়েছে।');
  }

  function handleAddDriveLink(folderId: string, label: string, url: string) {
    const next = folders.map((f) =>
      f.id === folderId
        ? {
            ...f,
            driveLinks: [
              { id: `lnk-${Date.now()}`, label, url, addedAt: new Date().toISOString() },
              ...f.driveLinks,
            ],
          }
        : f
    );
    setFolders(next);
    writeFolders(next);
    setStatusMsg('Google Drive লিংক ফোল্ডারে যুক্ত হয়েছে!');
  }

  function handleDeleteDriveLink(folderId: string, linkId: string) {
    const next = folders.map((f) =>
      f.id === folderId
        ? { ...f, driveLinks: f.driveLinks.filter((l) => l.id !== linkId) }
        : f
    );
    setFolders(next);
    writeFolders(next);
  }

  async function handleExportBackup() {
    const payload = {
      app: 'রাজশাহী শিক্ষা প্রশ্নপত্র আর্কাইভ',
      exportedAt: new Date().toISOString(),
      folders,
      papers: mergedSavedPapers,
      folderMetaMap,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const filename = `rajshahi_question_backup_${new Date().toISOString().slice(0, 10)}.json`;
    const mode = await saveBlobFile(blob, filename, 'রাজশাহী শিক্ষা ব্যাকআপ');
    setStatusMsg(
      mode === 'shared'
        ? 'ব্যাকআপ ফাইল শেয়ার/সেভ করার অপশন খোলা হয়েছে!'
        : 'সব ফোল্ডার ও প্রশ্নপত্রের ব্যাকআপ ফাইল ডাউনলোড হয়েছে!'
    );
  }

  function handleImportBackup(file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        if (Array.isArray(parsed.folders)) {
          const existingIds = new Set(folders.map((f) => f.id));
          const mergedF = [
            ...parsed.folders.filter((f: PaperFolder) => f?.id && !existingIds.has(f.id)),
            ...folders,
          ];
          setFolders(mergedF);
          writeFolders(mergedF);
        }
        if (parsed.folderMetaMap && typeof parsed.folderMetaMap === 'object') {
          const nextMap = { ...folderMetaMap, ...parsed.folderMetaMap };
          setFolderMetaMap(nextMap);
          writeFolderMetaMap(nextMap);
        }
        if (Array.isArray(parsed.papers)) {
          const normalized = parsed.papers
            .filter((p: QuestionPaper) => p && Array.isArray(p.questions))
            .map((p: QuestionPaper, idx: number) => ({
              ...p,
              id: p.id ? (p.id.startsWith('imp-') ? p.id : `imp-${p.id}`) : `imp-${Date.now()}-${idx}`,
            }));
          const existingPaperIds = new Set([
            ...importedExtras.map((p) => p.id),
            ...savedPapers.map((p) => p.id ? `imp-${p.id}` : ''),
          ]);
          const mergedPapers = [
            ...normalized.filter((p: QuestionPaper) => !existingPaperIds.has(p.id)),
            ...importedExtras,
          ];
          setImportedExtras(mergedPapers);
          writeImportedPapers(mergedPapers);
        }
        setStatusMsg('ব্যাকআপ সফলভাবে রিস্টোর ও সংরক্ষিত হয়েছে!');
      } catch {
        setError('সঠিক JSON ব্যাকআপ ফাইল নয়। আবার চেষ্টা করুন।');
      }
    };
    reader.readAsText(file);
  }

  async function handleDeleteAnyPaper(id: string) {
    if (id.startsWith('imp-')) {
      const next = importedExtras.filter((p) => p.id !== id);
      setImportedExtras(next);
      writeImportedPapers(next);
      setStatusMsg('সংরক্ষিত প্রশ্নপত্র মুছে ফেলা হয়েছে।');
    } else {
      await onDeletePaper(id);
    }
    if (folderMetaMap[id]) {
      const nextMap = { ...folderMetaMap };
      delete nextMap[id];
      setFolderMetaMap(nextMap);
      writeFolderMetaMap(nextMap);
    }
  }

  function handleGenerateOffline() {
    if (totalQuestionsPlanned === 0) {
      setError('কমপক্ষে ১টি প্রশ্ন সংখ্যা নির্ধারণ করুন।');
      return;
    }
    setError('');
    setBackendUnavailable(false);
    setSavedNotice(false);
    setQuizMode(false);
    setEditMode(false);
    setQuizSubmitted(false);
    setSelectedAnswers({});
    setShowAnswers(false);

    const offline = buildOfflineQuestionPaper({
      classLevel,
      subject: subject.trim() || 'গণিত',
      topic: topic.trim() || 'সাধারণ অধ্যায়',
      simpleMcqCount,
      multiMcqCount,
      contextMcqCount,
      shortCount,
      cqCount,
      difficulty,
      institutionHeader: institutionHeader.trim(),
      subjectCode: subjectCode.trim(),
      duration: duration.trim(),
      includeAnswerKey,
    });
    setPaper({ ...offline, setCode: setCode || undefined, footerNote: footerNote.trim() });
    applySmartLayoutDefaults(offline);
  }

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    if (totalQuestionsPlanned === 0) {
      setError('কমপক্ষে ১টি প্রশ্ন সংখ্যা নির্ধারণ করুন।');
      return;
    }
    if (totalQuestionsPlanned > 55) {
      setError('একটি প্রশ্নপত্রে সর্বোচ্চ ৫৫টি প্রশ্ন তৈরি করা যায়।');
      return;
    }

    setError('');
    setBackendUnavailable(false);
    setSavedNotice(false);
    setQuizMode(false);
    setEditMode(false);
    setQuizSubmitted(false);
    setSelectedAnswers({});
    setShowAnswers(false);
    setGenerating(true);

    const apiBase = (
      (import.meta.env.VITE_API_BASE_URL as string | undefined) || ''
    ).replace(/\/+$/, '');

    try {
      const res = await fetch(`${apiBase}/api/generate-questions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          institutionHeader: institutionHeader.trim(),
          classLevel,
          subject: subject.trim(),
          subjectCode: subjectCode.trim(),
          topic: topic.trim(),
          simpleMcqCount,
          multiMcqCount,
          contextMcqCount,
          shortCount,
          cqCount,
          includeAnswerKey,
          difficulty,
          duration: duration.trim(),
        }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        setBackendUnavailable(true);
        setError(
          'এই মোবাইল অ্যাপ/স্ট্যাটিক ভার্সনে লাইভ AI সার্ভার সংযুক্ত নেই। চাইলে নিচের বাটনে ক্লিক করে সাথে সাথে অফলাইন নমুনা প্রশ্নপত্র তৈরি করতে পারেন।'
        );
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setBackendUnavailable(true);
        setError(data?.error || 'AI সার্ভার থেকে প্রশ্নপত্র তৈরি করতে সমস্যা হয়েছে।');
        return;
      }
      const nextPaper = {
        ...(data as QuestionPaper),
        subjectCode: subjectCode.trim(),
        setCode: setCode || undefined,
        footerNote: footerNote.trim(),
        includeAnswerKey,
      };
      setPaper(nextPaper);
      applySmartLayoutDefaults(nextPaper);
    } catch {
      setBackendUnavailable(true);
      setError(
        'লাইভ AI সার্ভারের সাথে সংযোগ পাওয়া যায়নি। ইন্টারনেট পরীক্ষা করুন অথবা নিচের বাটন থেকে অফলাইন নমুনা প্রশ্নপত্র তৈরি করুন।'
      );
    } finally {
      setGenerating(false);
    }
  }

  async function handleSaveToFolder() {
    if (!paper) return;
    setSaving(true);
    try {
      let folderId = activeFolderId;
      let folderName = folders.find((f) => f.id === folderId)?.name;

      // Auto-create institution folder if user typed a header name and hasn't picked one yet
      if (!folderId && paper.institutionHeader?.trim()) {
        const existing = folders.find(
          (f) => f.name.trim().toLowerCase() === paper.institutionHeader!.trim().toLowerCase()
        );
        if (existing) {
          folderId = existing.id;
          folderName = existing.name;
        } else {
          folderId = handleCreateFolder(paper.institutionHeader.trim());
          folderName = paper.institutionHeader.trim();
        }
        setActiveFolderId(folderId);
      }

      const enriched: QuestionPaper = {
        ...paper,
        folderId: folderId || undefined,
        folderName: folderName || undefined,
        setCode: setCode || undefined,
        subjectCode: subjectCode.trim() || undefined,
        footerNote: footerNote.trim() || undefined,
        includeAnswerKey,
        savedAt: new Date().toISOString(),
      };
      const savedId = (await onSavePaper(enriched)) || enriched.id;
      if (savedId) {
        setPaper((prev) => (prev ? { ...prev, id: savedId, folderId, folderName } : prev));
        const nextMap = {
          ...folderMetaMap,
          [savedId]: { folderId, folderName, setCode: enriched.setCode },
        };
        setFolderMetaMap(nextMap);
        writeFolderMetaMap(nextMap);
      }
      setSavedNotice(true);
      setStatusMsg(
        folderName
          ? `“${folderName}” ফোল্ডারে প্রশ্নপত্র সংরক্ষিত হয়েছে!`
          : 'প্রশ্নপত্র সংরক্ষিত হয়েছে!'
      );
      setTimeout(() => setSavedNotice(false), 3000);
    } catch {
      setError('প্রশ্নপত্র সংরক্ষণ করতে সমস্যা হয়েছে।');
    } finally {
      setSaving(false);
    }
  }

  async function handleDownloadDocx() {
    if (!paper) return;
    setExportingDocx(true);
    try {
      await exportQuestionPaperDocx({
        paper,
        columnLayout,
        fontFamily,
        fontSizePt,
        marginMm,
        setCode: setCode || undefined,
        subjectCode: subjectCode.trim() || undefined,
        showStudentLine,
        includeAnswerKey: showAnswers || includeAnswerKey,
        answerKeyNewPage,
        footerNote: footerNote.trim() || undefined,
      });
      setStatusMsg(`Word (.docx) তৈরি হয়েছে! ফন্ট: ${fontFamily} (${toBengaliDigits(fontSizePt)} pt)`);
    } catch (err) {
      console.error('DOCX export error:', err);
      setError('Word (.docx) ফাইল তৈরি করতে সমস্যা হয়েছে।');
    } finally {
      setExportingDocx(false);
    }
  }

  function handlePrintPaper() {
    if (isNativeCapacitor()) {
      setStatusMsg(
        'APK ভার্সনে সরাসরি প্রিন্ট সাপোর্ট না করলে উপরের “Word (.docx) ডাউনলোড” বাটনে চাপ দিয়ে ফাইলটি শেয়ার/সেভ করে প্রিন্ট করুন।'
      );
    }
    try {
      window.print();
    } catch {
      setError('এই ডিভাইসে সরাসরি প্রিন্ট চালু করা যায়নি। অনুগ্রহ করে Word (.docx) ফাইল ডাউনলোড করে প্রিন্ট করুন।');
    }
  }

  function handleShuffleSet() {
    if (!paper) return;
    const setOrder: (typeof SET_OPTIONS)[number][] = ['ক', 'খ', 'গ', 'ঘ'];
    const curIdx = setOrder.indexOf(setCode);
    const nextSet = setOrder[(curIdx + 1) % setOrder.length];
    const shuffledQuestions = shuffleQuestionsPreserveGroups(paper.questions);
    setSetCode(nextSet);
    setPaper({ ...paper, setCode: nextSet, questions: shuffledQuestions });
    setStatusMsg(`সেট “${nextSet}” এর জন্য প্রশ্ন রিশাফেল করা হয়েছে ও উত্তরমালা আপডেট হয়েছে!`);
  }

  function updateQuestionField(num: number, patch: Partial<GeneratedQuestion>) {
    if (!paper) return;
    setPaper({
      ...paper,
      questions: paper.questions.map((q) => (q.number === num ? { ...q, ...patch } : q)),
    });
  }

  const mcqQuestions =
    paper?.questions.filter((q) => q.type === 'mcq' && q.options && q.options.length > 0) || [];
  const shortQuestions = paper?.questions.filter((q) => q.type === 'short') || [];
  const creativeQuestions = paper?.questions.filter((q) => q.type === 'creative') || [];

  const isMixedPaper =
    paper &&
    [mcqQuestions.length > 0, shortQuestions.length > 0, creativeQuestions.length > 0].filter(
      Boolean
    ).length > 1;

  const quizScore = mcqQuestions.reduce((acc, q) => {
    const picked = selectedAnswers[q.number];
    return acc + (picked && picked.trim() === q.answer.trim() ? 1 : 0);
  }, 0);

  const fontClass =
    fontFamily === 'Bornomala'
      ? 'board-font-bornomala'
      : fontFamily === 'Hind Siliguri'
      ? 'board-font-hind'
      : 'board-font-sans';

  const paperStyle = {
    '--paper-font-pt': `${fontSizePt}pt`,
    '--paper-line-height': fontSizePt <= 9 ? '1.28' : fontSizePt <= 10.5 ? '1.35' : '1.44',
    '--paper-print-pad': '0px',
    paddingLeft: `${marginMm}mm`,
    paddingRight: `${marginMm}mm`,
    paddingTop: `${marginMm}mm`,
    paddingBottom: `${marginMm}mm`,
  } as React.CSSProperties;

  const inputCls =
    'w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#0F1817] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600';

  const miniNumCls =
    'w-full min-h-[38px] rounded-lg border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#0F1817] px-2.5 text-sm font-semibold tabular-nums text-center focus:outline-none focus:ring-2 focus:ring-teal-600';

  function renderBoardQuestion(q: GeneratedQuestion) {
    const isMcq = q.type === 'mcq' && Array.isArray(q.options) && q.options.length > 0;
    const optGrid = isMcq && q.options ? getOptionGridClass(q.options, columnLayout) : '';
    const qLines = q.question.split('\n').map((l) => l.trim()).filter(Boolean);

    return (
      <div
        key={q.number}
        className={`board-q-item ${fontSizePt <= 9.5 ? 'mb-1.5' : 'mb-2.5'}`}
      >
        {q.stem && (
          <div className="mb-1 border border-neutral-500/80 px-2 py-1 text-[0.93em] text-neutral-900 leading-snug whitespace-pre-line">
            {editMode ? (
              <textarea
                rows={2}
                value={q.stem}
                onChange={(e) => updateQuestionField(q.number, { stem: e.target.value })}
                className="w-full bg-amber-50/60 border border-dashed border-amber-600 p-1 text-inherit"
              />
            ) : (
              q.stem
            )}
          </div>
        )}

        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-1 min-w-0 flex-1">
            <span className="font-bold tabular-nums shrink-0">
              {toBengaliDigits(q.number)}।
            </span>
            {editMode ? (
              <textarea
                rows={qLines.length > 1 ? Math.min(qLines.length, 4) : 1}
                value={q.question}
                onChange={(e) => updateQuestionField(q.number, { question: e.target.value })}
                className="w-full bg-amber-50/60 border border-dashed border-amber-600 p-0.5 text-inherit"
              />
            ) : (
              <div className="min-w-0 flex-1">
                <p className={`${isMcq ? 'font-normal' : 'font-semibold'} text-neutral-950 break-words`}>
                  {qLines[0] || q.question}
                </p>
                {qLines.slice(1).map((line, i) => (
                  <p key={i} className="pl-2 text-[0.95em] text-neutral-900 leading-snug">
                    {line}
                  </p>
                ))}
              </div>
            )}
          </div>
          {!isMcq && (
            <span className="text-[0.85em] font-bold tabular-nums text-neutral-900 shrink-0">
              [{toBengaliDigits(q.marks)}]
            </span>
          )}
        </div>

        {isMcq && q.options && (
          <div className={`grid ${optGrid} gap-x-2 gap-y-0.5 mt-0.5 pl-4 text-[0.94em]`}>
            {q.options.map((opt, idx) => {
              const isCorrect = opt.trim() === q.answer.trim();
              return (
                <div
                  key={`${q.number}-${idx}`}
                  className={`flex items-start gap-1 leading-snug ${
                    showAnswers && isCorrect ? 'font-bold text-black underline decoration-1' : 'text-neutral-900'
                  }`}
                >
                  <span className="font-semibold shrink-0">({BANG_OPT[idx] || idx + 1})</span>
                  {editMode ? (
                    <input
                      type="text"
                      value={opt}
                      onChange={(e) => {
                        const nextOpts = [...(q.options || [])];
                        const oldVal = nextOpts[idx];
                        nextOpts[idx] = e.target.value;
                        updateQuestionField(q.number, {
                          options: nextOpts,
                          ...(q.answer === oldVal ? { answer: e.target.value } : {}),
                        });
                      }}
                      className="w-full bg-amber-50/60 border border-dashed border-amber-600 px-1 text-inherit"
                    />
                  ) : (
                    <span className="break-words">
                      {opt}
                      {showAnswers && isCorrect ? ' ✓' : ''}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {Array.isArray(q.subQuestions) && q.subQuestions.length > 0 && (
          <div className="mt-0.5 pl-4 space-y-0.5 text-[0.94em] text-neutral-900">
            {q.subQuestions.map((sq, idx) => (
              <p key={idx} className="leading-snug">
                {sq}
              </p>
            ))}
          </div>
        )}

        {showAnswers && !isMcq && (
          <div className="mt-1 ml-4 pl-2 border-l border-neutral-500 text-[0.87em] text-neutral-800 italic">
            <span className="font-semibold not-italic">উত্তর:</span> {q.answer}
          </div>
        )}
      </div>
    );
  }

  return (
    <section className="space-y-5">
      <div className="no-print space-y-1">
        <h2 className="text-2xl md:text-3xl font-bold tracking-tight">
          প্রশ্নপত্র স্টুডিও (Word .docx ও A4 প্রিন্ট)
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          কম্পিউটার কম্পোজ ও প্রিন্ট কাজের জন্য Bornomala ফন্টে ২ কলাম A4 প্রশ্নপত্র, বহুপদী ও অভিন্ন তথ্যভিত্তিক MCQ, প্রতিষ্ঠান ফোল্ডার, Google Drive লিংক ও এক-ক্লিকে Word (.docx) / PDF ডাউনলোড।
        </p>
      </div>

      <div className="print-layout-root grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Sidebar: Form + Institution Folder Archive */}
        <div className="no-print lg:col-span-4 space-y-4">
          <form
            onSubmit={handleGenerate}
            className="rounded-2xl border border-slate-200 dark:border-[#223330] bg-white dark:bg-[#131E1C] p-4 sm:p-5 space-y-3.5"
          >
            {/* Institution / Folder Selector */}
            <div>
              <label className="block text-xs font-semibold mb-1">
                প্রতিষ্ঠানের নাম (ফোল্ডার ও শিরোনাম)
              </label>
              <input
                type="text"
                value={institutionHeader}
                onChange={(e) => setInstitutionHeader(e.target.value)}
                list="saved-folder-names"
                placeholder="যেমন: পদ্মা একাডেমিক কোচিং, রাজশাহী"
                maxLength={160}
                className={inputCls}
              />
              <datalist id="saved-folder-names">
                {folders.map((f) => (
                  <option key={f.id} value={f.name} />
                ))}
              </datalist>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label className="block text-xs font-semibold mb-1">শ্রেণি</label>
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
                <label className="block text-xs font-semibold mb-1">কোড</label>
                <input
                  type="text"
                  value={subjectCode}
                  onChange={(e) => setSubjectCode(e.target.value)}
                  placeholder="১০৯"
                  maxLength={12}
                  className={`${inputCls} tabular-nums text-center`}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold mb-1">বিষয় *</label>
                <input
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="গণিত, বাংলা, ইংরেজি"
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">কাঠিন্য</label>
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

            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label className="block text-xs font-semibold mb-1">অধ্যায় / টপিক *</label>
                <input
                  type="text"
                  required
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="গতিবিদ্যা, সমাস, ত্রিকোণমিতি"
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">সময়</label>
                <input
                  type="text"
                  value={duration}
                  onChange={(e) => setDuration(e.target.value)}
                  placeholder="৩০ মিনিট"
                  className={inputCls}
                />
              </div>
            </div>

            {/* Smart Question Breakdown Builder */}
            <div className="rounded-xl bg-slate-50 dark:bg-[#0F1817] border border-slate-200 dark:border-[#223330] p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                  স্মার্ট প্রশ্ন বিন্যাস
                </span>
                <span className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 tabular-nums">
                  মোট {toBengaliDigits(totalQuestionsPlanned)} প্রশ্ন · {toBengaliDigits(totalMarksPlanned)} নম্বর
                </span>
              </div>

              {/* 1-tap Presets */}
              <div className="flex flex-wrap gap-1">
                {(
                  [
                    { id: 'mcq_20', label: '২০ MCQ' },
                    { id: 'mcq_30', label: '৩০ MCQ (SSC)' },
                    { id: 'class_test', label: 'ক্লাস টেস্ট' },
                    { id: 'cq_only', label: '৪ CQ' },
                    { id: 'ssc_full', label: 'পূর্ণ সেট' },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyPreset(p.id)}
                    className="px-2 py-1 rounded-md border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#131E1C] hover:border-teal-600 text-[11px] font-semibold transition-colors"
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-3 gap-2 pt-0.5">
                <div>
                  <label className="block text-[10px] font-semibold text-slate-600 dark:text-slate-300 mb-1 leading-tight">
                    সাধারণ MCQ
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={35}
                    value={simpleMcqCount}
                    onChange={(e) => setSimpleMcqCount(Math.max(0, Number(e.target.value) || 0))}
                    className={miniNumCls}
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-600 dark:text-slate-300 mb-1 leading-tight">
                    বহুপদী (i,ii,iii)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={15}
                    value={multiMcqCount}
                    onChange={(e) => setMultiMcqCount(Math.max(0, Number(e.target.value) || 0))}
                    className={miniNumCls}
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-600 dark:text-slate-300 mb-1 leading-tight">
                    অভিন্ন তথ্যভিত্তিক
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={12}
                    value={contextMcqCount}
                    onChange={(e) => setContextMcqCount(Math.max(0, Number(e.target.value) || 0))}
                    className={miniNumCls}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-semibold text-slate-600 dark:text-slate-300 mb-1 leading-tight">
                    সংক্ষিপ্ত প্রশ্ন (মান ২)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    value={shortCount}
                    onChange={(e) => setShortCount(Math.max(0, Number(e.target.value) || 0))}
                    className={miniNumCls}
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-slate-600 dark:text-slate-300 mb-1 leading-tight">
                    সৃজনশীল CQ (মান ১০)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={8}
                    value={cqCount}
                    onChange={(e) => setCqCount(Math.max(0, Number(e.target.value) || 0))}
                    className={miniNumCls}
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-x-4 gap-y-1.5 pt-1 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeAnswerKey}
                    onChange={(e) => setIncludeAnswerKey(e.target.checked)}
                    className="rounded accent-teal-700"
                  />
                  উত্তরমালা সংযুক্ত
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={answerKeyNewPage}
                    onChange={(e) => setAnswerKeyNewPage(e.target.checked)}
                    className="rounded accent-teal-700"
                  />
                  উত্তর আলাদা পেজে
                </label>
              </div>
            </div>

            {error && (
              <div className="space-y-2 text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 rounded-xl px-3 py-2.5">
                <p className="leading-relaxed">{error}</p>
                {backendUnavailable && (
                  <button
                    type="button"
                    onClick={handleGenerateOffline}
                    className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold"
                  >
                    অফলাইন নমুনা প্রশ্নপত্র তৈরি করুন
                  </button>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={generating}
              className="w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              {generating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  প্রশ্নপত্র তৈরি হচ্ছে...
                </>
              ) : (
                <>
                  <FileText className="w-4 h-4" />
                  AI দিয়ে প্রশ্নপত্র তৈরি করুন
                </>
              )}
            </button>

            {!backendUnavailable && (
              <button
                type="button"
                onClick={handleGenerateOffline}
                className="w-full min-h-[40px] px-4 py-2 rounded-xl border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#0F1817] hover:bg-slate-50 dark:hover:bg-[#1C2B28] text-slate-800 dark:text-slate-200 text-xs font-semibold transition-colors"
              >
                অফলাইন নমুনা প্রশ্নপত্র তৈরি করুন
              </button>
            )}
          </form>

          {/* Institution Folders & Google Drive Links Archive */}
          <PaperFoldersPanel
            folders={folders}
            activeFolderId={activeFolderId}
            savedPapers={mergedSavedPapers}
            onSelectFolder={handleSelectFolder}
            onCreateFolder={handleCreateFolder}
            onDeleteFolder={handleDeleteFolder}
            onAddDriveLink={handleAddDriveLink}
            onDeleteDriveLink={handleDeleteDriveLink}
            onLoadPaper={(sp) => {
              setPaper(sp);
              if (sp.institutionHeader) setInstitutionHeader(sp.institutionHeader);
              if (sp.subjectCode) setSubjectCode(sp.subjectCode);
              if (sp.setCode) setSetCode(sp.setCode as (typeof SET_OPTIONS)[number]);
              if (sp.footerNote) setFooterNote(sp.footerNote);
              applySmartLayoutDefaults(sp);
              setQuizMode(false);
              setEditMode(false);
              setQuizSubmitted(false);
              setSelectedAnswers({});
              setShowAnswers(false);
              setStatusMsg(`“${sp.title}” লোড করা হয়েছে।`);
            }}
            onDeletePaper={handleDeleteAnyPaper}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
          />
        </div>

        {/* Right Main Column: A4 Board Exam Preview, Word/PDF Export & Controls */}
        <div className="print-col-full lg:col-span-8 space-y-3">
          {statusMsg && (
            <div className="no-print rounded-xl bg-teal-50 dark:bg-teal-950/50 border border-teal-300/70 dark:border-teal-800 px-3.5 py-2 text-xs font-semibold text-teal-800 dark:text-teal-200">
              {statusMsg}
            </div>
          )}

          {!paper ? (
            <div className="no-print rounded-2xl border border-dashed border-slate-300 dark:border-[#2B403C] bg-white/70 dark:bg-[#131E1C]/60 p-10 md:p-14 text-center space-y-3">
              <FileText className="w-10 h-10 mx-auto text-teal-700/60 dark:text-teal-400/60" />
              <h3 className="text-lg font-bold">Bornomala A4 প্রশ্নপত্র প্রিভিউ</h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
                বাম পাশের ফর্মে সাধারণ, বহুপদী (i, ii, iii), অভিন্ন তথ্যভিত্তিক MCQ, সংক্ষিপ্ত ও সৃজনশীল প্রশ্নের সংখ্যা বেছে নিয়ে প্রশ্নপত্র তৈরি করুন। এরপর এক ক্লিকে **Word (.docx)** বা **PDF** ডাউনলোড করে কোনো এডিট ছাড়াই A4 পেপারে প্রিন্ট করুন।
              </p>
            </div>
          ) : (
            <>
              {/* Primary Shop Export & Action Toolbar */}
              <div className="no-print flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadDocx}
                  disabled={exportingDocx}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                >
                  <FileDown className="w-4 h-4" />
                  {exportingDocx ? 'Word তৈরি হচ্ছে...' : 'Word (.docx) ডাউনলোড'}
                </button>

                <button
                  type="button"
                  onClick={handlePrintPaper}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                >
                  <Printer className="w-4 h-4" />
                  প্রিন্ট / PDF (A4)
                </button>

                <button
                  type="button"
                  onClick={handleSaveToFolder}
                  disabled={saving}
                  className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#131E1C] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-[#1C2B28]"
                >
                  <BookmarkCheck className="w-4 h-4 text-teal-700 dark:text-teal-300" />
                  {savedNotice ? 'ফোল্ডারে সেভ হয়েছে!' : saving ? 'সেভ হচ্ছে...' : 'ফোল্ডারে সেভ'}
                </button>

                {!quizMode && mcqQuestions.length > 1 && (
                  <button
                    type="button"
                    onClick={handleShuffleSet}
                    title="নতুন সেট বানিয়ে MCQ রিশাফেল করুন"
                    className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#131E1C] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-[#1C2B28]"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    সেট শাফল
                  </button>
                )}

                {!quizMode && (
                  <button
                    type="button"
                    onClick={() => setEditMode((v) => !v)}
                    className={`min-h-[42px] px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                      editMode
                        ? 'border-amber-600 bg-amber-600 text-white'
                        : 'border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#131E1C] hover:bg-slate-50 dark:hover:bg-[#1C2B28]'
                    }`}
                  >
                    <PencilLine className="w-3.5 h-3.5" />
                    {editMode ? 'এডিট শেষ' : 'দ্রুত এডিট'}
                  </button>
                )}

                {!quizMode && (
                  <button
                    type="button"
                    onClick={() => setShowAnswers((v) => !v)}
                    className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#131E1C] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-[#1C2B28]"
                  >
                    {showAnswers ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    {showAnswers ? 'উত্তর লুকান' : 'উত্তর দেখুন'}
                  </button>
                )}

                {mcqQuestions.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuizMode((v) => !v);
                      setEditMode(false);
                      setQuizSubmitted(false);
                      setSelectedAnswers({});
                    }}
                    className={`min-h-[42px] px-3.5 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                      quizMode
                        ? 'bg-amber-600 text-white border-amber-600'
                        : 'border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#131E1C] hover:bg-slate-50 dark:hover:bg-[#1C2B28]'
                    }`}
                  >
                    <Play className="w-3.5 h-3.5" />
                    {quizMode ? 'A4 প্রিভিউ' : 'কুইজ টেস্ট'}
                  </button>
                )}
              </div>

              {/* A4 Typography & Page Controls Bar */}
              {!quizMode && (
                <div className="no-print rounded-xl border border-slate-200 dark:border-[#223330] bg-white dark:bg-[#131E1C] px-3.5 py-2.5 space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex rounded-lg border border-slate-300 dark:border-[#2B403C] overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setColumnLayout(2)}
                        className={`min-h-[34px] px-2.5 inline-flex items-center gap-1 font-semibold ${
                          columnLayout === 2
                            ? 'bg-teal-700 text-white'
                            : 'bg-white dark:bg-[#0F1817] text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <Columns2 className="w-3.5 h-3.5" />
                        ২ কলাম
                      </button>
                      <button
                        type="button"
                        onClick={() => setColumnLayout(1)}
                        className={`min-h-[34px] px-2.5 inline-flex items-center gap-1 font-semibold border-l border-slate-300 dark:border-[#2B403C] ${
                          columnLayout === 1
                            ? 'bg-teal-700 text-white'
                            : 'bg-white dark:bg-[#0F1817] text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <Rows3 className="w-3.5 h-3.5" />
                        ১ কলাম
                      </button>
                    </div>

                    <select
                      aria-label="ফন্ট নির্বাচন করুন"
                      value={fontFamily}
                      onChange={(e) => setFontFamily(e.target.value as FontChoice)}
                      className="min-h-[34px] rounded-lg border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#0F1817] px-2.5 font-semibold"
                    >
                      <option value="Bornomala">ফন্ট: Bornomala (বোর্ড সেরিফ)</option>
                      <option value="Noto Sans Bengali">ফন্ট: Noto Sans Bengali</option>
                      <option value="Hind Siliguri">ফন্ট: Hind Siliguri</option>
                    </select>

                    {/* Numeric Font Size Stepper */}
                    <div className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#0F1817] px-1.5 min-h-[34px]">
                      <button
                        type="button"
                        onClick={() => setFontSizePt((s) => Math.max(8, Number((s - 0.5).toFixed(1))))}
                        className="w-6 h-6 rounded hover:bg-slate-100 dark:hover:bg-[#1C2B28] font-bold"
                        aria-label="ফন্ট ছোট করুন"
                      >
                        −
                      </button>
                      <span className="min-w-[42px] text-center font-bold tabular-nums">
                        {toBengaliDigits(fontSizePt)} pt
                      </span>
                      <button
                        type="button"
                        onClick={() => setFontSizePt((s) => Math.min(14, Number((s + 0.5).toFixed(1))))}
                        className="w-6 h-6 rounded hover:bg-slate-100 dark:hover:bg-[#1C2B28] font-bold"
                        aria-label="ফন্ট বড় করুন"
                      >
                        +
                      </button>
                    </div>

                    <select
                      aria-label="মার্জিন নির্বাচন করুন"
                      value={marginMm}
                      onChange={(e) => setMarginMm(Number(e.target.value))}
                      className="min-h-[34px] rounded-lg border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#0F1817] px-2 font-semibold"
                    >
                      <option value={7}>মার্জিন: ৭mm (ঘন)</option>
                      <option value={9}>মার্জিন: ৯mm (বোর্ড)</option>
                      <option value={12}>মার্জিন: ১২mm (চওড়া)</option>
                    </select>

                    <select
                      aria-label="সেট কোড"
                      value={setCode}
                      onChange={(e) => setSetCode(e.target.value as (typeof SET_OPTIONS)[number])}
                      className="min-h-[34px] rounded-lg border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#0F1817] px-2 font-semibold"
                    >
                      <option value="ক">সেট: ক</option>
                      <option value="খ">সেট: খ</option>
                      <option value="গ">সেট: গ</option>
                      <option value="ঘ">সেট: ঘ</option>
                      <option value="">সেট নেই</option>
                    </select>

                    <button
                      type="button"
                      onClick={() => setShowStudentLine((v) => !v)}
                      className={`min-h-[34px] px-2.5 rounded-lg border font-semibold ${
                        showStudentLine
                          ? 'border-teal-700 bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-200'
                          : 'border-slate-300 dark:border-[#2B403C] text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      নাম/রোল
                    </button>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-1 border-t border-slate-100 dark:border-[#1E2E2B]">
                    <input
                      type="text"
                      maxLength={120}
                      value={footerNote}
                      onChange={(e) => setFooterNote(e.target.value)}
                      placeholder="ঐচ্ছিক ফুটার (যেমন: কম্পোজ: ভাই ভাই কম্পিউটার, রাজশাহী · ০১৭...)"
                      className="flex-1 min-h-[32px] rounded-lg border border-slate-200 dark:border-[#223330] bg-slate-50 dark:bg-[#0F1817] px-2.5 text-[11px]"
                    />
                    <span className="text-[10.5px] text-slate-500 dark:text-slate-400 shrink-0">
                      Word ফাইলে Bornomala পিসিতে ইনস্টল থাকলে সরাসরি দেখাবে
                    </span>
                  </div>
                </div>
              )}

              {/* Quiz Mode View */}
              {quizMode ? (
                <div className="no-print rounded-2xl border border-slate-200 dark:border-[#223330] bg-white dark:bg-[#131E1C] p-5 md:p-7 space-y-5">
                  <div className="text-center border-b border-slate-200 dark:border-[#223330] pb-4 space-y-1">
                    {paper.institutionHeader && (
                      <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                        {paper.institutionHeader}
                      </p>
                    )}
                    <h3 className="text-xl font-bold">{paper.title}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      শ্রেণি: {paper.classLevel} · বিষয়: {paper.subject} · মোট MCQ: {toBengaliDigits(mcqQuestions.length)}টি
                    </p>
                  </div>

                  {quizSubmitted && (
                    <div className="rounded-2xl bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 p-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <CheckCircle2 className="w-7 h-7 text-teal-700 dark:text-teal-300 shrink-0" />
                        <div>
                          <p className="font-bold text-base text-teal-900 dark:text-teal-100 tabular-nums">
                            আপনার স্কোর: {toBengaliDigits(quizScore)} / {toBengaliDigits(mcqQuestions.length)}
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

                  <ol className="space-y-5">
                    {mcqQuestions.map((q) => {
                      const userPick = selectedAnswers[q.number];
                      return (
                        <li key={q.number} className="space-y-2.5 text-sm">
                          {q.stem && (
                            <p className="text-xs bg-slate-50 dark:bg-[#0F1817] border border-slate-200 dark:border-[#223330] rounded-xl p-3 whitespace-pre-line">
                              {q.stem}
                            </p>
                          )}
                          <p className="font-semibold text-base leading-relaxed whitespace-pre-line">
                            {toBengaliDigits(q.number)}। {q.question}
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pl-2">
                            {q.options?.map((opt, idx) => {
                              const picked = userPick === opt;
                              const isCorrect = opt.trim() === q.answer.trim();
                              let style =
                                'border-slate-200 dark:border-[#243734] bg-white dark:bg-[#0F1817]';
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
                              return (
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
                                  <span className="font-semibold mr-2">({BANG_OPT[idx] || idx + 1})</span>
                                  {opt}
                                </button>
                              );
                            })}
                          </div>
                        </li>
                      );
                    })}
                  </ol>

                  {!quizSubmitted && (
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
              ) : (
                /* Authentic White A4 Bangladesh Board Exam Sheet Preview & Print */
                <div
                  style={paperStyle}
                  className={`board-paper print-paper ${fontClass} border border-neutral-300 shadow-sm rounded-sm`}
                >
                  {/* Board Exam Header */}
                  <div className="board-paper-header text-center pb-1.5 mb-1.5 border-b-[3px] border-double border-black">
                    <div className="grid grid-cols-[1fr_auto_1fr] items-start gap-2 mb-0.5">
                      <div className="text-left text-[0.84em] font-semibold tabular-nums leading-tight">
                        {subjectCode.trim() && <span>বিষয় কোড: {subjectCode.trim()}</span>}
                      </div>
                      <div className="text-center">
                        {editMode ? (
                          <input
                            type="text"
                            value={paper.institutionHeader || ''}
                            onChange={(e) =>
                              setPaper({ ...paper, institutionHeader: e.target.value })
                            }
                            placeholder="প্রতিষ্ঠানের নাম"
                            className="text-center font-bold bg-amber-50/60 border border-dashed border-amber-600 px-2"
                          />
                        ) : (
                          paper.institutionHeader && (
                            <p className="text-[1.15em] font-bold tracking-tight text-black leading-tight">
                              {paper.institutionHeader}
                            </p>
                          )
                        )}
                      </div>
                      <div className="text-right">
                        {setCode && (
                          <span className="inline-block border border-black px-2 py-0.5 text-[0.86em] font-bold leading-none">
                            সেট: {setCode}
                          </span>
                        )}
                      </div>
                    </div>

                    {editMode ? (
                      <input
                        type="text"
                        value={paper.title}
                        onChange={(e) => setPaper({ ...paper, title: e.target.value })}
                        className="w-full max-w-md mx-auto text-center text-[1.24em] font-bold bg-amber-50/60 border border-dashed border-amber-600 px-2"
                      />
                    ) : (
                      <h3 className="text-[1.28em] font-bold text-black leading-tight">
                        {paper.title}
                      </h3>
                    )}

                    <p className="text-[0.92em] font-medium text-neutral-900 mt-0.5">
                      শ্রেণি: {paper.classLevel} &nbsp;|&nbsp; বিষয়: {paper.subject}
                      {paper.topic ? <> &nbsp;|&nbsp; অধ্যায়: {paper.topic}</> : null}
                    </p>

                    <div className="flex items-center justify-between text-[0.9em] font-bold mt-1 tabular-nums">
                      <span>সময়: {paper.duration || '৩০ মিনিট'}</span>
                      <span>
                        পূর্ণমান: {toBengaliDigits(paper.totalMarks || paper.questions.length)}
                      </span>
                    </div>
                  </div>

                  {/* Student Fill-in Line */}
                  {showStudentLine && (
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[0.85em] text-neutral-900 pb-1 mb-1 border-b border-dashed border-neutral-500">
                      <span className="flex-1 min-w-[130px]">নাম: ______________________</span>
                      <span>রোল: ________</span>
                      <span>শাখা: ______</span>
                      <span>তারিখ: __________</span>
                    </div>
                  )}

                  {/* Board Instruction */}
                  <p className="text-[0.85em] italic text-center text-neutral-900 mb-2">
                    [বিশেষ দ্রষ্টব্য: ডান পাশের সংখ্যা প্রশ্নের পূর্ণমান জ্ঞাপক।{' '}
                    {paper.instructions || 'সকল প্রশ্নের উত্তর দিতে হবে।'}]
                  </p>

                  {/* Questions Flow */}
                  {isMixedPaper ? (
                    <div className={columnLayout === 2 ? 'board-cols-2' : 'board-cols-1'}>
                      {mcqQuestions.length > 0 && (
                        <>
                          <div className="board-section-span text-center font-bold border-y border-neutral-900 py-0.5 mb-1.5 mt-0.5 text-[0.95em]">
                            ক বিভাগ: বহুনির্বাচনী প্রশ্ন (প্রতিটি প্রশ্নের মান ১)
                          </div>
                          {mcqQuestions.map((q) => renderBoardQuestion(q))}
                        </>
                      )}
                      {shortQuestions.length > 0 && (
                        <>
                          <div className="board-section-span text-center font-bold border-y border-neutral-900 py-0.5 mb-1.5 mt-2 text-[0.95em]">
                            খ বিভাগ: সংক্ষিপ্ত প্রশ্ন
                          </div>
                          {shortQuestions.map((q) => renderBoardQuestion(q))}
                        </>
                      )}
                      {creativeQuestions.length > 0 && (
                        <>
                          <div className="board-section-span text-center font-bold border-y border-neutral-900 py-0.5 mb-1.5 mt-2 text-[0.95em]">
                            গ বিভাগ: সৃজনশীল প্রশ্ন
                          </div>
                          {creativeQuestions.map((q) => renderBoardQuestion(q))}
                        </>
                      )}
                    </div>
                  ) : (
                    <div className={columnLayout === 2 ? 'board-cols-2' : 'board-cols-1'}>
                      {paper.questions.map((q) => renderBoardQuestion(q))}
                    </div>
                  )}

                  {/* Compact Answer Key Grid */}
                  {(showAnswers || (includeAnswerKey && answerKeyNewPage)) &&
                    mcqQuestions.length > 0 && (
                      <div
                        className={`board-answer-key ${
                          answerKeyNewPage ? 'board-page-break pt-4' : 'mt-3 pt-1.5 border-t-2 border-black'
                        }`}
                      >
                        <p className="text-center font-bold text-[0.92em] mb-1.5">
                          উত্তরমালা {setCode ? `(সেট: ${setCode})` : ''} — {paper.subject} ({paper.classLevel})
                        </p>
                        <div className="grid grid-cols-5 sm:grid-cols-10 gap-1 text-[0.84em] tabular-nums">
                          {mcqQuestions.map((q) => (
                            <div
                              key={`ans-${q.number}`}
                              className="border border-neutral-500 px-1 py-0.5 text-center font-semibold"
                            >
                              {toBengaliDigits(q.number)}. {getCorrectOptionLabel(q)}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                  {/* Optional Print Shop Footer Credit */}
                  {footerNote.trim() && (
                    <div className="mt-3 pt-1 border-t border-neutral-400 text-center text-[0.78em] text-neutral-600">
                      {footerNote.trim()}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
