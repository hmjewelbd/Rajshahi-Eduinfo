export type InstitutionCategory =
  | 'coaching'
  | 'school'
  | 'college'
  | 'madrasa'
  | 'university'
  | 'other';

export interface Institution {
  id: string;
  name: string;
  category: InstitutionCategory;
  area: string;
  address: string;
  phone: string;
  mapUrl?: string;
  courseFee?: number;
  feeLabel?: string;
  hourlyFee?: number;
  hourlyNote?: string;
  studyType?: string;
  headTeacher: string;
  batchSize?: string;
  schedule?: string;
  facilities?: string[];
  subjects?: string[];
  description?: string;
  imageKey?: string;
  ownerId: string;
  createdByName?: string;
  isSample?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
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
  | 'scholarship'
  | 'campus'
  | 'notice';

export interface NewsArticle {
  id: string;
  title: string;
  category: NewsCategory;
  source: string;
  publishedLabel?: string;
  excerpt: string;
  body: string;
  externalUrl?: string;
  authorId: string;
  isSample?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GeneratedQuestion {
  number: number;
  type: 'mcq' | 'short' | 'creative';
  mcqSubType?: 'simple' | 'multi' | 'context';
  groupId?: string;
  marks: number;
  question: string;
  stem?: string;
  options?: string[];
  subQuestions?: string[];
  answer: string;
  explanation?: string;
}

export interface QuestionPaper {
  id?: string;
  title: string;
  instructions?: string;
  institutionHeader?: string;
  subjectCode?: string;
  setCode?: string;
  footerNote?: string;
  classLevel: string;
  subject: string;
  topic?: string;
  paperType?: string;
  duration?: string;
  totalMarks?: number;
  difficulty?: string;
  includeAnswerKey?: boolean;
  folderId?: string;
  folderName?: string;
  savedAt?: string;
  questions: GeneratedQuestion[];
  ownerId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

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

export type AppTab = 'directory' | 'compare' | 'notes' | 'generator' | 'news';

export const CATEGORY_LABELS: Record<InstitutionCategory, string> = {
  coaching: 'কোচিং সেন্টার',
  school: 'প্রাইভেট স্কুল',
  college: 'কলেজ',
  madrasa: 'মাদ্রাসা',
  university: 'বিশ্ববিদ্যালয়',
  other: 'অন্যান্য',
};

export const CATEGORY_LIST: { id: 'all' | InstitutionCategory; label: string }[] = [
  { id: 'all', label: 'সকল' },
  { id: 'coaching', label: 'কোচিং সেন্টার' },
  { id: 'school', label: 'প্রাইভেট স্কুল' },
  { id: 'college', label: 'কলেজ' },
  { id: 'madrasa', label: 'মাদ্রাসা' },
  { id: 'university', label: 'বিশ্ববিদ্যালয়' },
  { id: 'other', label: 'অন্যান্য' },
];

export const RAJSHAHI_AREAS = [
  'সকল এলাকা',
  'সাহেব বাজার',
  'তালাইমারী',
  'লক্ষ্মীপুর',
  'উপশহর',
  'বিনোদপুর',
  'কাজলা',
  'মতিহার',
  'বোয়ালিয়া',
  'বর্ণালী মোড়',
  'সোনাদীঘি',
  'আলুপট্টি',
  'নিউ মার্কেট',
  'শালবাগান',
  'ভদ্রা',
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
  scholarship: 'বৃত্তি',
  campus: 'ক্যাম্পাস নিউজ',
  notice: 'নির্দেশিকা',
};

export const ADMIN_EMAIL = 'hmjewelbd@gmail.com';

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
