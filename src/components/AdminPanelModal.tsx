import { useRef, useState } from 'react';
import { ModalBackButton } from './ModalBackButton';
import {
  Camera,
  CheckCircle2,
  CreditCard,
  Database,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  GraduationCap,
  MapPin,
  Megaphone,
  MessageCircle,
  MessageSquareText,
  Newspaper,
  Plus,
  RotateCcw,
  Settings,
  ShieldCheck,
  Star,
  Stethoscope,
  Timer,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import {
  buildMapsUrl,
  buildWhatsAppUrl,
  CATEGORY_LABELS,
  DEFAULT_HERO_SUBTITLE,
  DEFAULT_HERO_TITLE,
  DEFAULT_MENU_LABELS,
  DEFAULT_NEWS_CONFIG,
  normalizeCustomAreas,
  PAYMENT_METHOD_LABELS,
  PLAN_LABELS,
  RAJSHAHI_AREAS,
  SAMPLE_CATEGORY_LABELS,
  STATUS_LABELS,
  toBengaliDigits,
  type AdmissionOverrideDoc,
  type AppTab,
  type DoctorEditRequest,
  type DoctorProfile,
  type EditRequest,
  type Institution,
  type NewsArticle,
  type NewsConfig,
  type PaymentRequest,
  type PaymentSettings,
  type PromotionItem,
  type SampleCategoryKey,
  type SampleOverrides,
  type SiteSettings,
} from '../types';
import {
  SAMPLE_INSTITUTIONS,
  SAMPLE_NEWS,
  SAMPLE_NOTES,
  SAMPLE_OFFERS,
} from '../data/seedData';
import { ADMISSION_CIRCULARS } from '../data/admissionData';
import { SAMPLE_FOOD_SPOTS, SAMPLE_HOUSES, SAMPLE_MESS_LISTINGS } from '../data/lifestyleData';
import {
  extractSafeDomain,
  getAccentForCategory,
  loadAdmissionLiveCache,
  mergeAdmissionCirculars,
} from '../utils/admissionMerge';
import { compressImageToDataUrl } from '../utils/imageCompress';
import { AdminNewsSection, type NewsCollectResult, type NewsEnhanceResult } from './AdminNewsSection';
import { AdminPromotionsSection, type NewPromotionInput } from './AdminPromotionsSection';
import type { NewNewsInput } from './NewsView';

export type AdminTab = 'pending' | 'edits' | 'doctors' | 'payments' | 'all' | 'admissions' | 'news' | 'promotions' | 'samples' | 'settings' | 'site';

interface Props {
  initialTab?: AdminTab;
  allInstitutions: Institution[];
  editRequests: EditRequest[];
  doctors?: DoctorProfile[];
  doctorEditRequests?: DoctorEditRequest[];
  onApproveDoctor?: (doc: DoctorProfile) => Promise<void>;
  onRejectDoctor?: (doc: DoctorProfile) => Promise<void>;
  onEditDoctor?: (doc: DoctorProfile) => void;
  onDeleteDoctor?: (id: string) => Promise<void>;
  onApproveDoctorEditRequest?: (req: DoctorEditRequest) => Promise<void>;
  onRejectDoctorEditRequest?: (req: DoctorEditRequest) => Promise<void>;
  onOpenLiveExamAdmin?: () => void;
  payments: PaymentRequest[];
  paymentSettings: PaymentSettings;
  siteSettings: SiteSettings;
  newsArticles?: NewsArticle[];
  newsConfig?: NewsConfig;
  promotions?: PromotionItem[];
  onCreatePromotion?: (data: NewPromotionInput) => Promise<void>;
  onUpdatePromotion?: (id: string, patch: Partial<NewPromotionInput>) => Promise<void>;
  onDeletePromotion?: (id: string) => Promise<void>;
  onAddNews?: (data: NewNewsInput) => Promise<void>;
  onUpdateNews?: (id: string, patch: Partial<NewNewsInput>) => Promise<void>;
  onDeleteNews?: (id: string) => Promise<void>;
  onSaveNewsConfig?: (config: NewsConfig) => Promise<void>;
  onCollectLatestNews?: () => Promise<NewsCollectResult>;
  onEnhanceNews?: (input: {
    title: string;
    source: string;
    excerpt: string;
    body: string;
    externalUrl?: string;
  }) => Promise<NewsEnhanceResult>;
  onClose: () => void;
  onApproveInstitution: (inst: Institution) => Promise<void>;
  onRejectInstitution: (inst: Institution) => Promise<void>;
  onToggleFeatured: (inst: Institution) => Promise<void>;
  onEditInstitution: (inst: Institution) => void;
  onDeleteInstitution: (id: string) => Promise<void>;
  onApproveEditRequest: (req: EditRequest) => Promise<void>;
  onRejectEditRequest: (req: EditRequest) => Promise<void>;
  onApprovePayment: (pay: PaymentRequest) => Promise<void>;
  onRejectPayment: (pay: PaymentRequest) => Promise<void>;
  onSavePaymentSettings: (settings: PaymentSettings) => Promise<void>;
  onSaveSiteSettings: (settings: SiteSettings) => Promise<void>;
  sampleOverrides?: SampleOverrides;
  onUpdateSampleOverrides?: (next: SampleOverrides) => Promise<void>;
  admissionOverrides?: Record<string, AdmissionOverrideDoc>;
  onSaveAdmissionOverride?: (
    id: string,
    data: Omit<AdmissionOverrideDoc, 'id' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onDeleteAdmissionOverride?: (id: string) => Promise<void>;
  onOpenAdmissionTab?: () => void;
  onDownloadBackup?: () => void;
  supportUnreadCount?: number;
  onOpenSupportChat?: () => void;
}

export function AdminPanelModal({
  initialTab = 'pending',
  allInstitutions,
  editRequests,
  doctors = [],
  doctorEditRequests = [],
  onApproveDoctor,
  onRejectDoctor,
  onEditDoctor,
  onDeleteDoctor,
  onApproveDoctorEditRequest,
  onRejectDoctorEditRequest,
  onOpenLiveExamAdmin,
  payments,
  paymentSettings,
  siteSettings,
  newsArticles = [],
  newsConfig = DEFAULT_NEWS_CONFIG,
  promotions = [],
  onCreatePromotion,
  onUpdatePromotion,
  onDeletePromotion,
  onAddNews,
  onUpdateNews,
  onDeleteNews,
  onSaveNewsConfig,
  onCollectLatestNews,
  onEnhanceNews,
  onClose,
  onApproveInstitution,
  onRejectInstitution,
  onToggleFeatured,
  onEditInstitution,
  onDeleteInstitution,
  onApproveEditRequest,
  onRejectEditRequest,
  onApprovePayment,
  onRejectPayment,
  onSavePaymentSettings,
  onSaveSiteSettings,
  sampleOverrides,
  onUpdateSampleOverrides,
  admissionOverrides = {},
  onSaveAdmissionOverride,
  onDeleteAdmissionOverride,
  onOpenAdmissionTab,
  onDownloadBackup,
  supportUnreadCount = 0,
  onOpenSupportChat,
}: Props) {
  const [tab, setTab] = useState<AdminTab>(initialTab);
  const [tabHistory, setTabHistory] = useState<AdminTab[]>([]);
  function navigateTab(next: AdminTab) {
    if (next === tab) return;
    setTabHistory((prev) => [...prev.slice(-15), tab]);
    setTab(next);
  }
  function handleBack() {
    if (tabHistory.length > 0) {
      const prevTab = tabHistory[tabHistory.length - 1];
      setTabHistory((prev) => prev.slice(0, -1));
      setTab(prevTab);
    } else {
      onClose();
    }
  }
  const [busyId, setBusyId] = useState<string | null>(null);
  const [draftSettings, setDraftSettings] = useState<PaymentSettings>(paymentSettings);
  const [draftSite, setDraftSite] = useState<SiteSettings>(() => ({
    ...siteSettings,
    supportEmail:
      siteSettings.supportEmail &&
      siteSettings.supportEmail.trim().toLowerCase() !== 'rajeduhub3821@gmail.com'
        ? siteSettings.supportEmail
        : 'hmjewelbd@gmail.com',
    heroTitle: siteSettings.heroTitle || DEFAULT_HERO_TITLE,
    heroSubtitle: siteSettings.heroSubtitle || DEFAULT_HERO_SUBTITLE,
    heroImageUrl: siteSettings.heroImageUrl || '',
    menuLabels: { ...(siteSettings.menuLabels || {}) },
    customAreas: normalizeCustomAreas(siteSettings.customAreas),
    showSmartQuickAccess: siteSettings.showSmartQuickAccess !== false,
    showNewsMenu: siteSettings.showNewsMenu === true,
  }));
  const [newAreaInput, setNewAreaInput] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);
  const [savingSite, setSavingSite] = useState(false);
  const [coverBusy, setCoverBusy] = useState(false);
  const [coverErr, setCoverErr] = useState('');
  const coverFileRef = useRef<HTMLInputElement | null>(null);
  const [expandedSampleCat, setExpandedSampleCat] = useState<SampleCategoryKey | null>(null);
  const [confirmHideAllCat, setConfirmHideAllCat] = useState<SampleCategoryKey | 'ALL' | null>(null);

  const MENU_ORDER: AppTab[] = [
    'directory',
    'offers',
    'admission',
    'notes',
    'generator',
    'mess',
    'house',
    'food',
    'news',
    'doctors',
  ];

  async function handleCoverUpload(file?: File | null) {
    if (!file) return;
    setCoverBusy(true);
    setCoverErr('');
    try {
      const compressed = await compressImageToDataUrl(file, {
        maxSize: 1200,
        quality: 0.75,
        maxChars: 190000,
      });
      setDraftSite((prev) => ({ ...prev, heroImageUrl: compressed }));
    } catch (err) {
      setCoverErr(err instanceof Error ? err.message : 'কাভার ছবি প্রসেস করা যায়নি।');
    } finally {
      setCoverBusy(false);
    }
  }

  const pendingInstitutions = allInstitutions.filter((i) => !i.isSample && i.status === 'pending');
  const pendingEdits = editRequests.filter((r) => r.status === 'pending');
  const pendingPayments = payments.filter((p) => p.status === 'pending');
  const managedInstitutions = allInstitutions.filter((i) => !i.isSample);

  async function runAction(id: string, fn: () => Promise<void>) {
    setBusyId(id);
    try {
      await fn();
    } finally {
      setBusyId(null);
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await onSavePaymentSettings(draftSettings);
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleSaveSite(e: React.FormEvent) {
    e.preventDefault();
    setSavingSite(true);
    try {
      await onSaveSiteSettings(draftSite);
    } finally {
      setSavingSite(false);
    }
  }

  const liveAdmCache = loadAdmissionLiveCache();
  const mergedAdmissions = mergeAdmissionCirculars(
    ADMISSION_CIRCULARS,
    liveAdmCache?.items || [],
    liveAdmCache?.syncedAt,
    admissionOverrides
  );
  const hiddenAdmissionsCount = mergedAdmissions.filter((x) => x.isHidden).length;

  const pendingNewsCount = newsArticles.filter((a) => !a.isSample && a.status === 'pending').length;

  const activePromotionsCount = promotions.filter((p) => p.isActive).length;
  const pendingDoctors = doctors.filter((d) => !d.isInitialVerified && d.status === 'pending');
  const pendingDoctorEdits = doctorEditRequests.filter((r) => r.status === 'pending');
  const doctorsAttentionCount = pendingDoctors.length + pendingDoctorEdits.length;

  const tabs: { id: AdminTab; label: string; count?: number }[] = [
    { id: 'pending', label: 'আবেদন', count: pendingInstitutions.length },
    { id: 'edits', label: 'এডিট রিকোয়েস্ট', count: pendingEdits.length },
    { id: 'doctors', label: 'ডাক্তার ও সংশোধন', count: doctorsAttentionCount > 0 ? doctorsAttentionCount : undefined },
    { id: 'payments', label: 'পেমেন্ট যাচাই', count: pendingPayments.length },
    { id: 'all', label: 'সকল তথ্য', count: managedInstitutions.length },
    { id: 'admissions', label: 'এডমিশন তথ্য', count: mergedAdmissions.length },
    { id: 'news', label: 'সংবাদ', count: pendingNewsCount > 0 ? pendingNewsCount : undefined },
    { id: 'promotions', label: 'প্রচার ও বিজ্ঞাপন', count: activePromotionsCount > 0 ? activePromotionsCount : undefined },
    { id: 'samples', label: 'নমুনা তথ্য' },
    { id: 'settings', label: 'পেমেন্ট সেটিংস' },
    { id: 'site', label: 'সাইট ও ফুটার' },
  ];

  const inputCls =
    'w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#0F1817] px-3 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/60 backdrop-blur-sm p-0 md:p-6 overflow-hidden"
      role="dialog"
      aria-modal="true"
    >
      <div
        className="animate-sheet-up w-full max-w-full min-w-0 md:max-w-3xl max-h-[92dvh] md:max-h-[90vh] flex flex-col rounded-t-3xl md:rounded-3xl bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#223330] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-full min-w-0 flex items-center justify-between gap-2 px-3.5 sm:px-5 py-3.5 sm:py-4 border-b border-slate-200 dark:border-[#223330] bg-amber-50/70 dark:bg-amber-950/20">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <ModalBackButton onClick={handleBack} />
            <ShieldCheck className="w-5 h-5 text-amber-700 dark:text-amber-300 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold truncate">সুপার এডমিন কন্ট্রোল প্যানেল</h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                সকল প্রতিষ্ঠান/শিক্ষক আবেদন অনুমোদন, এডিট, ডিলিট ও পেমেন্ট যাচাই
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full hover:bg-black/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Bar (horizontal scroll on mobile, multi-row wrap on PC so every button stays visible) */}
        <div className="w-full max-w-full min-w-0 flex md:flex-wrap items-center gap-1.5 overflow-x-auto md:overflow-x-visible no-scrollbar px-3.5 sm:px-5 py-2.5 sm:py-3 border-b border-slate-200 dark:border-[#223330] shrink-0">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => navigateTab(t.id)}
              className={`min-h-[36px] md:min-h-[34px] px-3 md:px-2.5 rounded-xl text-xs md:text-[11.5px] font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors ${
                tab === t.id
                  ? 'bg-teal-700 text-white'
                  : 'border border-slate-200 dark:border-[#243734] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#1C2B28]'
              }`}
            >
              {t.id === 'admissions' && <GraduationCap className="w-3.5 h-3.5" />}
              {t.id === 'doctors' && <Stethoscope className="w-3.5 h-3.5" />}
              {t.id === 'news' && <Newspaper className="w-3.5 h-3.5" />}
              {t.id === 'promotions' && <Megaphone className="w-3.5 h-3.5" />}
              {t.id === 'samples' && <Database className="w-3.5 h-3.5" />}
              {t.id === 'settings' && <Settings className="w-3.5 h-3.5" />}
              {t.id === 'site' && <Globe className="w-3.5 h-3.5" />}
              {t.id === 'payments' && <CreditCard className="w-3.5 h-3.5" />}
              {t.label}
              {t.count !== undefined && (
                <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                  tab === t.id ? 'bg-white/25 text-white' : 'bg-slate-200 dark:bg-[#243734] text-slate-700 dark:text-slate-200'
                }`}>
                  {toBengaliDigits(t.count)}
                </span>
              )}
            </button>
          ))}
          {onOpenLiveExamAdmin && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenLiveExamAdmin();
              }}
              className="min-h-[36px] md:min-h-[34px] px-3 md:px-2.5 rounded-xl bg-teal-600/15 border border-teal-500/50 text-teal-800 dark:text-teal-200 hover:bg-teal-600/25 text-xs md:text-[11.5px] font-bold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors"
            >
              <Timer className="w-3.5 h-3.5" />
              লাইভ পরীক্ষা কন্ট্রোল
            </button>
          )}
          {onOpenSupportChat && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSupportChat();
              }}
              className="min-h-[36px] md:min-h-[34px] px-3 md:px-2.5 rounded-xl bg-amber-500/20 border border-amber-400/70 text-amber-900 dark:text-amber-200 hover:bg-amber-500/30 text-xs md:text-[11.5px] font-bold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors"
            >
              <MessageSquareText className="w-3.5 h-3.5" />
              হেল্প চ্যাট ইনবক্স
              {supportUnreadCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold tabular-nums">
                  {toBengaliDigits(supportUnreadCount)}
                </span>
              )}
            </button>
          )}
        </div>

        <div className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden p-4 sm:p-5 space-y-4">
          {/* Pending Applications */}
          {tab === 'pending' && (
            pendingInstitutions.length === 0 ? (
              <p className="text-sm text-center text-slate-500 dark:text-slate-400 py-10">
                অনুমোদনের অপেক্ষায় কোনো নতুন আবেদন নেই।
              </p>
            ) : (
              pendingInstitutions.map((inst) => (
                <div
                  key={inst.id}
                  className="rounded-2xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/30 dark:bg-amber-950/10 p-4 space-y-3"
                >
                  <div className="flex items-start gap-3">
                    {inst.institutionPhoto ? (
                      <img src={inst.institutionPhoto} alt={inst.name} loading="lazy" decoding="async" className="w-16 h-16 rounded-2xl object-cover shrink-0" />
                    ) : (
                      <div className="w-16 h-16 rounded-2xl bg-teal-800/15 text-teal-800 dark:text-teal-300 flex items-center justify-center font-bold text-xs shrink-0">
                        ছবি নেই
                      </div>
                    )}
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-bold text-sm">{inst.name}</p>
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-lg bg-slate-200/70 dark:bg-[#243734]">
                          {CATEGORY_LABELS[inst.category]}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        {inst.headTeacher} · {inst.area} · {inst.phone}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {inst.address}
                      </p>
                      {(inst.subjects || []).length > 0 && (
                        <p className="text-xs text-teal-800 dark:text-teal-300">
                          বিষয়: {(inst.subjects || []).join(', ')}
                        </p>
                      )}
                    </div>
                    {inst.headTeacherPhoto && (
                      <img
                        src={inst.headTeacherPhoto}
                        alt={inst.headTeacher}
                        className="w-12 h-12 rounded-full object-cover ring-2 ring-white shrink-0"
                      />
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-amber-200/60 dark:border-amber-900/40">
                    <button
                      type="button"
                      disabled={busyId === inst.id}
                      onClick={() => runAction(inst.id, () => onApproveInstitution(inst))}
                      className="min-h-[38px] px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      অনুমোদন করুন
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditInstitution(inst)}
                      className="min-h-[38px] px-3.5 rounded-xl border border-slate-300 dark:border-[#2B403C] text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      এডিট
                    </button>
                    <button
                      type="button"
                      disabled={busyId === inst.id}
                      onClick={() => runAction(inst.id, () => onRejectInstitution(inst))}
                      className="min-h-[38px] px-3.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      প্রত্যাখ্যান
                    </button>
                    <a
                      href={buildWhatsAppUrl(inst.whatsapp || inst.phone)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[38px] px-3 rounded-xl border border-emerald-400 text-emerald-700 dark:text-emerald-300 text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      WhatsApp
                    </a>
                    <a
                      href={buildMapsUrl(inst.name, inst.area, inst.mapUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-[#2B403C] text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      ম্যাপ
                    </a>
                  </div>
                </div>
              ))
            )
          )}

          {/* Edit Requests */}
          {tab === 'edits' && (
            pendingEdits.length === 0 ? (
              <p className="text-sm text-center text-slate-500 dark:text-slate-400 py-10">
                কোনো অপেক্ষমাণ এডিট রিকোয়েস্ট নেই।
              </p>
            ) : (
              pendingEdits.map((req) => (
                <div key={req.id} className="rounded-2xl border border-slate-200 dark:border-[#223330] p-4 space-y-3">
                  <div>
                    <p className="text-sm font-bold">{req.institutionName}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      আবেদনকারী: {req.requesterName}
                    </p>
                    {req.note && (
                      <p className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 rounded-xl px-3 py-2 mt-2">
                        নোট: {req.note}
                      </p>
                    )}
                  </div>
                  <div className="text-xs bg-slate-50 dark:bg-[#0F1817] rounded-xl p-3 space-y-1">
                    {req.changes.phone && <p><b>মোবাইল:</b> {req.changes.phone}</p>}
                    {req.changes.whatsapp && <p><b>WhatsApp:</b> {req.changes.whatsapp}</p>}
                    {req.changes.address && <p><b>ঠিকানা:</b> {req.changes.address}</p>}
                    {req.changes.courseFee !== undefined && <p><b>কোর্স ফি:</b> ৳{toBengaliDigits(req.changes.courseFee)}</p>}
                    {req.changes.hourlyFee !== undefined && <p><b>ঘণ্টা রেট:</b> ৳{toBengaliDigits(req.changes.hourlyFee)}</p>}
                    {req.changes.headTeacher && <p><b>শিক্ষক প্রধান:</b> {req.changes.headTeacher}</p>}
                    {req.changes.subjects && req.changes.subjects.length > 0 && (
                      <p><b>বিষয়সমূহ:</b> {req.changes.subjects.join(', ')}</p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busyId === req.id}
                      onClick={() => runAction(req.id, () => onApproveEditRequest(req))}
                      className="min-h-[38px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      অনুমোদন ও আপডেট করুন
                    </button>
                    <button
                      type="button"
                      disabled={busyId === req.id}
                      onClick={() => runAction(req.id, () => onRejectEditRequest(req))}
                      className="min-h-[38px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      প্রত্যাখ্যান
                    </button>
                  </div>
                </div>
              ))
            )
          )}

          {/* Payments */}
          {tab === 'payments' && (
            payments.length === 0 ? (
              <p className="text-sm text-center text-slate-500 dark:text-slate-400 py-10">
                এখনো কোনো পেমেন্ট আবেদন আসেনি।
              </p>
            ) : (
              payments.map((pay) => (
                <div key={pay.id} className="rounded-2xl border border-slate-200 dark:border-[#223330] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1 text-xs">
                    <p className="text-sm font-bold">
                      {pay.userName} · {PLAN_LABELS[pay.planId]} (৳{toBengaliDigits(pay.amount)})
                    </p>
                    <p className="text-slate-600 dark:text-slate-300 tabular-nums">
                      {PAYMENT_METHOD_LABELS[pay.method]} · নম্বর: <b>{pay.senderNumber}</b> · TrxID: <b>{pay.trxId}</b>
                    </p>
                    <p className="font-semibold text-teal-700 dark:text-teal-300">
                      স্ট্যাটাস: {STATUS_LABELS[pay.status]}
                    </p>
                  </div>
                  {pay.status === 'pending' && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busyId === pay.id}
                        onClick={() => runAction(pay.id, () => onApprovePayment(pay))}
                        className="min-h-[38px] px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        চালু করুন
                      </button>
                      <button
                        type="button"
                        disabled={busyId === pay.id}
                        onClick={() => runAction(pay.id, () => onRejectPayment(pay))}
                        className="min-h-[38px] px-3.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        বাতিল
                      </button>
                    </div>
                  )}
                </div>
              ))
            )
          )}

          {/* All Listings */}
          {tab === 'all' && (
            managedInstitutions.length === 0 ? (
              <p className="text-sm text-center text-slate-500 dark:text-slate-400 py-10">
                কোনো ডাটাবেস লিস্টিং নেই।
              </p>
            ) : (
              managedInstitutions.map((inst) => (
                <div key={inst.id} className="rounded-2xl border border-slate-200 dark:border-[#223330] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {inst.headTeacherPhoto || inst.institutionPhoto ? (
                      <img
                        src={inst.headTeacherPhoto || inst.institutionPhoto}
                        alt={inst.name}
                        className="w-11 h-11 rounded-full object-cover shrink-0"
                      />
                    ) : null}
                    <div className="min-w-0">
                      <p className="text-sm font-bold truncate">{inst.name}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {CATEGORY_LABELS[inst.category]} · {inst.area} · {STATUS_LABELS[inst.status || 'approved']}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => runAction(inst.id, () => onToggleFeatured(inst))}
                      className={`min-h-[36px] px-2.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 ${
                        inst.isFeatured ? 'border-amber-500 bg-amber-50 text-amber-800 dark:bg-amber-950/30 dark:text-amber-300' : 'border-slate-300 dark:border-[#2B403C]'
                      }`}
                    >
                      <Star className={`w-3.5 h-3.5 ${inst.isFeatured ? 'fill-amber-500' : ''}`} />
                      ফিচার্ড
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditInstitution(inst)}
                      className="min-h-[36px] px-2.5 rounded-xl border border-slate-300 dark:border-[#2B403C] text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      এডিট
                    </button>
                    <button
                      type="button"
                      disabled={busyId === inst.id}
                      onClick={() => runAction(inst.id, () => onDeleteInstitution(inst.id))}
                      className="min-h-[36px] px-2.5 rounded-xl border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      মুছুন
                    </button>
                  </div>
                </div>
              ))
            )
          )}

          {/* Payment Settings */}
          {tab === 'settings' && (
            <form onSubmit={handleSaveSettings} className="space-y-4 max-w-lg">
              <div>
                <label className="block text-xs font-semibold mb-1">বিকাশ নম্বর (bKash)</label>
                <input
                  type="text"
                  maxLength={30}
                  value={draftSettings.bkashNumber}
                  onChange={(e) => setDraftSettings({ ...draftSettings, bkashNumber: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">নগদ নম্বর (Nagad)</label>
                <input
                  type="text"
                  maxLength={30}
                  value={draftSettings.nagadNumber}
                  onChange={(e) => setDraftSettings({ ...draftSettings, nagadNumber: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">রকেট নম্বর (Rocket)</label>
                <input
                  type="text"
                  maxLength={30}
                  value={draftSettings.rocketNumber}
                  onChange={(e) => setDraftSettings({ ...draftSettings, rocketNumber: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">মাসিক মূল্য (টাকা)</label>
                  <input
                    type="number"
                    min={1}
                    max={100000}
                    value={draftSettings.monthlyPrice}
                    onChange={(e) => setDraftSettings({ ...draftSettings, monthlyPrice: Number(e.target.value) || 99 })}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">বার্ষিক মূল্য (টাকা)</label>
                  <input
                    type="number"
                    min={1}
                    max={500000}
                    value={draftSettings.yearlyPrice}
                    onChange={(e) => setDraftSettings({ ...draftSettings, yearlyPrice: Number(e.target.value) || 799 })}
                    className={inputCls}
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">পেমেন্ট নির্দেশনা</label>
                <textarea
                  rows={3}
                  maxLength={600}
                  value={draftSettings.instructions}
                  onChange={(e) => setDraftSettings({ ...draftSettings, instructions: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#0F1817] p-3 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
              <button
                type="submit"
                disabled={savingSettings}
                className="min-h-[44px] px-6 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-sm font-bold"
              >
                {savingSettings ? 'সংরক্ষণ হচ্ছে...' : 'পেমেন্ট সেটিংস সেভ করুন'}
              </button>
            </form>
          )}

          {/* Site & Footer Settings */}
          {tab === 'site' && (
            <form onSubmit={handleSaveSite} className="space-y-4 max-w-2xl">
              <div className="rounded-xl bg-amber-50 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-800/60 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200">
                এখানে পরিবর্তন করা তথ্য অ্যাপের ফুটার, যোগাযোগ ও হেল্পলাইনে সবার জন্য সাথে সাথে আপডেট হবে।
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold mb-1">সাইটের ট্যাগলাইন *</label>
                  <input
                    type="text"
                    required
                    maxLength={160}
                    value={draftSite.tagline}
                    onChange={(e) => setDraftSite({ ...draftSite, tagline: e.target.value })}
                    className={inputCls}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold mb-1">সংক্ষিপ্ত পরিচিতি (ফুটারের বিবরণ) *</label>
                  <textarea
                    rows={2}
                    required
                    maxLength={600}
                    value={draftSite.aboutText}
                    onChange={(e) => setDraftSite({ ...draftSite, aboutText: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#0F1817] p-3 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">হেল্পলাইন মোবাইল নম্বর</label>
                  <input
                    type="tel"
                    maxLength={40}
                    value={draftSite.supportPhone}
                    onChange={(e) => setDraftSite({ ...draftSite, supportPhone: e.target.value })}
                    className={inputCls}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">হেল্পলাইন WhatsApp নম্বর</label>
                  <input
                    type="tel"
                    maxLength={40}
                    value={draftSite.supportWhatsapp}
                    onChange={(e) => setDraftSite({ ...draftSite, supportWhatsapp: e.target.value })}
                    className={inputCls}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">যোগাযোগের ইমেইল</label>
                  <input
                    type="email"
                    maxLength={120}
                    value={draftSite.supportEmail}
                    onChange={(e) => setDraftSite({ ...draftSite, supportEmail: e.target.value })}
                    className={inputCls}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">অফিস সময়সূচি</label>
                  <input
                    type="text"
                    maxLength={120}
                    value={draftSite.officeHours}
                    onChange={(e) => setDraftSite({ ...draftSite, officeHours: e.target.value })}
                    className={inputCls}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold mb-1">অফিসের ঠিকানা</label>
                  <input
                    type="text"
                    maxLength={240}
                    value={draftSite.officeAddress}
                    onChange={(e) => setDraftSite({ ...draftSite, officeAddress: e.target.value })}
                    className={inputCls}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Facebook লিংক (ঐচ্ছিক)</label>
                  <input
                    type="url"
                    maxLength={300}
                    value={draftSite.facebookUrl}
                    onChange={(e) => setDraftSite({ ...draftSite, facebookUrl: e.target.value })}
                    placeholder="https://facebook.com/..."
                    className={inputCls}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">YouTube লিংক (ঐচ্ছিক)</label>
                  <input
                    type="url"
                    maxLength={300}
                    value={draftSite.youtubeUrl}
                    onChange={(e) => setDraftSite({ ...draftSite, youtubeUrl: e.target.value })}
                    placeholder="https://youtube.com/..."
                    className={inputCls}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold mb-1">ফুটার নোটিশ বার্তা</label>
                  <input
                    type="text"
                    maxLength={300}
                    value={draftSite.noticeText}
                    onChange={(e) => setDraftSite({ ...draftSite, noticeText: e.target.value })}
                    className={inputCls}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold mb-1">কপিরাইট লাইন</label>
                  <input
                    type="text"
                    maxLength={160}
                    value={draftSite.copyrightText}
                    onChange={(e) => setDraftSite({ ...draftSite, copyrightText: e.target.value })}
                    className={inputCls}
                  />
                </div>
              </div>

              {/* Smart Quick Access Visibility Toggle (Super Admin) */}
              <div className="rounded-2xl border border-teal-200 dark:border-teal-800/60 bg-teal-50/50 dark:bg-teal-950/20 p-4 flex items-center justify-between gap-4">
                <div className="space-y-0.5 min-w-0">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-teal-100">
                    স্মার্ট কুইক এক্সেস (কুইক উইজেট)
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {draftSite.showSmartQuickAccess !== false
                      ? 'বর্তমানে চালু — হোমপেজে স্মার্ট কুইক এক্সেস দেখানো হচ্ছে।'
                      : 'বর্তমানে বন্ধ — হোমপেজ থেকে সম্পূর্ণ লুকানো রয়েছে।'}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={draftSite.showSmartQuickAccess !== false}
                  onClick={() =>
                    setDraftSite((prev) => ({
                      ...prev,
                      showSmartQuickAccess: prev.showSmartQuickAccess === false,
                    }))
                  }
                  className={`relative inline-flex h-7 w-13 shrink-0 items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${
                    draftSite.showSmartQuickAccess !== false
                      ? 'bg-teal-600'
                      : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                      draftSite.showSmartQuickAccess !== false ? 'translate-x-7' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {/* Public News Menu Visibility Toggle (Strictly Super Admin Activated) */}
              <div className="rounded-2xl border border-rose-200 dark:border-rose-800/60 bg-rose-50/50 dark:bg-rose-950/20 p-4 flex items-center justify-between gap-4">
                <div className="space-y-0.5 min-w-0">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-rose-100">
                    শিক্ষা নিউজ মেনু (সুপার এডমিন নিয়ন্ত্রণ)
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {draftSite.showNewsMenu === true
                      ? 'বর্তমানে সক্রিয় — সাধারণ ব্যবহারকারীরা নিউজ মেনু দেখতে পাচ্ছেন।'
                      : 'বর্তমানে স্থায়ীভাবে অদৃশ্য — কেবলমাত্র আপনি সক্রিয় করলে সবার জন্য চালু হবে।'}
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={draftSite.showNewsMenu === true}
                  onClick={() =>
                    setDraftSite((prev) => ({
                      ...prev,
                      showNewsMenu: prev.showNewsMenu !== true,
                    }))
                  }
                  className={`relative inline-flex h-7 w-13 shrink-0 items-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 ${
                    draftSite.showNewsMenu === true
                      ? 'bg-rose-600'
                      : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                      draftSite.showNewsMenu === true ? 'translate-x-7' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {/* Hero Cover Banner Customization */}
              <div className="rounded-2xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/40 dark:bg-amber-950/15 p-4 space-y-3">
                <h4 className="text-sm font-bold text-slate-900 dark:text-amber-100">
                  কাভার ব্যানার ও ছবি পরিবর্তন (সুপার এডমিন)
                </h4>
                <div>
                  <label className="block text-xs font-semibold mb-1">কাভার শিরোনাম</label>
                  <input
                    type="text"
                    maxLength={160}
                    value={draftSite.heroTitle || ''}
                    onChange={(e) => setDraftSite({ ...draftSite, heroTitle: e.target.value })}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">কাভার বিবরণ (সাবটাইটেল)</label>
                  <textarea
                    rows={2}
                    maxLength={360}
                    value={draftSite.heroSubtitle || ''}
                    onChange={(e) => setDraftSite({ ...draftSite, heroSubtitle: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#0F1817] p-3 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
                <div className="space-y-2">
                  <label className="block text-xs font-semibold">কাভার ইমেজ (আপলোড বা HTTPS লিংক)</label>
                  {draftSite.heroImageUrl && (
                    <img
                      src={draftSite.heroImageUrl}
                      alt="কাভার প্রিভিউ"
                      className="w-full h-32 object-cover rounded-xl border border-slate-200 dark:border-[#2B403C]"
                    />
                  )}
                  <div className="flex flex-wrap gap-2">
                    <input
                      ref={coverFileRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        void handleCoverUpload(e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      disabled={coverBusy}
                      onClick={() => coverFileRef.current?.click()}
                      className="min-h-[38px] px-3.5 rounded-xl bg-slate-900 dark:bg-amber-500 text-white dark:text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      {coverBusy ? 'প্রসেস হচ্ছে...' : 'নতুন কাভার ছবি আপলোড'}
                    </button>
                    {draftSite.heroImageUrl && (
                      <button
                        type="button"
                        onClick={() => setDraftSite({ ...draftSite, heroImageUrl: '' })}
                        className="min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-[#2B403C] text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        ডিফল্ট ছবি ফিরিয়ে আনুন
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={draftSite.heroImageUrl?.startsWith('data:') ? '' : draftSite.heroImageUrl || ''}
                    onChange={(e) => setDraftSite({ ...draftSite, heroImageUrl: e.target.value.trim() })}
                    placeholder="অথবা https://... ছবির সরাসরি লিংক দিন"
                    className={inputCls}
                  />
                  {coverErr && (
                    <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">{coverErr}</p>
                  )}
                </div>
              </div>

              {/* Custom Menu Names */}
              <div className="rounded-2xl border border-slate-200 dark:border-[#223330] bg-slate-50/70 dark:bg-[#0E1715] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    মেনুবারের নাম পরিবর্তন
                  </h4>
                  <button
                    type="button"
                    onClick={() => setDraftSite({ ...draftSite, menuLabels: {} })}
                    className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline inline-flex items-center gap-1"
                  >
                    <RotateCcw className="w-3 h-3" />
                    ডিফল্ট নাম ফিরিয়ে আনুন
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {MENU_ORDER.map((mKey) => (
                    <div key={mKey}>
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                        ডিফল্ট: {DEFAULT_MENU_LABELS[mKey]}
                      </label>
                      <input
                        type="text"
                        maxLength={32}
                        value={draftSite.menuLabels?.[mKey] ?? ''}
                        placeholder={DEFAULT_MENU_LABELS[mKey]}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDraftSite((prev) => ({
                            ...prev,
                            menuLabels: {
                              ...(prev.menuLabels || {}),
                              [mKey]: val,
                            },
                          }));
                        }}
                        className={inputCls}
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Permanent Custom Areas Management (Super Admin) */}
              <div className="rounded-2xl border border-teal-200 dark:border-teal-800/60 bg-teal-50/40 dark:bg-teal-950/15 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-teal-700 dark:text-teal-300" />
                    <h4 className="text-sm font-bold text-slate-900 dark:text-teal-100">
                      এলাকা তালিকা ব্যবস্থাপনা (সকল এলাকা ড্রপডাউন ও ফুটার)
                    </h4>
                  </div>
                  <span className="text-[11px] font-semibold text-teal-800 dark:text-teal-300 tabular-nums">
                    মোট নতুন এলাকা: {toBengaliDigits((draftSite.customAreas || []).length)}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  এখানে যেকোনো নতুন এলাকার নাম যুক্ত করে সেভ করলে তা অ্যাপের সকল “সকল এলাকা” ড্রপডাউন ও ফুটারে স্থায়ীভাবে প্রদর্শিত হবে।
                </p>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    maxLength={100}
                    value={newAreaInput}
                    onChange={(e) => setNewAreaInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        const clean = newAreaInput.trim().replace(/\s+/g, ' ');
                        if (clean.length < 2) return;
                        setDraftSite((prev) => ({
                          ...prev,
                          customAreas: normalizeCustomAreas([...(prev.customAreas || []), clean]),
                        }));
                        setNewAreaInput('');
                      }
                    }}
                    placeholder="যেমন: হড়গ্রাম, কাটাখালী, নওহাটা, পদ্মা আবাসিক..."
                    className={inputCls}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const clean = newAreaInput.trim().replace(/\s+/g, ' ');
                      if (clean.length < 2) return;
                      setDraftSite((prev) => ({
                        ...prev,
                        customAreas: normalizeCustomAreas([...(prev.customAreas || []), clean]),
                      }));
                      setNewAreaInput('');
                    }}
                    className="min-h-[42px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    এলাকা যুক্ত করুন
                  </button>
                </div>

                {(draftSite.customAreas || []).length > 0 ? (
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold text-teal-800 dark:text-teal-300">
                      আপনার যুক্ত করা স্থায়ী এলাকাসমূহ:
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {(draftSite.customAreas || []).map((area) => (
                        <span
                          key={area}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-[#0F1817] border border-teal-300 dark:border-teal-800 text-xs font-medium text-slate-800 dark:text-teal-100"
                        >
                          {area}
                          <button
                            type="button"
                            aria-label={`${area} মুছে ফেলুন`}
                            onClick={() =>
                              setDraftSite((prev) => ({
                                ...prev,
                                customAreas: (prev.customAreas || []).filter((a) => a !== area),
                              }))
                            }
                            className="text-rose-600 hover:text-rose-700 dark:text-rose-400"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    এখনো কোনো অতিরিক্ত এলাকা যুক্ত করা হয়নি।
                  </p>
                )}

                <details className="text-[11px] text-slate-600 dark:text-slate-400">
                  <summary className="cursor-pointer font-semibold hover:text-teal-700 dark:hover:text-teal-300">
                    ডিফল্ট এলাকাসমূহ দেখুন ({toBengaliDigits(RAJSHAHI_AREAS.length - 1)}টি)
                  </summary>
                  <div className="flex flex-wrap gap-1.5 pt-2">
                    {RAJSHAHI_AREAS.filter((a) => a !== 'সকল এলাকা').map((area) => (
                      <span
                        key={area}
                        className="px-2 py-0.5 rounded bg-white/80 dark:bg-[#0F1817] border border-slate-200 dark:border-[#243734] text-[11px]"
                      >
                        {area}
                      </span>
                    ))}
                  </div>
                </details>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="submit"
                  disabled={savingSite || coverBusy}
                  className="min-h-[44px] px-6 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-sm font-bold"
                >
                  {savingSite ? 'সংরক্ষণ হচ্ছে...' : 'সাইট, এলাকা, কাভার, মেনু ও ফুটার সেভ করুন'}
                </button>
                {onDownloadBackup && (
                  <button
                    type="button"
                    onClick={onDownloadBackup}
                    className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#0F1817] hover:bg-slate-50 dark:hover:bg-[#1C2B28] text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Download className="w-4 h-4 text-teal-700 dark:text-teal-300" />
                    পূর্ণাঙ্গ ডেটা ব্যাকআপ (.json)
                  </button>
                )}
              </div>
            </form>
          )}

          {/* ADMISSION PORTALS MANAGER TAB */}
          {tab === 'admissions' && onSaveAdmissionOverride && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-cyan-50/80 dark:bg-cyan-950/25 border border-cyan-200 dark:border-cyan-800/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-cyan-100">
                    এডমিশন মেনুর সকল প্রতিষ্ঠান ({toBengaliDigits(mergedAdmissions.length)}টি)
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-cyan-200/85">
                    চালু: {toBengaliDigits(mergedAdmissions.length - hiddenAdmissionsCount)}টি · লুকানো:{' '}
                    {toBengaliDigits(hiddenAdmissionsCount)}টি। হাইড করা প্রতিষ্ঠানের তথ্যও পেছনে স্বয়ংক্রিয়ভাবে আপডেট হতে থাকে।
                  </p>
                </div>
                {onOpenAdmissionTab && (
                  <button
                    type="button"
                    onClick={onOpenAdmissionTab}
                    className="min-h-[38px] px-4 rounded-xl bg-[#0F3D5E] hover:bg-[#135A7A] text-white text-xs font-bold shrink-0"
                  >
                    এডমিশন মেনুতে গিয়ে যোগ/এডিট করুন
                  </button>
                )}
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-[#243734] bg-white dark:bg-[#0F1817] divide-y divide-slate-100 dark:divide-[#1D2D2A] max-h-[55vh] overflow-y-auto">
                {mergedAdmissions.map((adm) => {
                  const existing = admissionOverrides[adm.id];
                  const isBusy = busyId === `adm-${adm.id}`;
                  return (
                    <div
                      key={adm.id}
                      className={`px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs ${
                        adm.isHidden ? 'bg-amber-50/45 dark:bg-amber-950/15' : ''
                      }`}
                    >
                      <div className="min-w-0 flex items-center gap-2.5 flex-1">
                        <div
                          className={`w-9 h-9 rounded-lg bg-gradient-to-br ${adm.accentColor} text-white text-[10px] font-extrabold flex items-center justify-center shrink-0`}
                        >
                          {adm.shortCode}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className={`font-bold truncate ${adm.isHidden ? 'text-slate-500 line-through' : ''}`}>
                              {adm.name}
                            </p>
                            {adm.isHidden && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-200 dark:bg-amber-900/70 text-amber-950 dark:text-amber-200 text-[9px] font-bold">
                                লুকানো
                              </span>
                            )}
                            {adm.isCustom && (
                              <span className="px-1.5 py-0.5 rounded bg-cyan-100 dark:bg-cyan-950/70 text-cyan-900 dark:text-cyan-200 text-[9px] font-bold">
                                কাস্টম
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 truncate">
                            {adm.applyWindowLabel} · {adm.feeLabel}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void runAction(`adm-${adm.id}`, async () => {
                              const domObj = extractSafeDomain(existing?.officialUrl || adm.officialUrl);
                              await onSaveAdmissionOverride(adm.id, {
                                isCustom: Boolean(existing?.isCustom ?? adm.isCustom),
                                isHidden: !adm.isHidden,
                                shortCode: (existing?.shortCode || adm.shortCode).slice(0, 16),
                                name: (existing?.name || adm.name).slice(0, 180),
                                nameEn: (existing?.nameEn ?? adm.nameEn ?? '').slice(0, 180),
                                category: existing?.category || adm.category,
                                session: (existing?.session || adm.session || '২০২৬–২৭').slice(0, 40),
                                applyStart: (existing?.applyStart ?? adm.applyStart ?? '').slice(0, 10),
                                applyEnd: (existing?.applyEnd ?? adm.applyEnd ?? '').slice(0, 10),
                                applyWindowLabel: (existing?.applyWindowLabel || adm.applyWindowLabel).slice(0, 140),
                                examDate: (existing?.examDate ?? adm.examDate ?? '').slice(0, 10),
                                examDateLabel: (existing?.examDateLabel || adm.examDateLabel).slice(0, 140),
                                feeLabel: (existing?.feeLabel || adm.feeLabel).slice(0, 120),
                                officialUrl: (domObj?.url || adm.officialUrl || 'https://educationboard.gov.bd').slice(0, 500),
                                officialDomain: (domObj?.domain || adm.officialDomain || 'educationboard.gov.bd').slice(0, 140),
                                portalNote: (existing?.portalNote ?? adm.portalNote ?? '').slice(0, 500),
                                admitCardNote: (existing?.admitCardNote ?? adm.admitCardNote ?? '').slice(0, 220),
                                highlights: (existing?.highlights || adm.highlights || [])
                                  .map((h) => h.slice(0, 95))
                                  .slice(0, 8),
                                isRajshahi: Boolean(existing?.isRajshahi ?? adm.isRajshahi),
                                accentColor: (existing?.accentColor || adm.accentColor || getAccentForCategory(adm.category)).slice(0, 80),
                                editedAtMs: existing ? existing.editedAtMs : 0,
                              });
                            })
                          }
                          className={`min-h-[32px] px-2.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 ${
                            adm.isHidden
                              ? 'bg-emerald-700 text-white'
                              : 'border border-amber-400 text-amber-800 dark:text-amber-200 hover:bg-amber-50'
                          }`}
                        >
                          {adm.isHidden ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                          {adm.isHidden ? 'দৃশ্যমান' : 'হাইড'}
                        </button>
                        {existing && onDeleteAdmissionOverride && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void runAction(`adm-${adm.id}`, () => onDeleteAdmissionOverride(adm.id))
                            }
                            className="min-h-[32px] px-2.5 rounded-lg border border-rose-300 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-[11px] font-bold inline-flex items-center gap-1"
                          >
                            {adm.isCustom ? <Trash2 className="w-3 h-3" /> : <RotateCcw className="w-3 h-3" />}
                            {adm.isCustom ? 'মুছুন' : 'রিসেট'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* SAMPLE DATA MANAGER TAB */}
          {tab === 'samples' && sampleOverrides && onUpdateSampleOverrides && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-amber-50/80 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-800/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-amber-900 dark:text-amber-200">
                    সকল নমুনা তথ্য আংশিক বা সম্পূর্ণ নিয়ন্ত্রণ
                  </h3>
                  <p className="text-xs text-amber-800/90 dark:text-amber-300/90 leading-relaxed">
                    এখানে থেকে যেকোনো একটি নমুনা আইটেম বা পুরো ক্যাটাগরি এক ক্লিকেই সবার অ্যাপ থেকে রিমুভ/লুকাতে বা আবার ফিরিয়ে আনতে পারবেন। (সর্বোচ্চ নিরাপদ — Firestore-এ গ্লোবালি সংরক্ষিত হয়।)
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 shrink-0">
                  {confirmHideAllCat === 'ALL' ? (
                    <>
                      <button
                        type="button"
                        disabled={busyId === 'all-hide'}
                        onClick={() =>
                          void runAction('all-hide', async () => {
                            await onUpdateSampleOverrides({
                              hiddenIds: {
                                institutions: SAMPLE_INSTITUTIONS.map((x) => x.id),
                                offers: SAMPLE_OFFERS.map((x) => x.id),
                                mess: SAMPLE_MESS_LISTINGS.map((x) => x.id),
                                house: SAMPLE_HOUSES.map((x) => x.id),
                                food: SAMPLE_FOOD_SPOTS.map((x) => x.id),
                                notes: SAMPLE_NOTES.map((x) => x.id),
                                news: SAMPLE_NEWS.map((x) => x.id),
                              },
                              edited: sampleOverrides.edited,
                            });
                            setConfirmHideAllCat(null);
                          })
                        }
                        className="min-h-[38px] px-3 rounded-xl bg-rose-600 text-white text-xs font-bold"
                      >
                        নিশ্চিত সব রিমুভ
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmHideAllCat(null)}
                        className="min-h-[38px] px-3 rounded-xl border border-slate-300 text-xs font-semibold"
                      >
                        বাতিল
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmHideAllCat('ALL')}
                      className="min-h-[38px] px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      সব নমুনা রিমুভ
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busyId === 'all-restore'}
                    onClick={() =>
                      void runAction('all-restore', async () => {
                        await onUpdateSampleOverrides({
                          hiddenIds: {
                            institutions: [],
                            offers: [],
                            mess: [],
                            house: [],
                            food: [],
                            notes: [],
                            news: [],
                          },
                          edited: {
                            institutions: {},
                            offers: {},
                            mess: {},
                            house: {},
                            food: {},
                            notes: {},
                            news: {},
                          },
                        });
                      })
                    }
                    className="min-h-[38px] px-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center gap-1"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    সব ফিরিয়ে আনুন
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                {(
                  [
                    {
                      key: 'institutions' as SampleCategoryKey,
                      items: SAMPLE_INSTITUTIONS.map((x) => ({ id: x.id, label: x.name, sub: x.area })),
                    },
                    {
                      key: 'offers' as SampleCategoryKey,
                      items: SAMPLE_OFFERS.map((x) => ({ id: x.id, label: x.title, sub: x.institutionName })),
                    },
                    {
                      key: 'mess' as SampleCategoryKey,
                      items: SAMPLE_MESS_LISTINGS.map((x) => ({ id: x.id, label: x.name, sub: x.area })),
                    },
                    {
                      key: 'house' as SampleCategoryKey,
                      items: SAMPLE_HOUSES.map((x) => ({ id: x.id, label: x.title, sub: x.area })),
                    },
                    {
                      key: 'food' as SampleCategoryKey,
                      items: SAMPLE_FOOD_SPOTS.map((x) => ({ id: x.id, label: x.name, sub: x.area })),
                    },
                    {
                      key: 'notes' as SampleCategoryKey,
                      items: SAMPLE_NOTES.map((x) => ({ id: x.id, label: x.title, sub: x.subject })),
                    },
                    {
                      key: 'news' as SampleCategoryKey,
                      items: SAMPLE_NEWS.map((x) => ({ id: x.id, label: x.title, sub: x.source })),
                    },
                  ]
                ).map(({ key, items }) => {
                  const hiddenList = sampleOverrides.hiddenIds[key] || [];
                  const hiddenSet = new Set(hiddenList);
                  const editedCount = Object.keys(sampleOverrides.edited[key] || {}).length;
                  const activeCount = items.filter((i) => !hiddenSet.has(i.id)).length;
                  const isOpen = expandedSampleCat === key;
                  return (
                    <div
                      key={key}
                      className="rounded-2xl border border-slate-200 dark:border-[#243734] bg-white dark:bg-[#0F1817] overflow-hidden"
                    >
                      <div className="p-4 flex flex-wrap items-center justify-between gap-3">
                        <div className="space-y-0.5">
                          <h4 className="text-sm font-bold">{SAMPLE_CATEGORY_LABELS[key]}</h4>
                          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            চালু: {toBengaliDigits(activeCount)}টি · রিমুভড: {toBengaliDigits(hiddenList.length)}টি
                            {editedCount > 0 ? ` · এডিট: ${toBengaliDigits(editedCount)}টি` : ''}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setExpandedSampleCat(isOpen ? null : key)}
                            className="min-h-[34px] px-3 rounded-lg border border-slate-300 dark:border-[#2B403C] text-xs font-semibold"
                          >
                            {isOpen ? 'তালিকা লুকান' : 'আংশিক নির্বাচন'}
                          </button>
                          {confirmHideAllCat === key ? (
                            <button
                              type="button"
                              disabled={busyId === `hide-${key}`}
                              onClick={() =>
                                void runAction(`hide-${key}`, async () => {
                                  await onUpdateSampleOverrides({
                                    ...sampleOverrides,
                                    hiddenIds: {
                                      ...sampleOverrides.hiddenIds,
                                      [key]: items.map((x) => x.id),
                                    },
                                  });
                                  setConfirmHideAllCat(null);
                                })
                              }
                              className="min-h-[34px] px-3 rounded-lg bg-rose-600 text-white text-xs font-bold"
                            >
                              নিশ্চিত রিমুভ
                            </button>
                          ) : (
                            activeCount > 0 && (
                              <button
                                type="button"
                                onClick={() => setConfirmHideAllCat(key)}
                                className="min-h-[34px] px-3 rounded-lg border border-rose-300 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-xs font-semibold"
                              >
                                সব রিমুভ
                              </button>
                            )
                          )}
                          {(hiddenList.length > 0 || editedCount > 0) && (
                            <button
                              type="button"
                              disabled={busyId === `restore-${key}`}
                              onClick={() =>
                                void runAction(`restore-${key}`, async () => {
                                  await onUpdateSampleOverrides({
                                    hiddenIds: { ...sampleOverrides.hiddenIds, [key]: [] },
                                    edited: { ...sampleOverrides.edited, [key]: {} },
                                  });
                                })
                              }
                              className="min-h-[34px] px-3 rounded-lg bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1"
                            >
                              <RotateCcw className="w-3 h-3" />
                              রিস্টোর
                            </button>
                          )}
                        </div>
                      </div>

                      {isOpen && (
                        <div className="border-t border-slate-200 dark:border-[#243734] max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-[#1D2D2A]">
                          {items.map((item) => {
                            const isHidden = hiddenSet.has(item.id);
                            return (
                              <div
                                key={item.id}
                                className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                              >
                                <div className={`min-w-0 ${isHidden ? 'opacity-50 line-through' : ''}`}>
                                  <p className="font-semibold truncate">{item.label}</p>
                                  <p className="text-[11px] text-slate-500 truncate">{item.sub}</p>
                                </div>
                                <button
                                  type="button"
                                  disabled={busyId === item.id}
                                  onClick={() =>
                                    void runAction(item.id, async () => {
                                      const nextList = isHidden
                                        ? hiddenList.filter((id) => id !== item.id)
                                        : [...hiddenList, item.id];
                                      await onUpdateSampleOverrides({
                                        ...sampleOverrides,
                                        hiddenIds: {
                                          ...sampleOverrides.hiddenIds,
                                          [key]: nextList,
                                        },
                                      });
                                    })
                                  }
                                  className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-bold shrink-0 ${
                                    isHidden
                                      ? 'bg-teal-700 text-white'
                                      : 'border border-rose-300 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30'
                                  }`}
                                >
                                  {isHidden ? 'ফিরিয়ে আনুন' : 'রিমুভ'}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Smart Rajshahi Education News Dashboard */}
          {tab === 'news' && onAddNews && onUpdateNews && onDeleteNews && onSaveNewsConfig && onCollectLatestNews && (
            <AdminNewsSection
              articles={newsArticles}
              newsConfig={newsConfig}
              isNewsMenuActive={siteSettings.showNewsMenu === true}
              onToggleNewsMenu={async (enabled) => {
                const updated: SiteSettings = { ...siteSettings, showNewsMenu: enabled };
                setDraftSite((prev) => ({ ...prev, showNewsMenu: enabled }));
                await onSaveSiteSettings(updated);
              }}
              onAddNews={onAddNews}
              onUpdateNews={onUpdateNews}
              onDeleteNews={onDeleteNews}
              onSaveNewsConfig={onSaveNewsConfig}
              onCollectLatestNews={onCollectLatestNews}
              onEnhanceNews={onEnhanceNews}
            />
          )}

          {/* Smart Promotions & Paid Client Sponsored Ads */}
          {tab === 'promotions' && onCreatePromotion && onUpdatePromotion && onDeletePromotion && (
            <AdminPromotionsSection
              promotions={promotions}
              onCreate={onCreatePromotion}
              onUpdate={onUpdatePromotion}
              onDelete={onDeletePromotion}
            />
          )}

          {/* Doctors Moderation & Information Correction Requests */}
          {tab === 'doctors' && (
            <div className="space-y-5">
              <div className="space-y-2.5">
                <h3 className="text-sm font-bold flex items-center gap-1.5">
                  <Stethoscope className="w-4 h-4 text-cyan-700 dark:text-cyan-300" />
                  অপেক্ষমাণ তথ্য সংশোধন আবেদন ({toBengaliDigits(pendingDoctorEdits.length)})
                </h3>
                {pendingDoctorEdits.length === 0 ? (
                  <p className="text-xs text-slate-500 rounded-xl border border-slate-200 dark:border-[#243734] p-4 text-center">
                    ডাক্তারদের কোনো অপেক্ষমাণ তথ্য সংশোধনের আবেদন নেই।
                  </p>
                ) : (
                  pendingDoctorEdits.map((req) => (
                    <div key={req.id} className="rounded-2xl border border-cyan-200 dark:border-cyan-900/50 p-4 space-y-2.5 text-xs">
                      <div>
                        <p className="text-sm font-bold">{req.doctorName}</p>
                        <p className="text-slate-500">আবেদনকারী: {req.requesterName}</p>
                        {req.note && (
                          <p className="mt-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/30 px-3 py-1.5 text-amber-800 dark:text-amber-200">
                            নোট: {req.note}
                          </p>
                        )}
                      </div>
                      <div className="rounded-xl bg-slate-50 dark:bg-[#0F1817] p-3 space-y-1">
                        {req.changes.chamber && <p><b>চেম্বার:</b> {req.changes.chamber}</p>}
                        {req.changes.visitingHours && <p><b>সময়সূচি:</b> {req.changes.visitingHours}</p>}
                        {req.changes.visitingDays && <p><b>দিন:</b> {req.changes.visitingDays}</p>}
                        {req.changes.feeNew && <p><b>নতুন ফি:</b> {req.changes.feeNew}</p>}
                        {req.changes.serialPhone && <p><b>সিরিয়াল নম্বর:</b> {req.changes.serialPhone}</p>}
                        {req.changes.location && <p><b>লোকেশন:</b> {req.changes.location}</p>}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {onApproveDoctorEditRequest && (
                          <button
                            type="button"
                            disabled={busyId === req.id}
                            onClick={() => runAction(req.id, () => onApproveDoctorEditRequest(req))}
                            className="min-h-[36px] px-3.5 rounded-xl bg-emerald-700 text-white font-bold inline-flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            অনুমোদন ও আপডেট
                          </button>
                        )}
                        {onRejectDoctorEditRequest && (
                          <button
                            type="button"
                            disabled={busyId === req.id}
                            onClick={() => runAction(req.id, () => onRejectDoctorEditRequest(req))}
                            className="min-h-[36px] px-3.5 rounded-xl bg-rose-600 text-white font-bold inline-flex items-center gap-1"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            প্রত্যাখ্যান
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="space-y-2.5">
                <h3 className="text-sm font-bold">
                  নতুন ডাক্তার আবেদন ({toBengaliDigits(pendingDoctors.length)})
                </h3>
                {pendingDoctors.length === 0 ? (
                  <p className="text-xs text-slate-500 rounded-xl border border-slate-200 dark:border-[#243734] p-4 text-center">
                    অনুমোদনের অপেক্ষায় কোনো নতুন ডাক্তারের আবেদন নেই।
                  </p>
                ) : (
                  pendingDoctors.map((docItem) => (
                    <div key={docItem.id} className="rounded-2xl border border-amber-200 dark:border-amber-900/50 p-4 space-y-2 text-xs">
                      <p className="text-sm font-bold">{docItem.name}</p>
                      <p className="text-slate-600 dark:text-slate-300">
                        {docItem.specialty} · {docItem.chamber} · {docItem.serialPhone}
                      </p>
                      <div className="flex flex-wrap gap-2 pt-1">
                        {onApproveDoctor && (
                          <button
                            type="button"
                            disabled={busyId === docItem.id}
                            onClick={() => runAction(docItem.id, () => onApproveDoctor(docItem))}
                            className="min-h-[36px] px-3 rounded-xl bg-emerald-700 text-white font-bold inline-flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            অনুমোদন
                          </button>
                        )}
                        {onEditDoctor && (
                          <button
                            type="button"
                            onClick={() => onEditDoctor(docItem)}
                            className="min-h-[36px] px-3 rounded-xl border border-slate-300 dark:border-[#2B403C] font-semibold inline-flex items-center gap-1"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            এডিট
                          </button>
                        )}
                        {onRejectDoctor && (
                          <button
                            type="button"
                            disabled={busyId === docItem.id}
                            onClick={() => runAction(docItem.id, () => onRejectDoctor(docItem))}
                            className="min-h-[36px] px-3 rounded-xl bg-rose-600 text-white font-bold inline-flex items-center gap-1"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            প্রত্যাখ্যান
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="space-y-2.5">
                <h3 className="text-sm font-bold">
                  তালিকাভুক্ত ডাক্তারগণ ({toBengaliDigits(doctors.filter((d) => !d.isInitialVerified).length)}টি ডাটাবেস এন্ট্রি)
                </h3>
                <div className="max-h-56 overflow-y-auto space-y-2">
                  {doctors
                    .filter((d) => !d.isInitialVerified)
                    .map((docItem) => (
                      <div
                        key={docItem.id}
                        className="rounded-xl border border-slate-200 dark:border-[#243734] p-3 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-bold truncate">{docItem.name}</p>
                          <p className="text-slate-500 truncate">
                            {docItem.specialty} · {docItem.chamber}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {onEditDoctor && (
                            <button
                              type="button"
                              onClick={() => onEditDoctor(docItem)}
                              className="min-h-[32px] px-2.5 rounded-lg border border-slate-300 dark:border-[#2B403C] font-semibold"
                            >
                              এডিট
                            </button>
                          )}
                          {onDeleteDoctor && (
                            <button
                              type="button"
                              disabled={busyId === docItem.id}
                              onClick={() => runAction(docItem.id, () => onDeleteDoctor(docItem.id))}
                              className="min-h-[32px] px-2.5 rounded-lg border border-rose-300 text-rose-600 font-semibold"
                            >
                              মুছুন
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
