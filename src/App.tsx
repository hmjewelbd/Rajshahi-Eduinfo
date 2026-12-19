import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Building2,
  ExternalLink,
  FileText,
  GitCompareArrows,
  LogIn,
  LogOut,
  MapPin,
  Moon,
  Newspaper,
  Phone,
  Plus,
  Search,
  Star,
  Sun,
  UserCheck,
} from 'lucide-react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './firebase';
import {
  ADMIN_EMAIL,
  buildMapsUrl,
  CATEGORY_LABELS,
  CATEGORY_LIST,
  formatTaka,
  RAJSHAHI_AREAS,
  toBengaliDigits,
  type AppTab,
  type Institution,
  type InstitutionCategory,
  type NewsArticle,
  type QuestionPaper,
  type Review,
  type StudyNote,
} from './types';
import {
  getInstitutionImage,
  IMAGE_ASSETS,
  SAMPLE_INSTITUTIONS,
  SAMPLE_NEWS,
  SAMPLE_NOTES,
  SAMPLE_REVIEWS,
} from './data/seedData';
import { InstitutionModal } from './components/InstitutionModal';
import { AddInstitutionModal, type NewInstitutionInput } from './components/AddInstitutionModal';
import { CompareView } from './components/CompareView';
import { NotesView, type NewNoteInput } from './components/NotesView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { QuestionGeneratorView } from './components/QuestionGeneratorView';
import { NewsView, type NewNewsInput } from './components/NewsView';

const LOCAL_KEYS = {
  institutions: 'rajshahi_local_institutions',
  reviews: 'rajshahi_local_reviews',
  notes: 'rajshahi_local_notes',
  news: 'rajshahi_local_news',
  papers: 'rajshahi_local_papers',
} as const;

function readLocal<T>(key: string): T[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function writeLocal<T>(key: string, items: T[]) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(items));
  } catch {
    // ignore storage quota errors
  }
}

