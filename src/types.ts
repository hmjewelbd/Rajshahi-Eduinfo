export type InstitutionCategory =
  | 'coaching'
  | 'tutor'
  | 'school'
  | 'college'
  | 'madrasa'
  | 'university'
  | 'other';

export type ListingStatus = 'pending' | 'approved' | 'rejected';

export interface InstitutionBatch {
  name: string;
  level?: string;
  schedule: string;
  fee?: number;
  feeLabel?: string;
  seatInfo?: string;
  teacher?: string;
}

export interface Institution {
  id: string;
  name: string;
  category: InstitutionCategory;
  listingType?: 'institution' | 'tutor';
  area: string;
  address: string;
  phone: string;
  whatsapp?: string;
  mapUrl?: string;
  courseFee?: number;
  feeLabel?: string;
  hourlyFee?: number;
  hourlyNote?: string;
  studyType?: string;
  headTeacher: string;
  batchSize?: string;
  schedule?: string;
  batches?: InstitutionBatch[];
  facilities?: string[];
  subjects?: string[];
  specialties?: string[];
  description?: string;
  imageKey?: string;
  institutionPhoto?: string;
  headTeacherPhoto?: string;
  status?: ListingStatus;
  isFeatured?: boolean;
  viewCount?: number;
  views?: number;
  ownerId: string;
  createdByName?: string;
  isSample?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface EditRequest {
  id: string;
  institutionId: string;
  institutionName: string;
  requesterId: string;
  requesterName: string;
  note: string;
  changes: Partial<Omit<Institution, 'id' | 'ownerId' | 'createdAt' | 'updatedAt' | 'isSample' | 'status'>>;
  status: ListingStatus;
  adminNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type PaymentMethod = 'bkash' | 'nagad' | 'rocket';
export type PlanId = 'pro_monthly' | 'pro_yearly';

export interface PaymentRequest {
  id: string;
  userId: string;
  userName: string;
  planId: PlanId;
  amount: number;
  method: PaymentMethod;
  senderNumber: string;
  trxId: string;
  status: ListingStatus;
  adminNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserSubscription {
  userId: string;
  planId: PlanId;
  status: 'active' | 'expired';
  expiresAt: string;
  updatedAt?: unknown;
}

export interface PaymentSettings {
  bkashNumber: string;
  nagadNumber: string;
  rocketNumber: string;
  monthlyPrice: number;
  yearlyPrice: number;
  instructions: string;
}

export interface SiteSettings {
  tagline: string;
  aboutText: string;
  supportPhone: string;
  supportWhatsapp: string;
  supportEmail: string;
  officeAddress: string;
  officeHours: string;
  facebookUrl: string;
  youtubeUrl: string;
  noticeText: string;
  copyrightText: string;
  heroTitle?: string;
  heroSubtitle?: string;
  heroImageUrl?: string;
  menuLabels?: Partial<Record<AppTab, string>>;
  customAreas?: string[];
  showSmartQuickAccess?: boolean;
  showNewsMenu?: boolean;
}

export interface UserProfileData {
  userId: string;
  displayName: string;
  photoUrl?: string;
  roleLabel?: string;
  area?: string;
  phone?: string;
  bio?: string;
  editCount: number;
  windowStartAt?: unknown;
  lastEditedAt?: unknown;
  updatedAt?: unknown;
}

export const PROFILE_MAX_EDITS_PER_WINDOW = 2;
export const PROFILE_EDIT_WINDOW_DAYS = 30;
export const PROFILE_EDIT_COOLDOWN_HOURS = 24;

export const USER_PROFILE_ROLES = [
  'শিক্ষার্থী',
  'অভিভাবক',
  'শিক্ষক',
  'প্রতিষ্ঠান প্রতিনিধি',
  'চাকরিপ্রার্থী',
  'অন্যান্য',
] as const;

export type SupportChatRole =
  | 'teacher'
  | 'school_owner'
  | 'college_owner'
  | 'madrasah_owner'
  | 'coaching_owner'
  | 'other';

export type SupportChatTopic =
  | 'listing'
  | 'edit'
  | 'payment'
  | 'question_gen'
  | 'technical'
  | 'general';

export type SupportChatStatus = 'open' | 'resolved';

export interface SupportChat {
  id: string;
  userId: string;
  userName: string;
  userRole: SupportChatRole;
  institutionName?: string;
  topic: SupportChatTopic;
  lastMessageText: string;
  lastSenderRole: 'user' | 'admin';
  status: SupportChatStatus;
  unreadByAdmin: number;
  unreadByUser: number;
  createdAt?: unknown;
  updatedAt?: unknown;
  lastMessageAt?: unknown;
}

export interface SupportMessage {
  id: string;
  chatId: string;
  senderId: string;
  senderName: string;
  senderRole: 'user' | 'admin';
  text: string;
  createdAt?: unknown;
}

export interface Review {
  id: string;
  institutionId: string;
  rating: number;
  comment: string;
  authorId: string;
  authorName: string;
  createdAtLabel?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type MaterialType =
  | 'lecture_sheet'
  | 'book'
  | 'handnote'
  | 'suggestion'
  | 'model_test';

export interface StudyNote {
  id: string;
  title: string;
  classLevel: string;
  subject: string;
  materialType: MaterialType;
  authorName?: string;
  summary?: string;
  contentText?: string;
  resourceUrl?: string;
  uploaderId: string;
  isSample?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type NewsCategory =
  | 'admission'
  | 'routine'
  | 'result'
  | 'institution'
  | 'recruitment'
  | 'scholarship'
  | 'board'
  | 'ministry'
  | 'campus'
  | 'notice';

export type NewsStatus = 'published' | 'pending' | 'draft';

export interface NewsArticle {
  id: string;
  title: string;
  category: NewsCategory;
  source: string;
  sourceDomain?: string;
  publishedLabel?: string;
  publishedAtMs?: number;
  excerpt: string;
  body: string;
  externalUrl?: string;
  imageKey?: string;
  status?: NewsStatus;
  isPinned?: boolean;
  isFeatured?: boolean;
  isAutoCollected?: boolean;
  fingerprint?: string;
  authorId: string;
  isSample?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface NewsConfig {
  autoCollectEnabled: boolean;
  intervalHours: 6 | 12 | 24;
  requireApproval: boolean;
  lastCollectedAt?: string;
  lastCollectedCount?: number;
  updatedAt?: unknown;
}

export const DEFAULT_NEWS_CONFIG: NewsConfig = {
  autoCollectEnabled: false,
  intervalHours: 12,
  requireApproval: true,
  lastCollectedAt: '',
  lastCollectedCount: 0,
};

export function normalizeNewsUrlForKey(rawUrl?: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    parsed.hash = '';
    const keepParams = new URLSearchParams();
    parsed.searchParams.forEach((value, key) => {
      const k = key.toLowerCase();
      if (!k.startsWith('utm_') && k !== 'fbclid' && k !== 'gclid') {
        keepParams.set(k, value);
      }
    });
    const qs = keepParams.toString();
    const path = parsed.pathname.replace(/\/+$/, '') || '/';
    return `${parsed.hostname.replace(/^www\./i, '').toLowerCase()}${path.toLowerCase()}${qs ? `?${qs}` : ''}`;
  } catch {
    return '';
  }
}

export function computeNewsFingerprint(title: string, url?: string): string {
  const urlKey = normalizeNewsUrlForKey(url);
  if (urlKey) return `u:${urlKey.slice(0, 180)}`;
  const normTitle = (title || '')
    .toLowerCase()
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[।,:;!?()[\]{}"'“”‘’—–|/\\-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);
  return `t:${normTitle}`;
}

export function getNewsTimestampMs(article: NewsArticle): number {
  if (typeof article.publishedAtMs === 'number' && Number.isFinite(article.publishedAtMs) && article.publishedAtMs > 0) {
    return article.publishedAtMs;
  }
  const ca = article.createdAt as { toMillis?: () => number; seconds?: number } | number | string | undefined;
  if (typeof ca === 'number' && Number.isFinite(ca)) return ca;
  if (typeof ca === 'string') {
    const parsed = Date.parse(ca);
    if (Number.isFinite(parsed)) return parsed;
  }
  if (ca && typeof ca === 'object') {
    if (typeof ca.toMillis === 'function') return ca.toMillis();
    if (typeof ca.seconds === 'number') return ca.seconds * 1000;
  }
  return 0;
}

export function isNewsPublished(article: NewsArticle): boolean {
  return !article.status || article.status === 'published';
}

export function sortNewsArticles(list: NewsArticle[]): NewsArticle[] {
  return [...list].sort((a, b) => {
    const pinDiff = (b.isPinned ? 1 : 0) - (a.isPinned ? 1 : 0);
    if (pinDiff !== 0) return pinDiff;
    const featDiff = (b.isFeatured ? 1 : 0) - (a.isFeatured ? 1 : 0);
    if (featDiff !== 0) return featDiff;
    const timeDiff = getNewsTimestampMs(b) - getNewsTimestampMs(a);
    if (timeDiff !== 0) return timeDiff;
    return 0;
  });
}

export type QuestionSectionType = 'creative' | 'short' | 'descriptive' | 'diagram' | 'mcq';

export type PaperLayoutMode =
  | 'a4_1p_1col'
  | 'a4_1p_2col'
  | 'a4_2p_1col'
  | 'a4_2p_2col'
  | 'a3_booklet';

export const PAPER_LAYOUT_OPTIONS: {
  id: PaperLayoutMode;
  label: string;
  shortLabel: string;
  desc: string;
  pages: 1 | 2;
  columns: 1 | 2;
  isA3?: boolean;
}[] = [
  {
    id: 'a4_1p_1col',
    label: 'A4 এক পৃষ্ঠা (সিঙ্গেল কলাম)',
    shortLabel: 'A4 ১পৃ · ১ কলাম',
    desc: 'সাজানো সংক্ষিপ্ত বা বর্ণনামূলক একপৃষ্ঠার প্রশ্ন',
    pages: 1,
    columns: 1,
  },
  {
    id: 'a4_1p_2col',
    label: 'A4 এক পৃষ্ঠা (ডাবল কলাম)',
    shortLabel: 'A4 ১পৃ · ২ কলাম',
    desc: 'ক্লাস টেস্ট ও ঘন MCQ প্রশ্নপত্রের জন্য',
    pages: 1,
    columns: 2,
  },
  {
    id: 'a4_2p_1col',
    label: 'A4 দুই পৃষ্ঠা (সিঙ্গেল কলাম)',
    shortLabel: 'A4 ২পৃ · ১ কলাম',
    desc: 'সৃজনশীল ও বর্ণনামূলক উভয়পিঠ ছাপার জন্য',
    pages: 2,
    columns: 1,
  },
  {
    id: 'a4_2p_2col',
    label: 'A4 দুই পৃষ্ঠা (ডাবল কলাম)',
    shortLabel: 'A4 ২পৃ · ২ কলাম',
    desc: 'মিশ্র বা ৫০-১০০ মার্কের MCQ+CQ প্রশ্ন',
    pages: 2,
    columns: 2,
  },
  {
    id: 'a3_booklet',
    label: 'A3 বুকলেট প্রিন্ট (১০০ নম্বর)',
    shortLabel: 'A3 বুকলেট',
    desc: 'A3 ল্যান্ডস্কেপে পাশাপাশি ভাঁজ-করা ২ প্যানেল বুকলেট',
    pages: 2,
    columns: 2,
    isA3: true,
  },
];

export type DiagramTemplateId =
  | 'right_triangle'
  | 'circle_chord'
  | 'electric_circuit'
  | 'rectangle_diagonal'
  | 'bar_chart'
  | 'ray_diagram'
  | 'plant_cell'
  | 'equilateral_triangle'
  | 'coordinate_graph'
  | 'custom';

export interface SectionMetaConfig {
  title?: string;
  instruction?: string;
  columns?: 1 | 2;
  answerCount?: number;
  sectionMarks?: number;
}

export interface GeneratedQuestion {
  number: number;
  sectionNumber?: number;
  type: QuestionSectionType;
  mcqSubType?: 'simple' | 'multi' | 'context';
  groupId?: string;
  marks: number;
  question: string;
  stem?: string;
  options?: string[];
  subQuestions?: string[];
  wordBox?: string[];
  diagramTemplate?: DiagramTemplateId;
  diagramCaption?: string;
  diagramDataUrl?: string;
  answer: string;
  explanation?: string;
}

export interface QuestionPaper {
  id?: string;
  title: string;
  instructions?: string;
  institutionHeader?: string;
  boardName?: string;
  examName?: string;
  examYear?: string;
  subjectCode?: string;
  setCode?: string;
  footerNote?: string;
  classLevel: string;
  subject: string;
  topic?: string;
  paperType?: string;
  duration?: string;
  totalMarks?: number;
  fullMarksOverride?: number;
  customPrompt?: string;
  difficulty?: string;
  includeAnswerKey?: boolean;
  layoutMode?: PaperLayoutMode;
  marksPerSection?: Partial<Record<QuestionSectionType, number>>;
  sectionOrder?: QuestionSectionType[];
  sectionMeta?: Partial<Record<QuestionSectionType, SectionMetaConfig>>;
  pageBreakBeforeSection?: QuestionSectionType | '';
  folderId?: string;
  folderName?: string;
  savedAt?: string;
  questions: GeneratedQuestion[];
  ownerId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export const BOARD_NAMES = [
  'সকল বোর্ড মান',
  'রাজশাহী শিক্ষা বোর্ড',
  'ঢাকা শিক্ষা বোর্ড',
  'চট্টগ্রাম শিক্ষা বোর্ড',
  'কুমিল্লা শিক্ষা বোর্ড',
  'যশোর শিক্ষা বোর্ড',
  'বরিশাল শিক্ষা বোর্ড',
  'সিলেট শিক্ষা বোর্ড',
  'দিনাজপুর শিক্ষা বোর্ড',
  'ময়মনসিংহ শিক্ষা বোর্ড',
  'বাংলাদেশ মাদ্রাসা শিক্ষা বোর্ড',
  'বাংলাদেশ কারিগরি শিক্ষা বোর্ড',
];

export const EXAM_TYPES = [
  'মডেল টেস্ট',
  'অর্ধ-বার্ষিক পরীক্ষা',
  'বার্ষিক পরীক্ষা',
  'নির্বাচনি পরীক্ষা (Test)',
  'প্রাক-নির্বাচনি পরীক্ষা',
  'শ্রেণি অভীক্ষা / ক্লাস টেস্ট',
  'সাপ্তাহিক পরীক্ষা',
];

export const SECTION_DEFAULT_TITLES: Record<QuestionSectionType, string> = {
  creative: 'সৃজনশীল প্রশ্ন',
  short: 'সংক্ষিপ্ত প্রশ্ন',
  descriptive: 'বর্ণনামূলক প্রশ্ন',
  diagram: 'চিত্রভিত্তিক প্রশ্ন',
  mcq: 'বহুনির্বাচনি অভীক্ষা',
};

export const SECTION_DEPT_LETTERS = ['ক-বিভাগ', 'খ-বিভাগ', 'গ-বিভাগ', 'ঘ-বিভাগ', 'ঙ-বিভাগ'];

export interface DriveLinkItem {
  id: string;
  label: string;
  url: string;
  addedAt: string;
}

export interface PaperFolder {
  id: string;
  name: string;
  note?: string;
  driveLinks: DriveLinkItem[];
  createdAt: string;
}

export type OfferBadge = 'hot' | 'discount' | 'package' | 'admission' | 'notice';

export interface OfferItem {
  id: string;
  title: string;
  badge: OfferBadge;
  institutionId?: string;
  institutionName: string;
  area?: string;
  summary: string;
  details: string;
  promoCode?: string;
  originalFee?: number;
  offerFee?: number;
  validUntil?: string;
  phone?: string;
  whatsapp?: string;
  externalUrl?: string;
  isPaid?: boolean;
  isPinnedTicker?: boolean;
  isActive?: boolean;
  status?: ListingStatus;
  ownerId: string;
  isSample?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export const OFFER_BADGE_LABELS: Record<OfferBadge, string> = {
  hot: 'হট অফার',
  discount: 'বিশেষ ছাড়',
  package: 'হট প্যাকেজ',
  admission: 'ভর্তি চলছে',
  notice: 'জরুরি নোটিশ',
};

export type MessGender = 'male' | 'female' | 'coed';

export interface MessListing {
  id: string;
  name: string;
  gender: MessGender;
  area: string;
  address: string;
  nearbyLandmark: string;
  seatRentMin: number;
  seatRentMax: number;
  mealSystem: string;
  avgMealRate?: number;
  seatsAvailable?: string;
  facilities: string[];
  phone: string;
  whatsapp?: string;
  mapUrl?: string;
  description: string;
  isFeatured?: boolean;
  isCustom?: boolean;
}

export const MESS_GENDER_LABELS: Record<MessGender, string> = {
  male: 'ছাত্র মেস',
  female: 'ছাত্রী মেস',
  coed: 'হোস্টেল / আবাসিক',
};

export type FoodCategory = 'fastfood' | 'biriyani' | 'cafe' | 'street' | 'bengali';

export interface FoodMenuItem {
  name: string;
  price: number;
  note?: string;
}

export interface FoodSpot {
  id: string;
  name: string;
  category: FoodCategory;
  area: string;
  address: string;
  openHours: string;
  avgBudget: string;
  rating: number;
  phone?: string;
  mapUrl?: string;
  specialty: string;
  description: string;
  menu: FoodMenuItem[];
  isFeatured?: boolean;
  isCustom?: boolean;
}

export const FOOD_CATEGORY_LABELS: Record<FoodCategory, string> = {
  fastfood: 'ফাস্টফুড',
  biriyani: 'কাচ্চি ও বিরিয়ানি',
  cafe: 'ক্যাফে ও কফি',
  street: 'স্ট্রিট ফুড',
  bengali: 'বাংলা খাবার',
};

export type HouseType = 'family' | 'bachelor' | 'sublet' | 'student_flat' | 'office';

export interface HouseListing {
  id: string;
  title: string;
  houseType: HouseType;
  area: string;
  address: string;
  nearbyLandmark: string;
  monthlyRent: number;
  serviceCharge?: number;
  advanceMonths?: number;
  bedrooms: number;
  bathrooms: number;
  balconies?: number;
  floor?: string;
  sizeSqft?: number;
  availableFrom?: string;
  utilities?: string;
  facilities: string[];
  phone: string;
  whatsapp?: string;
  mapUrl?: string;
  sourceLabel?: string;
  sourceUrl?: string;
  description: string;
  isFeatured?: boolean;
  isCustom?: boolean;
}

export const HOUSE_TYPE_LABELS: Record<HouseType, string> = {
  family: 'ফ্যামিলি ফ্ল্যাট',
  bachelor: 'ব্যাচেলর বাসা',
  sublet: 'সাবলেট',
  student_flat: 'স্টুডেন্ট ফ্ল্যাট',
  office: 'অফিস / কমার্শিয়াল',
};

export type AppTab =
  | 'directory'
  | 'offers'
  | 'compare'
  | 'notes'
  | 'generator'
  | 'mess'
  | 'house'
  | 'food'
  | 'news'
  | 'admission'
  | 'doctors'
  | 'hub';

export type DoctorCategory =
  | 'medicine'
  | 'cardiology'
  | 'gynae'
  | 'pediatrics'
  | 'neurology'
  | 'neurosurgery'
  | 'orthopedics'
  | 'gastro'
  | 'nephrology'
  | 'hematology'
  | 'skin'
  | 'ent'
  | 'eye'
  | 'diabetes'
  | 'surgery'
  | 'plastic'
  | 'chest'
  | 'oncology'
  | 'urology'
  | 'psychiatry'
  | 'physical'
  | 'dental'
  | 'other';

export const DOCTOR_CATEGORY_LABELS: Record<'all' | DoctorCategory, string> = {
  all: 'সকল বিশেষজ্ঞ',
  medicine: 'মেডিসিন',
  cardiology: 'হৃদরোগ',
  gynae: 'গাইনি ও প্রসূতি',
  pediatrics: 'শিশু রোগ',
  neurology: 'নিউরোলজি ও স্নায়ু',
  neurosurgery: 'নিউরোসার্জারি',
  orthopedics: 'অর্থোপেডিক্স ও হাড়',
  gastro: 'গ্যাস্ট্রো ও লিভার',
  nephrology: 'কিডনি মেডিসিন (নেফ্রোলজি)',
  hematology: 'রক্তরোগ (হেমাটোলজি)',
  skin: 'চর্ম ও এলার্জি',
  ent: 'নাক-কান-গলা',
  eye: 'চক্ষু বিশেষজ্ঞ',
  diabetes: 'ডায়াবেটিস ও হরমোন',
  surgery: 'সার্জারি',
  plastic: 'বার্ন ও প্লাস্টিক সার্জারি',
  chest: 'বক্ষব্যাধি ও হাঁপানি',
  oncology: 'ক্যান্সার ও টিউমার',
  urology: 'ইউরোলজি ও কিডনি',
  psychiatry: 'মানসিক রোগ (সাইকিয়াট্রি)',
  physical: 'ফিজিক্যাল মেডিসিন',
  dental: 'ডেন্টাল',
  other: 'অন্যান্য বিশেষজ্ঞ',
};

export interface DoctorChamberInfo {
  chamber: string;
  roomNo?: string;
  location: string;
  area: string;
  visitingHours: string;
  visitingDays: string;
  serialPhone: string;
  whatsapp?: string;
  mapUrl?: string;
}

export interface DoctorProfile {
  id: string;
  name: string;
  nameEn?: string;
  degrees: string;
  specialty: string;
  specialtyCategory: DoctorCategory;
  experience: string;
  workplace: string;
  chamber: string;
  roomNo?: string;
  location: string;
  area: string;
  visitingHours: string;
  visitingDays: string;
  chambers?: DoctorChamberInfo[];
  feeNew: string;
  feeFollowup?: string;
  serialPhone: string;
  whatsapp?: string;
  mapUrl?: string;
  photoUrl?: string;
  gender?: 'male' | 'female';
  sourceNote?: string;
  sourceUrl?: string;
  verifiedAt?: string;
  status?: ListingStatus | 'hidden';
  ownerId?: string;
  isInitialVerified?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DoctorEditRequest {
  id: string;
  doctorId: string;
  doctorName: string;
  requesterId: string;
  requesterName: string;
  note: string;
  changes: Partial<Omit<DoctorProfile, 'id' | 'ownerId' | 'createdAt' | 'updatedAt' | 'status' | 'isInitialVerified'>>;
  status: ListingStatus;
  adminNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LiveExamQuestion {
  id: string;
  question: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
}

export type ExamDifficulty = 'easy' | 'medium' | 'hard' | 'very_hard';

export const EXAM_DIFFICULTY_LABELS: Record<ExamDifficulty, string> = {
  easy: 'সহজ',
  medium: 'মধ্যম',
  hard: 'কঠিন',
  very_hard: 'খুব কঠিন',
};

export type ExamMedium = 'bn' | 'en';

export const EXAM_MEDIUM_LABELS: Record<ExamMedium, string> = {
  bn: 'বাংলা মাধ্যম',
  en: 'ইংরেজি মাধ্যম',
};

export const DEFAULT_LIVE_EXAM_TITLE = 'দৈনিক অনলাইন মেধা যাচাই পরীক্ষা';

export function normalizeExamTitle(raw?: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return DEFAULT_LIVE_EXAM_TITLE;
  if (/সাপ্তাহিক\s+অনলাইন\s+মেধা\s+যাচাই/.test(trimmed)) {
    return trimmed.replace(/সাপ্তাহিক(\s+অনলাইন\s+মেধা\s+যাচাই)/g, 'দৈনিক$1');
  }
  return trimmed;
}

export interface LiveExamConfig {
  id: string;
  title: string;
  classLevel: string;
  subject: string;
  topic?: string;
  medium?: ExamMedium;
  examDate: string; // YYYY-MM-DD (Asia/Dhaka)
  startTime: string; // HH:mm 24h (Asia/Dhaka)
  endTime: string; // HH:mm 24h (Asia/Dhaka)
  resultTime: string; // HH:mm 24h (Asia/Dhaka)
  startAtMs: number;
  endAtMs: number;
  resultAtMs: number;
  resultAt?: unknown;
  durationSec: number;
  totalMarks: number;
  difficulty: ExamDifficulty;
  isEnabled: boolean;
  isHidden?: boolean;
  isAutoScheduled?: boolean;
  isCancelled?: boolean;
  difficultyLabel?: string;
  grounded?: boolean;
  adminEdited?: boolean;
  submissionCount?: number;
  dateKey?: string;
  resultPublished: boolean;
  questionSource: 'online_ai' | 'manual';
  questions: LiveExamQuestion[];
  updatedBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AutoExamSettings {
  enabled: boolean;
  startTime: string;
  endTime: string;
  resultTime: string;
  durationSec: number;
  questionCount: number;
  noticeMinutesBefore: number;
  defaultDifficulty: 'hard' | 'medium_hard';
  updatedAtMs: number;
}

export interface AutoExamPublicPayload {
  serverNowMs: number;
  settings: AutoExamSettings;
  todayDateKey: string;
  currentAutoExam: LiveExamConfig | null;
  todayExamMeta: {
    id: string;
    dateKey: string;
    classLevel: string;
    subject: string;
    startAtMs: number;
    endAtMs: number;
    resultAtMs: number;
    isCancelled: boolean;
    isEnabled: boolean;
    resultPublished: boolean;
    questionCount: number;
    submissionCount: number;
  };
  completedAutoExams: LiveExamConfig[];
  isPreExamNoticeWindow: boolean;
}

export interface AutoExamAdminOverview {
  serverNowMs: number;
  settings: AutoExamSettings;
  todayDateKey: string;
  tomorrowDateKey: string;
  isPreExamNoticeWindow: boolean;
  msUntilNextStart: number;
  active7DayUniqueQuestionsCount: number;
  todayExam: LiveExamConfig;
  tomorrowExam: LiveExamConfig;
}

export interface LiveExamSubmission {
  id: string;
  examId: string;
  examTitle: string;
  classLevel: string;
  subject: string;
  studentName: string;
  mobile: string;
  studentClass: string;
  answers: number[];
  score: number;
  totalMarks: number;
  durationSec: number;
  submittedAtMs: number;
  createdAt?: unknown;
}

export interface LiveExamPublicResult {
  id: string;
  examId: string;
  studentName: string;
  studentClass: string;
  score: number;
  totalMarks: number;
  durationSec: number;
  submittedAtMs: number;
  releaseAt?: unknown;
  createdAt?: unknown;
}

export type AdmissionCategory =
  | 'university'
  | 'engineering'
  | 'medical'
  | 'rajshahi_board'
  | 'rajshahi_school'
  | 'madrasa';

export interface AdmissionCircular {
  id: string;
  shortCode: string;
  name: string;
  nameEn: string;
  category: AdmissionCategory;
  session: string;
  applyStart?: string; // ISO YYYY-MM-DD
  applyEnd?: string; // ISO YYYY-MM-DD
  applyWindowLabel: string;
  examDate?: string; // ISO YYYY-MM-DD (earliest upcoming unit/exam)
  examDateLabel: string;
  feeLabel: string;
  feeMin?: number;
  officialUrl: string;
  officialDomain: string;
  /** Verified direct online application form/portal URL. Empty string means no direct application link is verified yet. */
  applyUrl?: string;
  /** When true, Super Admin has explicitly disabled the "আবেদন করুন" button. */
  applyDisabled?: boolean;
  portalNote: string;
  highlights: string[];
  unitSchedule?: { unit: string; date: string; fee?: string }[];
  admitCardNote?: string;
  isRajshahi?: boolean;
  accentColor: string;
  verifiedYear: string;
}

export interface AdmissionOverrideDoc {
  id: string;
  isCustom: boolean;
  isHidden: boolean;
  shortCode: string;
  name: string;
  nameEn?: string;
  category: AdmissionCategory;
  session?: string;
  applyStart?: string;
  applyEnd?: string;
  applyWindowLabel: string;
  examDate?: string;
  examDateLabel: string;
  feeLabel: string;
  officialUrl: string;
  officialDomain: string;
  applyUrl?: string;
  applyDisabled?: boolean;
  portalNote?: string;
  admitCardNote?: string;
  highlights?: string[];
  isRajshahi?: boolean;
  accentColor?: string;
  /** Client ms timestamp when Super Admin edited content fields; 0 means only visibility toggled (never blocks auto-update). */
  editedAtMs: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export const ADMISSION_ACCENT_OPTIONS: { value: string; label: string }[] = [
  { value: 'from-[#0F3D5E] to-[#136F8A]', label: 'ওশান টিল' },
  { value: 'from-emerald-900 to-teal-700', label: 'পান্না সবুজ' },
  { value: 'from-rose-800 to-red-700', label: 'রুবী লাল' },
  { value: 'from-indigo-800 to-blue-800', label: 'রয়্যাল নীল' },
  { value: 'from-amber-700 to-orange-700', label: 'অ্যাম্বার কমলা' },
  { value: 'from-violet-800 to-purple-700', label: 'বেগুনি' },
  { value: 'from-slate-800 to-cyan-800', label: 'স্লেট সায়ান' },
  { value: 'from-green-900 to-emerald-700', label: 'ডিপ গ্রিন' },
];

export const CATEGORY_LABELS: Record<InstitutionCategory, string> = {
  coaching: 'কোচিং সেন্টার',
  tutor: 'ব্যক্তিগত শিক্ষক / স্যার',
  school: 'প্রাইভেট স্কুল',
  college: 'কলেজ',
  madrasa: 'মাদ্রাসা',
  university: 'বিশ্ববিদ্যালয়',
  other: 'অন্যান্য',
};

export const CATEGORY_LIST: { id: 'all' | InstitutionCategory; label: string }[] = [
  { id: 'all', label: 'সকল' },
  { id: 'coaching', label: 'কোচিং সেন্টার' },
  { id: 'tutor', label: 'শিক্ষক / স্যার' },
  { id: 'school', label: 'স্কুল / প্রাইমারি' },
  { id: 'college', label: 'কলেজ' },
  { id: 'madrasa', label: 'মাদ্রাসা' },
  { id: 'university', label: 'বিশ্ববিদ্যালয়' },
  { id: 'other', label: 'অন্যান্য' },
];

const RAW_RAJSHAHI_AREAS = [
  'আমচত্বর',
  'আলুপট্টি',
  'উপশহর',
  'কাজলা',
  'কাজীহাটা',
  'কাটাখালী',
  'কাদিরগঞ্জ',
  'ক্যান্টনমেন্ট',
  'কোর্ট',
  'গ্রেটার রোড',
  'ঘোড়ামারা',
  'জিরো পয়েন্ট',
  'ডাবতলা',
  'তালাইমারী',
  'তেরখাদিয়া',
  'দরগাপাড়া',
  'নওদাপাড়া',
  'নওহাটা',
  'নিউ মার্কেট',
  'পদ্মা আবাসিক',
  'বর্ণালী মোড়',
  'বসুয়া',
  'বিনোদপুর',
  'বোয়ালিয়া',
  'ভদ্রা',
  'মতিহার',
  'রাজপাড়া',
  'লক্ষ্মীপুর',
  'শালবাগান',
  'শাহমখদুম',
  'শিরোইল',
  'সপুরা',
  'সাগরপাড়া',
  'সাহেব বাজার',
  'সোনাদীঘি',
  'হড়গ্রাম',
  'হেতেমখাঁ',
];

export const RAJSHAHI_AREAS = [
  'সকল এলাকা',
  ...Array.from(new Set(RAW_RAJSHAHI_AREAS)).sort((a, b) => a.localeCompare(b, 'bn')),
];

export const SUBJECT_FILTERS = [
  'সকল বিষয়',
  'গণিত',
  'পদার্থবিজ্ঞান',
  'রসায়ন',
  'জীববিজ্ঞান',
  'ইংরেজি',
  'বাংলা',
  'ICT / তথ্যপ্রযুক্তি',
  'হিসাববিজ্ঞান',
  'উচ্চতর গণিত',
  'আরবি / ইসলামিক',
];

export const STUDY_TYPE_FILTERS = [
  'সকল ধরন',
  'অফলাইন',
  'অনলাইন',
  'আবাসিক',
  'হোম টিউটর',
  'একক প্রাইভেট',
];

export const CLASS_LEVELS = [
  'সকল শ্রেণি',
  '৬ষ্ঠ শ্রেণি',
  '৭ম শ্রেণি',
  '৮ম শ্রেণি',
  '৯ম-১০ম (SSC)',
  '১১শ-১২শ (HSC)',
  'মাদ্রাসা (দাখিল/আলিম)',
  'বিশ্ববিদ্যালয় ভর্তি',
  'অন্যান্য',
];

export const MATERIAL_LABELS: Record<MaterialType, string> = {
  lecture_sheet: 'লেকচার শীট',
  book: 'বই / PDF',
  handnote: 'হ্যান্ডনোট',
  suggestion: 'সাজেশন',
  model_test: 'মডেল টেস্ট',
};

export const NEWS_LABELS: Record<NewsCategory, string> = {
  admission: 'ভর্তি বিজ্ঞপ্তি',
  routine: 'পরীক্ষার রুটিন',
  result: 'ফলাফল',
  institution: 'শিক্ষাপ্রতিষ্ঠান',
  recruitment: 'শিক্ষক নিয়োগ',
  scholarship: 'বৃত্তি',
  board: 'শিক্ষা বোর্ড',
  ministry: 'শিক্ষা মন্ত্রণালয়',
  campus: 'ক্যাম্পাস নিউজ',
  notice: 'নির্দেশিকা',
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  bkash: 'বিকাশ (bKash)',
  nagad: 'নগদ (Nagad)',
  rocket: 'রকেট (Rocket)',
};

export const PLAN_LABELS: Record<PlanId, string> = {
  pro_monthly: 'প্রো মাসিক',
  pro_yearly: 'প্রো বার্ষিক',
};

export const DEFAULT_PAYMENT_SETTINGS: PaymentSettings = {
  bkashNumber: '01XXXXXXXXX',
  nagadNumber: '01XXXXXXXXX',
  rocketNumber: '01XXXXXXXXXX',
  monthlyPrice: 99,
  yearlyPrice: 799,
  instructions:
    'Send Money করে নিচে আপনার পাঠানো নম্বর এবং Transaction ID (TrxID) লিখুন। সুপার এডমিন যাচাই করে অনুমোদন করলেই প্রো সুবিধা চালু হবে।',
};

export const LEGACY_DEFAULT_HERO_TITLE = 'সেরা কোচিং, শিক্ষক, স্কুল ও কলেজ খুঁজুন মুহূর্তেই';
export const DEFAULT_HERO_TITLE =
  'রাজশাহীর কোচিং, স্কুল, কলেজ, ভর্তি প্রস্তুতি, মেস, বাসা, খাবার ও পড়াশোনার নোটস—সবকিছু এবার এক ঠিকানায়।';
export const LEGACY_DEFAULT_HERO_SUBTITLE =
  '“গণিত কোথায় ভালো?”, “কোন স্যারের রেট কম?”, “কম খরচে পড়ুন”—লিখেই খুঁজে নিন WhatsApp, গুগল ম্যাপ, ফি ও অভিভাবকদের রিভিউসহ।';
export const DEFAULT_HERO_SUBTITLE =
  "'গণিতের জন্য সেরা শিক্ষক', 'কম খরচে ভালো শিক্ষক', 'কাদিরগঞ্জে মেস বা বাসা', কিংবা 'সেরা মোমো'—আপনার প্রয়োজন লিখুন, মুহূর্তেই খুঁজে নিন কাঙ্ক্ষিত তথ্য!";

export const DEFAULT_SUPPORT_PHONE = '01609620060';
export const DEFAULT_SUPPORT_WHATSAPP = '01609620060';
export const DEFAULT_OFFICE_ADDRESS = 'সাহেব বাজার, বোয়ালিয়া, রাজশাহী-৬০০০';
export const DEFAULT_OFFICE_HOURS = 'শনি–বৃহঃ, সকাল ৯:০০ – রাত ৯:০০';

export const DEFAULT_MENU_LABELS: Record<AppTab, string> = {
  directory: 'প্রতিষ্ঠান',
  offers: 'অফার',
  compare: 'তুলনা',
  notes: 'নোটস',
  generator: 'প্রশ্নপত্র',
  mess: 'মেস',
  house: 'বাসা',
  food: 'খাবার',
  news: 'নিউজ',
  admission: 'এডমিশন',
  doctors: 'ডাক্তার',
  hub: 'স্মার্ট হাব',
};

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  tagline: 'রাজশাহীর স্মার্ট শিক্ষা ডিরেক্টরি ও একাডেমিক সহায়িকা',
  aboutText:
    'রাজশাহীর কোচিং, প্রাইভেট শিক্ষক ও শিক্ষাপ্রতিষ্ঠান ডিরেক্টরি থেকে শুরু করে ভর্তি আপডেট, অফার, ফি-তুলনা, নোটস, প্রশ্নপত্র জেনারেটর, মেস, বাসা, খাবার এবং শিক্ষা সংবাদ—শিক্ষার্থী, অভিভাবক ও শিক্ষকদের জন্য এক ছাদের নিচে নির্ভরযোগ্য ডিজিটাল প্ল্যাটফর্ম।',
  supportPhone: DEFAULT_SUPPORT_PHONE,
  supportWhatsapp: DEFAULT_SUPPORT_WHATSAPP,
  supportEmail: 'hmjewelbd@gmail.com',
  officeAddress: DEFAULT_OFFICE_ADDRESS,
  officeHours: DEFAULT_OFFICE_HOURS,
  facebookUrl: '',
  youtubeUrl: '',
  noticeText: 'নতুন প্রতিষ্ঠান যুক্ত করতে বা তথ্য সংশোধনের জন্য সুপার এডমিন অনুমোদন প্রযোজ্য।',
  copyrightText: '© ২০২৬ Rajshahi Edu Hub। সর্বস্বত্ব সংরক্ষিত।',
  heroTitle: DEFAULT_HERO_TITLE,
  heroSubtitle: DEFAULT_HERO_SUBTITLE,
  heroImageUrl: '',
  menuLabels: {},
  customAreas: [],
  showSmartQuickAccess: true,
  showNewsMenu: false,
};

export const STATUS_LABELS: Record<ListingStatus, string> = {
  pending: 'অনুমোদনের অপেক্ষায়',
  approved: 'অনুমোদিত',
  rejected: 'প্রত্যাখ্যাত',
};

export const SUPPORT_ROLE_LABELS: Record<SupportChatRole, string> = {
  teacher: 'শিক্ষক / প্রাইভেট স্যার',
  school_owner: 'স্কুল মালিক / প্রধান',
  college_owner: 'কলেজ প্রতিনিধি',
  madrasah_owner: 'মাদ্রাসা প্রতিনিধি',
  coaching_owner: 'কোচিং সেন্টার মালিক',
  other: 'অন্যান্য',
};

export const SUPPORT_TOPIC_LABELS: Record<SupportChatTopic, string> = {
  listing: 'প্রতিষ্ঠান / শিক্ষক যুক্ত করা',
  edit: 'তথ্য পরিবর্তন ও এডিট',
  payment: 'পেমেন্ট ও প্রো প্ল্যান',
  question_gen: 'প্রশ্নপত্র জেনারেটর',
  technical: 'অ্যাপ বা টেকনিক্যাল সমস্যা',
  general: 'সাধারণ জিজ্ঞাসা',
};

export const SUPPORT_STATUS_LABELS: Record<SupportChatStatus, string> = {
  open: 'খোলা',
  resolved: 'সমাধান হয়েছে',
};

export const ADMIN_EMAIL = 'rajeduhub3821@gmail.com';
export const FOOTER_SUPPORT_EMAIL = 'hmjewelbd@gmail.com';
export const APP_BRAND_NAME = 'Rajshahi Edu Hub';

export const CUSTOM_AREA_OPTION = '__custom_area__';

export function normalizeLocationSpelling(value?: string): string {
  if (!value) return '';
  return value.replace(/হেতমখাঁ/g, 'হেতেমখাঁ').replace(/হেতমখা/g, 'হেতেমখা');
}

export function normalizeCustomAreas(raw?: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>(RAJSHAHI_AREAS.map((a) => a.trim().toLowerCase()));
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const clean = normalizeLocationSpelling(item.trim().replace(/\s+/g, ' ').slice(0, 100));
    if (clean.length < 2) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= 100) break;
  }
  return out;
}

export function getMergedAreas(settings?: Partial<SiteSettings> | null): string[] {
  const custom = normalizeCustomAreas(settings?.customAreas);
  const rest = [...RAJSHAHI_AREAS.filter((a) => a !== 'সকল এলাকা'), ...custom];
  return ['সকল এলাকা', ...rest.sort((a, b) => a.localeCompare(b, 'bn'))];
}

export function normalizeSiteSettings(raw?: Partial<SiteSettings> | null): SiteSettings {
  const rawMenuLabels =
    raw?.menuLabels && typeof raw.menuLabels === 'object' ? { ...raw.menuLabels } : {};
  if (typeof rawMenuLabels.admission === 'string' && rawMenuLabels.admission.trim() === 'ভর্তি') {
    delete rawMenuLabels.admission;
  }
  const merged: SiteSettings = {
    ...DEFAULT_SITE_SETTINGS,
    ...(raw || {}),
    menuLabels: rawMenuLabels,
    customAreas: normalizeCustomAreas(raw?.customAreas),
    showSmartQuickAccess: raw?.showSmartQuickAccess !== false,
    showNewsMenu: raw?.showNewsMenu === true,
  };
  const email = (merged.supportEmail || '').trim().toLowerCase();
  if (!email || email === ADMIN_EMAIL.toLowerCase()) {
    merged.supportEmail = FOOTER_SUPPORT_EMAIL;
  }
  const phoneDigits = (merged.supportPhone || '').replace(/[^\d]/g, '');
  if (!phoneDigits || phoneDigits === '01700000000') {
    merged.supportPhone = DEFAULT_SUPPORT_PHONE;
  }
  const waDigits = (merged.supportWhatsapp || '').replace(/[^\d]/g, '');
  if (!waDigits || waDigits === '01700000000') {
    merged.supportWhatsapp = DEFAULT_SUPPORT_WHATSAPP;
  }
  const addrTrim = (merged.officeAddress || '').trim();
  if (!addrTrim || addrTrim === 'সাহেব বাজার, বোয়ালিয়া, রাজশাহী-৬১০০, বাংলাদেশ') {
    merged.officeAddress = DEFAULT_OFFICE_ADDRESS;
  }
  if (!merged.officeHours?.trim()) {
    merged.officeHours = DEFAULT_OFFICE_HOURS;
  }
  const heroTrim = (merged.heroTitle || '').trim();
  if (!heroTrim || heroTrim === LEGACY_DEFAULT_HERO_TITLE) {
    merged.heroTitle = DEFAULT_HERO_TITLE;
  }
  const heroSubTrim = (merged.heroSubtitle || '').trim();
  if (!heroSubTrim || heroSubTrim === LEGACY_DEFAULT_HERO_SUBTITLE) {
    merged.heroSubtitle = DEFAULT_HERO_SUBTITLE;
  }
  return merged;
}

export type PromotionPlacement = 'top_banner' | 'inline_card' | 'floating_card';
export type PromotionKind = 'admin_promo' | 'sponsored';
export type PromotionTheme = 'teal' | 'amber' | 'indigo' | 'rose';

export interface PromotionItem {
  id: string;
  title: string;
  message: string;
  ctaLabel: string;
  ctaUrl?: string;
  imageUrl?: string;
  placement: PromotionPlacement;
  kind: PromotionKind;
  sponsorName?: string;
  theme: PromotionTheme;
  priority: number;
  isActive: boolean;
  startDate?: string;
  endDate?: string;
  updatedAt?: unknown;
}

export function getMenuLabel(settings: SiteSettings | undefined, tab: AppTab): string {
  const custom = settings?.menuLabels?.[tab];
  if (typeof custom === 'string' && custom.trim()) {
    return custom.trim().slice(0, 32);
  }
  return DEFAULT_MENU_LABELS[tab];
}

export function toBengaliDigits(value: number | string): string {
  const digits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  return String(value).replace(/\d/g, (d) => digits[Number(d)]);
}

export function formatTaka(amount?: number): string {
  if (!amount || amount <= 0) return 'তথ্য নেই';
  return `৳${toBengaliDigits(amount.toLocaleString('en-US'))}`;
}

export function buildMapsUrl(name: string, area: string, existingUrl?: string): string {
  if (existingUrl && /^https?:\/\//i.test(existingUrl)) {
    return existingUrl;
  }
  const query = encodeURIComponent(`${name}, ${area}, Rajshahi, Bangladesh`);
  return `https://www.google.com/maps/search/?api=1&query=${query}`;
}

export function buildWhatsAppUrl(rawPhone?: string, text?: string): string {
  const digits = (rawPhone || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  let normalized = digits;
  if (normalized.startsWith('0')) {
    normalized = `88${normalized}`;
  } else if (!normalized.startsWith('880') && normalized.length === 10) {
    normalized = `880${normalized}`;
  }
  const query = text ? `?text=${encodeURIComponent(text)}` : '';
  return `https://wa.me/${normalized}${query}`;
}

export type SampleCategoryKey =
  | 'institutions'
  | 'offers'
  | 'mess'
  | 'house'
  | 'food'
  | 'notes'
  | 'news';

export interface SampleOverrides {
  hiddenIds: Record<SampleCategoryKey, string[]>;
  edited: {
    institutions: Record<string, Partial<Institution>>;
    offers: Record<string, Partial<OfferItem>>;
    mess: Record<string, Partial<MessListing>>;
    house: Record<string, Partial<HouseListing>>;
    food: Record<string, Partial<FoodSpot>>;
    notes: Record<string, Partial<StudyNote>>;
    news: Record<string, Partial<NewsArticle>>;
  };
}

export const EMPTY_SAMPLE_OVERRIDES: SampleOverrides = {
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
};

export const SAMPLE_CATEGORY_LABELS: Record<SampleCategoryKey, string> = {
  institutions: 'নমুনা প্রতিষ্ঠান ও শিক্ষক',
  offers: 'নমুনা অফার ও নোটিশ',
  mess: 'নমুনা স্টুডেন্ট মেস',
  house: 'নমুনা বাসা ভাড়া ও ফ্ল্যাট',
  food: 'নমুনা খাবার ও ফাস্টফুড',
  notes: 'নমুনা নোটস ও শীট',
  news: 'নমুনা শিক্ষা নিউজ',
};

export type LostFoundKind = 'lost' | 'found';

export interface LostFoundPost {
  id: string;
  kind: LostFoundKind;
  title: string;
  category: string;
  area: string;
  description: string;
  eventDate: string;
  contactName: string;
  contactPhone: string;
  isResolved?: boolean;
  status?: ListingStatus;
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type BloodGroup = 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-';

export const BLOOD_GROUPS: BloodGroup[] = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

export interface BloodDonor {
  id: string;
  donorName: string;
  bloodGroup: BloodGroup;
  area: string;
  phone: string;
  lastDonated?: string;
  isAvailable: boolean;
  note?: string;
  status?: ListingStatus;
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type BookExchangeKind = 'sell' | 'free' | 'exchange';

export interface BookExchangePost {
  id: string;
  kind: BookExchangeKind;
  title: string;
  classLevel: string;
  subject?: string;
  condition: 'new_like' | 'good' | 'fair';
  price?: number;
  area: string;
  description?: string;
  contactName: string;
  contactPhone: string;
  isSold?: boolean;
  status?: ListingStatus;
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

