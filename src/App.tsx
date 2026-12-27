import { Fragment, lazy, memo, Suspense, useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ModalBackButton } from './components/ModalBackButton';
import { InvertedCursor } from './components/InvertedCursor';
import { GlobalSmartSearchModal } from './components/GlobalSmartSearchModal';
import {
  buildGlobalSearchIndex,
  type GlobalSearchItem,
} from './utils/globalSearchEngine';
import { ADMISSION_CIRCULARS } from './data/admissionData';
import {
  SAMPLE_FOOD_SPOTS,
  SAMPLE_HOUSES,
  SAMPLE_MESS_LISTINGS,
} from './data/lifestyleData';
import {
  Ban,
  Bell,
  BookOpen,
  Building,
  Building2,
  Crown,
  ExternalLink,
  FileText,
  Flame,
  GitCompareArrows,
  GraduationCap,
  Home,
  LayoutGrid,
  ListChecks,
  LogIn,
  MapPin,
  MessageCircle,
  Moon,
  Newspaper,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Star,
  Stethoscope,
  Sun,
  UserCheck,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  documentId,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './firebase';
import {
  ADMIN_EMAIL,
  APP_BRAND_NAME,
  buildMapsUrl,
  buildWhatsAppUrl,
  CATEGORY_LABELS,
  CATEGORY_LIST,
  computeNewsFingerprint,
  DEFAULT_HERO_SUBTITLE,
  DEFAULT_HERO_TITLE,
  LEGACY_DEFAULT_HERO_SUBTITLE,
  DEFAULT_NEWS_CONFIG,
  DEFAULT_PAYMENT_SETTINGS,
  DEFAULT_SITE_SETTINGS,
  EMPTY_SAMPLE_OVERRIDES,
  formatTaka,
  FOOTER_SUPPORT_EMAIL,
  getMenuLabel,
  getMergedAreas,
  normalizeCustomAreas,
  normalizeExamTitle,
  normalizeLocationSpelling,
  normalizeSiteSettings,
  RAJSHAHI_AREAS,
  STUDY_TYPE_FILTERS,
  SUBJECT_FILTERS,
  toBengaliDigits,
  type AdmissionOverrideDoc,
  type AppTab,
  type AutoExamAdminOverview,
  type AutoExamPublicPayload,
  type AutoExamSettings,
  type BloodDonor,
  type BookExchangePost,
  type DoctorEditRequest,
  type DoctorProfile,
  type EditRequest,
  type LostFoundPost,
  type Institution,
  type InstitutionCategory,
  type LiveExamConfig,
  type LiveExamQuestion,
  type LiveExamSubmission,
  type NewsArticle,
  type NewsConfig,
  type OfferItem,
  type PaymentMethod,
  type PaymentRequest,
  type PaymentSettings,
  type PlanId,
  type PromotionItem,
  type QuestionPaper,
  type Review,
  type SampleCategoryKey,
  type SampleOverrides,
  type SiteSettings,
  type StudyNote,
  type SupportChat,
  type UserProfileData,
  type UserSubscription,
} from './types';
import { VERIFIED_RAJSHAHI_DOCTORS } from './data/doctorsData';
import type { DoctorFormMode, NewDoctorInput } from './components/DoctorFormModal';
import type { NewsCollectResult } from './components/AdminNewsSection';
import type { NewPromotionInput } from './components/AdminPromotionsSection';
import {
  FloatingPromoCard,
  InlineSponsoredCard,
  isPromotionCurrentlyActive,
  loadDismissedPromoIds,
  TopPromoBanner,
} from './components/PromotionSlots';
import {
  getInstitutionImage,
  IMAGE_ASSETS,
  SAMPLE_INSTITUTIONS,
  SAMPLE_NEWS,
  SAMPLE_NOTES,
  SAMPLE_OFFERS,
  SAMPLE_REVIEWS,
} from './data/seedData';
import { runSmartSearch, SMART_QUERY_PRESETS } from './utils/smartSearch';
import { checkActionCooldown } from './utils/security';
import { isEmbeddedWebView, isNativeCapacitor } from './utils/fileExport';
import type { InstitutionFormMode, NewInstitutionInput } from './components/AddInstitutionModal';
import type { NewNoteInput } from './components/NotesView';
import type { NewNewsInput } from './components/NewsView';
import type { AdminTab } from './components/AdminPanelModal';
import type { NewOfferInput } from './components/OffersView';
import type { SaveProfileInput } from './components/UserProfileModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { SiteFooter } from './components/SiteFooter';
import { OffersTickerBar } from './components/OffersTickerBar';
import { AreaSelect } from './components/AreaSelect';
import { SmartWidgetsGrid } from './components/SmartWidgetsGrid';
import { BackToTopButton, SkeletonCardGrid, SmartEmptyState } from './components/UxPolish';
import {
  getTodayDhakaKey,
  loadLocalLearningProgress,
  saveLocalLearningProgress,
  type LearningProgressState,
} from './data/dailyQuizBank';
import type { DailyQuizModalTab } from './components/DailyQuizModal';

// Code-split heavy views & modals for ultra-fast initial page load
const InstitutionModal = lazy(() =>
  import('./components/InstitutionModal').then((m) => ({ default: m.InstitutionModal }))
);
const AddInstitutionModal = lazy(() =>
  import('./components/AddInstitutionModal').then((m) => ({ default: m.AddInstitutionModal }))
);
const CompareView = lazy(() =>
  import('./components/CompareView').then((m) => ({ default: m.CompareView }))
);
const NotesView = lazy(() =>
  import('./components/NotesView').then((m) => ({ default: m.NotesView }))
);
const QuestionGeneratorView = lazy(() =>
  import('./components/QuestionGeneratorView').then((m) => ({ default: m.QuestionGeneratorView }))
);
const NewsView = lazy(() =>
  import('./components/NewsView').then((m) => ({ default: m.NewsView }))
);
const AdminPanelModal = lazy(() =>
  import('./components/AdminPanelModal').then((m) => ({ default: m.AdminPanelModal }))
);
const PaymentModal = lazy(() =>
  import('./components/PaymentModal').then((m) => ({ default: m.PaymentModal }))
);
const SupportChatModal = lazy(() =>
  import('./components/SupportChatModal').then((m) => ({ default: m.SupportChatModal }))
);
const UserProfileModal = lazy(() =>
  import('./components/UserProfileModal').then((m) => ({ default: m.UserProfileModal }))
);
const OffersView = lazy(() =>
  import('./components/OffersView').then((m) => ({ default: m.OffersView }))
);
const MessView = lazy(() =>
  import('./components/MessView').then((m) => ({ default: m.MessView }))
);
const HouseView = lazy(() =>
  import('./components/HouseView').then((m) => ({ default: m.HouseView }))
);
const FoodView = lazy(() =>
  import('./components/FoodView').then((m) => ({ default: m.FoodView }))
);
const AdmissionView = lazy(() =>
  import('./components/AdmissionView').then((m) => ({ default: m.AdmissionView }))
);
const AuthModal = lazy(() =>
  import('./components/AuthModal').then((m) => ({ default: m.AuthModal }))
);

const DailyQuizModal = lazy(() =>
  import('./components/DailyQuizModal').then((m) => ({ default: m.DailyQuizModal }))
);
const DoctorsView = lazy(() =>
  import('./components/DoctorsView').then((m) => ({ default: m.DoctorsView }))
);
const DoctorFormModal = lazy(() =>
  import('./components/DoctorFormModal').then((m) => ({ default: m.DoctorFormModal }))
);
const SmartHubView = lazy(() =>
  import('./components/SmartHubView').then((m) => ({ default: m.SmartHubView }))
);

function ViewLoadingFallback() {
  return (
    <div className="space-y-4 py-2" aria-busy="true" aria-label="পেজ লোড হচ্ছে">
      <div className="reh-skeleton h-20 w-full rounded-2xl" />
      <SkeletonCardGrid count={3} />
    </div>
  );
}

const LOCAL_KEYS = {
  institutions: 'rajshahi_local_institutions',
  reviews: 'rajshahi_local_reviews',
  notes: 'rajshahi_local_notes',
  news: 'rajshahi_local_news',
  papers: 'rajshahi_local_papers',
  doctors: 'rajshahi_local_doctors',
  catalogCache: 'rajshahi_catalog_cache_v1',
  sampleOverrides: 'reh_sample_overrides_v1',
  admissionOverrides: 'reh_admission_overrides_v1',
} as const;

interface CatalogCacheSnapshot {
  institutions: Institution[];
  reviews: Review[];
  notes: StudyNote[];
  news: NewsArticle[];
  paymentSettings?: PaymentSettings;
  siteSettings?: SiteSettings;
  sampleOverrides?: SampleOverrides;
  admissionOverrides?: Record<string, AdmissionOverrideDoc>;
}

function normalizeSampleOverrides(raw: unknown): SampleOverrides {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Partial<SampleOverrides>;
  const h = (src.hiddenIds && typeof src.hiddenIds === 'object' ? src.hiddenIds : {}) as Record<string, unknown>;
  const e = (src.edited && typeof src.edited === 'object' ? src.edited : {}) as Record<string, unknown>;
  const toArr = (v: unknown): string[] =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 400) : [];
  const toMap = <T,>(v: unknown): Record<string, Partial<T>> =>
    v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, Partial<T>>) : {};
  return {
    hiddenIds: {
      institutions: toArr(h.institutions),
      offers: toArr(h.offers),
      mess: toArr(h.mess),
      house: toArr(h.house),
      food: toArr(h.food),
      notes: toArr(h.notes),
      news: toArr(h.news),
    },
    edited: {
      institutions: toMap<Institution>(e.institutions),
      offers: toMap<OfferItem>(e.offers),
      mess: toMap(e.mess),
      house: toMap(e.house),
      food: toMap(e.food),
      notes: toMap<StudyNote>(e.notes),
      news: toMap<NewsArticle>(e.news),
    },
  };
}

function readCatalogCache(): CatalogCacheSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(LOCAL_KEYS.catalogCache);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CatalogCacheSnapshot>;
    return {
      institutions: Array.isArray(parsed.institutions) ? parsed.institutions : [],
      reviews: Array.isArray(parsed.reviews) ? parsed.reviews : [],
      notes: Array.isArray(parsed.notes) ? parsed.notes : [],
      news: Array.isArray(parsed.news) ? parsed.news : [],
      paymentSettings: parsed.paymentSettings,
      siteSettings: parsed.siteSettings,
      sampleOverrides: parsed.sampleOverrides
        ? normalizeSampleOverrides(parsed.sampleOverrides)
        : undefined,
      admissionOverrides:
        parsed.admissionOverrides && typeof parsed.admissionOverrides === 'object'
          ? parsed.admissionOverrides
          : undefined,
    };
  } catch {
    return null;
  }
}

function writeCatalogCache(snapshot: CatalogCacheSnapshot) {
  if (typeof window === 'undefined') return;
  try {
    // Strip large inline base64 images before writing to localStorage so mobile quota never overflows
    const lightInst = snapshot.institutions.map((item) => ({
      ...item,
      institutionPhoto:
        item.institutionPhoto && item.institutionPhoto.startsWith('data:')
          ? ''
          : item.institutionPhoto,
      headTeacherPhoto:
        item.headTeacherPhoto && item.headTeacherPhoto.startsWith('data:')
          ? ''
          : item.headTeacherPhoto,
    }));
    localStorage.setItem(
      LOCAL_KEYS.catalogCache,
      JSON.stringify({ ...snapshot, institutions: lightInst })
    );
  } catch {
    // ignore storage quota errors on mobile browsers
  }
}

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

const INST_SERVER_PAGE_SIZE = 48;
const INST_DISPLAY_BATCH = 9;

