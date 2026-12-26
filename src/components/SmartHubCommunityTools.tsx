import { useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Droplets,
  Heart,
  LogIn,
  MapPin,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Search,
  SearchCheck,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  BLOOD_GROUPS,
  toBengaliDigits,
  type BloodDonor,
  type BloodGroup,
  type BookExchangeKind,
  type BookExchangePost,
  type LostFoundKind,
  type LostFoundPost,
} from '../types';
import { BOOK_CLASSES, HUB_AREAS, POSITIVE_WALL_QUOTES } from '../data/smartHubData';

export type CommunityToolKey = 'lost_found' | 'blood' | 'books' | 'positive';

interface SmartHubCommunityToolsProps {
  activeSubTool?: CommunityToolKey | 'all';
  user: User | null;
  isAdmin: boolean;
  lostFoundPosts: LostFoundPost[];
  bloodDonors: BloodDonor[];
  bookPosts: BookExchangePost[];
  onCreateLostFound: (data: Omit<LostFoundPost, 'id' | 'ownerId' | 'status' | 'createdAt' | 'updatedAt'>) => Promise<boolean>;
  onUpdateLostFound: (id: string, patch: Partial<Omit<LostFoundPost, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>) => Promise<void>;
  onDeleteLostFound: (id: string) => Promise<void>;
  onCreateBloodDonor: (data: Omit<BloodDonor, 'id' | 'ownerId' | 'status' | 'createdAt' | 'updatedAt'>) => Promise<boolean>;
  onUpdateBloodDonor: (id: string, patch: Partial<Omit<BloodDonor, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>) => Promise<void>;
  onDeleteBloodDonor: (id: string) => Promise<void>;
  onCreateBookPost: (data: Omit<BookExchangePost, 'id' | 'ownerId' | 'status' | 'createdAt' | 'updatedAt'>) => Promise<boolean>;
  onUpdateBookPost: (id: string, patch: Partial<Omit<BookExchangePost, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>) => Promise<void>;
  onDeleteBookPost: (id: string) => Promise<void>;
  onRequireLogin: () => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const BOOK_CONDITION_LABELS: Record<BookExchangePost['condition'], string> = {
  new_like: 'প্রায় নতুন',
  good: 'ভালো অবস্থা',
  fair: 'পড়ার উপযোগী',
};

const BOOK_KIND_LABELS: Record<BookExchangeKind, string> = {
  sell: 'বিক্রয়',
  free: 'ফ্রি দান',
  exchange: 'বিনিময়',
};

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function SmartHubCommunityTools({
  activeSubTool = 'all',
  user,
  isAdmin,
  lostFoundPosts,
  bloodDonors,
  bookPosts,
  onCreateLostFound,
  onUpdateLostFound,
  onDeleteLostFound,
  onCreateBloodDonor,
  onUpdateBloodDonor,
  onDeleteBloodDonor,
  onCreateBookPost,
  onUpdateBookPost,
  onDeleteBookPost,
  onRequireLogin,
  onNotify,
}: SmartHubCommunityToolsProps) {
  /* -------------------- 9. Lost & Found -------------------- */
  const [lfFilter, setLfFilter] = useState<'all' | LostFoundKind>('all');
  const [lfSearch, setLfSearch] = useState('');
  const [showLfForm, setShowLfForm] = useState(false);
  const [editingLfId, setEditingLfId] = useState<string | null>(null);
  const [lfBusy, setLfBusy] = useState(false);
  const [lfForm, setLfForm] = useState({
    kind: 'lost' as LostFoundKind,
    title: '',
    category: 'ডকুমেন্ট / আইডি কার্ড',
    area: HUB_AREAS[0],
    eventDate: new Date().toISOString().slice(0, 10),
    description: '',
    contactName: user?.displayName || '',
    contactPhone: '',
  });

  function startEditLf(post: LostFoundPost) {
    setEditingLfId(post.id);
    setLfForm({
      kind: post.kind,
      title: post.title,
      category: post.category || 'ডকুমেন্ট / আইডি কার্ড',
      area: post.area,
      eventDate: post.eventDate || new Date().toISOString().slice(0, 10),
      description: post.description || '',
      contactName: post.contactName,
      contactPhone: post.contactPhone,
    });
    setShowLfForm(true);
  }

  const visibleLf = useMemo(() => {
    const q = lfSearch.trim().toLowerCase();
    return lostFoundPosts.filter((p) => {
      if (p.status === 'pending' && !isAdmin && p.ownerId !== user?.uid) return false;
      if (p.status === 'rejected' && !isAdmin && p.ownerId !== user?.uid) return false;
      if (lfFilter !== 'all' && p.kind !== lfFilter) return false;
      if (!q) return true;
      return `${p.title} ${p.area} ${p.category} ${p.description}`.toLowerCase().includes(q);
    });
  }, [lostFoundPosts, lfFilter, lfSearch, isAdmin, user?.uid]);

  async function submitLostFound(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      onRequireLogin();
      return;
    }
    if (!lfForm.title.trim() || !lfForm.contactName.trim() || !lfForm.contactPhone.trim()) {
      onNotify('শিরোনাম, নাম ও যোগাযোগের নম্বর দিন।', 'error');
      return;
    }
    setLfBusy(true);
    const payload = {
      kind: lfForm.kind,
      title: lfForm.title.trim(),
      category: lfForm.category,
      area: lfForm.area,
      eventDate: lfForm.eventDate,
      description: lfForm.description.trim(),
      contactName: lfForm.contactName.trim(),
      contactPhone: lfForm.contactPhone.trim(),
    };
    let ok = true;
    if (editingLfId) {
      await onUpdateLostFound(editingLfId, payload);
    } else {
      ok = await onCreateLostFound({ ...payload, isResolved: false });
    }
    setLfBusy(false);
    if (ok) {
      setShowLfForm(false);
      setEditingLfId(null);
      setLfForm((prev) => ({ ...prev, title: '', description: '', contactPhone: '' }));
    }
  }

