import {
  CATEGORY_LABELS,
  toBengaliDigits,
  type Institution,
  type Review,
} from '../types';

export interface SmartSearchResult {
  results: Institution[];
  intentHint: string;
  detectedSubjects: string[];
  matchCountByType: {
    phone: number;
    fee: number;
    teacher: number;
    name: number;
  };
}

export interface SmartQueryPreset {
  label: string;
  query: string;
}

export const SMART_QUERY_PRESETS: SmartQueryPreset[] = [
  { label: 'গণিত কোথায় ভালো?', query: 'গণিত কোথায় ভালো পড়ানো হয়' },
  { label: 'কম রেটের স্যার', query: 'কোন স্যারের রেট কম' },
  { label: '৳১৫০০ এর নিচে', query: '১৫০০ এর নিচে' },
  { label: 'বোয়ালিয়া', query: 'বোয়ালিয়া' },
  { label: 'ইংরেজি স্পেশাল', query: 'ইংরেজি ভালো কোচিং' },
  { label: 'মেডিকেল / ভর্তি', query: 'মেডিকেল ভর্তি কোচিং' },
];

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

export function toEnglishDigits(value: string): string {
  return value.replace(/[০-৯]/g, (d) => BN_TO_EN_DIGITS[d] || d);
}

function digitsOnly(value: string): string {
  return toEnglishDigits(value).replace(/[^\d]/g, '');
}

/**
 * Normalizes Bangladesh phone/WhatsApp digits so +88017..., 88017..., and 017... match seamlessly.
 */
function normalizeBdPhone(raw?: string): string {
  const d = digitsOnly(raw || '');
  if (!d) return '';
  if (d.startsWith('880') && d.length >= 12) return d.slice(2); // -> 01...
  if (d.startsWith('88') && d.length >= 12) return d.slice(2);
  return d;
}

const SUBJECT_SYNONYMS: { canonical: string; terms: string[] }[] = [
  { canonical: 'গণিত', terms: ['গণিত', 'গনিত', 'অংক', 'অঙ্ক', 'ম্যাথ', 'math', 'maths', 'mathematics'] },
  { canonical: 'উচ্চতর গণিত', terms: ['উচ্চতর গণিত', 'উচ্চতর গনিত', 'হায়ার ম্যাথ', 'higher math'] },
  { canonical: 'পদার্থবিজ্ঞান', terms: ['পদার্থবিজ্ঞান', 'পদার্থ', 'ফিজিক্স', 'physics'] },
  { canonical: 'রসায়ন', terms: ['রসায়ন', 'রসায়ন', 'কেমিস্ট্রি', 'chemistry'] },
  { canonical: 'জীববিজ্ঞান', terms: ['জীববিজ্ঞান', 'বায়োলজি', 'biology'] },
  { canonical: 'ইংরেজি', terms: ['ইংরেজি', 'ইংলিশ', 'english', 'grammar', 'স্পোকেন', 'spoken'] },
  { canonical: 'বাংলা', terms: ['বাংলা', 'bangla', 'bengali'] },
  { canonical: 'ICT', terms: ['ict', 'আইসিটি', 'তথ্যপ্রযুক্তি', 'কম্পিউটার', 'প্রোগ্রামিং', 'computer', 'programming', 'coding', 'html'] },
  { canonical: 'হিসাববিজ্ঞান', terms: ['হিসাববিজ্ঞান', 'একাউন্টিং', 'accounting', 'কমার্স', 'commerce', 'finance', 'ফিন্যান্স'] },
  { canonical: 'আরবি', terms: ['আরবি', 'আরবী', 'ইসলামিক', 'কোরআন', 'কুরআন', 'হিফজ', 'তাজবিদ', 'arabic', 'quran'] },
  { canonical: 'মেডিকেল', terms: ['মেডিকেল', 'ডেন্টাল', 'medical', 'dental', 'mbbs'] },
  { canonical: 'ভর্তি', terms: ['ভর্তি', 'এডমিশন', 'admission', 'বিশ্ববিদ্যালয় ভর্তি', 'ইঞ্জিনিয়ারিং', 'engineering', 'নার্সিং'] },
];