const InstitutionCard = memo(function InstitutionCard({
  institution,
  avgRating,
  reviewCount,
  isCompared,
  isAdmin,
  onSelect,
  onToggleCompare,
}: {
  institution: Institution;
  avgRating: number;
  reviewCount: number;
  isCompared: boolean;
  isAdmin: boolean;
  onSelect: () => void;
  onToggleCompare: () => void;
}) {
  const [imgError, setImgError] = useState(false);
  const coverSrc =
    institution.institutionPhoto || getInstitutionImage(institution.imageKey, institution.category);
  const waHref = buildWhatsAppUrl(
    institution.whatsapp || institution.phone,
    `আসসালামু আলাইকুম, ${APP_BRAND_NAME} থেকে ${institution.name} সম্পর্কে জানতে চাই।`
  );

  return (
    <article
      className={`group rounded-2xl overflow-hidden border flex flex-col transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg ${
        isAdmin
          ? 'border-amber-300/80 dark:border-amber-800/60 bg-white dark:bg-[#1B160F] hover:border-amber-500'
          : 'border-slate-200 dark:border-[#223330] bg-white dark:bg-[#131E1C] hover:border-teal-600/65 dark:hover:border-teal-400/55'
      }`}
    >
      <button
        type="button"
        onClick={onSelect}
        className="relative h-44 w-full overflow-hidden bg-teal-950/15 text-left"
      >
        {!imgError ? (
          <img
            src={coverSrc}
            alt={institution.name}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="h-full w-full flex items-center justify-center bg-gradient-to-br from-teal-800 to-emerald-950 text-white/85 font-display text-base px-4 text-center">
            {institution.name}
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />

        {institution.isFeatured && (
          <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-lg bg-amber-500 text-white text-[10px] font-bold">
            ফিচার্ড
          </span>
        )}

        {/* Round Head Teacher / Sir avatar in the corner of the institution photo */}
        {institution.headTeacherPhoto && (
          <img
            src={institution.headTeacherPhoto}
            alt={institution.headTeacher}
            title={institution.headTeacher}
            loading="lazy"
            decoding="async"
            className="absolute top-2.5 right-2.5 w-12 h-12 rounded-full object-cover ring-2 ring-white shadow-md bg-white"
          />
        )}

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

          {institution.subjects && institution.subjects.length > 0 && (
            <p className="text-[11px] font-medium text-teal-800 dark:text-teal-300 truncate">
              {institution.subjects.slice(0, 4).join(' · ')}
            </p>
          )}

          {institution.batches && institution.batches.length > 0 && (
            <p className="text-[11px] font-semibold text-teal-700 dark:text-teal-300">
              {toBengaliDigits(institution.batches.length)}টি আলাদা ব্যাচ ও সময়সূচি
            </p>
          )}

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

        {/* Action order: বিস্তারিত → WhatsApp → Google Map → তুলনা */}
        <div className="pt-3 border-t border-slate-100 dark:border-[#1F2F2C] grid grid-cols-4 gap-1.5">
          <button
            type="button"
            onClick={onSelect}
            className="btn-cta-hover min-h-[40px] px-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-semibold flex items-center justify-center whitespace-nowrap"
          >
            বিস্তারিত
          </button>
          {waHref ? (
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${institution.name} WhatsApp`}
              title="WhatsApp"
              className="btn-wa-hover min-h-[40px] px-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold flex items-center justify-center gap-1 whitespace-nowrap"
            >
              <MessageCircle className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden xl:inline">WhatsApp</span>
            </a>
          ) : (
            <button
              type="button"
              disabled
              aria-label="WhatsApp নম্বর নেই"
              className="min-h-[40px] px-1.5 rounded-xl bg-slate-100 dark:bg-[#1C2B28] text-slate-400 text-[11px] flex items-center justify-center opacity-50 cursor-not-allowed"
            >
              <MessageCircle className="w-3.5 h-3.5 shrink-0" />
            </button>
          )}
          <a
            href={buildMapsUrl(institution.name, institution.area, institution.mapUrl)}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${institution.name} Google Map`}
            title="Google Map"
            className="btn-map-hover min-h-[40px] px-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold flex items-center justify-center gap-1 whitespace-nowrap"
          >
            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden xl:inline">ম্যাপ</span>
          </a>
          <button
            type="button"
            onClick={onToggleCompare}
            className={`btn-cmp-hover min-h-[40px] px-1.5 rounded-xl text-[11px] font-semibold border flex items-center justify-center gap-1 whitespace-nowrap ${
              isCompared
                ? 'bg-amber-600 text-white border-amber-600 hover:bg-amber-700'
                : 'border-amber-300 dark:border-amber-800/80 text-amber-800 dark:text-amber-200 hover:bg-amber-50 dark:hover:bg-amber-950/35'
            }`}
          >
            <GitCompareArrows className="w-3.5 h-3.5 shrink-0" />
            <span>{isCompared ? 'যুক্ত' : 'তুলনা'}</span>
          </button>
        </div>
      </div>
    </article>
  );
});

const VALID_APP_TABS: readonly AppTab[] = [
  'directory',
  'offers',
  'compare',
  'admission',
  'notes',
  'generator',
  'mess',
  'house',
  'food',
  'news',
  'doctors',
  'hub',
];

const NAV_INDICATOR_STYLE: Record<AppTab, { gradient: string; glow: string }> = {
  directory: {
    gradient: 'linear-gradient(90deg, #0f766e, #10b981)',
    glow: '0 2px 10px rgba(16, 185, 129, 0.45)',
  },
  offers: {
    gradient: 'linear-gradient(90deg, #7e22ce, #d946ef)',
    glow: '0 2px 10px rgba(217, 70, 239, 0.45)',
  },
  compare: {
    gradient: 'linear-gradient(90deg, #4f46e5, #8b5cf6)',
    glow: '0 2px 10px rgba(139, 92, 246, 0.45)',
  },
  admission: {
    gradient: 'linear-gradient(90deg, #0F3D5E, #06b6d4)',
    glow: '0 2px 10px rgba(6, 182, 212, 0.45)',
  },
  notes: {
    gradient: 'linear-gradient(90deg, #047857, #22c55e)',
    glow: '0 2px 10px rgba(34, 197, 94, 0.45)',
  },
  generator: {
    gradient: 'linear-gradient(90deg, #1d4ed8, #6366f1)',
    glow: '0 2px 10px rgba(99, 102, 241, 0.45)',
  },
  mess: {
    gradient: 'linear-gradient(90deg, #0369a1, #06b6d4)',
    glow: '0 2px 10px rgba(6, 182, 212, 0.45)',
  },
  house: {
    gradient: 'linear-gradient(90deg, #334155, #f59e0b)',
    glow: '0 2px 10px rgba(245, 158, 11, 0.45)',
  },
  food: {
    gradient: 'linear-gradient(90deg, #ea580c, #fbbf24)',
    glow: '0 2px 10px rgba(245, 158, 11, 0.45)',
  },
  news: {
    gradient: 'linear-gradient(90deg, #be123c, #ec4899)',
    glow: '0 2px 10px rgba(236, 72, 153, 0.45)',
  },
  doctors: {
    gradient: 'linear-gradient(90deg, #0e7490, #06b6d4)',
    glow: '0 2px 10px rgba(6, 182, 212, 0.45)',
  },
  hub: {
    gradient: 'linear-gradient(90deg, #0f766e, #059669)',
    glow: '0 2px 10px rgba(5, 150, 105, 0.45)',
  },
};

function isValidAppTab(val: string | null | undefined): val is AppTab {
  return Boolean(val && VALID_APP_TABS.includes(val as AppTab));
}

function getInitialTabFromUrl(): AppTab {
  if (typeof window === 'undefined') return 'directory';
  try {
    const params = new URLSearchParams(window.location.search);
    const qTab = params.get('tab');
    if (qTab === 'compare') return 'directory';
    if (isValidAppTab(qTab)) return qTab;
    const hTab = window.location.hash.replace(/^#/, '');
    if (hTab === 'compare') return 'directory';
    if (isValidAppTab(hTab)) return hTab;
  } catch {
    // ignore URL parsing errors
  }
  return 'directory';
}

function buildTabUrl(tab: AppTab): string {
  if (typeof window === 'undefined') return '/';
  try {
    const url = new URL(window.location.href);
    if (tab === 'directory') {
      url.searchParams.delete('tab');
    } else {
      url.searchParams.set('tab', tab);
    }
    if (url.hash && isValidAppTab(url.hash.replace(/^#/, ''))) {
      url.hash = '';
    }
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return tab === 'directory' ? '/' : `/?tab=${tab}`;
  }
}

type RehHistoryRole = 'root' | 'guard' | 'tab' | 'modal';

interface RehHistoryState {
  rehRole: RehHistoryRole;
  rehTab: AppTab;
  rehIndex: number;
  rehInstId?: string;
  rehExitGuard: boolean;
}

function readRehHistoryState(raw: unknown): RehHistoryState | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const role = obj.rehRole;
  const tab = obj.rehTab;
  const idx = obj.rehIndex;
  if (
    (role === 'root' || role === 'guard' || role === 'tab' || role === 'modal') &&
    typeof tab === 'string' &&
    isValidAppTab(tab) &&
    typeof idx === 'number' &&
    Number.isInteger(idx) &&
    idx >= 0
  ) {
    return {
      rehRole: role,
      rehTab: tab,
      rehIndex: idx,
      ...(typeof obj.rehInstId === 'string' ? { rehInstId: obj.rehInstId } : {}),
      rehExitGuard: role !== 'root',
    };
  }
  return null;
}

export default function App() {
  const [activeTab, setActiveTabState] = useState<AppTab>(() => getInitialTabFromUrl());
  const activeTabRef = useRef<AppTab>(activeTab);
  const historyIndexRef = useRef<number>(0);
  const pendingModalBackRef = useRef<boolean>(false);
  const ignoreNextPopRef = useRef<boolean>(false);
  const allowRealExitRef = useRef(false);
  const lastBackPressRef = useRef(0);
  const allManagedInstitutionsRef = useRef<Institution[]>([]);
  const desktopNavRef = useRef<HTMLElement | null>(null);
  const desktopTabBtnRefs = useRef<Partial<Record<AppTab, HTMLButtonElement | null>>>({});
  const [desktopIndicator, setDesktopIndicator] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });
  const mobileTabBtnRefs = useRef<Partial<Record<AppTab | '__more__', HTMLButtonElement | null>>>({});
  const [mobileIndicator, setMobileIndicator] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });

  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  const setActiveTab = useCallback((nextTab: AppTab) => {
    const resolvedTab: AppTab = nextTab === 'compare' ? 'directory' : nextTab;
    const current = activeTabRef.current;
    if (resolvedTab === current) return;
    pendingModalBackRef.current = false;
    activeTabRef.current = resolvedTab;
    setActiveTabState(resolvedTab);
    try {
      const currentState = readRehHistoryState(window.history.state);
      const baseIndex = currentState ? currentState.rehIndex : historyIndexRef.current;
      const nextIndex = baseIndex + 1;
      historyIndexRef.current = nextIndex;
      const nextState: RehHistoryState = {
        rehRole: 'tab',
        rehTab: resolvedTab,
        rehIndex: nextIndex,
        rehExitGuard: true,
      };
      window.history.pushState(nextState, '', buildTabUrl(resolvedTab));
    } catch {
      // ignore history errors
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return localStorage.getItem('rajshahi_edu_theme') === 'dark';
    } catch {
      return false;
    }
  });

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authRevision, setAuthRevision] = useState(0);
  const needsLegacyEmailHealRef = useRef(false);
  const legacyEmailHealedRef = useRef(false);

  // Public + remote data from Firestore (hydrated immediately from cache for offline Android startup)
  const initialCache = useMemo(() => readCatalogCache(), []);
  const [remoteInstitutions, setRemoteInstitutions] = useState<Institution[]>(
    () => initialCache?.institutions || []
  );
  const [remoteReviews, setRemoteReviews] = useState<Review[]>(
    () => initialCache?.reviews || []
  );
  const [remoteNotes, setRemoteNotes] = useState<StudyNote[]>(
    () => initialCache?.notes || []
  );
  const [remoteNews, setRemoteNews] = useState<NewsArticle[]>(
    () => initialCache?.news || []
  );
  const [remoteOffers, setRemoteOffers] = useState<OfferItem[]>([]);
  const [remoteDoctors, setRemoteDoctors] = useState<DoctorProfile[]>([]);
  const [lostFoundPosts, setLostFoundPosts] = useState<LostFoundPost[]>([]);
  const [bloodDonors, setBloodDonors] = useState<BloodDonor[]>([]);
  const [bookPosts, setBookPosts] = useState<BookExchangePost[]>([]);
  const [doctorEditRequests, setDoctorEditRequests] = useState<DoctorEditRequest[]>([]);
  const [liveExamConfig, setLiveExamConfig] = useState<LiveExamConfig | null>(null);
  const [autoExamSchedule, setAutoExamSchedule] = useState<AutoExamPublicPayload | null>(null);
  const [autoExamAdminOverview, setAutoExamAdminOverview] = useState<AutoExamAdminOverview | null>(null);
  const [autoNoticeBusy, setAutoNoticeBusy] = useState(false);
  const [autoNoticeClockMs, setAutoNoticeClockMs] = useState<number>(() => Date.now());
  const notifiedAutoDatesRef = useRef<Set<string>>(new Set());
  const [promotions, setPromotions] = useState<PromotionItem[]>([]);
  const [dismissedPromoIds, setDismissedPromoIds] = useState<Set<string>>(() =>
    loadDismissedPromoIds()
  );
  const [activeOffer, setActiveOffer] = useState<OfferItem | null>(null);
  const [remotePapers, setRemotePapers] = useState<QuestionPaper[]>([]);
  const [editRequests, setEditRequests] = useState<EditRequest[]>([]);
  const [payments, setPayments] = useState<PaymentRequest[]>([]);
  const [subscription, setSubscription] = useState<UserSubscription | null>(null);
  const [paymentSettings, setPaymentSettings] = useState<PaymentSettings>(() => ({
    ...DEFAULT_PAYMENT_SETTINGS,
    ...(initialCache?.paymentSettings || {}),
  }));
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(() =>
    normalizeSiteSettings(initialCache?.siteSettings)
  );
  const [newsConfig, setNewsConfig] = useState<NewsConfig>(DEFAULT_NEWS_CONFIG);
  const [sampleOverrides, setSampleOverrides] = useState<SampleOverrides>(() => {
    if (initialCache?.sampleOverrides) return initialCache.sampleOverrides;
    try {
      const raw = localStorage.getItem(LOCAL_KEYS.sampleOverrides);
      if (raw) return normalizeSampleOverrides(JSON.parse(raw));
    } catch {
      // ignore
    }
    return EMPTY_SAMPLE_OVERRIDES;
  });
  const [admissionOverrides, setAdmissionOverrides] = useState<
    Record<string, AdmissionOverrideDoc>
  >(() => {
    if (initialCache?.admissionOverrides) return initialCache.admissionOverrides;
    try {
      const raw = localStorage.getItem(LOCAL_KEYS.admissionOverrides);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return parsed as Record<string, AdmissionOverrideDoc>;
        }
      }
    } catch {
      // ignore
    }
    return {};
  });
  const [loadingCatalog, setLoadingCatalog] = useState(!initialCache);
  const [hasMoreRemoteInstitutions, setHasMoreRemoteInstitutions] = useState(false);
  const [loadingMoreInstitutions, setLoadingMoreInstitutions] = useState(false);
  const lastInstDocRef = useRef<QueryDocumentSnapshot<DocumentData> | null>(null);
  const loadingMoreRef = useRef(false);
  const loadMoreSentinelRef = useRef<HTMLDivElement | null>(null);
  const [visibleCount, setVisibleCount] = useState(INST_DISPLAY_BATCH);

  // Local device persistence (Android APK / offline / guest drafts)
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
  const [localDoctors, setLocalDoctors] = useState<DoctorProfile[]>(() =>
    readLocal<DoctorProfile>(LOCAL_KEYS.doctors)
  );

  // Smart search & filters (deferred search keeps mobile typing instant)
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [selectedCategory, setSelectedCategory] = useState<'all' | InstitutionCategory>('all');
  const [selectedArea, setSelectedArea] = useState('সকল এলাকা');
  const mergedAreas = useMemo(() => getMergedAreas(siteSettings), [siteSettings]);
  const [selectedSubject, setSelectedSubject] = useState('সকল বিষয়');
  const [selectedStudyType, setSelectedStudyType] = useState('সকল ধরন');
  const [maxFee, setMaxFee] = useState<number>(0);
  const [sortBy, setSortBy] = useState<'default' | 'fee_asc' | 'hourly_asc' | 'rating_desc'>('rating_desc');

  // Compare list (up to 3) & in-directory Compare View toggle
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [showDirectoryCompare, setShowDirectoryCompare] = useState(false);

  // Modals & toast
  const [selectedInstitution, setSelectedInstitution] = useState<Institution | null>(null);
  const [instViews, setInstViews] = useState<Record<string, number>>(() => {
    if (typeof window === 'undefined') return {};
    try {
      const raw = localStorage.getItem('rajshahi_inst_views');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });

  const handleSelectInstitution = useCallback((inst: Institution) => {
    setSelectedInstitution(inst);
    try {
      const currentState = readRehHistoryState(window.history.state);
      const isSameOpenModal =
        currentState?.rehRole === 'modal' && currentState.rehInstId === inst.id;
      if (!isSameOpenModal) {
        const baseIndex = currentState ? currentState.rehIndex : historyIndexRef.current;
        const nextIndex = baseIndex + 1;
        historyIndexRef.current = nextIndex;
        const currentTab = activeTabRef.current;
        const modalState: RehHistoryState = {
          rehRole: 'modal',
          rehTab: currentTab,
          rehIndex: nextIndex,
          rehInstId: inst.id,
          rehExitGuard: true,
        };
        window.history.pushState(modalState, '', buildTabUrl(currentTab));
        pendingModalBackRef.current = true;
      }
    } catch {
      // ignore history errors
    }
    setInstViews((prev) => {
      const next = { ...prev, [inst.id]: (prev[inst.id] || 0) + 1 };
      try {
        localStorage.setItem('rajshahi_inst_views', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handleCloseInstitution = useCallback(() => {
    setSelectedInstitution(null);
    if (pendingModalBackRef.current) {
      pendingModalBackRef.current = false;
      try {
        const st = readRehHistoryState(window.history.state);
        if (st?.rehRole === 'modal') {
          ignoreNextPopRef.current = true;
          window.history.back();
          window.setTimeout(() => {
            ignoreNextPopRef.current = false;
          }, 400);
        }
      } catch {
        ignoreNextPopRef.current = false;
      }
    }
  }, []);
  const [instFormState, setInstFormState] = useState<{
    open: boolean;
    mode: InstitutionFormMode;
    target: Institution | null;
  }>({ open: false, mode: 'create', target: null });
  const [doctorFormState, setDoctorFormState] = useState<{
    open: boolean;
    mode: DoctorFormMode;
    target: DoctorProfile | null;
  }>({ open: false, mode: 'create', target: null });
  const [showAdminPanel, setShowAdminPanel] = useState(false);
  const [adminInitialTab, setAdminInitialTab] = useState<AdminTab>('pending');
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showSupportChat, setShowSupportChat] = useState(false);
  const [supportChats, setSupportChats] = useState<SupportChat[]>([]);
  const [showApkLoginNotice, setShowApkLoginNotice] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [showQuickFab, setShowQuickFab] = useState(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [showDailyQuizModal, setShowDailyQuizModal] = useState(false);
  const [showGlobalSearch, setShowGlobalSearch] = useState(false);
  const [dailyQuizInitialTab, setDailyQuizInitialTab] = useState<DailyQuizModalTab>('quiz');
  const [learningProgress, setLearningProgress] = useState<LearningProgressState>(() =>
    loadLocalLearningProgress()
  );
  const [userProfile, setUserProfile] = useState<UserProfileData | null>(null);
  const mobileBottomNavRef = useRef<HTMLDivElement | null>(null);
  const [mobileVisibleCount, setMobileVisibleCount] = useState<number>(5);
  const [toast, setToast] = useState<string | null>(null);

  const isAdmin = Boolean(
    user &&
      user.emailVerified &&
      (user.email || '').trim().toLowerCase() === ADMIN_EMAIL.toLowerCase()
  );

  const effectiveDisplayName = (userProfile?.displayName || user?.displayName || 'ব্যবহারকারী').trim();
  const effectivePhotoURL = userProfile?.photoUrl ?? user?.photoURL ?? '';

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3600);
  }, []);

  // Theme sync
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem('rajshahi_edu_theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage errors on restricted mobile WebViews
    }
  }, [darkMode]);

  // Sync Daily Quiz & Learning Dashboard progress with Firestore for signed-in users
  useEffect(() => {
    if (!user) return;
    let active = true;
    void (async () => {
      try {
        const snap = await getDoc(doc(db, 'learningProgress', user.uid));
        if (!active || !snap.exists()) return;
        const d = snap.data() as Partial<LearningProgressState>;
        const remote: LearningProgressState = {
          totalAttempts: Math.max(0, Number(d.totalAttempts) || 0),
          totalScore: Math.max(0, Number(d.totalScore) || 0),
          totalQuestions: Math.max(0, Number(d.totalQuestions) || 0),
          streakDays: Math.max(0, Number(d.streakDays) || 0),
          lastQuizDateKey: typeof d.lastQuizDateKey === 'string' ? d.lastQuizDateKey : '',
          attempts: Array.isArray(d.attempts) ? d.attempts.slice(0, 90) : [],
          savedQuestions: Array.isArray(d.savedQuestions) ? d.savedQuestions.slice(0, 120) : [],
        };
        setLearningProgress(remote);
        saveLocalLearningProgress(remote);
      } catch {
        // Fallback to localStorage progress if offline or rules not yet active
      }
    })();
    return () => {
      active = false;
    };
  }, [user]);

  const handleUpdateLearningProgress = useCallback(
    async (next: LearningProgressState) => {
      const clamped: LearningProgressState = {
        totalAttempts: Math.max(0, Math.min(100000, Math.floor(next.totalAttempts))),
        totalScore: Math.max(0, Math.min(2000000, Math.floor(next.totalScore))),
        totalQuestions: Math.max(0, Math.min(2000000, Math.floor(next.totalQuestions))),
        streakDays: Math.max(0, Math.min(36500, Math.floor(next.streakDays))),
        lastQuizDateKey: (next.lastQuizDateKey || '').slice(0, 20),
        attempts: (next.attempts || []).slice(0, 90),
        savedQuestions: (next.savedQuestions || []).slice(0, 120),
      };
      setLearningProgress(clamped);
      saveLocalLearningProgress(clamped);
      if (user) {
        try {
          await setDoc(doc(db, 'learningProgress', user.uid), {
            userId: user.uid,
            ...clamped,
            updatedAt: serverTimestamp(),
          });
        } catch {
          // Keeps working cleanly from localStorage if network unavailable
        }
      }
    },
    [user]
  );

  const hasProAccess = Boolean(
    isAdmin ||
      (subscription?.status === 'active' &&
        new Date(subscription.expiresAt).getTime() > Date.now())
  );
  const todayQuizDone = learningProgress.lastQuizDateKey === getTodayDhakaKey();

  // Load private editable user profile (cached locally for instant paint)
  useEffect(() => {
    if (!user) {
      setUserProfile(null);
      return;
    }
    const cacheKey = `reh_profile_${user.uid}`;
    try {
      const cached = localStorage.getItem(cacheKey);
      if (cached) {
        setUserProfile(JSON.parse(cached) as UserProfileData);
      } else {
        setUserProfile(null);
      }
    } catch {
      setUserProfile(null);
    }
    let active = true;
    getDoc(doc(db, 'userProfiles', user.uid))
      .then((snap) => {
        if (!active || !snap.exists()) return;
        const data = snap.data() as UserProfileData;
        setUserProfile(data);
        try {
          localStorage.setItem(cacheKey, JSON.stringify(data));
        } catch {
          // ignore
        }
      })
      .catch(() => {
        // ignore if rules or network unavailable
      });
    return () => {
      active = false;
    };
  }, [user, authRevision]);

  // Global copy/paste lock for regular users (allowed ONLY inside text fields/inputs)
  useEffect(() => {
    const body = document.body;
    body.dataset.copyLocked = isAdmin ? 'false' : 'true';
    body.dataset.adminCopy = isAdmin ? 'true' : 'false';
    if (isAdmin) return;

    const isEditable = (target: EventTarget | null): boolean => {
      if (!(target instanceof Element)) return false;
      const tag = target.tagName.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return true;
      return Boolean(target.closest('input, textarea, select, [contenteditable="true"]'));
    };

    const blockIfNotEditable = (e: Event) => {
      if (!isEditable(e.target)) {
        e.preventDefault();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (isEditable(e.target)) return;
      const key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && (key === 'c' || key === 'x' || key === 'a' || key === 's' || key === 'u')) {
        e.preventDefault();
      }
    };

    document.addEventListener('copy', blockIfNotEditable, true);
    document.addEventListener('cut', blockIfNotEditable, true);
    document.addEventListener('paste', blockIfNotEditable, true);
    document.addEventListener('contextmenu', blockIfNotEditable, true);
    document.addEventListener('dragstart', blockIfNotEditable, true);
    document.addEventListener('selectstart', blockIfNotEditable, true);
    document.addEventListener('keydown', handleKeyDown, true);

    return () => {
      document.removeEventListener('copy', blockIfNotEditable, true);
      document.removeEventListener('cut', blockIfNotEditable, true);
      document.removeEventListener('paste', blockIfNotEditable, true);
      document.removeEventListener('contextmenu', blockIfNotEditable, true);
      document.removeEventListener('dragstart', blockIfNotEditable, true);
      document.removeEventListener('selectstart', blockIfNotEditable, true);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [isAdmin]);

  const isNewsMenuActive = siteSettings.showNewsMenu === true;

  // Measure mobile/WebView bottom navigation width to dynamically push overflow menus into "আরও"
  useEffect(() => {
    const el = mobileBottomNavRef.current;
    if (!el) return;
    const ITEM_MIN_WIDTH = 62;
    const TOTAL_ITEMS = isNewsMenuActive ? 10 : 9;

    const recalc = (width: number) => {
      if (width <= 0) return;
      if (width >= TOTAL_ITEMS * ITEM_MIN_WIDTH) {
        setMobileVisibleCount(TOTAL_ITEMS);
        return;
      }
      const reservedForMore = 58;
      const fit = Math.floor((width - reservedForMore) / ITEM_MIN_WIDTH);
      setMobileVisibleCount(Math.max(4, Math.min(TOTAL_ITEMS - 1, fit)));
    };

    recalc(el.getBoundingClientRect().width);
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) recalc(entry.contentRect.width);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [isNewsMenuActive]);

  // Auth listener + handle redirect sign-in completion on mobile browsers
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
    });
    getRedirectResult(auth)
      .then((res) => {
        if (res?.user) {
          showToast('সফলভাবে লগিন হয়েছে!');
        }
      })
      .catch((err: unknown) => {
        const code = (err as { code?: string } | null)?.code || '';
        if (code && code !== 'auth/no-current-user') {
          showToast('মোবাইল রিডাইরেক্ট লগইন সম্পন্ন হয়নি। ইমেইল ও পাসওয়ার্ড দিয়ে লগইন করুন।');
        }
      });
    return unsub;
  }, [showToast]);

  // Ref mirroring open UI layers so mobile hardware Back Button / popstate reads latest state
  const backStateRef = useRef({
    activeTab,
    hasOverlay: false,
    hasSelectedInst: false,
    closeTopOverlay: () => {},
  });
  const ensureGuardRef = useRef<() => void>(() => {});

  useEffect(() => {
    const closeTopOverlay = () => {
      if (showExitConfirm) {
        setShowExitConfirm(false);
        return;
      }
      if (showQuickFab) {
        setShowQuickFab(false);
        return;
      }
      if (showMoreMenu) {
        setShowMoreMenu(false);
        return;
      }
      if (showAuthModal) {
        setShowAuthModal(false);
        return;
      }
      if (showApkLoginNotice) {
        setShowApkLoginNotice(false);
        return;
      }
      if (showDailyQuizModal) {
        setShowDailyQuizModal(false);
        return;
      }
      if (activeOffer) {
        setActiveOffer(null);
        return;
      }
      if (showSupportChat) {
        setShowSupportChat(false);
        return;
      }
      if (showAdminPanel) {
        setShowAdminPanel(false);
        return;
      }
      if (showPaymentModal) {
        setShowPaymentModal(false);
        return;
      }
      if (showProfileModal) {
        setShowProfileModal(false);
        return;
      }
      if (doctorFormState.open) {
        setDoctorFormState({ open: false, mode: 'create', target: null });
        return;
      }
      if (instFormState.open) {
        setInstFormState({ open: false, mode: 'create', target: null });
        return;
      }
      if (showDirectoryCompare && activeTab === 'directory') {
        setShowDirectoryCompare(false);
        return;
      }
      if (selectedInstitution) {
        setSelectedInstitution(null);
        pendingModalBackRef.current = false;
        return;
      }
    };
    const hasOverlay = Boolean(
      showExitConfirm ||
        showQuickFab ||
        showMoreMenu ||
        showAuthModal ||
        showApkLoginNotice ||
        showDailyQuizModal ||
        activeOffer ||
        showSupportChat ||
        showAdminPanel ||
        showPaymentModal ||
        showProfileModal ||
        doctorFormState.open ||
        instFormState.open ||
        (showDirectoryCompare && activeTab === 'directory')
    );
    backStateRef.current = {
      activeTab,
      hasOverlay,
      hasSelectedInst: Boolean(selectedInstitution),
      closeTopOverlay,
    };
  }, [
    activeTab,
    activeOffer,
    selectedInstitution,
    doctorFormState.open,
    instFormState.open,
    showDirectoryCompare,
    showAdminPanel,
    showPaymentModal,
    showProfileModal,
    showSupportChat,
    showDailyQuizModal,
    showQuickFab,
    showMoreMenu,
    showAuthModal,
    showApkLoginNotice,
    showExitConfirm,
  ]);

  // Mobile Back Button + Browser History Step-by-Step Navigation (Back & Forward) & Exit Guard
  useEffect(() => {
    if (typeof window === 'undefined') return;
    allowRealExitRef.current = false;
    let disposed = false;

    const writeState = (state: RehHistoryState, replace = false) => {
      try {
        const nextUrl = buildTabUrl(state.rehTab);
        if (replace) {
          window.history.replaceState(state, '', nextUrl);
        } else {
          window.history.pushState(state, '', nextUrl);
        }
        historyIndexRef.current = state.rehIndex;
      } catch {
        // ignore history errors
      }
    };

    const ensureGuardArmed = () => {
      try {
        const st = readRehHistoryState(window.history.state);
        const urlTab = getInitialTabFromUrl();
        if (!st) {
          // Fresh entry: anchor Home root at index 0, then push active tab or guard at index 1
          writeState({ rehRole: 'root', rehTab: 'directory', rehIndex: 0, rehExitGuard: false }, true);
          writeState(
            {
              rehRole: urlTab === 'directory' ? 'guard' : 'tab',
              rehTab: urlTab,
              rehIndex: 1,
              rehExitGuard: true,
            },
            false
          );
          return;
        }
        // Browser refresh while a modal state was on top: replace with clean tab/guard state
        if (st.rehRole === 'modal' && !backStateRef.current.hasSelectedInst) {
          writeState(
            {
              rehRole: urlTab === 'directory' ? 'guard' : 'tab',
              rehTab: urlTab,
              rehIndex: Math.max(1, st.rehIndex),
              rehExitGuard: true,
            },
            true
          );
          return;
        }
        if (st.rehRole === 'root') {
          writeState(
            {
              rehRole: activeTabRef.current === 'directory' ? 'guard' : 'tab',
              rehTab: activeTabRef.current,
              rehIndex: 1,
              rehExitGuard: true,
            },
            false
          );
          return;
        }
        historyIndexRef.current = st.rehIndex;
      } catch {
        // ignore history errors
      }
    };
    ensureGuardRef.current = ensureGuardArmed;

    // Initialize or re-sync History Stack on mount / browser refresh / direct internal URL
    ensureGuardArmed();

    // Only push a gesture-backed guard if currently sitting directly on root (no duplicate entries)
    const onFirstGesture = () => {
      if (disposed) return;
      try {
        const st = readRehHistoryState(window.history.state);
        if (!st || st.rehRole === 'root') {
          ensureGuardArmed();
        }
      } catch {
        // ignore
      }
      window.removeEventListener('pointerdown', onFirstGesture, true);
      window.removeEventListener('touchstart', onFirstGesture, true);
      window.removeEventListener('keydown', onFirstGesture, true);
    };
    window.addEventListener('pointerdown', onFirstGesture, true);
    window.addEventListener('touchstart', onFirstGesture, true);
    window.addEventListener('keydown', onFirstGesture, true);

    const onPopState = (ev: PopStateEvent) => {
      if (allowRealExitRef.current) return;

      const incoming = readRehHistoryState(ev.state);
      const prevIndex = historyIndexRef.current;

      // Ignore the synthetic popstate triggered when user clicks X on Institution Detail Modal
      if (ignoreNextPopRef.current) {
        ignoreNextPopRef.current = false;
        if (incoming) {
          historyIndexRef.current = incoming.rehIndex;
          if (incoming.rehTab !== activeTabRef.current) {
            activeTabRef.current = incoming.rehTab;
            setActiveTabState(incoming.rehTab);
          }
        }
        return;
      }

      const ui = backStateRef.current;

      // 1. FORWARD navigation (strictly higher monotonic index)
      if (incoming && incoming.rehIndex > prevIndex) {
        historyIndexRef.current = incoming.rehIndex;
        if (incoming.rehTab !== activeTabRef.current) {
          activeTabRef.current = incoming.rehTab;
          setActiveTabState(incoming.rehTab);
        }
        if (incoming.rehRole === 'modal' && incoming.rehInstId) {
          const found = allManagedInstitutionsRef.current.find((i) => i.id === incoming.rehInstId);
          if (found) {
            setSelectedInstitution(found);
            pendingModalBackRef.current = true;
          }
        } else if (ui.hasSelectedInst) {
          setSelectedInstitution(null);
          pendingModalBackRef.current = false;
        }
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      // 2. If a non-history overlay (menu, form, admin panel, exit dialog, etc.) is open, close it first
      if (ui.hasOverlay) {
        ui.closeTopOverlay();
        const stayTab = activeTabRef.current;
        const stayIndex = Math.max(1, prevIndex);
        writeState(
          {
            rehRole: stayTab === 'directory' ? 'guard' : 'tab',
            rehTab: stayTab,
            rehIndex: stayIndex,
            rehExitGuard: true,
          },
          false
        );
        return;
      }

      // 3. BACK out of Institution Detail Modal
      if (ui.hasSelectedInst && incoming?.rehRole !== 'modal') {
        setSelectedInstitution(null);
        pendingModalBackRef.current = false;
        if (incoming && incoming.rehRole !== 'root') {
          historyIndexRef.current = incoming.rehIndex;
          if (incoming.rehTab !== activeTabRef.current) {
            activeTabRef.current = incoming.rehTab;
            setActiveTabState(incoming.rehTab);
          }
          return;
        }
        // Re-arm guard if modal popped all the way to root
        const stayTab = activeTabRef.current;
        writeState(
          {
            rehRole: stayTab === 'directory' ? 'guard' : 'tab',
            rehTab: stayTab,
            rehIndex: 1,
            rehExitGuard: true,
          },
          false
        );
        return;
      }

      // 4. BACK to a previous internal tab (exact History order)
      if (incoming && incoming.rehRole === 'tab') {
        historyIndexRef.current = incoming.rehIndex;
        if (incoming.rehTab !== activeTabRef.current) {
          activeTabRef.current = incoming.rehTab;
          setActiveTabState(incoming.rehTab);
        }
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      // 5. BACK landed on the Home guard entry from a non-home tab
      if (incoming && incoming.rehRole === 'guard') {
        historyIndexRef.current = incoming.rehIndex;
        if (activeTabRef.current !== incoming.rehTab) {
          activeTabRef.current = incoming.rehTab;
          setActiveTabState(incoming.rehTab);
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
        // Already on Home guard -> show Exit Confirmation Modal and keep guard armed
        setShowExitConfirm(true);
        writeState({ rehRole: 'guard', rehTab: 'directory', rehIndex: 1, rehExitGuard: true }, false);
        return;
      }

      // 6. BACK landed on root (index 0) or external/null state
      if (activeTabRef.current !== 'directory') {
        activeTabRef.current = 'directory';
        setActiveTabState('directory');
        writeState({ rehRole: 'guard', rehTab: 'directory', rehIndex: 1, rehExitGuard: true }, false);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      // 7. Home page exit attempt: NEVER exit directly — show confirmation dialog and keep guard armed
      setShowExitConfirm(true);
      writeState({ rehRole: 'guard', rehTab: 'directory', rehIndex: 1, rehExitGuard: true }, false);
    };
    window.addEventListener('popstate', onPopState);

    // Unified native Back handler for Capacitor Android APK & Cordova / WebView
    const handleNativeBack = () => {
      const now = Date.now();
      if (now - lastBackPressRef.current < 160) return;
      lastBackPressRef.current = now;

      const ui = backStateRef.current;
      if (ui.hasOverlay) {
        ui.closeTopOverlay();
        return;
      }
      if (ui.hasSelectedInst) {
        if (pendingModalBackRef.current) {
          window.history.back();
        } else {
          setSelectedInstitution(null);
        }
        return;
      }
      if (historyIndexRef.current > 1) {
        window.history.back();
        return;
      }
      if (activeTabRef.current !== 'directory') {
        activeTabRef.current = 'directory';
        setActiveTabState('directory');
        writeState({ rehRole: 'guard', rehTab: 'directory', rehIndex: 1, rehExitGuard: true }, true);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      setShowExitConfirm(true);
    };

    const onWebViewBack = (ev: Event) => {
      ev.preventDefault?.();
      handleNativeBack();
    };
    document.addEventListener('backbutton', onWebViewBack);

    // Capacitor Android native hardware backButton listener (with retry for cold APK boot timing)
    type CapWindow = Window & {
      Capacitor?: {
        Plugins?: {
          App?: {
            addListener?: (
              eventName: string,
              cb: () => void
            ) => Promise<{ remove: () => void }> | { remove: () => void };
          };
        };
        registerPlugin?: (name: string) => {
          addListener?: (
            eventName: string,
            cb: () => void
          ) => Promise<{ remove: () => void }> | { remove: () => void };
        };
      };
    };

    let capRemove: (() => void) | null = null;
    let capAttached = false;
    let capRetryTimer: number | null = null;
    let capRetryCount = 0;

    const tryAttachCapacitorBack = () => {
      if (disposed || capAttached) return true;
      const cap = (window as CapWindow).Capacitor;
      const capApp =
        cap?.Plugins?.App || (typeof cap?.registerPlugin === 'function' ? cap.registerPlugin('App') : undefined);
      if (!capApp || typeof capApp.addListener !== 'function') return false;
      capAttached = true;
      try {
        Promise.resolve(capApp.addListener('backButton', handleNativeBack))
          .then((handle) => {
            if (disposed) {
              handle?.remove?.();
            } else {
              capRemove = () => handle?.remove?.();
            }
          })
          .catch(() => {
            capAttached = false;
          });
      } catch {
        capAttached = false;
        return false;
      }
      return true;
    };

    if (!tryAttachCapacitorBack()) {
      capRetryTimer = window.setInterval(() => {
        capRetryCount += 1;
        if (tryAttachCapacitorBack() || capRetryCount >= 32) {
          if (capRetryTimer !== null) {
            window.clearInterval(capRetryTimer);
            capRetryTimer = null;
          }
        }
      }, 250);
    }

    return () => {
      disposed = true;
      if (capRetryTimer !== null) window.clearInterval(capRetryTimer);
      window.removeEventListener('pointerdown', onFirstGesture, true);
      window.removeEventListener('touchstart', onFirstGesture, true);
      window.removeEventListener('keydown', onFirstGesture, true);
      window.removeEventListener('popstate', onPopState);
      document.removeEventListener('backbutton', onWebViewBack);
      capRemove?.();
    };
  }, []);

  // Initial public catalog fetch (read-only accessible without login!)
  useEffect(() => {
    let active = true;
    async function loadPublicCatalog() {
      if (!initialCache) {
        setLoadingCatalog(true);
      }
      try {
        const [
          instSnap,
          revSnap,
          noteSnap,
          newsSnap,
          offersSnap,
          paySettingsSnap,
          siteSettingsSnap,
          sampleOverridesSnap,
          admissionsSnap,
          newsConfigSnap,
          promotionsSnap,
          doctorsSnap,
        ] = await Promise.all([
          getDocs(query(collection(db, 'institutions'), orderBy(documentId()), limit(INST_SERVER_PAGE_SIZE))),
          getDocs(query(collection(db, 'reviews'), limit(200))),
          getDocs(query(collection(db, 'notes'), limit(80))),
          getDocs(query(collection(db, 'news'), limit(50))),
          getDocs(query(collection(db, 'offers'), limit(60))).catch(() => null),
          getDoc(doc(db, 'settings', 'payment')).catch(() => null),
          getDoc(doc(db, 'settings', 'site')).catch(() => null),
          getDoc(doc(db, 'settings', 'sampleOverrides')).catch(() => null),
          getDocs(query(collection(db, 'admissions'), limit(150))).catch(() => null),
          getDoc(doc(db, 'settings', 'newsConfig')).catch(() => null),
          getDocs(query(collection(db, 'promotions'), limit(50))).catch(() => null),
          getDocs(query(collection(db, 'doctors'), limit(120))).catch(() => null),
        ]);

        if (!active) return;
        const nextInst = instSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Institution, 'id'>),
        }));
        lastInstDocRef.current =
          instSnap.docs.length > 0 ? instSnap.docs[instSnap.docs.length - 1] : null;
        setHasMoreRemoteInstitutions(instSnap.docs.length === INST_SERVER_PAGE_SIZE);
        const nextRev = revSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Review, 'id'>),
        }));
        const nextNotes = noteSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<StudyNote, 'id'>),
        }));
        const nextNews = newsSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<NewsArticle, 'id'>),
        }));
        const nextPaySettings: PaymentSettings =
          paySettingsSnap && paySettingsSnap.exists()
            ? {
                ...DEFAULT_PAYMENT_SETTINGS,
                ...(paySettingsSnap.data() as Partial<PaymentSettings>),
              }
            : DEFAULT_PAYMENT_SETTINGS;
        const rawSiteSettings =
          siteSettingsSnap && siteSettingsSnap.exists()
            ? (siteSettingsSnap.data() as Partial<SiteSettings>)
            : null;
        if (
          !rawSiteSettings?.supportEmail ||
          rawSiteSettings.supportEmail.trim().toLowerCase() === ADMIN_EMAIL.toLowerCase() ||
          !rawSiteSettings?.supportPhone ||
          rawSiteSettings.supportPhone.replace(/[^\d]/g, '') === '01700000000' ||
          !rawSiteSettings?.supportWhatsapp ||
          rawSiteSettings.supportWhatsapp.replace(/[^\d]/g, '') === '01700000000' ||
          !rawSiteSettings?.officeAddress ||
          rawSiteSettings.officeAddress.trim() === 'সাহেব বাজার, বোয়ালিয়া, রাজশাহী-৬১০০, বাংলাদেশ' ||
          !rawSiteSettings?.heroTitle ||
          rawSiteSettings.heroTitle.trim() === 'সেরা কোচিং, শিক্ষক, স্কুল ও কলেজ খুঁজুন মুহূর্তেই' ||
          !rawSiteSettings?.heroSubtitle ||
          rawSiteSettings.heroSubtitle.trim() === LEGACY_DEFAULT_HERO_SUBTITLE
        ) {
          needsLegacyEmailHealRef.current = true;
        }
        const nextSiteSettings: SiteSettings = rawSiteSettings
          ? normalizeSiteSettings(rawSiteSettings)
          : DEFAULT_SITE_SETTINGS;
        const nextSampleOverrides: SampleOverrides =
          sampleOverridesSnap && sampleOverridesSnap.exists()
            ? normalizeSampleOverrides(sampleOverridesSnap.data())
            : EMPTY_SAMPLE_OVERRIDES;

        const nextOffers: OfferItem[] = offersSnap
          ? offersSnap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<OfferItem, 'id'>),
            }))
          : [];
        const nextPromotions: PromotionItem[] = promotionsSnap
          ? promotionsSnap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<PromotionItem, 'id'>),
            }))
          : [];
        const nextDoctors: DoctorProfile[] = doctorsSnap
          ? doctorsSnap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<DoctorProfile, 'id'>),
            }))
          : [];
        setRemoteInstitutions(nextInst);
        setRemoteReviews(nextRev);
        setRemoteNotes(nextNotes);
        setRemoteNews(nextNews);
        setRemoteOffers(nextOffers);
        setPromotions(nextPromotions);
        setRemoteDoctors(nextDoctors);
        setPaymentSettings(nextPaySettings);
        setSiteSettings(nextSiteSettings);
        setSampleOverrides(nextSampleOverrides);
        if (newsConfigSnap && newsConfigSnap.exists()) {
          const nc = newsConfigSnap.data() as Partial<NewsConfig>;
          setNewsConfig({
            autoCollectEnabled: Boolean(nc.autoCollectEnabled),
            intervalHours: nc.intervalHours === 6 || nc.intervalHours === 24 ? nc.intervalHours : 12,
            requireApproval: true,
            lastCollectedAt: typeof nc.lastCollectedAt === 'string' ? nc.lastCollectedAt : '',
            lastCollectedCount: typeof nc.lastCollectedCount === 'number' ? nc.lastCollectedCount : 0,
          });
        }
        try {
          localStorage.setItem(LOCAL_KEYS.sampleOverrides, JSON.stringify(nextSampleOverrides));
        } catch {
          // ignore
        }

        const nextAdmissionOverrides: Record<string, AdmissionOverrideDoc> = {};
        if (admissionsSnap) {
          for (const d of admissionsSnap.docs) {
            const data = d.data() as Omit<AdmissionOverrideDoc, 'id'>;
            nextAdmissionOverrides[d.id] = { id: d.id, ...data };
          }
        }
        setAdmissionOverrides(nextAdmissionOverrides);
        try {
          localStorage.setItem(LOCAL_KEYS.admissionOverrides, JSON.stringify(nextAdmissionOverrides));
        } catch {
          // ignore
        }

        writeCatalogCache({
          institutions: nextInst,
          reviews: nextRev,
          notes: nextNotes,
          news: nextNews,
          paymentSettings: nextPaySettings,
          siteSettings: nextSiteSettings,
          sampleOverrides: nextSampleOverrides,
          admissionOverrides: nextAdmissionOverrides,
        });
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
  }, [initialCache]);

  // One-time silent migration: set public footer contact email in Firestore /settings/site to hmjewelbd@gmail.com
  useEffect(() => {
    if (!isAdmin || !needsLegacyEmailHealRef.current || legacyEmailHealedRef.current) return;
    legacyEmailHealedRef.current = true;
    const healed = normalizeSiteSettings(siteSettings);
    void setDoc(
      doc(db, 'settings', 'site'),
      { ...healed, supportEmail: FOOTER_SUPPORT_EMAIL, updatedAt: serverTimestamp() },
      { merge: true }
    ).catch(() => {
      // ignore if rules/network temporarily unavailable
    });
  }, [isAdmin, siteSettings]);

  // Fetch the next Firestore page of institutions for unlimited scrolling
  const fetchMoreRemoteInstitutions = useCallback(async () => {
    if (!hasMoreRemoteInstitutions || !lastInstDocRef.current || loadingMoreRef.current) {
      return;
    }
    loadingMoreRef.current = true;
    setLoadingMoreInstitutions(true);
    try {
      const nextSnap = await getDocs(
        query(
          collection(db, 'institutions'),
          orderBy(documentId()),
          startAfter(lastInstDocRef.current),
          limit(INST_SERVER_PAGE_SIZE)
        )
      );
      if (nextSnap.docs.length > 0) {
        lastInstDocRef.current = nextSnap.docs[nextSnap.docs.length - 1];
        const batch = nextSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Institution, 'id'>),
        }));
        setRemoteInstitutions((prev) => {
          const seen = new Set(prev.map((item) => item.id));
          const unique = batch.filter((item) => !seen.has(item.id));
          return unique.length > 0 ? [...prev, ...unique] : prev;
        });
      }
      setHasMoreRemoteInstitutions(nextSnap.docs.length === INST_SERVER_PAGE_SIZE);
    } catch (err) {
      console.error('Load more institutions error:', err);
    } finally {
      loadingMoreRef.current = false;
      setLoadingMoreInstitutions(false);
    }
  }, [hasMoreRemoteInstitutions]);

  // Load private saved papers, edit requests, payments, doctor edit requests, and subscription
  useEffect(() => {
    if (!authReady || !user) {
      setRemotePapers([]);
      setEditRequests([]);
      setDoctorEditRequests([]);
      setPayments([]);
      setSubscription(null);
      return;
    }
    let active = true;
    async function loadUserScopedData() {
      if (!user) return;
      try {
        const paperQ = query(collection(db, 'savedPapers'), where('ownerId', '==', user.uid), limit(40));
        const editQ = isAdmin
          ? query(collection(db, 'editRequests'), limit(100))
          : query(collection(db, 'editRequests'), where('requesterId', '==', user.uid), limit(50));
        const payQ = isAdmin
          ? query(collection(db, 'payments'), limit(100))
          : query(collection(db, 'payments'), where('userId', '==', user.uid), limit(50));
        const docEditQ = isAdmin
          ? query(collection(db, 'doctorEditRequests'), limit(100))
          : query(collection(db, 'doctorEditRequests'), where('requesterId', '==', user.uid), limit(50));

        const [paperSnap, editSnap, paySnap, subSnap, docEditSnap] = await Promise.all([
          getDocs(paperQ),
          getDocs(editQ),
          getDocs(payQ),
          getDoc(doc(db, 'subscriptions', user.uid)).catch(() => null),
          getDocs(docEditQ).catch(() => null),
        ]);

        if (!active) return;
        setRemotePapers(
          paperSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<QuestionPaper, 'id'>) }))
        );
        setEditRequests(
          editSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<EditRequest, 'id'>) }))
        );
        setPayments(
          paySnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PaymentRequest, 'id'>) }))
        );
        if (docEditSnap) {
          setDoctorEditRequests(
            docEditSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DoctorEditRequest, 'id'>) }))
          );
        }
        if (subSnap && subSnap.exists()) {
          setSubscription(subSnap.data() as UserSubscription);
        } else {
          setSubscription(null);
        }
      } catch (err) {
        console.error('User data load error:', err);
      }
    }
    void loadUserScopedData();
    return () => {
      active = false;
    };
  }, [authReady, user, isAdmin]);

  // Real-time Online Class-wise Live Exam config listener (public read, sorted newest first)
  const [allExams, setAllExams] = useState<LiveExamConfig[]>([]);
  const migratedExamTitlesRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, 'liveExams'),
      (snap) => {
        const list = snap.docs
          .map((d) => {
            const raw = d.data() as Omit<LiveExamConfig, 'id'>;
            const rawTitle = String(raw.title || '');
            const fixedTitle = normalizeExamTitle(rawTitle);
            if (
              isAdmin &&
              user &&
              rawTitle &&
              fixedTitle !== rawTitle &&
              !migratedExamTitlesRef.current.has(d.id)
            ) {
              migratedExamTitlesRef.current.add(d.id);
              void updateDoc(doc(db, 'liveExams', d.id), {
                title: fixedTitle.slice(0, 180),
                updatedBy: user.uid,
                updatedAt: serverTimestamp(),
              }).catch(() => {
                // Non-blocking legacy title migration
              });
            }
            return { id: d.id, ...raw, title: fixedTitle };
          })
          .sort(
            (a, b) =>
              (b.startAtMs || 0) - (a.startAtMs || 0) ||
              String(b.examDate || '').localeCompare(String(a.examDate || ''))
          );
        setAllExams(list);
        const visible = list.filter((e) => !e.isHidden);
        const current =
          visible.find((e) => e.isEnabled) ||
          visible[0] ||
          list.find((e) => e.id === 'current') ||
          list[0] ||
          null;
        setLiveExamConfig(current);
      },
      () => {
        // Ignore if not yet created
      }
    );
    return () => unsub();
  }, [isAdmin, user]);

  async function handleToggleHideExam(examId: string, nextHidden: boolean) {
    if (!isAdmin || !user) return;
    try {
      await updateDoc(doc(db, 'liveExams', examId), {
        isHidden: nextHidden,
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
      setAllExams((prev) => prev.map((e) => (e.id === examId ? { ...e, isHidden: nextHidden } : e)));
      showToast(
        nextHidden
          ? 'পরীক্ষা ও এর ফলাফল সাধারণ ইউজারদের কাছ থেকে হাইড করা হয়েছে।'
          : 'পরীক্ষা ও এর ফলাফল আবার সবার জন্য দৃশ্যমান করা হয়েছে।'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `liveExams/${examId}`);
    }
  }

  async function handleDeleteExam(examId: string) {
    if (!isAdmin) return;
    try {
      // Remove child publicResults
      const resultsSnap = await getDocs(collection(db, 'liveExams', examId, 'publicResults'));
      for (let i = 0; i < resultsSnap.docs.length; i += 400) {
        const batch = writeBatch(db);
        for (const d of resultsSnap.docs.slice(i, i + 400)) {
          batch.delete(d.ref);
        }
        await batch.commit();
      }
      // Remove related student submissions (PII cleanup)
      const subsSnap = await getDocs(
        query(collection(db, 'liveExamSubmissions'), where('examId', '==', examId), limit(400))
      );
      for (let i = 0; i < subsSnap.docs.length; i += 400) {
        const batch = writeBatch(db);
        for (const d of subsSnap.docs.slice(i, i + 400)) {
          batch.delete(d.ref);
        }
        await batch.commit();
      }
      await deleteDoc(doc(db, 'liveExams', examId));
      setAllExams((prev) => prev.filter((e) => e.id !== examId));
      showToast('পরীক্ষা, ফলাফল ও পরীক্ষার্থীদের তথ্য স্থায়ীভাবে মুছে ফেলা হয়েছে।');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `liveExams/${examId}`);
    }
  }

  // Real-time Help & Support Chat listener (strictly login-gated)
  useEffect(() => {
    if (!authReady || !user) {
      setSupportChats([]);
      return;
    }
    const chatQ = isAdmin
      ? query(collection(db, 'supportChats'), limit(100))
      : query(collection(db, 'supportChats'), where('userId', '==', user.uid), limit(1));

    const unsubscribe = onSnapshot(
      chatQ,
      (snap) => {
        setSupportChats(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<SupportChat, 'id'>),
          }))
        );
      },
      (err) => {
        console.error('Support chats listener error:', err);
      }
    );
    return () => unsubscribe();
  }, [authReady, user, isAdmin]);

  // All institutions (including pending/rejected for Admin & owner; applies Super Admin sample overrides)
  const visibleSampleInstitutions = useMemo(() => {
    const hidden = new Set(sampleOverrides.hiddenIds.institutions);
    return SAMPLE_INSTITUTIONS.filter((inst) => !hidden.has(inst.id))
      .slice(0, 20)
      .map((inst) => {
        const patch = sampleOverrides.edited.institutions[inst.id];
        return patch ? { ...inst, ...patch, id: inst.id, isSample: true } : inst;
      });
  }, [sampleOverrides.hiddenIds.institutions, sampleOverrides.edited.institutions]);

  const allManagedInstitutions = useMemo(
    () =>
      [...localInstitutions, ...remoteInstitutions, ...visibleSampleInstitutions].map((inst) => ({
        ...inst,
        viewCount: (instViews[inst.id] || 0) + (inst.viewCount || inst.views || 0),
        area: normalizeLocationSpelling(inst.area),
        address: normalizeLocationSpelling(inst.address),
      })),
    [localInstitutions, remoteInstitutions, visibleSampleInstitutions, instViews]
  );

  // Publicly visible institutions (ONLY approved + legacy records missing status)
  const institutions = useMemo(
    () =>
      allManagedInstitutions.filter((inst) => !inst.status || inst.status === 'approved'),
    [allManagedInstitutions]
  );

  useEffect(() => {
    allManagedInstitutionsRef.current = allManagedInstitutions;
  }, [allManagedInstitutions]);

  const myInstitutions = useMemo(() => {
    if (!user) return [];
    return allManagedInstitutions.filter((inst) => !inst.isSample && inst.ownerId === user.uid);
  }, [allManagedInstitutions, user]);

  const unreadSupportCount = useMemo(() => {
    if (!user) return 0;
    if (isAdmin) {
      return supportChats.reduce((sum, c) => sum + (c.unreadByAdmin || 0), 0);
    }
    const myThread = supportChats.find((c) => c.id === user.uid);
    return myThread?.unreadByUser || 0;
  }, [isAdmin, supportChats, user]);

  const allManagedDoctors = useMemo(() => {
    const byId = new Map<string, DoctorProfile>();
    for (const d of VERIFIED_RAJSHAHI_DOCTORS) byId.set(d.id, d);
    for (const d of remoteDoctors) byId.set(d.id, d);
    for (const d of localDoctors) byId.set(d.id, d);
    return Array.from(byId.values());
  }, [remoteDoctors, localDoctors]);

  const publicDoctors = useMemo(
    () => allManagedDoctors.filter((d) => !d.status || d.status === 'approved'),
    [allManagedDoctors]
  );

  const adminPendingCount = useMemo(() => {
    if (!isAdmin) return 0;
    const pInst = remoteInstitutions.filter((i) => i.status === 'pending').length;
    const pEdit = editRequests.filter((r) => r.status === 'pending').length;
    const pPay = payments.filter((p) => p.status === 'pending').length;
    const pDoc = remoteDoctors.filter((d) => d.status === 'pending').length;
    const pDocEdit = doctorEditRequests.filter((r) => r.status === 'pending').length;
    return pInst + pEdit + pPay + pDoc + pDocEdit + unreadSupportCount;
  }, [isAdmin, remoteInstitutions, editRequests, payments, remoteDoctors, doctorEditRequests, unreadSupportCount]);

  const allReviews = useMemo(
    () => [...localReviews, ...remoteReviews, ...SAMPLE_REVIEWS],
    [localReviews, remoteReviews]
  );
  const allNotes = useMemo(() => {
    const hidden = new Set(sampleOverrides.hiddenIds.notes);
    const activeSamples = SAMPLE_NOTES.filter((n) => !hidden.has(n.id))
      .slice(0, 20)
      .map((n) => {
        const patch = sampleOverrides.edited.notes[n.id];
        return patch ? { ...n, ...patch, id: n.id, isSample: true } : n;
      });
    return [...localNotes, ...remoteNotes, ...activeSamples];
  }, [localNotes, remoteNotes, sampleOverrides.hiddenIds.notes, sampleOverrides.edited.notes]);
  const allNews = useMemo(() => {
    const hidden = new Set(sampleOverrides.hiddenIds.news);
    const activeSamples = SAMPLE_NEWS.filter((a) => !hidden.has(a.id))
      .slice(0, 20)
      .map((a) => {
        const patch = sampleOverrides.edited.news[a.id];
        return patch ? { ...a, ...patch, id: a.id, isSample: true } : a;
      });
    return [...localNews, ...remoteNews, ...activeSamples];
  }, [localNews, remoteNews, sampleOverrides.hiddenIds.news, sampleOverrides.edited.news]);
  const allOffers = useMemo(() => {
    const hidden = new Set(sampleOverrides.hiddenIds.offers);
    const activeSamples = SAMPLE_OFFERS.filter((o) => !hidden.has(o.id))
      .slice(0, 20)
      .map((o) => {
        const patch = sampleOverrides.edited.offers[o.id];
        return patch ? { ...o, ...patch, id: o.id, isSample: true } : o;
      });
    return [...remoteOffers, ...activeSamples];
  }, [remoteOffers, sampleOverrides.hiddenIds.offers, sampleOverrides.edited.offers]);
  const savedPapers = useMemo(
    () => [...localPapers, ...remotePapers],
    [localPapers, remotePapers]
  );

  // Pre-normalized Universal Instant Search index covering the entire app
  const globalSearchIndex = useMemo(() => {
    const autoExams: LiveExamConfig[] = [];
    if (autoExamSchedule?.currentAutoExam) autoExams.push(autoExamSchedule.currentAutoExam);
    if (autoExamSchedule?.completedAutoExams?.length) {
      autoExams.push(...autoExamSchedule.completedAutoExams);
    }
    return buildGlobalSearchIndex({
      institutions: isAdmin ? allManagedInstitutions : institutions,
      doctors: isAdmin ? allManagedDoctors : publicDoctors,
      messListings: SAMPLE_MESS_LISTINGS,
      houseListings: SAMPLE_HOUSES,
      foodSpots: SAMPLE_FOOD_SPOTS,
      admissions: ADMISSION_CIRCULARS,
      offers: allOffers,
      news: allNews,
      notes: allNotes,
      papers: savedPapers,
      exams: [...allExams, ...autoExams],
      lostFoundPosts,
      bloodDonors,
      bookPosts,
      isAdmin,
    });
  }, [
    isAdmin,
    allManagedInstitutions,
    institutions,
    allManagedDoctors,
    publicDoctors,
    allOffers,
    allNews,
    allNotes,
    savedPapers,
    allExams,
    autoExamSchedule,
    lostFoundPosts,
    bloodDonors,
    bookPosts,
  ]);

  // Global keyboard shortcut: Ctrl+K / Cmd+K (or '/' outside inputs) opens instant search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowGlobalSearch((prev) => !prev);
        return;
      }
      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const target = e.target as HTMLElement | null;
        const tag = target?.tagName?.toLowerCase() || '';
        const isTyping =
          tag === 'input' ||
          tag === 'textarea' ||
          tag === 'select' ||
          Boolean(target?.isContentEditable);
        if (!isTyping) {
          e.preventDefault();
          setShowGlobalSearch(true);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleSelectGlobalSearchItem = useCallback(
    (item: GlobalSearchItem) => {
      setShowGlobalSearch(false);
      if (item.actionType === 'institution' && item.payload) {
        const inst = item.payload as Institution;
        setActiveTab('directory');
        handleSelectInstitution(inst);
        return;
      }
      if (item.actionType === 'offer' && item.payload) {
        setActiveTab('offers');
        setActiveOffer(item.payload as OfferItem);
        return;
      }
      if (item.actionType === 'exam') {
        setDailyQuizInitialTab('live_exam');
        setShowDailyQuizModal(true);
        return;
      }
      if (item.actionType === 'quiz') {
        setDailyQuizInitialTab('quiz');
        setShowDailyQuizModal(true);
        return;
      }
      if (item.targetTab) {
        setActiveTab(item.targetTab);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [handleSelectInstitution]
  );

  const reviewsByInst = useMemo(() => {
    const map: Record<string, Review[]> = {};
    for (const r of allReviews) {
      if (!map[r.institutionId]) map[r.institutionId] = [];
      map[r.institutionId].push(r);
    }
    return map;
  }, [allReviews]);

  const smartSearchOutput = useMemo(() => {
    const preFiltered = institutions.filter((inst) => {
      if (selectedCategory !== 'all' && inst.category !== selectedCategory) return false;
      if (selectedArea !== 'সকল এলাকা') {
        const needle = selectedArea.trim().toLowerCase();
        const hay = `${inst.area} ${inst.address}`.toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      if (selectedSubject !== 'সকল বিষয়') {
        const subKey = selectedSubject.toLowerCase().split('/')[0].trim();
        const combined = [...(inst.subjects || []), ...(inst.specialties || []), inst.description || '']
          .join(' ')
          .toLowerCase();
        if (!combined.includes(subKey)) return false;
      }
      if (selectedStudyType !== 'সকল ধরন') {
        const st = `${inst.studyType || ''} ${inst.hourlyNote || ''}`.toLowerCase();
        if (!st.includes(selectedStudyType.toLowerCase())) return false;
      }
      if (maxFee > 0) {
        const fee = inst.courseFee && inst.courseFee > 0 ? inst.courseFee : 0;
        if (fee === 0 || fee > maxFee) return false;
      }
      return true;
    });

    return runSmartSearch(preFiltered, deferredSearchQuery, reviewsByInst, sortBy);
  }, [
    institutions,
    selectedCategory,
    selectedArea,
    selectedSubject,
    selectedStudyType,
    maxFee,
    deferredSearchQuery,
    sortBy,
    reviewsByInst,
  ]);

  const filteredInstitutions = smartSearchOutput.results;

  // Reset progressive render batch when search, filter, or sort changes
  useEffect(() => {
    setVisibleCount(INST_DISPLAY_BATCH);
  }, [
    selectedCategory,
    selectedArea,
    selectedSubject,
    selectedStudyType,
    maxFee,
    deferredSearchQuery,
    sortBy,
  ]);

  // Automatic unlimited scrolling via IntersectionObserver
  useEffect(() => {
    if (activeTab !== 'directory') return;
    const node = loadMoreSentinelRef.current;
    if (!node) return;
    if (typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry || !entry.isIntersecting) return;
        if (visibleCount < filteredInstitutions.length) {
          setVisibleCount((prev) => prev + INST_DISPLAY_BATCH);
        } else if (hasMoreRemoteInstitutions) {
          void fetchMoreRemoteInstitutions();
        }
      },
      { rootMargin: '420px 0px' }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [
    activeTab,
    visibleCount,
    filteredInstitutions.length,
    hasMoreRemoteInstitutions,
    loadingMoreInstitutions,
    fetchMoreRemoteInstitutions,
  ]);

  // Auto-load next Firestore page when an active search returns zero matches in loaded pages
  useEffect(() => {
    if (
      activeTab === 'directory' &&
      searchQuery.trim().length >= 2 &&
      filteredInstitutions.length === 0 &&
      hasMoreRemoteInstitutions &&
      !loadingMoreInstitutions
    ) {
      void fetchMoreRemoteInstitutions();
    }
  }, [
    activeTab,
    searchQuery,
    filteredInstitutions.length,
    hasMoreRemoteInstitutions,
    loadingMoreInstitutions,
    fetchMoreRemoteInstitutions,
  ]);

  const comparedInstitutions = useMemo(
    () => institutions.filter((i) => compareIds.includes(i.id)),
    [institutions, compareIds]
  );

  const hostedWebAppUrl = (
    import.meta.env.VITE_WEB_APP_URL ||
    import.meta.env.VITE_API_BASE_URL ||
    'https://ais-pre-p3khqful72er6kvj55vyix-353509509517.asia-east1.run.app'
  ).replace(/\/+$/, '');

  // Auth helpers
  async function performLogin(forcePopup = false): Promise<boolean> {
    // Inside Android APK / embedded WebView, Google blocks embedded OAuth ("The requested action is invalid").
    if ((isNativeCapacitor() || isEmbeddedWebView()) && !forcePopup) {
      setShowApkLoginNotice(true);
      return false;
    }

    try {
      await signInWithPopup(auth, googleProvider);
      setShowApkLoginNotice(false);
      showToast('সফলভাবে লগিন হয়েছে!');
      return true;
    } catch (err: unknown) {
      console.error('Login error:', err);
      const code = (err as { code?: string })?.code || '';
      const msg = err instanceof Error ? err.message : '';
      // On mobile web browsers, seamlessly fallback to redirect sign-in when popups are blocked
      if (
        !isNativeCapacitor() &&
        !isEmbeddedWebView() &&
        (code === 'auth/popup-blocked' || code === 'auth/cancelled-popup-request')
      ) {
        try {
          await signInWithRedirect(auth, googleProvider);
          return false;
        } catch {
          showToast('পপআপ লগইন বন্ধ আছে। ইমেইল ও পাসওয়ার্ড দিয়ে লগইন করুন।');
          return false;
        }
      }
      if (
        code === 'auth/invalid-action' ||
        code === 'auth/unauthorized-domain' ||
        code === 'auth/operation-not-supported-in-this-environment' ||
        msg.includes('requested action is invalid') ||
        msg.includes('disallowed_useragent')
      ) {
        setShowApkLoginNotice(true);
      } else if (code === 'auth/network-request-failed') {
        showToast('ইন্টারনেট সংযোগ দুর্বল। নেটওয়ার্ক যাচাই করে আবার চেষ্টা করুন।');
      } else if (code === 'auth/web-storage-unsupported') {
        showToast('ব্রাউজারের কুকি/স্টোরেজ চালু করুন অথবা ইমেইল-পাসওয়ার্ড ব্যবহার করুন।');
      } else if (code === 'auth/internal-error') {
        showToast('লগইন সার্ভারে সাময়িক সমস্যা হয়েছে। ইমেইল ও পাসওয়ার্ড দিয়ে চেষ্টা করুন।');
      } else if (code === 'auth/popup-closed-by-user') {
        showToast('Google লগইন পপআপ বন্ধ হয়েছে। চাইলে ইমেইল ও পাসওয়ার্ড দিয়ে লগইন করুন।');
      } else {
        showToast('লগইন বাতিল হয়েছে।');
      }
      return false;
    }
  }

  function handleLogin() {
    setShowAuthModal(true);
  }

  async function saveSampleOverrides(next: SampleOverrides) {
    if (!isAdmin) return;
    const clean = normalizeSampleOverrides(next);
    setSampleOverrides(clean);
    try {
      localStorage.setItem(LOCAL_KEYS.sampleOverrides, JSON.stringify(clean));
    } catch {
      // ignore
    }
    try {
      await setDoc(doc(db, 'settings', 'sampleOverrides'), {
        hiddenIds: clean.hiddenIds,
        edited: clean.edited,
        updatedAt: serverTimestamp(),
      });
      showToast('নমুনা তথ্যের পরিবর্তন সবার অ্যাপে সংরক্ষিত হয়েছে!');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/sampleOverrides');
    }
  }

  async function hideSampleItem(category: SampleCategoryKey, id: string) {
    if (!isAdmin) return;
    const cur = sampleOverrides.hiddenIds[category];
    if (cur.includes(id)) return;
    await saveSampleOverrides({
      ...sampleOverrides,
      hiddenIds: {
        ...sampleOverrides.hiddenIds,
        [category]: [...cur, id],
      },
    });
  }

  async function editSampleItem<K extends SampleCategoryKey>(
    category: K,
    id: string,
    patch: SampleOverrides['edited'][K][string]
  ) {
    if (!isAdmin) return;
    const nextEdited = {
      ...sampleOverrides.edited,
      [category]: {
        ...sampleOverrides.edited[category],
        [id]: { ...(sampleOverrides.edited[category][id] || {}), ...patch },
      },
    };
    await saveSampleOverrides({
      ...sampleOverrides,
      edited: nextEdited,
    });
  }

  async function saveAdmissionOverride(
    id: string,
    payload: Omit<AdmissionOverrideDoc, 'id' | 'createdAt' | 'updatedAt'>
  ) {
    if (!isAdmin) return;
    const prev = admissionOverrides[id];
    const cleanDoc: AdmissionOverrideDoc = {
      id,
      ...payload,
      editedAtMs: Number.isFinite(payload.editedAtMs) ? Math.max(0, Math.round(payload.editedAtMs)) : 0,
    };
    const nextMap = { ...admissionOverrides, [id]: cleanDoc };
    setAdmissionOverrides(nextMap);
    try {
      localStorage.setItem(LOCAL_KEYS.admissionOverrides, JSON.stringify(nextMap));
    } catch {
      // ignore
    }
    const firestorePayload = {
      isCustom: Boolean(cleanDoc.isCustom),
      isHidden: Boolean(cleanDoc.isHidden),
      shortCode: cleanDoc.shortCode.slice(0, 16),
      name: cleanDoc.name.slice(0, 180),
      nameEn: (cleanDoc.nameEn || '').slice(0, 180),
      category: cleanDoc.category,
      session: (cleanDoc.session || '২০২৬–২৭').slice(0, 40),
      applyStart: (cleanDoc.applyStart || '').slice(0, 10),
      applyEnd: (cleanDoc.applyEnd || '').slice(0, 10),
      applyWindowLabel: cleanDoc.applyWindowLabel.slice(0, 140),
      examDate: (cleanDoc.examDate || '').slice(0, 10),
      examDateLabel: cleanDoc.examDateLabel.slice(0, 140),
      feeLabel: cleanDoc.feeLabel.slice(0, 120),
      officialUrl: cleanDoc.officialUrl.slice(0, 500),
      officialDomain: cleanDoc.officialDomain.slice(0, 140),
      applyUrl: (cleanDoc.applyUrl || '').slice(0, 500),
      applyDisabled: Boolean(cleanDoc.applyDisabled),
      portalNote: (cleanDoc.portalNote || '').slice(0, 500),
      admitCardNote: (cleanDoc.admitCardNote || '').slice(0, 220),
      highlights: (cleanDoc.highlights || []).map((h) => h.slice(0, 95)).slice(0, 8),
      isRajshahi: Boolean(cleanDoc.isRajshahi),
      accentColor: (cleanDoc.accentColor || '').slice(0, 80),
      editedAtMs: cleanDoc.editedAtMs,
    };
    const ref = doc(db, 'admissions', id);
    try {
      if (prev) {
        try {
          await updateDoc(ref, { ...firestorePayload, updatedAt: serverTimestamp() });
        } catch (updateErr) {
          const code = (updateErr as { code?: string })?.code;
          if (code === 'not-found') {
            await setDoc(ref, {
              ...firestorePayload,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } else {
            throw updateErr;
          }
        }
      } else {
        await setDoc(ref, {
          ...firestorePayload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      if (prev && prev.isHidden !== cleanDoc.isHidden && prev.editedAtMs === cleanDoc.editedAtMs) {
        showToast(
          cleanDoc.isHidden
            ? 'প্রতিষ্ঠানটি লুকানো হয়েছে — হাইড অবস্থাতেই অটো-আপডেট চালু থাকবে।'
            : 'প্রতিষ্ঠানটি সবার জন্য দৃশ্যমান করা হয়েছে!'
        );
      } else {
        showToast('ভর্তি তথ্য সংরক্ষিত হয়েছে! পরবর্তী অটো-আপডেটে নতুন তথ্য অ্যাপ্লাই হবে।');
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `admissions/${id}`);
      throw err;
    }
  }

  async function deleteAdmissionOverride(id: string) {
    if (!isAdmin) return;
    const prev = admissionOverrides[id];
    const nextMap = { ...admissionOverrides };
    delete nextMap[id];
    setAdmissionOverrides(nextMap);
    try {
      localStorage.setItem(LOCAL_KEYS.admissionOverrides, JSON.stringify(nextMap));
    } catch {
      // ignore
    }
    try {
      await deleteDoc(doc(db, 'admissions', id));
      showToast(
        prev?.isCustom
          ? 'কাস্টম ভর্তি প্রতিষ্ঠান মুছে ফেলা হয়েছে।'
          : 'এডিট রিসেট করে মূল ও অটো-আপডেট তথ্য ফিরিয়ে আনা হয়েছে।'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `admissions/${id}`);
      throw err;
    }
  }

  function buildDoctorPayload(data: NewDoctorInput) {
    const cleanMapUrl = normalizeHttpUrl(data.mapUrl);
    const cleanSourceUrl = normalizeHttpUrl(data.sourceUrl);
    const cleanPhoto = (data.photoUrl || '').trim();
    const safePhoto =
      cleanPhoto &&
      (/^https?:\/\//i.test(cleanPhoto) || /^data:image\/(jpeg|jpg|png|webp);base64,/i.test(cleanPhoto))
        ? cleanPhoto.slice(0, 180000)
        : '';

    const payload: Record<string, unknown> = {
      name: data.name.trim().slice(0, 160),
      degrees: data.degrees.trim().slice(0, 240),
      specialty: data.specialty.trim().slice(0, 140),
      specialtyCategory: data.specialtyCategory,
      workplace: data.workplace.trim().slice(0, 220),
      chamber: data.chamber.trim().slice(0, 220),
      location: data.location.trim().slice(0, 300),
      area: data.area.trim().slice(0, 100),
      visitingHours: data.visitingHours.trim().slice(0, 160),
      serialPhone: data.serialPhone.trim().slice(0, 80),
      gender: data.gender === 'female' ? 'female' : 'male',
    };
    if (data.nameEn?.trim()) payload.nameEn = data.nameEn.trim().slice(0, 160);
    if (data.experience?.trim()) payload.experience = data.experience.trim().slice(0, 220);
    if (data.roomNo?.trim()) payload.roomNo = data.roomNo.trim().slice(0, 80);
    if (data.visitingDays?.trim()) payload.visitingDays = data.visitingDays.trim().slice(0, 160);
    if (data.feeNew?.trim()) payload.feeNew = data.feeNew.trim().slice(0, 100);
    if (data.feeFollowup?.trim()) payload.feeFollowup = data.feeFollowup.trim().slice(0, 100);
    if (data.whatsapp?.trim()) payload.whatsapp = data.whatsapp.trim().slice(0, 40);
    if (cleanMapUrl) payload.mapUrl = cleanMapUrl.slice(0, 500);
    if (safePhoto) payload.photoUrl = safePhoto;
    if (data.sourceNote?.trim()) payload.sourceNote = data.sourceNote.trim().slice(0, 240);
    if (cleanSourceUrl) payload.sourceUrl = cleanSourceUrl.slice(0, 500);
    if (data.verifiedAt?.trim()) payload.verifiedAt = data.verifiedAt.trim().slice(0, 40);
    return payload;
  }

  async function handleDoctorFormSubmit(data: NewDoctorInput, requestNote?: string) {
    const clean = buildDoctorPayload(data);

    if (doctorFormState.mode === 'admin_edit' && doctorFormState.target) {
      if (!isAdmin || !user) return;
      const target = doctorFormState.target;
      if (target.id.startsWith('local-')) {
        setLocalDoctors((prev) => {
          const next = prev.map((d) =>
            d.id === target.id ? ({ ...d, ...clean } as DoctorProfile) : d
          );
          writeLocal(LOCAL_KEYS.doctors, next);
          return next;
        });
        showToast('ডাক্তারের তথ্য আপডেট হয়েছে!');
        return;
      }

      const ref = doc(db, 'doctors', target.id);
      try {
        const snap = await getDoc(ref);
        if (snap.exists()) {
          const existingData = snap.data() as Record<string, unknown>;
          const updatePayload = {
            ...clean,
            status: 'approved',
            ownerId:
              typeof existingData.ownerId === 'string' && /^[a-zA-Z0-9_-]+$/.test(existingData.ownerId)
                ? existingData.ownerId
                : user.uid,
            isInitialVerified: Boolean(target.isInitialVerified || existingData.isInitialVerified),
            createdAt: existingData.createdAt || serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await updateDoc(ref, updatePayload);
        } else {
          await setDoc(ref, {
            ...clean,
            status: 'approved',
            ownerId: user.uid,
            isInitialVerified: Boolean(target.isInitialVerified),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        const updatedDoc: DoctorProfile = {
          ...target,
          ...(clean as Partial<DoctorProfile>),
          id: target.id,
          status: 'approved',
          ownerId: target.ownerId || user.uid,
        };
        setRemoteDoctors((prev) => {
          const exists = prev.some((d) => d.id === target.id);
          return exists
            ? prev.map((d) => (d.id === target.id ? updatedDoc : d))
            : [updatedDoc, ...prev];
        });
        showToast('ডাক্তারের তথ্য সরাসরি আপডেট হয়েছে!');
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `doctors/${target.id}`);
        throw err;
      }
      return;
    }

    if (doctorFormState.mode === 'edit_request' && doctorFormState.target) {
      if (!user) {
        showToast('সংশোধনের প্রস্তাব পাঠাতে লগিন করুন।');
        return;
      }
      const target = doctorFormState.target;
      if (!isAdmin) {
        const gate = checkActionCooldown('doc_edit_req', 10_000);
        if (!gate.allowed) {
          showToast(`স্প্যাম সুরক্ষা: অনুগ্রহ করে ${toBengaliDigits(gate.waitSeconds)} সেকেন্ড অপেক্ষা করুন।`);
          return;
        }
      }
      const reqPayload = {
        doctorId: target.id.slice(0, 128),
        doctorName: target.name.slice(0, 160),
        requesterId: user.uid,
        requesterName: (user.displayName || 'ব্যবহারকারী').slice(0, 100),
        note: (requestNote || '').trim().slice(0, 600),
        changes: clean,
        status: 'pending' as const,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      try {
        const ref = await addDocWithTokenRetry('doctorEditRequests', reqPayload);
        setDoctorEditRequests((prev) => [
          {
            id: ref.id,
            doctorId: reqPayload.doctorId,
            doctorName: reqPayload.doctorName,
            requesterId: reqPayload.requesterId,
            requesterName: reqPayload.requesterName,
            note: reqPayload.note,
            changes: clean as Partial<DoctorProfile>,
            status: 'pending',
          },
          ...prev,
        ]);
        showToast('ডাক্তারের তথ্য সংশোধনের প্রস্তাব সুপার এডমিনের কাছে পাঠানো হয়েছে!');
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, 'doctorEditRequests');
        throw err;
      }
      return;
    }

    // Create new doctor profile
    if (!user) {
      const localDoc: DoctorProfile = {
        id: `local-${Date.now()}`,
        ...(clean as Omit<DoctorProfile, 'id'>),
        status: 'approved',
        ownerId: 'local-device',
      };
      setLocalDoctors((prev) => {
        const next = [localDoc, ...prev];
        writeLocal(LOCAL_KEYS.doctors, next);
        return next;
      });
      showToast(LOCAL_SAVED_TOAST);
      return;
    }

    if (!isAdmin) {
      const gate = checkActionCooldown('create_doc', 10_000);
      if (!gate.allowed) {
        showToast(`স্প্যাম সুরক্ষা: অনুগ্রহ করে ${toBengaliDigits(gate.waitSeconds)} সেকেন্ড অপেক্ষা করুন।`);
        return;
      }
    }
    const initialStatus = isAdmin ? 'approved' : 'pending';
    const payload = {
      ...clean,
      status: initialStatus,
      isInitialVerified: false,
      ownerId: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      const ref = await addDocWithTokenRetry('doctors', payload);
      const created: DoctorProfile = {
        id: ref.id,
        ...(clean as Omit<DoctorProfile, 'id'>),
        status: initialStatus,
        isInitialVerified: false,
        ownerId: user.uid,
      };
      setRemoteDoctors((prev) => [created, ...prev]);
      showToast(
        isAdmin
          ? 'নতুন বিশেষজ্ঞ ডাক্তার সরাসরি যুক্ত হয়েছে!'
          : 'ডাক্তারের তথ্য জমা হয়েছে! সুপার এডমিন অনুমোদনের পর প্রকাশ পাবে।'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'doctors');
      throw err;
    }
  }

  async function handleApproveDoctor(docItem: DoctorProfile) {
    if (!isAdmin) return;
    try {
      await updateDoc(doc(db, 'doctors', docItem.id), {
        status: 'approved',
        updatedAt: serverTimestamp(),
      });
      setRemoteDoctors((prev) =>
        prev.map((d) => (d.id === docItem.id ? { ...d, status: 'approved' } : d))
      );
      showToast(`“${docItem.name}” অনুমোদিত হয়েছে!`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `doctors/${docItem.id}`);
    }
  }

  async function handleRejectDoctor(docItem: DoctorProfile) {
    if (!isAdmin) return;
    try {
      await updateDoc(doc(db, 'doctors', docItem.id), {
        status: 'rejected',
        updatedAt: serverTimestamp(),
      });
      setRemoteDoctors((prev) =>
        prev.map((d) => (d.id === docItem.id ? { ...d, status: 'rejected' } : d))
      );
      showToast(`“${docItem.name}” প্রত্যাখ্যান করা হয়েছে।`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `doctors/${docItem.id}`);
    }
  }

  async function handleDeleteDoctor(id: string) {
    if (id.startsWith('local-')) {
      setLocalDoctors((prev) => {
        const next = prev.filter((d) => d.id !== id);
        writeLocal(LOCAL_KEYS.doctors, next);
        return next;
      });
      showToast('ডাক্তারের তথ্য মুছে ফেলা হয়েছে।');
      return;
    }
    if (!isAdmin || !user) return;
    const ref = doc(db, 'doctors', id);
    try {
      const snap = await getDoc(ref);
      if (snap.exists()) {
        const base = allManagedDoctors.find((d) => d.id === id);
        if (base?.isInitialVerified) {
          await updateDoc(ref, { status: 'hidden', updatedAt: serverTimestamp() });
          setRemoteDoctors((prev) =>
            prev.map((d) => (d.id === id ? { ...d, status: 'hidden' } : d))
          );
          showToast('ডাক্তার তালিকা থেকে লুকানো হয়েছে।');
          return;
        }
        await deleteDoc(ref);
        setRemoteDoctors((prev) => prev.filter((d) => d.id !== id));
        showToast('ডাক্তারের তথ্য স্থায়ীভাবে মুছে ফেলা হয়েছে।');
      } else {
        const base = VERIFIED_RAJSHAHI_DOCTORS.find((d) => d.id === id);
        if (base) {
          const clean = buildDoctorPayload({
            name: base.name,
            nameEn: base.nameEn,
            degrees: base.degrees,
            specialty: base.specialty,
            specialtyCategory: base.specialtyCategory,
            experience: base.experience,
            workplace: base.workplace,
            chamber: base.chamber,
            roomNo: base.roomNo,
            location: base.location,
            area: base.area,
            visitingHours: base.visitingHours,
            visitingDays: base.visitingDays,
            feeNew: base.feeNew,
            feeFollowup: base.feeFollowup,
            serialPhone: base.serialPhone,
            whatsapp: base.whatsapp,
            mapUrl: base.mapUrl,
            photoUrl: base.photoUrl,
            gender: base.gender,
            sourceNote: base.sourceNote,
            sourceUrl: base.sourceUrl,
            verifiedAt: base.verifiedAt,
          });
          await setDoc(ref, {
            ...clean,
            status: 'hidden',
            isInitialVerified: true,
            ownerId: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          setRemoteDoctors((prev) => [{ ...base, status: 'hidden' }, ...prev]);
          showToast('ডাক্তার তালিকা থেকে লুকানো হয়েছে।');
        }
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `doctors/${id}`);
    }
  }

  async function handleApproveDoctorEditRequest(req: DoctorEditRequest) {
    if (!isAdmin || !user) return;
    const docRef = doc(db, 'doctors', req.doctorId);
    try {
      const existingSnap = await getDoc(docRef);
      if (existingSnap.exists()) {
        await updateDoc(docRef, {
          ...req.changes,
          status: 'approved',
          updatedAt: serverTimestamp(),
        });
      } else {
        const base = VERIFIED_RAJSHAHI_DOCTORS.find((d) => d.id === req.doctorId);
        const merged = { ...(base || {}), ...req.changes } as NewDoctorInput;
        const clean = buildDoctorPayload(merged);
        await setDoc(docRef, {
          ...clean,
          status: 'approved',
          isInitialVerified: Boolean(base?.isInitialVerified),
          ownerId: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await updateDoc(doc(db, 'doctorEditRequests', req.id), {
        status: 'approved',
        updatedAt: serverTimestamp(),
      });
      setRemoteDoctors((prev) => {
        const found = prev.some((d) => d.id === req.doctorId);
        if (found) {
          return prev.map((d) =>
            d.id === req.doctorId ? { ...d, ...req.changes, status: 'approved' } : d
          );
        }
        const base = VERIFIED_RAJSHAHI_DOCTORS.find((d) => d.id === req.doctorId);
        return base ? [{ ...base, ...req.changes, status: 'approved' }, ...prev] : prev;
      });
      setDoctorEditRequests((prev) =>
        prev.map((r) => (r.id === req.id ? { ...r, status: 'approved' } : r))
      );
      showToast('ডাক্তার তথ্য সংশোধন অনুমোদিত ও আপডেট হয়েছে!');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `doctorEditRequests/${req.id}`);
    }
  }

  async function handleRejectDoctorEditRequest(req: DoctorEditRequest) {
    if (!isAdmin) return;
    try {
      await updateDoc(doc(db, 'doctorEditRequests', req.id), {
        status: 'rejected',
        updatedAt: serverTimestamp(),
      });
      setDoctorEditRequests((prev) =>
        prev.map((r) => (r.id === req.id ? { ...r, status: 'rejected' } : r))
      );
      showToast('সংশোধন আবেদন বাতিল করা হয়েছে।');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `doctorEditRequests/${req.id}`);
    }
  }

  async function handleSaveLiveExam(config: LiveExamConfig): Promise<LiveExamConfig> {
    if (!isAdmin || !user) return config;
    const rawId = (config.id || '').trim();
    const isCreatingNew = !rawId || rawId === 'new';
    const datePart = (config.examDate || 'exam').replace(/[^0-9]/g, '').slice(0, 8) || 'exam';
    const safeExamId = isCreatingNew
      ? `exam_${datePart}_${Date.now().toString(36)}`
      : rawId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120) || `exam_${datePart}_${Date.now().toString(36)}`;
    const examRef = doc(db, 'liveExams', safeExamId);
    try {
      const existingSnap = isCreatingNew ? null : await getDoc(examRef).catch(() => null);
      const existingCreatedAt = existingSnap?.exists()
        ? (existingSnap.data() as Record<string, unknown>).createdAt
        : undefined;
      const cleanQuestions: LiveExamQuestion[] = (config.questions || []).slice(0, 30).map((q, idx) => ({
        id: (q.id || `q-${idx + 1}`).slice(0, 60),
        question: (q.question || '').trim().slice(0, 500),
        options: [
          String(q.options?.[0] || '').trim().slice(0, 220),
          String(q.options?.[1] || '').trim().slice(0, 220),
          String(q.options?.[2] || '').trim().slice(0, 220),
          String(q.options?.[3] || '').trim().slice(0, 220),
        ] as [string, string, string, string],
        correctIndex:
          typeof q.correctIndex === 'number' && q.correctIndex >= 0 && q.correctIndex <= 3
            ? (q.correctIndex as 0 | 1 | 2 | 3)
            : 0,
        explanation: (q.explanation || '').trim().slice(0, 400),
      }));
      const difficulty: LiveExamConfig['difficulty'] =
        config.difficulty === 'easy' ||
        config.difficulty === 'medium' ||
        config.difficulty === 'hard' ||
        config.difficulty === 'very_hard'
          ? config.difficulty
          : 'very_hard';
      const medium: LiveExamConfig['medium'] = config.medium === 'en' ? 'en' : 'bn';
      const normalizedTitle = normalizeExamTitle(config.title).slice(0, 180);
      const payload: Record<string, unknown> = {
        title: normalizedTitle,
        classLevel: config.classLevel.trim().slice(0, 80),
        subject: config.subject.trim().slice(0, 100),
        medium,
        examDate: config.examDate.trim().slice(0, 20),
        startTime: config.startTime.trim().slice(0, 10),
        endTime: config.endTime.trim().slice(0, 10),
        resultTime: config.resultTime.trim().slice(0, 10),
        startAtMs: Math.max(0, Math.round(config.startAtMs)),
        endAtMs: Math.max(Math.round(config.startAtMs), Math.round(config.endAtMs)),
        resultAtMs: Math.max(Math.round(config.startAtMs), Math.round(config.resultAtMs)),
        resultAt: Timestamp.fromMillis(Math.max(0, Math.round(config.resultAtMs))),
        durationSec: Math.max(60, Math.min(7200, Math.round(config.durationSec || 300))),
        totalMarks: Math.max(1, Math.min(100, cleanQuestions.length || config.totalMarks || 20)),
        difficulty,
        isEnabled: Boolean(config.isEnabled),
        isHidden: Boolean(config.isHidden),
        resultPublished: Boolean(config.resultPublished),
        questionSource: config.questionSource === 'manual' ? 'manual' : 'online_ai',
        questions: cleanQuestions,
        updatedBy: user.uid,
        createdAt: existingCreatedAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (config.topic?.trim()) {
        payload.topic = config.topic.trim().slice(0, 160);
      }
      await setDoc(examRef, payload);
      const savedConfig: LiveExamConfig = {
        ...config,
        id: safeExamId,
        title: normalizedTitle,
        medium,
        difficulty,
        isHidden: Boolean(config.isHidden),
        questions: cleanQuestions,
        totalMarks: payload.totalMarks as number,
      };
      setLiveExamConfig(savedConfig);
      setAllExams((prev) => {
        const exists = prev.some((e) => e.id === safeExamId);
        const next = exists
          ? prev.map((e) => (e.id === safeExamId ? savedConfig : e))
          : [savedConfig, ...prev];
        return next.sort(
          (a, b) =>
            (b.startAtMs || 0) - (a.startAtMs || 0) ||
            String(b.examDate || '').localeCompare(String(a.examDate || ''))
        );
      });
      showToast(
        isCreatingNew
          ? 'নতুন পরীক্ষা স্বতন্ত্রভাবে সংরক্ষণ ও আর্কাইভে যুক্ত হয়েছে!'
          : 'পরীক্ষার তথ্য সফলভাবে আপডেট হয়েছে!'
      );
      return savedConfig;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `liveExams/${safeExamId}`);
      throw err;
    }
  }

  async function handleGenerateExamQuestions(input: {
    classLevel: string;
    subject: string;
    topic?: string;
    medium?: LiveExamConfig['medium'];
    difficulty?: LiveExamConfig['difficulty'];
  }): Promise<LiveExamQuestion[]> {
    if (!isAdmin || !user) {
      throw new Error('শুধুমাত্র সুপার এডমিন প্রশ্ন সংগ্রহ করতে পারবেন।');
    }
    const token = await user.getIdToken();
    const res = await fetch('/api/exam/generate-questions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(input),
    });
    const data = (await res.json().catch(() => null)) as
      | { questions?: LiveExamQuestion[]; error?: string }
      | null;
    if (!res.ok || !data?.questions?.length) {
      throw new Error(data?.error || 'অনলাইন থেকে প্রশ্ন তৈরি করা যায়নি।');
    }
    return data.questions;
  }

  async function handlePublishResultsNow(exam: LiveExamConfig) {
    if (!isAdmin || !user) return;
    const nowMs = Date.now() - 60_000;
    const nowTs = Timestamp.fromMillis(nowMs);
    const dhakaHm = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Dhaka',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date());

    try {
      const resultsSnap = await getDocs(collection(db, 'liveExams', exam.id, 'publicResults'));
      const docs = resultsSnap.docs;
      for (let i = 0; i < docs.length; i += 400) {
        const batch = writeBatch(db);
        for (const d of docs.slice(i, i + 400)) {
          batch.update(d.ref, { releaseAt: nowTs });
        }
        await batch.commit();
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `liveExams/${exam.id}/publicResults`);
    }

    await handleSaveLiveExam({
      ...exam,
      id: exam.id,
      resultPublished: true,
      resultAtMs: Math.max(exam.startAtMs || 0, nowMs),
      resultTime: dhakaHm,
    });
    showToast('ফলাফল সবার জন্য এখনই উন্মুক্ত করা হয়েছে!');
  }

  async function handleFetchExamSubmissions(examId: string): Promise<LiveExamSubmission[]> {
    if (!isAdmin) return [];
    try {
      const snap = await getDocs(
        query(collection(db, 'liveExamSubmissions'), where('examId', '==', examId), limit(300))
      );
      return snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<LiveExamSubmission, 'id'>) }))
        .sort((a, b) => b.score - a.score || a.durationSec - b.durationSec || a.submittedAtMs - b.submittedAtMs);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'liveExamSubmissions');
      return [];
    }
  }

  // --- Daily 10:00 PM Auto-Exam API Sync & Super Admin Controls ---
  const fetchAutoExamSchedule = useCallback(async () => {
    try {
      const res = await fetch('/api/exam/auto-schedule', { cache: 'no-store' });
      const data = (await res.json().catch(() => null)) as (AutoExamPublicPayload & { ok?: boolean }) | null;
      if (res.ok && data?.ok) {
        setAutoExamSchedule(data);
      }
    } catch {
      // silent retry on next poll
    }
  }, []);

  const fetchAutoExamAdmin = useCallback(async () => {
    if (!isAdmin || !user) return;
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/exam/auto-admin', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const data = (await res.json().catch(() => null)) as (AutoExamAdminOverview & { ok?: boolean }) | null;
      if (res.ok && data?.ok) {
        setAutoExamAdminOverview(data);
        // Optional opt-in browser notification during 30-min pre-exam window (only if user already granted permission)
        if (
          data.isPreExamNoticeWindow &&
          data.todayExam &&
          !data.todayExam.isCancelled &&
          typeof window !== 'undefined' &&
          'Notification' in window &&
          Notification.permission === 'granted' &&
          !notifiedAutoDatesRef.current.has(data.todayDateKey)
        ) {
          notifiedAutoDatesRef.current.add(data.todayDateKey);
          try {
            new Notification('দৈনিক অনলাইন মেধা যাচাই — ৩০ মিনিট পর শুরু!', {
              body: `শ্রেণি: ${data.todayExam.classLevel} · সময়: রাত ১০:০০। চাইলে এখনই পরিবর্তন বা বাতিল করুন।`,
            });
          } catch {
            // ignore notification errors in restricted iframes
          }
        }
      }
    } catch {
      // silent retry on next poll
    }
  }, [isAdmin, user]);

  useEffect(() => {
    void fetchAutoExamSchedule();
    const timer = window.setInterval(() => {
      void fetchAutoExamSchedule();
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [fetchAutoExamSchedule]);

  useEffect(() => {
    if (!isAdmin || !user) {
      setAutoExamAdminOverview(null);
      return;
    }
    void fetchAutoExamAdmin();
    const timer = window.setInterval(() => {
      void fetchAutoExamAdmin();
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [isAdmin, user, fetchAutoExamAdmin]);

  // Live 1-second ticker only when Super Admin 30-min pre-exam notice banner is active
  useEffect(() => {
    if (!isAdmin || !autoExamAdminOverview?.isPreExamNoticeWindow) return;
    setAutoNoticeClockMs(Date.now());
    const id = window.setInterval(() => setAutoNoticeClockMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [isAdmin, autoExamAdminOverview?.isPreExamNoticeWindow]);

  async function handleUpdateAutoSettings(patch: Partial<AutoExamSettings>) {
    if (!isAdmin || !user) return;
    const token = await user.getIdToken();
    const res = await fetch('/api/exam/auto-admin/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(patch),
    });
    const data = (await res.json().catch(() => null)) as (AutoExamAdminOverview & { ok?: boolean; error?: string }) | null;
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || 'অটো পরীক্ষার সেটিংস সংরক্ষণ করা যায়নি।');
    }
    setAutoExamAdminOverview(data);
    void fetchAutoExamSchedule();
    showToast('অটো পরীক্ষার সেটিংস আপডেট হয়েছে!');
  }

  async function handleOverrideAutoExam(payload: {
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
  }) {
    if (!isAdmin || !user) return;
    const token = await user.getIdToken();
    const res = await fetch('/api/exam/auto-admin/override', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    });
    const data = (await res.json().catch(() => null)) as (AutoExamAdminOverview & { ok?: boolean; error?: string }) | null;
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || 'অটো পরীক্ষা পরিবর্তন করা যায়নি।');
    }
    setAutoExamAdminOverview(data);
    void fetchAutoExamSchedule();
    if (typeof payload.isCancelled === 'boolean') {
      showToast(payload.isCancelled ? 'আজকের অটো পরীক্ষা বাতিল করা হয়েছে।' : 'আজকের অটো পরীক্ষা পুনরায় চালু হয়েছে।');
    } else {
      showToast('অটো পরীক্ষার তথ্য আপডেট হয়েছে!');
    }
  }

  async function handleRegenerateAutoExam(dateKey: string) {
    if (!isAdmin || !user) return;
    const token = await user.getIdToken();
    const res = await fetch('/api/exam/auto-admin/regenerate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ dateKey }),
    });
    const data = (await res.json().catch(() => null)) as (AutoExamAdminOverview & { ok?: boolean; error?: string }) | null;
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || 'নতুন প্রশ্ন তৈরি করা যায়নি।');
    }
    setAutoExamAdminOverview(data);
    void fetchAutoExamSchedule();
    showToast('নতুন মিশ্র প্রশ্নপত্র (৭ দিনের পুরোনো প্রশ্ন বাদে) তৈরি হয়েছে!');
  }

  async function handlePublishAutoExamNow(dateKey: string) {
    if (!isAdmin || !user) return;
    const token = await user.getIdToken();
    const res = await fetch('/api/exam/auto-admin/publish-now', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ dateKey }),
    });
    const data = (await res.json().catch(() => null)) as (AutoExamAdminOverview & { ok?: boolean; error?: string }) | null;
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || 'ফলাফল প্রকাশ করা যায়নি।');
    }
    setAutoExamAdminOverview(data);
    void fetchAutoExamSchedule();
    showToast('অটো পরীক্ষার ফলাফল সবার জন্য উন্মুক্ত করা হয়েছে!');
  }

  async function handleFetchAutoSubmissions(examId: string): Promise<LiveExamSubmission[]> {
    if (!isAdmin || !user) return [];
    try {
      const token = await user.getIdToken();
      const res = await fetch(`/api/exam/auto-admin/submissions?examId=${encodeURIComponent(examId)}`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; submissions?: LiveExamSubmission[] } | null;
      return res.ok && data?.ok && Array.isArray(data.submissions) ? data.submissions : [];
    } catch {
      return [];
    }
  }

  async function handleLogout() {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
      }).catch(() => null);
      await signOut(auth);
      setShowAdminPanel(false);
      setShowProfileModal(false);
      showToast('লগআউট সম্পন্ন হয়েছে।');
    } catch {
      showToast('লগআউট করতে সমস্যা হয়েছে।');
    }
  }

  function handleToggleCompare(id: string) {
    setCompareIds((prev) => {
      if (prev.includes(id)) {
        const next = prev.filter((x) => x !== id);
        if (next.length === 0) {
          setShowDirectoryCompare(false);
        }
        showToast('তুলনা তালিকা থেকে সরানো হয়েছে।');
        return next;
      }
      if (prev.length >= 3) {
        showToast('একবারে সর্বোচ্চ ৩টি প্রতিষ্ঠান তুলনা করা যায়।');
        return prev;
      }
      const next = [...prev, id];
      if (next.length === 1) {
        showToast('১টি যুক্ত হয়েছে — তুলনা বাটন সক্রিয় করতে আরও ১টি প্রতিষ্ঠান সিলেক্ট করুন।');
      } else {
        showToast(`${toBengaliDigits(next.length)}টি প্রতিষ্ঠান নির্বাচিত — এখন “পাশাপাশি তুলনা করুন” বাটনে ট্যাপ করুন!`);
      }
      return next;
    });
  }

  const LOCAL_SAVED_TOAST =
    'এই ডিভাইসে সংরক্ষিত হয়েছে! অনুমোদনের জন্য জমা দিতে Google লগিন করুন।';

  function normalizeHttpUrl(raw?: string): string {
    const cleaned = (raw || '').replace(/[\r\n]+/g, '').trim();
    if (!cleaned) return '';
    if (!/^https?:\/\//i.test(cleaned)) return '';
    return cleaned.replace(/^https?:\/\//i, (m) => m.toLowerCase()).slice(0, 500);
  }

  function sanitizeStringList(items?: string[]): string[] {
    if (!Array.isArray(items)) return [];
    return items
      .map((s) => String(s || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 100))
      .filter(Boolean)
      .slice(0, 16);
  }

  function buildInstitutionPayload(data: NewInstitutionInput) {
    const imageKey =
      data.category === 'coaching'
        ? 'coaching'
        : data.category === 'university'
        ? 'hero'
        : 'campus';
    return {
      name: data.name.trim().slice(0, 160),
      category: data.category,
      listingType: data.listingType,
      area: data.area.trim().slice(0, 100),
      address: data.address.trim().slice(0, 300),
      phone: data.phone.trim().slice(0, 40),
      whatsapp: (data.whatsapp || data.phone).trim().slice(0, 40),
      mapUrl: normalizeHttpUrl(data.mapUrl),
      courseFee:
        typeof data.courseFee === 'number' && Number.isFinite(data.courseFee)
          ? Math.max(0, Math.min(data.courseFee, 5000000))
          : 0,
      feeLabel: (data.feeLabel || '').trim().slice(0, 80),
      hourlyFee:
        typeof data.hourlyFee === 'number' && Number.isFinite(data.hourlyFee)
          ? Math.max(0, Math.min(data.hourlyFee, 200000))
          : 0,
      hourlyNote: (data.hourlyNote || '').trim().slice(0, 120),
      studyType: (data.studyType || '').trim().slice(0, 120),
      headTeacher: data.headTeacher.trim().slice(0, 120),
      batchSize: (data.batchSize || '').trim().slice(0, 60),
      schedule: (data.schedule || '').trim().slice(0, 120),
      batches: Array.isArray(data.batches) ? data.batches.slice(0, 20) : [],
      facilities: sanitizeStringList(data.facilities),
      subjects: sanitizeStringList(data.subjects),
      specialties: sanitizeStringList(data.specialties),
      description: (data.description || '').trim().slice(0, 1200),
      imageKey,
      institutionPhoto: data.institutionPhoto || '',
      headTeacherPhoto: data.headTeacherPhoto || '',
    };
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

  async function updateDocWithTokenRetry(
    collectionName: string,
    docId: string,
    payload: Record<string, unknown>
  ) {
    const ref = doc(db, collectionName, docId);
    try {
      await updateDoc(ref, payload);
    } catch (err) {
      const code = (err as { code?: string } | null)?.code || '';
      const message = err instanceof Error ? err.message : '';
      if (
        user &&
        (code === 'permission-denied' || message.includes('Missing or insufficient permissions'))
      ) {
        await user.getIdToken(true);
        await updateDoc(ref, payload);
        return;
      }
      throw err;
    }
  }

  // Handle Institution Create / Admin Edit / User Edit Request
  async function handleInstitutionFormSubmit(data: NewInstitutionInput, requestNote?: string) {
    const clean = buildInstitutionPayload(data);

    // Super Admin Direct Edit
    if (instFormState.mode === 'admin_edit' && instFormState.target) {
      if (!isAdmin) {
        showToast('শুধুমাত্র সুপার এডমিন সরাসরি তথ্য পরিবর্তন করতে পারবেন।');
        return;
      }
      const target = instFormState.target;
      if (target.isSample || target.id.startsWith('sample-')) {
        await editSampleItem('institutions', target.id, clean);
        if (selectedInstitution?.id === target.id) {
          setSelectedInstitution({ ...target, ...clean, isSample: true });
        }
        return;
      }
      // Omit immutable fields (ownerId, createdAt, createdByName) and send only changed fields
      // + updatedAt so untouched large images/batches are never needlessly rewritten.
      const fullPayload = {
        ...clean,
        status: target.status || 'approved',
        isFeatured: Boolean(target.isFeatured),
      };
      const diffPayload: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };
      const targetRecord = target as unknown as Record<string, unknown>;
      for (const [k, v] of Object.entries(fullPayload)) {
        const prev = targetRecord[k];
        if (JSON.stringify(prev) !== JSON.stringify(v)) {
          diffPayload[k] = v;
        }
      }
      try {
        await updateDocWithTokenRetry('institutions', target.id, diffPayload);
        setRemoteInstitutions((prev) =>
          prev.map((i) =>
            i.id === target.id
              ? { ...i, ...clean, status: fullPayload.status, isFeatured: fullPayload.isFeatured }
              : i
          )
        );
        if (selectedInstitution?.id === target.id) {
          setSelectedInstitution({
            ...selectedInstitution,
            ...clean,
            status: fullPayload.status,
            isFeatured: fullPayload.isFeatured,
          });
        }
        showToast('তথ্য সফলভাবে আপডেট হয়েছে!');
      } catch (err) {
        // Inspect the live Firestore doc & ID token claims to surface exact cause (never leak secrets/tokens)
        const allowedKeys = new Set([
          'name', 'category', 'listingType', 'area', 'address', 'phone', 'whatsapp', 'mapUrl',
          'courseFee', 'feeLabel', 'hourlyFee', 'hourlyNote',
          'studyType', 'headTeacher', 'batchSize', 'schedule', 'batches',
          'facilities', 'subjects', 'specialties', 'description',
          'imageKey', 'institutionPhoto', 'headTeacherPhoto',
          'status', 'isFeatured',
          'ownerId', 'createdByName', 'createdAt', 'updatedAt',
        ]);
        try {
          const snap = await getDoc(doc(db, 'institutions', target.id));
          if (snap.exists()) {
            const raw = snap.data() as Record<string, unknown>;
            const extraKeys = Object.keys(raw).filter((k) => !allowedKeys.has(k));
            const hasValidCreatedAt =
              raw.createdAt &&
              typeof raw.createdAt === 'object' &&
              'seconds' in (raw.createdAt as Record<string, unknown>) &&
              typeof (raw.createdAt as { toDate?: unknown }).toDate === 'function';
            const hasValidOwner =
              typeof raw.ownerId === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(raw.ownerId);

            // Auto-heal legacy extra fields by rewriting only allowed schema keys when ownerId & createdAt are valid
            if (extraKeys.length > 0 && hasValidCreatedAt && hasValidOwner) {
              await setDoc(doc(db, 'institutions', target.id), {
                ...fullPayload,
                updatedAt: serverTimestamp(),
                ownerId: raw.ownerId,
                createdAt: raw.createdAt,
                ...(typeof raw.createdByName === 'string'
                  ? { createdByName: raw.createdByName.slice(0, 100) }
                  : {}),
              });
              setRemoteInstitutions((prev) =>
                prev.map((i) =>
                  i.id === target.id
                    ? { ...i, ...clean, status: fullPayload.status, isFeatured: fullPayload.isFeatured }
                    : i
                )
              );
              if (selectedInstitution?.id === target.id) {
                setSelectedInstitution({
                  ...selectedInstitution,
                  ...clean,
                  status: fullPayload.status,
                  isFeatured: fullPayload.isFeatured,
                });
              }
              showToast('তথ্য সফলভাবে আপডেট হয়েছে!');
              return;
            }

            const reasons: string[] = [];
            const currentEmail = (auth.currentUser?.email || '').trim().toLowerCase();
            if (!auth.currentUser) reasons.push('লগইন নেই');
            else {
              if (!auth.currentUser.emailVerified) reasons.push('ইমেইল ভেরিফায়েড নয়');
              if (currentEmail !== ADMIN_EMAIL.toLowerCase()) {
                reasons.push(`লগইন ইমেইল সুপার এডমিন নয়`);
              }
              try {
                const tokenRes = await auth.currentUser.getIdTokenResult();
                if (tokenRes.claims.email_verified !== true) {
                  reasons.push('ID টোকেনে email_verified নেই');
                }
                const claimEmail =
                  typeof tokenRes.claims.email === 'string'
                    ? tokenRes.claims.email.trim().toLowerCase()
                    : '';
                if (claimEmail !== ADMIN_EMAIL.toLowerCase()) {
                  reasons.push('ID টোকেন ইমেইল সুপার এডমিনের সাথে মিলছে না');
                }
              } catch {
                // ignore token inspection errors
              }
            }
            const isValidImg = (val: unknown, maxLen: number) =>
              typeof val === 'string' &&
              val.length <= maxLen &&
              (val === '' ||
                /^https?:\/\/[^\r\n]+$/i.test(val) ||
                val.startsWith('data:image/jpeg;base64,') ||
                val.startsWith('data:image/jpg;base64,') ||
                val.startsWith('data:image/png;base64,') ||
                val.startsWith('data:image/webp;base64,'));
            if (extraKeys.length > 0) reasons.push(`অতিরিক্ত ফিল্ড (${extraKeys.join(', ')})`);
            if (!hasValidCreatedAt) reasons.push('createdAt সঠিক Timestamp নয়');
            if (!hasValidOwner) reasons.push('ownerId অবৈধ');
            if (fullPayload.name.length < 2 || fullPayload.name.length > 160) reasons.push('প্রতিষ্ঠানের নাম সীমার বাইরে');
            if (!['coaching', 'tutor', 'school', 'college', 'madrasa', 'university', 'other'].includes(fullPayload.category)) reasons.push('ক্যাটাগরি অবৈধ');
            if (!['institution', 'tutor'].includes(fullPayload.listingType)) reasons.push('listingType অবৈধ');
            if (!['pending', 'approved', 'rejected'].includes(fullPayload.status)) reasons.push('status অবৈধ');
            if (fullPayload.area.length < 2 || fullPayload.area.length > 100) reasons.push('এলাকা সীমার বাইরে');
            if (fullPayload.address.length < 4 || fullPayload.address.length > 300) reasons.push('ঠিকানা সীমার বাইরে');
            if (fullPayload.phone.length < 6 || fullPayload.phone.length > 40) reasons.push('মোবাইল নম্বর সীমার বাইরে');
            if (fullPayload.whatsapp.length > 40) reasons.push('WhatsApp সীমার বাইরে');
            if (fullPayload.headTeacher.length < 2 || fullPayload.headTeacher.length > 120) reasons.push('শিক্ষকের নাম সীমার বাইরে');
            if (fullPayload.feeLabel.length > 80) reasons.push('feeLabel সীমার বাইরে');
            if (fullPayload.hourlyNote.length > 120) reasons.push('hourlyNote সীমার বাইরে');
            if (fullPayload.studyType.length > 120) reasons.push('studyType সীমার বাইরে');
            if (fullPayload.batchSize.length > 60) reasons.push('batchSize সীমার বাইরে');
            if (fullPayload.schedule.length > 120) reasons.push('schedule সীমার বাইরে');
            if (fullPayload.description.length > 1200) reasons.push('বিস্তারিত বিবরণ সীমার বাইরে');
            if (!isValidImg(fullPayload.institutionPhoto, 220000)) reasons.push('প্রতিষ্ঠানের ছবির ফরম্যাট বা সাইজ অবৈধ');
            if (!isValidImg(fullPayload.headTeacherPhoto, 140000)) reasons.push('শিক্ষকের ছবির ফরম্যাট বা সাইজ অবৈধ');
            if (fullPayload.mapUrl && !/^https?:\/\/[^\r\n]+$/i.test(fullPayload.mapUrl)) {
              reasons.push('ম্যাপ লিংক অবৈধ');
            }
            if (fullPayload.facilities.length > 16) reasons.push('সুযোগ-সুবিধা ১৬টির বেশি');
            if (fullPayload.subjects.length > 16) reasons.push('বিষয় ১৬টির বেশি');
            if (fullPayload.specialties.length > 16) reasons.push('বিশেষত্ব ১৬টির বেশি');
            if (fullPayload.batches.length > 20) reasons.push('ব্যাচ ২০টির বেশি');
            if (reasons.length > 0) {
              throw new Error(`INST_DIAG:সংরক্ষণ ব্যর্থ — কারণ: ${reasons.join(' · ')}`);
            }
            const errCode = (err as { code?: string } | null)?.code || '';
            const errMsg = err instanceof Error ? err.message : String(err);
            throw new Error(
              `INST_DIAG:সংরক্ষণ ব্যর্থ (${errCode || 'unknown'}): ${errMsg.slice(0, 140)}`
            );
          }
        } catch (diagErr) {
          if (diagErr instanceof Error && diagErr.message.startsWith('INST_DIAG:')) {
            throw diagErr;
          }
        }
        handleFirestoreError(err, OperationType.UPDATE, `institutions/${target.id}`);
      }
      return;
    }

    // Logged-in User Edit Request
    if (instFormState.mode === 'edit_request' && instFormState.target) {
      if (!user) {
        showToast('এডিট রিকোয়েস্ট পাঠাতে Google লগিন করুন।');
        return;
      }
      const target = instFormState.target;
      if (!isAdmin) {
        const gate = checkActionCooldown('edit_req', 10_000);
        if (!gate.allowed) {
          showToast(`স্প্যাম সুরক্ষা: অনুগ্রহ করে ${toBengaliDigits(gate.waitSeconds)} সেকেন্ড অপেক্ষা করুন।`);
          return;
        }
      }
      const reqPayload = {
        institutionId: target.id,
        institutionName: target.name.slice(0, 160),
        requesterId: user.uid,
        requesterName: (user.displayName || 'ব্যবহারকারী').slice(0, 100),
        note: (requestNote || '').slice(0, 600),
        changes: clean,
        status: 'pending' as const,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      try {
        const ref = await addDocWithTokenRetry('editRequests', reqPayload);
        setEditRequests((prev) => [
          { id: ref.id, ...reqPayload, createdAt: null, updatedAt: null },
          ...prev,
        ]);
        showToast('এডিট রিকোয়েস্ট সুপার এডমিনের কাছে পাঠানো হয়েছে!');
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, 'editRequests');
      }
      return;
    }

    // Create new institution / teacher application
    if (!user) {
      const localItem: Institution = {
        id: `local-${Date.now()}`,
        ...clean,
        status: 'approved',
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

    const initialStatus = isAdmin ? 'approved' : 'pending';
    if (!isAdmin) {
      const gate = checkActionCooldown('create_inst', 10_000);
      if (!gate.allowed) {
        showToast(`স্প্যাম সুরক্ষা: অনুগ্রহ করে ${toBengaliDigits(gate.waitSeconds)} সেকেন্ড অপেক্ষা করুন।`);
        return;
      }
    }
    const payload = {
      ...clean,
      status: initialStatus,
      isFeatured: false,
      ownerId: user.uid,
      createdByName: (user.displayName || 'ব্যবহারকারী').slice(0, 100),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      const ref = await addDocWithTokenRetry('institutions', payload);
      const created: Institution = {
        id: ref.id,
        ...clean,
        status: initialStatus,
        isFeatured: false,
        ownerId: user.uid,
        createdByName: payload.createdByName,
      };
      setRemoteInstitutions((prev) => [created, ...prev]);
      showToast(
        isAdmin
          ? 'নতুন তথ্য সরাসরি প্রকাশিত হয়েছে!'
          : 'আবেদন জমা হয়েছে! সুপার এডমিন অনুমোদন করলে এটি সবার জন্য দেখা যাবে।'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'institutions');
    }
  }

  async function handlePromoteSampleInstitution(inst: Institution) {
    if (!isAdmin || !user) return;
    if (!inst.isSample && !inst.id.startsWith('sample-')) return;
    const clean = buildInstitutionPayload({
      name: inst.name,
      category: inst.category,
      listingType: inst.listingType || 'institution',
      area: inst.area,
      address: inst.address,
      phone: inst.phone,
      whatsapp: inst.whatsapp || inst.phone,
      mapUrl: inst.mapUrl || '',
      courseFee: inst.courseFee,
      feeLabel: inst.feeLabel || '',
      hourlyFee: inst.hourlyFee,
      hourlyNote: inst.hourlyNote || '',
      studyType: inst.studyType || '',
      headTeacher: inst.headTeacher || '',
      batchSize: inst.batchSize,
      schedule: inst.schedule || '',
      batches: inst.batches || [],
      facilities: inst.facilities || [],
      subjects: inst.subjects || [],
      specialties: inst.specialties || [],
      description: inst.description || '',
      institutionPhoto: inst.institutionPhoto || '',
      headTeacherPhoto: inst.headTeacherPhoto || '',
    });
    const payload = {
      ...clean,
      ...(inst.imageKey ? { imageKey: inst.imageKey } : {}),
      status: 'approved' as const,
      isFeatured: Boolean(inst.isFeatured),
      ownerId: user.uid,
      createdByName: (user.displayName || 'সুপার এডমিন').slice(0, 100),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      const ref = await addDocWithTokenRetry('institutions', payload);
      const created: Institution = {
        id: ref.id,
        ...clean,
        ...(inst.imageKey ? { imageKey: inst.imageKey } : {}),
        status: 'approved',
        isFeatured: payload.isFeatured,
        ownerId: user.uid,
        createdByName: payload.createdByName,
      };
      setRemoteInstitutions((prev) => [created, ...prev]);
      await hideSampleItem('institutions', inst.id);
      if (selectedInstitution?.id === inst.id) {
        setSelectedInstitution(created);
      }
      showToast('নমুনা তথ্যটি জেনুইন এন্ট্রি হিসেবে সংরক্ষিত হয়েছে!');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'institutions');
    }
  }

  async function handleApproveInstitution(inst: Institution) {
    if (!isAdmin) return;
    try {
      await updateDoc(doc(db, 'institutions', inst.id), {
        status: 'approved',
        updatedAt: serverTimestamp(),
      });
      setRemoteInstitutions((prev) =>
        prev.map((i) => (i.id === inst.id ? { ...i, status: 'approved' } : i))
      );
      showToast(`“${inst.name}” অনুমোদিত হয়েছে!`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `institutions/${inst.id}`);
    }
  }

  async function handleRejectInstitution(inst: Institution) {
    if (!isAdmin) return;
    try {
      await updateDoc(doc(db, 'institutions', inst.id), {
        status: 'rejected',
        updatedAt: serverTimestamp(),
      });
      setRemoteInstitutions((prev) =>
        prev.map((i) => (i.id === inst.id ? { ...i, status: 'rejected' } : i))
      );
      showToast(`“${inst.name}” প্রত্যাখ্যান করা হয়েছে।`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `institutions/${inst.id}`);
    }
  }

  async function handleToggleFeatured(inst: Institution) {
    if (!isAdmin) return;
    const nextVal = !inst.isFeatured;
    try {
      await updateDoc(doc(db, 'institutions', inst.id), {
        isFeatured: nextVal,
        updatedAt: serverTimestamp(),
      });
      setRemoteInstitutions((prev) =>
        prev.map((i) => (i.id === inst.id ? { ...i, isFeatured: nextVal } : i))
      );
      showToast(nextVal ? 'ফিচার্ড হিসেবে চিহ্নিত করা হয়েছে!' : 'ফিচার্ড থেকে সরানো হয়েছে।');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `institutions/${inst.id}`);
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
    if (id.startsWith('sample-')) {
      if (!isAdmin) return;
      await hideSampleItem('institutions', id);
      setCompareIds((prev) => prev.filter((cid) => cid !== id));
      setSelectedInstitution(null);
      return;
    }
    if (!isAdmin) {
      showToast('শুধুমাত্র সুপার এডমিন ডাটাবেস থেকে তথ্য মুছতে পারবেন।');
      return;
    }
    try {
      await deleteDoc(doc(db, 'institutions', id));
      setRemoteInstitutions((prev) => prev.filter((i) => i.id !== id));
      setCompareIds((prev) => prev.filter((cid) => cid !== id));
      setSelectedInstitution(null);
      showToast('প্রতিষ্ঠানটি স্থায়ীভাবে মুছে ফেলা হয়েছে।');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `institutions/${id}`);
    }
  }

  async function handleApproveEditRequest(req: EditRequest) {
    if (!isAdmin) return;
    try {
      await updateDoc(doc(db, 'institutions', req.institutionId), {
        ...req.changes,
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'editRequests', req.id), {
        status: 'approved',
        updatedAt: serverTimestamp(),
      });
      setRemoteInstitutions((prev) =>
        prev.map((i) => (i.id === req.institutionId ? { ...i, ...req.changes } : i))
      );
      setEditRequests((prev) =>
        prev.map((r) => (r.id === req.id ? { ...r, status: 'approved' } : r))
      );
      showToast('এডিট রিকোয়েস্ট অনুমোদিত ও তথ্য আপডেট হয়েছে!');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `editRequests/${req.id}`);
    }
  }

  async function handleRejectEditRequest(req: EditRequest) {
    if (!isAdmin) return;
    try {
      await updateDoc(doc(db, 'editRequests', req.id), {
        status: 'rejected',
        updatedAt: serverTimestamp(),
      });
      setEditRequests((prev) =>
        prev.map((r) => (r.id === req.id ? { ...r, status: 'rejected' } : r))
      );
      showToast('এডিট রিকোয়েস্ট প্রত্যাখ্যান করা হয়েছে।');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `editRequests/${req.id}`);
    }
  }

  async function handleSubmitPayment(input: {
    planId: PlanId;
    amount: number;
    method: PaymentMethod;
    senderNumber: string;
    trxId: string;
  }) {
    if (!user) return;
    const gate = checkActionCooldown('payment_req', 20_000);
    if (!gate.allowed) {
      showToast(`স্প্যাম সুরক্ষা: অনুগ্রহ করে ${toBengaliDigits(gate.waitSeconds)} সেকেন্ড পর আবার পেমেন্ট জমা দিন।`);
      return;
    }
    const payload = {
      userId: user.uid,
      userName: (user.displayName || 'ব্যবহারকারী').slice(0, 100),
      planId: input.planId,
      amount: input.amount,
      method: input.method,
      senderNumber: input.senderNumber,
      trxId: input.trxId,
      status: 'pending' as const,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      const ref = await addDocWithTokenRetry('payments', payload);
      setPayments((prev) => [
        { id: ref.id, ...payload, createdAt: null, updatedAt: null },
        ...prev,
      ]);
      showToast('পেমেন্ট আবেদন জমা হয়েছে! যাচাই শেষে প্রো চালু হবে।');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'payments');
    }
  }

  async function handleApprovePayment(pay: PaymentRequest) {
    if (!isAdmin) return;
    const days = pay.planId === 'pro_yearly' ? 365 : 30;
    const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
    try {
      await updateDoc(doc(db, 'payments', pay.id), {
        status: 'approved',
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(db, 'subscriptions', pay.userId), {
        userId: pay.userId,
        planId: pay.planId,
        status: 'active',
        expiresAt,
        updatedAt: serverTimestamp(),
      });
      setPayments((prev) =>
        prev.map((p) => (p.id === pay.id ? { ...p, status: 'approved' } : p))
      );
      if (user && pay.userId === user.uid) {
        setSubscription({ userId: pay.userId, planId: pay.planId, status: 'active', expiresAt });
      }
      showToast(`“${pay.userName}” এর প্রো প্ল্যান চালু করা হয়েছে!`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `payments/${pay.id}`);
    }
  }

  async function handleRejectPayment(pay: PaymentRequest) {
    if (!isAdmin) return;
    try {
      await updateDoc(doc(db, 'payments', pay.id), {
        status: 'rejected',
        updatedAt: serverTimestamp(),
      });
      setPayments((prev) =>
        prev.map((p) => (p.id === pay.id ? { ...p, status: 'rejected' } : p))
      );
      showToast('পেমেন্ট আবেদন বাতিল করা হয়েছে।');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `payments/${pay.id}`);
    }
  }

  async function handleSavePaymentSettings(nextSettings: PaymentSettings) {
    if (!isAdmin) return;
    try {
      await setDoc(doc(db, 'settings', 'payment'), {
        bkashNumber: nextSettings.bkashNumber.trim().slice(0, 30),
        nagadNumber: nextSettings.nagadNumber.trim().slice(0, 30),
        rocketNumber: nextSettings.rocketNumber.trim().slice(0, 30),
        monthlyPrice: Math.max(1, Number(nextSettings.monthlyPrice) || 99),
        yearlyPrice: Math.max(1, Number(nextSettings.yearlyPrice) || 799),
        instructions: nextSettings.instructions.trim().slice(0, 600),
        updatedAt: serverTimestamp(),
      });
      setPaymentSettings(nextSettings);
      showToast('বিকাশ / নগদ / রকেট সেটিংস সংরক্ষিত হয়েছে!');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/payment');
    }
  }

  // Lazy-load Smart Hub community collections only when user visits the Hub tab
  useEffect(() => {
    if (activeTab !== 'hub') return;
    let active = true;

    async function fetchCollectionSafe<T extends { id: string }>(colName: string): Promise<T[]> {
      if (isAdmin) {
        const snap = await getDocs(query(collection(db, colName), limit(80)));
        return snap.docs.map((d) => ({ id: d.id, ...(d.data() as object) }) as T);
      }
      const queries = [
        getDocs(query(collection(db, colName), where('status', '==', 'approved'), limit(60))).catch(
          () => null
        ),
      ];
      if (user?.uid) {
        queries.push(
          getDocs(query(collection(db, colName), where('ownerId', '==', user.uid), limit(30))).catch(
            () => null
          )
        );
      }
      const snaps = await Promise.all(queries);
      const map = new Map<string, T>();
      for (const s of snaps) {
        if (!s) continue;
        for (const d of s.docs) {
          map.set(d.id, ({ id: d.id, ...(d.data() as object) }) as T);
        }
      }
      return Array.from(map.values());
    }

    Promise.all([
      fetchCollectionSafe<LostFoundPost>('lostFoundPosts').catch(() => [] as LostFoundPost[]),
      fetchCollectionSafe<BloodDonor>('bloodDonors').catch(() => [] as BloodDonor[]),
      fetchCollectionSafe<BookExchangePost>('bookExchangePosts').catch(() => [] as BookExchangePost[]),
    ]).then(([lf, bd, bk]) => {
      if (!active) return;
      setLostFoundPosts(lf);
      setBloodDonors(bd);
      setBookPosts(bk);
    });

    return () => {
      active = false;
    };
  }, [activeTab, isAdmin, user?.uid]);

  async function handleCreateLostFound(
    data: Omit<LostFoundPost, 'id' | 'ownerId' | 'status' | 'createdAt' | 'updatedAt'>
  ): Promise<boolean> {
    if (!user) {
      handleLogin();
      return false;
    }
    try {
      const nextStatus = isAdmin ? 'approved' : 'pending';
      const payload = {
        kind: data.kind,
        title: data.title.slice(0, 160),
        category: (data.category || '').slice(0, 80),
        area: data.area.slice(0, 100),
        description: (data.description || '').slice(0, 800),
        eventDate: (data.eventDate || '').slice(0, 20),
        contactName: data.contactName.slice(0, 100),
        contactPhone: data.contactPhone.slice(0, 30),
        isResolved: false,
        status: nextStatus,
        ownerId: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      const ref = await addDoc(collection(db, 'lostFoundPosts'), payload);
      setLostFoundPosts((prev) => [{ id: ref.id, ...payload, status: nextStatus }, ...prev]);
      showToast(
        isAdmin
          ? 'হারানো-প্রাপ্তি পোস্ট প্রকাশিত হয়েছে।'
          : 'পোস্ট জমা হয়েছে—এডমিন অনুমোদনের পর সবাই দেখতে পারবে।'
      );
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'lostFoundPosts');
      return false;
    }
  }

  async function handleUpdateLostFound(
    id: string,
    patch: Partial<Omit<LostFoundPost, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>
  ) {
    try {
      const cleanPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
      if (patch.kind === 'lost' || patch.kind === 'found') cleanPatch.kind = patch.kind;
      if (typeof patch.title === 'string') cleanPatch.title = patch.title.trim().slice(0, 160);
      if (typeof patch.category === 'string') cleanPatch.category = patch.category.trim().slice(0, 80);
      if (typeof patch.area === 'string') cleanPatch.area = patch.area.trim().slice(0, 100);
      if (typeof patch.description === 'string') cleanPatch.description = patch.description.trim().slice(0, 800);
      if (typeof patch.eventDate === 'string') cleanPatch.eventDate = patch.eventDate.trim().slice(0, 20);
      if (typeof patch.contactName === 'string') cleanPatch.contactName = patch.contactName.trim().slice(0, 100);
      if (typeof patch.contactPhone === 'string') cleanPatch.contactPhone = patch.contactPhone.trim().slice(0, 30);
      if (typeof patch.isResolved === 'boolean') cleanPatch.isResolved = patch.isResolved;
      if (isAdmin && patch.status) cleanPatch.status = patch.status;
      await updateDoc(doc(db, 'lostFoundPosts', id), cleanPatch);
      const localPatch = { ...cleanPatch };
      delete localPatch.updatedAt;
      setLostFoundPosts((prev) => prev.map((p) => (p.id === id ? { ...p, ...localPatch } : p)));
      showToast('পোস্ট আপডেট হয়েছে।');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `lostFoundPosts/${id}`);
    }
  }

  async function handleDeleteLostFound(id: string) {
    try {
      await deleteDoc(doc(db, 'lostFoundPosts', id));
      setLostFoundPosts((prev) => prev.filter((p) => p.id !== id));
      showToast('পোস্ট মুছে ফেলা হয়েছে।');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `lostFoundPosts/${id}`);
    }
  }

  async function handleCreateBloodDonor(
    data: Omit<BloodDonor, 'id' | 'ownerId' | 'status' | 'createdAt' | 'updatedAt'>
  ): Promise<boolean> {
    if (!user) {
      handleLogin();
      return false;
    }
    try {
      const nextStatus = isAdmin ? 'approved' : 'pending';
      const payload = {
        donorName: data.donorName.slice(0, 100),
        bloodGroup: data.bloodGroup,
        area: data.area.slice(0, 100),
        phone: data.phone.slice(0, 30),
        lastDonated: (data.lastDonated || '').slice(0, 60),
        isAvailable: true,
        note: (data.note || '').slice(0, 240),
        status: nextStatus,
        ownerId: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      const ref = await addDoc(collection(db, 'bloodDonors'), payload);
      setBloodDonors((prev) => [{ id: ref.id, ...payload, status: nextStatus }, ...prev]);
      showToast(
        isAdmin
          ? 'ডোনার তালিকাভুক্ত হয়েছে।'
          : 'আবেদন জমা হয়েছে—এডমিন অনুমোদনের পর ডিরেক্টরিতে যুক্ত হবে।'
      );
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'bloodDonors');
      return false;
    }
  }

  async function handleUpdateBloodDonor(
    id: string,
    patch: Partial<Omit<BloodDonor, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>
  ) {
    try {
      const cleanPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
      if (typeof patch.donorName === 'string') cleanPatch.donorName = patch.donorName.trim().slice(0, 100);
      if (patch.bloodGroup) cleanPatch.bloodGroup = patch.bloodGroup;
      if (typeof patch.area === 'string') cleanPatch.area = patch.area.trim().slice(0, 100);
      if (typeof patch.phone === 'string') cleanPatch.phone = patch.phone.trim().slice(0, 30);
      if (typeof patch.lastDonated === 'string') cleanPatch.lastDonated = patch.lastDonated.trim().slice(0, 60);
      if (typeof patch.note === 'string') cleanPatch.note = patch.note.trim().slice(0, 240);
      if (typeof patch.isAvailable === 'boolean') cleanPatch.isAvailable = patch.isAvailable;
      if (isAdmin && patch.status) cleanPatch.status = patch.status;
      await updateDoc(doc(db, 'bloodDonors', id), cleanPatch);
      const localPatch = { ...cleanPatch };
      delete localPatch.updatedAt;
      setBloodDonors((prev) => prev.map((d) => (d.id === id ? { ...d, ...localPatch } : d)));
      showToast('ডোনার তথ্য আপডেট হয়েছে।');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `bloodDonors/${id}`);
    }
  }

  async function handleDeleteBloodDonor(id: string) {
    try {
      await deleteDoc(doc(db, 'bloodDonors', id));
      setBloodDonors((prev) => prev.filter((d) => d.id !== id));
      showToast('ডোনার তথ্য মুছে ফেলা হয়েছে।');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `bloodDonors/${id}`);
    }
  }

  async function handleCreateBookPost(
    data: Omit<BookExchangePost, 'id' | 'ownerId' | 'status' | 'createdAt' | 'updatedAt'>
  ): Promise<boolean> {
    if (!user) {
      handleLogin();
      return false;
    }
    try {
      const nextStatus = isAdmin ? 'approved' : 'pending';
      const payload = {
        kind: data.kind,
        title: data.title.slice(0, 180),
        classLevel: data.classLevel.slice(0, 80),
        subject: (data.subject || '').slice(0, 80),
        condition: data.condition,
        price: Math.max(0, Math.min(50000, Number(data.price) || 0)),
        area: data.area.slice(0, 100),
        description: (data.description || '').slice(0, 600),
        contactName: data.contactName.slice(0, 100),
        contactPhone: data.contactPhone.slice(0, 30),
        isSold: false,
        status: nextStatus,
        ownerId: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      const ref = await addDoc(collection(db, 'bookExchangePosts'), payload);
      setBookPosts((prev) => [{ id: ref.id, ...payload, status: nextStatus }, ...prev]);
      showToast(
        isAdmin
          ? 'বইয়ের পোস্ট প্রকাশিত হয়েছে।'
          : 'বইয়ের পোস্ট জমা হয়েছে—এডমিন অনুমোদনের পর দৃশ্যমান হবে।'
      );
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'bookExchangePosts');
      return false;
    }
  }

  async function handleUpdateBookPost(
    id: string,
    patch: Partial<Omit<BookExchangePost, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>>
  ) {
    try {
      const cleanPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
      if (patch.kind === 'sell' || patch.kind === 'free' || patch.kind === 'exchange') cleanPatch.kind = patch.kind;
      if (typeof patch.title === 'string') cleanPatch.title = patch.title.trim().slice(0, 180);
      if (typeof patch.classLevel === 'string') cleanPatch.classLevel = patch.classLevel.trim().slice(0, 80);
      if (typeof patch.subject === 'string') cleanPatch.subject = patch.subject.trim().slice(0, 80);
      if (patch.condition) cleanPatch.condition = patch.condition;
      if (typeof patch.price === 'number') cleanPatch.price = Math.max(0, Math.min(50000, patch.price));
      if (typeof patch.area === 'string') cleanPatch.area = patch.area.trim().slice(0, 100);
      if (typeof patch.description === 'string') cleanPatch.description = patch.description.trim().slice(0, 600);
      if (typeof patch.contactName === 'string') cleanPatch.contactName = patch.contactName.trim().slice(0, 100);
      if (typeof patch.contactPhone === 'string') cleanPatch.contactPhone = patch.contactPhone.trim().slice(0, 30);
      if (typeof patch.isSold === 'boolean') cleanPatch.isSold = patch.isSold;
      if (isAdmin && patch.status) cleanPatch.status = patch.status;
      await updateDoc(doc(db, 'bookExchangePosts', id), cleanPatch);
      const localPatch = { ...cleanPatch };
      delete localPatch.updatedAt;
      setBookPosts((prev) => prev.map((b) => (b.id === id ? { ...b, ...localPatch } : b)));
      showToast('বইয়ের তথ্য আপডেট হয়েছে।');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `bookExchangePosts/${id}`);
    }
  }

  async function handleDeleteBookPost(id: string) {
    try {
      await deleteDoc(doc(db, 'bookExchangePosts', id));
      setBookPosts((prev) => prev.filter((b) => b.id !== id));
      showToast('বইয়ের পোস্ট মুছে ফেলা হয়েছে।');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `bookExchangePosts/${id}`);
    }
  }

  async function handleSaveSiteSettings(nextSettings: SiteSettings) {
    if (!isAdmin) return;
    const rawMenu = nextSettings.menuLabels || {};
    const cleanMenu: Partial<Record<AppTab, string>> = {};
    const allowedTabs: AppTab[] = [
      'directory',
      'offers',
      'compare',
      'notes',
      'generator',
      'mess',
      'house',
      'food',
      'news',
      'admission',
      'doctors',
      'hub',
    ];
    for (const k of allowedTabs) {
      const val = typeof rawMenu[k] === 'string' ? rawMenu[k]!.trim().slice(0, 32) : '';
      if (val) cleanMenu[k] = val;
    }
    const rawHeroImg = (nextSettings.heroImageUrl || '').trim();
    const safeHeroImg =
      /^https?:\/\//i.test(rawHeroImg) || /^data:image\/(jpeg|jpg|png|webp);base64,/i.test(rawHeroImg)
        ? rawHeroImg.slice(0, 220000)
        : '';

    const cleanSettings: SiteSettings = normalizeSiteSettings({
      tagline: nextSettings.tagline.trim().slice(0, 160),
      aboutText: nextSettings.aboutText.trim().slice(0, 600),
      supportPhone: nextSettings.supportPhone.trim().slice(0, 40),
      supportWhatsapp: nextSettings.supportWhatsapp.trim().slice(0, 40),
      supportEmail: nextSettings.supportEmail.trim().slice(0, 120),
      officeAddress: nextSettings.officeAddress.trim().slice(0, 240),
      officeHours: nextSettings.officeHours.trim().slice(0, 120),
      facebookUrl: normalizeHttpUrl(nextSettings.facebookUrl).slice(0, 300),
      youtubeUrl: normalizeHttpUrl(nextSettings.youtubeUrl).slice(0, 300),
      noticeText: nextSettings.noticeText.trim().slice(0, 300),
      copyrightText: nextSettings.copyrightText.trim().slice(0, 160),
      heroTitle: (nextSettings.heroTitle || DEFAULT_HERO_TITLE).trim().slice(0, 160),
      heroSubtitle: (nextSettings.heroSubtitle || DEFAULT_HERO_SUBTITLE).trim().slice(0, 360),
      heroImageUrl: safeHeroImg,
      menuLabels: cleanMenu,
      customAreas: normalizeCustomAreas(nextSettings.customAreas),
      showSmartQuickAccess: nextSettings.showSmartQuickAccess !== false,
      showNewsMenu: nextSettings.showNewsMenu === true,
    });
    try {
      await setDoc(doc(db, 'settings', 'site'), {
        ...cleanSettings,
        updatedAt: serverTimestamp(),
      });
      setSiteSettings(cleanSettings);
      showToast('সাইট, কাভার, মেনু ও ফুটার তথ্য সংরক্ষিত হয়েছে!');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/site');
    }
  }

  async function handleSaveUserProfile(input: SaveProfileInput) {
    if (!user) throw new Error('লগইন করা নেই।');
    if (!isAdmin && !user.emailVerified) {
      throw new Error('প্রোফাইল আপডেট করতে আগে ইমেইল ভেরিফাই করুন।');
    }
    const cleanPhoto = (input.photoUrl || '').trim();
    const safePhoto =
      cleanPhoto === '' ||
      /^https?:\/\//i.test(cleanPhoto) ||
      /^data:image\/(jpeg|jpg|png|webp);base64,/i.test(cleanPhoto)
        ? cleanPhoto.slice(0, 110000)
        : '';
    const ref = doc(db, 'userProfiles', user.uid);
    const snap = await getDoc(ref);
    const nowMs = Date.now();
    const windowMs = 30 * 24 * 60 * 60 * 1000;

    let editCount = 1;
    let resetWindow = true;
    if (snap.exists()) {
      const existing = snap.data() as UserProfileData;
      const ws = existing.windowStartAt as { toMillis?: () => number } | undefined;
      const wsMs = typeof ws?.toMillis === 'function' ? ws.toMillis() : 0;
      if (isAdmin) {
        editCount = (existing.editCount || 0) + 1;
        resetWindow = false;
      } else if (!wsMs || nowMs >= wsMs + windowMs) {
        editCount = 1;
        resetWindow = true;
      } else {
        editCount = (existing.editCount || 0) + 1;
        resetWindow = false;
      }
      await setDoc(
        ref,
        {
          userId: user.uid,
          displayName: input.displayName.trim().slice(0, 80),
          photoUrl: safePhoto,
          roleLabel: (input.roleLabel || '').trim().slice(0, 40),
          area: (input.area || '').trim().slice(0, 80),
          phone: (input.phone || '').trim().slice(0, 24),
          bio: (input.bio || '').trim().slice(0, 200),
          editCount,
          windowStartAt: resetWindow ? serverTimestamp() : existing.windowStartAt || serverTimestamp(),
          lastEditedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    } else {
      await setDoc(ref, {
        userId: user.uid,
        displayName: input.displayName.trim().slice(0, 80),
        photoUrl: safePhoto,
        roleLabel: (input.roleLabel || '').trim().slice(0, 40),
        area: (input.area || '').trim().slice(0, 80),
        phone: (input.phone || '').trim().slice(0, 24),
        bio: (input.bio || '').trim().slice(0, 200),
        editCount: 1,
        windowStartAt: serverTimestamp(),
        lastEditedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    // Mirror display name (and safe HTTPS photo URL) onto Firebase Auth profile
    try {
      await updateProfile(user, {
        displayName: input.displayName.trim().slice(0, 80),
        ...(safePhoto.startsWith('https://') || safePhoto === '' ? { photoURL: safePhoto || null } : {}),
      });
    } catch {
      // non-fatal if Auth rejects profile update
    }

    const updatedLocal: UserProfileData = {
      userId: user.uid,
      displayName: input.displayName.trim().slice(0, 80),
      photoUrl: safePhoto,
      roleLabel: (input.roleLabel || '').trim().slice(0, 40),
      area: (input.area || '').trim().slice(0, 80),
      phone: (input.phone || '').trim().slice(0, 24),
      bio: (input.bio || '').trim().slice(0, 200),
      editCount,
      windowStartAt: resetWindow ? nowMs : userProfile?.windowStartAt || nowMs,
      lastEditedAt: nowMs,
      updatedAt: nowMs,
    };
    setUserProfile(updatedLocal);
    try {
      localStorage.setItem(`reh_profile_${user.uid}`, JSON.stringify(updatedLocal));
    } catch {
      // ignore
    }
    setAuthRevision((v) => v + 1);
    showToast('প্রোফাইল তথ্য আপডেট হয়েছে!');
  }

  function handleDownloadFullBackup() {
    if (!isAdmin) return;
    try {
      const payload = {
        exportedAt: new Date().toISOString(),
        app: APP_BRAND_NAME,
        siteSettings,
        paymentSettings,
        sampleOverrides,
        institutions: remoteInstitutions,
        offers: remoteOffers,
        reviews: remoteReviews,
        notes: remoteNotes,
        news: remoteNews,
        doctors: remoteDoctors,
        editRequests,
        doctorEditRequests,
        payments,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `rajshahi-edu-hub-backup-${stamp}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast('পূর্ণাঙ্গ ডেটা ব্যাকআপ (.json) ডাউনলোড হয়েছে!');
    } catch {
      showToast('ব্যাকআপ তৈরি করতে সমস্যা হয়েছে।');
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
      showToast('রিভিউ এই ডিভাইসে সংরক্ষিত হয়েছে! সবার জন্য প্রকাশ করতে Google লগিন করুন।');
      return;
    }

    if (!isAdmin) {
      const gate = checkActionCooldown(`review_${institutionId}`, 8_000);
      if (!gate.allowed) {
        showToast(`স্প্যাম সুরক্ষা: অনুগ্রহ করে ${toBengaliDigits(gate.waitSeconds)} সেকেন্ড পর আবার রিভিউ দিন।`);
        return;
      }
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
      const ref = await addDocWithTokenRetry('reviews', payload);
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
      showToast('আপনার রিভিউ প্রকাশিত হয়েছে!');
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

    if (!isAdmin) {
      const gate = checkActionCooldown('create_note', 10_000);
      if (!gate.allowed) {
        showToast(`স্প্যাম সুরক্ষা: অনুগ্রহ করে ${toBengaliDigits(gate.waitSeconds)} সেকেন্ড অপেক্ষা করুন।`);
        return;
      }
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
    if (id.startsWith('sample-')) {
      if (!isAdmin) return;
      await hideSampleItem('notes', id);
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
    if (!user || !isAdmin) {
      showToast('শুধুমাত্র সুপার এডমিন শিক্ষা সংবাদ প্রকাশ করতে পারবেন।');
      throw new Error('Unauthorized');
    }

    const cleanExternalUrl = normalizeHttpUrl(data.externalUrl);
    let sourceDomain = (data.sourceDomain || '').trim().slice(0, 120);
    if (!sourceDomain && cleanExternalUrl) {
      try {
        sourceDomain = new URL(cleanExternalUrl).hostname.replace(/^www\./i, '');
      } catch {
        sourceDomain = '';
      }
    }
    const status =
      data.status === 'pending' || data.status === 'draft' || data.status === 'published'
        ? data.status
        : 'published';
    const publishedAtMs =
      typeof data.publishedAtMs === 'number' && Number.isFinite(data.publishedAtMs) && data.publishedAtMs > 0
        ? Math.round(data.publishedAtMs)
        : Date.now();
    const fingerprint = (data.fingerprint || computeNewsFingerprint(data.title, cleanExternalUrl)).slice(0, 220);

    const payload = {
      title: data.title.trim().slice(0, 200),
      category: data.category,
      source: data.source.trim().slice(0, 100),
      sourceDomain,
      publishedLabel: (data.publishedLabel || '').trim().slice(0, 60),
      publishedAtMs,
      excerpt: data.excerpt.trim().slice(0, 400),
      body: data.body.trim().slice(0, 8000),
      externalUrl: cleanExternalUrl,
      status,
      isPinned: Boolean(data.isPinned),
      isFeatured: Boolean(data.isFeatured),
      isAutoCollected: Boolean(data.isAutoCollected),
      fingerprint,
      authorId: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      const ref = await addDocWithTokenRetry('news', payload);
      setRemoteNews((prev) => [
        {
          id: ref.id,
          title: payload.title,
          category: payload.category,
          source: payload.source,
          sourceDomain,
          publishedLabel: payload.publishedLabel,
          publishedAtMs,
          excerpt: payload.excerpt,
          body: payload.body,
          externalUrl: cleanExternalUrl,
          status,
          isPinned: payload.isPinned,
          isFeatured: payload.isFeatured,
          isAutoCollected: payload.isAutoCollected,
          fingerprint,
          authorId: user.uid,
        },
        ...prev,
      ]);
      showToast(
        status === 'pending'
          ? 'সংবাদটি অনুমোদনের অপেক্ষায় যুক্ত হয়েছে।'
          : status === 'draft'
          ? 'সংবাদটি ড্রাফট হিসেবে সংরক্ষিত হয়েছে।'
          : 'শিক্ষা সংবাদ প্রকাশিত হয়েছে!'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'news');
      throw err;
    }
  }

  async function handleUpdateNews(id: string, patch: Partial<NewNewsInput>) {
    if (!user || !isAdmin) {
      showToast('শুধুমাত্র সুপার এডমিন সংবাদ আপডেট করতে পারবেন।');
      return;
    }
    if (id.startsWith('sample-')) return;
    const existing = remoteNews.find((a) => a.id === id);
    if (!existing) return;

    const cleanExternalUrl =
      patch.externalUrl !== undefined ? normalizeHttpUrl(patch.externalUrl) : normalizeHttpUrl(existing.externalUrl);
    let sourceDomain =
      patch.sourceDomain !== undefined ? patch.sourceDomain.trim().slice(0, 120) : (existing.sourceDomain || '');
    if (!sourceDomain && cleanExternalUrl) {
      try {
        sourceDomain = new URL(cleanExternalUrl).hostname.replace(/^www\./i, '');
      } catch {
        sourceDomain = '';
      }
    }
    const nextTitle = (patch.title ?? existing.title).trim().slice(0, 200);
    const nextCategory = patch.category ?? existing.category;
    const nextSource = (patch.source ?? existing.source).trim().slice(0, 100);
    const nextPublishedLabel = (patch.publishedLabel ?? existing.publishedLabel ?? '').trim().slice(0, 60);
    const nextPublishedAtMs =
      typeof patch.publishedAtMs === 'number' && Number.isFinite(patch.publishedAtMs) && patch.publishedAtMs > 0
        ? Math.round(patch.publishedAtMs)
        : typeof existing.publishedAtMs === 'number'
        ? existing.publishedAtMs
        : Date.now();
    const nextExcerpt = (patch.excerpt ?? existing.excerpt).trim().slice(0, 400);
    const nextBody = (patch.body ?? existing.body).trim().slice(0, 8000);
    const nextStatus = patch.status ?? existing.status ?? 'published';
    const nextPinned = patch.isPinned !== undefined ? Boolean(patch.isPinned) : Boolean(existing.isPinned);
    const nextFeatured = patch.isFeatured !== undefined ? Boolean(patch.isFeatured) : Boolean(existing.isFeatured);
    const nextAuto =
      patch.isAutoCollected !== undefined ? Boolean(patch.isAutoCollected) : Boolean(existing.isAutoCollected);
    const nextFingerprint = (
      patch.fingerprint ||
      existing.fingerprint ||
      computeNewsFingerprint(nextTitle, cleanExternalUrl)
    ).slice(0, 220);

    try {
      await updateDoc(doc(db, 'news', id), {
        title: nextTitle,
        category: nextCategory,
        source: nextSource,
        sourceDomain,
        publishedLabel: nextPublishedLabel,
        publishedAtMs: nextPublishedAtMs,
        excerpt: nextExcerpt,
        body: nextBody,
        externalUrl: cleanExternalUrl,
        status: nextStatus,
        isPinned: nextPinned,
        isFeatured: nextFeatured,
        isAutoCollected: nextAuto,
        fingerprint: nextFingerprint,
        updatedAt: serverTimestamp(),
      });
      setRemoteNews((prev) =>
        prev.map((item) =>
          item.id === id
            ? {
                ...item,
                title: nextTitle,
                category: nextCategory,
                source: nextSource,
                sourceDomain,
                publishedLabel: nextPublishedLabel,
                publishedAtMs: nextPublishedAtMs,
                excerpt: nextExcerpt,
                body: nextBody,
                externalUrl: cleanExternalUrl,
                status: nextStatus,
                isPinned: nextPinned,
                isFeatured: nextFeatured,
                isAutoCollected: nextAuto,
                fingerprint: nextFingerprint,
              }
            : item
        )
      );
      showToast(
        patch.status === 'published' && existing.status !== 'published'
          ? 'পরিমার্জিত সংবাদ সবার জন্য প্রকাশিত হয়েছে!'
          : 'সংবাদের তথ্য আপডেট হয়েছে!'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `news/${id}`);
      throw err;
    }
  }

  async function handleEnhanceNews(input: {
    title: string;
    source: string;
    excerpt: string;
    body: string;
    externalUrl?: string;
  }) {
    if (!user || !isAdmin) {
      return {
        ok: false,
        title: input.title,
        source: input.source,
        excerpt: input.excerpt,
        body: input.body,
        error: 'শুধুমাত্র সুপার এডমিন সংবাদ পরিমার্জন করতে পারবেন।',
      };
    }
    const token = await user.getIdToken();
    const resp = await fetch('/api/news/enhance', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(input),
    });
    const data = (await resp.json()) as {
      ok?: boolean;
      mode?: 'ai_grounded' | 'ai' | 'clean';
      title?: string;
      source?: string;
      excerpt?: string;
      body?: string;
      resolvedUrl?: string;
      error?: string;
    };
    if (!resp.ok || !data.ok) {
      return {
        ok: false,
        title: input.title,
        source: input.source,
        excerpt: input.excerpt,
        body: input.body,
        error: data.error || 'AI দিয়ে সংবাদ পরিমার্জন করা যায়নি।',
      };
    }
    return {
      ok: true,
      mode: data.mode || 'ai',
      title: data.title || input.title,
      source: data.source || input.source,
      excerpt: data.excerpt || input.excerpt,
      body: data.body || input.body,
      resolvedUrl: data.resolvedUrl || input.externalUrl || '',
    };
  }

  async function handleSaveNewsConfig(nextConfig: NewsConfig) {
    if (!isAdmin || !user) return;
    const cleanConfig: NewsConfig = {
      autoCollectEnabled: Boolean(nextConfig.autoCollectEnabled),
      intervalHours: nextConfig.intervalHours === 6 || nextConfig.intervalHours === 24 ? nextConfig.intervalHours : 12,
      requireApproval: true,
      lastCollectedAt: (nextConfig.lastCollectedAt || '').slice(0, 60),
      lastCollectedCount:
        typeof nextConfig.lastCollectedCount === 'number' && Number.isFinite(nextConfig.lastCollectedCount)
          ? Math.max(0, Math.round(nextConfig.lastCollectedCount))
          : 0,
    };
    try {
      await setDoc(doc(db, 'settings', 'newsConfig'), {
        ...cleanConfig,
        updatedAt: serverTimestamp(),
      });
      setNewsConfig(cleanConfig);
      try {
        const idToken = await user.getIdToken();
        await fetch('/api/news/schedule-config', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            autoCollectEnabled: cleanConfig.autoCollectEnabled,
            intervalHours: cleanConfig.intervalHours,
          }),
        });
      } catch {
        // Non-fatal if static/offline
      }
      showToast('সংবাদ অটো-কালেকশন সেটিংস সংরক্ষিত হয়েছে!');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/newsConfig');
    }
  }

  async function handleCollectLatestNews(): Promise<NewsCollectResult> {
    if (!isAdmin || !user) {
      throw new Error('শুধুমাত্র সুপার এডমিন সংবাদ সংগ্রহ করতে পারবেন।');
    }
    const idToken = await user.getIdToken();
    const existingFingerprints = allNews
      .map((a) => a.fingerprint || computeNewsFingerprint(a.title, a.externalUrl))
      .filter(Boolean)
      .slice(0, 200);
    const existingUrls = allNews.map((a) => a.externalUrl || '').filter(Boolean).slice(0, 200);
    const existingTitles = allNews.map((a) => a.title).filter(Boolean).slice(0, 200);

    const res = await fetch('/api/news/collect', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        existingFingerprints,
        existingUrls,
        existingTitles,
        consumeBuffer: true,
      }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      error?: string;
      items?: Array<{
        title: string;
        category: NewsArticle['category'];
        source: string;
        sourceDomain?: string;
        publishedLabel: string;
        publishedAtMs?: number;
        excerpt: string;
        body: string;
        externalUrl: string;
        fingerprint?: string;
      }>;
      skippedDuplicates?: number;
      collectedAt?: string;
    };
    if (!res.ok || !data.ok) {
      throw new Error(data.error || 'সর্বশেষ সংবাদ সংগ্রহ করা যায়নি।');
    }

    const drafts = Array.isArray(data.items) ? data.items : [];
    let addedCount = 0;
    const localSeenFp = new Set(existingFingerprints);

    for (const draft of drafts) {
      const fp = draft.fingerprint || computeNewsFingerprint(draft.title, draft.externalUrl);
      if (localSeenFp.has(fp)) continue;
      localSeenFp.add(fp);
      await handleAddNews({
        title: draft.title,
        category: draft.category,
        source: draft.source,
        sourceDomain: draft.sourceDomain,
        publishedLabel: draft.publishedLabel || 'সাম্প্রতিক',
        publishedAtMs: draft.publishedAtMs || Date.now(),
        excerpt: draft.excerpt,
        body: draft.body,
        externalUrl: draft.externalUrl,
        status: 'pending',
        isPinned: false,
        isFeatured: false,
        isAutoCollected: true,
        fingerprint: fp,
      });
      addedCount++;
    }

    const skippedDuplicates = (data.skippedDuplicates || 0) + (drafts.length - addedCount);
    const updatedCfg: NewsConfig = {
      ...newsConfig,
      lastCollectedAt: data.collectedAt || new Date().toISOString(),
      lastCollectedCount: addedCount,
      requireApproval: true,
    };
    setNewsConfig(updatedCfg);
    try {
      await setDoc(doc(db, 'settings', 'newsConfig'), {
        ...updatedCfg,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // ignore metadata write failure
    }

    const msg =
      addedCount > 0
        ? `${toBengaliDigits(addedCount)}টি নতুন সংবাদ অনুমোদনের অপেক্ষায় যুক্ত হয়েছে (${toBengaliDigits(skippedDuplicates)}টি ডুপ্লিকেট বাদ)।`
        : `কোনো নতুন সংবাদ পাওয়া যায়নি (${toBengaliDigits(skippedDuplicates)}টি ডুপ্লিকেট বাদ)।`;
    showToast(msg);
    return { addedCount, skippedDuplicates, message: msg };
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
    if (!isAdmin) {
      showToast('শুধুমাত্র সুপার এডমিন সংবাদ মুছতে পারবেন।');
      return;
    }
    if (id.startsWith('sample-')) {
      await hideSampleItem('news', id);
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

  const activeInlinePromos = useMemo(() => {
    const today = getTodayDhakaKey();
    return promotions
      .filter(
        (p) =>
          p.placement === 'inline_card' &&
          isPromotionCurrentlyActive(p, today) &&
          !dismissedPromoIds.has(p.id)
      )
      .sort((a, b) => (b.priority || 0) - (a.priority || 0));
  }, [promotions, dismissedPromoIds]);

  const handleOpenQuizPromo = useCallback(() => {
    setDailyQuizInitialTab('quiz');
    setShowDailyQuizModal(true);
  }, []);

  const handleOpenCompareInDirectory = useCallback(() => {
    setActiveTab('directory');
    if (compareIds.length >= 2) {
      setShowDirectoryCompare(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      setShowDirectoryCompare(false);
      showToast('তুলনা চালু করতে তালিকা থেকে কমপক্ষে ২টি প্রতিষ্ঠান সিলেক্ট করুন।');
      window.scrollTo({ top: 260, behavior: 'smooth' });
    }
  }, [compareIds.length, setActiveTab, showToast]);

  const handleNavigatePromoTab = useCallback(
    (tab: AppTab) => {
      if (tab === 'compare') {
        handleOpenCompareInDirectory();
        return;
      }
      if (tab === 'news' && siteSettings.showNewsMenu !== true) {
        setActiveTab('directory');
        return;
      }
      setShowDirectoryCompare(false);
      setActiveTab(tab);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [handleOpenCompareInDirectory, setActiveTab, siteSettings.showNewsMenu]
  );

  const handleShareAppPromo = useCallback(async () => {
    const shareUrl = window.location.origin;
    const shareText = `${APP_BRAND_NAME} — ${DEFAULT_HERO_TITLE}`;
    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({ title: APP_BRAND_NAME, text: shareText, url: shareUrl });
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(`${shareText}\n${shareUrl}`);
        showToast('অ্যাপের লিংক কপি হয়েছে! বন্ধুদের সাথে শেয়ার করুন।');
        return;
      }
    } catch {
      // User cancelled share or clipboard blocked
    }
    showToast('অ্যাপের ঠিকানা কপি করে বন্ধুদের সাথে শেয়ার করুন।');
  }, [showToast]);

  async function handleCreatePromotion(data: NewPromotionInput) {
    if (!isAdmin) {
      showToast('শুধুমাত্র সুপার এডমিন প্রচার বা বিজ্ঞাপন যুক্ত করতে পারবেন।');
      return;
    }
    const cleanPriority = Math.max(1, Math.min(100, Math.round(Number(data.priority) || 50)));
    const payload = {
      title: data.title.trim().slice(0, 120),
      message: (data.message || '').trim().slice(0, 300),
      ctaLabel: (data.ctaLabel || 'বিস্তারিত দেখুন').trim().slice(0, 40),
      ctaUrl: (data.ctaUrl || '').trim().slice(0, 300),
      imageUrl: (data.imageUrl || '').trim(),
      placement: data.placement,
      kind: data.kind,
      sponsorName: (data.sponsorName || '').trim().slice(0, 100),
      theme: data.theme,
      priority: cleanPriority,
      isActive: Boolean(data.isActive),
      startDate: (data.startDate || '').trim().slice(0, 20),
      endDate: (data.endDate || '').trim().slice(0, 20),
      updatedAt: serverTimestamp(),
    };
    try {
      const ref = await addDoc(collection(db, 'promotions'), payload);
      setPromotions((prev) => [
        { id: ref.id, ...payload, updatedAt: new Date().toISOString() },
        ...prev,
      ]);
      showToast('নতুন প্রচার/বিজ্ঞাপন সফলভাবে প্রকাশিত হয়েছে!');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'promotions');
    }
  }

  async function handleUpdatePromotion(id: string, patch: Partial<NewPromotionInput>) {
    if (!isAdmin) {
      showToast('শুধুমাত্র সুপার এডমিন প্রচার বা বিজ্ঞাপন আপডেট করতে পারবেন।');
      return;
    }
    const current = promotions.find((p) => p.id === id);
    if (!current) return;
    const merged = { ...current, ...patch };
    const payload = {
      title: merged.title.trim().slice(0, 120),
      message: (merged.message || '').trim().slice(0, 300),
      ctaLabel: (merged.ctaLabel || 'বিস্তারিত দেখুন').trim().slice(0, 40),
      ctaUrl: (merged.ctaUrl || '').trim().slice(0, 300),
      imageUrl: (merged.imageUrl || '').trim(),
      placement: merged.placement,
      kind: merged.kind,
      sponsorName: (merged.sponsorName || '').trim().slice(0, 100),
      theme: merged.theme,
      priority: Math.max(1, Math.min(100, Math.round(Number(merged.priority) || 50))),
      isActive: Boolean(merged.isActive),
      startDate: (merged.startDate || '').trim().slice(0, 20),
      endDate: (merged.endDate || '').trim().slice(0, 20),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'promotions', id), payload);
      setPromotions((prev) =>
        prev.map((p) => (p.id === id ? { id, ...payload, updatedAt: new Date().toISOString() } : p))
      );
      showToast('প্রচার/বিজ্ঞাপন আপডেট হয়েছে!');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `promotions/${id}`);
    }
  }

  async function handleDeletePromotion(id: string) {
    if (!isAdmin) {
      showToast('শুধুমাত্র সুপার এডমিন প্রচার বা বিজ্ঞাপন মুছতে পারবেন।');
      return;
    }
    try {
      await deleteDoc(doc(db, 'promotions', id));
      setPromotions((prev) => prev.filter((p) => p.id !== id));
      showToast('প্রচার/বিজ্ঞাপন মুছে ফেলা হয়েছে।');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `promotions/${id}`);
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
      showToast('এই ডিভাইসে সংরক্ষিত হয়েছে!');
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

  // Offers CRUD handlers
  async function handleAddOffer(data: NewOfferInput) {
    if (!user) return;
    if (!isAdmin) {
      const gate = checkActionCooldown('create_offer', 10_000);
      if (!gate.allowed) {
        showToast(`স্প্যাম সুরক্ষা: অনুগ্রহ করে ${toBengaliDigits(gate.waitSeconds)} সেকেন্ড অপেক্ষা করুন।`);
        return;
      }
    }
    const cleanUrl = normalizeHttpUrl(data.externalUrl);
    const payload: Record<string, unknown> = {
      title: data.title.trim().slice(0, 180),
      badge: data.badge,
      institutionName: data.institutionName.trim().slice(0, 160),
      area: (data.area || '').trim().slice(0, 100),
      summary: data.summary.trim().slice(0, 320),
      details: data.details.trim().slice(0, 3000),
      isPaid: Boolean(isAdmin && data.isPaid),
      isPinnedTicker: Boolean(isAdmin && data.isPinnedTicker),
      isActive: true,
      status: isAdmin ? 'approved' : 'pending',
      ownerId: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (data.institutionId) payload.institutionId = data.institutionId.slice(0, 128);
    if (data.promoCode) payload.promoCode = data.promoCode.trim().slice(0, 40);
    if (typeof data.originalFee === 'number') payload.originalFee = data.originalFee;
    if (typeof data.offerFee === 'number') payload.offerFee = data.offerFee;
    if (data.validUntil) payload.validUntil = data.validUntil.trim().slice(0, 60);
    if (data.phone) payload.phone = data.phone.trim().slice(0, 40);
    if (data.whatsapp) payload.whatsapp = data.whatsapp.trim().slice(0, 40);
    if (cleanUrl) payload.externalUrl = cleanUrl;

    try {
      const ref = await addDocWithTokenRetry('offers', payload);
      setRemoteOffers((prev) => [
        {
          id: ref.id,
          ...data,
          externalUrl: cleanUrl,
          isPaid: Boolean(isAdmin && data.isPaid),
          isPinnedTicker: Boolean(isAdmin && data.isPinnedTicker),
          isActive: true,
          status: isAdmin ? 'approved' : 'pending',
          ownerId: user.uid,
        },
        ...prev,
      ]);
      showToast(
        isAdmin
          ? 'অফার/নোটিশ সফলভাবে প্রকাশিত হয়েছে!'
          : 'অফার আবেদন জমা হয়েছে! অনুমোদনের পর প্রকাশ পাবে।'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'offers');
    }
  }

  async function handleApproveOffer(offer: OfferItem) {
    if (!isAdmin || offer.isSample) return;
    try {
      await updateDoc(doc(db, 'offers', offer.id), {
        status: 'approved',
        updatedAt: serverTimestamp(),
      });
      setRemoteOffers((prev) =>
        prev.map((o) => (o.id === offer.id ? { ...o, status: 'approved' } : o))
      );
      showToast('অফারটি অনুমোদন করা হয়েছে!');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `offers/${offer.id}`);
    }
  }

  async function handleEditOffer(offer: OfferItem, data: NewOfferInput) {
    if (!isAdmin) return;
    const cleanPatch: Partial<OfferItem> = {
      title: data.title.trim().slice(0, 180),
      badge: data.badge,
      institutionId: data.institutionId || '',
      institutionName: data.institutionName.trim().slice(0, 160),
      area: (data.area || '').trim().slice(0, 100),
      summary: data.summary.trim().slice(0, 320),
      details: data.details.trim().slice(0, 3000),
      promoCode: (data.promoCode || '').trim().toUpperCase().slice(0, 40),
      originalFee: data.originalFee ?? 0,
      offerFee: data.offerFee ?? 0,
      validUntil: (data.validUntil || '').trim().slice(0, 60),
      phone: (data.phone || '').trim().slice(0, 40),
      whatsapp: (data.whatsapp || data.phone || '').trim().slice(0, 40),
      externalUrl: normalizeHttpUrl(data.externalUrl || '').slice(0, 500),
      isPaid: Boolean(data.isPaid),
      isPinnedTicker: Boolean(data.isPinnedTicker),
    };
    if (offer.isSample || offer.id.startsWith('sample-')) {
      await editSampleItem('offers', offer.id, cleanPatch);
      if (activeOffer?.id === offer.id) {
        setActiveOffer({ ...offer, ...cleanPatch, isSample: true });
      }
      return;
    }
    try {
      await updateDoc(doc(db, 'offers', offer.id), {
        ...cleanPatch,
        updatedAt: serverTimestamp(),
      });
      setRemoteOffers((prev) =>
        prev.map((o) => (o.id === offer.id ? { ...o, ...cleanPatch } : o))
      );
      if (activeOffer?.id === offer.id) {
        setActiveOffer({ ...offer, ...cleanPatch });
      }
      showToast('অফারটি সফলভাবে আপডেট হয়েছে!');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `offers/${offer.id}`);
    }
  }

  async function handleToggleOfferPin(offer: OfferItem) {
    if (!isAdmin) return;
    const nextPinned = !offer.isPinnedTicker;
    if (offer.isSample || offer.id.startsWith('sample-')) {
      await editSampleItem('offers', offer.id, { isPinnedTicker: nextPinned });
      return;
    }
    try {
      await updateDoc(doc(db, 'offers', offer.id), {
        isPinnedTicker: nextPinned,
        updatedAt: serverTimestamp(),
      });
      setRemoteOffers((prev) =>
        prev.map((o) => (o.id === offer.id ? { ...o, isPinnedTicker: nextPinned } : o))
      );
      showToast(nextPinned ? 'চলমান বারে পিন করা হয়েছে!' : 'চলমান বার থেকে সরানো হয়েছে।');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `offers/${offer.id}`);
    }
  }

  async function handleDeleteOffer(offerId: string) {
    if (offerId.startsWith('sample-')) {
      if (!isAdmin) return;
      await hideSampleItem('offers', offerId);
      if (activeOffer?.id === offerId) setActiveOffer(null);
      return;
    }
    try {
      await deleteDoc(doc(db, 'offers', offerId));
      setRemoteOffers((prev) => prev.filter((o) => o.id !== offerId));
      if (activeOffer?.id === offerId) setActiveOffer(null);
      showToast('অফারটি মুছে ফেলা হয়েছে।');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `offers/${offerId}`);
    }
  }

  const NAV_THEME: Record<
    AppTab,
    {
      desktopActive: string;
      desktopIdle: string;
      adminIdle: string;
      mobileActive: string;
      mobileDot: string;
      drawerActive: string;
      drawerIcon: string;
      drawerHover: string;
    }
  > = {
    directory: {
      desktopActive: 'bg-gradient-to-r from-teal-700 to-emerald-600 text-white shadow-sm shadow-teal-700/30 font-bold reh-nav-active',
      desktopIdle: 'text-teal-800 dark:text-teal-300 hover:bg-teal-100/80 dark:hover:bg-teal-950/60',
      adminIdle: 'text-teal-200/90 hover:bg-teal-500/20 hover:text-teal-100',
      mobileActive: 'bg-teal-100/90 dark:bg-teal-950/70 text-teal-800 dark:text-teal-200 font-bold ring-1 ring-teal-500/30',
      mobileDot: 'bg-teal-600',
      drawerActive: 'bg-teal-50 dark:bg-teal-950/45 border-teal-500 ring-1 ring-teal-500/40',
      drawerIcon: 'bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-200',
      drawerHover: 'hover:border-teal-400',
    },
    offers: {
      desktopActive: 'bg-gradient-to-r from-purple-700 to-fuchsia-600 text-white shadow-sm shadow-purple-700/30 font-bold reh-nav-active',
      desktopIdle: 'text-purple-800 dark:text-purple-300 hover:bg-purple-100/80 dark:hover:bg-purple-950/60',
      adminIdle: 'text-purple-200/90 hover:bg-purple-500/20 hover:text-purple-100',
      mobileActive: 'bg-purple-100/90 dark:bg-purple-950/70 text-purple-800 dark:text-purple-200 font-bold ring-1 ring-purple-500/30',
      mobileDot: 'bg-fuchsia-600',
      drawerActive: 'bg-purple-50 dark:bg-purple-950/45 border-purple-500 ring-1 ring-purple-500/40',
      drawerIcon: 'bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-200',
      drawerHover: 'hover:border-purple-400',
    },
    mess: {
      desktopActive: 'bg-gradient-to-r from-sky-700 to-cyan-600 text-white shadow-sm shadow-sky-700/30 font-bold reh-nav-active',
      desktopIdle: 'text-sky-800 dark:text-sky-300 hover:bg-sky-100/80 dark:hover:bg-sky-950/60',
      adminIdle: 'text-sky-200/90 hover:bg-sky-500/20 hover:text-sky-100',
      mobileActive: 'bg-sky-100/90 dark:bg-sky-950/70 text-sky-800 dark:text-sky-200 font-bold ring-1 ring-sky-500/30',
      mobileDot: 'bg-sky-500',
      drawerActive: 'bg-sky-50 dark:bg-sky-950/45 border-sky-500 ring-1 ring-sky-500/40',
      drawerIcon: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200',
      drawerHover: 'hover:border-sky-400',
    },
    house: {
      desktopActive: 'bg-gradient-to-r from-slate-800 to-slate-700 text-amber-300 shadow-sm shadow-slate-900/35 font-bold reh-nav-active ring-1 ring-amber-400/50',
      desktopIdle: 'text-slate-800 dark:text-amber-200/90 hover:bg-amber-100/70 dark:hover:bg-slate-800/80',
      adminIdle: 'text-amber-200/90 hover:bg-amber-500/20 hover:text-amber-100',
      mobileActive: 'bg-slate-800 dark:bg-amber-500/20 text-amber-300 dark:text-amber-200 font-bold ring-1 ring-amber-400/50',
      mobileDot: 'bg-amber-500',
      drawerActive: 'bg-amber-50 dark:bg-slate-800/80 border-amber-500 ring-1 ring-amber-500/40',
      drawerIcon: 'bg-slate-800 text-amber-300 dark:bg-amber-500/20 dark:text-amber-200',
      drawerHover: 'hover:border-amber-400',
    },
    food: {
      desktopActive: 'bg-gradient-to-r from-orange-600 to-amber-500 text-white shadow-sm shadow-orange-600/30 font-bold reh-nav-active',
      desktopIdle: 'text-orange-800 dark:text-orange-300 hover:bg-orange-100/80 dark:hover:bg-orange-950/60',
      adminIdle: 'text-orange-200/90 hover:bg-orange-500/20 hover:text-orange-100',
      mobileActive: 'bg-orange-100/90 dark:bg-orange-950/70 text-orange-800 dark:text-orange-200 font-bold ring-1 ring-orange-500/30',
      mobileDot: 'bg-orange-500',
      drawerActive: 'bg-orange-50 dark:bg-orange-950/45 border-orange-500 ring-1 ring-orange-500/40',
      drawerIcon: 'bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-200',
      drawerHover: 'hover:border-orange-400',
    },
    compare: {
      desktopActive: 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-600/30 font-bold reh-nav-active',
      desktopIdle: 'text-indigo-800 dark:text-indigo-300 hover:bg-indigo-100/80 dark:hover:bg-indigo-950/60',
      adminIdle: 'text-indigo-200/90 hover:bg-indigo-500/20 hover:text-indigo-100',
      mobileActive: 'bg-indigo-100/90 dark:bg-indigo-950/70 text-indigo-800 dark:text-indigo-200 font-bold ring-1 ring-indigo-500/30',
      mobileDot: 'bg-indigo-500',
      drawerActive: 'bg-indigo-50 dark:bg-indigo-950/45 border-indigo-500 ring-1 ring-indigo-500/40',
      drawerIcon: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200',
      drawerHover: 'hover:border-indigo-400',
    },
    notes: {
      desktopActive: 'bg-gradient-to-r from-emerald-700 to-green-600 text-white shadow-sm shadow-emerald-700/30 font-bold reh-nav-active',
      desktopIdle: 'text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100/80 dark:hover:bg-emerald-950/60',
      adminIdle: 'text-emerald-200/90 hover:bg-emerald-500/20 hover:text-emerald-100',
      mobileActive: 'bg-emerald-100/90 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-200 font-bold ring-1 ring-emerald-500/30',
      mobileDot: 'bg-emerald-600',
      drawerActive: 'bg-emerald-50 dark:bg-emerald-950/45 border-emerald-500 ring-1 ring-emerald-500/40',
      drawerIcon: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200',
      drawerHover: 'hover:border-emerald-400',
    },
    generator: {
      desktopActive: 'bg-gradient-to-r from-blue-700 to-indigo-600 text-white shadow-sm shadow-blue-700/30 font-bold reh-nav-active',
      desktopIdle: 'text-blue-800 dark:text-blue-300 hover:bg-blue-100/80 dark:hover:bg-blue-950/60',
      adminIdle: 'text-blue-200/90 hover:bg-blue-500/20 hover:text-blue-100',
      mobileActive: 'bg-blue-100/90 dark:bg-blue-950/70 text-blue-800 dark:text-blue-200 font-bold ring-1 ring-blue-500/30',
      mobileDot: 'bg-blue-600',
      drawerActive: 'bg-blue-50 dark:bg-blue-950/45 border-blue-500 ring-1 ring-blue-500/40',
      drawerIcon: 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200',
      drawerHover: 'hover:border-blue-400',
    },
    news: {
      desktopActive: 'bg-gradient-to-r from-rose-700 to-pink-600 text-white shadow-sm shadow-rose-700/30 font-bold reh-nav-active',
      desktopIdle: 'text-rose-800 dark:text-rose-300 hover:bg-rose-100/80 dark:hover:bg-rose-950/60',
      adminIdle: 'text-rose-200/90 hover:bg-rose-500/20 hover:text-rose-100',
      mobileActive: 'bg-rose-100/90 dark:bg-rose-950/70 text-rose-800 dark:text-rose-200 font-bold ring-1 ring-rose-500/30',
      mobileDot: 'bg-rose-600',
      drawerActive: 'bg-rose-50 dark:bg-rose-950/45 border-rose-500 ring-1 ring-rose-500/40',
      drawerIcon: 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-200',
      drawerHover: 'hover:border-rose-400',
    },
    admission: {
      desktopActive: 'bg-gradient-to-r from-[#0F3D5E] to-[#136F8A] text-white shadow-sm shadow-cyan-900/35 font-bold reh-nav-active',
      desktopIdle: 'text-[#0F3D5E] dark:text-cyan-300 hover:bg-cyan-100/80 dark:hover:bg-cyan-950/60',
      adminIdle: 'text-cyan-200/90 hover:bg-cyan-500/20 hover:text-cyan-100',
      mobileActive: 'bg-[#0F3D5E]/15 dark:bg-cyan-950/75 text-[#0F3D5E] dark:text-cyan-200 font-bold ring-1 ring-cyan-700/35',
      mobileDot: 'bg-emerald-500',
      drawerActive: 'bg-cyan-50 dark:bg-cyan-950/45 border-[#0F3D5E] ring-1 ring-cyan-700/40',
      drawerIcon: 'bg-[#0F3D5E] text-white dark:bg-cyan-800 dark:text-cyan-100',
      drawerHover: 'hover:border-cyan-600',
    },
    doctors: {
      desktopActive: 'bg-gradient-to-r from-cyan-700 to-teal-600 text-white shadow-sm shadow-cyan-700/30 font-bold reh-nav-active',
      desktopIdle: 'text-cyan-800 dark:text-cyan-300 hover:bg-cyan-100/80 dark:hover:bg-cyan-950/60',
      adminIdle: 'text-cyan-200/90 hover:bg-cyan-500/20 hover:text-cyan-100',
      mobileActive: 'bg-cyan-100/90 dark:bg-cyan-950/70 text-cyan-800 dark:text-cyan-200 font-bold ring-1 ring-cyan-500/30',
      mobileDot: 'bg-cyan-600',
      drawerActive: 'bg-cyan-50 dark:bg-cyan-950/45 border-cyan-500 ring-1 ring-cyan-500/40',
      drawerIcon: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-950 dark:text-cyan-200',
      drawerHover: 'hover:border-cyan-400',
    },
    hub: {
      desktopActive: 'bg-gradient-to-r from-teal-700 to-emerald-600 text-white shadow-sm shadow-emerald-700/30 font-bold reh-nav-active',
      desktopIdle: 'text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100/80 dark:hover:bg-emerald-950/60',
      adminIdle: 'text-emerald-200/90 hover:bg-emerald-500/20 hover:text-emerald-100',
      mobileActive: 'bg-emerald-100/90 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-200 font-bold ring-1 ring-emerald-500/30',
      mobileDot: 'bg-emerald-600',
      drawerActive: 'bg-emerald-50 dark:bg-emerald-950/45 border-emerald-500 ring-1 ring-emerald-500/40',
      drawerIcon: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200',
      drawerHover: 'hover:border-emerald-400',
    },
  };

  // Keep News inaccessible when permanently hidden by Super Admin
  useEffect(() => {
    if (!loadingCatalog && !isNewsMenuActive && activeTab === 'news') {
      setActiveTab('directory');
    }
  }, [loadingCatalog, isNewsMenuActive, activeTab, setActiveTab]);

  // Keep Compare scoped cleanly inside Directory
  useEffect(() => {
    if (activeTab !== 'directory' && showDirectoryCompare) {
      setShowDirectoryCompare(false);
    }
  }, [activeTab, showDirectoryCompare]);

  const navItems: {
    id: AppTab;
    label: string;
    shortLabel: string;
    desc: string;
    icon: typeof Building2;
  }[] = [
    { id: 'directory', label: getMenuLabel(siteSettings, 'directory'), shortLabel: getMenuLabel(siteSettings, 'directory'), desc: 'কোচিং, স্কুল, কলেজ ও শিক্ষক', icon: Building2 },
    { id: 'offers', label: getMenuLabel(siteSettings, 'offers'), shortLabel: getMenuLabel(siteSettings, 'offers'), desc: 'ডিসকাউন্ট, প্যাকেজ ও নোটিশ', icon: Flame },
    { id: 'admission', label: getMenuLabel(siteSettings, 'admission'), shortLabel: getMenuLabel(siteSettings, 'admission'), desc: 'পাবলিক ভার্সিটি ও বোর্ড ফরম পূরণ', icon: GraduationCap },
    { id: 'notes', label: getMenuLabel(siteSettings, 'notes'), shortLabel: getMenuLabel(siteSettings, 'notes'), desc: 'লেকচার শীট ও সরাসরি PDF', icon: BookOpen },
    { id: 'generator', label: getMenuLabel(siteSettings, 'generator'), shortLabel: getMenuLabel(siteSettings, 'generator'), desc: 'শুধুমাত্র প্রো ইউজার (A4/A3)', icon: FileText },
    { id: 'doctors', label: getMenuLabel(siteSettings, 'doctors'), shortLabel: getMenuLabel(siteSettings, 'doctors'), desc: 'বিশেষজ্ঞ ডাক্তার, চেম্বার ও মোবাইল নং', icon: Stethoscope },
    { id: 'mess', label: getMenuLabel(siteSettings, 'mess'), shortLabel: getMenuLabel(siteSettings, 'mess'), desc: 'ছাত্র-ছাত্রী মেস, ভাড়া ও সুবিধা', icon: Home },
    { id: 'house', label: getMenuLabel(siteSettings, 'house'), shortLabel: getMenuLabel(siteSettings, 'house'), desc: 'ফ্ল্যাট, ব্যাচেলর ও সাবলেট টু-লেট', icon: Building },
    { id: 'food', label: getMenuLabel(siteSettings, 'food'), shortLabel: getMenuLabel(siteSettings, 'food'), desc: 'সেরা খাবার, লোকেশন ও মেনু দাম', icon: UtensilsCrossed },
    ...(isNewsMenuActive
      ? [{ id: 'news' as AppTab, label: getMenuLabel(siteSettings, 'news'), shortLabel: getMenuLabel(siteSettings, 'news'), desc: 'ভর্তি, রুটিন ও ক্যাম্পাস আপডেট', icon: Newspaper }]
      : []),
  ];

  const mobilePrimaryItems = navItems.slice(0, mobileVisibleCount);
  const mobileOverflowItems = navItems.slice(mobileVisibleCount);
  const isOverflowTabActive = mobileOverflowItems.some((i) => i.id === activeTab);
  const activeOverflowTheme = isOverflowTabActive ? NAV_THEME[activeTab] : null;
  const activeNavIndicator = NAV_INDICATOR_STYLE[activeTab];

  // Dynamic sliding indicator measurement for Desktop Navigation Bar
  useLayoutEffect(() => {
    const updateDesktopIndicator = () => {
      const navEl = desktopNavRef.current;
      const btnEl = desktopTabBtnRefs.current[activeTab];
      if (!navEl || !btnEl || navEl.offsetParent === null) return;
      const navRect = navEl.getBoundingClientRect();
      const btnRect = btnEl.getBoundingClientRect();
      const left = Math.round(btnRect.left - navRect.left + navEl.scrollLeft + 8);
      const width = Math.max(20, Math.round(btnRect.width - 16));
      setDesktopIndicator({ left, width, ready: true });
    };
    updateDesktopIndicator();
    const raf = window.requestAnimationFrame(updateDesktopIndicator);
    window.addEventListener('resize', updateDesktopIndicator);
    const ro =
      typeof ResizeObserver !== 'undefined' && desktopNavRef.current
        ? new ResizeObserver(updateDesktopIndicator)
        : null;
    if (ro && desktopNavRef.current) ro.observe(desktopNavRef.current);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', updateDesktopIndicator);
      ro?.disconnect();
    };
  }, [activeTab, siteSettings.menuLabels, isAdmin, isNewsMenuActive]);

  // Dynamic sliding indicator measurement for Mobile Bottom Navigation Bar
  useLayoutEffect(() => {
    const updateMobileIndicator = () => {
      const navEl = mobileBottomNavRef.current;
      const targetKey: AppTab | '__more__' = isOverflowTabActive ? '__more__' : activeTab;
      const btnEl = mobileTabBtnRefs.current[targetKey];
      if (!navEl || !btnEl || navEl.offsetParent === null) return;
      const navRect = navEl.getBoundingClientRect();
      const btnRect = btnEl.getBoundingClientRect();
      const left = Math.round(btnRect.left - navRect.left + 10);
      const width = Math.max(18, Math.round(btnRect.width - 20));
      setMobileIndicator({ left, width, ready: true });
    };
    updateMobileIndicator();
    const raf = window.requestAnimationFrame(updateMobileIndicator);
    window.addEventListener('resize', updateMobileIndicator);
    const ro =
      typeof ResizeObserver !== 'undefined' && mobileBottomNavRef.current
        ? new ResizeObserver(updateMobileIndicator)
        : null;
    if (ro && mobileBottomNavRef.current) ro.observe(mobileBottomNavRef.current);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', updateMobileIndicator);
      ro?.disconnect();
    };
  }, [activeTab, isOverflowTabActive, mobileVisibleCount, siteSettings.menuLabels]);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    selectedCategory !== 'all' ||
    selectedArea !== 'সকল এলাকা';

  return (
    <div
      data-admin-mode={isAdmin ? 'true' : 'false'}
      className={`min-h-[100dvh] w-full overflow-x-clip flex flex-col transition-colors ${
        isAdmin
          ? 'bg-[#14100B] text-slate-900 dark:text-amber-50'
          : 'bg-[#0F2421] text-slate-900 dark:text-slate-100'
      }`}
    >
      <div
        className={`flex-1 w-full overflow-x-clip flex flex-col ${
          isAdmin ? 'bg-[#FAF5E9] dark:bg-[#120F0A]' : 'bg-[#F6F9F8] dark:bg-[#0B1211]'
        }`}
      >
      {/* Distinct Super Admin Command Ribbon (exact requested text only) */}
      {isAdmin && (
        <div className="no-print bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 text-slate-950 border-b border-amber-600/35 shadow-sm">
          <div className="max-w-7xl mx-auto px-4 md:px-6 py-1.5 flex items-center justify-center">
            <span className="inline-flex items-center gap-2 text-[11px] sm:text-xs font-extrabold tracking-wide">
              <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-slate-950 text-amber-300 shadow-xs shrink-0">
                <ShieldCheck className="w-3.5 h-3.5" />
              </span>
              <span className="drop-shadow-[0_1px_0_rgba(255,255,255,0.45)]">
                Super Admin Mode — Full Access Granted
              </span>
              <span className="hidden sm:inline-block w-2 h-2 rounded-full bg-emerald-700 ring-2 ring-white/70 animate-pulse" />
            </span>
          </div>
        </div>
      )}

      {/* Dynamic Paid Offers, Hot Packages & Notices Ticker Bar */}
      <OffersTickerBar
        offers={allOffers}
        isAdmin={isAdmin}
        onSelectOffer={(offer) => {
          setActiveTab('offers');
          setActiveOffer(offer);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onOpenOffersTab={() => {
          setActiveTab('offers');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      {/* Top Bar Contract: distinct Dark-Gold header in Admin mode, clean Teal/White for normal users */}
      <header
        className={`no-print sticky top-0 z-30 w-full backdrop-blur-md border-b transition-colors ${
          isAdmin
            ? 'bg-[#1D1710]/95 border-amber-500/55 text-amber-50'
            : 'bg-white/95 dark:bg-[#0E1715]/95 border-slate-200 dark:border-[#1E2E2B]'
        }`}
      >
        <div className="max-w-7xl mx-auto h-14 md:h-16 px-2.5 sm:px-4 md:px-6 flex items-center justify-between gap-1.5 sm:gap-2 md:gap-4 min-w-0">
          {/* Left Logo = Smart Hub (calm always-on animation), Right Wordmark = Home */}
          <div className="inline-flex items-center gap-1.5 sm:gap-2 whitespace-nowrap min-w-0 shrink-0">
            <button
              type="button"
              onClick={() => {
                setActiveTab('hub');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              aria-label="স্মার্ট হাব খুলুন"
              aria-current={activeTab === 'hub' ? 'page' : undefined}
              title="স্মার্ট হাব খুলুন — ১২টি স্মার্ট টুল"
              className={`reh-logo-hub-btn relative inline-flex items-center justify-center w-10 h-10 sm:w-11 sm:h-11 md:w-12 md:h-12 rounded-2xl shrink-0 focus:outline-none focus-visible:ring-2 ${
                isAdmin
                  ? 'focus-visible:ring-amber-400'
                  : 'focus-visible:ring-teal-500'
              } ${
                activeTab === 'hub'
                  ? isAdmin
                    ? 'ring-1 ring-amber-400/70 bg-amber-500/15'
                    : 'ring-1 ring-teal-500/60 bg-teal-500/10 dark:bg-teal-400/10'
                  : ''
              }`}
            >
              <span
                aria-hidden="true"
                className={`reh-logo-hub-aura pointer-events-none absolute -inset-1 rounded-full ${
                  isAdmin ? 'reh-logo-hub-aura-admin' : ''
                }`}
              />
              <img
                src={`${import.meta.env.BASE_URL}logo-transparent.png`}
                alt={`${APP_BRAND_NAME} স্মার্ট হাব`}
                className={`reh-logo-hub-img relative z-10 w-10 h-9 sm:w-11 sm:h-10 md:w-12 md:h-11 object-contain shrink-0 transition-transform duration-300 ${
                  isAdmin ? 'reh-logo-hub-img-admin' : ''
                }`}
              />
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('directory');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              aria-label="হোম পেজে যান"
              title="হোম পেজে যান"
              className="group inline-flex items-center whitespace-nowrap min-w-0 shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 rounded-lg px-0.5 py-1"
            >
              <span
                className={`font-display text-[13.5px] min-[390px]:text-[15px] sm:text-lg md:text-xl font-bold tracking-tight truncate reh-brand-wordmark ${
                  isAdmin ? 'reh-brand-wordmark-admin' : ''
                }`}
              >
                {APP_BRAND_NAME}
              </span>
            </button>
          </div>

          {/* Desktop Smart Interactive Pill Navigation (Clean solid fill, zero golden borders, tight-fit non-truncating) */}
          <nav
            ref={desktopNavRef}
            aria-label="প্রধান নেভিগেশন"
            className={`relative hidden lg:flex items-center gap-0.5 xl:gap-1 p-1 rounded-2xl border overflow-x-auto no-scrollbar max-w-full ${
              isAdmin
                ? 'bg-black/30 border-amber-500/20'
                : 'bg-slate-100/90 dark:bg-[#142220] border-slate-200/80 dark:border-[#223532]'
            }`}
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              const theme = NAV_THEME[item.id];
              const activeCls = theme.desktopActive;
              const idleCls = isAdmin ? theme.adminIdle : theme.desktopIdle;
              return (
                <button
                  key={item.id}
                  ref={(el) => {
                    desktopTabBtnRefs.current[item.id] = el;
                  }}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => {
                    setActiveTab(item.id);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className={`reh-nav-btn relative px-2.5 xl:px-3 py-1.5 rounded-xl text-[12px] xl:text-[13px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all ${
                    active ? activeCls : idleCls
                  }`}
                >
                  <Icon className="reh-nav-icon w-3.5 h-3.5 shrink-0" />
                  <span className="whitespace-nowrap shrink-0">{item.label}</span>
                  {item.id === 'generator' && !hasProAccess && (
                    <Crown className="w-3 h-3 text-amber-500 shrink-0" aria-label="প্রো ফিচার" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right Actions (compact on narrow phones so zero horizontal overflow) */}
          <div className="flex items-center gap-1 sm:gap-1.5 md:gap-2 shrink-0">
            {!isAdmin && (
              <button
                type="button"
                onClick={() => setShowPaymentModal(true)}
                aria-label="প্রো প্ল্যান"
                className="min-h-[34px] sm:min-h-[38px] px-2 sm:px-3 rounded-xl border border-amber-400/70 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <Crown className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">প্রো</span>
              </button>
            )}

            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setAdminInitialTab('pending');
                  setShowAdminPanel(true);
                }}
                aria-label="কন্ট্রোল প্যানেল"
                title="কন্ট্রোল প্যানেল"
                className="relative min-h-[34px] min-w-[34px] sm:min-h-[38px] sm:min-w-[38px] px-1.5 sm:px-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold inline-flex items-center justify-center gap-1 whitespace-nowrap shrink-0 shadow-sm"
              >
                <ShieldCheck className="w-4 h-4" />
                {adminPendingCount > 0 && (
                  <span className="min-w-[16px] h-[16px] px-1 rounded-full bg-rose-600 text-white text-[9.5px] font-bold flex items-center justify-center tabular-nums">
                    {toBengaliDigits(adminPendingCount)}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowGlobalSearch(true)}
              aria-label="ইউনিভার্সাল স্মার্ট সার্চ"
              title="পুরো অ্যাপে মুহূর্তেই খুঁজুন (Ctrl+K)"
              className={`min-h-[34px] sm:min-h-[38px] px-2 sm:px-2.5 flex items-center justify-center gap-1.5 rounded-xl shrink-0 transition-colors border ${
                isAdmin
                  ? 'border-amber-400/35 bg-white/10 text-amber-100 hover:bg-white/20'
                  : 'border-slate-200 dark:border-[#243734] bg-slate-100/90 dark:bg-[#192825] text-slate-700 dark:text-slate-200 hover:bg-teal-50 dark:hover:bg-[#213531]'
              }`}
            >
              <Search className="w-4 h-4 text-teal-700 dark:text-teal-300" />
              <span className="hidden lg:inline text-[11px] font-semibold">খুঁজুন</span>
              <span className="hidden xl:inline text-[9.5px] font-bold px-1 py-0.5 rounded bg-white/80 dark:bg-[#0E1715] text-slate-500 dark:text-slate-400 border border-slate-200/80 dark:border-[#2B403C]">
                Ctrl K
              </span>
            </button>

            <button
              type="button"
              onClick={() => setDarkMode((v) => !v)}
              aria-label={darkMode ? 'ডে মোড চালু করুন' : 'নাইট মোড চালু করুন'}
              className={`min-h-[34px] min-w-[34px] sm:min-h-[38px] sm:min-w-[38px] flex items-center justify-center rounded-xl shrink-0 transition-colors ${
                isAdmin
                  ? 'text-amber-200 hover:bg-white/10'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1C2B28]'
              }`}
            >
              {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            </button>

            {user ? (
              <button
                type="button"
                onClick={() => setShowProfileModal(true)}
                title={effectiveDisplayName}
                className={`min-h-[34px] sm:min-h-[38px] px-1.5 sm:px-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                  isAdmin
                    ? 'bg-amber-500/20 border border-amber-400/50 text-amber-100 hover:bg-amber-500/30'
                    : 'bg-slate-100 dark:bg-[#1C2B28] hover:bg-slate-200 dark:hover:bg-[#243734]'
                }`}
              >
                {effectivePhotoURL ? (
                  <img
                    src={effectivePhotoURL}
                    alt={effectiveDisplayName}
                    referrerPolicy="no-referrer"
                    className={`w-6 h-6 rounded-full object-cover shrink-0 ${isAdmin ? 'ring-2 ring-amber-400' : 'ring-1 ring-teal-500/40'}`}
                  />
                ) : (
                  <span className="w-6 h-6 rounded-full bg-teal-700 text-white text-[11px] font-bold inline-flex items-center justify-center shrink-0">
                    {effectiveDisplayName[0] || 'U'}
                  </span>
                )}
                <span className="hidden min-[400px]:inline max-w-[54px] sm:max-w-[96px] truncate">
                  {effectiveDisplayName.split(' ')[0] || 'প্রোফাইল'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleLogin}
                className="btn-cta-hover min-h-[34px] sm:min-h-[38px] px-2.5 sm:px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" />
                লগিন
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 md:px-6 pt-5 md:pt-8 space-y-6">
        {isAdmin &&
          autoExamAdminOverview?.isPreExamNoticeWindow &&
          autoExamAdminOverview.todayExam &&
          !autoExamAdminOverview.todayExam.isCancelled &&
          (() => {
            const ex = autoExamAdminOverview.todayExam;
            const remSec = Math.max(0, Math.floor((ex.startAtMs - autoNoticeClockMs) / 1000));
            const mm = Math.floor(remSec / 60);
            const ss = remSec % 60;
            return (
              <div className="rounded-2xl border border-amber-300/80 dark:border-amber-700/60 bg-gradient-to-r from-amber-50 via-orange-50/80 to-teal-50/70 dark:from-amber-950/50 dark:via-[#1D1B14] dark:to-teal-950/40 px-4 py-3.5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center shrink-0">
                    <Bell className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-extrabold text-amber-800 dark:text-amber-300">
                        সুপার এডমিন প্রাক-পরীক্ষা নোটিশ
                      </span>
                      <span className="text-xs font-bold tabular-nums text-teal-800 dark:text-teal-300">
                        শুরু হতে বাকি {toBengaliDigits(mm)} মি. {toBengaliDigits(String(ss).padStart(2, '0'))} সে.
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                      {ex.title} · {ex.classLevel}
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                      {ex.subject} · মান: {ex.difficultyLabel || 'মাঝারি কঠিন'} · প্রশ্ন: {toBengaliDigits(ex.questions.length || ex.totalMarks)}টি
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setDailyQuizInitialTab('exam_admin');
                      setShowDailyQuizModal(true);
                    }}
                    className="min-h-[36px] px-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    এডিট / পরিবর্তন
                  </button>
                  <button
                    type="button"
                    disabled={autoNoticeBusy}
                    onClick={async () => {
                      setAutoNoticeBusy(true);
                      try {
                        await handleRegenerateAutoExam(autoExamAdminOverview.todayDateKey);
                      } catch (err) {
                        showToast(err instanceof Error ? err.message : 'প্রশ্ন বদলানো যায়নি।');
                      } finally {
                        setAutoNoticeBusy(false);
                      }
                    }}
                    className="min-h-[36px] px-3 rounded-xl border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#13201E] text-xs font-bold text-slate-800 dark:text-slate-100 inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${autoNoticeBusy ? 'animate-spin' : ''}`} />
                    প্রশ্ন বদলান
                  </button>
                  <button
                    type="button"
                    disabled={autoNoticeBusy}
                    onClick={async () => {
                      setAutoNoticeBusy(true);
                      try {
                        await handleOverrideAutoExam({
                          dateKey: autoExamAdminOverview.todayDateKey,
                          isCancelled: true,
                        });
                      } catch (err) {
                        showToast(err instanceof Error ? err.message : 'বাতিল করা যায়নি।');
                      } finally {
                        setAutoNoticeBusy(false);
                      }
                    }}
                    className="min-h-[36px] px-3 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 text-xs font-bold text-rose-700 dark:text-rose-300 inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Ban className="w-3.5 h-3.5" />
                    বাতিল করুন
                  </button>
                </div>
              </div>
            );
          })()}
        {activeTab === 'directory' && (
          <div className="space-y-6">
            {/* Hero Feature Banner */}
            <section className="relative overflow-hidden rounded-3xl bg-teal-950 text-white min-h-[240px] md:min-h-[290px] flex items-end">
              <img
                src={siteSettings.heroImageUrl || IMAGE_ASSETS.hero}
                alt={siteSettings.heroTitle || 'রাজশাহী শহরের শিক্ষাপ্রতিষ্ঠান'}
                referrerPolicy="no-referrer"
                className="absolute inset-0 h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/88 via-black/52 to-black/22" />
              <div className="relative z-10 w-full p-5 sm:p-7 md:p-10 flex flex-col md:flex-row md:items-end justify-between gap-5">
                <div className="space-y-2 max-w-2xl">
                  <p className="text-xs sm:text-sm font-medium text-teal-300">
                    {APP_BRAND_NAME} · রাজশাহীর স্মার্ট শিক্ষা তথ্যভান্ডার
                  </p>
                  <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold leading-tight [text-wrap:balance]">
                    {siteSettings.heroTitle || DEFAULT_HERO_TITLE}
                  </h1>
                  <p className="text-sm text-white/85 max-w-xl leading-relaxed">
                    {siteSettings.heroSubtitle || DEFAULT_HERO_SUBTITLE}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setInstFormState({ open: true, mode: 'create', target: null })}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    প্রতিষ্ঠান / শিক্ষক যুক্ত করুন
                  </button>
                </div>
              </div>
            </section>

            {/* Non-intrusive Dismissible Top Promotional Banner */}
            <TopPromoBanner
              promotions={promotions}
              onNavigateTab={handleNavigatePromoTab}
              onOpenQuiz={handleOpenQuizPromo}
              onShareApp={() => void handleShareAppPromo()}
            />

            {/* Premium Minimal 14-Widget Smart Dashboard (Super Admin toggleable) */}
            {siteSettings.showSmartQuickAccess !== false && (
              <SmartWidgetsGrid
                institutions={institutions}
                reviews={allReviews}
                notes={allNotes}
                news={allNews}
                offers={allOffers}
                admissionOverrides={admissionOverrides}
                compareCount={compareIds.length}
                hasProAccess={hasProAccess}
                showNewsMenu={isNewsMenuActive}
                onNavigateTab={(tab) => {
                  setActiveTab(tab);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                onOpenCompare={handleOpenCompareInDirectory}
                onFilterCategory={(cat) => {
                  setSelectedCategory(cat);
                  setSelectedArea('সকল এলাকা');
                }}
                onFilterArea={(area) => {
                  setSelectedArea(area);
                  setSelectedCategory('all');
                }}
                onSelectInstitution={(inst) => handleSelectInstitution(inst)}
              />
            )}

            {/* Smart Search & Filters */}
            {/* Search Box & Area Filter */}
            <div className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
                <div className="relative md:col-span-8">
                  <Search className="w-4 h-4 text-teal-700 dark:text-teal-300 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="নাম, মোবাইল/WhatsApp, শিক্ষক, বিষয়, ফি/টাকা বা এলাকা..."
                    className="w-full min-h-[48px] pl-10 pr-10 rounded-xl border border-slate-300 dark:border-[#243734] bg-white dark:bg-[#131E1C] text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="সার্চ মুছুন"
                      className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[34px] min-w-[34px] rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1C2B28]"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <div className="md:col-span-4">
                  <AreaSelect
                    value={selectedArea}
                    onChange={setSelectedArea}
                    areas={mergedAreas}
                    includeAllOption
                    commitOnButton
                    ariaLabel="এলাকা নির্বাচন করুন"
                    wrapperClassName="w-full"
                    className="w-full min-h-[48px] rounded-xl border border-slate-200 dark:border-[#223330] bg-white dark:bg-[#131E1C] px-3 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                    inputClassName="w-full min-w-0 min-h-[48px] rounded-xl border border-teal-500 bg-white dark:bg-[#131E1C] px-3 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                    placeholder="যেকোনো এলাকা লিখুন..."
                  />
                </div>
              </div>

              {/* Category Tabs: সকল, কোচিং সেন্টার, প্রাইভেট শিক্ষক, স্কুল, কলেজ, মাদ্রাসা, বিশ্ববিদ্যালয়, অন্যান্য */}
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

            {/* Embedded Compare Workspace inside Institutions Menu */}
            {showDirectoryCompare ? (
              <Suspense fallback={<ViewLoadingFallback />}>
                <CompareView
                  institutions={comparedInstitutions}
                  reviewsByInst={reviewsByInst}
                  onRemove={(id) =>
                    setCompareIds((prev) => {
                      const next = prev.filter((x) => x !== id);
                      if (next.length === 0) setShowDirectoryCompare(false);
                      return next;
                    })
                  }
                  onClearAll={() => {
                    setCompareIds([]);
                    setShowDirectoryCompare(false);
                  }}
                  onSelectInstitution={(inst) => handleSelectInstitution(inst)}
                  onGoToDirectory={() => setShowDirectoryCompare(false)}
                />
              </Suspense>
            ) : (
              <>
                {/* Results Header + Intent Hint */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="tabular-nums font-medium">
                      {loadingCatalog
                        ? 'তথ্য লোড হচ্ছে...'
                        : `${toBengaliDigits(filteredInstitutions.length)}${hasMoreRemoteInstitutions ? '+' : ''}টি প্রতিষ্ঠান/শিক্ষক`}
                    </span>
                    {smartSearchOutput.intentHint && (
                      <span className="text-teal-700 dark:text-teal-300 font-semibold">
                        · {smartSearchOutput.intentHint}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setSelectedCategory('all');
                          setSelectedArea('সকল এলাকা');
                        }}
                        className="font-semibold text-rose-600 dark:text-rose-400 hover:underline"
                      >
                        ফিল্টার মুছুন
                      </button>
                    )}
                    {compareIds.length >= 2 ? (
                      <button
                        type="button"
                        onClick={() => {
                          setShowDirectoryCompare(true);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm transition-all"
                      >
                        <GitCompareArrows className="w-3.5 h-3.5" />
                        তুলনা দেখুন ({toBengaliDigits(compareIds.length)}) →
                      </button>
                    ) : compareIds.length === 1 ? (
                      <span className="font-medium text-indigo-700 dark:text-indigo-300">
                        ১টি নির্বাচিত · তুলনার জন্য আরও ১টি সিলেক্ট করুন
                      </span>
                    ) : null}
                  </div>
                </div>

                {/* Sticky Interactive Compare Bar inside Institutions (activates strikingly when >= 2 selected) */}
                {comparedInstitutions.length > 0 && (
                  <div
                    role="region"
                    aria-label="প্রতিষ্ঠান তুলনা বার"
                    className={`sticky top-[3.75rem] md:top-[4.25rem] z-20 rounded-2xl transition-all duration-300 ${
                      comparedInstitutions.length >= 2
                        ? 'animate-sheet-up border-2 border-indigo-400/90 bg-gradient-to-r from-[#312E81] via-[#4338CA] to-[#5B21B6] text-white px-3.5 sm:px-4 py-3 shadow-xl shadow-indigo-950/30'
                        : 'border border-slate-300 dark:border-[#243734] bg-white/95 dark:bg-[#131E1C]/95 backdrop-blur-md px-3.5 py-2.5 shadow-md text-slate-800 dark:text-slate-100'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar min-w-0">
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-extrabold whitespace-nowrap shrink-0 ${
                            comparedInstitutions.length >= 2
                              ? 'text-amber-300'
                              : 'text-indigo-700 dark:text-indigo-300'
                          }`}
                        >
                          <GitCompareArrows className="w-4 h-4 shrink-0" />
                          <span className="tabular-nums">
                            {toBengaliDigits(comparedInstitutions.length)}/৩
                          </span>
                        </span>

                        {comparedInstitutions.map((inst) => (
                          <div
                            key={inst.id}
                            className={`inline-flex items-center gap-1.5 pl-1.5 pr-1 py-1 rounded-xl text-xs font-semibold max-w-[175px] shrink-0 ${
                              comparedInstitutions.length >= 2
                                ? 'bg-white/15 border border-white/25 text-white'
                                : 'bg-slate-100 dark:bg-[#1A2825] border border-slate-200 dark:border-[#2B403C] text-slate-800 dark:text-slate-100'
                            }`}
                          >
                            <img
                              src={inst.institutionPhoto || getInstitutionImage(inst.imageKey, inst.category)}
                              alt=""
                              className="w-5 h-5 rounded-full object-cover shrink-0"
                            />
                            <span className="truncate">{inst.name}</span>
                            <button
                              type="button"
                              onClick={() => handleToggleCompare(inst.id)}
                              aria-label={`${inst.name} বাদ দিন`}
                              className={`p-0.5 rounded-md transition-colors ${
                                comparedInstitutions.length >= 2
                                  ? 'text-white/80 hover:text-white hover:bg-white/15'
                                  : 'text-slate-400 hover:text-rose-600'
                              }`}
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}

                        {comparedInstitutions.length === 1 && (
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                            + আরও ১টি প্রতিষ্ঠান সিলেক্ট করুন
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-end gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setCompareIds([]);
                            setShowDirectoryCompare(false);
                          }}
                          className={`min-h-[38px] px-2.5 rounded-xl text-xs font-semibold transition-colors ${
                            comparedInstitutions.length >= 2
                              ? 'text-indigo-100 hover:text-white hover:bg-white/10'
                              : 'text-slate-500 hover:text-rose-600 hover:bg-slate-100 dark:hover:bg-[#1C2B28]'
                          }`}
                        >
                          মুছুন
                        </button>
                        <button
                          type="button"
                          disabled={comparedInstitutions.length < 2}
                          onClick={() => {
                            setShowDirectoryCompare(true);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className={`min-h-[40px] px-4 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-all ${
                            comparedInstitutions.length >= 2
                              ? 'bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-400 hover:from-amber-300 hover:to-yellow-200 text-slate-950 shadow-lg ring-2 ring-white/40 cursor-pointer'
                              : 'bg-slate-200 dark:bg-[#1E2E2B] text-slate-500 dark:text-slate-400 cursor-not-allowed'
                          }`}
                        >
                          <GitCompareArrows className="w-4 h-4 shrink-0" />
                          <span>
                            {comparedInstitutions.length >= 2
                              ? `পাশাপাশি তুলনা করুন (${toBengaliDigits(comparedInstitutions.length)}টি) →`
                              : 'তুলনা করুন (আরও ১টি দিন)'}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Directory Grid (Skeleton Loading + Smart Empty State + Fast progressive infinite scroll) */}
                {loadingCatalog && institutions.length === 0 ? (
                  <SkeletonCardGrid count={6} />
                ) : filteredInstitutions.length === 0 ? (
                  <SmartEmptyState
                    icon={<Building2 className="w-6 h-6" />}
                    title="কোনো প্রতিষ্ঠান বা শিক্ষক খুঁজে পাওয়া যায়নি"
                    description="ভিন্ন বিষয়, এলাকা বা কীওয়ার্ড দিয়ে অনুসন্ধান করুন অথবা আপনার প্রতিষ্ঠানটি নতুনভাবে যুক্ত করার আবেদন জমা দিন।"
                    actionLabel="সব ফিল্টার মুছুন"
                    onAction={() => {
                      setSearchQuery('');
                      setSelectedCategory('all');
                      setSelectedArea('সকল এলাকা');
                    }}
                  />
                ) : (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                      {filteredInstitutions.slice(0, visibleCount).map((inst, idx) => {
                        const revs = reviewsByInst[inst.id] || [];
                        const avg = revs.length
                          ? revs.reduce((s, r) => s + r.rating, 0) / revs.length
                          : 0;
                        const inlineAd =
                          idx === 2
                            ? activeInlinePromos[0]
                            : idx === 8
                              ? activeInlinePromos[1]
                              : undefined;
                        return (
                          <Fragment key={inst.id}>
                            <InstitutionCard
                              institution={inst}
                              avgRating={avg}
                              reviewCount={revs.length}
                              isCompared={compareIds.includes(inst.id)}
                              isAdmin={isAdmin}
                              onSelect={() => handleSelectInstitution(inst)}
                              onToggleCompare={() => handleToggleCompare(inst.id)}
                            />
                            {inlineAd && (
                              <InlineSponsoredCard
                                promo={inlineAd}
                                onDismiss={(id) =>
                                  setDismissedPromoIds((prev) => new Set([...prev, id]))
                                }
                                onNavigateTab={handleNavigatePromoTab}
                                onOpenQuiz={handleOpenQuizPromo}
                                onShareApp={() => void handleShareAppPromo()}
                              />
                            )}
                          </Fragment>
                        );
                      })}
                    </div>

                    {/* Infinite scroll sentinel & status */}
                    <div
                      ref={loadMoreSentinelRef}
                      className="pt-4 pb-2 flex flex-col items-center justify-center gap-2.5 text-xs text-slate-500 dark:text-slate-400"
                    >
                      {loadingMoreInstitutions ? (
                        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-teal-50 dark:bg-teal-950/30 text-teal-800 dark:text-teal-200 font-semibold">
                          <span className="w-3.5 h-3.5 rounded-full border-2 border-teal-600 border-t-transparent animate-spin" />
                          আরো প্রতিষ্ঠান লোড হচ্ছে...
                        </div>
                      ) : visibleCount < filteredInstitutions.length || hasMoreRemoteInstitutions ? (
                        <button
                          type="button"
                          onClick={() => {
                            setVisibleCount((prev) => prev + INST_DISPLAY_BATCH);
                            if (
                              visibleCount + INST_DISPLAY_BATCH >= filteredInstitutions.length - 6 &&
                              hasMoreRemoteInstitutions
                            ) {
                              void fetchMoreRemoteInstitutions();
                            }
                          }}
                          className="btn-cta-hover min-h-[42px] px-5 rounded-xl border border-teal-300 dark:border-teal-800 bg-white dark:bg-[#131E1C] text-teal-800 dark:text-teal-200 text-xs font-bold hover:bg-teal-50 dark:hover:bg-teal-950/40"
                        >
                          আরো প্রতিষ্ঠান দেখুন (দেখানো হচ্ছে {toBengaliDigits(Math.min(visibleCount, filteredInstitutions.length))} / {toBengaliDigits(filteredInstitutions.length)}{hasMoreRemoteInstitutions ? '+' : ''})
                        </button>
                      ) : (
                        <p className="tabular-nums">
                          সবগুলো {toBengaliDigits(filteredInstitutions.length)}টি প্রতিষ্ঠান/শিক্ষক দেখানো হয়েছে
                        </p>
                      )}
                    </div>
                  </>
                )}
              </>
            )}
          </div>
        )}

        <Suspense fallback={<ViewLoadingFallback />}>

          {activeTab === 'offers' && (
            <OffersView
              offers={allOffers}
              institutions={institutions}
              activeOffer={activeOffer}
              user={user}
              isAdmin={isAdmin}
              areas={mergedAreas}
              onSelectOffer={setActiveOffer}
              onOpenInstitution={(id) => {
                const found = institutions.find((i) => i.id === id);
                if (found) {
                  setActiveTab('directory');
                  handleSelectInstitution(found);
                } else {
                  showToast('প্রতিষ্ঠানটি খুঁজে পাওয়া যায়নি।');
                }
              }}
              onAddOffer={handleAddOffer}
              onEditOffer={handleEditOffer}
              onApproveOffer={handleApproveOffer}
              onToggleTickerPin={handleToggleOfferPin}
              onDeleteOffer={handleDeleteOffer}
              onRequireLogin={handleLogin}
              onNotify={showToast}
            />
          )}

          {activeTab === 'mess' && (
            <MessView
              isAdmin={isAdmin}
              areas={mergedAreas}
              hiddenSampleIds={sampleOverrides.hiddenIds.mess}
              editedSamples={sampleOverrides.edited.mess}
              onEditSample={(id, patch) => editSampleItem('mess', id, patch)}
              onHideSample={(id) => hideSampleItem('mess', id)}
              onNotify={showToast}
            />
          )}

          {activeTab === 'house' && (
            <HouseView
              isAdmin={isAdmin}
              areas={mergedAreas}
              hiddenSampleIds={sampleOverrides.hiddenIds.house}
              editedSamples={sampleOverrides.edited.house}
              onEditSample={(id, patch) => editSampleItem('house', id, patch)}
              onHideSample={(id) => hideSampleItem('house', id)}
              onNotify={showToast}
            />
          )}

          {activeTab === 'food' && (
            <FoodView
              isAdmin={isAdmin}
              areas={mergedAreas}
              hiddenSampleIds={sampleOverrides.hiddenIds.food}
              editedSamples={sampleOverrides.edited.food}
              onEditSample={(id, patch) => editSampleItem('food', id, patch)}
              onHideSample={(id) => hideSampleItem('food', id)}
              onNotify={showToast}
            />
          )}

          {activeTab === 'notes' && (
            <NotesView
              notes={allNotes}
              user={user}
              isAdmin={isAdmin}
              hasProAccess={Boolean(
                isAdmin ||
                  (subscription?.status === 'active' &&
                    new Date(subscription.expiresAt).getTime() > Date.now())
              )}
              onAddNote={handleAddNote}
              onDeleteNote={handleDeleteNote}
              onRequireLogin={handleLogin}
              onOpenPayment={() => setShowPaymentModal(true)}
              onNotify={showToast}
            />
          )}

          {activeTab === 'generator' && (
            hasProAccess ? (
              <QuestionGeneratorView
                user={user}
                hasProAccess={hasProAccess}
                savedPapers={savedPapers}
                onSavePaper={handleSavePaper}
                onDeletePaper={handleDeletePaper}
                onRequireLogin={handleLogin}
                onOpenPayment={() => setShowPaymentModal(true)}
              />
            ) : (
              <div className="max-w-xl mx-auto my-6 sm:my-10 rounded-3xl border border-amber-300/80 dark:border-amber-700/60 bg-white dark:bg-[#131E1C] p-6 sm:p-8 text-center space-y-5 shadow-lg">
                <div className="mx-auto w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 flex items-center justify-center shadow-md">
                  <Crown className="w-7 h-7" />
                </div>
                <div className="space-y-2">
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 text-xs font-extrabold">
                    প্রো ইউজার এক্সক্লুসিভ ফিচার
                  </span>
                  <h2 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
                    স্মার্ট প্রশ্নপত্র জেনারেটর শুধুমাত্র প্রো মেম্বারদের জন্য
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    বোর্ড ও স্কুল/কলেজ স্ট্যান্ডার্ড প্রশ্নপত্র তৈরি, কাস্টম প্রশ্ন সেট, Word/PDF এক্সপোর্ট এবং আনলিমিটেড প্রিন্ট-রেডি ফরম্যাটিং ব্যবহার করতে আপনার প্রো প্ল্যান সক্রিয় করুন।
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowPaymentModal(true)}
                    className="btn-cta-hover min-h-[44px] px-6 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 text-sm font-extrabold inline-flex items-center gap-2 shadow-sm"
                  >
                    <Crown className="w-4 h-4" />
                    প্রো প্ল্যান চালু করুন
                  </button>
                  {!user && (
                    <button
                      type="button"
                      onClick={handleLogin}
                      className="min-h-[44px] px-5 rounded-xl border border-slate-300 dark:border-[#2B403C] text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1C2B28]"
                    >
                      ইতিমধ্যে প্রো? লগইন করুন
                    </button>
                  )}
                </div>
              </div>
            )
          )}

          {activeTab === 'news' && isNewsMenuActive && (
            <NewsView
              articles={allNews}
              user={user}
              isAdmin={isAdmin}
              onAddNews={handleAddNews}
              onUpdateNews={handleUpdateNews}
              onDeleteNews={handleDeleteNews}
              onEnhanceNews={handleEnhanceNews}
              onOpenAdminNews={() => {
                setAdminInitialTab('news');
                setShowAdminPanel(true);
              }}
              onRequireLogin={handleLogin}
            />
          )}

          {activeTab === 'admission' && (
            <AdmissionView
              isAdmin={isAdmin}
              admissionOverrides={admissionOverrides}
              onSaveAdmissionOverride={saveAdmissionOverride}
              onDeleteAdmissionOverride={deleteAdmissionOverride}
              onNotify={showToast}
            />
          )}

          {activeTab === 'doctors' && (
            <DoctorsView
              doctors={publicDoctors}
              reviews={allReviews}
              user={user}
              isAdmin={isAdmin}
              onOpenAddDoctor={() =>
                setDoctorFormState({ open: true, mode: 'create', target: null })
              }
              onAdminEditDoctor={(docItem) =>
                setDoctorFormState({ open: true, mode: 'admin_edit', target: docItem })
              }
              onRequestEditDoctor={(docItem) =>
                setDoctorFormState({ open: true, mode: 'edit_request', target: docItem })
              }
              onDeleteDoctor={handleDeleteDoctor}
              onAddReview={handleAddReview}
              onDeleteReview={handleDeleteReview}
              onRequireLogin={handleLogin}
              onNotify={showToast}
            />
          )}

          {activeTab === 'hub' && (
            <SmartHubView
              learningProgress={learningProgress}
              user={user}
              isAdmin={isAdmin}
              lostFoundPosts={lostFoundPosts}
              bloodDonors={bloodDonors}
              bookPosts={bookPosts}
              onCreateLostFound={handleCreateLostFound}
              onUpdateLostFound={handleUpdateLostFound}
              onDeleteLostFound={handleDeleteLostFound}
              onCreateBloodDonor={handleCreateBloodDonor}
              onUpdateBloodDonor={handleUpdateBloodDonor}
              onDeleteBloodDonor={handleDeleteBloodDonor}
              onCreateBookPost={handleCreateBookPost}
              onUpdateBookPost={handleUpdateBookPost}
              onDeleteBookPost={handleDeleteBookPost}
              onRequireLogin={handleLogin}
              onNotify={showToast}
            />
          )}
        </Suspense>
      </main>
      </div>

      {/* Attractive Comprehensive Editable Footer (sits flush inside dark footer-colored outer shell) */}
      <SiteFooter
        settings={siteSettings}
        isAdmin={isAdmin}
        areas={mergedAreas}
        institutionCount={institutions.length}
        noteCount={allNotes.length}
        reviewCount={allReviews.length}
        onNavigateTab={(tab) => {
          setActiveTab(tab);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onOpenCompare={handleOpenCompareInDirectory}
        onQuickSearch={(area, queryText) => {
          setSelectedArea(area);
          setSearchQuery(queryText);
          setActiveTab('directory');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onOpenAddInstitution={() => setInstFormState({ open: true, mode: 'create', target: null })}
        onOpenPayment={() => setShowPaymentModal(true)}
        onOpenEditSiteSettings={() => {
          setAdminInitialTab('site');
          setShowAdminPanel(true);
        }}
        onOpenSupportChat={() => setShowSupportChat(true)}
        onNotify={showToast}
      />

      {/* Mobile / App Fixed Bottom Navigation Bar (dynamic overflow pushes extra items into "আরও") */}
      <nav
        aria-label="মোবাইল নিচের নেভিগেশন"
        className={`no-print lg:hidden fixed bottom-0 left-0 right-0 z-30 border-t backdrop-blur-md pb-[env(safe-area-inset-bottom)] transition-colors shadow-[0_-4px_20px_rgba(0,0,0,0.08)] ${
          isAdmin
            ? 'bg-[#1D1710]/96 border-amber-500/45 text-amber-50'
            : 'bg-white/96 dark:bg-[#0E1715]/96 border-slate-200 dark:border-[#1E2E2B]'
        }`}
      >
        <div
          ref={mobileBottomNavRef}
          className="relative flex items-stretch justify-around px-1 pt-1.5 pb-1 min-h-[58px]"
        >
          {mobilePrimaryItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const theme = NAV_THEME[item.id];
            return (
              <button
                key={item.id}
                ref={(el) => {
                  mobileTabBtnRefs.current[item.id] = el;
                }}
                type="button"
                aria-current={active ? 'page' : undefined}
                onClick={() => {
                  setActiveTab(item.id);
                  setShowQuickFab(false);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`reh-nav-btn relative flex-1 min-w-0 max-w-[84px] flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-xl transition-all ${
                  active
                    ? isAdmin
                      ? `${theme.desktopActive} ring-1 ring-amber-300/75`
                      : theme.mobileActive
                    : isAdmin
                    ? 'text-amber-100/75 hover:bg-white/5'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100/70 dark:hover:bg-[#182624]'
                }`}
              >
                <Icon className="reh-nav-icon w-4 h-4 shrink-0" />
                <span className="text-[10px] font-bold leading-tight truncate max-w-full">
                  {item.shortLabel}
                </span>
                {item.id === 'compare' && compareIds.length > 0 && (
                  <span className="absolute top-0.5 right-1 min-w-[15px] h-[15px] px-1 rounded-full bg-amber-500 text-slate-950 text-[9px] font-extrabold flex items-center justify-center tabular-nums">
                    {toBengaliDigits(compareIds.length)}
                  </span>
                )}
              </button>
            );
          })}

          {mobileOverflowItems.length > 0 && (
            <button
              ref={(el) => {
                mobileTabBtnRefs.current.__more__ = el;
              }}
              type="button"
              onClick={() => {
                setShowQuickFab(false);
                setShowMoreMenu(true);
              }}
              aria-label="আরও মেনু দেখুন"
              className={`relative flex-1 min-w-0 max-w-[74px] flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-xl transition-colors ${
                isOverflowTabActive && activeOverflowTheme
                  ? isAdmin
                    ? `${activeOverflowTheme.desktopActive} ring-1 ring-amber-300/75`
                    : activeOverflowTheme.mobileActive
                  : isAdmin
                  ? 'text-amber-300 hover:bg-amber-500/15'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100/70 dark:hover:bg-[#182624]'
              }`}
            >
              <LayoutGrid className="w-4 h-4 shrink-0" />
              <span className="text-[10px] font-bold leading-tight whitespace-nowrap">আরও</span>
              <span className="absolute top-0.5 right-1.5 min-w-[15px] h-[15px] px-1 rounded-full bg-slate-800 dark:bg-teal-600 text-white text-[9px] font-extrabold flex items-center justify-center tabular-nums">
                {toBengaliDigits(mobileOverflowItems.length)}
              </span>
            </button>
          )}
        </div>
      </nav>

      {/* Mobile "আরও মেনু" Extra Menu Drawer Sheet (shows overflow items pushed from bottom bar first) */}
      {showMoreMenu && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex items-end justify-center bg-black/55 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowMoreMenu(false)}
        >
          <div
            className="animate-sheet-up w-full max-h-[82vh] overflow-y-auto rounded-t-3xl bg-white dark:bg-[#131E1C] border-t border-slate-200 dark:border-[#223330] p-5 pb-safe space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <ModalBackButton onClick={() => setShowMoreMenu(false)} />
                <div className="min-w-0">
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white truncate">
                    {mobileOverflowItems.length > 0 ? 'অতিরিক্ত মেনু ও সব সেবা' : 'সকল মেনু ও সেবা'}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    শিক্ষা, ভর্তি, মেস, বাসা ও অন্যান্য সেবায় দ্রুত যান
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowMoreMenu(false)}
                aria-label="বন্ধ করুন"
                className="p-2 rounded-xl bg-slate-100 dark:bg-[#1C2B28]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {(mobileOverflowItems.length > 0
                ? [...mobileOverflowItems, ...mobilePrimaryItems]
                : navItems
              ).map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                const theme = NAV_THEME[item.id];
                const isExtra = mobileOverflowItems.some((x) => x.id === item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setShowMoreMenu(false);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className={`reh-nav-btn p-3 rounded-2xl border text-left flex flex-col gap-2 transition-all ${
                      active
                        ? theme.drawerActive
                        : isExtra
                        ? `bg-white dark:bg-[#162321] border-slate-300/80 dark:border-[#2B403C] ${theme.drawerHover}`
                        : `bg-slate-50/70 dark:bg-[#0E1715] border-slate-200 dark:border-[#223330] ${theme.drawerHover}`
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className={`w-9 h-9 rounded-xl inline-flex items-center justify-center ${theme.drawerIcon}`}>
                        <Icon className="reh-nav-icon w-4 h-4" />
                      </span>
                      {item.id === 'compare' && compareIds.length > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-bold tabular-nums">
                          {toBengaliDigits(compareIds.length)}
                        </span>
                      )}
                      {item.id === 'generator' && !hasProAccess && (
                        <span className="px-1.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[9.5px] font-bold inline-flex items-center gap-0.5">
                          <Crown className="w-2.5 h-2.5" /> প্রো
                        </span>
                      )}
                    </div>
                    <div>
                      <p className="text-xs font-extrabold text-slate-900 dark:text-white leading-snug">
                        {item.label}
                      </p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
                        {item.desc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <Suspense fallback={null}>
        {/* Institution Detail Modal */}
        {selectedInstitution && (
          <InstitutionModal
            institution={selectedInstitution}
            reviews={reviewsByInst[selectedInstitution.id] || []}
            isCompared={compareIds.includes(selectedInstitution.id)}
            canDeleteInstitution={Boolean(
              selectedInstitution.id.startsWith('local-') || isAdmin
            )}
            user={user}
            isAdmin={isAdmin}
            onClose={handleCloseInstitution}
            onToggleCompare={handleToggleCompare}
            onAddReview={handleAddReview}
            onDeleteReview={handleDeleteReview}
            onDeleteInstitution={handleDeleteInstitution}
            onAdminEdit={(inst) => setInstFormState({ open: true, mode: 'admin_edit', target: inst })}
            onRequestEdit={(inst) => setInstFormState({ open: true, mode: 'edit_request', target: inst })}
            onPromoteSample={handlePromoteSampleInstitution}
            onRequireLogin={handleLogin}
          />
        )}

        {/* Create / Admin Edit / User Edit Request Modal */}
        {instFormState.open && (
          <AddInstitutionModal
            mode={instFormState.mode}
            initial={instFormState.target}
            isAdmin={isAdmin}
            areas={mergedAreas}
            onClose={() => setInstFormState({ open: false, mode: 'create', target: null })}
            onSubmit={handleInstitutionFormSubmit}
          />
        )}

        {/* Doctor Create / Admin Edit / Correction Request Modal */}
        {doctorFormState.open && (
          <DoctorFormModal
            mode={doctorFormState.mode}
            initial={doctorFormState.target}
            isAdmin={isAdmin}
            areas={mergedAreas}
            onClose={() => setDoctorFormState({ open: false, mode: 'create', target: null })}
            onSubmit={handleDoctorFormSubmit}
          />
        )}

        {/* Super Admin Control Panel */}
        {showAdminPanel && isAdmin && (
          <AdminPanelModal
            initialTab={adminInitialTab}
            allInstitutions={allManagedInstitutions}
            editRequests={editRequests}
            doctors={allManagedDoctors}
            doctorEditRequests={doctorEditRequests}
            onApproveDoctor={handleApproveDoctor}
            onRejectDoctor={handleRejectDoctor}
            onEditDoctor={(docItem) => {
              setShowAdminPanel(false);
              setDoctorFormState({ open: true, mode: 'admin_edit', target: docItem });
            }}
            onDeleteDoctor={handleDeleteDoctor}
            onApproveDoctorEditRequest={handleApproveDoctorEditRequest}
            onRejectDoctorEditRequest={handleRejectDoctorEditRequest}
            onOpenLiveExamAdmin={() => {
              setShowAdminPanel(false);
              setDailyQuizInitialTab('exam_admin');
              setShowDailyQuizModal(true);
            }}
            payments={payments}
            paymentSettings={paymentSettings}
            siteSettings={siteSettings}
            newsArticles={allNews}
            newsConfig={newsConfig}
            promotions={promotions}
            onCreatePromotion={handleCreatePromotion}
            onUpdatePromotion={handleUpdatePromotion}
            onDeletePromotion={handleDeletePromotion}
            onAddNews={handleAddNews}
            onUpdateNews={handleUpdateNews}
            onDeleteNews={handleDeleteNews}
            onSaveNewsConfig={handleSaveNewsConfig}
            onCollectLatestNews={handleCollectLatestNews}
            onEnhanceNews={handleEnhanceNews}
            onClose={() => setShowAdminPanel(false)}
            onApproveInstitution={handleApproveInstitution}
            onRejectInstitution={handleRejectInstitution}
            onToggleFeatured={handleToggleFeatured}
            onEditInstitution={(inst) => {
              setShowAdminPanel(false);
              setInstFormState({ open: true, mode: 'admin_edit', target: inst });
            }}
            onDeleteInstitution={handleDeleteInstitution}
            onApproveEditRequest={handleApproveEditRequest}
            onRejectEditRequest={handleRejectEditRequest}
            onApprovePayment={handleApprovePayment}
            onRejectPayment={handleRejectPayment}
            onSavePaymentSettings={handleSavePaymentSettings}
            onSaveSiteSettings={handleSaveSiteSettings}
            sampleOverrides={sampleOverrides}
            onUpdateSampleOverrides={saveSampleOverrides}
            admissionOverrides={admissionOverrides}
            onSaveAdmissionOverride={saveAdmissionOverride}
            onDeleteAdmissionOverride={deleteAdmissionOverride}
            onOpenAdmissionTab={() => {
              setShowAdminPanel(false);
              setActiveTab('admission');
            }}
            onDownloadBackup={handleDownloadFullBackup}
            supportUnreadCount={unreadSupportCount}
            onOpenSupportChat={() => setShowSupportChat(true)}
          />
        )}

        {/* bKash / Nagad / Rocket Payment Modal */}
        {showPaymentModal && (
          <PaymentModal
            user={user}
            subscription={subscription}
            settings={paymentSettings}
            onClose={() => setShowPaymentModal(false)}
            onRequireLogin={handleLogin}
            onSubmitPayment={handleSubmitPayment}
          />
        )}

        {/* User Profile Modal */}
        {showProfileModal && user && (
          <UserProfileModal
            user={user}
            isAdmin={isAdmin}
            userProfile={userProfile}
            myInstitutions={myInstitutions}
            myEditRequests={editRequests.filter((r) => r.requesterId === user.uid)}
            myPayments={payments.filter((p) => p.userId === user.uid)}
            savedPapersCount={savedPapers.length}
            subscription={subscription}
            areas={mergedAreas}
            onClose={() => setShowProfileModal(false)}
            onSaveProfile={handleSaveUserProfile}
            onOpenAdmin={() => setShowAdminPanel(true)}
            onOpenPayment={() => setShowPaymentModal(true)}
            onOpenSupportChat={() => setShowSupportChat(true)}
            onOpenLearningDashboard={() => {
              setDailyQuizInitialTab('dashboard');
              setShowDailyQuizModal(true);
            }}
            onNavigateTab={(tab) => {
              setActiveTab(tab);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            unreadSupportCount={unreadSupportCount}
            onRequestEdit={(inst) => setInstFormState({ open: true, mode: 'edit_request', target: inst })}
            onRefreshUser={() => {
              setUser(auth.currentUser);
              setAuthRevision((v) => v + 1);
            }}
            onLogout={handleLogout}
          />
        )}

        {/* Daily Quiz (20 NCTB MCQs), Online Class-wise Live Exam & Learning Dashboard Modal */}
        {showDailyQuizModal && (
          <DailyQuizModal
            initialTab={dailyQuizInitialTab}
            userUid={user?.uid || null}
            userDisplayName={userProfile?.displayName || user?.displayName || ''}
            progress={learningProgress}
            hasProAccess={hasProAccess}
            isAdmin={isAdmin}
            liveExam={liveExamConfig}
            allExams={allExams}
            autoExamSchedule={autoExamSchedule}
            autoExamAdminOverview={autoExamAdminOverview}
            onUpdateAutoSettings={handleUpdateAutoSettings}
            onOverrideAutoExam={handleOverrideAutoExam}
            onRegenerateAutoExam={handleRegenerateAutoExam}
            onPublishAutoExamNow={handlePublishAutoExamNow}
            onFetchAutoSubmissions={handleFetchAutoSubmissions}
            onRefreshAutoExam={() => {
              void fetchAutoExamSchedule();
              if (isAdmin) void fetchAutoExamAdmin();
            }}
            onSaveLiveExam={handleSaveLiveExam}
            onGenerateExamQuestions={handleGenerateExamQuestions}
            onPublishResultsNow={handlePublishResultsNow}
            onFetchExamSubmissions={handleFetchExamSubmissions}
            onToggleHideExam={handleToggleHideExam}
            onDeleteExam={handleDeleteExam}
            onClose={() => setShowDailyQuizModal(false)}
            onUpdateProgress={handleUpdateLearningProgress}
            onOpenPayment={() => setShowPaymentModal(true)}
            onNotify={showToast}
          />
        )}

        {/* Real-Time Help & Support Chat Modal */}
        {showSupportChat && (
          <SupportChatModal
            user={user}
            isAdmin={isAdmin}
            chats={supportChats}
            myInstitutions={myInstitutions}
            onClose={() => setShowSupportChat(false)}
            onRequireLogin={handleLogin}
            onNotify={showToast}
          />
        )}

        {/* Direct In-App Auth Modal (Email/Password works inside Android APK WebView without Chrome!) */}
        {showAuthModal && (
          <AuthModal
            hostedWebAppUrl={hostedWebAppUrl}
            onClose={() => setShowAuthModal(false)}
            onGoogleLogin={() => performLogin(false)}
            onUserUpdated={() => {
              setUser(auth.currentUser);
              setAuthRevision((v) => v + 1);
            }}
            onSuccess={showToast}
          />
        )}
      </Suspense>

      {/* APK / Restricted WebView Google Login Helper Modal */}
      {showApkLoginNotice && (
        <div
          className="fixed inset-0 z-[75] flex items-end md:items-center justify-center bg-black/60 backdrop-blur-sm md:p-6"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowApkLoginNotice(false)}
        >
          <div
            className="animate-sheet-up w-full md:max-w-md rounded-t-3xl md:rounded-3xl bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#223330] p-6 space-y-4 text-slate-900 dark:text-slate-100 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5">
              <ModalBackButton onClick={() => setShowApkLoginNotice(false)} />
              <h3 className="text-lg font-bold">Google লগইন সহায়তা</h3>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Android APK-এর সাধারণ WebView-তে Google নিরাপত্তা নীতির কারণে সরাসরি ওয়েব পপআপ লগইন বন্ধ থাকে। তবে নিচের যেকোনো একটি উপায়ে সহজেই লগইন করতে পারবেন:
            </p>
            <div className="space-y-2 text-xs text-teal-900 dark:text-teal-200 bg-teal-50 dark:bg-teal-950/35 border border-teal-200 dark:border-teal-800/60 rounded-xl px-3.5 py-2.5 leading-relaxed">
              <p><strong>১. সবচেয়ে সহজ:</strong> “Chrome-এ খুলে লগইন করুন” বাটনে ট্যাপ করুন, অথবা Chrome মেনু (⋮) থেকে <em>“Install app”</em> করে ফুল-স্ক্রিন অ্যাপ হিসেবে ব্যবহার করুন।</p>
              <p><strong>২. লগইন ছাড়াই চালু:</strong> ডিরেক্টরি, অফার, স্মার্ট সার্চ, তুলনা, নোটস সরাসরি PDF ডাউনলোড ও প্রশ্নপত্র তৈরি সম্পূর্ণ কাজ করে।</p>
            </div>
            <div className="flex flex-col gap-2 pt-1">
              <a
                href={hostedWebAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-cta-hover w-full min-h-[44px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-bold inline-flex items-center justify-center gap-2"
              >
                <ExternalLink className="w-4 h-4" />
                Chrome-এ খুলে লগইন করুন
              </a>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard
                      ?.writeText(hostedWebAppUrl)
                      .then(() => showToast('লগইন লিংক কপি হয়েছে! Chrome-এ পেস্ট করুন।'))
                      .catch(() => showToast('লিংক কপি করা যায়নি।'));
                  }}
                  className="min-h-[42px] px-3 rounded-xl border border-teal-600/60 text-teal-800 dark:text-teal-300 text-xs font-bold"
                >
                  লিংক কপি করুন
                </button>
                <button
                  type="button"
                  onClick={() => void performLogin(true)}
                  className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-[#2B403C] text-xs font-semibold"
                >
                  আবার চেষ্টা করুন
                </button>
              </div>
              <button
                type="button"
                onClick={() => setShowApkLoginNotice(false)}
                className="min-h-[40px] px-4 rounded-xl text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-[#1C2B28]"
              >
                বন্ধ করুন
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Hardware Back Button Exit Confirmation Alert */}
      {showExitConfirm && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/65 backdrop-blur-sm p-5"
          role="alertdialog"
          aria-modal="true"
          onClick={() => {
            setShowExitConfirm(false);
            ensureGuardRef.current();
          }}
        >
          <div
            className="relative animate-sheet-up w-full max-w-sm rounded-3xl bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#223330] p-6 space-y-4 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <ModalBackButton
              onClick={() => {
                setShowExitConfirm(false);
                ensureGuardRef.current();
              }}
              className="absolute top-3 left-3"
            />
            <div className="mx-auto w-12 h-12 rounded-2xl bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 flex items-center justify-center font-display font-bold text-xl">
              ?
            </div>
            <div className="space-y-1.5">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                অ্যাপ থেকে বের হতে চান?
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                আপনি কি সত্যিই Rajshahi Education Hub থেকে বের হতে চান?
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  setShowExitConfirm(false);
                  ensureGuardRef.current();
                }}
                className="min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-[#2B403C] text-xs sm:text-sm font-semibold hover:bg-slate-50 dark:hover:bg-[#1C2B28]"
              >
                না, অ্যাপে থাকুন
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowExitConfirm(false);
                  const cap = (
                    window as Window & {
                      Capacitor?: {
                        Plugins?: {
                          App?: { exitApp?: () => void };
                        };
                        registerPlugin?: (name: string) => { exitApp?: () => void };
                      };
                    }
                  ).Capacitor;
                  const capApp =
                    cap?.Plugins?.App ||
                    (typeof cap?.registerPlugin === 'function' ? cap.registerPlugin('App') : undefined);
                  if (typeof capApp?.exitApp === 'function') {
                    capApp.exitApp();
                    return;
                  }
                  const cordovaNav = navigator as Navigator & {
                    app?: { exitApp?: () => void };
                    standalone?: boolean;
                  };
                  if (typeof cordovaNav.app?.exitApp === 'function') {
                    cordovaNav.app.exitApp();
                    return;
                  }
                  const isStandalonePwa = Boolean(
                    window.matchMedia?.('(display-mode: standalone)').matches ||
                      cordovaNav.standalone === true
                  );
                  allowRealExitRef.current = true;
                  try {
                    if (isStandalonePwa) {
                      window.close();
                    }
                    const stepsBack = Math.max(1, historyIndexRef.current + 1);
                    window.history.go(-stepsBack);
                  } catch {
                    allowRealExitRef.current = false;
                  }
                  window.setTimeout(() => {
                    if (document.visibilityState === 'visible') {
                      allowRealExitRef.current = false;
                      try {
                        const guardState: RehHistoryState = {
                          rehRole: 'guard',
                          rehTab: 'directory',
                          rehIndex: 1,
                          rehExitGuard: true,
                        };
                        window.history.replaceState(
                          { rehRole: 'root', rehTab: 'directory', rehIndex: 0, rehExitGuard: false },
                          '',
                          buildTabUrl('directory')
                        );
                        window.history.pushState(guardState, '', buildTabUrl('directory'));
                        historyIndexRef.current = 1;
                      } catch {
                        // ignore
                      }
                      showToast('ট্যাবটি বন্ধ করতে ব্রাউজারের ক্লোজ বাটন ব্যবহার করুন।');
                    }
                  }, 350);
                }}
                className="min-h-[44px] px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-bold"
              >
                হ্যাঁ, বের হতে চাই
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Transparent Backdrop for Floating Menu */}
      {showQuickFab && (
        <div
          className="no-print fixed inset-0 z-30 bg-black/20 backdrop-blur-[1px]"
          aria-hidden="true"
          onClick={() => setShowQuickFab(false)}
        />
      )}

      {/* Sleek Upward-Cascading Floating Menu (ALL 10 menus in exact order, color-matched & snug single line) */}
      <div className="no-print fixed bottom-[calc(4.65rem+env(safe-area-inset-bottom))] lg:bottom-4 right-3.5 lg:right-4 z-40 flex flex-col items-end gap-2">
        {showQuickFab && (
          <div
            className="flex flex-col items-end gap-1.5 max-h-[calc(100dvh-10.5rem)] overflow-y-auto no-scrollbar pr-0.5 py-1"
            role="menu"
            aria-label="দ্রুত সকল মেনু"
          >
            {[...navItems].reverse().map((item, idx) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              const theme = NAV_THEME[item.id];
              return (
                <button
                  key={item.id}
                  type="button"
                  role="menuitem"
                  style={{ animationDelay: `${idx * 24}ms` }}
                  onClick={() => {
                    setActiveTab(item.id);
                    setShowQuickFab(false);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className={`reh-nav-btn animate-fab-cascade min-h-[34px] pl-3 pr-2 rounded-xl shadow-md border inline-flex items-center gap-2 whitespace-nowrap text-[11px] font-extrabold transition-all ${
                    active
                      ? `${theme.desktopActive.replace('reh-nav-active', '')} border-white/40`
                      : 'bg-white/97 dark:bg-[#131E1C]/97 border-slate-200/90 dark:border-[#243734] text-slate-800 dark:text-slate-100 hover:border-slate-400'
                  }`}
                >
                  <span>{item.shortLabel}</span>
                  {item.id === 'compare' && compareIds.length > 0 && (
                    <span className="px-1.5 py-0 rounded-full bg-amber-500 text-slate-950 text-[9px] font-extrabold tabular-nums">
                      {toBengaliDigits(compareIds.length)}
                    </span>
                  )}
                  <span
                    className={`w-6 h-6 rounded-lg inline-flex items-center justify-center shrink-0 ${
                      active ? 'bg-white/20 text-white' : theme.drawerIcon
                    }`}
                  >
                    <Icon className="reh-nav-icon w-3.5 h-3.5" />
                  </span>
                </button>
              );
            })}
          </div>
        )}
        <button
          type="button"
          onClick={() => setShowQuickFab((v) => !v)}
          aria-expanded={showQuickFab}
          aria-label="দ্রুত সকল মেনু খুলুন"
          className={`w-11 h-11 rounded-full shadow-lg flex items-center justify-center border transition-transform duration-200 ${
            isAdmin
              ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 border-amber-300'
              : 'bg-gradient-to-br from-[#0F3D5E] to-[#136F8A] hover:from-[#135A7A] hover:to-[#0F3D5E] text-white border-cyan-300/40'
          } ${showQuickFab ? 'rotate-45' : ''}`}
        >
          <Plus className="w-5 h-5" />
        </button>
      </div>

      {/* Floating Minimal Icon-Only Daily Quiz & Online Exam Trigger */}
      <button
        type="button"
        onClick={() => {
          setDailyQuizInitialTab(liveExamConfig?.isEnabled ? 'live_exam' : 'quiz');
          setShowDailyQuizModal(true);
        }}
        aria-label="আজকের কুইজ ও অনলাইন পরীক্ষা (২০টি MCQ)"
        title="আজকের কুইজ ও অনলাইন পরীক্ষা (২০টি MCQ)"
        className={`no-print reh-quiz-entrance fixed bottom-[calc(4.65rem+env(safe-area-inset-bottom))] lg:bottom-4 left-3.5 lg:left-4 z-30 w-11 h-11 rounded-full shadow-lg border flex items-center justify-center transition-all duration-200 ${
          isAdmin
            ? 'bg-[#1D1710] hover:bg-[#2F2418] text-amber-300 border-amber-400/60'
            : 'bg-gradient-to-br from-emerald-600 to-teal-700 hover:from-emerald-500 hover:to-teal-600 text-white border-emerald-300/40'
        }`}
      >
        <ListChecks className="w-5 h-5" />
        {!todayQuizDone && (
          <span
            aria-hidden="true"
            className="absolute -top-0.5 -right-0.5 w-3 h-3 rounded-full bg-amber-400 ring-2 ring-white dark:ring-[#0B1211]"
          />
        )}
      </button>

      {/* Non-intrusive Floating Smart Notice / Promo Card */}
      <FloatingPromoCard
        promotions={promotions}
        onNavigateTab={handleNavigatePromoTab}
        onOpenQuiz={handleOpenQuizPromo}
        onShareApp={() => void handleShareAppPromo()}
      />

      {/* Floating Back to Top Button (above Right Quick Menu FAB when scrolled) */}
      <BackToTopButton isAdmin={isAdmin} />

      {/* Offline Mode Indicator */}
      <OfflineIndicator />

      {/* Non-blocking Toast Notification */}
      {toast && (
        <div
          role="status"
          className="no-print fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] lg:bottom-6 left-1/2 -translate-x-1/2 z-50 max-w-[calc(100vw-2rem)] text-center px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-teal-700 text-white text-xs sm:text-sm font-semibold shadow-lg"
        >
          {toast}
        </div>
      )}

      {/* Universal Instant Smart Search (Spotlight / Ctrl+K) */}
      {showGlobalSearch && (
        <GlobalSmartSearchModal
          index={globalSearchIndex}
          onSelect={handleSelectGlobalSearchItem}
          onClose={() => setShowGlobalSearch(false)}
        />
      )}

      {/* Desktop-only transparent color-inverted optical cursor */}
      <InvertedCursor />
    </div>
  );
}
