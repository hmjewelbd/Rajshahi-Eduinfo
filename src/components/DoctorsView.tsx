import { useEffect, useMemo, useState } from 'react';
import { ModalBackButton } from './ModalBackButton';
import type { User } from 'firebase/auth';
import {
  Award,
  Building2,
  CalendarClock,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Globe,
  Loader2,
  MapPin,
  MessageCircle,
  MessageSquare,
  Phone,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Star,
  Stethoscope,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import {
  buildMapsUrl,
  buildWhatsAppUrl,
  DOCTOR_CATEGORY_LABELS,
  toBengaliDigits,
  type DoctorCategory,
  type DoctorChamberInfo,
  type DoctorProfile,
  type Review,
} from '../types';
import {
  getDoctorCategoryTheme,
  getDoctorInitials,
  matchesDoctorSearch,
  RAJSHAHI_DIAGNOSTIC_CENTERS,
} from '../data/doctorsData';
import { sanitizeExternalUrl } from '../utils/security';

interface LiveDoctorSyncItem {
  name: string;
  degrees?: string;
  specialty: string;
  specialtyCategory?: DoctorCategory;
  chamber: string;
  workplace?: string;
  location?: string;
  visitingHours?: string;
  visitingDays?: string;
  feeNew?: string;
  serialPhone?: string;
  sourceUrl?: string;
}

interface Props {
  doctors: DoctorProfile[];
  reviews?: Review[];
  user?: User | null;
  isAdmin: boolean;
  onOpenAddDoctor: () => void;
  onAdminEditDoctor: (doc: DoctorProfile) => void;
  onRequestEditDoctor: (doc: DoctorProfile) => void;
  onDeleteDoctor?: (id: string) => Promise<void>;
  onAddReview?: (doctorId: string, rating: number, comment: string) => Promise<void>;
  onDeleteReview?: (reviewId: string) => Promise<void>;
  onRequireLogin?: () => void;
  onNotify: (msg: string) => void;
}

function getDoctorChambers(doc: DoctorProfile): DoctorChamberInfo[] {
  if (doc.chambers && doc.chambers.length > 0) {
    return doc.chambers;
  }
  return [
    {
      chamber: doc.chamber,
      roomNo: doc.roomNo,
      location: doc.location,
      area: doc.area,
      visitingHours: doc.visitingHours,
      visitingDays: doc.visitingDays,
      serialPhone: doc.serialPhone,
      whatsapp: doc.whatsapp,
      mapUrl: doc.mapUrl,
    },
  ];
}

function DoctorAvatar({ doctor }: { doctor: DoctorProfile }) {
  const [imgErr, setImgErr] = useState(false);
  const theme = getDoctorCategoryTheme(doctor.specialtyCategory);
  const initials = getDoctorInitials(doctor.name);

  if (doctor.photoUrl && !imgErr) {
    return (
      <div className="relative shrink-0">
        <img
          src={doctor.photoUrl}
          alt={doctor.name}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setImgErr(true)}
          className={`w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-2xl object-cover object-top ring-2 ${theme.ring} shadow-sm bg-slate-100 dark:bg-[#192825]`}
        />
        <span
          className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-white dark:bg-[#131E1C] border border-emerald-500/50 flex items-center justify-center shadow-xs"
          title="ছবি সংযুক্ত"
        >
          <Stethoscope className="w-2.5 h-2.5 text-cyan-700 dark:text-cyan-300" />
        </span>
      </div>
    );
  }

  return (
    <div
      className={`relative w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-2xl bg-gradient-to-br ${theme.gradient} text-white flex items-center justify-center shrink-0 ring-2 ${theme.ring} shadow-sm select-none`}
      aria-hidden="true"
    >
      <span className="font-display font-extrabold text-lg sm:text-xl tracking-tight drop-shadow-xs">
        {initials}
      </span>
      <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#243734] flex items-center justify-center shadow-xs">
        <Stethoscope className="w-2.5 h-2.5 text-cyan-700 dark:text-cyan-300" />
      </span>
    </div>
  );
}

const doctorReviewDrafts = new Map<string, { rating: number; comment: string }>();

export function DoctorsView({
  doctors,
  reviews = [],
  user = null,
  isAdmin,
  onOpenAddDoctor,
  onAdminEditDoctor,
  onRequestEditDoctor,
  onDeleteDoctor,
  onAddReview,
  onDeleteReview,
  onRequireLogin,
  onNotify,
}: Props) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'all' | DoctorCategory>('all');
  const [selectedChamber, setSelectedChamber] = useState('সকল চেম্বার');
  const [selectedDoctor, setSelectedDoctor] = useState<DoctorProfile | null>(null);

  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewError, setReviewError] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  useEffect(() => {
    if (!selectedDoctor) return;
    const saved = doctorReviewDrafts.get(selectedDoctor.id);
    setReviewRating(saved?.rating ?? 5);
    setReviewComment(saved?.comment ?? '');
    setReviewError('');
  }, [selectedDoctor]);

  useEffect(() => {
    if (!selectedDoctor) return;
    if (reviewComment.trim().length > 0 || reviewRating !== 5) {
      doctorReviewDrafts.set(selectedDoctor.id, { rating: reviewRating, comment: reviewComment });
    } else {
      doctorReviewDrafts.delete(selectedDoctor.id);
    }
  }, [selectedDoctor, reviewRating, reviewComment]);

  const [liveSyncing, setLiveSyncing] = useState(false);
  const [liveSyncItems, setLiveSyncItems] = useState<LiveDoctorSyncItem[]>([]);
  const [liveSources, setLiveSources] = useState<Array<{ url: string; title?: string }>>([]);
  const [liveSyncedAt, setLiveSyncedAt] = useState('');

  const reviewsByDoctor = useMemo(() => {
    const map: Record<string, Review[]> = {};
    for (const r of reviews) {
      if (!r.institutionId) continue;
      if (!map[r.institutionId]) map[r.institutionId] = [];
      map[r.institutionId].push(r);
    }
    return map;
  }, [reviews]);

  const chamberOptions = useMemo(() => {
    const set = new Set<string>();
    for (const d of doctors) {
      for (const ch of getDoctorChambers(d)) {
        if (ch.chamber?.trim()) set.add(ch.chamber.trim());
      }
    }
    return ['সকল চেম্বার', ...Array.from(set).sort((a, b) => a.localeCompare(b, 'bn'))];
  }, [doctors]);

  const categoryCounts = useMemo(() => {
    const counts: Partial<Record<'all' | DoctorCategory, number>> = { all: doctors.length };
    for (const d of doctors) {
      counts[d.specialtyCategory] = (counts[d.specialtyCategory] || 0) + 1;
    }
    return counts;
  }, [doctors]);

  const visibleCategories = useMemo(
    () =>
      (Object.keys(DOCTOR_CATEGORY_LABELS) as Array<'all' | DoctorCategory>).filter(
        (cat) => cat === 'all' || (categoryCounts[cat] || 0) > 0
      ),
    [categoryCounts]
  );

  const filteredDoctors = useMemo(() => {
    return doctors.filter((d) => {
      if (selectedCategory !== 'all' && d.specialtyCategory !== selectedCategory) return false;
      if (selectedChamber !== 'সকল চেম্বার') {
        const matchesChamber = getDoctorChambers(d).some(
          (ch) => ch.chamber.trim() === selectedChamber
        );
        if (!matchesChamber) return false;
      }
      return matchesDoctorSearch(d, searchQuery);
    });
  }, [doctors, searchQuery, selectedCategory, selectedChamber]);

  async function handleLiveWebVerify(force = false) {
    setLiveSyncing(true);
    try {
      const catLabel = selectedCategory === 'all' ? '' : DOCTOR_CATEGORY_LABELS[selectedCategory];
      const url = `/api/doctors/live?${new URLSearchParams({
        ...(catLabel ? { specialty: catLabel } : {}),
        ...(force ? { force: '1' } : {}),
      }).toString()}`;
      const resp = await fetch(url);
      const data = (await resp.json()) as {
        ok?: boolean;
        items?: LiveDoctorSyncItem[];
        sources?: Array<{ url: string; title?: string }>;
        syncedAt?: string;
        error?: string;
      };
      if (!resp.ok || !data.ok) {
        onNotify(data.error || 'ওয়েব থেকে ডাক্তারের লাইভ তথ্য এখন আনা যায়নি।');
        return;
      }
      setLiveSyncItems(Array.isArray(data.items) ? data.items : []);
      setLiveSources(Array.isArray(data.sources) ? data.sources : []);
      setLiveSyncedAt(data.syncedAt || new Date().toISOString());
      onNotify('Google ওয়েব সোর্স থেকে সর্বশেষ ডাক্তার তালিকা যাচাই সম্পন্ন হয়েছে!');
    } catch {
      onNotify('নেটওয়ার্ক ত্রুটির কারণে ওয়েব যাচাই করা যায়নি।');
    } finally {
      setLiveSyncing(false);
    }
  }

  async function handleDoctorReviewSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedDoctor || !onAddReview) return;
    const clean = reviewComment.trim();
    if (clean.length < 2) {
      setReviewError('কমপক্ষে ২ অক্ষরের একটি মতামত লিখুন।');
      return;
    }
    setReviewError('');
    setSubmittingReview(true);
    try {
      await onAddReview(selectedDoctor.id, reviewRating, clean);
      doctorReviewDrafts.delete(selectedDoctor.id);
      setReviewComment('');
      setReviewRating(5);
    } catch {
      setReviewError('রিভিউ সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।');
    } finally {
      setSubmittingReview(false);
    }
  }

  const selectedDocReviews = selectedDoctor ? reviewsByDoctor[selectedDoctor.id] || [] : [];
  const selectedDocAvgRating = useMemo(() => {
    if (selectedDocReviews.length === 0) return 0;
    const total = selectedDocReviews.reduce((acc, r) => acc + (Number(r.rating) || 0), 0);
    return total / selectedDocReviews.length;
  }, [selectedDocReviews]);

  return (
    <div className="space-y-6">
      {/* Clinical Hero Header */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0B3B49] via-[#0E5163] to-[#0F766E] text-white p-5 sm:p-7 md:p-8 shadow-lg">
        <div className="absolute -right-12 -top-12 w-56 h-56 rounded-full bg-white/8 blur-2xl pointer-events-none" />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 border border-white/20 text-[11px] font-bold text-cyan-100">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />
              রাজশাহী বিশেষজ্ঞ চিকিৎসক ও চেম্বার নির্দেশিকা
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold leading-tight [text-wrap:balance]">
              রাজশাহীর সেরা বিশেষজ্ঞ ডাক্তার, চেম্বার, সময়সূচি ও যোগাযোগ
            </h1>
            <p className="text-xs sm:text-sm text-cyan-100/90 leading-relaxed">
              মেডিসিন, হৃদরোগ, গাইনি, শিশু, নিউরোলজি, অর্থোপেডিক্স ও চক্ষুসহ সকল বিভাগের অভিজ্ঞ চিকিৎসকদের চাকুরিস্থল, চেম্বার, রুম নম্বর, ভিজিট ফি, পাবলিক রিভিউ ও হটলাইন নম্বর এক ঠিকানায়।
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={liveSyncing}
              onClick={() => void handleLiveWebVerify(true)}
              className="min-h-[42px] px-4 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
            >
              {liveSyncing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4" />
              )}
              গুগল ওয়েব থেকে লাইভ যাচাই
            </button>
            <button
              type="button"
              onClick={onOpenAddDoctor}
              className="min-h-[42px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm"
            >
              <Plus className="w-4 h-4" />
              {isAdmin ? 'নতুন ডাক্তার যুক্ত করুন' : 'ডাক্তার তথ্য জমা দিন'}
            </button>
          </div>
        </div>

        {/* Diagnostic Centers Quick Hotlines */}
        <div className="relative z-10 mt-5 pt-4 border-t border-white/15 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
          {RAJSHAHI_DIAGNOSTIC_CENTERS.map((c) => (
            <a
              key={c.id}
              href={`tel:${c.hotline.replace(/[^\d+]/g, '')}`}
              className="rounded-xl bg-black/20 hover:bg-black/30 border border-white/12 px-3 py-2 flex items-center justify-between gap-2 text-xs transition-colors"
            >
              <div className="min-w-0">
                <p className="font-bold text-white truncate text-[11px]">{c.name}</p>
                <p className="text-[10px] text-cyan-200 tabular-nums truncate">{c.hotline}</p>
              </div>
              <Phone className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
            </a>
          ))}
        </div>
      </section>

      {/* Live Web Verification Results (Collapsible Drawer if triggered) */}
      {liveSyncItems.length > 0 && (
        <section className="rounded-2xl border border-cyan-200 dark:border-cyan-800/60 bg-cyan-50/70 dark:bg-cyan-950/20 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-cyan-700 dark:text-cyan-300" />
              <h2 className="text-xs sm:text-sm font-bold text-cyan-950 dark:text-cyan-100">
                Google ওয়েব সার্চ থেকে সর্বশেষ প্রাপ্ত ডাক্তার তথ্য ({toBengaliDigits(liveSyncItems.length)}টি)
              </h2>
            </div>
            <div className="flex items-center gap-2 text-[11px] text-slate-500">
              {liveSyncedAt && <span>যাচাই: {new Date(liveSyncedAt).toLocaleTimeString('bn-BD')}</span>}
              <button
                type="button"
                onClick={() => setLiveSyncItems([])}
                className="p-1 rounded-lg hover:bg-black/5"
                aria-label="বন্ধ করুন"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {liveSyncItems.map((item, idx) => (
              <div
                key={`${item.name}-${idx}`}
                className="rounded-xl bg-white dark:bg-[#131E1C] border border-cyan-200/80 dark:border-[#243734] p-3 text-xs space-y-1"
              >
                <p className="font-bold text-slate-900 dark:text-white">{item.name}</p>
                {item.degrees && <p className="text-[11px] text-cyan-700 dark:text-cyan-300">{item.degrees}</p>}
                <p className="text-[11px] text-slate-600 dark:text-slate-300">{item.specialty}</p>
                <p className="text-[11px] text-slate-500">চেম্বার: {item.chamber}</p>
                {item.visitingHours && (
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-300">সময়: {item.visitingHours}</p>
                )}
                {item.serialPhone && (
                  <a
                    href={`tel:${item.serialPhone.replace(/[^\d+]/g, '')}`}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-cyan-700 dark:text-cyan-300 hover:underline pt-0.5 tabular-nums"
                  >
                    <Phone className="w-3 h-3" />
                    মোবাইল নং: {item.serialPhone}
                  </a>
                )}
              </div>
            ))}
          </div>
          {liveSources.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-600 dark:text-slate-400">
              <span className="font-semibold">সূত্র:</span>
              {liveSources.slice(0, 5).map((s) => (
                <a
                  key={s.url}
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#243734] hover:border-cyan-500 text-cyan-700 dark:text-cyan-300"
                >
                  <ExternalLink className="w-2.5 h-2.5" />
                  <span className="truncate max-w-[160px]">{s.title || s.url}</span>
                </a>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Search & Filters (Single Search Box supporting disease/time/name/degree/specialty/chamber) */}
      <div className="space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
          <div className="relative md:col-span-8">
            <Search className="w-4 h-4 text-cyan-700 dark:text-cyan-300 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="রোগের নাম/ধরন, সময়, ডাক্তারের নাম, যোগ্যতা, বিশেষজ্ঞ বা চেম্বার লিখুন..."
              className="w-full min-h-[46px] pl-10 pr-10 rounded-xl border border-slate-300 dark:border-[#243734] bg-white dark:bg-[#131E1C] text-sm focus:outline-none focus:ring-2 focus:ring-cyan-600"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="সার্চ মুছুন"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <div className="md:col-span-4">
            <select
              value={selectedChamber}
              onChange={(e) => setSelectedChamber(e.target.value)}
              aria-label="চেম্বার নির্বাচন"
              className="w-full min-h-[46px] px-3 rounded-xl border border-slate-300 dark:border-[#243734] bg-white dark:bg-[#131E1C] text-sm focus:outline-none focus:ring-2 focus:ring-cyan-600"
            >
              {chamberOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Specialty Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {visibleCategories.map((cat) => {
            const active = selectedCategory === cat;
            const count = categoryCounts[cat] || 0;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all ${
                  active
                    ? 'bg-cyan-700 text-white shadow-sm'
                    : 'bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#223330] text-slate-700 dark:text-slate-300 hover:border-cyan-400'
                }`}
              >
                <span>{DOCTOR_CATEGORY_LABELS[cat]}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] tabular-nums ${
                    active
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-100 dark:bg-[#1C2B28] text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {toBengaliDigits(count)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Result Summary */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
        <span className="font-semibold tabular-nums">
          মোট {toBengaliDigits(filteredDoctors.length)} জন বিশেষজ্ঞ চিকিৎসক পাওয়া গেছে
        </span>
        {(searchQuery || selectedCategory !== 'all' || selectedChamber !== 'সকল চেম্বার') && (
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setSelectedCategory('all');
              setSelectedChamber('সকল চেম্বার');
            }}
            className="text-rose-600 dark:text-rose-400 font-bold hover:underline"
          >
            ফিল্টার রিসেট করুন
          </button>
        )}
      </div>

      {/* Doctors Grid */}
      {filteredDoctors.length === 0 ? (
        <div className="rounded-3xl border border-slate-200 dark:border-[#223330] bg-white dark:bg-[#131E1C] p-10 text-center space-y-3">
          <Stethoscope className="w-10 h-10 mx-auto text-cyan-600 opacity-75" />
          <p className="font-bold text-slate-800 dark:text-white">কোনো ডাক্তার খুঁজে পাওয়া যায়নি</p>
          <p className="text-xs text-slate-500">রোগের নাম, সময়, ডাক্তারের নাম বা ফিল্টার পরিবর্তন করে চেষ্টা করুন।</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredDoctors.map((docItem) => {
            const chambersList = getDoctorChambers(docItem);
            const hasMultiChamber = chambersList.length > 1;
            const theme = getDoctorCategoryTheme(docItem.specialtyCategory);
            const waUrl = buildWhatsAppUrl(
              docItem.whatsapp || docItem.serialPhone,
              `আসসালামু আলাইকুম, ${docItem.name}-এর অ্যাপয়েন্টমেন্ট সম্পর্কে জানতে চাই।`
            );
            const safeMap = buildMapsUrl(docItem.chamber, docItem.area, docItem.mapUrl);
            const docRevs = reviewsByDoctor[docItem.id] || [];
            const avgScore =
              docRevs.length > 0
                ? docRevs.reduce((sum, r) => sum + (Number(r.rating) || 0), 0) / docRevs.length
                : 0;

            return (
              <article
                key={docItem.id}
                className="group rounded-3xl bg-white dark:bg-[#131E1C] border border-slate-200/90 dark:border-[#223330] hover:border-cyan-500/70 dark:hover:border-cyan-600/60 shadow-xs hover:shadow-md transition-all flex flex-col justify-between overflow-hidden"
              >
                <div className="p-4 sm:p-5 space-y-3.5">
                  {/* Top Header: Portrait/Stethoscope + Name + Degrees */}
                  <div className="flex items-start gap-3.5">
                    <DoctorAvatar doctor={docItem} />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-1.5 flex-wrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[10.5px] font-bold ${theme.badge}`}
                        >
                          {DOCTOR_CATEGORY_LABELS[docItem.specialtyCategory]}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedDoctor(docItem)}
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 text-[10.5px] font-bold hover:bg-amber-100 dark:hover:bg-amber-900/50"
                            title="পাবলিক রিভিউ ও রেটিং দেখুন বা লিখুন"
                          >
                            <Star className="w-3 h-3 fill-current" />
                            {docRevs.length > 0 ? (
                              <span className="tabular-nums">
                                {toBengaliDigits(avgScore.toFixed(1))} ({toBengaliDigits(docRevs.length)})
                              </span>
                            ) : (
                              <span>রিভিউ</span>
                            )}
                          </button>
                          {docItem.verifiedAt && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 shrink-0">
                              <CheckCircle2 className="w-3 h-3" />
                              যাচাইকৃত
                            </span>
                          )}
                        </div>
                      </div>
                      <h3
                        onClick={() => setSelectedDoctor(docItem)}
                        className="font-display text-[15px] sm:text-base font-extrabold text-slate-900 dark:text-white leading-snug cursor-pointer group-hover:text-cyan-700 dark:group-hover:text-cyan-300 transition-colors"
                      >
                        {docItem.name}
                      </h3>
                      <p className="text-[11px] font-semibold text-cyan-800 dark:text-cyan-300 leading-snug">
                        {docItem.degrees}
                      </p>
                    </div>
                  </div>

                  {/* Structured Info Rows */}
                  <div className="space-y-2 text-xs text-slate-700 dark:text-slate-300 bg-slate-50/80 dark:bg-[#0E1715]/80 rounded-2xl p-3 border border-slate-200/60 dark:border-[#1E2E2B]">
                    <p className="flex items-start gap-2">
                      <Stethoscope className="w-3.5 h-3.5 text-cyan-700 dark:text-cyan-400 shrink-0 mt-0.5" />
                      <span>
                        <strong className="text-slate-900 dark:text-slate-100">বিশেষজ্ঞ:</strong>{' '}
                        {docItem.specialty}
                      </span>
                    </p>
                    <p className="flex items-start gap-2">
                      <Award className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      <span>
                        <strong className="text-slate-900 dark:text-slate-100">অভিজ্ঞতা:</strong>{' '}
                        {docItem.experience}
                      </span>
                    </p>
                    <p className="flex items-start gap-2">
                      <Building2 className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                      <span>
                        <strong className="text-slate-900 dark:text-slate-100">চাকুরিস্থল:</strong>{' '}
                        {docItem.workplace}
                      </span>
                    </p>
                    {hasMultiChamber ? (
                      <div className="pt-1 border-t border-slate-200/70 dark:border-[#1E2E2B] space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 font-bold text-slate-900 dark:text-slate-100">
                            <MapPin className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                            চেম্বার ও সময়সূচি
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-cyan-50 dark:bg-cyan-950/60 text-cyan-800 dark:text-cyan-200 border border-cyan-200/80 dark:border-cyan-800/60 text-[10px] font-bold tabular-nums">
                            {toBengaliDigits(chambersList.length)}টি চেম্বার
                          </span>
                        </div>
                        <div className="space-y-1.5">
                          {chambersList.map((ch, idx) => (
                            <div
                              key={`${docItem.id}-ch-${idx}`}
                              className="rounded-xl bg-white/90 dark:bg-[#131E1C] border border-slate-200/80 dark:border-[#243734] px-2.5 py-2 text-[11px] leading-snug space-y-0.5"
                            >
                              <p className="font-bold text-slate-900 dark:text-slate-100">
                                <span className="text-cyan-700 dark:text-cyan-300 tabular-nums mr-1">
                                  {toBengaliDigits(idx + 1)}.
                                </span>
                                {ch.chamber}
                                {ch.roomNo ? (
                                  <span className="font-normal text-slate-500 dark:text-slate-400">
                                    {' '}({ch.roomNo})
                                  </span>
                                ) : null}
                              </p>
                              <p className="text-slate-600 dark:text-slate-300">
                                ঠিকানা: {ch.location}
                              </p>
                              <p className="text-indigo-700 dark:text-indigo-300 font-medium">
                                সময়: {ch.visitingHours} · {ch.visitingDays}
                              </p>
                              <p className="tabular-nums text-cyan-700 dark:text-cyan-300 font-bold">
                                সিরিয়াল:{' '}
                                <a
                                  href={`tel:${ch.serialPhone.replace(/[^\d+]/g, '')}`}
                                  className="hover:underline"
                                >
                                  {ch.serialPhone}
                                </a>
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <>
                        <p className="flex items-start gap-2">
                          <MapPin className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                          <span>
                            <strong className="text-slate-900 dark:text-slate-100">চেম্বার:</strong>{' '}
                            {docItem.chamber}
                            {docItem.roomNo ? ` (${docItem.roomNo})` : ''} · {docItem.location}
                          </span>
                        </p>
                        <p className="flex items-start gap-2">
                          <CalendarClock className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                          <span>
                            <strong className="text-slate-900 dark:text-slate-100">সময়সূচি:</strong>{' '}
                            {docItem.visitingHours} · {docItem.visitingDays}
                          </span>
                        </p>
                      </>
                    )}
                    <p className="flex items-start gap-2">
                      <Wallet className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
                      <span>
                        <strong className="text-slate-900 dark:text-slate-100">ভিজিট ফি:</strong>{' '}
                        {docItem.feeNew}
                        {docItem.feeFollowup ? ` · ফলো-আপ: ${docItem.feeFollowup}` : ''}
                      </span>
                    </p>
                  </div>
                </div>

                {/* Action Bar: Full-width Mobile Phone Row so number never clips on small phones */}
                <div className="px-4 pb-4 pt-1 space-y-2">
                  <a
                    href={`tel:${docItem.serialPhone.replace(/[^\d+]/g, '')}`}
                    className="btn-cta-hover w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-cyan-700 hover:bg-cyan-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                  >
                    <Phone className="w-3.5 h-3.5 shrink-0" />
                    <span className="tabular-nums break-all">মোবাইল নং: {docItem.serialPhone}</span>
                  </a>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {docItem.whatsapp && waUrl && (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label="WhatsApp"
                        className="btn-wa-hover min-h-[36px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center justify-center gap-1"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>WhatsApp</span>
                      </a>
                    )}

                    <a
                      href={safeMap}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="লোকেশন ম্যাপ"
                      title="Google Map লোকেশন"
                      className="btn-map-hover min-h-[36px] px-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold inline-flex items-center justify-center gap-1"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>ম্যাপ</span>
                    </a>

                    <button
                      type="button"
                      onClick={() => setSelectedDoctor(docItem)}
                      className="min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-[#243734] bg-slate-50 dark:bg-[#0E1715] hover:border-cyan-500 text-slate-700 dark:text-slate-200 text-[11px] font-bold inline-flex items-center gap-1"
                    >
                      <MessageSquare className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                      <span>রিভিউ ({toBengaliDigits(docRevs.length)})</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        isAdmin ? onAdminEditDoctor(docItem) : onRequestEditDoctor(docItem)
                      }
                      title={isAdmin ? 'তথ্য এডিট করুন' : 'ভুল তথ্য সংশোধন আবেদন করুন'}
                      className="ml-auto min-h-[36px] px-2.5 rounded-xl border border-amber-400/80 bg-amber-50 dark:bg-amber-950/30 hover:bg-amber-100 dark:hover:bg-amber-900/40 text-amber-900 dark:text-amber-200 text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>{isAdmin ? 'এডিট' : 'তথ্য সংশোধন'}</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Detail Modal with Full Info + Open Public Reviews */}
      {selectedDoctor && (
        <div
          className="fixed inset-0 z-[70] flex items-end md:items-center justify-center bg-black/60 backdrop-blur-sm p-0 md:p-4 overflow-hidden"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="animate-sheet-up w-full max-w-full min-w-0 md:max-w-lg max-h-[90dvh] overflow-y-auto overflow-x-hidden rounded-t-3xl md:rounded-3xl bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#223330] p-5 sm:p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex items-start gap-2.5 min-w-0">
                <ModalBackButton onClick={() => setSelectedDoctor(null)} />
                <div className="flex items-start gap-3 min-w-0">
                  <DoctorAvatar doctor={selectedDoctor} />
                <div>
                  <span className="inline-block px-2 py-0.5 rounded-lg bg-cyan-50 dark:bg-cyan-950/60 text-cyan-800 dark:text-cyan-200 text-[10px] font-bold mb-1">
                    {DOCTOR_CATEGORY_LABELS[selectedDoctor.specialtyCategory]}
                  </span>
                  <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white leading-snug">
                    {selectedDoctor.name}
                  </h2>
                  {selectedDoctor.nameEn && (
                    <p className="text-[11px] text-slate-500">{selectedDoctor.nameEn}</p>
                  )}
                  <p className="text-xs font-semibold text-cyan-700 dark:text-cyan-300 mt-0.5">
                    {selectedDoctor.degrees}
                  </p>
                </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDoctor(null)}
                aria-label="বন্ধ করুন"
                className="p-2 rounded-xl bg-slate-100 dark:bg-[#1C2B28]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-[#0E1715] rounded-2xl p-4 border border-slate-200 dark:border-[#223330]">
              <p><strong>বিশেষজ্ঞ বিষয়:</strong> {selectedDoctor.specialty}</p>
              <p><strong>অভিজ্ঞতা:</strong> {selectedDoctor.experience}</p>
              <p><strong>চাকুরিস্থল:</strong> {selectedDoctor.workplace}</p>
              <p>
                <strong>ভিজিট ফি:</strong> {selectedDoctor.feeNew}
                {selectedDoctor.feeFollowup ? ` (ফলো-আপ: ${selectedDoctor.feeFollowup})` : ''}
              </p>

              {/* Transparent All-Chamber Schedules */}
              {(() => {
                const detailChambers = getDoctorChambers(selectedDoctor);
                return (
                  <div className="pt-2 border-t border-slate-200 dark:border-[#223330] space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                        চেম্বার ও সময়সূচি
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-cyan-50 dark:bg-cyan-950/60 text-cyan-800 dark:text-cyan-200 border border-cyan-200/80 dark:border-cyan-800/60 text-[10px] font-bold tabular-nums">
                        মোট {toBengaliDigits(detailChambers.length)}টি চেম্বার
                      </span>
                    </div>
                    <div className="space-y-2">
                      {detailChambers.map((ch, idx) => {
                        const chMap = buildMapsUrl(ch.chamber, ch.area, ch.mapUrl);
                        const chWa = ch.whatsapp
                          ? buildWhatsAppUrl(
                              ch.whatsapp,
                              `আসসালামু আলাইকুম, ${selectedDoctor.name} (${ch.chamber})-এর সিরিয়াল সম্পর্কে জানতে চাই।`
                            )
                          : null;
                        return (
                          <div
                            key={`modal-ch-${idx}`}
                            className="rounded-xl bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#243734] p-3 space-y-1.5"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="font-bold text-slate-900 dark:text-white leading-snug">
                                <span className="text-cyan-700 dark:text-cyan-300 tabular-nums mr-1">
                                  চেম্বার {toBengaliDigits(idx + 1)}:
                                </span>
                                {ch.chamber}
                                {ch.roomNo ? (
                                  <span className="font-normal text-slate-500 dark:text-slate-400">
                                    {' '}({ch.roomNo})
                                  </span>
                                ) : null}
                              </p>
                            </div>
                            <p className="text-[11px] text-slate-600 dark:text-slate-300">
                              <strong>লোকেশন:</strong> {ch.location} ({ch.area})
                            </p>
                            <p className="text-[11px] text-indigo-700 dark:text-indigo-300 font-medium">
                              <strong>সময়সূচি:</strong> {ch.visitingHours} · {ch.visitingDays}
                            </p>
                            <div className="flex flex-wrap items-center gap-1.5 pt-1">
                              <a
                                href={`tel:${ch.serialPhone.replace(/[^\d+]/g, '')}`}
                                className="min-h-[32px] px-2.5 rounded-lg bg-cyan-700 hover:bg-cyan-800 text-white text-[11px] font-bold inline-flex items-center gap-1 tabular-nums"
                              >
                                <Phone className="w-3 h-3" />
                                <span>{ch.serialPhone}</span>
                              </a>
                              {chWa && (
                                <a
                                  href={chWa}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="min-h-[32px] px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1"
                                >
                                  <MessageCircle className="w-3 h-3" />
                                  <span>WhatsApp</span>
                                </a>
                              )}
                              <a
                                href={chMap}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="min-h-[32px] px-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold inline-flex items-center gap-1"
                              >
                                <ExternalLink className="w-3 h-3" />
                                <span>ম্যাপ</span>
                              </a>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {selectedDoctor.sourceNote && (
                <p className="text-[11px] text-slate-500 pt-1 border-t border-slate-200 dark:border-[#223330]">
                  <strong>তথ্যসূত্র:</strong> {selectedDoctor.sourceNote}
                </p>
              )}
              {selectedDoctor.sourceUrl && sanitizeExternalUrl(selectedDoctor.sourceUrl) && (
                <a
                  href={sanitizeExternalUrl(selectedDoctor.sourceUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-cyan-700 hover:underline"
                >
                  <ExternalLink className="w-3 h-3" />
                  যাচাইকৃত ওয়েব লিংক দেখুন
                </a>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <a
                href={`tel:${selectedDoctor.serialPhone.replace(/[^\d+]/g, '')}`}
                className="flex-1 min-h-[42px] px-4 rounded-xl bg-cyan-700 hover:bg-cyan-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
              >
                <Phone className="w-4 h-4 shrink-0" />
                <span className="tabular-nums">মোবাইল নং: {selectedDoctor.serialPhone}</span>
              </a>
              <a
                href={buildMapsUrl(selectedDoctor.chamber, selectedDoctor.area, selectedDoctor.mapUrl)}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[42px] px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <ExternalLink className="w-4 h-4" />
                গুগল ম্যাপ
              </a>
              <button
                type="button"
                onClick={() => {
                  const target = selectedDoctor;
                  setSelectedDoctor(null);
                  if (isAdmin) onAdminEditDoctor(target);
                  else onRequestEditDoctor(target);
                }}
                className="min-h-[42px] px-4 rounded-xl border border-amber-400 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Edit3 className="w-4 h-4" />
                {isAdmin ? 'এডিট করুন' : 'তথ্য সংশোধন'}
              </button>
              {isAdmin && onDeleteDoctor && !selectedDoctor.isInitialVerified && (
                <button
                  type="button"
                  onClick={() => {
                    const id = selectedDoctor.id;
                    setSelectedDoctor(null);
                    void onDeleteDoctor(id);
                  }}
                  className="min-h-[42px] px-3 rounded-xl border border-rose-300 text-rose-600 text-xs font-bold inline-flex items-center gap-1"
                >
                  <Trash2 className="w-4 h-4" />
                  মুছুন
                </button>
              )}
            </div>

            {/* Open Public Reviews Section */}
            <div className="pt-4 border-t border-slate-200 dark:border-[#223330] space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
                  পাবলিক রিভিউ ও রেটিং
                </h3>
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {selectedDocReviews.length > 0
                    ? `★ ${toBengaliDigits(selectedDocAvgRating.toFixed(1))} (${toBengaliDigits(selectedDocReviews.length)}টি)`
                    : '০টি রিভিউ'}
                </span>
              </div>

              {onAddReview && (
                <form
                  onSubmit={(e) => void handleDoctorReviewSubmit(e)}
                  className="space-y-2.5 pb-3.5 border-b border-slate-200 dark:border-[#223330]"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-300">আপনার রেটিং:</span>
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((num) => (
                        <button
                          key={num}
                          type="button"
                          onClick={() => setReviewRating(num)}
                          aria-label={`${toBengaliDigits(num)} স্টার`}
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-[#1C2B28] transition-colors"
                        >
                          <Star
                            className={`w-4 h-4 ${
                              num <= reviewRating
                                ? 'text-amber-500 fill-amber-500'
                                : 'text-slate-300 dark:text-slate-600'
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                  <textarea
                    rows={2}
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    maxLength={1000}
                    placeholder="এই ডাক্তারের চিকিৎসা, ব্যবহার ও চেম্বার সেবা সম্পর্কে আপনার অভিজ্ঞতা লিখুন..."
                    className="w-full rounded-xl border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#0F1817] px-3 py-2 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-cyan-600"
                  />
                  {reviewError && <p className="text-xs text-rose-600 dark:text-rose-400">{reviewError}</p>}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {!user ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          সবার জন্য প্রকাশ করতে লগইন করুন।
                        </span>
                        {onRequireLogin && (
                          <button
                            type="button"
                            onClick={onRequireLogin}
                            className="text-[11px] font-bold text-cyan-700 dark:text-cyan-300 hover:underline"
                          >
                            Google লগইন
                          </button>
                        )}
                      </div>
                    ) : (
                      <span className="text-[11px] text-emerald-700 dark:text-emerald-300 font-medium">
                        সকল ইউজারের জন্য উন্মুক্ত হবে
                      </span>
                    )}
                    <button
                      type="submit"
                      disabled={submittingReview}
                      className="min-h-[38px] px-4 py-1.5 rounded-xl bg-cyan-700 hover:bg-cyan-800 disabled:opacity-60 text-white text-xs font-bold transition-colors"
                    >
                      {submittingReview ? 'জমা হচ্ছে...' : 'রিভিউ জমা দিন'}
                    </button>
                  </div>
                </form>
              )}

              {selectedDocReviews.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                  এখনো কোনো পাবলিক রিভিউ নেই। প্রথম রিভিউটি আপনিই দিন।
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-[#1F2F2C] max-h-56 overflow-y-auto pr-1">
                  {selectedDocReviews.map((rev) => {
                    const canDelete =
                      rev.id.startsWith('local-') ||
                      (!rev.id.startsWith('sample-') &&
                        Boolean(user && (rev.authorId === user.uid || isAdmin)));
                    return (
                      <div key={rev.id} className="py-2.5 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 text-xs flex-wrap">
                            <span className="font-bold text-slate-900 dark:text-slate-100">
                              {rev.authorName}
                            </span>
                            <span className="text-slate-400">·</span>
                            <span className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-400 font-bold tabular-nums">
                              <Star className="w-3 h-3 fill-current" />
                              {toBengaliDigits(rev.rating)}
                            </span>
                            {rev.createdAtLabel && (
                              <>
                                <span className="text-slate-400">·</span>
                                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {rev.createdAtLabel}
                                </span>
                              </>
                            )}
                          </div>
                          {canDelete && onDeleteReview && (
                            <button
                              type="button"
                              onClick={() => void onDeleteReview(rev.id)}
                              className="p-1 rounded-lg text-slate-400 hover:text-rose-600"
                              aria-label="রিভিউ মুছুন"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                          {rev.comment}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