const AREA_SYNONYMS: { canonical: string; terms: string[] }[] = [
  { canonical: 'বোয়ালিয়া', terms: ['বোয়ালিয়া', 'বোয়ালিয়া', 'boalia', 'bowalia'] },
  { canonical: 'সাহেব বাজার', terms: ['সাহেব বাজার', 'saheb bazar', 'shaheb bazar', 'জিরো পয়েন্ট', 'zero point'] },
  { canonical: 'তালাইমারী', terms: ['তালাইমারী', 'তালাইমারি', 'talaimari'] },
  { canonical: 'লক্ষ্মীপুর', terms: ['লক্ষ্মীপুর', 'লক্ষীপুর', 'lakshmipur', 'laxmipur'] },
  { canonical: 'উপশহর', terms: ['উপশহর', 'upashahar', 'uposhahar', 'uposhohor'] },
  { canonical: 'বিনোদপুর', terms: ['বিনোদপুর', 'binodpur'] },
  { canonical: 'কাজলা', terms: ['কাজলা', 'kazla', 'kajla'] },
  { canonical: 'মতিহার', terms: ['মতিহার', 'motihar'] },
  { canonical: 'বর্ণালী মোড়', terms: ['বর্ণালী', 'bornali'] },
  { canonical: 'সোনাদীঘি', terms: ['সোনাদীঘি', 'সোনাদিঘী', 'sonadighi'] },
  { canonical: 'আলুপট্টি', terms: ['আলুপট্টি', 'alupotti'] },
  { canonical: 'নিউ মার্কেট', terms: ['নিউ মার্কেট', 'new market'] },
  { canonical: 'শালবাগান', terms: ['শালবাগান', 'shalbagan'] },
  { canonical: 'ভদ্রা', terms: ['ভদ্রা', 'bhodra', 'vodra'] },
  { canonical: 'রানি বাজার', terms: ['রানি বাজার', 'রানী বাজার', 'rani bazar', 'ranibazar'] },
  { canonical: 'কুমারপাড়া', terms: ['কুমারপাড়া', 'kumarpara'] },
  { canonical: 'দড়িখরবোনা', terms: ['দড়িখরবোনা', 'dorikhorbona'] },
  { canonical: 'ঘোষপাড়া', terms: ['ঘোষপাড়া', 'ghoshpara'] },
  { canonical: 'রেলগেট', terms: ['রেলগেট', 'গোরহাঙ্গা', 'railgate', 'gorhanga'] },
  { canonical: 'মনিচত্বর', terms: ['মনিচত্বর', 'monichottor'] },
  { canonical: 'কাদিরগঞ্জ', terms: ['কাদিরগঞ্জ', 'kadirganj', 'kadirgonj'] },
  { canonical: 'বড়কুঠি', terms: ['বড়কুঠি', 'boro kuthi', 'borokuthi'] },
  { canonical: 'সাগরপাড়া', terms: ['সাগরপাড়া', 'sagorpara', 'sagarpara'] },
  { canonical: 'হেতেমখাঁ', terms: ['হেতেমখাঁ', 'হেতেমখা', 'হেতমখাঁ', 'হেতমখা', 'hetemkha', 'hetemkhan', 'hetomkha'] },
];

const CATEGORY_SYNONYMS: { category: Institution['category']; label: string; terms: string[] }[] = [
  { category: 'coaching', label: 'কোচিং সেন্টার', terms: ['কোচিং', 'coaching', 'ব্যাচ', 'batch', 'কেয়ার', 'care'] },
  { category: 'tutor', label: 'শিক্ষক / স্যার', terms: ['স্যার', 'শিক্ষক', 'টিউটর', 'ম্যাডাম', 'প্রাইভেট', 'হোম টিউটর', 'sir', 'teacher', 'tutor', 'madam'] },
  { category: 'school', label: 'স্কুল', terms: ['স্কুল', 'বিদ্যালয়', 'বিদ্যালয়', 'school'] },
  { category: 'college', label: 'কলেজ', terms: ['কলেজ', 'college'] },
  { category: 'madrasa', label: 'মাদ্রাসা', terms: ['মাদ্রাসা', 'মাদরাসা', 'মাদ্রাসাহ', 'madrasa', 'madrasah', 'দাখিল', 'আলিম'] },
  { category: 'university', label: 'বিশ্ববিদ্যালয়', terms: ['বিশ্ববিদ্যালয়', 'বিশ্ববিদ্যালয়', 'ভার্সিটি', 'university', 'varsity', 'ruet', 'রুয়েট', 'রাবি'] },
];

