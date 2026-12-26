import { useMemo, useState } from 'react';
import {
  BookOpenCheck,
  Building2,
  ChevronDown,
  ChevronUp,
  Crown,
  FileText,
  Flame,
  GraduationCap,
  Home,
  LayoutGrid,
  MapPin,
  Newspaper,
  Scale,
  School,
  Sparkles,
  Star,
  Stethoscope,
  UserCheck,
  UtensilsCrossed,
} from 'lucide-react';
import {
  isNewsPublished,
  sortNewsArticles,
  toBengaliDigits,
  type AdmissionOverrideDoc,
  type AppTab,
  type Institution,
  type NewsArticle,
  type OfferItem,
  type Review,
  type StudyNote,
} from '../types';
import { ADMISSION_CIRCULARS } from '../data/admissionData';
import { mergeAdmissionCirculars } from '../utils/admissionMerge';

interface SmartWidgetsGridProps {
  institutions: Institution[];
  reviews: Review[];
  notes: StudyNote[];
  news: NewsArticle[];
  offers: OfferItem[];
  admissionOverrides: Record<string, AdmissionOverrideDoc>;
  compareCount: number;
  hasProAccess: boolean;
  showNewsMenu?: boolean;
  onNavigateTab: (tab: AppTab) => void;
  onOpenCompare: () => void;
  onFilterCategory: (category: 'all' | 'tutor') => void;
  onFilterArea: (area: string) => void;
  onSelectInstitution: (institution: Institution) => void;
}

const COLLAPSE_STORAGE_KEY = 'reh_widgets_expanded_v1';

