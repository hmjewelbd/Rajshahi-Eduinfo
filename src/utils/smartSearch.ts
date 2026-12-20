import type { Institution, Review } from '../types';

export interface SmartSearchResult {
  results: Institution[];
  intentHint: string;
  detectedSubjects: string[];
}

export interface SmartQueryPreset {
  label: string;
  query: string;
}

export const SMART_QUERY_PRESETS: SmartQueryPreset[] = [
  { label: 'গণিত কোথায় ভালো?', query: 'গণিত কোথায় ভালো পড়ানো হয়' },
  { label: 'কম রেটের স্যার', query: 'কোন স্যারের রেট কম' },
  { label: 'কম খরচে পড়ুন', query: 'কোথায় পড়লে খরচ কম' },
  { label: 'ইংরেজি স্পেশাল', query: 'ইংরেজি ভালো কোচিং' },
  { label: 'পদার্থবিজ্ঞান', query: 'পদার্থবিজ্ঞান ভালো' },
  { label: 'মেডিকেল / ভর্তি', query: 'মেডিকেল ভর্তি কোচিং' },
];

const SUBJECT_SYNONYMS: { canonical: string; terms: string[] }[] = [
  { canonical: 'গণিত', terms: ['গণিত', 'অংক', 'অঙ্ক', 'ম্যাথ', 'math', 'maths', 'mathematics'] },
  { canonical: 'উচ্চতর গণিত', terms: ['উচ্চতর গণিত', 'হায়ার ম্যাথ', 'higher math'] },
  { canonical: 'পদার্থবিজ্ঞান', terms: ['পদার্থবিজ্ঞান', 'পদার্থ', 'ফিজিক্স', 'physics'] },
  { canonical: 'রসায়ন', terms: ['রসায়ন', 'কেমিস্ট্রি', 'chemistry'] },
  { canonical: 'জীববিজ্ঞান', terms: ['জীববিজ্ঞান', 'বায়োলজি', 'biology'] },
  { canonical: 'ইংরেজি', terms: ['ইংরেজি', 'ইংলিশ', 'english', 'grammar', 'স্পোকেন'] },
  { canonical: 'বাংলা', terms: ['বাংলা', 'bangla', 'bengali'] },
  { canonical: 'ICT', terms: ['ict', 'আইসিটি', 'তথ্যপ্রযুক্তি', 'কম্পিউটার', 'প্রোগ্রামিং'] },
  { canonical: 'হিসাববিজ্ঞান', terms: ['হিসাববিজ্ঞান', 'একাউন্টিং', 'accounting', 'কমার্স'] },
  { canonical: 'আরবি', terms: ['আরবি', 'ইসলামিক', 'কোরআন', 'হিফজ', 'মাদ্রাসা', 'দাখিল', 'আলিম'] },
  { canonical: 'মেডিকেল', terms: ['মেডিকেল', 'medical', 'mbbs'] },
  { canonical: 'ভর্তি', terms: ['ভর্তি', 'এডমিশন', 'admission', 'বিশ্ববিদ্যালয় ভর্তি', 'ইঞ্জিনিয়ারিং'] },
];

const STOP_WORDS = new Set([
  'কোথায়', 'কোথায়', 'ভালো', 'ভাল', 'পড়ানো', 'পড়ানো', 'হয়', 'হয়', 'কোন', 'কোনো', 'সবচেয়ে',
  'সেরা', 'বেস্ট', 'কম', 'বেশি', 'খরচ', 'খরচে', 'ফি', 'রেট', 'পড়লে', 'পড়লে', 'পড়ান', 'পড়ান',
  'পড়া', 'পড়া', 'করে', 'করানো', 'আছে', 'এবং', 'ও', 'বা', 'এর', 'এ', 'তে', 'কে', 'কি', 'কী',
  'চাই', 'জানতে', 'নাম', 'তালিকা', 'রাজশাহী', 'রাজশাহীতে', 'where', 'best', 'good', 'low',
  'cheap', 'fee', 'rate', 'which', 'for', 'in', 'the', 'of', 'and', 'teach', 'tuition',
]);

