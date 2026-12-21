import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookmarkCheck,
  CheckCircle2,
  ChevronDown,
  Columns2,
  Copy,
  Eye,
  EyeOff,
  FileDown,
  FileText,
  ImagePlus,
  Loader2,
  Minimize2,
  PencilLine,
  Play,
  Plus,
  Printer,
  RotateCcw,
  Rows3,
  Scissors,
  Shuffle,
  Sparkles,
  Trash2,
  Undo2,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  BOARD_NAMES,
  CLASS_LEVELS,
  EXAM_TYPES,
  SECTION_DEFAULT_TITLES,
  SECTION_DEPT_LETTERS,
  toBengaliDigits,
  type DiagramTemplateId,
  type GeneratedQuestion,
  type PaperFolder,
  type QuestionPaper,
  type QuestionSectionType,
} from '../types';
import { buildOfflineQuestionPaper } from '../data/offlineQuestions';
import { exportQuestionPaperDocx } from '../utils/exportDocx';
import { isNativeCapacitor, saveBlobFile } from '../utils/fileExport';
import { DIAGRAM_TEMPLATE_OPTIONS, DiagramArtwork } from './DiagramArtwork';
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
const DEFAULT_SECTION_ORDER: QuestionSectionType[] = ['creative', 'short', 'diagram', 'mcq'];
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

function defaultColsForSection(sec: QuestionSectionType, fallback: 1 | 2): 1 | 2 {
  if (sec === 'mcq') return 2;
  if (sec === 'creative' || sec === 'diagram') return 1;
  return fallback;
}

function defaultInstructionForSection(sec: QuestionSectionType, count: number): string {
  if (sec === 'creative') return `সকল প্রশ্নের উত্তর দাও (মোট ${toBengaliDigits(count)}টি প্রশ্ন)।`;
  if (sec === 'short') return 'প্রতিটি প্রশ্নের উত্তর সংক্ষেপে লেখো।';
  if (sec === 'diagram') return 'চিত্রটি পর্যবেক্ষণ করে সংশ্লিষ্ট প্রশ্নগুলোর উত্তর দাও।';
  return 'সঠিক উত্তরটি নির্বাচন করো (প্রতিটি প্রশ্নের মান ১)।';
}

/** Renumber global `number` AND independent per-section `sectionNumber` (always 1, 2, 3...) */
function renumberPaperQuestions(
  questions: GeneratedQuestion[],
  order: QuestionSectionType[]
): GeneratedQuestion[] {
  const fullOrder = [...order];
  for (const q of questions) {
    if (!fullOrder.includes(q.type)) fullOrder.push(q.type);
  }
  const out: GeneratedQuestion[] = [];
  let globalNum = 1;
  for (const sec of fullOrder) {
    const items = questions.filter((q) => q.type === sec);
    items.forEach((q, idx) => {
      out.push({ ...q, number: globalNum++, sectionNumber: idx + 1 });
    });
  }
  return out;
}

/** Shuffle ONLY MCQs while keeping linked context groups intact and updating section-local numbers */
function shuffleMcqsPreserveGroups(
  questions: GeneratedQuestion[],
  order: QuestionSectionType[]
): GeneratedQuestion[] {
  const mcqs = questions.filter((q) => q.type === 'mcq');
  const others = questions.filter((q) => q.type !== 'mcq');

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

  for (let i = units.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [units[i], units[j]] = [units[j], units[i]];
  }

  const shuffledMcqs: GeneratedQuestion[] = [];
  let secNum = 1;
  for (const unit of units) {
    const startSec = secNum;
    const endSec = secNum + unit.length - 1;
    unit.forEach((q, idx) => {
      let updatedStem = q.stem;
      if (idx === 0 && unit.length > 1 && updatedStem && q.groupId) {
        updatedStem = updatedStem.replace(
          /পড়ে\s+[০-৯0-9\s,ও]+নং\s+প্রশ্নের/,
          `পড়ে ${toBengaliDigits(startSec)} ও ${toBengaliDigits(endSec)} নং প্রশ্নের`
        );
      }
      let options = q.options;
      if (q.mcqSubType !== 'multi' && Array.isArray(q.options) && q.options.length === 4) {
        options = [...q.options];
        for (let k = options.length - 1; k > 0; k--) {
          const r = Math.floor(Math.random() * (k + 1));
          [options[k], options[r]] = [options[r], options[k]];
        }
      }
      shuffledMcqs.push({ ...q, sectionNumber: secNum++, stem: updatedStem, options });
    });
  }

  return renumberPaperQuestions([...others, ...shuffledMcqs], order);
}

/** Estimate how many A4 pages the current paper will take when printed */
function estimateA4Pages(paper: QuestionPaper, fontSizePt: number, marginMm: number): number {
  const cq = paper.questions.filter((q) => q.type === 'creative').length;
  const sh = paper.questions.filter((q) => q.type === 'short').length;
  const dg = paper.questions.filter((q) => q.type === 'diagram').length;
  const mcq = paper.questions.filter((q) => q.type === 'mcq').length;
  const multi = paper.questions.filter((q) => q.type === 'mcq' && q.mcqSubType === 'multi').length;
  const ctx = paper.questions.filter((q) => q.type === 'mcq' && q.mcqSubType === 'context').length;

  // Approximate height in "A4 content units" (1.0 = 1 full A4 page at 9pt, 7mm margin)
  const fontScale = (fontSizePt / 9) * (1 + (marginMm - 7) * 0.025);
  const headerUnits = 0.22 * fontScale;
  const writtenUnits = (cq * 0.29 + sh * 0.068 + dg * 0.28) * fontScale;
  // MCQs are usually 2-column (~22-30 fit comfortably per A4 page at 8.5-9pt)
  const mcqUnits = ((mcq * 0.036 + multi * 0.022 + ctx * 0.015) * fontScale) + (mcq > 0 ? 0.06 : 0);

  if (paper.pageBreakBeforeSection && writtenUnits > 0.08 && mcqUnits > 0.06) {
    return Math.max(1, Math.ceil(headerUnits + writtenUnits)) + Math.max(1, Math.ceil(mcqUnits));
  }
  return Math.max(1, Math.ceil(headerUnits + writtenUnits + mcqUnits));
}

function createBlankQuestion(type: QuestionSectionType, nextGlobal: number, nextSec: number): GeneratedQuestion {
  if (type === 'creative') {
    return {
      number: nextGlobal,
      sectionNumber: nextSec,
      type: 'creative',
      marks: 10,
      stem: 'এখানে বাস্তবভিত্তিক উদ্দীপক লিখুন...',
      question: 'উদ্দীপকের আলোকে নিচের প্রশ্নগুলোর উত্তর দাও:',
      subQuestions: [
        'ক. জ্ঞানমূলক প্রশ্ন লিখুন। [১]',
        'খ. অনুধাবনমূলক প্রশ্ন লিখুন। [২]',
        'গ. প্রয়োগমূলক প্রশ্ন লিখুন। [৩]',
        'ঘ. উচ্চতর দক্ষতামূলক প্রশ্ন লিখুন। [৪]',
      ],
      answer: 'মূল উত্তর সংকেত লিখুন।',
    };
  }
  if (type === 'short') {
    return {
      number: nextGlobal,
      sectionNumber: nextSec,
      type: 'short',
      marks: 2,
      question: 'নতুন সংক্ষিপ্ত প্রশ্ন এখানে লিখুন।',
      answer: 'সংক্ষিপ্ত উত্তর লিখুন।',
    };
  }
  if (type === 'diagram') {
    return {
      number: nextGlobal,
      sectionNumber: nextSec,
      type: 'diagram',
      marks: 5,
      diagramTemplate: 'right_triangle',
      diagramCaption: `চিত্র-${toBengaliDigits(nextSec)}: সমকোণী ত্রিভুজ ABC`,
      question: 'উপরের চিত্রটি দেখে নিচের প্রশ্নগুলোর উত্তর দাও:',
      subQuestions: [
        'ক. চিত্র থেকে প্রাথমিক তথ্যটি নির্ণয় করো। [২]',
        'খ. সূত্র প্রয়োগ করে ফলাফল বিশ্লেষণ করো। [৩]',
      ],
      answer: 'উত্তর সংকেত লিখুন।',
    };
  }
  return {
    number: nextGlobal,
    sectionNumber: nextSec,
    type: 'mcq',
    mcqSubType: 'simple',
    marks: 1,
    question: 'নতুন বহুনির্বাচনী প্রশ্ন এখানে লিখুন?',
    options: ['বিকল্প ১', 'বিকল্প ২', 'বিকল্প ৩', 'বিকল্প ৪'],
    answer: 'বিকল্প ১',
  };
}

