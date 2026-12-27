import type {
  AdmissionCircular,
  AppTab,
  BloodDonor,
  BookExchangePost,
  DoctorProfile,
  FoodSpot,
  HouseListing,
  Institution,
  LiveExamConfig,
  LostFoundPost,
  MessListing,
  NewsArticle,
  OfferItem,
  QuestionPaper,
  StudyNote,
} from '../types';
import {
  ACADEMIC_CALENDAR_EVENTS,
  BRAIN_BITE_ITEMS,
  DEFAULT_PARENT_CHECKLIST,
  EMERGENCY_CONTACTS,
  HIGH_YIELD_FLASHCARDS,
  POSITIVE_WALL_QUOTES,
  RAJSHAHI_ROUTES,
  RAJSHAHI_TRIVIA_ITEMS,
} from '../data/smartHubData';

export type GlobalSearchCategory =
  | 'all'
  | 'institution'
  | 'doctor'
  | 'hub'
  | 'admission'
  | 'lifestyle'
  | 'offer_news'
  | 'study'
  | 'community'
  | 'menu';

export interface GlobalSearchItem {
  id: string;
  category: Exclude<GlobalSearchCategory, 'all'>;
  typeLabel: string;
  title: string;
  subtitle: string;
  meta?: string;
  snippet?: string;
  badgeColor: string;
  targetTab?: AppTab;
  actionType:
    | 'institution'
    | 'doctor'
    | 'offer'
    | 'news'
    | 'note'
    | 'paper'
    | 'exam'
    | 'quiz'
    | 'admission'
    | 'mess'
    | 'house'
    | 'food'
    | 'hub'
    | 'lost_found'
    | 'blood'
    | 'book'
    | 'menu';
  payload?: unknown;
  // Pre-normalized for ultra-fast matching (<5ms across hundreds of entries)
  normTitle: string;
  normBody: string;
}

export interface GlobalSearchMatch {
  item: GlobalSearchItem;
  score: number;
  matchedField: string;
}

export const GLOBAL_SEARCH_CATEGORY_LABELS: Record<GlobalSearchCategory, string> = {
  all: 'সব',
  institution: 'প্রতিষ্ঠান',
  doctor: 'ডাক্তার',
  hub: 'স্মার্ট হাব',
  admission: 'ভর্তি',
  lifestyle: 'মেস/বাসা/খাবার',
  offer_news: 'অফার ও নোটিশ',
  study: 'পড়াশোনা ও পরীক্ষা',
  community: 'কমিউনিটি',
  menu: 'মেনু ও শর্টকাট',
};

const BN_TO_EN_DIGITS: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

const EN_TO_BN_DIGITS: Record<string, string> = {
  '0': '০',
  '1': '১',
  '2': '২',
  '3': '৩',
  '4': '৪',
  '5': '৫',
  '6': '৬',
  '7': '৭',
  '8': '৮',
  '9': '৯',
};