const STOP_WORDS = new Set([
  'কোথায়', 'ভালো', 'ভাল', 'পড়ানো', 'হয়', 'কোন', 'কোনো', 'সবচেয়ে',
  'সেরা', 'বেস্ট', 'কম', 'বেশি', 'খরচ', 'খরচে', 'ফি', 'রেট', 'পড়লে', 'পড়ান',
  'পড়া', 'করে', 'করানো', 'আছে', 'এবং', 'ও', 'বা', 'এর', 'এ', 'তে', 'কে', 'কি', 'কী',
  'চাই', 'জানতে', 'নাম', 'তালিকা', 'টাকা', 'টাকায়', 'টাকার', 'মধ্যে', 'নিচে', 'উপরে',
  'থেকে', 'পর্যন্ত', 'হতে', 'দিয়ে', 'নম্বর', 'নাম্বার', 'মোবাইল', 'ফোন', 'হোয়াটসঅ্যাপ',
  'where', 'best', 'good', 'low', 'cheap', 'fee', 'rate', 'which', 'for', 'in',
  'the', 'of', 'and', 'teach', 'tuition', 'under', 'below', 'above', 'max', 'min',
  'tk', 'bdt', 'taka', 'phone', 'mobile', 'whatsapp', 'number', 'call',
]);