  /* -------------------- 10. Blood Donor Directory -------------------- */
  const [selectedBloodGroup, setSelectedBloodGroup] = useState<'all' | BloodGroup>('all');
  const [donorArea, setDonorArea] = useState<string>('সকল এলাকা');
  const [showDonorForm, setShowDonorForm] = useState(false);
  const [editingDonorId, setEditingDonorId] = useState<string | null>(null);
  const [donorBusy, setDonorBusy] = useState(false);
  const [donorConsent, setDonorConsent] = useState(false);
  const [donorForm, setDonorForm] = useState({
    donorName: user?.displayName || '',
    bloodGroup: 'O+' as BloodGroup,
    area: HUB_AREAS[0],
    phone: '',
    lastDonated: '',
    note: '',
  });

  function startEditDonor(d: BloodDonor) {
    setEditingDonorId(d.id);
    setDonorConsent(true);
    setDonorForm({
      donorName: d.donorName,
      bloodGroup: d.bloodGroup,
      area: d.area,
      phone: d.phone,
      lastDonated: d.lastDonated || '',
      note: d.note || '',
    });
    setShowDonorForm(true);
  }

  const visibleDonors = useMemo(() => {
    return bloodDonors.filter((d) => {
      if (d.status === 'pending' && !isAdmin && d.ownerId !== user?.uid) return false;
      if (d.status === 'rejected' && !isAdmin && d.ownerId !== user?.uid) return false;
      if (selectedBloodGroup !== 'all' && d.bloodGroup !== selectedBloodGroup) return false;
      if (donorArea !== 'সকল এলাকা' && d.area !== donorArea) return false;
      return true;
    });
  }, [bloodDonors, selectedBloodGroup, donorArea, isAdmin, user?.uid]);