export function SmartWidgetsGrid({
  institutions,
  reviews,
  notes,
  news,
  offers,
  admissionOverrides,
  compareCount,
  hasProAccess,
  showNewsMenu = false,
  onNavigateTab,
  onOpenCompare,
  onFilterCategory,
  onFilterArea,
  onSelectInstitution,
}: SmartWidgetsGridProps) {
  const [expandedMobile, setExpandedMobile] = useState<boolean>(() => {
    try {
      return localStorage.getItem(COLLAPSE_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  function toggleMobileExpand() {
    setExpandedMobile((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(COLLAPSE_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }

  const metrics = useMemo(() => {
    const tutorCount = institutions.filter(
      (i) => i.listingType === 'tutor' || i.category === 'tutor'
    ).length;

    const areaCounts = new Map<string, number>();
    for (const inst of institutions) {
      const area = (inst.area || '').trim();
      if (!area) continue;
      areaCounts.set(area, (areaCounts.get(area) || 0) + 1);
    }
    let topArea = '';
    let topAreaCount = 0;
    for (const [area, count] of areaCounts.entries()) {
      if (count > topAreaCount) {
        topArea = area;
        topAreaCount = count;
      }
    }

    const ratingSums = new Map<string, { sum: number; count: number }>();
    let totalRatingSum = 0;
    for (const r of reviews) {
      const val = Number(r.rating) || 0;
      if (val <= 0) continue;
      totalRatingSum += val;
      const cur = ratingSums.get(r.institutionId) || { sum: 0, count: 0 };
      ratingSums.set(r.institutionId, { sum: cur.sum + val, count: cur.count + 1 });
    }
    const overallAvg = reviews.length > 0 ? totalRatingSum / reviews.length : 0;

    let topInst: Institution | null = null;
    let topInstAvg = 0;
    let topInstReviews = 0;
    for (const inst of institutions) {
      const stats = ratingSums.get(inst.id);
      if (!stats || stats.count === 0) continue;
      const avg = stats.sum / stats.count;
      if (avg > topInstAvg || (avg === topInstAvg && stats.count > topInstReviews)) {
        topInst = inst;
        topInstAvg = avg;
        topInstReviews = stats.count;
      }
    }

    const publishedNews = sortNewsArticles(news.filter((n) => isNewsPublished(n)));
    const latestNewsTitle = publishedNews[0]?.title || '';

    const activeOffers = offers.filter(
      (o) => (!o.status || o.status === 'approved') && o.isActive !== false
    );

    const visibleAdmissions = mergeAdmissionCirculars(
      ADMISSION_CIRCULARS,
      [],
      undefined,
      admissionOverrides
    ).filter((a) => !a.isHidden);
    const directApplyCount = visibleAdmissions.filter(
      (a) => Boolean(a.applyUrl && !a.applyDisabled)
    ).length;

    return {
      tutorCount,
      topArea,
      topAreaCount,
      overallAvg,
      topInst,
      topInstAvg,
      publishedNewsCount: publishedNews.length,
      latestNewsTitle,
      activeOfferCount: activeOffers.length,
      totalAdmissions: visibleAdmissions.length,
      directApplyCount,
    };
  }, [institutions, reviews, news, offers, admissionOverrides]);

  const widgets = [
    {
      id: 'directory',
      label: 'প্রতিষ্ঠান',
      value: `${toBengaliDigits(institutions.length)}টি`,
      sub: 'অনুমোদিত তালিকা',
      icon: Building2,
      tone: 'text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/50',
      onClick: () => onFilterCategory('all'),
    },
    {
      id: 'tutors',
      label: 'প্রাইভেট শিক্ষক',
      value: `${toBengaliDigits(metrics.tutorCount)} জন`,
      sub: 'বিষয়ভিত্তিক স্যার',
      icon: UserCheck,
      tone: 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50',
      onClick: () => onFilterCategory('tutor'),
    },
    {
      id: 'top_rated',
      label: 'শীর্ষ রেটেড',
      value: metrics.topInst ? `★ ${toBengaliDigits(metrics.topInstAvg.toFixed(1))}` : 'দেখুন',
      sub: metrics.topInst ? metrics.topInst.name : 'রেটিং তালিকা',
      icon: Star,
      tone: 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50',
      onClick: () => {
        if (metrics.topInst) onSelectInstitution(metrics.topInst);
        else onFilterCategory('all');
      },
    },
    {
      id: 'top_area',
      label: 'জনপ্রিয় এলাকা',
      value: metrics.topArea || 'সকল এলাকা',
      sub: metrics.topAreaCount > 0 ? `${toBengaliDigits(metrics.topAreaCount)}টি তালিকা` : 'এলাকাভিত্তিক খোঁজ',
      icon: MapPin,
      tone: 'text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/50',
      onClick: () => onFilterArea(metrics.topArea || 'সকল এলাকা'),
    },
    {
      id: 'admission',
      label: 'এডমিশন পোর্টাল',
      value: `${toBengaliDigits(metrics.directApplyCount)} সরাসরি`,
      sub: `মোট ${toBengaliDigits(metrics.totalAdmissions)}টি বিজ্ঞপ্তি`,
      icon: GraduationCap,
      tone: 'text-cyan-700 dark:text-cyan-300 bg-cyan-50 dark:bg-cyan-950/50',
      onClick: () => onNavigateTab('admission'),
    },
    ...(showNewsMenu
      ? [
          {
            id: 'news',
            label: 'শিক্ষা নিউজ',
            value: `${toBengaliDigits(metrics.publishedNewsCount)}টি`,
            sub: metrics.latestNewsTitle || 'সর্বশেষ আপডেট',
            icon: Newspaper,
            tone: 'text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50',
            onClick: () => onNavigateTab('news'),
          },
        ]
      : []),
    {
      id: 'offers',
      label: 'অফার ও নোটিশ',
      value: `${toBengaliDigits(metrics.activeOfferCount)}টি`,
      sub: 'চলমান ছাড় ও ব্যাচ',
      icon: Flame,
      tone: 'text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/50',
      onClick: () => onNavigateTab('offers'),
    },
    {
      id: 'notes',
      label: 'নোটস ও শীট',
      value: `${toBengaliDigits(notes.length)}টি`,
      sub: 'লেকচার ও বই',
      icon: BookOpenCheck,
      tone: 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50',
      onClick: () => onNavigateTab('notes'),
    },
    {
      id: 'generator',
      label: 'প্রশ্নপত্র',
      value: hasProAccess ? 'প্রো চালু' : 'শুধু প্রো',
      sub: 'A4 / A3 বুকলেট',
      icon: hasProAccess ? FileText : Crown,
      tone: 'text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/50',
      onClick: () => onNavigateTab('generator'),
    },
    {
      id: 'doctors',
      label: 'বিশেষজ্ঞ ডাক্তার',
      value: 'রাজশাহী',
      sub: 'চেম্বার, ফি ও যোগাযোগ',
      icon: Stethoscope,
      tone: 'text-cyan-700 dark:text-cyan-300 bg-cyan-50 dark:bg-cyan-950/50',
      onClick: () => onNavigateTab('doctors'),
    },
    {
      id: 'hub',
      label: 'স্মার্ট হাব',
      value: '১২টি টুল',
      sub: 'বাজেট, রুট, জরুরি ও ফোকাস',
      icon: Sparkles,
      tone: 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50',
      onClick: () => onNavigateTab('hub'),
    },
    {
      id: 'compare',
      label: 'ফি তুলনা',
      value: `${toBengaliDigits(compareCount)} / ৩`,
      sub: compareCount >= 2 ? 'পাশাপাশি তুলনা দেখুন' : 'প্রতিষ্ঠান থেকে ২+ বাছাই করুন',
      icon: Scale,
      tone: 'text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/50',
      onClick: () => onOpenCompare(),
    },
    {
      id: 'mess',
      label: 'মেস ও হোস্টেল',
      value: 'আবাসন',
      sub: 'ছাত্র/ছাত্রী মেস',
      icon: School,
      tone: 'text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/50',
      onClick: () => onNavigateTab('mess'),
    },
    {
      id: 'house',
      label: 'বাসা ভাড়া',
      value: 'ফ্ল্যাট/রুম',
      sub: 'এলাকাভিত্তিক বাসা',
      icon: Home,
      tone: 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50',
      onClick: () => onNavigateTab('house'),
    },
    {
      id: 'food',
      label: 'খাবার ও ক্যাফে',
      value: 'ডাইনিং',
      sub: 'হোম ফুড ও ফাস্টফুড',
      icon: UtensilsCrossed,
      tone: 'text-orange-700 dark:text-orange-300 bg-orange-50 dark:bg-orange-950/50',
      onClick: () => onNavigateTab('food'),
    },
    {
      id: 'reviews',
      label: 'মোট রিভিউ',
      value: `${toBengaliDigits(reviews.length)}টি`,
      sub:
        metrics.overallAvg > 0
          ? `গড় রেটিং ${toBengaliDigits(metrics.overallAvg.toFixed(1))}`
          : 'শিক্ষার্থীর মতামত',
      icon: LayoutGrid,
      tone: 'text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/50',
      onClick: () => onFilterCategory('all'),
    },
  ];

  return (
    <section aria-label="স্মার্ট কুইক উইজেট" className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <LayoutGrid className="w-4 h-4 text-teal-700 dark:text-teal-300" />
          <h2 className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100">
            স্মার্ট কুইক এক্সেস
          </h2>
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
            ({toBengaliDigits(widgets.length)}টি উইজেট)
          </span>
        </div>
        <button
          type="button"
          onClick={toggleMobileExpand}
          className="sm:hidden min-h-[30px] px-2.5 rounded-lg text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40 inline-flex items-center gap-1"
        >
          {expandedMobile ? (
            <>
              কম দেখান
              <ChevronUp className="w-3.5 h-3.5" />
            </>
          ) : (
            <>
              সব {toBengaliDigits(widgets.length)}টি
              <ChevronDown className="w-3.5 h-3.5" />
            </>
          )}
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7 gap-2">
        {widgets.map((w, idx) => {
          const Icon = w.icon;
          const hiddenOnSmallMobile = !expandedMobile && idx >= 6 ? 'hidden sm:flex' : 'flex';
          return (
            <button
              key={w.id}
              type="button"
              onClick={w.onClick}
              className={`${hiddenOnSmallMobile} group flex-col items-start justify-between gap-2 rounded-2xl border border-slate-200/85 dark:border-[#1E2E2B] bg-white dark:bg-[#131E1C] hover:border-teal-500/60 dark:hover:border-teal-600/60 px-3 py-2.5 text-left transition-all hover:shadow-xs min-h-[82px]`}
            >
              <div className="flex items-center justify-between w-full gap-1.5">
                <span className={`w-7 h-7 rounded-xl inline-flex items-center justify-center shrink-0 ${w.tone}`}>
                  <Icon className="w-3.5 h-3.5" />
                </span>
                <span className="text-[11px] font-bold text-slate-900 dark:text-slate-100 tabular-nums truncate">
                  {w.value}
                </span>
              </div>
              <div className="w-full min-w-0">
                <p className="text-xs font-bold text-slate-800 dark:text-slate-100 group-hover:text-teal-700 dark:group-hover:text-teal-300 truncate transition-colors">
                  {w.label}
                </p>
                <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  {w.sub}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