export function QuestionGeneratorView({
  savedPapers,
  onSavePaper,
  onDeletePaper,
}: Props) {
  const [folders, setFolders] = useState<PaperFolder[]>(() => readFolders());
  const [activeFolderId, setActiveFolderId] = useState('');
  const [folderMetaMap, setFolderMetaMap] = useState(() => readFolderMetaMap());
  const [importedExtras, setImportedExtras] = useState<QuestionPaper[]>(() => readImportedPapers());

  // Form basics
  const [institutionHeader, setInstitutionHeader] = useState('');
  const [boardName, setBoardName] = useState('রাজশাহী শিক্ষা বোর্ড');
  const [examName, setExamName] = useState('মডেল টেস্ট');
  const [examYear, setExamYear] = useState(toBengaliDigits(new Date().getFullYear()));
  const [classLevel, setClassLevel] = useState('৯ম-১০ম (SSC)');
  const [subject, setSubject] = useState('গণিত');
  const [subjectCode, setSubjectCode] = useState('১০৯');
  const [topic, setTopic] = useState('ত্রিকোণমিতি ও জ্যামিতি');
  const [difficulty, setDifficulty] = useState('মাঝারি');
  const [duration, setDuration] = useState('১ ঘণ্টা ৩০ মিনিট');

  // Granular Smart Question Breakdown (Defaults to crisp 50-mark board model!)
  const [cqCount, setCqCount] = useState(2);
  const [shortCount, setShortCount] = useState(5);
  const [diagramCount, setDiagramCount] = useState(1);
  const [simpleMcqCount, setSimpleMcqCount] = useState(11);
  const [multiMcqCount, setMultiMcqCount] = useState(2);
  const [contextMcqCount, setContextMcqCount] = useState(2);
  const [sectionOrder, setSectionOrder] = useState<QuestionSectionType[]>(DEFAULT_SECTION_ORDER);
  const [includeAnswerKey, setIncludeAnswerKey] = useState(true);
  const [answerKeyNewPage, setAnswerKeyNewPage] = useState(true);

  // Authentic A4 board exam print/export preferences
  const [columnLayout, setColumnLayout] = useState<1 | 2>(2);
  const [fontFamily, setFontFamily] = useState<FontChoice>('Bornomala');
  const [fontSizePt, setFontSizePt] = useState(9);
  const [marginMm, setMarginMm] = useState(7);
  const [setCode, setSetCode] = useState<(typeof SET_OPTIONS)[number]>('ক');
  const [showStudentLine, setShowStudentLine] = useState(true);
  const [footerNote, setFooterNote] = useState('');

  // Paper state + Undo history
  const [generating, setGenerating] = useState(false);
  const [exportingDocx, setExportingDocx] = useState(false);
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [backendUnavailable, setBackendUnavailable] = useState(false);
  const [paper, setPaper] = useState<QuestionPaper | null>(null);
  const [undoStack, setUndoStack] = useState<QuestionPaper[]>([]);
  const [showAnswers, setShowAnswers] = useState(false);
  const [forceStudentPrint, setForceStudentPrint] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  // Smart Download Menus
  const [openMenu, setOpenMenu] = useState<'pdf' | 'docx' | null>(null);
  const menuWrapRef = useRef<HTMLDivElement | null>(null);

  // Interactive Quiz mode
  const [quizMode, setQuizMode] = useState(false);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, string>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (menuWrapRef.current && !menuWrapRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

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
    const t = setTimeout(() => setStatusMsg(''), 3800);
    return () => clearTimeout(t);
  }, [statusMsg]);

  const totalMcqPlanned = simpleMcqCount + multiMcqCount + contextMcqCount;
  const totalQuestionsPlanned = cqCount + shortCount + diagramCount + totalMcqPlanned;
  const totalMarksPlanned = cqCount * 10 + shortCount * 2 + diagramCount * 5 + totalMcqPlanned * 1;

  function commitPaperUpdate(next: QuestionPaper) {
    setPaper((prev) => {
      if (prev) setUndoStack((st) => [...st.slice(-14), prev]);
      return next;
    });
  }

  function handleUndo() {
    setUndoStack((st) => {
      if (st.length === 0) return st;
      const last = st[st.length - 1];
      setPaper(last);
      setStatusMsg('সর্বশেষ পরিবর্তন পূর্বাবস্থায় ফেরানো হয়েছে।');
      return st.slice(0, -1);
    });
  }

  function applyPreset(
    preset: 'model_50_full' | 'model_50_cq_mcq' | 'mcq_30' | 'class_test' | 'cq_only'
  ) {
    if (preset === 'model_50_full') {
      setCqCount(2);
      setShortCount(5);
      setDiagramCount(1);
      setSimpleMcqCount(11);
      setMultiMcqCount(2);
      setContextMcqCount(2);
      setSectionOrder(['creative', 'short', 'diagram', 'mcq']);
      setDuration('১ ঘণ্টা ৩০ মিনিট');
      setFontSizePt(9);
      setMarginMm(7);
      setAnswerKeyNewPage(true);
    } else if (preset === 'model_50_cq_mcq') {
      setCqCount(3);
      setShortCount(0);
      setDiagramCount(0);
      setSimpleMcqCount(14);
      setMultiMcqCount(4);
      setContextMcqCount(2);
      setSectionOrder(['creative', 'mcq', 'short', 'diagram']);
      setDuration('২ ঘণ্টা');
      setFontSizePt(9);
      setMarginMm(7);
      setAnswerKeyNewPage(true);
    } else if (preset === 'mcq_30') {
      setCqCount(0);
      setShortCount(0);
      setDiagramCount(0);
      setSimpleMcqCount(20);
      setMultiMcqCount(6);
      setContextMcqCount(4);
      setDuration('৩০ মিনিট');
      setColumnLayout(2);
      setFontSizePt(9);
      setMarginMm(7);
    } else if (preset === 'class_test') {
      setCqCount(0);
      setShortCount(5);
      setDiagramCount(0);
      setSimpleMcqCount(8);
      setMultiMcqCount(2);
      setContextMcqCount(0);
      setSectionOrder(['short', 'mcq', 'creative', 'diagram']);
      setDuration('৪০ মিনিট');
      setFontSizePt(9.5);
      setMarginMm(9);
    } else if (preset === 'cq_only') {
      setCqCount(4);
      setShortCount(0);
      setDiagramCount(0);
      setSimpleMcqCount(0);
      setMultiMcqCount(0);
      setContextMcqCount(0);
      setDuration('২ ঘণ্টা ৩০ মিনিট');
      setColumnLayout(1);
      setFontSizePt(10);
      setMarginMm(9);
    }
  }

  function applySmartLayoutDefaults(target: QuestionPaper) {
    const marks = target.totalMarks || target.questions.reduce((s, q) => s + (q.marks || 1), 0);
    if (marks >= 45 && marks <= 60) {
      setFontSizePt(9);
      setMarginMm(7);
      setColumnLayout(2);
    } else if (target.paperType === 'creative') {
      setColumnLayout(1);
      setFontSizePt(10);
      setMarginMm(9);
    } else if (target.questions.length >= 24) {
      setColumnLayout(2);
      setFontSizePt(8.5);
      setMarginMm(7);
    } else {
      setColumnLayout(2);
      setFontSizePt(9.5);
      setMarginMm(8);
    }
    setShowAnswers(false);
  }

  function handleFitTwoPages() {
    if (!paper) return;
    const hasWritten = paper.questions.some((q) => q.type !== 'mcq');
    const hasMcq = paper.questions.some((q) => q.type === 'mcq');
    setFontSizePt(paper.questions.length > 26 ? 8.5 : 9);
    setMarginMm(7);
    setAnswerKeyNewPage(true);
    setShowStudentLine(true);
    setShowAnswers(false);
    commitPaperUpdate({
      ...paper,
      sectionMeta: {
        ...(paper.sectionMeta || {}),
        creative: { ...(paper.sectionMeta?.creative || {}), columns: 1 },
        diagram: { ...(paper.sectionMeta?.diagram || {}), columns: 1 },
        short: { ...(paper.sectionMeta?.short || {}), columns: paper.questions.filter((q) => q.type === 'short').length >= 6 ? 2 : 1 },
        mcq: { ...(paper.sectionMeta?.mcq || {}), columns: 2 },
      },
      pageBreakBeforeSection: hasWritten && hasMcq ? 'mcq' : '',
    });
    setStatusMsg('৫০ মার্কের A4 দুই-পৃষ্ঠার (সামনে-পেছনে) অপটিমাল লেআউট প্রয়োগ করা হয়েছে!');
  }

  function moveSectionInOrder(sec: QuestionSectionType, dir: -1 | 1, applyToPaper = false) {
    const base = applyToPaper && paper?.sectionOrder?.length ? [...paper.sectionOrder] : [...sectionOrder];
    for (const s of DEFAULT_SECTION_ORDER) {
      if (!base.includes(s)) base.push(s);
    }
    const visibleOnly =
      applyToPaper && paper
        ? base.filter((s) => paper.questions.some((q) => q.type === s))
        : base;
    const idx = visibleOnly.indexOf(sec);
    const swapIdx = idx + dir;
    if (idx < 0 || swapIdx < 0 || swapIdx >= visibleOnly.length) return;
    const swapWith = visibleOnly[swapIdx];
    const a = base.indexOf(sec);
    const b = base.indexOf(swapWith);
    [base[a], base[b]] = [base[b], base[a]];
    setSectionOrder(base);
    if (applyToPaper && paper) {
      commitPaperUpdate({
        ...paper,
        sectionOrder: base,
        questions: renumberPaperQuestions(paper.questions, base),
      });
      setStatusMsg('বিভাগের ক্রম ও প্রশ্ন নম্বর স্বয়ংক্রিয়ভাবে আপডেট হয়েছে!');
    }
  }

  function handleSelectFolder(folderId: string) {
    setActiveFolderId(folderId);
    const f = folders.find((item) => item.id === folderId);
    if (f) setInstitutionHeader(f.name);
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
      app: 'Rajshahi Edu Hub প্রশ্নপত্র আর্কাইভ',
      exportedAt: new Date().toISOString(),
      folders,
      papers: mergedSavedPapers,
      folderMetaMap,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const filename = `raj_edu_hub_question_backup_${new Date().toISOString().slice(0, 10)}.json`;
    const mode = await saveBlobFile(blob, filename, 'প্রশ্নপত্র ব্যাকআপ');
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
            ...savedPapers.map((p) => (p.id ? `imp-${p.id}` : '')),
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
    setUndoStack([]);

    const offline = buildOfflineQuestionPaper({
      classLevel,
      subject: subject.trim() || 'গণিত',
      topic: topic.trim() || 'সাধারণ অধ্যায়',
      simpleMcqCount,
      multiMcqCount,
      contextMcqCount,
      shortCount,
      cqCount,
      diagramCount,
      difficulty,
      institutionHeader: institutionHeader.trim(),
      boardName,
      examName: examName.trim(),
      examYear: examYear.trim(),
      subjectCode: subjectCode.trim(),
      duration: duration.trim(),
      includeAnswerKey,
      sectionOrder,
    });
    setPaper({ ...offline, setCode: setCode || undefined, footerNote: footerNote.trim() });
    applySmartLayoutDefaults(offline);
    setStatusMsg('বোর্ড মানের প্রশ্নপত্র তৈরি হয়েছে! প্রয়োজনে “সম্পূর্ণ এডিট” দিয়ে যেকোনো অংশ বদলান।');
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
    setUndoStack([]);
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
          boardName,
          examName: examName.trim(),
          examYear: examYear.trim(),
          classLevel,
          subject: subject.trim(),
          subjectCode: subjectCode.trim(),
          topic: topic.trim(),
          simpleMcqCount,
          multiMcqCount,
          contextMcqCount,
          shortCount,
          cqCount,
          diagramCount,
          sectionOrder,
          includeAnswerKey,
          difficulty,
          duration: duration.trim(),
        }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        setBackendUnavailable(true);
        setError(
          'এই মোবাইল অ্যাপ/স্ট্যাটিক ভার্সনে লাইভ AI সার্ভার সংযুক্ত নেই। নিচের বাটনে ক্লিক করে সাথে সাথে বোর্ড মানের অফলাইন প্রশ্নপত্র তৈরি করুন।'
        );
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setBackendUnavailable(true);
        setError(data?.error || 'AI সার্ভার থেকে প্রশ্নপত্র তৈরি করতে সমস্যা হয়েছে।');
        return;
      }
      const rawPaper = data as QuestionPaper;
      const ord = rawPaper.sectionOrder?.length ? rawPaper.sectionOrder : sectionOrder;
      const renumbered = renumberPaperQuestions(rawPaper.questions || [], ord);
      const hasWritten = renumbered.some((q) => q.type !== 'mcq');
      const hasMcq = renumbered.some((q) => q.type === 'mcq');
      const nextPaper: QuestionPaper = {
        ...rawPaper,
        questions: renumbered,
        boardName,
        examName: examName.trim() || rawPaper.title,
        examYear: examYear.trim(),
        subjectCode: subjectCode.trim(),
        setCode: setCode || undefined,
        footerNote: footerNote.trim(),
        includeAnswerKey,
        sectionOrder: ord,
        pageBreakBeforeSection: hasWritten && hasMcq ? 'mcq' : '',
      };
      setPaper(nextPaper);
      applySmartLayoutDefaults(nextPaper);
      setStatusMsg('AI প্রশ্নপত্র সফলভাবে তৈরি ও বিভাগভিত্তিক ক্রমিকে সাজানো হয়েছে!');
    } catch {
      setBackendUnavailable(true);
      setError(
        'লাইভ AI সার্ভারের সাথে সংযোগ পাওয়া যায়নি। নিচের বাটন থেকে অফলাইন নমুনা প্রশ্নপত্র তৈরি করুন।'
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
        totalMarks: paper.questions.reduce((s, q) => s + (q.marks || 1), 0),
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

  async function handleDownloadDocx(withAnswers: boolean) {
    if (!paper) return;
    setOpenMenu(null);
    setExportingDocx(true);
    try {
      await exportQuestionPaperDocx({
        paper: {
          ...paper,
          totalMarks: paper.questions.reduce((s, q) => s + (q.marks || 1), 0),
        },
        columnLayout,
        fontFamily,
        fontSizePt,
        marginMm,
        setCode: setCode || undefined,
        subjectCode: subjectCode.trim() || undefined,
        showStudentLine,
        includeAnswerKey: withAnswers,
        answerKeyNewPage,
        footerNote: footerNote.trim() || undefined,
      });
      setStatusMsg(
        withAnswers
          ? `উত্তরসহ Word (.docx) ডাউনলোড হয়েছে! (${fontFamily}, ${toBengaliDigits(fontSizePt)} pt)`
          : `ছাত্র কপি Word (.docx) ডাউনলোড হয়েছে! (${fontFamily}, ${toBengaliDigits(fontSizePt)} pt)`
      );
    } catch {
      setError('Word (.docx) ফাইল তৈরি করতে সমস্যা হয়েছে।');
    } finally {
      setExportingDocx(false);
    }
  }

  function handlePrintPdf(withAnswers: boolean) {
    if (!paper) return;
    setOpenMenu(null);
    const prevAnswers = showAnswers;
    const prevEdit = editMode;
    const prevTitle = document.title;
    setEditMode(false);
    setShowAnswers(withAnswers);
    setForceStudentPrint(!withAnswers);
    document.title = `${paper.subject}_${paper.classLevel}${setCode ? `_সেট-${setCode}` : ''}${withAnswers ? '_উত্তরসহ' : ''}`;

    if (isNativeCapacitor()) {
      setStatusMsg(
        'APK ভার্সনে সরাসরি প্রিন্ট না হলে পাশের “Word (.docx)” বাটনে চাপ দিয়ে ফাইলটি শেয়ার/সেভ করুন।'
      );
    }

    let restored = false;
    const restore = () => {
      if (restored) return;
      restored = true;
      window.removeEventListener('afterprint', restore);
      document.title = prevTitle;
      setShowAnswers(prevAnswers);
      setForceStudentPrint(false);
      setEditMode(prevEdit);
    };

    window.addEventListener('afterprint', restore);
    setTimeout(() => {
      try {
        window.print();
      } catch {
        setError('এই ডিভাইসে সরাসরি PDF প্রিন্ট চালু হয়নি। Word (.docx) ডাউনলোড করে প্রিন্ট করুন।');
        restore();
      } finally {
        setTimeout(restore, 12000);
      }
    }, 120);
  }

  function handleShuffleSet() {
    if (!paper) return;
    const setOrder: (typeof SET_OPTIONS)[number][] = ['ক', 'খ', 'গ', 'ঘ'];
    const curIdx = setOrder.indexOf(setCode);
    const nextSet = setOrder[(curIdx + 1) % setOrder.length];
    const ord = paper.sectionOrder?.length ? paper.sectionOrder : DEFAULT_SECTION_ORDER;
    const shuffledQuestions = shuffleMcqsPreserveGroups(paper.questions, ord);
    setSetCode(nextSet);
    commitPaperUpdate({ ...paper, setCode: nextSet, questions: shuffledQuestions });
    setStatusMsg(`সেট “${nextSet}” এর জন্য MCQ রিশাফেল ও উত্তরমালা আপডেট হয়েছে!`);
  }

  function updateQuestionByGlobalNum(num: number, patch: Partial<GeneratedQuestion>) {
    if (!paper) return;
    const nextQuestions = paper.questions.map((q) => (q.number === num ? { ...q, ...patch } : q));
    const totalMarks = nextQuestions.reduce((s, q) => s + (q.marks || 1), 0);
    setPaper({ ...paper, questions: nextQuestions, totalMarks });
  }

  function moveQuestionWithinSection(q: GeneratedQuestion, dir: -1 | 1) {
    if (!paper) return;
    const ord = paper.sectionOrder?.length ? paper.sectionOrder : DEFAULT_SECTION_ORDER;
    const sameType = paper.questions.filter((item) => item.type === q.type);
    const idx = sameType.findIndex((item) => item.number === q.number);
    const swapIdx = idx + dir;
    if (idx < 0 || swapIdx < 0 || swapIdx >= sameType.length) return;
    const updated = [...sameType];
    [updated[idx], updated[swapIdx]] = [updated[swapIdx], updated[idx]];
    const others = paper.questions.filter((item) => item.type !== q.type);
    commitPaperUpdate({
      ...paper,
      questions: renumberPaperQuestions([...others, ...updated], ord),
    });
  }

  function duplicateQuestion(q: GeneratedQuestion) {
    if (!paper) return;
    const ord = paper.sectionOrder?.length ? paper.sectionOrder : DEFAULT_SECTION_ORDER;
    const copy: GeneratedQuestion = {
      ...q,
      options: q.options ? [...q.options] : undefined,
      subQuestions: q.subQuestions ? [...q.subQuestions] : undefined,
      groupId: undefined,
    };
    const nextList = [...paper.questions];
    const idx = nextList.findIndex((item) => item.number === q.number);
    nextList.splice(idx + 1, 0, copy);
    const renum = renumberPaperQuestions(nextList, ord);
    commitPaperUpdate({
      ...paper,
      questions: renum,
      totalMarks: renum.reduce((s, it) => s + (it.marks || 1), 0),
    });
    setStatusMsg('প্রশ্নটির একটি কপি নিচে যুক্ত হয়েছে।');
  }

  function deleteQuestion(num: number) {
    if (!paper) return;
    if (paper.questions.length <= 1) {
      setStatusMsg('প্রশ্নপত্রে কমপক্ষে ১টি প্রশ্ন থাকতে হবে।');
      return;
    }
    const ord = paper.sectionOrder?.length ? paper.sectionOrder : DEFAULT_SECTION_ORDER;
    const filtered = paper.questions.filter((q) => q.number !== num);
    const renum = renumberPaperQuestions(filtered, ord);
    commitPaperUpdate({
      ...paper,
      questions: renum,
      totalMarks: renum.reduce((s, it) => s + (it.marks || 1), 0),
    });
    setStatusMsg('প্রশ্ন মুছে ফেলা হয়েছে ও ক্রমিক আপডেট হয়েছে।');
  }

  function addQuestionToSection(type: QuestionSectionType) {
    if (!paper) return;
    const ord = paper.sectionOrder?.length ? [...paper.sectionOrder] : [...DEFAULT_SECTION_ORDER];
    if (!ord.includes(type)) ord.push(type);
    const sameCount = paper.questions.filter((q) => q.type === type).length;
    const newQ = createBlankQuestion(type, paper.questions.length + 1, sameCount + 1);
    const renum = renumberPaperQuestions([...paper.questions, newQ], ord);
    commitPaperUpdate({
      ...paper,
      sectionOrder: ord,
      questions: renum,
      totalMarks: renum.reduce((s, it) => s + (it.marks || 1), 0),
    });
    setEditMode(true);
    setStatusMsg(`“${SECTION_DEFAULT_TITLES[type]}” বিভাগে নতুন প্রশ্ন যুক্ত হয়েছে!`);
  }

  function handleDiagramImageUpload(qNumber: number, file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (dataUrl.startsWith('data:image/')) {
        updateQuestionByGlobalNum(qNumber, {
          diagramDataUrl: dataUrl,
          diagramTemplate: 'custom',
        });
        setStatusMsg('কাস্টম চিত্র প্রশ্নপত্রে যুক্ত হয়েছে!');
      }
    };
    reader.readAsDataURL(file);
  }

  function updateSectionMeta(
    sec: QuestionSectionType,
    patch: { title?: string; instruction?: string; columns?: 1 | 2 }
  ) {
    if (!paper) return;
    commitPaperUpdate({
      ...paper,
      sectionMeta: {
        ...(paper.sectionMeta || {}),
        [sec]: {
          ...(paper.sectionMeta?.[sec] || {}),
          ...patch,
        },
      },
    });
  }

  function togglePageBreakBefore(sec: QuestionSectionType) {
    if (!paper) return;
    const next = paper.pageBreakBeforeSection === sec ? '' : sec;
    commitPaperUpdate({ ...paper, pageBreakBeforeSection: next });
  }

  const activeSections = useMemo(() => {
    if (!paper) return [];
    const ord = [...(paper.sectionOrder?.length ? paper.sectionOrder : DEFAULT_SECTION_ORDER)];
    for (const q of paper.questions) {
      if (!ord.includes(q.type)) ord.push(q.type);
    }
    return ord
      .map((type) => ({
        type,
        questions: paper.questions.filter((q) => q.type === type),
      }))
      .filter((s) => s.questions.length > 0);
  }, [paper]);

  const mcqQuestions = useMemo(
    () =>
      paper?.questions.filter((q) => q.type === 'mcq' && q.options && q.options.length > 0) || [],
    [paper]
  );

  const paperTotalMarks = useMemo(
    () => paper?.questions.reduce((s, q) => s + (q.marks || 1), 0) || 0,
    [paper]
  );

  const estimatedPages = useMemo(
    () => (paper ? estimateA4Pages(paper, fontSizePt, marginMm) : 0),
    [paper, fontSizePt, marginMm]
  );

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
    '--paper-line-height': fontSizePt <= 8.5 ? '1.22' : fontSizePt <= 9.5 ? '1.28' : fontSizePt <= 10.5 ? '1.35' : '1.42',
    '--paper-print-pad': '0px',
    paddingLeft: `${marginMm}mm`,
    paddingRight: `${marginMm}mm`,
    paddingTop: `${marginMm}mm`,
    paddingBottom: `${marginMm}mm`,
  } as React.CSSProperties;

  const inputCls =
    'w-full min-h-[40px] rounded-xl border border-blue-200 dark:border-blue-900/60 bg-white dark:bg-[#0D1626] px-3 py-1.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600';

  const miniNumCls =
    'w-full min-h-[36px] rounded-lg border border-blue-200 dark:border-blue-900/60 bg-white dark:bg-[#0D1626] px-2 text-sm font-bold tabular-nums text-center focus:outline-none focus:ring-2 focus:ring-blue-600';

  function renderBoardQuestion(
    q: GeneratedQuestion,
    secIdxInList: number,
    secTotal: number,
    secCols: 1 | 2
  ) {
    const displayNum = secIdxInList + 1; // Always section-local 1, 2, 3...
    const isMcq = q.type === 'mcq' && Array.isArray(q.options) && q.options.length > 0;
    const isDiagram = q.type === 'diagram';
    const optGrid = isMcq && q.options ? getOptionGridClass(q.options, secCols) : '';
    const qLines = q.question.split('\n').map((l) => l.trim()).filter(Boolean);

    return (
      <div
        key={`${q.type}-${q.number}`}
        className={`board-q-item relative ${
          editMode
            ? 'mb-2.5 p-2 rounded-md border border-dashed border-amber-500/80 bg-amber-50/35'
            : fontSizePt <= 9
            ? 'mb-1.5'
            : 'mb-2'
        }`}
      >
        {/* Per-question inline toolbar (edit mode only) */}
        {editMode && (
          <div className="no-print flex flex-wrap items-center justify-between gap-1 mb-1.5 pb-1 border-b border-dashed border-amber-400/70 text-[10.5px]">
            <div className="flex items-center gap-1 font-bold text-amber-900">
              <span>প্রশ্ন #{toBengaliDigits(displayNum)}</span>
              <span className="inline-flex items-center gap-0.5 ml-1">
                মান:
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={q.marks}
                  onChange={(e) =>
                    updateQuestionByGlobalNum(q.number, {
                      marks: Math.max(1, Number(e.target.value) || 1),
                    })
                  }
                  className="w-10 px-1 py-0.5 bg-white border border-amber-500 rounded text-center tabular-nums"
                />
              </span>
            </div>
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                disabled={secIdxInList === 0}
                onClick={() => moveQuestionWithinSection(q, -1)}
                title="উপরে নিন"
                className="p-1 rounded bg-white border border-slate-300 hover:bg-slate-100 disabled:opacity-35"
              >
                <ArrowUp className="w-3 h-3" />
              </button>
              <button
                type="button"
                disabled={secIdxInList === secTotal - 1}
                onClick={() => moveQuestionWithinSection(q, 1)}
                title="নিচে নিন"
                className="p-1 rounded bg-white border border-slate-300 hover:bg-slate-100 disabled:opacity-35"
              >
                <ArrowDown className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => duplicateQuestion(q)}
                title="কপি করুন"
                className="p-1 rounded bg-white border border-slate-300 hover:bg-slate-100"
              >
                <Copy className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => deleteQuestion(q.number)}
                title="মুছে ফেলুন"
                className="p-1 rounded bg-rose-50 border border-rose-300 text-rose-700 hover:bg-rose-100"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          </div>
        )}

        {/* Stem (উদ্দীপক) Box */}
        {(q.stem || (editMode && (q.type === 'creative' || q.mcqSubType === 'context'))) && (
          <div className="mb-1 border border-neutral-500 border-l-[3px] border-l-neutral-900 bg-neutral-50/70 px-2 py-1 text-[0.93em] text-neutral-900 leading-snug whitespace-pre-line">
            {editMode ? (
              <textarea
                rows={2}
                value={q.stem || ''}
                placeholder="উদ্দীপক লিখুন (ঐচ্ছিক)"
                onChange={(e) => updateQuestionByGlobalNum(q.number, { stem: e.target.value })}
                className="w-full bg-white border border-dashed border-amber-600 p-1 text-inherit rounded-sm"
              />
            ) : (
              q.stem
            )}
          </div>
        )}

        {/* Vector SVG Diagram or Uploaded Image for চিত্রভিত্তিক প্রশ্ন */}
        {isDiagram && (
          <div className="my-1">
            <DiagramArtwork
              templateId={q.diagramTemplate}
              customDataUrl={q.diagramDataUrl}
              caption={q.diagramCaption}
              compact={secCols === 2 || fontSizePt <= 9}
            />
            {editMode && (
              <div className="no-print mt-1 p-2 rounded bg-white border border-slate-300 flex flex-wrap items-center gap-1.5 text-[10.5px]">
                <select
                  value={q.diagramTemplate || 'right_triangle'}
                  onChange={(e) => {
                    const tpl = e.target.value as DiagramTemplateId;
                    const opt = DIAGRAM_TEMPLATE_OPTIONS.find((d) => d.id === tpl);
                    updateQuestionByGlobalNum(q.number, {
                      diagramTemplate: tpl,
                      diagramDataUrl: tpl === 'custom' ? q.diagramDataUrl : undefined,
                      diagramCaption: opt ? opt.defaultCaption : q.diagramCaption,
                    });
                  }}
                  className="px-1.5 py-1 rounded border border-slate-300 bg-white font-semibold"
                >
                  {DIAGRAM_TEMPLATE_OPTIONS.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label} ({t.shortDesc})
                    </option>
                  ))}
                  {q.diagramDataUrl && <option value="custom">আপলোডকৃত কাস্টম ছবি</option>}
                </select>
                <label className="inline-flex items-center gap-1 px-2 py-1 rounded border border-blue-600 text-blue-800 bg-blue-50 font-semibold cursor-pointer hover:bg-blue-100">
                  <ImagePlus className="w-3 h-3" />
                  ছবি আপলোড
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleDiagramImageUpload(q.number, f);
                      e.target.value = '';
                    }}
                  />
                </label>
                <input
                  type="text"
                  value={q.diagramCaption || ''}
                  placeholder="চিত্রের ক্যাপশন..."
                  onChange={(e) =>
                    updateQuestionByGlobalNum(q.number, { diagramCaption: e.target.value })
                  }
                  className="flex-1 min-w-[140px] px-2 py-1 rounded border border-slate-300"
                />
              </div>
            )}
          </div>
        )}

        {/* Question Header Row */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-1 min-w-0 flex-1">
            <span className="font-bold tabular-nums shrink-0">
              {toBengaliDigits(displayNum)}।
            </span>
            {editMode ? (
              <textarea
                rows={qLines.length > 1 ? Math.min(qLines.length, 4) : 1}
                value={q.question}
                onChange={(e) => updateQuestionByGlobalNum(q.number, { question: e.target.value })}
                className="w-full bg-white border border-dashed border-amber-600 p-1 text-inherit rounded-sm"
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
          {!isMcq && !editMode && (
            <span className="text-[0.86em] font-bold tabular-nums text-neutral-900 shrink-0">
              [{toBengaliDigits(q.marks)}]
            </span>
          )}
        </div>

        {/* MCQ Options */}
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
                  {editMode ? (
                    <input
                      type="radio"
                      name={`ans-${q.number}`}
                      checked={isCorrect}
                      title="সঠিক উত্তর হিসেবে চিহ্নিত করুন"
                      onChange={() => updateQuestionByGlobalNum(q.number, { answer: opt })}
                      className="mt-1 accent-blue-700 shrink-0"
                    />
                  ) : null}
                  <span className="font-semibold shrink-0">({BANG_OPT[idx] || idx + 1})</span>
                  {editMode ? (
                    <input
                      type="text"
                      value={opt}
                      onChange={(e) => {
                        const nextOpts = [...(q.options || [])];
                        const oldVal = nextOpts[idx];
                        nextOpts[idx] = e.target.value;
                        updateQuestionByGlobalNum(q.number, {
                          options: nextOpts,
                          ...(q.answer === oldVal ? { answer: e.target.value } : {}),
                        });
                      }}
                      className="w-full bg-white border border-dashed border-amber-600 px-1 text-inherit rounded-sm"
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

        {/* Creative / Diagram Sub-Questions */}
        {Array.isArray(q.subQuestions) && q.subQuestions.length > 0 && (
          <div className="mt-0.5 pl-4 space-y-0.5 text-[0.94em] text-neutral-900">
            {q.subQuestions.map((sq, idx) =>
              editMode ? (
                <div key={idx} className="flex items-center gap-1">
                  <input
                    type="text"
                    value={sq}
                    onChange={(e) => {
                      const nextSubs = [...(q.subQuestions || [])];
                      nextSubs[idx] = e.target.value;
                      updateQuestionByGlobalNum(q.number, { subQuestions: nextSubs });
                    }}
                    className="flex-1 bg-white border border-dashed border-amber-600 px-1.5 py-0.5 text-inherit rounded-sm"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const nextSubs = (q.subQuestions || []).filter((_, i) => i !== idx);
                      updateQuestionByGlobalNum(q.number, { subQuestions: nextSubs });
                    }}
                    className="p-0.5 text-rose-600 hover:bg-rose-50 rounded"
                    title="উপ-প্রশ্ন মুছুন"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ) : (
                <p key={idx} className="leading-snug">
                  {sq}
                </p>
              )
            )}
            {editMode && (
              <button
                type="button"
                onClick={() =>
                  updateQuestionByGlobalNum(q.number, {
                    subQuestions: [...(q.subQuestions || []), 'নতুন উপ-প্রশ্ন লিখুন। [২]'],
                  })
                }
                className="no-print text-[10px] font-bold text-blue-800 hover:underline inline-flex items-center gap-0.5 pt-0.5"
              >
                <Plus className="w-3 h-3" /> উপ-প্রশ্ন যোগ
              </button>
            )}
          </div>
        )}

        {/* Answer hint (shown when toggled or editable in editMode for non-MCQ) */}
        {(showAnswers || editMode) && !isMcq && (
          <div className="mt-1 ml-4 pl-2 border-l-2 border-neutral-400 text-[0.86em] text-neutral-800 italic">
            <span className="font-semibold not-italic">উত্তর সংকেত: </span>
            {editMode ? (
              <input
                type="text"
                value={q.answer}
                onChange={(e) => updateQuestionByGlobalNum(q.number, { answer: e.target.value })}
                className="w-full mt-0.5 bg-white border border-dashed border-amber-600 px-1.5 py-0.5 not-italic text-inherit rounded-sm"
              />
            ) : (
              q.answer
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <section className="space-y-5">
      <div className="no-print rounded-3xl bg-gradient-to-br from-[#1E3A8A] via-[#1D4ED8] to-[#4338CA] text-white p-5 sm:p-6 shadow-lg border border-blue-400/25 flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1.5 max-w-3xl">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 border border-white/25 text-[11px] font-bold text-blue-100">
            <FileText className="w-3 h-3" />
            সকল বোর্ড মান · A4 ২ পৃষ্ঠা স্টুডিও
          </span>
          <h2 className="text-2xl md:text-3xl font-bold tracking-tight">
            প্রশ্নপত্র স্টুডিও
          </h2>
          <p className="text-xs sm:text-sm text-blue-100/90 leading-relaxed">
            সৃজনশীল, সংক্ষিপ্ত, চিত্রভিত্তিক ও MCQ প্রতিটি বিভাগের আলাদা হেডিং ও স্বতন্ত্র ক্রমিক (১, ২, ৩...), পূর্ণ এডিট স্বাধীনতা এবং ৫০ মার্কের প্রশ্নপত্র A4 পেপারের ২ পৃষ্ঠায় নিখুঁত PDF/DOCX ডাউনলোড।
          </p>
        </div>
      </div>

      <div className="print-layout-root grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Sidebar: Form + Institution Folder Archive */}
        <div className="no-print lg:col-span-4 space-y-4">
          <form
            onSubmit={handleGenerate}
            className="rounded-2xl border border-slate-200 dark:border-[#223330] bg-white dark:bg-[#131E1C] p-4 sm:p-5 space-y-3"
          >
            {/* Institution / Board / Exam */}
            <div>
              <label className="block text-xs font-semibold mb-1">
                প্রতিষ্ঠানের নাম (ঐচ্ছিক শিরোনাম ও ফোল্ডার)
              </label>
              <input
                type="text"
                value={institutionHeader}
                onChange={(e) => setInstitutionHeader(e.target.value)}
                list="saved-folder-names"
                placeholder="যেমন: রাজশাহী কলেজিয়েট স্কুল / পদ্মা কোচিং"
                maxLength={160}
                className={inputCls}
              />
              <datalist id="saved-folder-names">
                {folders.map((f) => (
                  <option key={f.id} value={f.name} />
                ))}
              </datalist>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold mb-1">শিক্ষা বোর্ড মান</label>
                <select
                  value={boardName}
                  onChange={(e) => setBoardName(e.target.value)}
                  className={inputCls}
                >
                  {BOARD_NAMES.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">পরীক্ষার নাম</label>
                <input
                  type="text"
                  value={examName}
                  onChange={(e) => setExamName(e.target.value)}
                  list="exam-type-options"
                  placeholder="মডেল টেস্ট"
                  className={inputCls}
                />
                <datalist id="exam-type-options">
                  {EXAM_TYPES.map((t) => (
                    <option key={t} value={t} />
                  ))}
                </datalist>
              </div>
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
                <label className="block text-xs font-semibold mb-1">সাল</label>
                <input
                  type="text"
                  value={examYear}
                  onChange={(e) => setExamYear(e.target.value)}
                  placeholder="২০২৬"
                  maxLength={10}
                  className={`${inputCls} tabular-nums text-center`}
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label className="block text-xs font-semibold mb-1">বিষয় *</label>
                <input
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="গণিত, পদার্থবিজ্ঞান, বাংলা..."
                  className={inputCls}
                />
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

            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label className="block text-xs font-semibold mb-1">অধ্যায় / টপিক *</label>
                <input
                  type="text"
                  required
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="ত্রিকোণমিতি, গতিবিদ্যা, সমাস"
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

            <div>
              <label className="block text-xs font-semibold mb-1">সময়</label>
              <input
                type="text"
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                placeholder="১ ঘণ্টা ৩০ মিনিট"
                className={inputCls}
              />
            </div>

            {/* Smart Question Breakdown Builder */}
            <div className="rounded-xl bg-slate-50 dark:bg-[#0F1817] border border-slate-200 dark:border-[#223330] p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                  বিভাগভিত্তিক প্রশ্ন বিন্যাস
                </span>
                <span
                  className={`text-[11px] font-bold tabular-nums ${
                    totalMarksPlanned === 50
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-blue-700 dark:text-blue-300'
                  }`}
                >
                  {toBengaliDigits(totalQuestionsPlanned)} প্রশ্ন · {toBengaliDigits(totalMarksPlanned)} নম্বর
                  {totalMarksPlanned === 50 ? ' (A4 ২ পৃষ্ঠা ✓)' : ''}
                </span>
              </div>

              {/* 1-tap Presets */}
              <div className="flex flex-wrap gap-1">
                {(
                  [
                    { id: 'model_50_full', label: '★ ৫০ মার্ক (সব বিভাগ)' },
                    { id: 'model_50_cq_mcq', label: '৫০ মার্ক (CQ+MCQ)' },
                    { id: 'mcq_30', label: '৩০ MCQ' },
                    { id: 'class_test', label: 'ক্লাস টেস্ট' },
                    { id: 'cq_only', label: '৪ CQ' },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyPreset(p.id)}
                    className={`px-2 py-1 rounded-md border text-[11px] font-semibold transition-colors ${
                      p.id === 'model_50_full'
                        ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-200'
                        : 'border-blue-200 dark:border-blue-900/60 bg-white dark:bg-[#0D1626] hover:border-blue-600'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {/* Written & Diagram Counts */}
              <div className="grid grid-cols-3 gap-2 pt-0.5">
                <div>
                  <label className="block text-[10px] font-semibold text-slate-600 dark:text-slate-300 mb-1 leading-tight">
                    সৃজনশীল (১০)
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
                <div>
                  <label className="block text-[10px] font-semibold text-slate-600 dark:text-slate-300 mb-1 leading-tight">
                    সংক্ষিপ্ত (২)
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
                    চিত্রভিত্তিক (৫)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={8}
                    value={diagramCount}
                    onChange={(e) => setDiagramCount(Math.max(0, Number(e.target.value) || 0))}
                    className={miniNumCls}
                  />
                </div>
              </div>

              {/* MCQ Breakdown */}
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[10px] font-semibold text-slate-600 dark:text-slate-300 mb-1 leading-tight">
                    সাধারণ MCQ (১)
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

              {/* Section Order Control */}
              <div className="pt-1 border-t border-slate-200/80 dark:border-[#223330] space-y-1">
                <p className="text-[10.5px] font-semibold text-slate-600 dark:text-slate-400">
                  বিভাগের ক্রম (প্রতিটির ক্রমিক আলাদাভাবে ১ থেকে শুরু):
                </p>
                <div className="grid grid-cols-2 gap-1">
                  {sectionOrder.map((sec, idx) => (
                    <div
                      key={sec}
                      className="flex items-center justify-between gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-[#263A36] bg-white dark:bg-[#131E1C] text-[10.5px] font-semibold"
                    >
                      <span className="truncate">
                        {toBengaliDigits(idx + 1)}. {sec === 'mcq' ? 'MCQ' : sec === 'creative' ? 'সৃজনশীল' : sec === 'short' ? 'সংক্ষিপ্ত' : 'চিত্রভিত্তিক'}
                      </span>
                      <span className="inline-flex shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveSectionInOrder(sec, -1, false)}
                          className="p-0.5 hover:bg-slate-100 dark:hover:bg-[#1D2D2A] rounded disabled:opacity-30"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === sectionOrder.length - 1}
                          onClick={() => moveSectionInOrder(sec, 1, false)}
                          className="p-0.5 hover:bg-slate-100 dark:hover:bg-[#1D2D2A] rounded disabled:opacity-30"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-x-4 gap-y-1.5 pt-1 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeAnswerKey}
                    onChange={(e) => setIncludeAnswerKey(e.target.checked)}
                    className="rounded accent-blue-700"
                  />
                  উত্তরমালা সংযুক্ত
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={answerKeyNewPage}
                    onChange={(e) => setAnswerKeyNewPage(e.target.checked)}
                    className="rounded accent-blue-700"
                  />
                  উত্তর আলাদা পৃষ্ঠায়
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
                    className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold"
                  >
                    অফলাইন নমুনা প্রশ্নপত্র তৈরি করুন
                  </button>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={generating}
              className="w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-700 to-indigo-600 hover:from-blue-800 hover:to-indigo-700 disabled:opacity-60 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors shadow-xs"
            >
              {generating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  প্রশ্নপত্র তৈরি হচ্ছে...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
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
                তাৎক্ষণিক নমুনা প্রশ্নপত্র তৈরি (অফলাইন)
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
              const ord = sp.sectionOrder?.length ? sp.sectionOrder : DEFAULT_SECTION_ORDER;
              setPaper({
                ...sp,
                sectionOrder: ord,
                questions: renumberPaperQuestions(sp.questions, ord),
              });
              if (sp.institutionHeader) setInstitutionHeader(sp.institutionHeader);
              if (sp.boardName) setBoardName(sp.boardName);
              if (sp.examName) setExamName(sp.examName);
              if (sp.examYear) setExamYear(sp.examYear);
              if (sp.subjectCode) setSubjectCode(sp.subjectCode);
              if (sp.setCode) setSetCode(sp.setCode as (typeof SET_OPTIONS)[number]);
              if (sp.footerNote) setFooterNote(sp.footerNote);
              applySmartLayoutDefaults(sp);
              setQuizMode(false);
              setEditMode(false);
              setUndoStack([]);
              setQuizSubmitted(false);
              setSelectedAnswers({});
              setStatusMsg(`“${sp.title}” লোড করা হয়েছে।`);
            }}
            onDeletePaper={handleDeleteAnyPaper}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
          />
        </div>

        {/* Right Main Column: Ornate A4 Board Exam Preview, Smart PDF/DOCX & Full Interactive Controls */}
        <div className="print-col-full lg:col-span-8 space-y-3">
          {statusMsg && (
            <div className="no-print rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-300/70 dark:border-blue-800 px-3.5 py-2 text-xs font-semibold text-blue-800 dark:text-blue-200">
              {statusMsg}
            </div>
          )}

          {!paper ? (
            <div className="no-print rounded-2xl border border-dashed border-blue-300 dark:border-blue-900/60 bg-blue-50/40 dark:bg-[#0D1626]/70 p-8 md:p-12 text-center space-y-4">
              <FileText className="w-11 h-11 mx-auto text-blue-700/75 dark:text-blue-400/75" />
              <div className="space-y-1.5">
                <h3 className="text-xl font-bold">বোর্ড মানের স্মার্ট A4 প্রশ্নপত্র প্রিভিউ</h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 max-w-lg mx-auto leading-relaxed">
                  বাম পাশ থেকে যেকোনো বোর্ড, শ্রেণি ও ৫০ মার্কের প্রিসেট বেছে নিন। প্রতিটি বিভাগে (সৃজনশীল, সংক্ষিপ্ত, চিত্রভিত্তিক, MCQ) আলাদা হেডিং, আলাদা ক্রমিক নম্বর (১, ২, ৩...), এবং ২ পৃষ্ঠার নিখুঁত A4 PDF/DOCX পাবেন।
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    applyPreset('model_50_full');
                    const sample = buildOfflineQuestionPaper({
                      classLevel,
                      subject,
                      topic,
                      cqCount: 2,
                      shortCount: 5,
                      diagramCount: 1,
                      simpleMcqCount: 11,
                      multiMcqCount: 2,
                      contextMcqCount: 2,
                      difficulty,
                      institutionHeader,
                      boardName,
                      examName,
                      examYear,
                      subjectCode,
                      duration: '১ ঘণ্টা ৩০ মিনিট',
                      includeAnswerKey: true,
                      sectionOrder: ['creative', 'short', 'diagram', 'mcq'],
                    });
                    setPaper({ ...sample, setCode: setCode || undefined });
                    applySmartLayoutDefaults(sample);
                    setStatusMsg('৫০ মার্কের নমুনা বোর্ড প্রশ্নপত্র প্রস্তুত!');
                  }}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-gradient-to-r from-blue-700 to-indigo-600 hover:from-blue-800 hover:to-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs"
                >
                  <Sparkles className="w-4 h-4" />
                  ৫০ মার্কের ডেমো প্রশ্নপত্র দেখুন
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Smart Export & Action Toolbar */}
              <div
                ref={menuWrapRef}
                className="no-print flex flex-wrap items-center gap-2"
              >
                {/* Smart PDF Split Button */}
                <div className="relative inline-flex">
                  <button
                    type="button"
                    onClick={() => handlePrintPdf(false)}
                    className="min-h-[42px] pl-3.5 pr-3 py-2 rounded-l-xl bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Printer className="w-4 h-4" />
                    PDF (A4)
                  </button>
                  <button
                    type="button"
                    aria-label="PDF অপশন"
                    onClick={() => setOpenMenu((m) => (m === 'pdf' ? null : 'pdf'))}
                    className="min-h-[42px] px-2 rounded-r-xl border-l border-slate-700 dark:border-slate-300 bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900"
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                  {openMenu === 'pdf' && (
                    <div className="absolute left-0 top-[46px] z-30 w-52 rounded-xl border border-slate-200 dark:border-[#2B403C] bg-white dark:bg-[#131E1C] shadow-xl py-1.5 text-xs">
                      <button
                        type="button"
                        onClick={() => handlePrintPdf(false)}
                        className="w-full px-3.5 py-2 text-left hover:bg-slate-100 dark:hover:bg-[#1D2D2A] font-semibold"
                      >
                        প্রশ্নপত্র PDF (ছাত্র কপি)
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePrintPdf(true)}
                        className="w-full px-3.5 py-2 text-left hover:bg-slate-100 dark:hover:bg-[#1D2D2A] font-semibold"
                      >
                        উত্তরসহ PDF (শিক্ষক কপি)
                      </button>
                    </div>
                  )}
                </div>

                {/* Smart Word (.docx) Split Button */}
                <div className="relative inline-flex">
                  <button
                    type="button"
                    onClick={() => handleDownloadDocx(includeAnswerKey)}
                    disabled={exportingDocx}
                    className="min-h-[42px] pl-3.5 pr-3 py-2 rounded-l-xl bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <FileDown className="w-4 h-4" />
                    {exportingDocx ? 'তৈরি হচ্ছে...' : 'Word (.docx)'}
                  </button>
                  <button
                    type="button"
                    aria-label="DOCX অপশন"
                    onClick={() => setOpenMenu((m) => (m === 'docx' ? null : 'docx'))}
                    disabled={exportingDocx}
                    className="min-h-[42px] px-2 rounded-r-xl border-l border-blue-600 bg-blue-700 hover:bg-blue-800 text-white disabled:opacity-60"
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                  {openMenu === 'docx' && (
                    <div className="absolute left-0 top-[46px] z-30 w-56 rounded-xl border border-slate-200 dark:border-[#2B403C] bg-white dark:bg-[#131E1C] shadow-xl py-1.5 text-xs">
                      <button
                        type="button"
                        onClick={() => handleDownloadDocx(false)}
                        className="w-full px-3.5 py-2 text-left hover:bg-slate-100 dark:hover:bg-[#1D2D2A] font-semibold"
                      >
                        প্রশ্নপত্র Word (ছাত্র কপি)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadDocx(true)}
                        className="w-full px-3.5 py-2 text-left hover:bg-slate-100 dark:hover:bg-[#1D2D2A] font-semibold"
                      >
                        উত্তরসহ Word (শিক্ষক কপি)
                      </button>
                    </div>
                  )}
                </div>

                {!quizMode && (
                  <button
                    type="button"
                    onClick={handleFitTwoPages}
                    title="৫০ মার্কের প্রশ্নপত্র A4 দুই পৃষ্ঠায় ফিট করুন"
                    className="min-h-[42px] px-3 py-2 rounded-xl border border-emerald-600/70 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 text-xs font-bold inline-flex items-center gap-1.5 hover:bg-emerald-100 dark:hover:bg-emerald-900/60"
                  >
                    <Minimize2 className="w-3.5 h-3.5" />
                    ২ পৃষ্ঠায় ফিট
                  </button>
                )}

                {!quizMode && (
                  <button
                    type="button"
                    onClick={() => setEditMode((v) => !v)}
                    className={`min-h-[42px] px-3.5 py-2 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
                      editMode
                        ? 'border-amber-600 bg-amber-600 text-white'
                        : 'border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#131E1C] hover:bg-slate-50 dark:hover:bg-[#1C2B28]'
                    }`}
                  >
                    <PencilLine className="w-3.5 h-3.5" />
                    {editMode ? 'এডিট শেষ' : 'সম্পূর্ণ এডিট'}
                  </button>
                )}

                {undoStack.length > 0 && !quizMode && (
                  <button
                    type="button"
                    onClick={handleUndo}
                    title="পূর্বাবস্থায় ফেরান"
                    className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#131E1C] text-xs font-semibold inline-flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-[#1C2B28]"
                  >
                    <Undo2 className="w-3.5 h-3.5" />
                    আগের অবস্থা
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleSaveToFolder}
                  disabled={saving}
                  className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#131E1C] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-[#1C2B28]"
                >
                  <BookmarkCheck className="w-4 h-4 text-blue-700 dark:text-blue-300" />
                  {savedNotice ? 'সেভ হয়েছে!' : saving ? 'সেভ হচ্ছে...' : 'ফোল্ডারে সেভ'}
                </button>

                {!quizMode && mcqQuestions.length > 1 && (
                  <button
                    type="button"
                    onClick={handleShuffleSet}
                    title="নতুন সেট বানিয়ে শুধু MCQ রিশাফেল করুন"
                    className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#131E1C] text-xs font-semibold inline-flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-[#1C2B28]"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    সেট শাফল
                  </button>
                )}

                {!quizMode && (
                  <button
                    type="button"
                    onClick={() => setShowAnswers((v) => !v)}
                    className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#131E1C] text-xs font-semibold inline-flex items-center gap-1 hover:bg-slate-50 dark:hover:bg-[#1C2B28]"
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
                    className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 ${
                      quizMode
                        ? 'bg-amber-600 text-white border-amber-600'
                        : 'border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#131E1C] hover:bg-slate-50 dark:hover:bg-[#1C2B28]'
                    }`}
                  >
                    <Play className="w-3.5 h-3.5" />
                    {quizMode ? 'A4 প্রিভিউ' : 'কুইজ'}
                  </button>
                )}
              </div>

              {/* A4 Typography & Live Page Fit Status Bar */}
              {!quizMode && (
                <div className="no-print rounded-xl border border-slate-200 dark:border-[#223330] bg-white dark:bg-[#131E1C] px-3.5 py-2.5 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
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

                    <div className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#0F1817] px-1 min-h-[34px]">
                      <button
                        type="button"
                        onClick={() => setFontSizePt((s) => Math.max(7.5, Number((s - 0.5).toFixed(1))))}
                        className="w-6 h-6 rounded hover:bg-slate-100 dark:hover:bg-[#1C2B28] font-bold"
                        aria-label="ফন্ট ছোট করুন"
                      >
                        −
                      </button>
                      <span className="min-w-[40px] text-center font-bold tabular-nums">
                        {toBengaliDigits(fontSizePt)} pt
                      </span>
                      <button
                        type="button"
                        onClick={() => setFontSizePt((s) => Math.min(13, Number((s + 0.5).toFixed(1))))}
                        className="w-6 h-6 rounded hover:bg-slate-100 dark:hover:bg-[#1C2B28] font-bold"
                        aria-label="ফন্ট বড় করুন"
                      >
                        +
                      </button>
                    </div>

                    <select
                      aria-label="মার্জিন"
                      value={marginMm}
                      onChange={(e) => setMarginMm(Number(e.target.value))}
                      className="min-h-[34px] rounded-lg border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#0F1817] px-2 font-semibold"
                    >
                      <option value={6}>মার্জিন: ৬mm (অতি-ঘন)</option>
                      <option value={7}>মার্জিন: ৭mm (২-পৃষ্ঠা আদর্শ)</option>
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
                          ? 'border-blue-700 bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-200'
                          : 'border-slate-300 dark:border-[#2B403C] text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      নাম/রোল
                    </button>

                    <span
                      className={`ml-auto text-[11px] font-bold tabular-nums px-2 py-1 rounded-md border ${
                        estimatedPages <= 2
                          ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
                          : 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300'
                      }`}
                    >
                      আনুমানিক: {toBengaliDigits(estimatedPages)} পৃষ্ঠা (A4)
                      {estimatedPages <= 2 ? ' ✓' : ' — ছোট করুন'}
                    </span>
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
                    <span className="text-[10.5px] text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                      মোট মান: {toBengaliDigits(paperTotalMarks)} · {toBengaliDigits(activeSections.length)}টি বিভাগ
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
                    <div className="rounded-2xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 p-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <CheckCircle2 className="w-7 h-7 text-blue-700 dark:text-blue-300 shrink-0" />
                        <p className="font-bold text-base text-blue-900 dark:text-blue-100 tabular-nums">
                          আপনার স্কোর: {toBengaliDigits(quizScore)} / {toBengaliDigits(mcqQuestions.length)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedAnswers({});
                          setQuizSubmitted(false);
                        }}
                        className="min-h-[38px] px-3.5 rounded-xl bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        আবার দিন
                      </button>
                    </div>
                  )}

                  <ol className="space-y-5">
                    {mcqQuestions.map((q, idx) => {
                      const userPick = selectedAnswers[q.number];
                      return (
                        <li key={q.number} className="space-y-2.5 text-sm">
                          {q.stem && (
                            <p className="text-xs bg-slate-50 dark:bg-[#0F1817] border border-slate-200 dark:border-[#223330] rounded-xl p-3 whitespace-pre-line">
                              {q.stem}
                            </p>
                          )}
                          <p className="font-semibold text-base leading-relaxed whitespace-pre-line">
                            {toBengaliDigits(idx + 1)}। {q.question}
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pl-2">
                            {q.options?.map((opt, optIdx) => {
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
                                  'border-blue-700 bg-blue-50 dark:bg-blue-950/60 text-blue-900 dark:text-blue-100 font-semibold';
                              }
                              return (
                                <button
                                  key={`${q.number}-${optIdx}`}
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
                                  <span className="font-semibold mr-2">({BANG_OPT[optIdx] || optIdx + 1})</span>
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
                        className="min-h-[46px] px-6 py-2.5 rounded-xl bg-gradient-to-r from-blue-700 to-indigo-600 hover:from-blue-800 hover:to-indigo-700 text-white text-sm font-bold"
                      >
                        পরীক্ষা জমা দিন
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                /* Ornate Authentic White A4 Bangladesh Board Exam Sheet Preview & Print */
                <div
                  style={paperStyle}
                  className={`board-paper print-paper ${fontClass} border border-neutral-300 shadow-md rounded-sm`}
                >
                  {/* Ornate Double-Border Board Exam Masthead */}
                  <div className="board-ornate-frame mb-2">
                    <div className="grid grid-cols-[1fr_auto_1fr] items-start gap-2 mb-0.5">
                      <div className="text-left text-[0.82em] font-bold tabular-nums leading-tight">
                        {editMode ? (
                          <input
                            type="text"
                            value={subjectCode}
                            onChange={(e) => setSubjectCode(e.target.value)}
                            placeholder="কোড"
                            className="w-20 bg-amber-50/70 border border-dashed border-amber-600 px-1"
                          />
                        ) : (
                          subjectCode.trim() && (
                            <span className="inline-block border border-black px-1.5 py-0.5">
                              বিষয় কোড: {subjectCode.trim()}
                            </span>
                          )
                        )}
                      </div>
                      <div className="text-center space-y-0.5">
                        {editMode ? (
                          <>
                            <input
                              type="text"
                              value={paper.boardName || ''}
                              onChange={(e) => setPaper({ ...paper, boardName: e.target.value })}
                              placeholder="বোর্ড নাম"
                              className="w-full text-center text-[0.88em] font-bold bg-amber-50/70 border border-dashed border-amber-600 px-2"
                            />
                            <input
                              type="text"
                              value={paper.institutionHeader || ''}
                              onChange={(e) =>
                                setPaper({ ...paper, institutionHeader: e.target.value })
                              }
                              placeholder="প্রতিষ্ঠানের নাম"
                              className="w-full text-center font-bold bg-amber-50/70 border border-dashed border-amber-600 px-2"
                            />
                          </>
                        ) : (
                          <>
                            {paper.boardName?.trim() && (
                              <p className="text-[0.86em] font-bold tracking-wide text-neutral-800 leading-tight">
                                ✦ {paper.boardName.trim()} ✦
                              </p>
                            )}
                            {paper.institutionHeader?.trim() && (
                              <p className="text-[1.16em] font-bold tracking-tight text-black leading-tight">
                                {paper.institutionHeader.trim()}
                              </p>
                            )}
                          </>
                        )}
                      </div>
                      <div className="text-right">
                        {setCode && (
                          <span className="inline-block border-[1.5px] border-black px-2 py-0.5 text-[0.88em] font-bold leading-none">
                            সেট: {setCode}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="text-center">
                      {editMode ? (
                        <input
                          type="text"
                          value={paper.title}
                          onChange={(e) => setPaper({ ...paper, title: e.target.value })}
                          className="w-full max-w-md mx-auto text-center text-[1.2em] font-bold bg-amber-50/70 border border-dashed border-amber-600 px-2 mt-0.5"
                        />
                      ) : (
                        <h3 className="text-[1.22em] font-bold text-black leading-tight mt-0.5">
                          {paper.title}
                          {paper.examYear?.trim() ? ` — ${paper.examYear.trim()}` : ''}
                        </h3>
                      )}

                      <p className="text-[0.9em] font-medium text-neutral-900 mt-0.5">
                        শ্রেণি: {paper.classLevel} &nbsp;|&nbsp; বিষয়: {paper.subject}
                        {paper.topic ? <> &nbsp;|&nbsp; অধ্যায়: {paper.topic}</> : null}
                      </p>
                    </div>

                    <div className="flex items-center justify-between text-[0.89em] font-bold mt-1 pt-0.5 border-t border-neutral-500 tabular-nums">
                      {editMode ? (
                        <input
                          type="text"
                          value={paper.duration || ''}
                          onChange={(e) => setPaper({ ...paper, duration: e.target.value })}
                          className="w-40 bg-amber-50/70 border border-dashed border-amber-600 px-1"
                        />
                      ) : (
                        <span>সময়: {paper.duration || '১ ঘণ্টা ৩০ মিনিট'}</span>
                      )}
                      <span>পূর্ণমান: {toBengaliDigits(paperTotalMarks)}</span>
                    </div>
                  </div>

                  {/* Student Fill-in Line */}
                  {showStudentLine && (
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-[0.83em] text-neutral-900 pb-1 mb-1 border-b border-dashed border-neutral-500">
                      <span className="flex-1 min-w-[130px]">নাম: ______________________</span>
                      <span>রোল: ________</span>
                      <span>শাখা: ______</span>
                      <span>তারিখ: __________</span>
                    </div>
                  )}

                  {/* Board General Instruction */}
                  <div className="text-[0.83em] italic text-center text-neutral-900 mb-2">
                    {editMode ? (
                      <input
                        type="text"
                        value={paper.instructions || ''}
                        onChange={(e) => setPaper({ ...paper, instructions: e.target.value })}
                        className="w-full text-center bg-amber-50/70 border border-dashed border-amber-600 px-2"
                      />
                    ) : (
                      <p>
                        [বিশেষ দ্রষ্টব্য:{' '}
                        {paper.instructions ||
                          'ডান পাশের সংখ্যা প্রশ্নের পূর্ণমান জ্ঞাপক। প্রতিটি বিভাগের ক্রমিক নম্বর স্বতন্ত্র।'}
                        ]
                      </p>
                    )}
                  </div>

                  {/* Ordered Independent Sections (Each section restarts serial at ১!) */}
                  {activeSections.map((sec, sIdx) => {
                    const meta = paper.sectionMeta?.[sec.type];
                    const secCols: 1 | 2 = meta?.columns || defaultColsForSection(sec.type, columnLayout);
                    const secTitle = meta?.title || SECTION_DEFAULT_TITLES[sec.type];
                    const secInst =
                      meta?.instruction ?? defaultInstructionForSection(sec.type, sec.questions.length);
                    const secMarks = sec.questions.reduce((sum, q) => sum + (q.marks || 1), 0);
                    const deptLabel = SECTION_DEPT_LETTERS[sIdx] || `${toBengaliDigits(sIdx + 1)} বিভাগ`;
                    const hasPageBreak =
                      sIdx > 0 && paper.pageBreakBeforeSection === sec.type;

                    return (
                      <div
                        key={sec.type}
                        className={hasPageBreak ? 'board-page-break' : sIdx > 0 ? 'mt-2.5' : ''}
                      >
                        {/* Visual A4 Page Split Indicator (hidden in print) */}
                        {hasPageBreak && (
                          <div className="board-sheet-divider no-print">
                            <span className="bg-blue-700 text-white text-[10px] font-bold px-2.5 py-0.5 rounded-full -top-2.5 relative">
                              A4 পৃষ্ঠা ২ শুরু (পেছনের পাতা)
                            </span>
                          </div>
                        )}

                        {/* Ornate Section Banner */}
                        {(activeSections.length > 1 || editMode) && (
                          <div className="board-section-banner mb-1.5">
                            {editMode ? (
                              <div className="space-y-1 text-[11px]">
                                <div className="flex flex-wrap items-center justify-between gap-1.5">
                                  <div className="flex items-center gap-1 flex-1 min-w-[180px]">
                                    <span className="font-bold shrink-0">{deptLabel}:</span>
                                    <input
                                      type="text"
                                      value={secTitle}
                                      onChange={(e) =>
                                        updateSectionMeta(sec.type, { title: e.target.value })
                                      }
                                      className="flex-1 bg-white border border-amber-500 rounded px-1.5 py-0.5 font-bold"
                                    />
                                    <span className="font-bold tabular-nums shrink-0">
                                      [মান: {toBengaliDigits(secMarks)}]
                                    </span>
                                  </div>
                                  <div className="no-print flex flex-wrap items-center gap-1">
                                    <button
                                      type="button"
                                      disabled={sIdx === 0}
                                      onClick={() => moveSectionInOrder(sec.type, -1, true)}
                                      title="বিভাগ উপরে নিন"
                                      className="p-1 rounded bg-white border border-slate-300 disabled:opacity-35"
                                    >
                                      <ArrowUp className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={sIdx === activeSections.length - 1}
                                      onClick={() => moveSectionInOrder(sec.type, 1, true)}
                                      title="বিভাগ নিচে নিন"
                                      className="p-1 rounded bg-white border border-slate-300 disabled:opacity-35"
                                    >
                                      <ArrowDown className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateSectionMeta(sec.type, {
                                          columns: secCols === 2 ? 1 : 2,
                                        })
                                      }
                                      title="কলাম পরিবর্তন"
                                      className="px-1.5 py-0.5 rounded bg-white border border-slate-300 font-semibold inline-flex items-center gap-0.5"
                                    >
                                      {secCols === 2 ? <Columns2 className="w-3 h-3" /> : <Rows3 className="w-3 h-3" />}
                                      {toBengaliDigits(secCols)} কলাম
                                    </button>
                                    {sIdx > 0 && (
                                      <button
                                        type="button"
                                        onClick={() => togglePageBreakBefore(sec.type)}
                                        title="এই বিভাগ নতুন পৃষ্ঠা থেকে শুরু করুন"
                                        className={`px-1.5 py-0.5 rounded border font-semibold inline-flex items-center gap-0.5 ${
                                          hasPageBreak
                                            ? 'bg-blue-700 text-white border-blue-700'
                                            : 'bg-white border-slate-300 text-slate-700'
                                        }`}
                                      >
                                        <Scissors className="w-3 h-3" />
                                        পেজ ব্রেক
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => addQuestionToSection(sec.type)}
                                      className="px-1.5 py-0.5 rounded bg-blue-700 text-white font-semibold inline-flex items-center gap-0.5"
                                    >
                                      <Plus className="w-3 h-3" />
                                      প্রশ্ন
                                    </button>
                                  </div>
                                </div>
                                <input
                                  type="text"
                                  value={secInst}
                                  placeholder="বিভাগের নির্দেশনা..."
                                  onChange={(e) =>
                                    updateSectionMeta(sec.type, { instruction: e.target.value })
                                  }
                                  className="w-full bg-white border border-slate-300 rounded px-1.5 py-0.5 text-[10.5px] italic"
                                />
                              </div>
                            ) : (
                              <div className="text-center">
                                <p className="font-bold text-[0.98em] leading-tight">
                                  {deptLabel}: {secTitle}{' '}
                                  <span className="tabular-nums font-semibold text-[0.9em]">
                                    [মান: {toBengaliDigits(secMarks)}]
                                  </span>
                                </p>
                                {secInst.trim() && (
                                  <p className="text-[0.82em] italic text-neutral-700 leading-tight">
                                    {secInst.trim()}
                                  </p>
                                )}
                              </div>
                            )}
                          </div>
                        )}

                        {/* Questions inside this section */}
                        <div className={secCols === 2 ? 'board-cols-2' : 'board-cols-1'}>
                          {sec.questions.map((q, idx) =>
                            renderBoardQuestion(q, idx, sec.questions.length, secCols)
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {/* Quick Add Section / Question Strip (editMode only) */}
                  {editMode && (
                    <div className="no-print mt-3 pt-2 border-t border-dashed border-amber-500 flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="font-bold text-amber-900">নতুন প্রশ্ন যোগ:</span>
                      {(
                        [
                          { id: 'creative', label: '+ সৃজনশীল' },
                          { id: 'short', label: '+ সংক্ষিপ্ত' },
                          { id: 'diagram', label: '+ চিত্রভিত্তিক' },
                          { id: 'mcq', label: '+ MCQ' },
                        ] as const
                      ).map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => addQuestionToSection(b.id)}
                          className="px-2 py-1 rounded-md bg-blue-50 border border-blue-600 text-blue-900 font-semibold hover:bg-blue-100"
                        >
                          {b.label}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Compact MCQ Answer Key Grid (per-section serial!) */}
                  {!forceStudentPrint &&
                    (showAnswers || (includeAnswerKey && answerKeyNewPage)) &&
                    mcqQuestions.length > 0 && (
                      <div
                        className={`board-answer-key ${
                          answerKeyNewPage ? 'board-page-break pt-2' : 'mt-3 pt-1.5 border-t-2 border-black'
                        }`}
                      >
                        <p className="text-center font-bold text-[0.94em] mb-1.5">
                          বহুনির্বাচনী উত্তরমালা {setCode ? `(সেট: ${setCode})` : ''} — {paper.subject} ({paper.classLevel})
                        </p>
                        <div className="grid grid-cols-5 sm:grid-cols-10 gap-1 text-[0.84em] tabular-nums">
                          {mcqQuestions.map((q, idx) => (
                            <div
                              key={`ans-${q.number}`}
                              className="border border-neutral-500 px-1 py-0.5 text-center font-semibold"
                            >
                              {toBengaliDigits(idx + 1)}. {getCorrectOptionLabel(q)}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                  {/* Optional Print Shop Footer Credit */}
                  {footerNote.trim() && (
                    <div className="mt-2.5 pt-1 border-t border-neutral-400 text-center text-[0.78em] text-neutral-600">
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