function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/য়/g, 'য়')
    .replace(/ড়/g, 'ড়')
    .replace(/ঢ়/g, 'ঢ়')
    .replace(/[?,।!'"()[\]{}:;]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function runSmartSearch(
  items: Institution[],
  rawQuery: string,
  reviewsByInst: Record<string, Review[]>,
  sortBy: 'default' | 'fee_asc' | 'hourly_asc' | 'rating_desc'
): SmartSearchResult {
  const q = normalizeText(rawQuery);
  const getAvgRating = (id: string) => {
    const revs = reviewsByInst[id] || [];
    if (!revs.length) return 0;
    return revs.reduce((s, r) => s + r.rating, 0) / revs.length;
  };

  if (!q) {
    const sorted = [...items];
    if (sortBy === 'fee_asc') {
      sorted.sort((a, b) => (a.courseFee || 9999999) - (b.courseFee || 9999999));
    } else if (sortBy === 'hourly_asc') {
      sorted.sort((a, b) => (a.hourlyFee || 9999999) - (b.hourlyFee || 9999999));
    } else if (sortBy === 'rating_desc') {
      sorted.sort((a, b) => getAvgRating(b.id) - getAvgRating(a.id));
    } else {
      sorted.sort((a, b) => {
        if (Boolean(a.isFeatured) !== Boolean(b.isFeatured)) return a.isFeatured ? -1 : 1;
        return 0;
      });
    }
    return { results: sorted, intentHint: '', detectedSubjects: [] };
  }

  // Detect natural intents from user query
  const wantsLowFee = /(কম|সস্তা|স্বল্প|budget|cheap|low|affordable|খরচ কম|ফি কম|রেট কম)/.test(q);
  const wantsBest = /(ভালো|ভাল|সেরা|টপ|top|best|good|জনপ্রিয়)/.test(q);
  const wantsTutor = /(স্যার|শিক্ষক|টিউটর|ম্যাডাম|প্রাইভেট|sir|teacher|tutor|home)/.test(q);
  const wantsCoaching = /(কোচিং|coaching|ব্যাচ|batch)/.test(q);
  const wantsHourly = /(রেট|ঘণ্টা|ঘন্টা|hourly|per hour|মাসিক)/.test(q);

  const detectedSubjects: string[] = [];
  const expandedTerms = new Set<string>();
  for (const syn of SUBJECT_SYNONYMS) {
    if (syn.terms.some((t) => q.includes(normalizeText(t)))) {
      detectedSubjects.push(syn.canonical);
      syn.terms.forEach((t) => expandedTerms.add(normalizeText(t)));
    }
  }

  const rawTokens = q
    .split(' ')
    .filter((tok) => tok.length >= 2 && !STOP_WORDS.has(tok));
  rawTokens.forEach((t) => expandedTerms.add(t));

  const scored: { inst: Institution; score: number; avg: number }[] = [];

  for (const inst of items) {
    const haystack = normalizeText(
      [
        inst.name,
        inst.area,
        inst.address,
        inst.headTeacher,
        inst.studyType || '',
        inst.feeLabel || '',
        inst.hourlyNote || '',
        inst.description || '',
        ...(inst.subjects || []),
        ...(inst.specialties || []),
        ...(inst.facilities || []),
      ].join(' ')
    );
    const subjectsNorm = normalizeText(
      [...(inst.subjects || []), ...(inst.specialties || [])].join(' ')
    );
    const avg = getAvgRating(inst.id);

    let score = 0;

    // Direct phrase match
    if (haystack.includes(q)) {
      score += 40;
    }

    // Subject & specialty matches weighted heavily
    for (const term of expandedTerms) {
      if (subjectsNorm.includes(term)) {
        score += 22;
      } else if (normalizeText(inst.name).includes(term)) {
        score += 18;
      } else if (normalizeText(inst.area).includes(term) || normalizeText(inst.address).includes(term)) {
        score += 16;
      } else if (normalizeText(inst.headTeacher).includes(term)) {
        score += 16;
      } else if (haystack.includes(term)) {
        score += 8;
      }
    }

    // Intent boosts
    if (wantsTutor && (inst.category === 'tutor' || inst.listingType === 'tutor' || (inst.hourlyFee && inst.hourlyFee > 0))) {
      score += 25;
    }
    if (wantsCoaching && inst.category === 'coaching') {
      score += 18;
    }

    // Pure intent queries (e.g. "কোথায় পড়লে খরচ কম?" or "কোন স্যারের রেট কম?")
    const isIntentOnly = expandedTerms.size === 0 && (wantsLowFee || wantsBest || wantsTutor || wantsCoaching || wantsHourly);
    if (isIntentOnly) {
      if (wantsTutor && !(inst.category === 'tutor' || inst.listingType === 'tutor' || (inst.hourlyFee && inst.hourlyFee > 0))) {
        continue;
      }
      if (wantsCoaching && inst.category !== 'coaching') {
        continue;
      }
      score += 10;
    }

    if (score === 0) continue;

    // Quality / value tie-breakers
    if (wantsBest) {
      score += avg * 6;
    } else {
      score += avg * 2;
    }
    if (inst.isFeatured) score += 3;

    if (wantsLowFee) {
      const effectiveFee = wantsTutor || wantsHourly
        ? inst.hourlyFee && inst.hourlyFee > 0
          ? inst.hourlyFee
          : (inst.courseFee || 99999) / 12
        : inst.courseFee && inst.courseFee > 0
        ? inst.courseFee
        : 99999;
      if (effectiveFee > 0 && effectiveFee < 99999) {
        score += Math.max(0, 20 - effectiveFee / 500);
      }
    }

    scored.push({ inst, score, avg });
  }

  // Sort respecting explicit sort dropdown or detected intent
  scored.sort((a, b) => {
    if (sortBy === 'fee_asc') {
      return (a.inst.courseFee || 9999999) - (b.inst.courseFee || 9999999);
    }
    if (sortBy === 'hourly_asc') {
      return (a.inst.hourlyFee || 9999999) - (b.inst.hourlyFee || 9999999);
    }
    if (sortBy === 'rating_desc') {
      return b.avg - a.avg || b.score - a.score;
    }
    if (wantsLowFee && detectedSubjects.length === 0) {
      const feeA = wantsTutor || wantsHourly
        ? a.inst.hourlyFee || a.inst.courseFee || 9999999
        : a.inst.courseFee || 9999999;
      const feeB = wantsTutor || wantsHourly
        ? b.inst.hourlyFee || b.inst.courseFee || 9999999
        : b.inst.courseFee || 9999999;
      return feeA - feeB;
    }
    if (wantsLowFee) {
      const subDiff = Math.floor(b.score / 20) - Math.floor(a.score / 20);
      if (subDiff !== 0) return subDiff;
      return (a.inst.courseFee || 9999999) - (b.inst.courseFee || 9999999);
    }
    return b.score - a.score;
  });

  // Build concise plain-language intent explanation
  const hints: string[] = [];
  if (detectedSubjects.length > 0) hints.push(`“${detectedSubjects.join(', ')}”`);
  if (wantsTutor) hints.push('শিক্ষক / স্যার');
  if (wantsLowFee) hints.push('কম খরচ/রেট আগে');
  else if (wantsBest) hints.push('সর্বোচ্চ রেটিং আগে');

  const intentHint =
    hints.length > 0 ? `স্মার্ট সার্চ: ${hints.join(' · ')} অনুযায়ী সাজানো হয়েছে` : '';

  return {
    results: scored.map((s) => s.inst),
    intentHint,
    detectedSubjects,
  };
}