function normalizeText(text: string): string {
  return toEnglishDigits(text)
    .toLowerCase()
    .replace(/[\u200c\u200d\ufeff]/g, '')
    .replace(/য়/g, 'য়')
    .replace(/ড়/g, 'ড়')
    .replace(/ঢ়/g, 'ঢ়')
    .replace(/[\u09c7][\u09be]/g, 'ো')
    .replace(/[?,।!'"()[\]{}:;৳/\\|–—-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

interface ParsedFeeQuery {
  minFee: number | null;
  maxFee: number | null;
  exactFee: number | null;
  label: string;
}

function parseFeeQuery(q: string, isPhoneLike: boolean): ParsedFeeQuery {
  if (isPhoneLike) {
    return { minFee: null, maxFee: null, exactFee: null, label: '' };
  }

  // Range: "1000 থেকে 2500", "1000 2500" with range clue
  const rangeMatch = q.match(/\b(\d{2,6})\s*(?:থেকে|to|হতে|পর্যন্ত)\s*(\d{2,6})\b/);
  if (rangeMatch) {
    const a = Number(rangeMatch[1]);
    const b = Number(rangeMatch[2]);
    const minFee = Math.min(a, b);
    const maxFee = Math.max(a, b);
    return {
      minFee,
      maxFee,
      exactFee: null,
      label: `৳${toBengaliDigits(minFee)}–৳${toBengaliDigits(maxFee)}`,
    };
  }

  // Max ceiling: "1500 এর নিচে", "under 2000", "2000 এর মধ্যে", "2000 টাকা কম"
  const maxBefore = q.match(/(?:under|below|max|সর্বোচ্চ|কমপক্ষে|অনূর্ধ্ব)\s*(\d{2,6})/);
  const maxAfter = q.match(/(\d{2,6})\s*(?:টাকা|টাকার|tk|bdt)?\s*(?:এর\s*)?(?:নিচে|নীচে|মধ্যে|ভিতরে|কম|পর্যন্ত|below|under|max)/);
  const maxRaw = maxBefore?.[1] || maxAfter?.[1];
  if (maxRaw) {
    const maxFee = Number(maxRaw);
    if (maxFee >= 50 && maxFee <= 500000) {
      return {
        minFee: null,
        maxFee,
        exactFee: null,
        label: `≤ ৳${toBengaliDigits(maxFee)}`,
      };
    }
  }

  // Min floor: "2000 এর উপরে", "above 1500"
  const minBefore = q.match(/(?:above|over|min|সর্বনিম্ন|অন্তত)\s*(\d{2,6})/);
  const minAfter = q.match(/(\d{2,6})\s*(?:টাকা|টাকার|tk|bdt)?\s*(?:এর\s*)?(?:উপরে|বেশি|above|over|min)/);
  const minRaw = minBefore?.[1] || minAfter?.[1];
  if (minRaw) {
    const minFee = Number(minRaw);
    if (minFee >= 50 && minFee <= 500000) {
      return {
        minFee,
        maxFee: null,
        exactFee: null,
        label: `≥ ৳${toBengaliDigits(minFee)}`,
      };
    }
  }

  // Exact or approximate fee number (2 to 6 digits, e.g. "180", "1200", "৳2500")
  const exactMatch = q.match(/\b(\d{2,6})\b/);
  if (exactMatch) {
    const num = Number(exactMatch[1]);
    if (num >= 50 && num <= 500000) {
      return {
        minFee: null,
        maxFee: null,
        exactFee: num,
        label: `৳${toBengaliDigits(num)}`,
      };
    }
  }

  return { minFee: null, maxFee: null, exactFee: null, label: '' };
}

export function runSmartSearch(
  items: Institution[],
  rawQuery: string,
  reviewsByInst: Record<string, Review[]>,
  sortBy: 'default' | 'fee_asc' | 'hourly_asc' | 'rating_desc'
): SmartSearchResult {
  const q = normalizeText(rawQuery);
  const qDigits = digitsOnly(rawQuery);
  const qPhoneNorm = normalizeBdPhone(rawQuery);

  const getAvgRating = (id: string) => {
    const revs = reviewsByInst[id] || [];
    if (!revs.length) return 0;
    return revs.reduce((s, r) => s + r.rating, 0) / revs.length;
  };

  const getReviewCount = (id: string) => {
    return (reviewsByInst[id] || []).length;
  };

  const matchCountByType = { phone: 0, fee: 0, teacher: 0, name: 0 };

  if (!q && !qDigits) {
    const sorted = [...items];
    if (sortBy === 'fee_asc') {
      sorted.sort((a, b) => (a.courseFee || 9999999) - (b.courseFee || 9999999));
    } else if (sortBy === 'hourly_asc') {
      sorted.sort((a, b) => (a.hourlyFee || 9999999) - (b.hourlyFee || 9999999));
    } else {
      // Normal/Default & rating_desc:
      // Featured first, then highest rated, then most reviews, then most views
      sorted.sort((a, b) => {
        if (Boolean(a.isFeatured) !== Boolean(b.isFeatured)) {
          return a.isFeatured ? -1 : 1;
        }
        const rA = getAvgRating(a.id);
        const rB = getAvgRating(b.id);
        if (Math.abs(rB - rA) > 0.05) {
          return rB - rA;
        }
        const cA = getReviewCount(a.id);
        const cB = getReviewCount(b.id);
        if (cB !== cA) {
          return cB - cA;
        }
        const vA = a.viewCount || a.views || 0;
        const vB = b.viewCount || b.views || 0;
        if (vB !== vA) {
          return vB - vA;
        }
        return a.name.localeCompare(b.name, 'bn');
      });
    }
    return { results: sorted, intentHint: '', detectedSubjects: [], matchCountByType };
  }

  // Detect natural intents from user query
  const wantsLowFee = /(কম|সস্তা|স্বল্প|বাজেট|budget|cheap|low|affordable|খরচ কম|ফি কম|রেট কম)/.test(q);
  const wantsBest = /(ভালো|ভাল|সেরা|টপ|top|best|good|জনপ্রিয়|জনপ্রিয়)/.test(q);
  const wantsTutor = /(স্যার|শিক্ষক|টিউটর|ম্যাডাম|প্রাইভেট|sir|teacher|tutor|home)/.test(q);
  const wantsHourly = /(রেট|ঘণ্টা|ঘন্টা|hourly|per hour)/.test(q);

  // Determine whether query looks like a phone/WhatsApp number (at least 4 consecutive/total digits with phone prefix or >= 6 digits, and no fee words)
  const hasFeeWords = /(টাকা|ফি|খরচ|রেট|নিচে|নীচে|উপরে|মধ্যে|থেকে|tk|bdt|taka|under|below|above|fee|rate)/.test(q);
  const isPhoneLike =
    !hasFeeWords &&
    qDigits.length >= 4 &&
    (qPhoneNorm.startsWith('01') ||
      qPhoneNorm.startsWith('0721') ||
      qDigits.length >= 6 ||
      /(হোয়াটসঅ্যাপ|মোবাইল|ফোন|নম্বর|নাম্বার|whatsapp|phone|mobile|call)/.test(q));

  const feeQuery = parseFeeQuery(q, isPhoneLike);

  // Detect subjects & areas & categories
  const detectedSubjects: string[] = [];
  const detectedAreas: string[] = [];
  const detectedCategories = new Set<Institution['category']>();
  const tokenGroups: string[][] = [];

  for (const syn of SUBJECT_SYNONYMS) {
    if (syn.terms.some((t) => q.includes(normalizeText(t)))) {
      detectedSubjects.push(syn.canonical);
      tokenGroups.push(syn.terms.map((t) => normalizeText(t)));
    }
  }

  for (const syn of AREA_SYNONYMS) {
    if (syn.terms.some((t) => q.includes(normalizeText(t)))) {
      detectedAreas.push(syn.canonical);
      tokenGroups.push(syn.terms.map((t) => normalizeText(t)));
    }
  }

  for (const syn of CATEGORY_SYNONYMS) {
    if (syn.terms.some((t) => q.includes(normalizeText(t)))) {
      detectedCategories.add(syn.category);
    }
  }

  // Meaningful free-text tokens (exclude pure numbers already parsed as fee/phone and stop words)
  const rawTokens = q
    .split(' ')
    .filter((tok) => {
      if (tok.length < 2) return false;
      if (STOP_WORDS.has(tok)) return false;
      if (/^\d+$/.test(tok) && (isPhoneLike || feeQuery.label !== '')) return false;
      return true;
    });

  // Only keep raw tokens that are not already covered by detected subject/area synonyms
  const synonymFlat = new Set(tokenGroups.flat());
  const freeTokens = rawTokens.filter(
    (tok) => !synonymFlat.has(tok) && !CATEGORY_SYNONYMS.some((c) => c.terms.some((ct) => normalizeText(ct) === tok))
  );

  // Add remaining single meaningful words so teacher names, institution names, addresses, facilities match tightly
  for (const ft of freeTokens) {
    tokenGroups.push([ft]);
  }

  const scored: { inst: Institution; score: number; avg: number; matchedAll: boolean }[] = [];

  for (const inst of items) {
    const nameNorm = normalizeText(inst.name);
    const teacherNorm = normalizeText(inst.headTeacher);
    const areaNorm = normalizeText(inst.area);
    const addrNorm = normalizeText(inst.address);
    const catNorm = normalizeText(`${CATEGORY_LABELS[inst.category]} ${inst.category}`);
    const subjectsNorm = normalizeText([...(inst.subjects || []), ...(inst.specialties || [])].join(' '));
    const batchText = (inst.batches || [])
      .map((b) => `${b.name} ${b.level || ''} ${b.schedule} ${b.fee || ''} ${b.feeLabel || ''} ${b.seatInfo || ''} ${b.teacher || ''}`)
      .join(' ');
    const metaNorm = normalizeText(
      [
        inst.studyType || '',
        inst.feeLabel || '',
        inst.hourlyNote || '',
        inst.schedule || '',
        inst.batchSize || '',
        batchText,
        inst.description || '',
        inst.createdByName || '',
        ...(inst.facilities || []),
      ].join(' ')
    );
    const revsText = normalizeText(
      (reviewsByInst[inst.id] || []).map((r) => `${r.comment} ${r.authorName}`).join(' ')
    );

    const fullHaystack = `${nameNorm} ${teacherNorm} ${areaNorm} ${addrNorm} ${catNorm} ${subjectsNorm} ${metaNorm} ${revsText}`;

    const phoneDigits = normalizeBdPhone(inst.phone);
    const waDigits = normalizeBdPhone(inst.whatsapp);
    const combinedPhoneRaw = `${digitsOnly(inst.phone)} ${digitsOnly(inst.whatsapp || '')} ${phoneDigits} ${waDigits}`;

    const avg = getAvgRating(inst.id);
    let score = 0;
    let groupsMatched = 0;
    let matchedPhone = false;
    let matchedFee = false;
    let matchedTeacher = false;
    let matchedName = false;

    // 1. Exact phone / WhatsApp match (highest priority!)
    if (qDigits.length >= 3) {
      const targetPhone = qPhoneNorm.length >= 4 ? qPhoneNorm : qDigits;
      if (
        (phoneDigits && (phoneDigits === targetPhone || phoneDigits.includes(targetPhone))) ||
        (waDigits && (waDigits === targetPhone || waDigits.includes(targetPhone))) ||
        combinedPhoneRaw.includes(qDigits)
      ) {
        matchedPhone = true;
        score += isPhoneLike ? 150 : 90;
        if (phoneDigits === targetPhone || waDigits === targetPhone) {
          score += 60; // exact full number match
        }
      }
    }

    // 2. Fee / Taka amount matching (exact, range, ceiling, floor)
    const courseFee = inst.courseFee && inst.courseFee > 0 ? inst.courseFee : 0;
    const hourlyFee = inst.hourlyFee && inst.hourlyFee > 0 ? inst.hourlyFee : 0;
    const feeCandidates = wantsHourly
      ? [hourlyFee, courseFee].filter((v) => v > 0)
      : [courseFee, hourlyFee].filter((v) => v > 0);

    if (feeQuery.minFee !== null || feeQuery.maxFee !== null) {
      const minF = feeQuery.minFee ?? 0;
      const maxF = feeQuery.maxFee ?? 99999999;
      const hitFee = feeCandidates.find((f) => f >= minF && f <= maxF);
      if (hitFee !== undefined) {
        matchedFee = true;
        score += 75;
        if (feeQuery.maxFee !== null) {
          // Prefer closer / lower value fees within budget
          score += Math.max(0, 15 - hitFee / Math.max(100, feeQuery.maxFee / 15));
        }
      } else if (feeCandidates.length > 0 && freeTokens.length === 0 && detectedSubjects.length === 0 && detectedAreas.length === 0) {
        // Strict fee range query: skip items strictly outside requested budget
        continue;
      }
    } else if (feeQuery.exactFee !== null && !matchedPhone) {
      const target = feeQuery.exactFee;
      if (courseFee === target || hourlyFee === target) {
        matchedFee = true;
        score += 120;
      } else if (
        feeCandidates.some((f) => String(f).includes(String(target))) ||
        (courseFee > 0 && Math.abs(courseFee - target) <= Math.max(150, target * 0.12)) ||
        (hourlyFee > 0 && Math.abs(hourlyFee - target) <= Math.max(30, target * 0.12))
      ) {
        matchedFee = true;
        score += 65;
      }
    }

    // 3. Direct full phrase match across key fields
    if (q.length >= 2) {
      if (nameNorm.includes(q)) {
        matchedName = true;
        score += 80;
      }
      if (teacherNorm.includes(q)) {
        matchedTeacher = true;
        score += 75;
      }
      if (areaNorm.includes(q) || addrNorm.includes(q)) {
        score += 55;
      }
      if (subjectsNorm.includes(q)) {
        score += 50;
      }
      if (metaNorm.includes(q)) {
        score += 25;
      }
    }

    // 4. Token-group & synonym matching
    for (const group of tokenGroups) {
      let groupScore = 0;
      for (const term of group) {
        if (!term) continue;
        if (nameNorm.includes(term)) {
          matchedName = true;
          groupScore = Math.max(groupScore, 34);
        } else if (teacherNorm.includes(term)) {
          matchedTeacher = true;
          groupScore = Math.max(groupScore, 32);
        } else if (subjectsNorm.includes(term)) {
          groupScore = Math.max(groupScore, 28);
        } else if (areaNorm.includes(term) || addrNorm.includes(term)) {
          groupScore = Math.max(groupScore, 26);
        } else if (catNorm.includes(term)) {
          groupScore = Math.max(groupScore, 20);
        } else if (metaNorm.includes(term)) {
          groupScore = Math.max(groupScore, 14);
        } else if (revsText.includes(term)) {
          groupScore = Math.max(groupScore, 10);
        }
      }
      if (groupScore > 0) {
        groupsMatched++;
        score += groupScore;
      }
    }

    // Bonus when ALL search concepts/words match together!
    const matchedAll = tokenGroups.length > 0 && groupsMatched === tokenGroups.length;
    if (matchedAll) {
      score += 45;
    }

    // 5. Category & intent boosts
    if (detectedCategories.has(inst.category)) {
      score += 24;
    }
    if (wantsTutor && (inst.category === 'tutor' || inst.listingType === 'tutor' || hourlyFee > 0)) {
      score += 20;
    }

    // Pure intent queries (e.g. "কোন স্যারের রেট কম?" or "কোথায় পড়লে খরচ কম?")
    const isIntentOnly =
      tokenGroups.length === 0 &&
      !matchedPhone &&
      !matchedFee &&
      feeQuery.label === '' &&
      (wantsLowFee || wantsBest || wantsTutor || wantsHourly || detectedCategories.size > 0);

    if (isIntentOnly) {
      if (detectedCategories.size > 0 && !detectedCategories.has(inst.category) && !wantsTutor) {
        continue;
      }
      if (wantsTutor && !(inst.category === 'tutor' || inst.listingType === 'tutor' || hourlyFee > 0)) {
        continue;
      }
      score += 12;
    }

    // Ensure phone-only queries only return phone matches
    if (isPhoneLike && tokenGroups.length === 0 && !matchedPhone) {
      continue;
    }

    // Safety fallback for multi-character single keyword match
    if (score === 0 && q.length >= 2 && fullHaystack.includes(q)) {
      score += 10;
    }

    if (score === 0) continue;

    if (matchedPhone) matchCountByType.phone++;
    if (matchedFee) matchCountByType.fee++;
    if (matchedTeacher) matchCountByType.teacher++;
    if (matchedName) matchCountByType.name++;

    // Quality, featured & views tie-breakers
    if (inst.isFeatured) score += 25;
    score += wantsBest ? avg * 6 : avg * 3;
    const revCount = (reviewsByInst[inst.id] || []).length;
    score += Math.min(revCount * 2, 20);
    const views = inst.viewCount || inst.views || 0;
    score += Math.min(views * 0.25, 15);

    if (wantsLowFee) {
      const effectiveFee = wantsTutor || wantsHourly
        ? hourlyFee > 0
          ? hourlyFee
          : (courseFee || 99999) / 12
        : courseFee || 99999;
      if (effectiveFee > 0 && effectiveFee < 99999) {
        score += Math.max(0, 22 - effectiveFee / 450);
      }
    }

    scored.push({ inst, score, avg, matchedAll });
  }

  // Sort respecting explicit sort dropdown or detected intent
  scored.sort((a, b) => {
    if (sortBy === 'fee_asc') {
      return (a.inst.courseFee || 9999999) - (b.inst.courseFee || 9999999);
    }
    if (sortBy === 'hourly_asc') {
      return (a.inst.hourlyFee || 9999999) - (b.inst.hourlyFee || 9999999);
    }
    if (wantsLowFee && tokenGroups.length === 0 && !isPhoneLike) {
      const feeA = wantsTutor || wantsHourly
        ? a.inst.hourlyFee || a.inst.courseFee || 9999999
        : a.inst.courseFee || 9999999;
      const feeB = wantsTutor || wantsHourly
        ? b.inst.hourlyFee || b.inst.courseFee || 9999999
        : b.inst.courseFee || 9999999;
      return feeA - feeB;
    }
    if (feeQuery.maxFee !== null && detectedSubjects.length === 0 && detectedAreas.length === 0) {
      return (a.inst.courseFee || 9999999) - (b.inst.courseFee || 9999999);
    }
    // Normal / default & rating_desc:
    // 1. Featured first
    if (Boolean(a.inst.isFeatured) !== Boolean(b.inst.isFeatured)) {
      return a.inst.isFeatured ? -1 : 1;
    }
    if (sortBy === 'rating_desc') {
      if (Math.abs(b.avg - a.avg) > 0.05) {
        return b.avg - a.avg;
      }
    }
    if (a.matchedAll !== b.matchedAll) return a.matchedAll ? -1 : 1;
    const viewsA = a.inst.viewCount || a.inst.views || 0;
    const viewsB = b.inst.viewCount || b.inst.views || 0;
    if (Math.abs(b.score - a.score) <= 5 && viewsB !== viewsA) {
      return viewsB - viewsA;
    }
    return b.score - a.score;
  });

  // Build concise plain-language search hint
  const hints: string[] = [];
  if (matchCountByType.phone > 0) hints.push('মোবাইল/WhatsApp মিল');
  if (feeQuery.label) hints.push(`ফি: ${feeQuery.label}`);
  if (detectedSubjects.length > 0) hints.push(`বিষয়: ${detectedSubjects.join(', ')}`);
  if (detectedAreas.length > 0) hints.push(`এলাকা: ${detectedAreas.join(', ')}`);
  if (matchCountByType.teacher > 0 && detectedSubjects.length === 0) hints.push('শিক্ষক/প্রধান');
  if (wantsLowFee) hints.push('কম খরচ/রেট আগে');
  else if (wantsBest) hints.push('সর্বোচ্চ রেটিং আগে');

  const intentHint =
    hints.length > 0 ? `স্মার্ট সার্চ: ${hints.join(' · ')}` : '';

  return {
    results: scored.map((s) => s.inst),
    intentHint,
    detectedSubjects,
    matchCountByType,
  };
}