export function normalizeSearchText(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .replace(/[০-৯]/g, (d) => BN_TO_EN_DIGITS[d] || d)
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeToBengaliDigits(raw: string): string {
  return String(raw || '').replace(/[0-9]/g, (d) => EN_TO_BN_DIGITS[d] || d);
}

function joinParts(parts: Array<string | number | undefined | null>): string {
  return parts
    .filter((p) => p !== undefined && p !== null && String(p).trim().length > 0)
    .map((p) => String(p).trim())
    .join(' · ');
}

function extractMatchingSnippet(fullRaw: string, normTokens: string[]): string {
  if (!fullRaw || normTokens.length === 0) return '';
  const cleaned = fullRaw.replace(/\s+/g, ' ').trim();
  const normCleaned = normalizeSearchText(cleaned);
  let hitIdx = -1;
  for (const tok of normTokens) {
    const idx = normCleaned.indexOf(tok);
    if (idx !== -1 && (hitIdx === -1 || idx < hitIdx)) {
      hitIdx = idx;
    }
  }
  if (hitIdx === -1) return cleaned.slice(0, 110);
  const start = Math.max(0, hitIdx - 32);
  const end = Math.min(cleaned.length, hitIdx + 95);
  return `${start > 0 ? '…' : ''}${cleaned.slice(start, end)}${end < cleaned.length ? '…' : ''}`;
}

export interface BuildGlobalSearchIndexInput {
  institutions: Institution[];
  doctors: DoctorProfile[];
  messListings: MessListing[];
  houseListings: HouseListing[];
  foodSpots: FoodSpot[];
  admissions: AdmissionCircular[];
  offers: OfferItem[];
  news: NewsArticle[];
  notes: StudyNote[];
  papers: QuestionPaper[];
  exams: LiveExamConfig[];
  lostFoundPosts: LostFoundPost[];
  bloodDonors: BloodDonor[];
  bookPosts: BookExchangePost[];
  isAdmin?: boolean;
}

export function buildGlobalSearchIndex(input: BuildGlobalSearchIndexInput): GlobalSearchItem[] {
  const items: GlobalSearchItem[] = [];

  const pushItem = (
    item: Omit<GlobalSearchItem, 'normTitle' | 'normBody'>,
    extraRaw: string
  ) => {
    const rawBody = `${item.title} ${item.subtitle} ${item.meta || ''} ${item.snippet || ''} ${extraRaw}`;
    items.push({
      ...item,
      normTitle: normalizeSearchText(item.title),
      normBody: normalizeSearchText(rawBody),
    });
  };

  // 1. Quick Menu & Action Shortcuts
  const menuShortcuts: Array<{
    id: string;
    title: string;
    subtitle: string;
    tab?: AppTab;
    actionType: GlobalSearchItem['actionType'];
    keywords: string;
  }> = [
    { id: 'menu-home', title: 'হোম / শিক্ষাপ্রতিষ্ঠান ডিরেক্টরি', subtitle: 'স্কুল, কলেজ, কোচিং ও বিশ্ববিদ্যালয়', tab: 'directory', actionType: 'menu', keywords: 'home directory school college coaching university শিক্ষাপ্রতিষ্ঠান' },
    { id: 'menu-hub', title: 'স্মার্ট হাব (১২টি ফিচার)', subtitle: 'ডেইলি কুইজ, রুট ও ভাড়া, জরুরি নম্বর, রক্তদাতা, বই এক্সচেঞ্জ', tab: 'hub', actionType: 'hub', keywords: 'smart hub logo pomodoro brain bite flashcard budget emergency route lost found blood book quote' },
    { id: 'menu-doctors', title: 'রাজশাহীর ভেরিফাইড ডাক্তার (১০০ জন)', subtitle: 'বিশেষজ্ঞ, চেম্বার সূচি, ফি ও সিরিয়াল নম্বর', tab: 'doctors', actionType: 'menu', keywords: 'doctor chamber serial specialist physician ডাক্তার চেম্বার সিরিয়াল' },
    { id: 'menu-admission', title: 'ভর্তি তথ্য ও সার্কুলার', subtitle: 'বিশ্ববিদ্যালয়, মেডিকেল, বুয়েট, কলেজ ও স্কুল ভর্তি', tab: 'admission', actionType: 'menu', keywords: 'admission circular apply exam ru ruet medical gst ভর্তি সার্কুলার' },
    { id: 'menu-live-exam', title: 'দৈনিক অনলাইন মেধা যাচাই পরীক্ষা (লাইভ)', subtitle: 'প্রতিদিন রাত ১০:০০টায় স্বয়ংক্রিয় ও ম্যানুয়াল পরীক্ষা ও ফলাফল', actionType: 'exam', keywords: 'live exam result pdf merit daily 10 pm রাত ১০টা লাইভ পরীক্ষা ফলাফল' },
    { id: 'menu-daily-quiz', title: 'দৈনিক প্র্যাকটিস কুইজ (২০ MCQ)', subtitle: 'তাৎক্ষণিক উত্তর ও ব্যাখ্যাসহ অনুশীলন', actionType: 'quiz', keywords: 'quiz mcq practice daily কুইজ প্র্যাকটিস' },
    { id: 'menu-offers', title: 'অফার ও ডিসকাউন্ট', subtitle: 'কোচিং, ভর্তি ও বিভিন্ন ছাড়ের খবর', tab: 'offers', actionType: 'menu', keywords: 'offer discount promo coupon ছাড় অফার' },
    { id: 'menu-notes', title: 'পড়াশোনার নোটস ও পিডিএফ', subtitle: 'শ্রেণি ও বিষয়ভিত্তিক নোট ও লেকচার শিট', tab: 'notes', actionType: 'menu', keywords: 'notes pdf sheet study নোটস পিডিএফ' },
    { id: 'menu-papers', title: 'প্রশ্নপত্র তৈরি ও আর্কাইভ', subtitle: 'বোর্ড স্ট্যান্ডার্ড প্রশ্নপত্র জেনারেটর', tab: 'generator', actionType: 'menu', keywords: 'question paper pdf generator প্রশ্নপত্র' },
    { id: 'menu-mess', title: 'ছাত্র-ছাত্রী মেস ও আবাসন', subtitle: 'এলাকাভিত্তিক ভাড়া, মিল ও যোগাযোগ', tab: 'mess', actionType: 'menu', keywords: 'mess hostel seat rent মেস আবাসন' },
    { id: 'menu-house', title: 'বাসা ভাড়া ও টু-লেট', subtitle: 'ফ্যামিলি, ব্যাচেলর ও সাবলেট', tab: 'house', actionType: 'menu', keywords: 'house rent flat to-let bachelor sublet বাসা ভাড়া টু-লেট' },
    { id: 'menu-food', title: 'রাজশাহীর খাবার ও রেস্টুরেন্ট', subtitle: 'কাচ্চি, বিরিয়ানি, ক্যাফে, স্ট্রিট ফুড ও মেনু', tab: 'food', actionType: 'menu', keywords: 'food restaurant cafe biriyani kacchi menu খাবার রেস্টুরেন্ট' },
    { id: 'menu-news', title: 'শিক্ষা নিউজ ও নোটিশ', subtitle: 'সর্বশেষ আপডেট ও রুটিন', tab: 'news', actionType: 'menu', keywords: 'news notice update routine নিউজ নোটিশ' },
    { id: 'menu-compare', title: 'প্রতিষ্ঠান তুলনা করুন', subtitle: 'পাশাপাশি ফি, সুবিধা ও মান তুলনা', tab: 'compare', actionType: 'menu', keywords: 'compare তুলনা' },
  ];
  for (const m of menuShortcuts) {
    pushItem(
      {
        id: m.id,
        category: 'menu',
        typeLabel: 'দ্রুত নেভিগেশন',
        title: m.title,
        subtitle: m.subtitle,
        badgeColor: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200',
        targetTab: m.tab,
        actionType: m.actionType,
      },
      m.keywords
    );
  }

  // 2. Institutions
  for (const inst of input.institutions) {
    const raw = joinParts([
      inst.name,
      inst.area,
      inst.address,
      inst.phone,
      inst.whatsapp,
      inst.mapUrl,
      inst.description,
      inst.category,
      inst.headTeacher,
      inst.feeLabel,
      inst.courseFee,
      inst.hourlyFee,
      inst.studyType,
      inst.subjects?.join(' '),
      inst.specialties?.join(' '),
      inst.facilities?.join(' '),
    ]);
    pushItem(
      {
        id: `inst-${inst.id}`,
        category: 'institution',
        typeLabel: 'প্রতিষ্ঠান',
        title: inst.name,
        subtitle: joinParts([inst.area, inst.address]),
        meta: joinParts([
          inst.phone,
          inst.feeLabel || (inst.courseFee ? `৳${inst.courseFee}` : inst.hourlyFee ? `৳${inst.hourlyFee}/ঘণ্টা` : ''),
        ]),
        snippet: inst.description || inst.subjects?.slice(0, 6).join(', ') || '',
        badgeColor: 'bg-teal-100 text-teal-800 dark:bg-teal-900/60 dark:text-teal-200',
        targetTab: 'directory',
        actionType: 'institution',
        payload: inst,
      },
      raw
    );
  }

  // 3. Verified Doctors (including ALL chambers & schedules!)
  for (const doc of input.doctors) {
    const chambersText = (doc.chambers || [])
      .map((c) => `${c.chamber} ${c.roomNo || ''} ${c.location || ''} ${c.area || ''} ${c.visitingHours || ''} ${c.visitingDays || ''} ${c.serialPhone || ''}`)
      .join(' ');
    const raw = joinParts([
      doc.name,
      doc.nameEn,
      doc.specialty,
      doc.degrees,
      doc.workplace,
      doc.chamber,
      doc.roomNo,
      doc.location,
      doc.area,
      doc.visitingHours,
      doc.visitingDays,
      doc.serialPhone,
      doc.whatsapp,
      doc.feeNew,
      doc.feeFollowup,
      chambersText,
    ]);
    pushItem(
      {
        id: `doc-${doc.id}`,
        category: 'doctor',
        typeLabel: 'ডাক্তার',
        title: doc.name,
        subtitle: joinParts([doc.specialty, doc.chamber, doc.area]),
        meta: joinParts([doc.serialPhone, doc.feeNew ? `ফি: ${doc.feeNew}` : '']),
        snippet: joinParts([doc.degrees, doc.workplace, doc.visitingHours, chambersText]),
        badgeColor: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200',
        targetTab: 'doctors',
        actionType: 'doctor',
        payload: doc,
      },
      raw
    );
  }

  // 4. Smart Hub — Emergency Contacts, Routes, Flashcards, Trivia, Brain Bite, Calendar, Checklist, Quotes
  for (const e of EMERGENCY_CONTACTS) {
    const raw = joinParts([e.name, e.area, e.phone, e.altPhone, e.hours, e.note, e.category, 'জরুরি emergency']);
    pushItem(
      {
        id: `hub-em-${e.id}`,
        category: 'hub',
        typeLabel: 'জরুরি সেবা',
        title: e.name,
        subtitle: joinParts([e.phone, e.altPhone, e.area]),
        meta: e.hours,
        snippet: e.note,
        badgeColor: 'bg-rose-100 text-rose-800 dark:bg-rose-900/60 dark:text-rose-200',
        targetTab: 'hub',
        actionType: 'hub',
      },
      raw
    );
  }

  for (const r of RAJSHAHI_ROUTES) {
    const raw = joinParts([r.from, r.to, r.mode, `${r.fareMin}-${r.fareMax}`, r.minutes, r.distanceKm, r.tip, 'ভাড়া রুট route fare auto bus']);
    pushItem(
      {
        id: `hub-rt-${r.id}`,
        category: 'hub',
        typeLabel: 'রুট ও ভাড়া',
        title: `${r.from} → ${r.to}`,
        subtitle: `${r.mode} · ৳${r.fareMin}–${r.fareMax}`,
        meta: `${r.minutes} (${r.distanceKm})`,
        snippet: r.tip,
        badgeColor: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-900/60 dark:text-cyan-200',
        targetTab: 'hub',
        actionType: 'hub',
      },
      raw
    );
  }

  for (const f of HIGH_YIELD_FLASHCARDS) {
    const raw = joinParts([f.subject, f.front, f.back, f.tip, 'ফ্ল্যাশকার্ড flashcard']);
    pushItem(
      {
        id: `hub-fc-${f.id}`,
        category: 'hub',
        typeLabel: 'ফ্ল্যাশকার্ড',
        title: f.front,
        subtitle: f.subject,
        snippet: joinParts([f.back, f.tip]),
        badgeColor: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/60 dark:text-indigo-200',
        targetTab: 'hub',
        actionType: 'hub',
      },
      raw
    );
  }

  for (const t of RAJSHAHI_TRIVIA_ITEMS) {
    const raw = joinParts([t.tag, t.title, t.fact, t.quizQuestion, t.options.join(' '), 'রাজশাহী বাজ ট্রিভিয়া trivia']);
    pushItem(
      {
        id: `hub-tr-${t.id}`,
        category: 'hub',
        typeLabel: 'রাজশাহী বাজ',
        title: t.title,
        subtitle: t.tag,
        snippet: t.fact,
        badgeColor: 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200',
        targetTab: 'hub',
        actionType: 'hub',
      },
      raw
    );
  }

  for (const b of BRAIN_BITE_ITEMS) {
    const raw = joinParts([b.badge, b.prompt, b.hint, b.answer, b.explanation, 'ধাঁধা শব্দ ম্যাথ brain bite']);
    pushItem(
      {
        id: `hub-bb-${b.id}`,
        category: 'hub',
        typeLabel: b.badge,
        title: b.prompt,
        subtitle: `উত্তর: ${b.answer}`,
        snippet: b.explanation,
        badgeColor: 'bg-teal-100 text-teal-800 dark:bg-teal-900/60 dark:text-teal-200',
        targetTab: 'hub',
        actionType: 'hub',
      },
      raw
    );
  }

  for (const cal of ACADEMIC_CALENDAR_EVENTS) {
    const raw = joinParts([cal.dateLabel, cal.title, cal.type, cal.note, 'ছুটি ক্যালেন্ডার পরীক্ষা holiday']);
    pushItem(
      {
        id: `hub-cal-${cal.id}`,
        category: 'hub',
        typeLabel: 'শিক্ষাবর্ষ ক্যালেন্ডার',
        title: cal.title,
        subtitle: cal.dateLabel,
        snippet: cal.note,
        badgeColor: 'bg-violet-100 text-violet-800 dark:bg-violet-900/60 dark:text-violet-200',
        targetTab: 'hub',
        actionType: 'hub',
      },
      raw
    );
  }

  for (const pc of DEFAULT_PARENT_CHECKLIST) {
    pushItem(
      {
        id: `hub-pc-${pc.id}`,
        category: 'hub',
        typeLabel: 'অভিভাবক চেকলিস্ট',
        title: pc.text,
        subtitle: pc.group,
        badgeColor: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200',
        targetTab: 'hub',
        actionType: 'hub',
      },
      `${pc.group} ${pc.text} অভিভাবক চেকলিস্ট`
    );
  }

  for (const q of POSITIVE_WALL_QUOTES) {
    pushItem(
      {
        id: `hub-pq-${q.id}`,
        category: 'hub',
        typeLabel: 'পজিটিভ দেয়াল',
        title: q.quote,
        subtitle: joinParts([q.category, q.author]),
        badgeColor: 'bg-pink-100 text-pink-800 dark:bg-pink-900/60 dark:text-pink-200',
        targetTab: 'hub',
        actionType: 'hub',
      },
      `${q.category} ${q.quote} ${q.author} অনুপ্রেরণা`
    );
  }

  // 5. Admission Circulars
  for (const adm of input.admissions) {
    const units = (adm.unitSchedule || []).map((u) => `${u.unit} ${u.date} ${u.fee || ''}`).join(' ');
    const raw = joinParts([
      adm.shortCode,
      adm.name,
      adm.nameEn,
      adm.session,
      adm.applyWindowLabel,
      adm.examDateLabel,
      adm.feeLabel,
      adm.portalNote,
      adm.officialDomain,
      adm.highlights.join(' '),
      units,
    ]);
    pushItem(
      {
        id: `adm-${adm.id}`,
        category: 'admission',
        typeLabel: 'ভর্তি তথ্য',
        title: `${adm.name} (${adm.shortCode})`,
        subtitle: joinParts([adm.session, adm.examDateLabel]),
        meta: adm.feeLabel,
        snippet: joinParts([adm.applyWindowLabel, adm.portalNote, adm.highlights.slice(0, 2).join(', ')]),
        badgeColor: 'bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-blue-200',
        targetTab: 'admission',
        actionType: 'admission',
        payload: adm,
      },
      raw
    );
  }

  // 6. Lifestyle: Mess, House, Food (including menu item names & prices!)
  for (const m of input.messListings) {
    const raw = joinParts([
      m.name,
      m.area,
      m.address,
      m.nearbyLandmark,
      m.seatRentMin,
      m.seatRentMax,
      m.mealSystem,
      m.phone,
      m.facilities.join(' '),
      m.description,
      m.gender === 'male' ? 'ছাত্র মেস' : m.gender === 'female' ? 'ছাত্রী মেস' : 'হোস্টেল',
    ]);
    pushItem(
      {
        id: `mess-${m.id}`,
        category: 'lifestyle',
        typeLabel: 'মেস ও আবাসন',
        title: m.name,
        subtitle: joinParts([m.area, m.nearbyLandmark]),
        meta: joinParts([`৳${m.seatRentMin}–${m.seatRentMax}`, m.phone]),
        snippet: m.description,
        badgeColor: 'bg-orange-100 text-orange-800 dark:bg-orange-900/60 dark:text-orange-200',
        targetTab: 'mess',
        actionType: 'mess',
        payload: m,
      },
      raw
    );
  }

  for (const h of input.houseListings) {
    const raw = joinParts([
      h.title,
      h.houseType,
      h.area,
      h.address,
      h.nearbyLandmark,
      h.monthlyRent,
      `${h.bedrooms} বেড`,
      h.phone,
      h.facilities.join(' '),
      h.description,
      'বাসা ভাড়া টু-লেট',
    ]);
    pushItem(
      {
        id: `house-${h.id}`,
        category: 'lifestyle',
        typeLabel: 'বাসা ভাড়া',
        title: h.title,
        subtitle: joinParts([h.area, h.address]),
        meta: joinParts([`৳${h.monthlyRent}`, h.phone]),
        snippet: h.description,
        badgeColor: 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200',
        targetTab: 'house',
        actionType: 'house',
        payload: h,
      },
      raw
    );
  }

  for (const f of input.foodSpots) {
    const menuText = f.menu.map((mi) => `${mi.name} ${mi.price}`).join(' ');
    const raw = joinParts([f.name, f.category, f.area, f.address, f.specialty, f.avgBudget, f.phone, f.description, menuText, 'খাবার রেস্টুরেন্ট']);
    pushItem(
      {
        id: `food-${f.id}`,
        category: 'lifestyle',
        typeLabel: 'খাবার ও ক্যাফে',
        title: f.name,
        subtitle: joinParts([f.specialty, f.area]),
        meta: joinParts([f.avgBudget, f.phone]),
        snippet: f.menu.slice(0, 4).map((mi) => `${mi.name} (৳${mi.price})`).join(', ') || f.description,
        badgeColor: 'bg-red-100 text-red-800 dark:bg-red-900/60 dark:text-red-200',
        targetTab: 'food',
        actionType: 'food',
        payload: f,
      },
      raw
    );
  }

  // 7. Offers & News
  for (const o of input.offers) {
    const feeText = o.offerFee ? `৳${o.offerFee}` : o.originalFee ? `৳${o.originalFee}` : '';
    const raw = joinParts([o.title, o.badge, o.institutionName, o.summary, o.details, o.promoCode, o.area, o.phone, o.validUntil, feeText, 'অফার ছাড় offer']);
    pushItem(
      {
        id: `offer-${o.id}`,
        category: 'offer_news',
        typeLabel: 'অফার',
        title: o.title,
        subtitle: joinParts([o.institutionName, feeText || o.area]),
        meta: joinParts([o.promoCode, o.phone]),
        snippet: o.summary || o.details,
        badgeColor: 'bg-fuchsia-100 text-fuchsia-800 dark:bg-fuchsia-900/60 dark:text-fuchsia-200',
        targetTab: 'offers',
        actionType: 'offer',
        payload: o,
      },
      raw
    );
  }

  for (const n of input.news) {
    const raw = joinParts([n.title, n.excerpt, n.body, n.category, n.source, n.publishedLabel, 'নিউজ নোটিশ']);
    pushItem(
      {
        id: `news-${n.id}`,
        category: 'offer_news',
        typeLabel: 'নিউজ ও নোটিশ',
        title: n.title,
        subtitle: joinParts([n.category, n.publishedLabel]),
        snippet: n.excerpt || n.body,
        badgeColor: 'bg-sky-100 text-sky-800 dark:bg-sky-900/60 dark:text-sky-200',
        targetTab: 'news',
        actionType: 'news',
        payload: n,
      },
      raw
    );
  }

  // 8. Notes, Question Papers & Live/Auto Exams
  for (const note of input.notes) {
    const raw = joinParts([note.title, note.subject, note.classLevel, note.materialType, note.summary, note.contentText, note.authorName, 'নোট পিডিএফ']);
    pushItem(
      {
        id: `note-${note.id}`,
        category: 'study',
        typeLabel: 'নোটস',
        title: note.title,
        subtitle: joinParts([note.classLevel, note.subject]),
        snippet: note.summary || note.contentText,
        badgeColor: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/60 dark:text-indigo-200',
        targetTab: 'notes',
        actionType: 'note',
        payload: note,
      },
      raw
    );
  }

  for (const p of input.papers) {
    const raw = joinParts([p.title, p.classLevel, p.subject, p.topic, p.institutionHeader, p.boardName, p.examName, p.examYear, p.subjectCode, 'প্রশ্নপত্র']);
    pushItem(
      {
        id: `paper-${p.id}`,
        category: 'study',
        typeLabel: 'প্রশ্নপত্র',
        title: p.title,
        subtitle: joinParts([p.classLevel, p.subject, p.examYear]),
        snippet: joinParts([p.topic, p.institutionHeader || p.boardName]),
        badgeColor: 'bg-purple-100 text-purple-800 dark:bg-purple-900/60 dark:text-purple-200',
        targetTab: 'generator',
        actionType: 'paper',
        payload: p,
      },
      raw
    );
  }

  for (const ex of input.exams) {
    if (!input.isAdmin && (ex.isHidden || ex.isCancelled)) continue;
    const raw = joinParts([ex.title, ex.classLevel, ex.subject, ex.topic, ex.examDate, ex.startTime, ex.difficultyLabel, 'লাইভ পরীক্ষা ফলাফল অটো']);
    pushItem(
      {
        id: `exam-${ex.id}`,
        category: 'study',
        typeLabel: ex.isAutoScheduled ? 'দৈনিক অটো পরীক্ষা' : 'লাইভ পরীক্ষা',
        title: ex.title,
        subtitle: joinParts([ex.classLevel, ex.examDate, ex.startTime]),
        snippet: ex.subject,
        badgeColor: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-900/60 dark:text-cyan-200',
        actionType: 'exam',
        payload: ex,
      },
      raw
    );
  }

  // 9. Community: Lost & Found, Blood Donors, Book Exchange
  for (const lf of input.lostFoundPosts) {
    if (!input.isAdmin && lf.status && lf.status !== 'approved') continue;
    const raw = joinParts([lf.title, lf.kind === 'lost' ? 'হারানো' : 'প্রাপ্তি', lf.category, lf.area, lf.eventDate, lf.description, lf.contactName, lf.contactPhone]);
    pushItem(
      {
        id: `lf-${lf.id}`,
        category: 'community',
        typeLabel: lf.kind === 'lost' ? 'হারানো' : 'প্রাপ্তি',
        title: lf.title,
        subtitle: joinParts([lf.area, lf.eventDate]),
        meta: lf.contactPhone,
        snippet: lf.description,
        badgeColor: 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200',
        targetTab: 'hub',
        actionType: 'lost_found',
      },
      raw
    );
  }

  for (const bd of input.bloodDonors) {
    if (!input.isAdmin && bd.status && bd.status !== 'approved') continue;
    const raw = joinParts([bd.donorName, bd.bloodGroup, bd.area, bd.phone, bd.note, 'রক্ত ডোনার blood donor']);
    pushItem(
      {
        id: `bd-${bd.id}`,
        category: 'community',
        typeLabel: `রক্ত (${bd.bloodGroup})`,
        title: `${bd.donorName} — ${bd.bloodGroup}`,
        subtitle: bd.area,
        meta: bd.phone,
        snippet: bd.note,
        badgeColor: 'bg-rose-100 text-rose-800 dark:bg-rose-900/60 dark:text-rose-200',
        targetTab: 'hub',
        actionType: 'blood',
      },
      raw
    );
  }

  for (const bk of input.bookPosts) {
    if (!input.isAdmin && bk.status && bk.status !== 'approved') continue;
    const priceText = bk.kind === 'free' ? 'ফ্রি' : bk.kind === 'exchange' ? 'বিনিময়' : bk.price ? `৳${bk.price}` : '';
    const raw = joinParts([bk.title, bk.classLevel, bk.subject, bk.kind, priceText, bk.area, bk.contactName, bk.contactPhone, bk.description, 'বই গাইড book']);
    pushItem(
      {
        id: `bk-${bk.id}`,
        category: 'community',
        typeLabel: 'বই এক্সচেঞ্জ',
        title: bk.title,
        subtitle: joinParts([bk.classLevel, bk.subject, bk.area]),
        meta: joinParts([priceText, bk.contactPhone]),
        snippet: bk.description,
        badgeColor: 'bg-lime-100 text-lime-800 dark:bg-lime-900/60 dark:text-lime-200',
        targetTab: 'hub',
        actionType: 'book',
      },
      raw
    );
  }

  return items;
}

export function runGlobalInstantSearch(
  index: GlobalSearchItem[],
  rawQuery: string,
  category: GlobalSearchCategory = 'all',
  maxResults = 60
): {
  matches: GlobalSearchMatch[];
  countsByCategory: Record<GlobalSearchCategory, number>;
} {
  const countsByCategory: Record<GlobalSearchCategory, number> = {
    all: 0,
    institution: 0,
    doctor: 0,
    hub: 0,
    admission: 0,
    lifestyle: 0,
    offer_news: 0,
    study: 0,
    community: 0,
    menu: 0,
  };

  const normQuery = normalizeSearchText(rawQuery);
  if (!normQuery) {
    // When empty, show helpful quick shortcuts first
    const defaults = index
      .filter((it) => it.category === 'menu')
      .map((item) => ({ item, score: 100, matchedField: '' }));
    countsByCategory.all = defaults.length;
    countsByCategory.menu = defaults.length;
    return { matches: defaults, countsByCategory };
  }

  const tokens = normQuery.split(' ').filter(Boolean);
  const allMatched: GlobalSearchMatch[] = [];

  for (let i = 0; i < index.length; i += 1) {
    const item = index[i];
    let ok = true;
    let score = 0;

    // Require EVERY token to match somewhere in the normalized item body (supports partial word/number/Bengali+English digits!)
    for (let t = 0; t < tokens.length; t += 1) {
      const tok = tokens[t];
      if (!item.normBody.includes(tok)) {
        ok = false;
        break;
      }
      if (item.normTitle.includes(tok)) {
        score += 45;
        if (item.normTitle.startsWith(tok)) score += 35;
      } else {
        score += 18;
      }
    }
    if (!ok) continue;

    // Exact phrase boost
    if (item.normTitle === normQuery) score += 200;
    else if (item.normTitle.includes(normQuery)) score += 80;
    else if (item.normBody.includes(normQuery)) score += 25;

    // Slight priority boost for quick menus & primary entities
    if (item.category === 'doctor' || item.category === 'institution') score += 6;
    if (item.category === 'menu') score += 8;

    countsByCategory.all += 1;
    countsByCategory[item.category] += 1;

    if (category === 'all' || item.category === category) {
      const snippetSource = item.snippet || item.subtitle || item.meta || '';
      allMatched.push({
        item,
        score,
        matchedField: extractMatchingSnippet(snippetSource, tokens),
      });
    }
  }

  allMatched.sort((a, b) => b.score - a.score || a.item.title.localeCompare(b.item.title, 'bn'));
  return {
    matches: allMatched.slice(0, maxResults),
    countsByCategory,
  };
}