  async function submitDonor(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      onRequireLogin();
      return;
    }
    if (!editingDonorId && !donorConsent) {
      onNotify('স্বেচ্ছায় নম্বর দেখানোর সম্মতিতে টিক দিন।', 'error');
      return;
    }
    if (!donorForm.donorName.trim() || !donorForm.phone.trim()) {
      onNotify('নাম ও সচল মোবাইল নম্বর দিন।', 'error');
      return;
    }
    setDonorBusy(true);
    const payload = {
      donorName: donorForm.donorName.trim(),
      bloodGroup: donorForm.bloodGroup,
      area: donorForm.area,
      phone: donorForm.phone.trim(),
      lastDonated: donorForm.lastDonated.trim(),
      note: donorForm.note.trim(),
    };
    let ok = true;
    if (editingDonorId) {
      await onUpdateBloodDonor(editingDonorId, payload);
    } else {
      ok = await onCreateBloodDonor({ ...payload, isAvailable: true });
    }
    setDonorBusy(false);
    if (ok) {
      setShowDonorForm(false);
      setEditingDonorId(null);
      setDonorConsent(false);
      setDonorForm((prev) => ({ ...prev, phone: '', lastDonated: '', note: '' }));
    }
  }

  /* -------------------- 11. Book Exchange -------------------- */
  const [bookFilter, setBookFilter] = useState<'all' | BookExchangeKind>('all');
  const [bookClassFilter, setBookClassFilter] = useState<string>('সকল শ্রেণি');
  const [showBookForm, setShowBookForm] = useState(false);
  const [editingBookId, setEditingBookId] = useState<string | null>(null);
  const [bookBusy, setBookBusy] = useState(false);
  const [bookForm, setBookForm] = useState({
    kind: 'sell' as BookExchangeKind,
    title: '',
    classLevel: BOOK_CLASSES[3],
    subject: '',
    condition: 'good' as BookExchangePost['condition'],
    price: '',
    area: HUB_AREAS[0],
    description: '',
    contactName: user?.displayName || '',
    contactPhone: '',
  });

  function startEditBook(b: BookExchangePost) {
    setEditingBookId(b.id);
    setBookForm({
      kind: b.kind,
      title: b.title,
      classLevel: b.classLevel,
      subject: b.subject || '',
      condition: b.condition,
      price: typeof b.price === 'number' && b.price > 0 ? String(b.price) : '',
      area: b.area,
      description: b.description || '',
      contactName: b.contactName,
      contactPhone: b.contactPhone,
    });
    setShowBookForm(true);
  }

  const visibleBooks = useMemo(() => {
    return bookPosts.filter((b) => {
      if (b.status === 'pending' && !isAdmin && b.ownerId !== user?.uid) return false;
      if (b.status === 'rejected' && !isAdmin && b.ownerId !== user?.uid) return false;
      if (bookFilter !== 'all' && b.kind !== bookFilter) return false;
      if (bookClassFilter !== 'সকল শ্রেণি' && b.classLevel !== bookClassFilter) return false;
      return true;
    });
  }, [bookPosts, bookFilter, bookClassFilter, isAdmin, user?.uid]);

  async function submitBookPost(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      onRequireLogin();
      return;
    }
    if (!bookForm.title.trim() || !bookForm.contactName.trim() || !bookForm.contactPhone.trim()) {
      onNotify('বইয়ের নাম, যোগাযোগের নাম ও নম্বর দিন।', 'error');
      return;
    }
    const parsedPrice = bookForm.kind === 'sell' ? Math.max(0, Number(bookForm.price) || 0) : 0;
    setBookBusy(true);
    const payload = {
      kind: bookForm.kind,
      title: bookForm.title.trim(),
      classLevel: bookForm.classLevel,
      subject: bookForm.subject.trim(),
      condition: bookForm.condition,
      price: parsedPrice,
      area: bookForm.area,
      description: bookForm.description.trim(),
      contactName: bookForm.contactName.trim(),
      contactPhone: bookForm.contactPhone.trim(),
    };
    let ok = true;
    if (editingBookId) {
      await onUpdateBookPost(editingBookId, payload);
    } else {
      ok = await onCreateBookPost({ ...payload, isSold: false });
    }
    setBookBusy(false);
    if (ok) {
      setShowBookForm(false);
      setEditingBookId(null);
      setBookForm((prev) => ({
        ...prev,
        title: '',
        subject: '',
        price: '',
        description: '',
        contactPhone: '',
      }));
    }
  }

  /* -------------------- 12. Positive Wall -------------------- */
  const [quoteIdx, setQuoteIdx] = useState(0);
  const [copiedQuote, setCopiedQuote] = useState(false);
  const currentQuote = POSITIVE_WALL_QUOTES[quoteIdx % POSITIVE_WALL_QUOTES.length];

  async function handleCopyQuote() {
    const text = `“${currentQuote.quote}”\n— ${currentQuote.author}\n(Rajshahi Edu Hub)`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedQuote(true);
      onNotify('বাণীটি কপি হয়েছে—শেয়ার করুন বন্ধুদের সাথে।', 'success');
      window.setTimeout(() => setCopiedQuote(false), 1800);
    } catch {
      onNotify('কপি করা যায়নি।', 'error');
    }
  }

  async function handleShareQuote() {
    const text = `“${currentQuote.quote}”\n— ${currentQuote.author}\n(Rajshahi Edu Hub)`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'আজকের অনুপ্রেরণা', text });
        return;
      } catch {
        // user cancelled or unsupported
      }
    }
    await handleCopyQuote();
  }

  function handleDownloadQuoteCard() {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1080;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const grad = ctx.createLinearGradient(0, 0, 1080, 1080);
      grad.addColorStop(0, '#0f3d5e');
      grad.addColorStop(0.55, '#0f766e');
      grad.addColorStop(1, '#065f46');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1080, 1080);

      // Subtle decorative border
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 4;
      ctx.strokeRect(64, 64, 952, 952);

      ctx.fillStyle = 'rgba(255,255,255,0.78)';
      ctx.font = '600 32px "Hind Siliguri", "Noto Sans Bengali", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`পজিটিভ দেয়াল · ${currentQuote.category}`, 540, 180);

      ctx.fillStyle = '#ffffff';
      ctx.font = '700 48px "Hind Siliguri", "Noto Sans Bengali", sans-serif';
      const lines = wrapCanvasText(ctx, `“${currentQuote.quote}”`, 820);
      const startY = 500 - (lines.length * 70) / 2;
      lines.forEach((line, idx) => {
        ctx.fillText(line, 540, startY + idx * 72);
      });

      ctx.fillStyle = 'rgba(209,250,229,0.92)';
      ctx.font = '600 34px "Hind Siliguri", "Noto Sans Bengali", sans-serif';
      ctx.fillText(`— ${currentQuote.author}`, 540, startY + lines.length * 72 + 70);

      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.font = '600 28px sans-serif';
      ctx.fillText('Rajshahi Edu Hub', 540, 955);

      const url = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.download = `rajshahi-edu-hub-quote-${quoteIdx + 1}.png`;
      link.href = url;
      link.click();
      onNotify('অনুপ্রেরণা কার্ডটি ডাউনলোড হয়েছে।', 'success');
    } catch {
      onNotify('কার্ড তৈরি করা যায়নি।', 'error');
    }
  }

  const showLf = activeSubTool === 'all' || activeSubTool === 'lost_found';
  const showBlood = activeSubTool === 'all' || activeSubTool === 'blood';
  const showBooks = activeSubTool === 'all' || activeSubTool === 'books';
  const showPositive = activeSubTool === 'all' || activeSubTool === 'positive';

  return (
    <div className="space-y-5">
      {/* 12. Positive Wall */}
      {showPositive && (
        <section className="rounded-3xl bg-gradient-to-br from-[#0F3D5E] via-teal-800 to-emerald-800 text-white p-5 sm:p-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Heart className="w-5 h-5 text-emerald-200" />
              <span className="text-xs font-bold tracking-wide text-emerald-100">
                পজিটিভ দেয়াল · {currentQuote.category}
              </span>
            </div>
            <span className="text-xs text-white/75 tabular-nums">
              {toBengaliDigits((quoteIdx % POSITIVE_WALL_QUOTES.length) + 1)} /{' '}
              {toBengaliDigits(POSITIVE_WALL_QUOTES.length)}
            </span>
          </div>

          <blockquote className="text-lg sm:text-xl md:text-2xl font-bold leading-relaxed max-w-3xl">
            “{currentQuote.quote}”
          </blockquote>
          <p className="text-xs sm:text-sm text-emerald-100/90 font-medium">
            — {currentQuote.author}
          </p>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => setQuoteIdx((p) => (p + 1) % POSITIVE_WALL_QUOTES.length)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-slate-900 text-xs font-bold hover:bg-emerald-50 whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              আরেকটি পড়ুন
            </button>
            <button
              type="button"
              onClick={() => void handleShareQuote()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <Share2 className="w-3.5 h-3.5" />
              শেয়ার
            </button>
            <button
              type="button"
              onClick={() => void handleCopyQuote()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold whitespace-nowrap shrink-0"
            >
              {copiedQuote ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedQuote ? 'কপি হয়েছে' : 'কপি'}
            </button>
            <button
              type="button"
              onClick={handleDownloadQuoteCard}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              কার্ড সেভ (PNG)
            </button>
          </div>
        </section>
      )}

      {/* 9. Lost & Found Board */}
      {showLf && (
        <section className="rounded-3xl border border-slate-200/90 dark:border-[#1E2E2B] bg-white dark:bg-[#131E1C] p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-9 h-9 rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 inline-flex items-center justify-center shrink-0">
                <SearchCheck className="w-4.5 h-4.5" />
              </span>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                  হারানো ও প্রাপ্তি বোর্ড
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  আইডি কার্ড, সার্টিফিকেট, মানিব্যাগ বা বই হারিয়ে/পেলে পোস্ট করুন (এডমিন অনুমোদনের পর দৃশ্যমান)
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                if (!user) {
                  onRequireLogin();
                  return;
                }
                if (showLfForm) {
                  setShowLfForm(false);
                  setEditingLfId(null);
                } else {
                  setEditingLfId(null);
                  setShowLfForm(true);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold whitespace-nowrap shrink-0"
            >
              {showLfForm ? <X className="w-3.5 h-3.5" /> : user ? <Plus className="w-3.5 h-3.5" /> : <LogIn className="w-3.5 h-3.5" />}
              {showLfForm ? 'ফর্ম বন্ধ' : user ? 'পোস্ট করুন' : 'লগইন করে পোস্ট'}
            </button>
          </div>

          {showLfForm && (
            <form
              onSubmit={(e) => void submitLostFound(e)}
              className="rounded-2xl bg-slate-50 dark:bg-[#0E1715] border border-slate-200 dark:border-[#243834] p-4 grid grid-cols-1 sm:grid-cols-2 gap-3"
            >
              <select
                value={lfForm.kind}
                onChange={(e) => setLfForm({ ...lfForm, kind: e.target.value as LostFoundKind })}
                className="px-3 py-2 rounded-xl text-xs bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#243834] text-slate-900 dark:text-white"
              >
                <option value="lost">হারিয়েছে (Lost)</option>
                <option value="found">পাওয়া গেছে (Found)</option>
              </select>
              <select
                value={lfForm.area}
                onChange={(e) => setLfForm({ ...lfForm, area: e.target.value })}
                className="px-3 py-2 rounded-xl text-xs bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#243834] text-slate-900 dark:text-white"
              >
                {HUB_AREAS.map((a) => (
                  <option key={a} value={a}>{a}</option>
                ))}
              </select>
              <input
                type="text"
                required
                placeholder="কী হারিয়েছে / পাওয়া গেছে? (যেমন: এসএসসি রেজিস্ট্রেশন কার্ড)"
                value={lfForm.title}
                onChange={(e) => setLfForm({ ...lfForm, title: e.target.value })}
                className="sm:col-span-2 px-3 py-2 rounded-xl text-xs bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#243834] text-slate-900 dark:text-white"
              />
              <input
                type="text"
                required
                placeholder="আপনার নাম"
                value={lfForm.contactName}
                onChange={(e) => setLfForm({ ...lfForm, contactName: e.target.value })}
                className="px-3 py-2 rounded-xl text-xs bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#243834] text-slate-900 dark:text-white"
              />
              <input
                type="tel"
                required
                placeholder="যোগাযোগের মোবাইল নম্বর"
                value={lfForm.contactPhone}
                onChange={(e) => setLfForm({ ...lfForm, contactPhone: e.target.value })}
                className="px-3 py-2 rounded-xl text-xs bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#243834] text-slate-900 dark:text-white"
              />
              <textarea
                placeholder="সংক্ষিপ্ত বিবরণ (রং, স্থান, শনাক্তকরণ চিহ্ন...)"
                value={lfForm.description}
                onChange={(e) => setLfForm({ ...lfForm, description: e.target.value })}
                rows={2}
                className="sm:col-span-2 px-3 py-2 rounded-xl text-xs bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#243834] text-slate-900 dark:text-white"
              />
              <div className="sm:col-span-2 flex justify-end">
                <button
                  type="submit"
                  disabled={lfBusy}
                  className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-xs font-bold"
                >
                  {lfBusy ? 'সংরক্ষণ হচ্ছে...' : editingLfId ? 'আপডেট সেভ করুন' : 'জমা দিন'}
                </button>
              </div>
            </form>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center gap-2 justify-between">
            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: 'all', label: 'সব' },
                  { id: 'lost', label: 'হারিয়েছে' },
                  { id: 'found', label: 'পাওয়া গেছে' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setLfFilter(t.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 ${
                    lfFilter === t.id
                      ? 'bg-slate-900 text-white dark:bg-amber-500 dark:text-slate-950'
                      : 'bg-slate-100 dark:bg-[#192825] text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={lfSearch}
                onChange={(e) => setLfSearch(e.target.value)}
                placeholder="এলাকা বা জিনিসের নাম..."
                className="w-full pl-8 pr-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-[#0E1715] border border-slate-200 dark:border-[#243834] text-slate-900 dark:text-white"
              />
            </div>
          </div>

          {visibleLf.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 dark:border-[#243834] bg-slate-50/70 dark:bg-[#0E1715] p-6 text-center space-y-1">
              <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                এখনো কোনো হারানো বা প্রাপ্তির পোস্ট নেই
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                কোনো গুরুত্বপূর্ণ ডকুমেন্ট, আইডি কার্ড বা জিনিস হারালে বা পেলে সবার আগে এখানে জানান।
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {visibleLf.map((post) => {
                const canManage = isAdmin || (user && post.ownerId === user.uid);
                return (
                  <article
                    key={post.id}
                    className="rounded-2xl border border-slate-200/80 dark:border-[#1E2E2B] bg-slate-50/70 dark:bg-[#0E1715] p-3.5 flex flex-col justify-between gap-2.5"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                        <span
                          className={
                            post.kind === 'lost'
                              ? 'text-rose-700 dark:text-rose-300'
                              : 'text-emerald-700 dark:text-emerald-300'
                          }
                        >
                          {post.kind === 'lost' ? 'হারিয়েছে' : 'পাওয়া গেছে'} · {post.area}
                        </span>
                        <span className="text-slate-500 dark:text-slate-400">
                          {post.status === 'pending'
                            ? 'অনুমোদনের অপেক্ষায়'
                            : post.isResolved
                              ? 'সমাধান হয়েছে'
                              : post.eventDate}
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                        {post.title}
                      </h4>
                      {post.description && (
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                          {post.description}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <a
                        href={`tel:${post.contactPhone}`}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-700 dark:text-teal-300 tabular-nums"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        {post.contactName}: {post.contactPhone}
                      </a>
                      {canManage && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {isAdmin && post.status === 'pending' && (
                            <>
                              <button
                                type="button"
                                onClick={() => void onUpdateLostFound(post.id, { status: 'approved' })}
                                className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold"
                              >
                                অনুমোদন
                              </button>
                              <button
                                type="button"
                                onClick={() => void onUpdateLostFound(post.id, { status: 'rejected' })}
                                className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-semibold"
                              >
                                বাতিল
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => startEditLf(post)}
                            aria-label="সম্পাদনা করুন"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 text-[11px] font-semibold"
                          >
                            <Pencil className="w-3 h-3" />
                            সম্পাদনা
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void onUpdateLostFound(post.id, { isResolved: !post.isResolved })
                            }
                            className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-[#192825] text-slate-700 dark:text-slate-200 text-[11px] font-semibold"
                          >
                            {post.isResolved ? 'পুনরায় খুলুন' : 'পাওয়া গেছে ✓'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void onDeleteLostFound(post.id)}
                            aria-label="মুছুন"
                            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* 10. Optional Blood Donor Directory */}
      {showBlood && (
        <section className="rounded-3xl border border-slate-200/90 dark:border-[#1E2E2B] bg-white dark:bg-[#131E1C] p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-9 h-9 rounded-2xl bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 inline-flex items-center justify-center shrink-0">
                <Droplets className="w-4.5 h-4.5" />
              </span>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                  স্বেচ্ছাসেবী রক্তের গ্রুপ ডিরেক্টরি
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  সম্পূর্ণ ঐচ্ছিক—যারা স্বেচ্ছায় রক্তদান করতে আগ্রহী কেবল তাঁরাই নম্বর যুক্ত করবেন
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                if (!user) {
                  onRequireLogin();
                  return;
                }
                if (showDonorForm) {
                  setShowDonorForm(false);
                  setEditingDonorId(null);
                } else {
                  setEditingDonorId(null);
                  setShowDonorForm(true);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold whitespace-nowrap shrink-0"
            >
              {showDonorForm ? <X className="w-3.5 h-3.5" /> : user ? <Plus className="w-3.5 h-3.5" /> : <LogIn className="w-3.5 h-3.5" />}
              {showDonorForm ? 'ফর্ম বন্ধ' : user ? 'ডোনার হিসেবে যুক্ত হন' : 'লগইন করে যুক্ত হন'}
            </button>
          </div>

          {showDonorForm && (
            <form
              onSubmit={(e) => void submitDonor(e)}
              className="rounded-2xl bg-rose-50/50 dark:bg-[#0E1715] border border-rose-200/70 dark:border-[#243834] p-4 grid grid-cols-1 sm:grid-cols-2 gap-3"
            >
              <input
                type="text"
                required
                placeholder="আপনার নাম"
                value={donorForm.donorName}
                onChange={(e) => setDonorForm({ ...donorForm, donorName: e.target.value })}
                className="px-3 py-2 rounded-xl text-xs bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#243834] text-slate-900 dark:text-white"
              />
              <select
                value={donorForm.bloodGroup}
                onChange={(e) => setDonorForm({ ...donorForm, bloodGroup: e.target.value as BloodGroup })}
                className="px-3 py-2 rounded-xl text-xs bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#243834] text-slate-900 dark:text-white"
              >
                {BLOOD_GROUPS.map((bg) => (
                  <option key={bg} value={bg}>{bg}</option>
                ))}
              </select>
              <select
                value={donorForm.area}
                onChange={(e) => setDonorForm({ ...donorForm, area: e.target.value })}
                className="px-3 py-2 rounded-xl text-xs bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#243834] text-slate-900 dark:text-white"
              >
                {HUB_AREAS.map((a) => (
                  <option key={a} value={a}>{a}</option>
                ))}
              </select>
              <input
                type="tel"
                required
                placeholder="সচল মোবাইল নম্বর"
                value={donorForm.phone}
                onChange={(e) => setDonorForm({ ...donorForm, phone: e.target.value })}
                className="px-3 py-2 rounded-xl text-xs bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#243834] text-slate-900 dark:text-white"
              />
              <input
                type="text"
                placeholder="সর্বশেষ রক্তদানের তারিখ (ঐচ্ছিক)"
                value={donorForm.lastDonated}
                onChange={(e) => setDonorForm({ ...donorForm, lastDonated: e.target.value })}
                className="px-3 py-2 rounded-xl text-xs bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#243834] text-slate-900 dark:text-white"
              />
              <input
                type="text"
                placeholder="সংক্ষিপ্ত নোট (ঐচ্ছিক, যেমন: রাবি ক্যাম্পাস)"
                value={donorForm.note}
                onChange={(e) => setDonorForm({ ...donorForm, note: e.target.value })}
                className="px-3 py-2 rounded-xl text-xs bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#243834] text-slate-900 dark:text-white"
              />
              <label className="sm:col-span-2 flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={donorConsent}
                  onChange={(e) => setDonorConsent(e.target.checked)}
                  className="mt-0.5 accent-rose-600"
                />
                <span>
                  আমি স্বেচ্ছায় জরুরি রক্তদানের প্রয়োজনে আমার নাম, রক্তের গ্রুপ ও মোবাইল নম্বর প্রদর্শনে সম্মতি দিচ্ছি (যেকোনো সময় মুছে ফেলা যাবে)।
                </span>
              </label>
              <div className="sm:col-span-2 flex justify-end">
                <button
                  type="submit"
                  disabled={donorBusy}
                  className="px-4 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 disabled:opacity-60 text-white text-xs font-bold"
                >
                  {donorBusy ? 'সংরক্ষণ হচ্ছে...' : editingDonorId ? 'আপডেট সেভ করুন' : 'ডোনার তালিকাভুক্তির আবেদন'}
                </button>
              </div>
            </form>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              <button
                type="button"
                onClick={() => setSelectedBloodGroup('all')}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 ${
                  selectedBloodGroup === 'all'
                    ? 'bg-rose-700 text-white'
                    : 'bg-slate-100 dark:bg-[#192825] text-slate-600 dark:text-slate-300'
                }`}
              >
                সব গ্রুপ
              </button>
              {BLOOD_GROUPS.map((bg) => (
                <button
                  key={bg}
                  type="button"
                  onClick={() => setSelectedBloodGroup(bg)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 ${
                    selectedBloodGroup === bg
                      ? 'bg-rose-700 text-white'
                      : 'bg-slate-100 dark:bg-[#192825] text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {bg}
                </button>
              ))}
            </div>
            <select
              value={donorArea}
              onChange={(e) => setDonorArea(e.target.value)}
              className="px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-[#0E1715] border border-slate-200 dark:border-[#243834] text-slate-900 dark:text-white"
            >
              <option value="সকল এলাকা">সকল এলাকা</option>
              {HUB_AREAS.map((a) => (
                <option key={a} value={a}>{a}</option>
              ))}
            </select>
          </div>

          {visibleDonors.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 dark:border-[#243834] bg-slate-50/70 dark:bg-[#0E1715] p-6 text-center space-y-1">
              <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                এই মুহূর্তে তালিকাভুক্ত ডোনার নেই
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                জরুরি প্রয়োজনে উপরের জরুরি গাইড থেকে সন্ধানী (রামেক) বা রেড ক্রিসেন্টে কল করুন, অথবা প্রথম স্বেচ্ছাসেবী ডোনার হিসেবে যুক্ত হন।
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {visibleDonors.map((d) => {
                const canManage = isAdmin || (user && d.ownerId === user.uid);
                return (
                  <article
                    key={d.id}
                    className="rounded-2xl border border-slate-200/80 dark:border-[#1E2E2B] bg-slate-50/70 dark:bg-[#0E1715] p-3.5 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-bold text-slate-900 dark:text-white">{d.donorName}</h4>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3" /> {d.area}
                          {d.lastDonated ? ` · শেষ দান: ${d.lastDonated}` : ''}
                        </p>
                      </div>
                      <span className="w-10 h-10 rounded-xl bg-rose-600 text-white text-sm font-bold inline-flex items-center justify-center shrink-0">
                        {d.bloodGroup}
                      </span>
                    </div>
                    {d.status === 'pending' && (
                      <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                        এডমিন অনুমোদনের অপেক্ষায়
                      </p>
                    )}
                    {d.note && (
                      <p className="text-xs text-slate-600 dark:text-slate-300">{d.note}</p>
                    )}
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <a
                        href={`tel:${d.phone}`}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-700 dark:text-teal-300 tabular-nums"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        {d.phone}
                      </a>
                      {canManage && (
                        <div className="flex flex-wrap items-center gap-1">
                          {isAdmin && d.status === 'pending' && (
                            <>
                              <button
                                type="button"
                                onClick={() => void onUpdateBloodDonor(d.id, { status: 'approved' })}
                                className="px-2 py-1 rounded-lg bg-emerald-600 text-white text-[10.5px] font-semibold"
                              >
                                অনুমোদন
                              </button>
                              <button
                                type="button"
                                onClick={() => void onUpdateBloodDonor(d.id, { status: 'rejected' })}
                                className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[10.5px] font-semibold"
                              >
                                বাতিল
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => startEditDonor(d)}
                            aria-label="সম্পাদনা করুন"
                            className="p-1 rounded-lg bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void onUpdateBloodDonor(d.id, { isAvailable: !d.isAvailable })
                            }
                            className="px-2 py-1 rounded-lg bg-slate-200 dark:bg-[#192825] text-[10.5px] font-semibold text-slate-700 dark:text-slate-200"
                          >
                            {d.isAvailable ? 'প্রস্তুত' : 'বিরতিতে'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void onDeleteBloodDonor(d.id)}
                            aria-label="মুছুন"
                            className="p-1 text-rose-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* 11. Old Books & Guide Exchange */}
      {showBooks && (
        <section className="rounded-3xl border border-slate-200/90 dark:border-[#1E2E2B] bg-white dark:bg-[#131E1C] p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-9 h-9 rounded-2xl bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 inline-flex items-center justify-center shrink-0">
                <BookOpen className="w-4.5 h-4.5" />
              </span>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                  পুরোনো বই ও গাইড এক্সচেঞ্জ
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  কম দামে কেনা-বেচা, বিনিময় বা জুনিয়রদের ফ্রি বই দান করুন
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                if (!user) {
                  onRequireLogin();
                  return;
                }
                if (showBookForm) {
                  setShowBookForm(false);
                  setEditingBookId(null);
                } else {
                  setEditingBookId(null);
                  setShowBookForm(true);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-bold whitespace-nowrap shrink-0"
            >
              {showBookForm ? <X className="w-3.5 h-3.5" /> : user ? <Plus className="w-3.5 h-3.5" /> : <LogIn className="w-3.5 h-3.5" />}
              {showBookForm ? 'ফর্ম বন্ধ' : user ? 'বই পোস্ট করুন' : 'লগইন করে পোস্ট'}
            </button>
          </div>

          {showBookForm && (
            <form
              onSubmit={(e) => void submitBookPost(e)}
              className="rounded-2xl bg-slate-50 dark:bg-[#0E1715] border border-slate-200 dark:border-[#243834] p-4 grid grid-cols-1 sm:grid-cols-2 gap-3"
            >
              <select
                value={bookForm.kind}
                onChange={(e) => setBookForm({ ...bookForm, kind: e.target.value as BookExchangeKind })}
                className="px-3 py-2 rounded-xl text-xs bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#243834] text-slate-900 dark:text-white"
              >
                <option value="sell">বিক্রয়</option>
                <option value="exchange">বিনিময়</option>
                <option value="free">ফ্রি দান</option>
              </select>
              <select
                value={bookForm.classLevel}
                onChange={(e) => setBookForm({ ...bookForm, classLevel: e.target.value })}
                className="px-3 py-2 rounded-xl text-xs bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#243834] text-slate-900 dark:text-white"
              >
                {BOOK_CLASSES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <input
                type="text"
                required
                placeholder="বই / গাইডের নাম (যেমন: এসএসসি পদার্থবিজ্ঞান গাইড ২০২৬)"
                value={bookForm.title}
                onChange={(e) => setBookForm({ ...bookForm, title: e.target.value })}
                className="sm:col-span-2 px-3 py-2 rounded-xl text-xs bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#243834] text-slate-900 dark:text-white"
              />
              {bookForm.kind === 'sell' && (
                <input
                  type="number"
                  min={0}
                  placeholder="দাম (টাকা)"
                  value={bookForm.price}
                  onChange={(e) => setBookForm({ ...bookForm, price: e.target.value })}
                  className="px-3 py-2 rounded-xl text-xs bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#243834] text-slate-900 dark:text-white"
                />
              )}
              <select
                value={bookForm.condition}
                onChange={(e) =>
                  setBookForm({
                    ...bookForm,
                    condition: e.target.value as BookExchangePost['condition'],
                  })
                }
                className="px-3 py-2 rounded-xl text-xs bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#243834] text-slate-900 dark:text-white"
              >
                <option value="new_like">প্রায় নতুন</option>
                <option value="good">ভালো অবস্থা</option>
                <option value="fair">পড়ার উপযোগী</option>
              </select>
              <select
                value={bookForm.area}
                onChange={(e) => setBookForm({ ...bookForm, area: e.target.value })}
                className="px-3 py-2 rounded-xl text-xs bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#243834] text-slate-900 dark:text-white"
              >
                {HUB_AREAS.map((a) => (
                  <option key={a} value={a}>{a}</option>
                ))}
              </select>
              <input
                type="text"
                required
                placeholder="আপনার নাম"
                value={bookForm.contactName}
                onChange={(e) => setBookForm({ ...bookForm, contactName: e.target.value })}
                className="px-3 py-2 rounded-xl text-xs bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#243834] text-slate-900 dark:text-white"
              />
              <input
                type="tel"
                required
                placeholder="যোগাযোগের মোবাইল নম্বর"
                value={bookForm.contactPhone}
                onChange={(e) => setBookForm({ ...bookForm, contactPhone: e.target.value })}
                className="px-3 py-2 rounded-xl text-xs bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#243834] text-slate-900 dark:text-white"
              />
              <div className="sm:col-span-2 flex justify-end">
                <button
                  type="submit"
                  disabled={bookBusy}
                  className="px-4 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:opacity-60 text-white text-xs font-bold"
                >
                  {bookBusy ? 'সংরক্ষণ হচ্ছে...' : editingBookId ? 'আপডেট সেভ করুন' : 'পোস্ট জমা দিন'}
                </button>
              </div>
            </form>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {(
                [
                  { id: 'all', label: 'সব' },
                  { id: 'sell', label: 'বিক্রয়' },
                  { id: 'exchange', label: 'বিনিময়' },
                  { id: 'free', label: 'ফ্রি দান' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setBookFilter(t.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 ${
                    bookFilter === t.id
                      ? 'bg-indigo-700 text-white'
                      : 'bg-slate-100 dark:bg-[#192825] text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <select
              value={bookClassFilter}
              onChange={(e) => setBookClassFilter(e.target.value)}
              className="px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-[#0E1715] border border-slate-200 dark:border-[#243834] text-slate-900 dark:text-white"
            >
              <option value="সকল শ্রেণি">সকল শ্রেণি</option>
              {BOOK_CLASSES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          {visibleBooks.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 dark:border-[#243834] bg-slate-50/70 dark:bg-[#0E1715] p-6 text-center space-y-1">
              <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                এখনো কোনো বই বা গাইডের তালিকা নেই
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                আপনার পুরোনো বই বিক্রি, বিনিময় বা ছোট ভাই-বোনদের ফ্রি দান করতে উপরে “বই পোস্ট করুন” চাপুন।
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {visibleBooks.map((b) => {
                const canManage = isAdmin || (user && b.ownerId === user.uid);
                return (
                  <article
                    key={b.id}
                    className="rounded-2xl border border-slate-200/80 dark:border-[#1E2E2B] bg-slate-50/70 dark:bg-[#0E1715] p-3.5 flex flex-col justify-between gap-2.5"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                        <span className="text-indigo-700 dark:text-indigo-300">
                          {BOOK_KIND_LABELS[b.kind]} · {b.classLevel}
                        </span>
                        <span className="text-teal-700 dark:text-teal-300 tabular-nums">
                          {b.kind === 'free'
                            ? 'ফ্রি'
                            : b.kind === 'exchange'
                              ? 'বিনিময়'
                              : `৳${toBengaliDigits(b.price || 0)}`}
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                        {b.title}
                      </h4>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {BOOK_CONDITION_LABELS[b.condition]} · {b.area}
                        {b.status === 'pending' ? ' · অনুমোদনের অপেক্ষায়' : ''}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <a
                        href={`tel:${b.contactPhone}`}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-teal-700 dark:text-teal-300 tabular-nums"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        {b.contactPhone}
                      </a>
                      {canManage && (
                        <div className="flex flex-wrap items-center gap-1">
                          {isAdmin && b.status === 'pending' && (
                            <>
                              <button
                                type="button"
                                onClick={() => void onUpdateBookPost(b.id, { status: 'approved' })}
                                className="px-2 py-1 rounded-lg bg-emerald-600 text-white text-[10.5px] font-semibold"
                              >
                                অনুমোদন
                              </button>
                              <button
                                type="button"
                                onClick={() => void onUpdateBookPost(b.id, { status: 'rejected' })}
                                className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[10.5px] font-semibold"
                              >
                                বাতিল
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => startEditBook(b)}
                            aria-label="সম্পাদনা করুন"
                            className="p-1 rounded-lg bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void onUpdateBookPost(b.id, { isSold: !b.isSold })}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-200 dark:bg-[#192825] text-[10.5px] font-semibold text-slate-700 dark:text-slate-200"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            {b.isSold ? 'দেওয়া হয়েছে' : 'সক্রিয়'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void onDeleteBookPost(b.id)}
                            aria-label="মুছুন"
                            className="p-1 text-rose-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