function InstitutionCard({
  institution,
  avgRating,
  reviewCount,
  isCompared,
  onSelect,
  onToggleCompare,
}: {
  institution: Institution;
  avgRating: number;
  reviewCount: number;
  isCompared: boolean;
  onSelect: () => void;
  onToggleCompare: () => void;
}) {
  const [imgError, setImgError] = useState(false);

  return (
    <article className="group rounded-2xl overflow-hidden border border-slate-200 dark:border-[#223330] bg-white dark:bg-[#131E1C] flex flex-col hover:border-teal-600/60 dark:hover:border-teal-400/50 transition-colors">
      <button
        type="button"
        onClick={onSelect}
        className="relative h-40 w-full overflow-hidden bg-teal-950/15 text-left"
      >
        {!imgError ? (
          <img
            src={getInstitutionImage(institution.imageKey, institution.category)}
            alt={institution.name}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="h-full w-full flex items-center justify-center bg-gradient-to-br from-teal-800 to-emerald-950 text-white/85 font-display text-base px-4 text-center">
            {institution.name}
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent" />
        <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-xs text-white/95">
          <span className="truncate font-medium">
            {CATEGORY_LABELS[institution.category]} · {institution.area}
          </span>
          {reviewCount > 0 && (
            <span className="inline-flex items-center gap-1 font-semibold tabular-nums text-amber-300 shrink-0 ml-2">
              <Star className="w-3.5 h-3.5 fill-amber-300" />
              {toBengaliDigits(avgRating.toFixed(1))}
            </span>
          )}
        </div>
      </button>

      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
        <div className="space-y-2">
          <button type="button" onClick={onSelect} className="text-left w-full">
            <h3 className="text-base font-bold leading-snug text-slate-900 dark:text-slate-100 group-hover:text-teal-700 dark:group-hover:text-teal-300 transition-colors">
              {institution.name}
            </h3>
          </button>

          <div className="flex items-baseline justify-between gap-2 text-sm">
            <div>
              <span className="font-bold text-teal-800 dark:text-teal-300 tabular-nums">
                {formatTaka(institution.courseFee)}
              </span>
              {institution.feeLabel && (
                <span className="text-xs text-slate-500 dark:text-slate-400 ml-1">
                  · {institution.feeLabel}
                </span>
              )}
            </div>
          </div>

          <div className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
            <p className="flex items-center gap-1.5 truncate">
              <UserCheck className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="truncate">{institution.headTeacher}</span>
            </p>
            <p className="flex items-center gap-1.5 truncate">
              <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="truncate">{institution.address}</span>
            </p>
          </div>

          {institution.hourlyFee && institution.hourlyFee > 0 ? (
            <p className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
              ঘণ্টাভিত্তিক: <span className="font-semibold text-slate-800 dark:text-slate-200">{formatTaka(institution.hourlyFee)}/ঘণ্টা</span>
            </p>
          ) : institution.studyType ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {institution.studyType}
            </p>
          ) : null}
        </div>

        <div className="pt-3 border-t border-slate-100 dark:border-[#1F2F2C] flex items-center gap-2">
          <button
            type="button"
            onClick={onSelect}
            className="flex-1 min-h-[40px] px-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold transition-colors whitespace-nowrap"
          >
            বিস্তারিত
          </button>
          <button
            type="button"
            onClick={onToggleCompare}
            className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap inline-flex items-center gap-1 ${
              isCompared
                ? 'bg-amber-600 text-white border-amber-600'
                : 'border-slate-300 dark:border-[#2B403C] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1C2B28]'
            }`}
          >
            <GitCompareArrows className="w-3.5 h-3.5" />
            {isCompared ? 'যুক্ত' : 'তুলনা'}
          </button>
          <a
            href={buildMapsUrl(institution.name, institution.area, institution.mapUrl)}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${institution.name} গুগল ম্যাপ`}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-300 dark:border-[#2B403C] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1C2B28] transition-colors"
          >
            <ExternalLink className="w-4 h-4" />
          </a>
          <a
            href={`tel:${institution.phone.replace(/\s+/g, '')}`}
            aria-label={`${institution.name} কল করুন`}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-300 dark:border-[#2B403C] text-teal-700 dark:text-teal-300 hover:bg-slate-100 dark:hover:bg-[#1C2B28] transition-colors"
          >
            <Phone className="w-4 h-4" />
          </a>
        </div>
      </div>
    </article>
  );
}

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('directory');
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('rajshahi_edu_theme') === 'dark';
  });

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  // Data from Firestore
  const [remoteInstitutions, setRemoteInstitutions] = useState<Institution[]>([]);
  const [remoteReviews, setRemoteReviews] = useState<Review[]>([]);
  const [remoteNotes, setRemoteNotes] = useState<StudyNote[]>([]);
  const [remoteNews, setRemoteNews] = useState<NewsArticle[]>([]);
  const [remotePapers, setRemotePapers] = useState<QuestionPaper[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  // Local device persistence (for Android APK / offline / guest users)
  const [localInstitutions, setLocalInstitutions] = useState<Institution[]>(() =>
    readLocal<Institution>(LOCAL_KEYS.institutions)
  );
  const [localReviews, setLocalReviews] = useState<Review[]>(() =>
    readLocal<Review>(LOCAL_KEYS.reviews)
  );
  const [localNotes, setLocalNotes] = useState<StudyNote[]>(() =>
    readLocal<StudyNote>(LOCAL_KEYS.notes)
  );
  const [localNews, setLocalNews] = useState<NewsArticle[]>(() =>
    readLocal<NewsArticle>(LOCAL_KEYS.news)
  );
  const [localPapers, setLocalPapers] = useState<QuestionPaper[]>(() =>
    readLocal<QuestionPaper>(LOCAL_KEYS.papers)
  );

  // Directory filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'all' | InstitutionCategory>('all');
  const [selectedArea, setSelectedArea] = useState('সকল এলাকা');
  const [sortBy, setSortBy] = useState<'default' | 'fee_asc' | 'rating_desc'>('default');

  // Compare list (up to 3)
  const [compareIds, setCompareIds] = useState<string[]>([]);

  // Modals & toast
  const [selectedInstitution, setSelectedInstitution] = useState<Institution | null>(null);
  const [showAddInstitution, setShowAddInstitution] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const isAdmin = Boolean(
    user && user.emailVerified && user.email === ADMIN_EMAIL
  );

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  // Theme sync
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    localStorage.setItem('rajshahi_edu_theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Initial public catalog fetch (bounded queries matching hardened security rules)
  useEffect(() => {
    let active = true;
    async function loadPublicCatalog() {
      setLoadingCatalog(true);
      try {
        const [instSnap, revSnap, noteSnap, newsSnap] = await Promise.all([
          getDocs(query(collection(db, 'institutions'), limit(80))),
          getDocs(query(collection(db, 'reviews'), limit(150))),
          getDocs(query(collection(db, 'notes'), limit(80))),
          getDocs(query(collection(db, 'news'), limit(50))),
        ]);

        if (!active) return;
        setRemoteInstitutions(
          instSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Institution, 'id'>) }))
        );
        setRemoteReviews(
          revSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Review, 'id'>) }))
        );
        setRemoteNotes(
          noteSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StudyNote, 'id'>) }))
        );
        setRemoteNews(
          newsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<NewsArticle, 'id'>) }))
        );
      } catch (err) {
        console.error('Public catalog load error:', err);
      } finally {
        if (active) setLoadingCatalog(false);
      }
    }
    void loadPublicCatalog();
    return () => {
      active = false;
    };
  }, []);

  // Load private saved papers for signed-in user
  useEffect(() => {
    if (!authReady || !user) {
      setRemotePapers([]);
      return;
    }
    let active = true;
    async function loadPapers() {
      if (!user) return;
      try {
        const snap = await getDocs(
          query(
            collection(db, 'savedPapers'),
            where('ownerId', '==', user.uid),
            limit(30)
          )
        );
        if (!active) return;
        setRemotePapers(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<QuestionPaper, 'id'>) }))
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'savedPapers');
      }
    }
    void loadPapers().catch(() => {
      // handled in log
    });
    return () => {
      active = false;
    };
  }, [authReady, user]);

  // Combined lists (local device + remote Firestore entries appear first, followed by starter Rajshahi reference entries)
  const institutions = useMemo(
    () => [...localInstitutions, ...remoteInstitutions, ...SAMPLE_INSTITUTIONS],
    [localInstitutions, remoteInstitutions]
  );
  const allReviews = useMemo(
    () => [...localReviews, ...remoteReviews, ...SAMPLE_REVIEWS],
    [localReviews, remoteReviews]
  );
  const allNotes = useMemo(
    () => [...localNotes, ...remoteNotes, ...SAMPLE_NOTES],
    [localNotes, remoteNotes]
  );
  const allNews = useMemo(
    () => [...localNews, ...remoteNews, ...SAMPLE_NEWS],
    [localNews, remoteNews]
  );
  const savedPapers = useMemo(
    () => [...localPapers, ...remotePapers],
    [localPapers, remotePapers]
  );

  const reviewsByInst = useMemo(() => {
    const map: Record<string, Review[]> = {};
    for (const r of allReviews) {
      if (!map[r.institutionId]) map[r.institutionId] = [];
      map[r.institutionId].push(r);
    }
    return map;
  }, [allReviews]);

  const filteredInstitutions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = institutions.filter((inst) => {
      if (selectedCategory !== 'all' && inst.category !== selectedCategory) return false;
      if (selectedArea !== 'সকল এলাকা' && inst.area !== selectedArea) return false;
      if (!q) return true;
      return (
        inst.name.toLowerCase().includes(q) ||
        inst.area.toLowerCase().includes(q) ||
        inst.address.toLowerCase().includes(q) ||
        inst.headTeacher.toLowerCase().includes(q) ||
        (inst.subjects || []).some((s) => s.toLowerCase().includes(q)) ||
        (inst.facilities || []).some((f) => f.toLowerCase().includes(q))
      );
    });

    if (sortBy === 'fee_asc') {
      return [...list].sort((a, b) => (a.courseFee || 9999999) - (b.courseFee || 9999999));
    }
    if (sortBy === 'rating_desc') {
      const avg = (id: string) => {
        const rs = reviewsByInst[id] || [];
        return rs.length ? rs.reduce((s, r) => s + r.rating, 0) / rs.length : 0;
      };
      return [...list].sort((a, b) => avg(b.id) - avg(a.id));
    }
    return list;
  }, [institutions, selectedCategory, selectedArea, searchQuery, sortBy, reviewsByInst]);

  const comparedInstitutions = useMemo(
    () => institutions.filter((i) => compareIds.includes(i.id)),
    [institutions, compareIds]
  );

  // Handlers
  async function handleLogin() {
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('সফলভাবে লগিন হয়েছে!');
    } catch (err: unknown) {
      console.error('Login error:', err);
      const code = (err as { code?: string })?.code || '';
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment' ||
        code === 'auth/unauthorized-domain'
      ) {
        showToast('এই মোবাইল অ্যাপে Google লগিন বন্ধ আছে — তবুও আপনার তথ্য সরাসরি এই ফোনে সংরক্ষিত হবে!');
      } else {
        showToast('লগিন বাতিল হয়েছে। লগিন ছাড়াই এই ডিভাইসে তথ্য যোগ করতে পারবেন।');
      }
    }
  }

  async function handleLogout() {
    try {
      await signOut(auth);
      showToast('লগআউট সম্পন্ন হয়েছে।');
    } catch {
      showToast('লগআউট করতে সমস্যা হয়েছে।');
    }
  }

  function handleToggleCompare(id: string) {
    setCompareIds((prev) => {
      if (prev.includes(id)) {
        showToast('তুলনা তালিকা থেকে সরানো হয়েছে।');
        return prev.filter((x) => x !== id);
      }
      if (prev.length >= 3) {
        showToast('একবারে সর্বোচ্চ ৩টি প্রতিষ্ঠান তুলনা করা যায়।');
        return prev;
      }
      showToast('তুলনা তালিকায় যুক্ত হয়েছে!');
      return [...prev, id];
    });
  }

  const LOCAL_SAVED_TOAST =
    'এই ডিভাইসে সংরক্ষিত হয়েছে! সব ডিভাইসে সিঙ্ক করতে ওয়েব ভার্সনে Google লগিন করুন।';

  function normalizeHttpUrl(raw?: string): string {
    const cleaned = (raw || '').replace(/[\r\n]+/g, '').trim();
    if (!cleaned) return '';
    if (!/^https?:\/\//i.test(cleaned)) return '';
    return cleaned.replace(/^https?:\/\//i, (m) => m.toLowerCase()).slice(0, 500);
  }

  function sanitizeStringList(items?: string[]): string[] {
    if (!Array.isArray(items)) return [];
    return items
      .map((s) => String(s || '').trim().slice(0, 100))
      .filter(Boolean)
      .slice(0, 16);
  }

  async function addDocWithTokenRetry(collectionName: string, payload: Record<string, unknown>) {
    try {
      return await addDoc(collection(db, collectionName), payload);
    } catch (err) {
      const code = (err as { code?: string } | null)?.code || '';
      const message = err instanceof Error ? err.message : '';
      if (
        user &&
        (code === 'permission-denied' || message.includes('Missing or insufficient permissions'))
      ) {
        await user.getIdToken(true);
        return await addDoc(collection(db, collectionName), payload);
      }
      throw err;
    }
  }

  async function handleAddInstitution(data: NewInstitutionInput) {
    const imageKey =
      data.category === 'coaching'
        ? 'coaching'
        : data.category === 'university'
        ? 'hero'
        : 'campus';
    const cleanMapUrl = normalizeHttpUrl(data.mapUrl);
    const cleanFacilities = sanitizeStringList(data.facilities);
    const cleanSubjects = sanitizeStringList(data.subjects);
    const safeCourseFee =
      typeof data.courseFee === 'number' && Number.isFinite(data.courseFee)
        ? Math.max(0, Math.min(data.courseFee, 5000000))
        : 0;
    const safeHourlyFee =
      typeof data.hourlyFee === 'number' && Number.isFinite(data.hourlyFee)
        ? Math.max(0, Math.min(data.hourlyFee, 200000))
        : 0;

    if (!user) {
      const localItem: Institution = {
        id: `local-${Date.now()}`,
        ...data,
        mapUrl: cleanMapUrl,
        courseFee: safeCourseFee,
        hourlyFee: safeHourlyFee,
        facilities: cleanFacilities,
        subjects: cleanSubjects,
        imageKey,
        ownerId: 'local-device',
        createdByName: 'এই ডিভাইস',
      };
      setLocalInstitutions((prev) => {
        const next = [localItem, ...prev];
        writeLocal(LOCAL_KEYS.institutions, next);
        return next;
      });
      showToast(LOCAL_SAVED_TOAST);
      return;
    }

    const payload = {
      name: data.name.trim().slice(0, 160),
      category: data.category,
      area: data.area.trim().slice(0, 100),
      address: data.address.trim().slice(0, 300),
      phone: data.phone.trim().slice(0, 40),
      mapUrl: cleanMapUrl,
      courseFee: safeCourseFee,
      feeLabel: (data.feeLabel || '').trim().slice(0, 80),
      hourlyFee: safeHourlyFee,
      hourlyNote: (data.hourlyNote || '').trim().slice(0, 120),
      studyType: (data.studyType || '').trim().slice(0, 120),
      headTeacher: data.headTeacher.trim().slice(0, 120),
      batchSize: (data.batchSize || '').trim().slice(0, 60),
      schedule: (data.schedule || '').trim().slice(0, 120),
      facilities: cleanFacilities,
      subjects: cleanSubjects,
      description: (data.description || '').trim().slice(0, 1200),
      imageKey,
      ownerId: user.uid,
      createdByName: (user.displayName || 'ব্যবহারকারী').slice(0, 100),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      const ref = await addDocWithTokenRetry('institutions', payload);
      const created: Institution = {
        id: ref.id,
        ...data,
        mapUrl: cleanMapUrl,
        courseFee: safeCourseFee,
        hourlyFee: safeHourlyFee,
        facilities: cleanFacilities,
        subjects: cleanSubjects,
        imageKey: payload.imageKey,
        ownerId: user.uid,
        createdByName: payload.createdByName,
      };
      setRemoteInstitutions((prev) => [created, ...prev]);
      showToast('নতুন শিক্ষাপ্রতিষ্ঠান যুক্ত হয়েছে!');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'institutions');
    }
  }

  async function handleDeleteInstitution(id: string) {
    if (id.startsWith('local-')) {
      setLocalInstitutions((prev) => {
        const next = prev.filter((i) => i.id !== id);
        writeLocal(LOCAL_KEYS.institutions, next);
        return next;
      });
      setCompareIds((prev) => prev.filter((cid) => cid !== id));
      setSelectedInstitution(null);
      showToast('প্রতিষ্ঠানটি মুছে ফেলা হয়েছে।');
      return;
    }
    try {
      await deleteDoc(doc(db, 'institutions', id));
      setRemoteInstitutions((prev) => prev.filter((i) => i.id !== id));
      setCompareIds((prev) => prev.filter((cid) => cid !== id));
      setSelectedInstitution(null);
      showToast('প্রতিষ্ঠানটি মুছে ফেলা হয়েছে।');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `institutions/${id}`);
    }
  }

  async function handleAddReview(institutionId: string, rating: number, comment: string) {
    const cleanComment = comment.slice(0, 1000);
    if (!user) {
      const localItem: Review = {
        id: `local-${Date.now()}`,
        institutionId,
        rating,
        comment: cleanComment,
        authorId: 'local-device',
        authorName: 'অভিভাবক / শিক্ষার্থী (এই ডিভাইস)',
        createdAtLabel: 'এইমাত্র',
      };
      setLocalReviews((prev) => {
        const next = [localItem, ...prev];
        writeLocal(LOCAL_KEYS.reviews, next);
        return next;
      });
      showToast(LOCAL_SAVED_TOAST);
      return;
    }

    const authorName = (user.displayName || 'অভিভাবক / শিক্ষার্থী').slice(0, 100);
    const payload = {
      institutionId,
      rating,
      comment: cleanComment,
      authorId: user.uid,
      authorName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      const ref = await addDoc(collection(db, 'reviews'), payload);
      setRemoteReviews((prev) => [
        {
          id: ref.id,
          institutionId,
          rating,
          comment: payload.comment,
          authorId: user.uid,
          authorName,
          createdAtLabel: 'এইমাত্র',
        },
        ...prev,
      ]);
      showToast('আপনার রিভিউ সংরক্ষিত হয়েছে!');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'reviews');
    }
  }

  async function handleDeleteReview(reviewId: string) {
    if (reviewId.startsWith('local-')) {
      setLocalReviews((prev) => {
        const next = prev.filter((r) => r.id !== reviewId);
        writeLocal(LOCAL_KEYS.reviews, next);
        return next;
      });
      showToast('রিভিউ মুছে ফেলা হয়েছে।');
      return;
    }
    try {
      await deleteDoc(doc(db, 'reviews', reviewId));
      setRemoteReviews((prev) => prev.filter((r) => r.id !== reviewId));
      showToast('রিভিউ মুছে ফেলা হয়েছে।');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `reviews/${reviewId}`);
    }
  }

  async function handleAddNote(data: NewNoteInput) {
    if (!user) {
      const localItem: StudyNote = {
        id: `local-${Date.now()}`,
        ...data,
        uploaderId: 'local-device',
      };
      setLocalNotes((prev) => {
        const next = [localItem, ...prev];
        writeLocal(LOCAL_KEYS.notes, next);
        return next;
      });
      showToast(LOCAL_SAVED_TOAST);
      return;
    }

    const cleanResourceUrl = normalizeHttpUrl(data.resourceUrl);
    const payload = {
      title: data.title.trim().slice(0, 180),
      classLevel: data.classLevel.trim().slice(0, 60),
      subject: data.subject.trim().slice(0, 80),
      materialType: data.materialType,
      authorName: (data.authorName || '').trim().slice(0, 100),
      summary: (data.summary || '').trim().slice(0, 1000),
      contentText: (data.contentText || '').slice(0, 15000),
      resourceUrl: cleanResourceUrl,
      uploaderId: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      const ref = await addDocWithTokenRetry('notes', payload);
      setRemoteNotes((prev) => [
        { id: ref.id, ...data, resourceUrl: cleanResourceUrl, uploaderId: user.uid },
        ...prev,
      ]);
      showToast('লেকচার শীট / নোট প্রকাশিত হয়েছে!');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'notes');
    }
  }

  async function handleDeleteNote(id: string) {
    if (id.startsWith('local-')) {
      setLocalNotes((prev) => {
        const next = prev.filter((n) => n.id !== id);
        writeLocal(LOCAL_KEYS.notes, next);
        return next;
      });
      showToast('নোটটি মুছে ফেলা হয়েছে।');
      return;
    }
    try {
      await deleteDoc(doc(db, 'notes', id));
      setRemoteNotes((prev) => prev.filter((n) => n.id !== id));
      showToast('নোটটি মুছে ফেলা হয়েছে।');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `notes/${id}`);
    }
  }

  async function handleAddNews(data: NewNewsInput) {
    if (!user) {
      const localItem: NewsArticle = {
        id: `local-${Date.now()}`,
        ...data,
        authorId: 'local-device',
      };
      setLocalNews((prev) => {
        const next = [localItem, ...prev];
        writeLocal(LOCAL_KEYS.news, next);
        return next;
      });
      showToast(LOCAL_SAVED_TOAST);
      return;
    }

    const cleanExternalUrl = normalizeHttpUrl(data.externalUrl);
    const payload = {
      title: data.title.trim().slice(0, 200),
      category: data.category,
      source: data.source.trim().slice(0, 100),
      publishedLabel: (data.publishedLabel || '').trim().slice(0, 60),
      excerpt: data.excerpt.trim().slice(0, 400),
      body: data.body.trim().slice(0, 8000),
      externalUrl: cleanExternalUrl,
      authorId: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      const ref = await addDocWithTokenRetry('news', payload);
      setRemoteNews((prev) => [
        { id: ref.id, ...data, externalUrl: cleanExternalUrl, authorId: user.uid },
        ...prev,
      ]);
      showToast('শিক্ষা সংবাদ প্রকাশিত হয়েছে!');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'news');
    }
  }

  async function handleDeleteNews(id: string) {
    if (id.startsWith('local-')) {
      setLocalNews((prev) => {
        const next = prev.filter((a) => a.id !== id);
        writeLocal(LOCAL_KEYS.news, next);
        return next;
      });
      showToast('সংবাদটি মুছে ফেলা হয়েছে।');
      return;
    }
    try {
      await deleteDoc(doc(db, 'news', id));
      setRemoteNews((prev) => prev.filter((a) => a.id !== id));
      showToast('সংবাদটি মুছে ফেলা হয়েছে।');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `news/${id}`);
    }
  }

  async function handleSavePaper(paper: QuestionPaper): Promise<string | undefined> {
    const cleanQuestions = paper.questions.slice(0, 60);
    if (!user) {
      const localId = `local-${Date.now()}`;
      const localItem: QuestionPaper = {
        ...paper,
        id: localId,
        questions: cleanQuestions,
        ownerId: 'local-device',
      };
      setLocalPapers((prev) => {
        const next = [localItem, ...prev];
        writeLocal(LOCAL_KEYS.papers, next);
        return next;
      });
      showToast(LOCAL_SAVED_TOAST);
      return localId;
    }

    const payload = {
      title: paper.title.slice(0, 200),
      institutionHeader: (paper.institutionHeader || '').slice(0, 160),
      classLevel: paper.classLevel.slice(0, 80),
      subject: paper.subject.slice(0, 100),
      topic: (paper.topic || '').slice(0, 160),
      paperType: (paper.paperType || 'mcq').slice(0, 60),
      duration: (paper.duration || '৩০ মিনিট').slice(0, 60),
      totalMarks: Math.min(Math.max(Number(paper.totalMarks) || cleanQuestions.length, 1), 500),
      difficulty: (paper.difficulty || 'মাঝারি').slice(0, 40),
      questions: cleanQuestions,
      ownerId: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      const ref = await addDocWithTokenRetry('savedPapers', payload);
      setRemotePapers((prev) => [{ ...paper, id: ref.id, ownerId: user.uid }, ...prev]);
      showToast('প্রশ্নপত্র আপনার অ্যাকাউন্টে সংরক্ষিত হয়েছে!');
      return ref.id;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'savedPapers');
    }
  }

  async function handleDeletePaper(id: string) {
    if (id.startsWith('local-')) {
      setLocalPapers((prev) => {
        const next = prev.filter((p) => p.id !== id);
        writeLocal(LOCAL_KEYS.papers, next);
        return next;
      });
      showToast('সংরক্ষিত প্রশ্নপত্র মুছে ফেলা হয়েছে।');
      return;
    }
    try {
      await deleteDoc(doc(db, 'savedPapers', id));
      setRemotePapers((prev) => prev.filter((p) => p.id !== id));
      showToast('সংরক্ষিত প্রশ্নপত্র মুছে ফেলা হয়েছে।');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `savedPapers/${id}`);
    }
  }

  const navItems: { id: AppTab; label: string; shortLabel: string; icon: typeof Building2 }[] = [
    { id: 'directory', label: 'প্রতিষ্ঠান', shortLabel: 'প্রতিষ্ঠান', icon: Building2 },
    { id: 'compare', label: compareIds.length > 0 ? `তুলনা (${toBengaliDigits(compareIds.length)})` : 'তুলনা', shortLabel: 'তুলনা', icon: GitCompareArrows },
    { id: 'notes', label: 'নোটস', shortLabel: 'নোটস', icon: BookOpen },
    { id: 'generator', label: 'প্রশ্নপত্র', shortLabel: 'প্রশ্ন', icon: FileText },
    { id: 'news', label: 'শিক্ষা নিউজ', shortLabel: 'নিউজ', icon: Newspaper },
  ];

  return (
    <div className="min-h-screen bg-[#F6F9F8] dark:bg-[#0B1211] text-slate-900 dark:text-slate-100 pb-20 md:pb-12 transition-colors">
      {/* Top Bar Contract: 3 clean zones */}
      <header className="no-print sticky top-0 z-30 h-14 md:h-16 bg-white/92 dark:bg-[#0E1715]/92 backdrop-blur-md border-b border-slate-200 dark:border-[#1E2E2B]">
        <div className="max-w-7xl mx-auto h-full px-4 md:px-6 flex items-center justify-between gap-4 md:gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('directory')}
            className="font-display text-lg md:text-xl font-bold tracking-tight text-teal-800 dark:text-teal-300 whitespace-nowrap shrink-0"
          >
            রাজশাহী শিক্ষা
          </button>

          {/* Zone 2: Desktop Single-Line Navigation */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1 whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                    active
                      ? 'border-teal-700 dark:border-teal-400 text-teal-800 dark:text-teal-300 font-semibold'
                      : 'border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Primary Action + Theme Switch */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setDarkMode((v) => !v)}
              aria-label={darkMode ? 'ডে মোড চালু করুন' : 'নাইট মোড চালু করুন'}
              title={darkMode ? 'ডে মোড' : 'নাইট মোড'}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1C2B28] transition-colors"
            >
              {darkMode ? <Sun className="w-5 h-5 text-amber-400" /> : <Moon className="w-5 h-5" />}
            </button>

            {user ? (
              <button
                type="button"
                onClick={handleLogout}
                title={`${user.displayName || 'প্রোফাইল'} — লগআউট`}
                className="min-h-[40px] px-3 rounded-xl bg-slate-100 dark:bg-[#1C2B28] hover:bg-slate-200 dark:hover:bg-[#243734] text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
              >
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'User'}
                    referrerPolicy="no-referrer"
                    className="w-6 h-6 rounded-full object-cover"
                  />
                ) : null}
                <span className="hidden sm:inline max-w-[96px] truncate">
                  {user.displayName?.split(' ')[0] || 'লগআউট'}
                </span>
                <LogOut className="w-3.5 h-3.5 text-slate-500 dark:text-slate-300" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleLogin}
                className="min-h-[40px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              >
                <LogIn className="w-4 h-4" />
                লগিন
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 md:px-6 pt-5 md:pt-8 space-y-6">
        {activeTab === 'directory' && (
          <div className="space-y-6">
            {/* Hero Feature Banner */}
            <section className="relative overflow-hidden rounded-3xl bg-teal-950 text-white min-h-[240px] md:min-h-[300px] flex items-end">
              <img
                src={IMAGE_ASSETS.hero}
                alt="রাজশাহী শহরের শিক্ষাপ্রতিষ্ঠান"
                referrerPolicy="no-referrer"
                className="absolute inset-0 h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/88 via-black/50 to-black/20" />
              <div className="relative z-10 w-full p-5 sm:p-7 md:p-10 flex flex-col md:flex-row md:items-end justify-between gap-5">
                <div className="space-y-2 max-w-2xl">
                  <p className="text-xs sm:text-sm font-medium text-teal-300">
                    শিক্ষানগরী রাজশাহীর সম্পূর্ণ তথ্যভান্ডার
                  </p>
                  <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold leading-tight [text-wrap:balance]">
                    কোচিং, স্কুল, কলেজ ও মাদ্রাসা খুঁজুন এবং পাশাপাশি তুলনা করুন
                  </h1>
                  <p className="text-sm text-white/85 max-w-xl leading-relaxed">
                    ঠিকানা, মোবাইল নম্বর, গুগল ম্যাপ, কোর্স ফি, ঘণ্টাভিত্তিক পড়ানোর খরচ, শিক্ষক প্রধান এবং অভিভাবকদের বাস্তব রিভিউ এক নজরে।
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <PWAInstallButton />
                  <button
                    type="button"
                    onClick={() => setShowAddInstitution(true)}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    প্রতিষ্ঠান যোগ করুন
                  </button>
                </div>
              </div>
            </section>

            {/* Quick Summary Strip (clean, unboxed numbers) */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 border-b border-slate-200 dark:border-[#1E2E2B] pb-5">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">মোট তালিকাভুক্ত প্রতিষ্ঠান</p>
                <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                  {toBengaliDigits(institutions.length)}টি
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">শিক্ষার্থীর রিভিউ</p>
                <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                  {toBengaliDigits(allReviews.length)}টি
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">লেকচার শীট ও নোটস</p>
                <p className="text-2xl font-bold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
                  {toBengaliDigits(allNotes.length)}টি
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">তুলনায় নির্বাচিত</p>
                <button
                  type="button"
                  onClick={() => setActiveTab('compare')}
                  className="text-2xl font-bold tabular-nums text-teal-700 dark:text-teal-300 mt-0.5 hover:underline"
                >
                  {toBengaliDigits(compareIds.length)} / ৩
                </button>
              </div>
            </div>

            {/* Search & Filter Controls */}
            <div className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                <div className="relative md:col-span-6">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="প্রতিষ্ঠানের নাম, এলাকা, বিষয় বা শিক্ষকের নাম খুঁজুন..."
                    className="w-full min-h-[46px] pl-10 pr-4 rounded-xl border border-slate-200 dark:border-[#223330] bg-white dark:bg-[#131E1C] text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
                <select
                  value={selectedArea}
                  onChange={(e) => setSelectedArea(e.target.value)}
                  aria-label="এলাকা নির্বাচন করুন"
                  className="md:col-span-3 min-h-[46px] rounded-xl border border-slate-200 dark:border-[#223330] bg-white dark:bg-[#131E1C] px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                >
                  {RAJSHAHI_AREAS.map((area) => (
                    <option key={area} value={area}>
                      {area}
                    </option>
                  ))}
                </select>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as 'default' | 'fee_asc' | 'rating_desc')}
                  aria-label="সাজানোর ধরন"
                  className="md:col-span-3 min-h-[46px] rounded-xl border border-slate-200 dark:border-[#223330] bg-white dark:bg-[#131E1C] px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                >
                  <option value="default">সর্বশেষ যুক্ত আগে</option>
                  <option value="fee_asc">কম খরচ / ফি আগে</option>
                  <option value="rating_desc">সর্বোচ্চ রেটিং আগে</option>
                </select>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
                {CATEGORY_LIST.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                      selectedCategory === cat.id
                        ? 'bg-teal-700 text-white'
                        : 'bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#223330] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#1A2825]'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Results Header */}
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="tabular-nums">
                {loadingCatalog
                  ? 'তথ্য লোড হচ্ছে...'
                  : `${toBengaliDigits(filteredInstitutions.length)}টি শিক্ষাপ্রতিষ্ঠান দেখানো হচ্ছে`}
              </span>
              {compareIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveTab('compare')}
                  className="font-semibold text-teal-700 dark:text-teal-300 hover:underline"
                >
                  তুলনা দেখুন ({toBengaliDigits(compareIds.length)}) →
                </button>
              )}
            </div>

            {/* Directory Grid */}
            {filteredInstitutions.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 dark:border-[#223330] bg-white dark:bg-[#131E1C] p-12 text-center space-y-3">
                <Building2 className="w-8 h-8 mx-auto text-slate-400" />
                <p className="font-bold">কোনো প্রতিষ্ঠান খুঁজে পাওয়া যায়নি</p>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  অন্য এলাকা বা নাম দিয়ে খুঁজুন অথবা নতুন প্রতিষ্ঠানটি নিজেই যুক্ত করুন।
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedCategory('all');
                    setSelectedArea('সকল এলাকা');
                  }}
                  className="min-h-[40px] px-4 rounded-xl bg-teal-700 text-white text-xs font-semibold"
                >
                  ফিল্টার মুছুন
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {filteredInstitutions.map((inst) => {
                  const revs = reviewsByInst[inst.id] || [];
                  const avg = revs.length
                    ? revs.reduce((s, r) => s + r.rating, 0) / revs.length
                    : 0;
                  return (
                    <InstitutionCard
                      key={inst.id}
                      institution={inst}
                      avgRating={avg}
                      reviewCount={revs.length}
                      isCompared={compareIds.includes(inst.id)}
                      onSelect={() => setSelectedInstitution(inst)}
                      onToggleCompare={() => handleToggleCompare(inst.id)}
                    />
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeTab === 'compare' && (
          <CompareView
            institutions={comparedInstitutions}
            reviewsByInst={reviewsByInst}
            onRemove={(id) => setCompareIds((prev) => prev.filter((x) => x !== id))}
            onClearAll={() => setCompareIds([])}
            onSelectInstitution={(inst) => setSelectedInstitution(inst)}
            onGoToDirectory={() => setActiveTab('directory')}
          />
        )}

        {activeTab === 'notes' && (
          <NotesView
            notes={allNotes}
            user={user}
            isAdmin={isAdmin}
            onAddNote={handleAddNote}
            onDeleteNote={handleDeleteNote}
            onRequireLogin={handleLogin}
          />
        )}

        {activeTab === 'generator' && (
          <QuestionGeneratorView
            user={user}
            savedPapers={savedPapers}
            onSavePaper={handleSavePaper}
            onDeletePaper={handleDeletePaper}
            onRequireLogin={handleLogin}
          />
        )}

        {activeTab === 'news' && (
          <NewsView
            articles={allNews}
            user={user}
            isAdmin={isAdmin}
            onAddNews={handleAddNews}
            onDeleteNews={handleDeleteNews}
            onRequireLogin={handleLogin}
          />
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="no-print max-w-7xl mx-auto px-4 md:px-6 mt-12 pt-6 border-t border-slate-200 dark:border-[#1E2E2B] text-xs text-slate-500 dark:text-slate-400 flex flex-col sm:flex-row items-center justify-between gap-2">
        <span>রাজশাহী শিক্ষা — শিক্ষার্থী ও অভিভাবকদের জন্য উন্মুক্ত ডিরেক্টরি ও সহায়িকা</span>
        <span>রাজশাহী, বাংলাদেশ</span>
      </footer>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="প্রধান নেভিগেশন"
        className="no-print md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 pb-safe bg-white/95 dark:bg-[#0E1715]/95 backdrop-blur-md border-t border-slate-200 dark:border-[#1E2E2B] grid grid-cols-5 items-center"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                active
                  ? 'text-teal-700 dark:text-teal-300 font-semibold'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <div className="relative">
                <Icon className="w-5 h-5" />
                {item.id === 'compare' && compareIds.length > 0 && (
                  <span className="absolute -top-1.5 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-amber-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {toBengaliDigits(compareIds.length)}
                  </span>
                )}
              </div>
              <span className="text-[11px] leading-tight whitespace-nowrap">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Institution Detail Modal */}
      {selectedInstitution && (
        <InstitutionModal
          institution={selectedInstitution}
          reviews={reviewsByInst[selectedInstitution.id] || []}
          isCompared={compareIds.includes(selectedInstitution.id)}
          canDeleteInstitution={Boolean(
            selectedInstitution.id.startsWith('local-') ||
              (!selectedInstitution.isSample &&
                user &&
                (selectedInstitution.ownerId === user.uid || isAdmin))
          )}
          user={user}
          isAdmin={isAdmin}
          onClose={() => setSelectedInstitution(null)}
          onToggleCompare={handleToggleCompare}
          onAddReview={handleAddReview}
          onDeleteReview={handleDeleteReview}
          onDeleteInstitution={handleDeleteInstitution}
          onRequireLogin={handleLogin}
        />
      )}

      {/* Add Institution Modal */}
      {showAddInstitution && (
        <AddInstitutionModal
          onClose={() => setShowAddInstitution(false)}
          onSubmit={handleAddInstitution}
        />
      )}

      {/* Offline Mode Indicator */}
      <OfflineIndicator />

      {/* Non-blocking Toast Notification */}
      {toast && (
        <div
          role="status"
          className="no-print fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 max-w-[calc(100vw-2rem)] text-center px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-teal-700 text-white text-xs sm:text-sm font-semibold shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
