export interface DailyQuizQuestion {
  id: string;
  classLevel: string;
  subject: string;
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
}

export interface QuizAttemptRecord {
  id: string;
  dateKey: string;
  score: number;
  total: number;
  accuracy: number;
  completedAtIso: string;
  subjectStats: Record<string, { correct: number; total: number }>;
  questionIds?: string[];
}

export interface SavedQuizQuestion {
  questionId: string;
  classLevel: string;
  subject: string;
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
  savedAtIso: string;
}

export interface LearningProgressState {
  totalAttempts: number;
  totalScore: number;
  totalQuestions: number;
  streakDays: number;
  lastQuizDateKey: string;
  attempts: QuizAttemptRecord[];
  savedQuestions: SavedQuizQuestion[];
}

export interface QuizSeenLogEntry {
  ts: number;
  dateKey: string;
}

export type QuizSeenLog = Record<string, QuizSeenLogEntry>;

export const EMPTY_LEARNING_PROGRESS: LearningProgressState = {
  totalAttempts: 0,
  totalScore: 0,
  totalQuestions: 0,
  streakDays: 0,
  lastQuizDateKey: '',
  attempts: [],
  savedQuestions: [],
};

export const LEARNING_PROGRESS_STORAGE_KEY = 'reh_learning_progress_v1';
export const QUIZ_SEEN_LOG_STORAGE_KEY = 'reh_quiz_seen_log_v1';
export const ADMIN_UNIQUE_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const SEEN_LOG_RETENTION_MS = 8 * 24 * 60 * 60 * 1000;

/** Returns YYYY-MM-DD in Asia/Dhaka timezone so day boundaries match Bangladesh time. */
export function getTodayDhakaKey(date: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Dhaka',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const y = parts.find((p) => p.type === 'year')?.value || '2026';
    const m = parts.find((p) => p.type === 'month')?.value || '01';
    const d = parts.find((p) => p.type === 'day')?.value || '01';
    return `${y}-${m}-${d}`;
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function getPreviousDateKey(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return '';
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() - 1);
  return dt.toISOString().slice(0, 10);
}

/** Converts English digits to Bengali digits for procedural MCQ generation. */
function bnDigits(value: string | number): string {
  const map: Record<string, string> = {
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
  return String(value).replace(/\d/g, (d) => map[d] || d);
}

/** Deterministic PRNG (Mulberry32) seeded from string. */
function seededRandom(seedStr: string): () => number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let a = h >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleInPlace<T>(arr: T[], rng: () => number): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export const NCTB_DAILY_QUIZ_BANK: DailyQuizQuestion[] = [
  // ===================== বাংলা (৩৬টি) =====================
  {
    id: 'bn-1',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'বাংলা',
    question: 'বাংলা ভাষায় মোট স্বরবর্ণ কয়টি?',
    options: ['৯টি', '১০টি', '১১টি', '১২টি'],
    correctIndex: 2,
    explanation: 'আধুনিক প্রমিত বাংলা বর্ণমালায় ১১টি স্বরবর্ণ রয়েছে।',
  },
  {
    id: 'bn-2',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'বাংলা',
    question: 'উভয় পদের অর্থ প্রাধান্য পায় কোন সমাসে?',
    options: ['তৎপুরুষ', 'দ্বন্দ্ব', 'কর্মধারয়', 'বহুব্রীহি'],
    correctIndex: 1,
    explanation: 'দ্বন্দ্ব সমাসে পূর্বপদ ও পরপদ উভয়ের অর্থই সমান প্রাধান্য পায়; যেমন—মা-বাবা।',
  },
  {
    id: 'bn-3',
    classLevel: '৬ষ্ঠ–৮ম শ্রেণি',
    subject: 'বাংলা',
    question: '“বিদ্যালয়” শব্দের সঠিক সন্ধি-বিচ্ছেদ কোনটি?',
    options: ['বিদ্যা + আলয়', 'বিদ্য + আলয়', 'বিদ্যা + লয়', 'বিদ্য + লয়'],
    correctIndex: 0,
    explanation: 'আ + আ = আ স্বরসন্ধির নিয়মে বিদ্যা + আলয় = বিদ্যালয়।',
  },
  {
    id: 'bn-4',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'বাংলা',
    question: 'সাধু ও চলিত রীতির পার্থক্য প্রধানত কোন পদে দেখা যায়?',
    options: ['বিশেষ্য ও বিশেষণ', 'ক্রিয়া ও সর্বনাম', 'অব্যয় ও বিশেষণ', 'বিশেষ্য ও অব্যয়'],
    correctIndex: 1,
    explanation: 'সাধু ও চলিত রীতির প্রধান পার্থক্য ক্রিয়াপদ ও সর্বনামপদের গঠনে।',
  },
  {
    id: 'bn-5',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'বাংলা',
    question: 'বাংলা সাহিত্যের প্রাচীনতম নিদর্শন কোনটি?',
    options: ['শ্রীকৃষ্ণকীর্তন', 'চর্যাপদ', 'মঙ্গলকাব্য', 'বৈষ্ণব পদাবলি'],
    correctIndex: 1,
    explanation: 'চর্যাপদ বাংলা ভাষা ও সাহিত্যের আদি নিদর্শন।',
  },
  {
    id: 'bn-6',
    classLevel: '৬ষ্ঠ–৮ম শ্রেণি',
    subject: 'বাংলা',
    question: '“অম্বর” শব্দের অর্থ কী?',
    options: ['পৃথিবী', 'আকাশ', 'সাগর', 'পর্বত'],
    correctIndex: 1,
    explanation: 'অম্বর অর্থ আকাশ বা গগন।',
  },
  {
    id: 'bn-7',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'বাংলা',
    question: 'বাংলা ব্যাকরণের প্রধান আলোচ্য বিষয় কয়টি?',
    options: ['৩টি', '৪টি', '৫টি', '৬টি'],
    correctIndex: 1,
    explanation: 'ধ্বনিতত্ত্ব, রূপতত্ত্ব, বাক্যতত্ত্ব ও অর্থতত্ত্ব—এই ৪টি।',
  },
  {
    id: 'bn-8',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'বাংলা',
    question: 'নিচের কোনটি শুদ্ধ বানান?',
    options: ['মুমুর্ষু', 'মুমূর্ষু', 'মুমূর্ষ', 'মুমুর্ষ'],
    correctIndex: 1,
    explanation: 'শুদ্ধ বানান “মুমূর্ষু” (উ + ঊ + উ কারের ক্রম)।',
  },
  {
    id: 'bn-9',
    classLevel: '৬ষ্ঠ–৮ম শ্রেণি',
    subject: 'বাংলা',
    question: '“চোখে ধুলো দেওয়া” বাগধারার অর্থ কী?',
    options: ['ধুলো পরিষ্কার করা', 'প্রতারণা করা', 'অসুস্থ হওয়া', 'অবাক হওয়া'],
    correctIndex: 1,
    explanation: '“চোখে ধুলো দেওয়া” মানে ফাঁকি বা প্রতারণা করা।',
  },
  {
    id: 'bn-10',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'বাংলা',
    question: 'বাংলা ভাষায় ব্যঞ্জনবর্ণের সংখ্যা কয়টি?',
    options: ['৩৭টি', '৩৮টি', '৩৯টি', '৪০টি'],
    correctIndex: 2,
    explanation: 'বাংলা বর্ণমালায় ১১টি স্বরবর্ণ ও ৩৯টি ব্যঞ্জনবর্ণ (মোট ৫০টি বর্ণ)।',
  },
  {
    id: 'bn-11',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'বাংলা',
    question: '“অমাবস্যা” শব্দের বিপরীতার্থক শব্দ কোনটি?',
    options: ['পূর্ণিমা', 'প্রতিপদ', 'সংক্রান্তি', 'দ্বাদশী'],
    correctIndex: 0,
    explanation: 'অমাবস্যার বিপরীত শব্দ পূর্ণিমা।',
  },
  {
    id: 'bn-12',
    classLevel: '৬ষ্ঠ–৮ম শ্রেণি',
    subject: 'বাংলা',
    question: 'বাংলাদেশের জাতীয় কবি কে?',
    options: ['রবীন্দ্রনাথ ঠাকুর', 'কাজী নজরুল ইসলাম', 'জসীমউদ্দীন', 'জীবনানন্দ দাশ'],
    correctIndex: 1,
    explanation: 'বিদ্রোহী কবি কাজী নজরুল ইসলাম বাংলাদেশের জাতীয় কবি।',
  },
  {
    id: 'bn-13',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'বাংলা',
    question: 'বাংলা বর্ণমালায় মোট বর্ণের সংখ্যা কয়টি?',
    options: ['৪৮টি', '৪৯টি', '৫০টি', '৫২টি'],
    correctIndex: 2,
    explanation: '১১টি স্বরবর্ণ এবং ৩৯টি ব্যঞ্জনবর্ণ মিলে মোট ৫০টি বর্ণ।',
  },
  {
    id: 'bn-14',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'বাংলা',
    question: 'বাংলা বর্ণমালায় মাত্রাহীন বর্ণ কয়টি?',
    options: ['৮টি', '৯টি', '১০টি', '১১টি'],
    correctIndex: 2,
    explanation: 'মাত্রাহীন স্বরবর্ণ ৪টি (এ, ঐ, ও, ঔ) এবং ব্যঞ্জনবর্ণ ৬টি (ঙ, ঞ, ৎ, ং, ঃ, ঁ)—মোট ১০টি।',
  },
  {
    id: 'bn-15',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'বাংলা',
    question: '“সূর্যোদয়” শব্দের সঠিক সন্ধি-বিচ্ছেদ কোনটি?',
    options: ['সূর্য + উদয়', 'সূর্য + ওদয়', 'সূর্যা + উদয়', 'সূর্যো + দয়'],
    correctIndex: 0,
    explanation: 'অ + উ = ও সন্ধির নিয়মে সূর্য + উদয় = সূর্যোদয়।',
  },
  {
    id: 'bn-16',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'বাংলা',
    question: '“রবীন্দ্র” শব্দের সঠিক সন্ধি-বিচ্ছেদ কোনটি?',
    options: ['রবী + ইন্দ্র', 'রবি + ইন্দ্র', 'রবি + ঈন্দ্র', 'রবী + ঈন্দ্র'],
    correctIndex: 1,
    explanation: 'ই + ই = ঈ স্বরসন্ধির নিয়মে রবি + ইন্দ্র = রবীন্দ্র।',
  },
  {
    id: 'bn-17',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'বাংলা',
    question: '“গবেষণা” শব্দের সঠিক সন্ধি-বিচ্ছেদ কোনটি?',
    options: ['গো + এষণা', 'গব + এষণা', 'গবে + ষনা', 'গৌ + এষণা'],
    correctIndex: 0,
    explanation: 'ও + এ = অবে (অব্) নিয়মে গো + এষণা = গবেষণা।',
  },
  {
    id: 'bn-18',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'বাংলা',
    question: '“চৌরাস্তা” কোন সমাসের উদাহরণ?',
    options: ['দ্বন্দ্ব', 'দ্বিগু', 'তৎপুরুষ', 'বহুব্রীহি'],
    correctIndex: 1,
    explanation: 'চার রাস্তার সমাহার = চৌরাস্তা; সমাহার অর্থে সংখ্যাবাচক শব্দ আগে থাকলে দ্বিগু সমাস হয়।',
  },
  {
    id: 'bn-19',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'বাংলা',
    question: '“নীলাম্বর” (নীল অম্বর যার) কোন সমাস?',
    options: ['কর্মধারয়', 'দ্বন্দ্ব', 'বহুব্রীহি', 'অব্যয়ীভাব'],
    correctIndex: 2,
    explanation: 'অন্য অর্থ (কৃষ্ণ/আকাশ) প্রাধান্য পাওয়ায় এটি সমানাধিকরণ বহুব্রীহি সমাস।',
  },
  {
    id: 'bn-20',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'বাংলা',
    question: '“কাজলকালো” কোন সমাসের উদাহরণ?',
    options: ['উপমান কর্মধারয়', 'উপমিত কর্মধারয়', 'রূপক কর্মধারয়', 'দ্বন্দ্ব'],
    correctIndex: 0,
    explanation: 'কাজলের ন্যায় কালো—সাধারণ ধর্মের উল্লেখ থাকায় উপমান কর্মধারয়।',
  },
  {
    id: 'bn-21',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'বাংলা',
    question: '“মেঘনাদবধ কাব্য” কার রচনা?',
    options: ['রবীন্দ্রনাথ ঠাকুর', 'মাইকেল মধুসূদন দত্ত', 'বঙ্কিমচন্দ্র চট্টোপাধ্যায়', 'ঈশ্বরচন্দ্র বিদ্যাসাগর'],
    correctIndex: 1,
    explanation: 'অমিত্রাক্ষর ছন্দে রচিত “মেঘনাদবধ কাব্য” মাইকেল মধুসূদন দত্তের মহাকাব্য।',
  },
  {
    id: 'bn-22',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'বাংলা',
    question: 'বাংলা গদ্যের জনক কাকে বলা হয়?',
    options: ['রামমোহন রায়', 'ঈশ্বরচন্দ্র বিদ্যাসাগর', 'বঙ্কিমচন্দ্র চট্টোপাধ্যায়', 'মীর মশাররফ হোসেন'],
    correctIndex: 1,
    explanation: 'বাংলা গদ্যে বিরামচিহ্নের সুশৃঙ্খল ব্যবহার ও শৈলী গঠনের জন্য ঈশ্বরচন্দ্র বিদ্যাসাগরকে গদ্যের জনক বলা হয়।',
  },
  {
    id: 'bn-23',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'বাংলা',
    question: '“বিষাদ-সিন্ধু” উপন্যাসের রচয়িতা কে?',
    options: ['কাজী নজরুল ইসলাম', 'মীর মশাররফ হোসেন', 'সৈয়দ ওয়ালীউল্লাহ', 'শওকত ওসমান'],
    correctIndex: 1,
    explanation: '“বিষাদ-সিন্ধু” মীর মশাররফ হোসেনের কালজয়ী রচনা।',
  },
  {
    id: 'bn-24',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'বাংলা',
    question: '“লালসালু” উপন্যাসের লেখক কে?',
    options: ['আখতারুজ্জামান ইলিয়াস', 'সৈয়দ ওয়ালীউল্লাহ', 'শহীদুল্লা কায়সার', 'জহির রায়হান'],
    correctIndex: 1,
    explanation: 'বাংলাদেশের অন্যতম শ্রেষ্ঠ উপন্যাস “লালসালু” সৈয়দ ওয়ালীউল্লাহর রচনা।',
  },
  {
    id: 'bn-25',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'বাংলা',
    question: '“পল্লীকবি” নামে পরিচিত কে?',
    options: ['জসীমউদ্দীন', 'ফররুখ আহমদ', 'আহসান হাবীব', 'সুকান্ত ভট্টাচার্য'],
    correctIndex: 0,
    explanation: 'গ্রামবাংলার মানুষের জীবনকথা কাব্যে তুলে ধরায় জসীমউদ্দীনকে পল্লীকবি বলা হয়।',
  },
  {
    id: 'bn-26',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'বাংলা',
    question: 'রবীন্দ্রনাথ ঠাকুর কোন কাব্যগ্রন্থের জন্য নোবেল পুরস্কার পান?',
    options: ['সোনার তরী', 'গীতাঞ্জলি', 'বলাকা', 'মানসী'],
    correctIndex: 1,
    explanation: '১৯১৩ সালে ইংরেজি “Song Offerings (গীতাঞ্জলি)”-এর জন্য তিনি নোবেল পুরস্কার লাভ করেন।',
  },
  {
    id: 'bn-27',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'বাংলা',
    question: '“অগ্নি” শব্দের সমার্থক শব্দ নয় কোনটি?',
    options: ['অনল', 'পাবক', 'বহ্নি', 'সলিল'],
    correctIndex: 3,
    explanation: 'সলিল অর্থ পানি; অনল, পাবক ও বহ্নি অর্থ আগুন।',
  },
  {
    id: 'bn-28',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'বাংলা',
    question: '“আকাশ” শব্দের সমার্থক শব্দ কোনটি?',
    options: ['ধরণী', 'ব্যোম', 'বারিধি', 'কানন'],
    correctIndex: 1,
    explanation: 'ব্যোম অর্থ আকাশ; ধরণী অর্থ পৃথিবী, বারিধি অর্থ সাগর ও কানন অর্থ বন।',
  },
  {
    id: 'bn-29',
    classLevel: '৬ষ্ঠ–৮ম শ্রেণি',
    subject: 'বাংলা',
    question: '“উন্নতি” শব্দের বিপরীতার্থক শব্দ কোনটি?',
    options: ['অবনতি', 'প্রগতি', 'সমৃদ্ধি', 'বিকাশ'],
    correctIndex: 0,
    explanation: 'উন্নতির বিপরীত শব্দ অবনতি।',
  },
  {
    id: 'bn-30',
    classLevel: '৬ষ্ঠ–৮ম শ্রেণি',
    subject: 'বাংলা',
    question: '“নীরব” শব্দের বিপরীত শব্দ কোনটি?',
    options: ['শান্ত', 'সরব', 'স্তব্ধ', 'গম্ভীর'],
    correctIndex: 1,
    explanation: 'নীরব অর্থ চুপচাপ; এর বিপরীত শব্দ সরব (শব্দমুখর)।',
  },
  {
    id: 'bn-31',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'বাংলা',
    question: '“অর্ধচন্দ্র” বাগধারার অর্থ কী?',
    options: ['সৌন্দর্য', 'গলাধাক্কা দেওয়া', 'রাতের আলো', 'আনন্দ'],
    correctIndex: 1,
    explanation: 'বাগধারা হিসেবে “অর্ধচন্দ্র” অর্থ গলাধাক্কা দেওয়া বা তাড়িয়ে দেওয়া।',
  },
  {
    id: 'bn-32',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'বাংলা',
    question: '“ডুমুরের ফুল” বাগধারার অর্থ কী?',
    options: ['অতি সহজলভ্য', 'অদৃশ্য বস্তু', 'সুন্দর দৃশ্য', 'মিথ্যা কথা'],
    correctIndex: 1,
    explanation: '“ডুমুরের ফুল” অর্থ অদৃশ্য বা দুর্লভ বস্তু।',
  },
  {
    id: 'bn-33',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'বাংলা',
    question: '“অহংকার পতনের মূল”—এখানে “পতনের” কোন কারকে কোন বিভক্তি?',
    options: ['করণে ষষ্ঠী', 'অপাদানে ষষ্ঠী', 'কর্মকারকে ষষ্ঠী', 'সম্বন্ধ পদ'],
    correctIndex: 3,
    explanation: 'বিশেষ্যের সাথে “এর” যুক্ত হয়ে পরপদের সঙ্গে সম্পর্ক বোঝানোয় এটি সম্বন্ধ পদ (ষষ্ঠী বিভক্তি)।',
  },
  {
    id: 'bn-34',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'বাংলা',
    question: '“পাগলে কিনা বলে”—“পাগলে” কোন কারকে কোন বিভক্তি?',
    options: ['কর্তায় ৭মী', 'কর্মে ৭মী', 'করণে ৭মী', 'অধিকরণে ৭মী'],
    correctIndex: 0,
    explanation: 'বাক্যের কর্তা “পাগলে” ও শেষে “এ” বিভক্তি থাকায় কর্তৃকারকে ৭মী বিভক্তি।',
  },
  {
    id: 'bn-35',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'বাংলা',
    question: '“হাত” কোন ধরনের শব্দ?',
    options: ['তৎসম', 'তদ্ভব', 'দেশি', 'বিদেশি'],
    correctIndex: 1,
    explanation: 'হস্ত (সংস্কৃত) → হথ (প্রাকৃত) → হাত (তদ্ভব)।',
  },
  {
    id: 'bn-36',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'বাংলা',
    question: '“কুল” ও “কূল” শব্দের অর্থ যথাক্রমে কী?',
    options: ['বংশ ও তীর', 'তীর ও বংশ', 'ফল ও পাতা', 'পুকুর ও নদী'],
    correctIndex: 0,
    explanation: 'হ্রস্ব উ-কারে “কুল” অর্থ বংশ বা ফল, আর দীর্ঘ ঊ-কারে “কূল” অর্থ নদীতীর বা কিনারা।',
  },

  // ===================== ইংরেজি (৩২টি) =====================
  {
    id: 'en-1',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'ইংরেজি',
    question: '“চিরন্তন সত্য” (Universal Truth) বুঝাতে কোন Tense ব্যবহৃত হয়?',
    options: ['Present Indefinite', 'Present Continuous', 'Past Indefinite', 'Future Indefinite'],
    correctIndex: 0,
    explanation: 'যেমন—The sun rises in the east (Present Indefinite Tense)।',
  },
  {
    id: 'en-2',
    classLevel: '৬ষ্ঠ–৮ম শ্রেণি',
    subject: 'ইংরেজি',
    question: 'Choose the correct article: He is ___ honest man.',
    options: ['a', 'an', 'the', 'no article'],
    correctIndex: 1,
    explanation: '“honest” শব্দে “h” অনুচ্চারিত হওয়ায় vowel sound আসে, তাই “an” হবে।',
  },
  {
    id: 'en-3',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'ইংরেজি',
    question: 'What is the synonym of “Rapid”?',
    options: ['Slow', 'Fast', 'Weak', 'Silent'],
    correctIndex: 1,
    explanation: 'Rapid অর্থ দ্রুত; তাই এর সমার্থক শব্দ Fast।',
  },
  {
    id: 'en-4',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'ইংরেজি',
    question: 'Fill in the blank: Neither Rina nor her friends ___ present.',
    options: ['is', 'was', 'were', 'has'],
    correctIndex: 2,
    explanation: 'Neither…nor যুক্ত বাক্যে নিকটবর্তী subject (her friends—plural) অনুযায়ী verb plural হয়।',
  },
  {
    id: 'en-5',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'ইংরেজি',
    question: 'Which one is the passive form of “They play football”?',
    options: ['Football was played by them.', 'Football is played by them.', 'Football is playing by them.', 'Football has been played.'],
    correctIndex: 1,
    explanation: 'Present Indefinite active → object + am/is/are + V3 + by + subject।',
  },
  {
    id: 'en-6',
    classLevel: '৬ষ্ঠ–৮ম শ্রেণি',
    subject: 'ইংরেজি',
    question: 'The plural form of “Child” is—',
    options: ['Childs', 'Childes', 'Children', 'Childrens'],
    correctIndex: 2,
    explanation: 'Child-এর irregular plural রূপ হলো Children।',
  },
  {
    id: 'en-7',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'ইংরেজি',
    question: '“Look forward to” এর পরে verb-এর কোন রূপ বসে?',
    options: ['Base form', 'Past form', 'Verb + ing', 'Past participle'],
    correctIndex: 2,
    explanation: 'Look forward to, with a view to ইত্যাদির পরে gerund (verb+ing) বসে।',
  },
  {
    id: 'en-8',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'ইংরেজি',
    question: 'Antonym of “Generous” is—',
    options: ['Kind', 'Selfish', 'Brave', 'Polite'],
    correctIndex: 1,
    explanation: 'Generous (উদার)-এর বিপরীত শব্দ Selfish (স্বার্থপর)।',
  },
  {
    id: 'en-9',
    classLevel: '৬ষ্ঠ–৮ম শ্রেণি',
    subject: 'ইংরেজি',
    question: 'Choose the correct article: She reads in ___ university.',
    options: ['a', 'an', 'the', 'no article'],
    correctIndex: 0,
    explanation: '“university” শব্দের উচ্চারণ “ইউ” (consonant sound) দিয়ে শুরু হওয়ায় “a” বসে।',
  },
  {
    id: 'en-10',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'ইংরেজি',
    question: 'Fill in the blank: He died ___ malaria.',
    options: ['from', 'of', 'by', 'for'],
    correctIndex: 1,
    explanation: 'কোনো রোগে মারা গেলে “die of” ব্যবহৃত হয়।',
  },
  {
    id: 'en-11',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'ইংরেজি',
    question: 'Fill in the blank: I am fond ___ music.',
    options: ['in', 'to', 'of', 'with'],
    correctIndex: 2,
    explanation: '“fond of” অর্থ অনুরাগী বা পছন্দ করা।',
  },
  {
    id: 'en-12',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'ইংরেজি',
    question: 'He has been living in Rajshahi ___ 2018.',
    options: ['for', 'since', 'from', 'by'],
    correctIndex: 1,
    explanation: 'নির্দিষ্ট শুরু সময় (point of time) বোঝাতে “since” বসে।',
  },
  {
    id: 'en-13',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'ইংরেজি',
    question: 'Choose the correct sentence: It is high time we ___ home.',
    options: ['go', 'went', 'gone', 'will go'],
    correctIndex: 1,
    explanation: '“It is high time + subject” এর পরে past indefinite (V2) বসে।',
  },
  {
    id: 'en-14',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'ইংরেজি',
    question: 'Identify the adjective in: “Honesty is the best policy.”',
    options: ['Honesty', 'is', 'best', 'policy'],
    correctIndex: 2,
    explanation: '“best” (good-এর superlative) এখানে noun “policy”-কে বিশেষিত করছে।',
  },
  {
    id: 'en-15',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'ইংরেজি',
    question: 'Synonym of “Benevolent” is—',
    options: ['Cruel', 'Kind', 'Lazy', 'Proud'],
    correctIndex: 1,
    explanation: 'Benevolent অর্থ দয়ালু বা পরোপকারী; সমার্থক শব্দ Kind।',
  },
  {
    id: 'en-16',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'ইংরেজি',
    question: 'Antonym of “Ancient” is—',
    options: ['Old', 'Modern', 'Historic', 'Past'],
    correctIndex: 1,
    explanation: 'Ancient (প্রাচীন)-এর বিপরীত শব্দ Modern (আধুনিক)।',
  },
  {
    id: 'en-17',
    classLevel: '৬ষ্ঠ–৮ম শ্রেণি',
    subject: 'ইংরেজি',
    question: 'What is the plural form of “Mouse”?',
    options: ['Mouses', 'Mice', 'Mices', 'Mouse'],
    correctIndex: 1,
    explanation: '“Mouse” (ইঁদুর)-এর irregular plural হলো “Mice”।',
  },
  {
    id: 'en-18',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'ইংরেজি',
    question: 'The past participle form of “Write” is—',
    options: ['Wrote', 'Written', 'Writing', 'Writed'],
    correctIndex: 1,
    explanation: 'Write (V1) → Wrote (V2) → Written (V3)।',
  },
  {
    id: 'en-19',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'ইংরেজি',
    question: 'Which preposition follows “Senior”?',
    options: ['than', 'to', 'from', 'with'],
    correctIndex: 1,
    explanation: 'senior, junior, superior, inferior-এর পর “than” নয়, “to” বসে।',
  },
  {
    id: 'en-20',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'ইংরেজি',
    question: '“Once in a blue moon” means—',
    options: ['Every day', 'Very rarely', 'At midnight', 'Always'],
    correctIndex: 1,
    explanation: 'এই idiom-টির অর্থ কদাচিৎ বা খুব কমই।',
  },
  {
    id: 'en-21',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'ইংরেজি',
    question: '“A piece of cake” means—',
    options: ['Something very easy', 'A sweet dish', 'A hard task', 'A secret'],
    correctIndex: 0,
    explanation: '“A piece of cake” মানে খুব সহজ কাজ।',
  },
  {
    id: 'en-22',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'ইংরেজি',
    question: 'Choose the correct spelling (meaning lodging/stay):',
    options: ['Acomodation', 'Accommodation', 'Acommodation', 'Accomodation'],
    correctIndex: 1,
    explanation: 'শুদ্ধ বানানে দুটি “c” এবং দুটি “m” থাকে: Accommodation।',
  },
  {
    id: 'en-23',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'ইংরেজি',
    question: 'Choose the correct spelling (meaning to accept/get):',
    options: ['Recieve', 'Receive', 'Receve', 'Recive'],
    correctIndex: 1,
    explanation: '“i before e except after c” নিয়মে সঠিক বানান Receive।',
  },
  {
    id: 'en-24',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'ইংরেজি',
    question: 'Tag question: Let us go for a walk, ___?',
    options: ['will we', 'shall we', 'do we', 'are we'],
    correctIndex: 1,
    explanation: '“Let us / Let’s” দিয়ে শুরু বাক্যের tag question হয় “shall we?”।',
  },
  {
    id: 'en-25',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'ইংরেজি',
    question: 'Slow and steady ___ the race.',
    options: ['win', 'wins', 'winning', 'won'],
    correctIndex: 1,
    explanation: 'একই ধারণা বোঝালে subject singular হয়, তাই verb “wins” বসে।',
  },
  {
    id: 'en-26',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'ইংরেজি',
    question: 'If I ___ a bird, I would fly in the sky.',
    options: ['am', 'was', 'were', 'had'],
    correctIndex: 2,
    explanation: 'অবাস্তব কল্পনা (unreal conditional) বোঝাতে সব subject-এর সাথে “were” বসে।',
  },
  {
    id: 'en-27',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'ইংরেজি',
    question: 'Noun form of “Decide” is—',
    options: ['Decisive', 'Decision', 'Decided', 'Deciding'],
    correctIndex: 1,
    explanation: 'Decide (verb) এর noun রূপ হলো Decision।',
  },
  {
    id: 'en-28',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'ইংরেজি',
    question: 'Adverb form of “Slow” is—',
    options: ['Slowness', 'Slower', 'Slowly', 'Slowed'],
    correctIndex: 2,
    explanation: 'সাধারণত adjective-এর সাথে -ly যোগ করে adverb গঠন করা হয় (Slow → Slowly)।',
  },
  {
    id: 'en-29',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'ইংরেজি',
    question: 'Who wrote the tragedy “Hamlet”?',
    options: ['John Milton', 'William Shakespeare', 'Charles Dickens', 'William Wordsworth'],
    correctIndex: 1,
    explanation: 'বিখ্যাত নাটক “Hamlet” উইলিয়াম শেক্সপিয়রের রচনা।',
  },
  {
    id: 'en-30',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'ইংরেজি',
    question: '“Prevention is better than ___.”',
    options: ['medicine', 'cure', 'treatment', 'health'],
    correctIndex: 1,
    explanation: 'প্রচলিত প্রবাদ: Prevention is better than cure (প্রতিকারের চেয়ে প্রতিরোধ উত্তম)।',
  },
  {
    id: 'en-31',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'ইংরেজি',
    question: 'The passive form of “Open the door” is—',
    options: ['The door is opened.', 'Let the door be opened.', 'Door should open.', 'Let open the door.'],
    correctIndex: 1,
    explanation: 'Imperative বাক্যের passive গঠন: Let + object + be + V3।',
  },
  {
    id: 'en-32',
    classLevel: '৬ষ্ঠ–৮ম শ্রেণি',
    subject: 'ইংরেজি',
    question: 'She is good ___ mathematics.',
    options: ['in', 'at', 'on', 'for'],
    correctIndex: 1,
    explanation: 'কোনো বিষয়ে দক্ষ বোঝাতে “good at” ব্যবহৃত হয়।',
  },

  // ===================== গণিত (৩২টি) =====================
  {
    id: 'mt-1',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'গণিত',
    question: 'sin²θ + cos²θ এর মান কত?',
    options: ['০', '১', '২', '−১'],
    correctIndex: 1,
    explanation: 'মৌলিক ত্রিকোণমিতিক অভেদ sin²θ + cos²θ = 1।',
  },
  {
    id: 'mt-2',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'গণিত',
    question: 'tan 45° এর মান কত?',
    options: ['০', '১/২', '১', '√৩'],
    correctIndex: 2,
    explanation: 'sin 45° ও cos 45° সমান হওয়ায় tan 45° = 1।',
  },
  {
    id: 'mt-3',
    classLevel: '৬ষ্ঠ–৮ম শ্রেণি',
    subject: 'গণিত',
    question: 'নিচের কোনটি মৌলিক সংখ্যা?',
    options: ['৯', '১৫', '১৭', '২১'],
    correctIndex: 2,
    explanation: '১৭ কেবল ১ এবং ১৭ দ্বারা বিভাজ্য; অন্যগুলো যৌগিক।',
  },
  {
    id: 'mt-4',
    classLevel: '৬ষ্ঠ–৮ম শ্রেণি',
    subject: 'গণিত',
    question: 'সমকোণী ত্রিভুজের বৃহত্তম বাহুকে কী বলে?',
    options: ['লম্ব', 'ভূমি', 'অতিভুজ', 'কর্ণ'],
    correctIndex: 2,
    explanation: 'সমকোণের বিপরীত বাহুই অতিভুজ, যা ত্রিভুজের বৃহত্তম বাহু।',
  },
  {
    id: 'mt-5',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'গণিত',
    question: 'π কোন ধরনের সংখ্যা?',
    options: ['স্বাভাবিক', 'মূলদ', 'অমূলদ', 'পূর্ণসংখ্যা'],
    correctIndex: 2,
    explanation: 'π অসীম অনাবৃত দশমিক হওয়ায় এটি অমূলদ সংখ্যা।',
  },
  {
    id: 'mt-6',
    classLevel: '৬ষ্ঠ–৮ম শ্রেণি',
    subject: 'গণিত',
    question: 'একটি বৃত্তের কেন্দ্রে উৎপন্ন মোট কোণ কত ডিগ্রি?',
    options: ['৯০°', '১৮০°', '২৭০°', '৩৬০°'],
    correctIndex: 3,
    explanation: 'একটি পূর্ণ বৃত্তাকার কোণের পরিমাণ ৩৬০°।',
  },
  {
    id: 'mt-7',
    classLevel: '৬ষ্ঠ–৮ম শ্রেণি',
    subject: 'গণিত',
    question: 'একটি ত্রিভুজের তিনটি কোণের সমষ্টি কত?',
    options: ['৯০°', '১৮০°', '২৭০°', '৩৬০°'],
    correctIndex: 1,
    explanation: 'যেকোনো ইউক্লিডীয় ত্রিভুজের তিন কোণের সমষ্টি সর্বদা ১৮০°।',
  },
  {
    id: 'mt-8',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'গণিত',
    question: 'log₁₀(100) এর মান কত?',
    options: ['১', '২', '১০', '১০০'],
    correctIndex: 1,
    explanation: '10² = 100 হওয়ায় log₁₀(100) = 2।',
  },
  {
    id: 'mt-9',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'গণিত',
    question: 'd/dx (x³) সমান কত?',
    options: ['x²', '3x', '3x²', '2x³'],
    correctIndex: 2,
    explanation: 'd/dx (xⁿ) = n·xⁿ⁻¹ সূত্রানুযায়ী 3x²।',
  },
  {
    id: 'mt-10',
    classLevel: '৬ষ্ঠ–৮ম শ্রেণি',
    subject: 'গণিত',
    question: '√১৬ + √৯ এর মান কত?',
    options: ['৫', '৭', '১২', '২৫'],
    correctIndex: 1,
    explanation: '√১৬ = ৪ এবং √৯ = ৩; অতএব ৪ + ৩ = ৭।',
  },
  {
    id: 'mt-11',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'গণিত',
    question: 'sin 30° এর মান কত?',
    options: ['০', '১/২', '√৩/২', '১'],
    correctIndex: 1,
    explanation: 'ত্রিকোণমিতিক মান সারণি অনুযায়ী sin 30° = 1/2।',
  },
  {
    id: 'mt-12',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'গণিত',
    question: 'cos 60° এর মান কত?',
    options: ['০', '১/২', '১/√২', '√৩/২'],
    correctIndex: 1,
    explanation: 'cos 60° = sin 30° = 1/2।',
  },
  {
    id: 'mt-13',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'গণিত',
    question: 'sec²θ − tan²θ এর মান কত?',
    options: ['০', '১', '−১', '২'],
    correctIndex: 1,
    explanation: '1 + tan²θ = sec²θ অভেদ থেকে sec²θ − tan²θ = 1।',
  },
  {
    id: 'mt-14',
    classLevel: '৬ষ্ঠ–৮ম শ্রেণি',
    subject: 'গণিত',
    question: 'চতুর্ভুজের চারটি কোণের সমষ্টি কত ডিগ্রি?',
    options: ['১৮০°', '২৭০°', '৩৬০°', '৫৪০°'],
    correctIndex: 2,
    explanation: 'যেকোনো চতুর্ভুজকে ২টি ত্রিভুজে ভাগ করা যায়, তাই মোট কোণ ২×১৮০° = ৩৬০°।',
  },
  {
    id: 'mt-15',
    classLevel: '৬ষ্ঠ–৮ম শ্রেণি',
    subject: 'গণিত',
    question: 'সবচেয়ে ছোট মৌলিক সংখ্যা কোনটি?',
    options: ['০', '১', '২', '৩'],
    correctIndex: 2,
    explanation: '২ হলো একমাত্র জোড় মৌলিক সংখ্যা এবং সবচেয়ে ছোট মৌলিক সংখ্যা।',
  },
  {
    id: 'mt-16',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'গণিত',
    question: 'a⁰ (যেখানে a ≠ 0) এর মান কত?',
    options: ['০', '১', 'a', 'অসংজ্ঞায়িত'],
    correctIndex: 1,
    explanation: 'সূচকের নিয়ম অনুযায়ী যেকোনো অশূন্য সংখ্যার ঘাত শূন্য হলে মান ১ হয়।',
  },
  {
    id: 'mt-17',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'গণিত',
    question: 'log₁₀(1000) এর মান কত?',
    options: ['২', '৩', '৪', '১০'],
    correctIndex: 1,
    explanation: '10³ = 1000 হওয়ায় log₁₀(1000) = 3।',
  },
  {
    id: 'mt-18',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'গণিত',
    question: 'x + y = 7 এবং x − y = 3 হলে x-এর মান কত?',
    options: ['২', '৪', '৫', '১০'],
    correctIndex: 2,
    explanation: 'দুইটি সমীকরণ যোগ করলে 2x = 10, তাই x = 5।',
  },
  {
    id: 'mt-19',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'গণিত',
    question: 'কোনো সেটের উপাদান সংখ্যা ৩ হলে এর শক্তি সেটের (Power Set) উপাদান সংখ্যা কত?',
    options: ['৩', '৬', '৮', '৯'],
    correctIndex: 2,
    explanation: 'উপাদান সংখ্যা n হলে শক্তি সেটের উপাদান সংখ্যা 2ⁿ = 2³ = 8।',
  },
  {
    id: 'mt-20',
    classLevel: '৬ষ্ঠ–৮ম শ্রেণি',
    subject: 'গণিত',
    question: 'একটি বৃত্তের ব্যাসার্ধ r হলে ক্ষেত্রফলের সূত্র কোনটি?',
    options: ['2πr', 'πr²', 'πr', '4πr²'],
    correctIndex: 1,
    explanation: 'বৃত্তের ক্ষেত্রফল = πr² এবং পরিধি = 2πr।',
  },
  {
    id: 'mt-21',
    classLevel: '৬ষ্ঠ–৮ম শ্রেণি',
    subject: 'গণিত',
    question: 'সমবাহু ত্রিভুজের প্রতিটি কোণের মান কত?',
    options: ['৪৫°', '৬০°', '৯০°', '১২০°'],
    correctIndex: 1,
    explanation: 'তিনটি কোণ সমান হওয়ায় ১৮০° ÷ ৩ = ৬০°।',
  },
  {
    id: 'mt-22',
    classLevel: '৬ষ্ঠ–৮ম শ্রেণি',
    subject: 'গণিত',
    question: '৫০° কোণের পূরক কোণ (Complementary angle) কত?',
    options: ['৪০°', '৫০°', '১৩০°', '১৪০°'],
    correctIndex: 0,
    explanation: 'দুটি কোণের সমষ্টি ৯০° হলে তারা পরস্পরের পূরক: ৯০° − ৫০° = ৪০°।',
  },
  {
    id: 'mt-23',
    classLevel: '৬ষ্ঠ–৮ম শ্রেণি',
    subject: 'গণিত',
    question: '১২০° কোণের সম্পূরক কোণ (Supplementary angle) কত?',
    options: ['৩০°', '৬০°', '৯০°', '২৪০°'],
    correctIndex: 1,
    explanation: 'দুটি কোণের সমষ্টি ১৮০° হলে তারা পরস্পরের সম্পূরক: ১৮০° − ১২০° = ৬০°।',
  },
  {
    id: 'mt-24',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'গণিত',
    question: 'π/2 রেডিয়ান সমান কত ডিগ্রি?',
    options: ['৪৫°', '৬০°', '৯০°', '১৮০°'],
    correctIndex: 2,
    explanation: 'π রেডিয়ান = ১৮০°, তাই π/2 = ৯০°।',
  },
  {
    id: 'mt-25',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'গণিত',
    question: 'd/dx (sin x) সমান কত?',
    options: ['cos x', '−cos x', 'tan x', '−sin x'],
    correctIndex: 0,
    explanation: 'ক্যালকুলাসের মৌলিক সূত্রানুযায়ী d/dx (sin x) = cos x।',
  },
  {
    id: 'mt-26',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'গণিত',
    question: 'd/dx (eˣ) সমান কত?',
    options: ['x·eˣ⁻¹', 'eˣ', 'ln x', '0'],
    correctIndex: 1,
    explanation: 'সূচকীয় ফাংশন eˣ-এর অন্তরজ eˣ নিজেই।',
  },
  {
    id: 'mt-27',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'গণিত',
    question: 'একটি সমকোণী ত্রিভুজের লম্ব ৩ সেমি ও ভূমি ৪ সেমি হলে অতিভুজ কত?',
    options: ['৫ সেমি', '৬ সেমি', '৭ সেমি', '১২ সেমি'],
    correctIndex: 0,
    explanation: 'পিথাগোরাসের সূত্রানুযায়ী √(3² + 4²) = √(9 + 16) = √25 = 5 সেমি।',
  },
  {
    id: 'mt-28',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'গণিত',
    question: '১ + ২ + ৩ + ... + ১০ এর সমষ্টি কত?',
    options: ['৪৫', '৫০', '৫৫', '৬০'],
    correctIndex: 2,
    explanation: 'n(n+1)/2 = 10×11/2 = 55।',
  },
  {
    id: 'mt-29',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'গণিত',
    question: '০! (শূন্য ফ্যাক্টরিয়াল)-এর মান কত?',
    options: ['০', '১', '−১', 'অসংজ্ঞায়িত'],
    correctIndex: 1,
    explanation: 'গণিতের সংজ্ঞা অনুযায়ী 0! = 1।',
  },
  {
    id: 'mt-30',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'গণিত',
    question: '৫! (পাঁচ ফ্যাক্টরিয়াল)-এর মান কত?',
    options: ['২৫', '৬০', '১২০', '৭২০'],
    correctIndex: 2,
    explanation: '5! = 5×4×3×2×1 = 120।',
  },
  {
    id: 'mt-31',
    classLevel: '৬ষ্ঠ–৮ম শ্রেণি',
    subject: 'গণিত',
    question: '২, ৪, ৬, ৮, ১০ উপাত্তগুলোর গড় কত?',
    options: ['৫', '৬', '৭', '৮'],
    correctIndex: 1,
    explanation: 'সমষ্টি ৩০ ÷ ৫ = ৬।',
  },
  {
    id: 'mt-32',
    classLevel: '৬ষ্ঠ–৮ম শ্রেণি',
    subject: 'গণিত',
    question: '৩, ৭, ৪, ৭, ২, ৭, ৫ উপাত্তগুলোর প্রচুরক (Mode) কোনটি?',
    options: ['৩', '৪', '৫', '৭'],
    correctIndex: 3,
    explanation: '৭ সংখ্যাটি সবচেয়ে বেশি (৩ বার) থাকায় প্রচুরক ৭।',
  },

  // ===================== পদার্থবিজ্ঞান (২৮টি) =====================
  {
    id: 'ph-1',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'পদার্থবিজ্ঞান',
    question: 'SI পদ্ধতিতে বলের একক কোনটি?',
    options: ['জুল', 'ওয়াট', 'নিউটন', 'প্যাসকেল'],
    correctIndex: 2,
    explanation: 'F = ma সূত্রানুযায়ী বলের এসআই একক নিউটন (N)।',
  },
  {
    id: 'ph-2',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'পদার্থবিজ্ঞান',
    question: 'তড়িৎ প্রবাহের SI একক কোনটি?',
    options: ['ভোল্ট', 'ওহম', 'অ্যাম্পিয়ার', 'কুলম্ব'],
    correctIndex: 2,
    explanation: 'প্রতি সেকেন্ডে চার্জ প্রবাহের হারের একক অ্যাম্পিয়ার (A)।',
  },
  {
    id: 'ph-3',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'পদার্থবিজ্ঞান',
    question: 'বেগের মাত্রা সমীকরণ কোনটি?',
    options: ['LT⁻¹', 'LT⁻²', 'MLT⁻¹', 'L²T⁻¹'],
    correctIndex: 0,
    explanation: 'বেগ = সরণ / সময় = L / T = LT⁻¹।',
  },
  {
    id: 'ph-4',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'পদার্থবিজ্ঞান',
    question: 'কাজের SI একক কী?',
    options: ['নিউটন', 'জুল', 'ভোল্ট', 'হার্জ'],
    correctIndex: 1,
    explanation: 'কাজ = বল × সরণ; এর একক জুল (J)।',
  },
  {
    id: 'ph-5',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'পদার্থবিজ্ঞান',
    question: 'শূন্যস্থানে আলোর গতি প্রতি সেকেন্ডে প্রায় কত?',
    options: ['৩×১০⁸ m/s', '৩×১০⁶ m/s', '৩×১০⁵ m/s', '৩×১০⁷ m/s'],
    correctIndex: 0,
    explanation: 'শূন্যস্থানে আলোর বেগ c ≈ ৩×১০⁸ মিটার/সেকেন্ড।',
  },
  {
    id: 'ph-6',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'পদার্থবিজ্ঞান',
    question: 'তাপমাত্রার SI একক কোনটি?',
    options: ['সেলসিয়াস', 'ফারেনহাইট', 'কেলভিন', 'জুল'],
    correctIndex: 2,
    explanation: 'SI পদ্ধতিতে তাপমাত্রার মৌলিক একক কেলভিন (K)।',
  },
  {
    id: 'ph-7',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'পদার্থবিজ্ঞান',
    question: 'ক্ষমতার SI একক কোনটি?',
    options: ['জুল', 'ওয়াট', 'নিউটন', 'প্যাসকেল'],
    correctIndex: 1,
    explanation: 'প্রতি সেকেন্ডে কৃত কাজকে ক্ষমতা বলে; একক ওয়াট (W)।',
  },
  {
    id: 'ph-8',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'পদার্থবিজ্ঞান',
    question: 'চাপের SI একক কোনটি?',
    options: ['প্যাসকেল', 'নিউটন', 'ওহম', 'হার্জ'],
    correctIndex: 0,
    explanation: 'প্রতি একক ক্ষেত্রফলে লম্বভাবে প্রযুক্ত বল = চাপ (Pa)।',
  },
  {
    id: 'ph-9',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'পদার্থবিজ্ঞান',
    question: 'রোধের (Resistance) SI একক কী?',
    options: ['ভোল্ট', 'ওহম', 'ওয়াট', 'অ্যাম্পিয়ার'],
    correctIndex: 1,
    explanation: 'ওহমের সূত্র R = V/I অনুযায়ী রোধের একক ওহম (Ω)।',
  },
  {
    id: 'ph-10',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'পদার্থবিজ্ঞান',
    question: 'কম্পাঙ্কের (Frequency) SI একক কী?',
    options: ['জুল', 'হার্জ', 'টেসলা', 'নিউটন'],
    correctIndex: 1,
    explanation: 'প্রতি সেকেন্ডে পূর্ণ স্পন্দনের সংখ্যাকে কম্পাঙ্ক বলে; একক হার্জ (Hz)।',
  },
  {
    id: 'ph-11',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'পদার্থবিজ্ঞান',
    question: 'তড়িৎ আধান বা চার্জের SI একক কোনটি?',
    options: ['কুলম্ব', 'ভোল্ট', 'ফ্যারাড', 'হেনরি'],
    correctIndex: 0,
    explanation: 'তড়িৎ আধানের এসআই একক কুলম্ব (C)।',
  },
  {
    id: 'ph-12',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'পদার্থবিজ্ঞান',
    question: 'বিভব পার্থক্যের SI একক কোনটি?',
    options: ['অ্যাম্পিয়ার', 'ওহম', 'ভোল্ট', 'ওয়াট'],
    correctIndex: 2,
    explanation: 'বিভব পার্থক্যের এসআই একক ভোল্ট (V)।',
  },
  {
    id: 'ph-13',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'পদার্থবিজ্ঞান',
    question: 'ত্বরণের মাত্রা সমীকরণ কোনটি?',
    options: ['LT⁻¹', 'LT⁻²', 'MLT⁻²', 'L²T⁻²'],
    correctIndex: 1,
    explanation: 'ত্বরণ = বেগ / সময় = LT⁻¹ / T = LT⁻²।',
  },
  {
    id: 'ph-14',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'পদার্থবিজ্ঞান',
    question: 'বলের মাত্রা সমীকরণ কোনটি?',
    options: ['MLT⁻¹', 'MLT⁻²', 'ML²T⁻²', 'ML⁻¹T⁻²'],
    correctIndex: 1,
    explanation: 'বল = ভর × ত্বরণ = M × LT⁻² = MLT⁻²।',
  },
  {
    id: 'ph-15',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'পদার্থবিজ্ঞান',
    question: 'কোন মাধ্যমে শব্দ চলাচল করতে পারে না?',
    options: ['কঠিন', 'তরল', 'বায়বীয়', 'শূন্যস্থান'],
    correctIndex: 3,
    explanation: 'শব্দ একটি যান্ত্রিক তরঙ্গ, তাই এর সঞ্চালনের জন্য মাধ্যম প্রয়োজন; শূন্যস্থানে শব্দ চলে না।',
  },
  {
    id: 'ph-16',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'পদার্থবিজ্ঞান',
    question: 'মানুষের শ্রাব্যতার শব্দের কম্পাঙ্ক সীমা কত?',
    options: ['০–২০ Hz', '২০ Hz – ২০,০০০ Hz', '২০,০০০ – ৫০,০০০ Hz', '১০০ – ১,০০০ Hz'],
    correctIndex: 1,
    explanation: 'সাধারণত মানুষ ২০ হার্জ থেকে ২০ কিলোহার্জ পর্যন্ত শব্দ শুনতে পায়।',
  },
  {
    id: 'ph-17',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'পদার্থবিজ্ঞান',
    question: 'ভূপৃষ্ঠে অভিকর্ষজ ত্বরণ (g)-এর আদর্শ মান কত?',
    options: ['৮.৯ m/s²', '৯.৮ m/s²', '১০.৮ m/s²', '৬.৬৭ m/s²'],
    correctIndex: 1,
    explanation: 'পৃথিবী পৃষ্ঠে আদর্শ অভিকর্ষজ ত্বরণ g ≈ ৯.৮ m/s²।',
  },
  {
    id: 'ph-18',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'পদার্থবিজ্ঞান',
    question: 'নিউটনের কোন সূত্রকে জড়তার সূত্র বলা হয়?',
    options: ['প্রথম সূত্র', 'দ্বিতীয় সূত্র', 'তৃতীয় সূত্র', 'মহাকর্ষ সূত্র'],
    correctIndex: 0,
    explanation: 'নিউটনের গতির প্রথম সূত্র বস্তুর স্থিতি ও গতি জড়তা ব্যাখ্যা করে।',
  },
  {
    id: 'ph-19',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'পদার্থবিজ্ঞান',
    question: '১ অশ্বক্ষমতা (Horsepower) সমান কত ওয়াট?',
    options: ['৫৪৬ ওয়াট', '৭৪৬ ওয়াট', '৮৪৬ ওয়াট', '১০০০ ওয়াট'],
    correctIndex: 1,
    explanation: 'যান্ত্রিক ক্ষমতায় ১ HP = ৭৪৬ ওয়াট।',
  },
  {
    id: 'ph-20',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'পদার্থবিজ্ঞান',
    question: 'ধারকের ধারকত্বের (Capacitance) SI একক কোনটি?',
    options: ['হেনরি', 'ফ্যারাড', 'ওহম', 'ওয়েবার'],
    correctIndex: 1,
    explanation: 'ধারকত্বের এসআই একক ফ্যারাড (F)।',
  },
  {
    id: 'ph-21',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'পদার্থবিজ্ঞান',
    question: 'চৌম্বক ফ্লাক্স ঘনত্বের SI একক কী?',
    options: ['ওয়েবার', 'টেসলা', 'লুমেন', 'ক্যান্ডেলা'],
    correctIndex: 1,
    explanation: 'চৌম্বক ক্ষেত্র বা ফ্লাক্স ঘনত্বের একক টেসলা (T)।',
  },
  {
    id: 'ph-22',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'পদার্থবিজ্ঞান',
    question: 'আলোর প্রতিসরণের সূত্র কার নামে পরিচিত?',
    options: ['প্যাসকেল', 'স্নেল', 'নিউটন', 'ওহম'],
    correctIndex: 1,
    explanation: 'n₁ sinθ₁ = n₂ sinθ₂ সূত্রটি স্নেলের সূত্র নামে পরিচিত।',
  },
  {
    id: 'ph-23',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'পদার্থবিজ্ঞান',
    question: 'সমতল দর্পণে বস্তুর প্রতিবিম্ব সর্বদা কেমন হয়?',
    options: ['বাস্তব ও উল্টো', 'অবাস্তব ও সোজা', 'বাস্তব ও বিবর্ধিত', 'অবাস্তব ও খর্বিত'],
    correctIndex: 1,
    explanation: 'সমতল দর্পণে সর্বদা সমান আকারের অবাস্তব ও সোজা প্রতিবিম্ব গঠিত হয়।',
  },
  {
    id: 'ph-24',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'পদার্থবিজ্ঞান',
    question: 'রঙিন আলোর কোন বর্ণের তরঙ্গদৈর্ঘ্য সবচেয়ে বেশি?',
    options: ['বেগুনি', 'নীল', 'সবুজ', 'লাল'],
    correctIndex: 3,
    explanation: 'দৃশ্যমান আলোর বর্ণালিতে লাল আলোর তরঙ্গদৈর্ঘ্য সবচেয়ে বেশি ও বেগুনির সবচেয়ে কম।',
  },
  {
    id: 'ph-25',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'পদার্থবিজ্ঞান',
    question: 'গতিশক্তির (Kinetic Energy) সঠিক সূত্র কোনটি?',
    options: ['mgh', '½mv²', 'mv', 'ma'],
    correctIndex: 1,
    explanation: 'm ভরের বস্তু v বেগে চললে তার গতিশক্তি Eₖ = ½mv²।',
  },
  {
    id: 'ph-26',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'পদার্থবিজ্ঞান',
    question: 'কোন তাপমাত্রায় সেলসিয়াস ও ফারেনহাইট স্কেলের পাঠ সমান হয়?',
    options: ['০°', '−৪০°', '−২৭৩°', '১০০°'],
    correctIndex: 1,
    explanation: 'C/5 = (F−32)/9 সমীকরণে C = F হলে মান হয় −40°।',
  },
  {
    id: 'ph-27',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'পদার্থবিজ্ঞান',
    question: 'প্ল্যাঙ্কের ধ্রুবকের প্রতীক কোনটি?',
    options: ['k', 'h', 'G', 'R'],
    correctIndex: 1,
    explanation: 'কোয়ান্টাম পদার্থবিজ্ঞানে E = hf সমীকরণে h হলো প্ল্যাঙ্কের ধ্রুবক।',
  },
  {
    id: 'ph-28',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'পদার্থবিজ্ঞান',
    question: 'দীপন তীব্রতার SI একক কোনটি?',
    options: ['মোল', 'ক্যান্ডেলা', 'কেলভিন', 'লুমেন'],
    correctIndex: 1,
    explanation: 'দীপন তীব্রতার (Luminous intensity) মৌলিক SI একক ক্যান্ডেলা (cd)।',
  },

  // ===================== রসায়ন (২৮টি) =====================
  {
    id: 'ch-1',
    classLevel: '৬ষ্ঠ–৮ম শ্রেণি',
    subject: 'রসায়ন',
    question: 'পানির রাসায়নিক সংকেত কোনটি?',
    options: ['CO₂', 'H₂O', 'O₂', 'NaCl'],
    correctIndex: 1,
    explanation: '২টি হাইড্রোজেন ও ১টি অক্সিজেন পরমাণু মিলে পানির অণু গঠিত।',
  },
  {
    id: 'ch-2',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'রসায়ন',
    question: 'সোডিয়ামের (Na) পারমাণবিক সংখ্যা কত?',
    options: ['১০', '১১', '১২', '১৩'],
    correctIndex: 1,
    explanation: 'পর্যায় সারণিতে সোডিয়ামের অবস্থান ১১ (১১টি প্রোটন)।',
  },
  {
    id: 'ch-3',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'রসায়ন',
    question: 'সবচেয়ে হালকা মৌল কোনটি?',
    options: ['হিলিয়াম', 'হাইড্রোজেন', 'লিথিয়াম', 'কার্বন'],
    correctIndex: 1,
    explanation: 'হাইড্রোজেনের পারমাণবিক সংখ্যা ১ এবং এটি সবচেয়ে হালকা মৌল।',
  },
  {
    id: 'ch-4',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'রসায়ন',
    question: 'নিরপেক্ষ দ্রবণের pH মান কত?',
    options: ['০', '৫', '৭', '১৪'],
    correctIndex: 2,
    explanation: '২৫° সে. তাপমাত্রায় বিশুদ্ধ পানির মতো নিরপেক্ষ দ্রবণের pH = ৭।',
  },
  {
    id: 'ch-5',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'রসায়ন',
    question: 'পরমাণুর কেন্দ্রস্থলে কী অবস্থান করে?',
    options: ['ইলেকট্রন', 'নিউক্লিয়াস', 'ফোটন', 'আয়ন'],
    correctIndex: 1,
    explanation: 'পরমাণুর কেন্দ্রে প্রোটন ও নিউট্রন নিয়ে নিউক্লিয়াস গঠিত।',
  },
  {
    id: 'ch-6',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'রসায়ন',
    question: 'খাবার লবণের রাসায়নিক নাম কী?',
    options: ['সোডিয়াম ক্লোরাইড', 'সোডিয়াম কার্বনেট', 'ক্যালসিয়াম অক্সাইড', 'পটাশিয়াম ক্লোরাইড'],
    correctIndex: 0,
    explanation: 'সাধারণ খাবার লবণ হলো NaCl বা সোডিয়াম ক্লোরাইড।',
  },
  {
    id: 'ch-7',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'রসায়ন',
    question: 'কার্বনের (C) পারমাণবিক সংখ্যা কত?',
    options: ['৪', '৬', '৮', '১২'],
    correctIndex: 1,
    explanation: 'কার্বনের পরমাণুতে ৬টি প্রোটন থাকে, তাই পারমাণবিক সংখ্যা ৬।',
  },
  {
    id: 'ch-8',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'রসায়ন',
    question: 'অক্সিজেনের (O) পারমাণবিক সংখ্যা কত?',
    options: ['৬', '৭', '৮', '১৬'],
    correctIndex: 2,
    explanation: 'অক্সিজেনের পারমাণবিক সংখ্যা ৮ এবং ভর সংখ্যা প্রায় ১৬।',
  },
  {
    id: 'ch-9',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'রসায়ন',
    question: 'বায়ুমণ্ডলে কোন গ্যাসের পরিমাণ সবচেয়ে বেশি?',
    options: ['অক্সিজেন', 'নাইট্রোজেন', 'কার্বন ডাই-অক্সাইড', 'আর্গন'],
    correctIndex: 1,
    explanation: 'বায়ুমণ্ডলে প্রায় ৭৮% নাইট্রোজেন এবং ২১% অক্সিজেন থাকে।',
  },
  {
    id: 'ch-10',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'রসায়ন',
    question: 'অ্যাভোগাড্রো সংখ্যার মান প্রায় কত?',
    options: ['৬.০২×১০²³', '৬.৬৩×১০⁻³⁴', '৩.০×১০⁸', '৯.৮×১০²'],
    correctIndex: 0,
    explanation: '১ মোল পদার্থে ৬.০২×১০²³টি কণা থাকে।',
  },
  {
    id: 'ch-11',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'রসায়ন',
    question: 'নিচের কোনটি নিষ্ক্রিয় গ্যাস (Noble Gas)?',
    options: ['নাইট্রোজেন', 'হিলিয়াম', 'অক্সিজেন', 'হাইড্রোজেন'],
    correctIndex: 1,
    explanation: 'গ্রুপ-১৮ এর হিলিয়াম (He) একটি নিষ্ক্রিয় গ্যাস।',
  },
  {
    id: 'ch-12',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'রসায়ন',
    question: 'সাধারণ তাপমাত্রায় কোন ধাতু তরল অবস্থায় থাকে?',
    options: ['লোহা', 'পারদ', 'তামা', 'অ্যালুমিনিয়াম'],
    correctIndex: 1,
    explanation: 'পারদ (Hg) একমাত্র ধাতু যা সাধারণ কক্ষ তাপমাত্রায় তরল থাকে।',
  },
  {
    id: 'ch-13',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'রসায়ন',
    question: 'কোনটি সবচেয়ে বেশি তড়িৎ ঋণাত্মক (Electronegative) মৌল?',
    options: ['অক্সিজেন', 'ক্লোরিন', 'ফ্লোরিন', 'নাইট্রোজেন'],
    correctIndex: 2,
    explanation: 'পলিং স্কেলে ফ্লোরিনের তড়িৎ ঋণাত্মকতা সর্বোচ্চ (প্রায় ৪.০)।',
  },
  {
    id: 'ch-14',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'রসায়ন',
    question: 'অ্যাসিড দ্রবণে নীল লিটমাস কাগজের বর্ণ কী হয়?',
    options: ['সবুজ', 'লাল', 'হলুদ', 'বর্ণহীন'],
    correctIndex: 1,
    explanation: 'অ্যাসিড নীল লিটমাসকে লাল করে এবং ক্ষার লাল লিটমাসকে নীল করে।',
  },
  {
    id: 'ch-15',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'রসায়ন',
    question: 'আধুনিক পর্যায় সারণিতে মোট কয়টি পর্যায় (Period) আছে?',
    options: ['৬টি', '৭টি', '৮টি', '১৮টি'],
    correctIndex: 1,
    explanation: 'আধুনিক পর্যায় সারণিতে ৭টি পর্যায় এবং ১৮টি গ্রুপ রয়েছে।',
  },
  {
    id: 'ch-16',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'রসায়ন',
    question: 'প্রাকৃতিক গ্যাসের প্রধান উপাদান কোনটি?',
    options: ['ইথেন', 'মিথেন', 'প্রোপেন', 'বিউটেন'],
    correctIndex: 1,
    explanation: 'প্রাকৃতিক গ্যাসের প্রধান উপাদান মিথেন (CH₄)।',
  },
  {
    id: 'ch-17',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'রসায়ন',
    question: 'সোনার (Gold) রাসায়নিক প্রতীক কোনটি?',
    options: ['Ag', 'Au', 'Fe', 'Cu'],
    correctIndex: 1,
    explanation: 'ল্যাটিন “Aurum” থেকে সোনার প্রতীক Au নেওয়া হয়েছে।',
  },
  {
    id: 'ch-18',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'রসায়ন',
    question: 'রুপার (Silver) রাসায়নিক প্রতীক কোনটি?',
    options: ['Si', 'Sr', 'Ag', 'Au'],
    correctIndex: 2,
    explanation: 'ল্যাটিন “Argentum” থেকে রুপার প্রতীক Ag।',
  },
  {
    id: 'ch-19',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'রসায়ন',
    question: 'খাওয়ার সোডার (Baking Soda) রাসায়নিক সংকেত কী?',
    options: ['Na₂CO₃', 'NaHCO₃', 'NaOH', 'CaCO₃'],
    correctIndex: 1,
    explanation: 'সোডিয়াম বাই-কার্বনেট (NaHCO₃) হলো বেকিং বা খাওয়ার সোডা।',
  },
  {
    id: 'ch-20',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'রসায়ন',
    question: 'চুন বা ক্যালসিয়াম অক্সাইডের সংকেত কোনটি?',
    options: ['CaO', 'CaCO₃', 'CaCl₂', 'CaSO₄'],
    correctIndex: 0,
    explanation: 'পোড়া চুন বা কুইকলাইম হলো ক্যালসিয়াম অক্সাইড (CaO)।',
  },
  {
    id: 'ch-21',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'রসায়ন',
    question: 'লেবুর রসে প্রধানত কোন জৈব অ্যাসিড থাকে?',
    options: ['অ্যাসিটিক অ্যাসিড', 'সাইট্রিক অ্যাসিড', 'ল্যাকটিক অ্যাসিড', 'টারটারিক অ্যাসিড'],
    correctIndex: 1,
    explanation: 'লেবু ও কমলাজাতীয় ফলে সাইট্রিক অ্যাসিড পাওয়া যায়।',
  },
  {
    id: 'ch-22',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'রসায়ন',
    question: 'ইলেকট্রন কে আবিষ্কার করেন?',
    options: ['রাদারফোর্ড', 'জে. জে. থমসন', 'জেমস চ্যাডউইক', 'নিলস বোর'],
    correctIndex: 1,
    explanation: '১৮৯৭ সালে ক্যাথোড রশ্মি পরীক্ষার মাধ্যমে জে. জে. থমসন ইলেকট্রন আবিষ্কার করেন।',
  },
  {
    id: 'ch-23',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'রসায়ন',
    question: 'নিউট্রন কে আবিষ্কার করেন?',
    options: ['থমসন', 'রাদারফোর্ড', 'জেমস চ্যাডউইক', 'ডাল্টন'],
    correctIndex: 2,
    explanation: '১৯৩২ সালে জেমস চ্যাডউইক নিউট্রন আবিষ্কার করেন।',
  },
  {
    id: 'ch-24',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'রসায়ন',
    question: 'পলিথিন কোন মনোমার থেকে তৈরি হয়?',
    options: ['মিথেন', 'ইথিন', 'ইথাইন', 'বেনজিন'],
    correctIndex: 1,
    explanation: 'অসংখ্য ইথিন (C₂H₄) অণুর পলিমারকরণে পলিথিন তৈরি হয়।',
  },
  {
    id: 'ch-25',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'রসায়ন',
    question: 'শুকনো বরফ (Dry Ice) মূলত কী?',
    options: ['কঠিন CO₂', 'কঠিন H₂O', 'কঠিন N₂', 'কঠিন O₂'],
    correctIndex: 0,
    explanation: 'অত্যন্ত ঠান্ডা ও কঠিন কার্বন ডাই-অক্সাইডকে শুষ্ক বরফ বলা হয়।',
  },
  {
    id: 'ch-26',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'রসায়ন',
    question: 'কঠিন পদার্থ সরাসরি বাষ্পে পরিণত হওয়ার প্রক্রিয়াকে কী বলে?',
    options: ['বাষ্পীভবন', 'ঊর্ধ্বপাতন', 'ঘনীভবন', 'গলন'],
    correctIndex: 1,
    explanation: 'কর্পূর বা আয়োডিনের মতো কঠিন সরাসরি গ্যাসে রূপান্তরিত হওয়াকে ঊর্ধ্বপাতন (Sublimation) বলে।',
  },
  {
    id: 'ch-27',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'রসায়ন',
    question: 'সালফিউরিক অ্যাসিডের সংকেত কোনটি?',
    options: ['HCl', 'HNO₃', 'H₂SO₄', 'H₃PO₄'],
    correctIndex: 2,
    explanation: 'H₂SO₄ হলো সালফিউরিক অ্যাসিড, যাকে রসায়নে রাসায়নিকের রাজা বলা হয়।',
  },
  {
    id: 'ch-28',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'রসায়ন',
    question: 'ইলেকট্রন ত্যাগের প্রক্রিয়াকে কী বলে?',
    options: ['বিজারণ', 'জারণ', 'প্রশমন', 'আয়নীকরণ'],
    correctIndex: 1,
    explanation: 'রাসায়নিক বিক্রিয়ায় ইলেকট্রন ত্যাগ করাকে জারণ (Oxidation) বলে।',
  },

  // ===================== জীববিজ্ঞান (২৮টি) =====================
  {
    id: 'bi-1',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'জীববিজ্ঞান',
    question: 'কোষের “পাওয়ার হাউস” কাকে বলা হয়?',
    options: ['রাইবোসোম', 'মাইটোকন্ড্রিয়া', 'নিউক্লিয়াস', 'লাইসোসোম'],
    correctIndex: 1,
    explanation: 'মাইটোকন্ড্রিয়ায় শ্বসন প্রক্রিয়ায় ATP শক্তি উৎপন্ন হয়।',
  },
  {
    id: 'bi-2',
    classLevel: '৬ষ্ঠ–৮ম শ্রেণি',
    subject: 'জীববিজ্ঞান',
    question: 'উদ্ভিদ খাদ্য তৈরির প্রক্রিয়াকে কী বলে?',
    options: ['শ্বসন', 'প্রস্বেদন', 'সালোকসংশ্লেষণ', 'অভিস্রবণ'],
    correctIndex: 2,
    explanation: 'সূর্যালোক ও ক্লোরোফিলের উপস্থিতিতে উদ্ভিদ সালোকসংশ্লেষণ ঘটায়।',
  },
  {
    id: 'bi-3',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'জীববিজ্ঞান',
    question: 'মানবদেহের স্বাভাবিক রক্তে কোন গ্রুপটি “সর্বজনীন দাতা” হিসেবে পরিচিত?',
    options: ['O−', 'AB+', 'A+', 'B−'],
    correctIndex: 0,
    explanation: 'O নেগেটিভ রক্তে A, B বা Rh অ্যান্টিজেন থাকে না।',
  },
  {
    id: 'bi-4',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'জীববিজ্ঞান',
    question: 'মানবদেহের স্বাভাবিক কোষে ক্রোমোসোম সংখ্যা কত?',
    options: ['২৩টি', '৪৪টি', '৪৬টি', '৪৮টি'],
    correctIndex: 2,
    explanation: 'মানুষের দেহকোষে ২৩ জোড়া বা ৪৬টি ক্রোমোসোম থাকে।',
  },
  {
    id: 'bi-5',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'জীববিজ্ঞান',
    question: 'প্রোটিন সংশ্লেষণের কাজ করে কোন অঙ্গাণু?',
    options: ['রাইবোসোম', 'গলগি বডি', 'ভ্যাকুওল', 'সেন্ট্রোজোম'],
    correctIndex: 0,
    explanation: 'রাইবোসোম mRNA পড়ে প্রোটিন তৈরি করে।',
  },
  {
    id: 'bi-6',
    classLevel: '৬ষ্ঠ–৮ম শ্রেণি',
    subject: 'জীববিজ্ঞান',
    question: 'সূর্যালোক থেকে ত্বকে কোন ভিটামিন তৈরি হয়?',
    options: ['ভিটামিন A', 'ভিটামিন B', 'ভিটামিন C', 'ভিটামিন D'],
    correctIndex: 3,
    explanation: 'সূর্যের অতিবেগুনি রশ্মির সাহায্যে ত্বকে ভিটামিন D সংশ্লেষিত হয়।',
  },
  {
    id: 'bi-7',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'জীববিজ্ঞান',
    question: 'মানবদেহের রক্তে কোন গ্রুপটিকে “সর্বজনীন গ্রহীতা” বলা হয়?',
    options: ['O−', 'AB+', 'A−', 'B+'],
    correctIndex: 1,
    explanation: 'AB পজিটিভ রক্তে কোনো অ্যান্টিবডি না থাকায় এটি সব গ্রুপ থেকে রক্ত নিতে পারে।',
  },
  {
    id: 'bi-8',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'জীববিজ্ঞান',
    question: 'মানবদেহের সবচেয়ে বড় গ্রন্থি কোনটি?',
    options: ['অগ্ন্যাশয়', 'যকৃত (লিভার)', 'থাইরয়েড', 'পিটুইটারি'],
    correctIndex: 1,
    explanation: 'যকৃত বা লিভার মানবদেহের সর্ববৃহৎ গ্রন্থি।',
  },
  {
    id: 'bi-9',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'জীববিজ্ঞান',
    question: 'মানবদেহে মোট হাড়ের সংখ্যা কতটি (প্রাপ্তবয়স্ক)?',
    options: ['১৯৬টি', '২০৬টি', '২১৬টি', '২২৬টি'],
    correctIndex: 1,
    explanation: 'একজন প্রাপ্তবয়স্ক মানুষের কঙ্কালে ২০৬টি হাড় থাকে।',
  },
  {
    id: 'bi-10',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'জীববিজ্ঞান',
    question: 'মানবদেহের দীর্ঘতম হাড় কোনটি?',
    options: ['হিউমেরাস', 'ফিমার', 'টিবিয়া', 'রেডিয়াস'],
    correctIndex: 1,
    explanation: 'ঊরুর হাড় ফিমার মানবদেহের সবচেয়ে বড় ও শক্তিশালী হাড়।',
  },
  {
    id: 'bi-11',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'জীববিজ্ঞান',
    question: 'রক্তের কোন কণিকা অক্সিজেন পরিবহন করে?',
    options: ['শ্বেত কণিকা', 'লোহিত কণিকা', 'অণুচক্রিকা', 'প্লাজমা'],
    correctIndex: 1,
    explanation: 'লোহিত রক্তকণিকার হিমোগ্লোবিন অক্সিজেন পরিবহন করে।',
  },
  {
    id: 'bi-12',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'জীববিজ্ঞান',
    question: 'রক্ত জমাট বাঁধতে সাহায্য করে কোনটি?',
    options: ['লোহিত কণিকা', 'শ্বেত কণিকা', 'অণুচক্রিকা (প্লাটিলেট)', 'লসিকা'],
    correctIndex: 2,
    explanation: 'ক্ষতস্থানে রক্ত তঞ্চনে অণুচক্রিকা প্রধান ভূমিকা রাখে।',
  },
  {
    id: 'bi-13',
    classLevel: '৬ষ্ঠ–৮ম শ্রেণি',
    subject: 'জীববিজ্ঞান',
    question: 'ভিটামিন সি-এর অভাবে কোন রোগ হয়?',
    options: ['রাতকানা', 'স্কার্ভি', 'রিকেটস', 'বেরিবেরি'],
    correctIndex: 1,
    explanation: 'ভিটামিন সি (অ্যাসকরবিক অ্যাসিড)-এর অভাবে স্কার্ভি রোগ হয়।',
  },
  {
    id: 'bi-14',
    classLevel: '৬ষ্ঠ–৮ম শ্রেণি',
    subject: 'জীববিজ্ঞান',
    question: 'ভিটামিন এ-এর অভাবে কোন রোগ হয়?',
    options: ['স্কার্ভি', 'রাতকানা', 'গলগণ্ড', 'রক্তস্বল্পতা'],
    correctIndex: 1,
    explanation: 'ভিটামিন এ-এর অভাবে রাতকানা রোগ দেখা দেয়।',
  },
  {
    id: 'bi-15',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'জীববিজ্ঞান',
    question: 'ইনসুলিন হরমোন কোথা থেকে নিঃসৃত হয়?',
    options: ['যকৃত', 'অগ্ন্যাশয়', 'বৃক্ক', 'ফুসফুস'],
    correctIndex: 1,
    explanation: 'অগ্ন্যাশয়ের আইলেটস অব ল্যাঙ্গারহ্যান্সের বিটা কোষ থেকে ইনসুলিন নিঃসৃত হয়।',
  },
  {
    id: 'bi-16',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'জীববিজ্ঞান',
    question: 'উদ্ভিদ পাতার কোন সবুজ কণিকার মাধ্যমে সূর্যালোক শোষণ করে?',
    options: ['ক্যারোটিন', 'ক্লোরোফিল', 'জ্যান্থোফিল', 'মেলানিন'],
    correctIndex: 1,
    explanation: 'ক্লোরোফিলের কারণে পাতা সবুজ হয় এবং এটি সালোকসংশ্লেষণে আলো শোষণ করে।',
  },
  {
    id: 'bi-17',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'জীববিজ্ঞান',
    question: 'উদ্ভিদে পানি ও খনিজ লবণ পরিবহন করে কোন টিস্যু?',
    options: ['ফ্লোয়েম', 'জাইলেম', 'প্যারেনকাইমা', 'কোলেনকাইমা'],
    correctIndex: 1,
    explanation: 'জাইলেম মূল থেকে পানি ও খনিজ লবণ পাতায় পৌঁছে দেয়।',
  },
  {
    id: 'bi-18',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'জীববিজ্ঞান',
    question: 'DNA-এর ডাবল হেলিক্স মডেল কে আবিষ্কার করেন?',
    options: ['মেন্ডেল', 'ডারউইন', 'ওয়াটসন ও ক্রিক', 'রবার্ট হুক'],
    correctIndex: 2,
    explanation: '১৯৫৩ সালে জেমস ওয়াটসন ও ফ্রান্সিস ক্রিক DNA-এর দ্বিসূত্রক কাঠামো প্রস্তাব করেন।',
  },
  {
    id: 'bi-19',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'জীববিজ্ঞান',
    question: 'জিনতত্ত্বের (Genetics) জনক কাকে বলা হয়?',
    options: ['চার্লস ডারউইন', 'গ্রেগর জোহান মেন্ডেল', 'লুই পাস্তুর', 'কার্ল লিনিয়াস'],
    correctIndex: 1,
    explanation: 'মটরশুঁটি নিয়ে গবেষণার মাধ্যমে বংশগতির সূত্র দেওয়ায় মেন্ডেলকে জিনতত্ত্বের জনক বলা হয়।',
  },
  {
    id: 'bi-20',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'জীববিজ্ঞান',
    question: 'কোষ কে প্রথম আবিষ্কার করেন?',
    options: ['রবার্ট হুক', 'রবার্ট ব্রাউন', 'লিউয়েনহুক', 'শ্লাইডেন'],
    correctIndex: 0,
    explanation: '১৬৬৫ সালে রবার্ট হুক কর্কের পাতলা প্রস্থচ্ছেদে প্রথম কোষ পর্যবেক্ষণ করেন।',
  },
  {
    id: 'bi-21',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'জীববিজ্ঞান',
    question: 'বৃক্কের (কিডনি) গঠন ও কাজের একক কোনটি?',
    options: ['নিউরন', 'নেফ্রন', 'অ্যালভিওলাই', 'স্যারকোমিয়ার'],
    correctIndex: 1,
    explanation: 'প্রতিটি কিডনিতে লাখ লাখ নেফ্রন থাকে যা রক্ত পরিশোধন করে।',
  },
  {
    id: 'bi-22',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'জীববিজ্ঞান',
    question: 'স্নায়ুতন্ত্রের গঠন ও কাজের একক কোনটি?',
    options: ['নেফ্রন', 'নিউরন', 'লোহিত কণিকা', 'টেন্ডন'],
    correctIndex: 1,
    explanation: 'নিউরন বা স্নায়ুকোষ উদ্দীপনা পরিবহনের একক।',
  },
  {
    id: 'bi-23',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'জীববিজ্ঞান',
    question: 'মানুষের হৃৎপিণ্ডে কয়টি প্রকোষ্ঠ থাকে?',
    options: ['২টি', '৩টি', '৪টি', '৫টি'],
    correctIndex: 2,
    explanation: 'মানব হৃৎপিণ্ডে ২টি অলিন্দ ও ২টি নিলয়—মোট ৪টি প্রকোষ্ঠ রয়েছে।',
  },
  {
    id: 'bi-24',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'জীববিজ্ঞান',
    question: 'কোন মশার কামড়ে ডেঙ্গু রোগ ছড়ায়?',
    options: ['অ্যানোফিলিস', 'এডিস', 'কিউলেক্স', 'ম্যানসোনিয়া'],
    correctIndex: 1,
    explanation: 'স্ত্রী এডিস মশা (Aedes aegypti) ডেঙ্গু ভাইরাসের বাহক।',
  },
  {
    id: 'bi-25',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'জীববিজ্ঞান',
    question: 'কোন খনিজ লবণের অভাবে গলগণ্ড রোগ হয়?',
    options: ['আয়রন', 'আয়োডিন', 'ক্যালসিয়াম', 'সোডিয়াম'],
    correctIndex: 1,
    explanation: 'থাইরয়েড গ্রন্থির স্বাভাবিক কাজের জন্য আয়োডিন অপরিহার্য।',
  },
  {
    id: 'bi-26',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'জীববিজ্ঞান',
    question: 'দ্বিপদ নামকরণের (Binomial Nomenclature) প্রবর্তক কে?',
    options: ['ডারউইন', 'কার্ল লিনিয়াস', 'হুইটেকার', 'অ্যারিস্টটল'],
    correctIndex: 1,
    explanation: 'সুইডিশ বিজ্ঞানী কার্ল লিনিয়াস জীবের দ্বিপদ নামকরণ পদ্ধতি প্রবর্তন করেন।',
  },
  {
    id: 'bi-27',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'জীববিজ্ঞান',
    question: 'আত্মঘাতী থলি (Suicidal bag) বলা হয় কোন কোষীয় অঙ্গাণুকে?',
    options: ['রাইবোসোম', 'লাইসোসোম', 'প্লাস্টিড', 'নিউক্লিওলাস'],
    correctIndex: 1,
    explanation: 'লাইসোসোমে শক্তিশালী পরিপাককারী এনজাইম থাকায় একে আত্মঘাতী থলি বলা হয়।',
  },
  {
    id: 'bi-28',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'জীববিজ্ঞান',
    question: 'সালোকসংশ্লেষণে উদ্ভিদ কোন গ্যাস ত্যাগ করে?',
    options: ['কার্বন ডাই-অক্সাইড', 'অক্সিজেন', 'নাইট্রোজেন', 'মিথেন'],
    correctIndex: 1,
    explanation: 'উদ্ভিদ CO₂ গ্রহণ করে এবং উপজাত হিসেবে অক্সিজেন (O₂) ত্যাগ করে।',
  },

  // ===================== আইসিটি (২৮টি) =====================
  {
    id: 'ict-1',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'আইসিটি',
    question: 'এক বাইট (Byte) সমান কত বিট?',
    options: ['৪ বিট', '৮ বিট', '১৬ বিট', '৩২ বিট'],
    correctIndex: 1,
    explanation: 'কম্পিউটার মেমোরিতে ১ বাইট = ৮ বিট।',
  },
  {
    id: 'ict-2',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'আইসিটি',
    question: 'HTTPS-এর “S” কী নির্দেশ করে?',
    options: ['Simple', 'Server', 'Software', 'Secure'],
    correctIndex: 3,
    explanation: 'HTTPS নিরাপদ এনক্রিপ্টেড ওয়েব সংযোগ নির্দেশ করে।',
  },
  {
    id: 'ict-3',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'আইসিটি',
    question: 'বাইনারি সংখ্যা পদ্ধতিতে ভিত্তি (Base) কত?',
    options: ['২', '৮', '১০', '১৬'],
    correctIndex: 0,
    explanation: 'বাইনারি পদ্ধতিতে কেবল ০ ও ১—এই দুটি অঙ্ক ব্যবহৃত হয়।',
  },
  {
    id: 'ict-4',
    classLevel: '৬ষ্ঠ–৮ম শ্রেণি',
    subject: 'আইসিটি',
    question: 'কম্পিউটারের মস্তিষ্ক বলা হয় কোনটিকে?',
    options: ['RAM', 'Hard Disk', 'CPU', 'Monitor'],
    correctIndex: 2,
    explanation: 'CPU (Central Processing Unit) সব গাণিতিক ও যৌক্তিক প্রক্রিয়া পরিচালনা করে।',
  },
  {
    id: 'ict-5',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'আইসিটি',
    question: 'ওয়েবপেজের মূল কাঠামো তৈরিতে কোন ভাষা ব্যবহৃত হয়?',
    options: ['HTML', 'SQL', 'Python', 'C'],
    correctIndex: 0,
    explanation: 'HTML (HyperText Markup Language) ওয়েবপেজের কাঠামো তৈরি করে।',
  },
  {
    id: 'ict-6',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'আইসিটি',
    question: 'RAM কোন ধরনের মেমোরি?',
    options: ['স্থায়ী (Non-volatile)', 'অস্থায়ী (Volatile)', 'সেকেন্ডারি', 'অপটিক্যাল'],
    correctIndex: 1,
    explanation: 'বিদ্যুৎ চলে গেলে RAM-এর তথ্য মুছে যায়, তাই এটি অস্থায়ী মেমোরি।',
  },
  {
    id: 'ict-7',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'আইসিটি',
    question: 'হেক্সাডেসিমেল সংখ্যা পদ্ধতির ভিত্তি (Base) কত?',
    options: ['২', '৮', '১০', '১৬'],
    correctIndex: 3,
    explanation: 'হেক্সাডেসিমেলে ০–৯ এবং A–F মিলে মোট ১৬টি প্রতীক ব্যবহৃত হয়।',
  },
  {
    id: 'ict-8',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'আইসিটি',
    question: 'অক্টাল সংখ্যা পদ্ধতির ভিত্তি (Base) কত?',
    options: ['২', '৮', '১০', '১৬'],
    correctIndex: 1,
    explanation: 'অক্টাল পদ্ধতিতে ০ থেকে ৭ পর্যন্ত ৮টি অঙ্ক ব্যবহৃত হয়।',
  },
  {
    id: 'ict-9',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'আইসিটি',
    question: 'কোন দুটি গেটকে সার্বজনীন গেট (Universal Gate) বলা হয়?',
    options: ['AND ও OR', 'NAND ও NOR', 'XOR ও XNOR', 'NOT ও AND'],
    correctIndex: 1,
    explanation: 'কেবল NAND বা কেবল NOR গেট দিয়ে অন্য যেকোনো লজিক গেট তৈরি করা যায়।',
  },
  {
    id: 'ict-10',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'আইসিটি',
    question: '১ নিবল (Nibble) সমান কত বিট?',
    options: ['২ বিট', '৪ বিট', '৮ বিট', '১৬ বিট'],
    correctIndex: 1,
    explanation: '৪ বিট মিলে ১ নিবল এবং ৮ বিট মিলে ১ বাইট হয়।',
  },
  {
    id: 'ict-11',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'আইসিটি',
    question: '১ কিলোবাইট (KB) সমান কত বাইট (বাইনারি হিসাবে)?',
    options: ['১০০ বাইট', '৫১২ বাইট', '১০২৪ বাইট', '২০৪৮ বাইট'],
    correctIndex: 2,
    explanation: 'কম্পিউটার মেমোরিতে 2¹⁰ = ১০২৪ বাইট = ১ কিলোবাইট।',
  },
  {
    id: 'ict-12',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'আইসিটি',
    question: 'URL-এর পূর্ণরূপ কী?',
    options: ['Uniform Resource Locator', 'Universal Radio Link', 'Unified Remote Login', 'User Record List'],
    correctIndex: 0,
    explanation: 'ওয়েব ঠিকানার পূর্ণরূপ Uniform Resource Locator।',
  },
  {
    id: 'ict-13',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'আইসিটি',
    question: 'CPU-এর পূর্ণরূপ কী?',
    options: ['Central Processing Unit', 'Computer Program Utility', 'Central Power Unit', 'Control Panel Unit'],
    correctIndex: 0,
    explanation: 'CPU = Central Processing Unit।',
  },
  {
    id: 'ict-14',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'আইসিটি',
    question: 'LAN-এর পূর্ণরূপ কোনটি?',
    options: ['Large Area Network', 'Local Area Network', 'Long Access Node', 'Linked Area Network'],
    correctIndex: 1,
    explanation: 'ছোট ভৌগোলিক এলাকার নেটওয়ার্ককে Local Area Network (LAN) বলে।',
  },
  {
    id: 'ict-15',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'আইসিটি',
    question: 'HTML-এ হাইপারলিঙ্ক তৈরিতে কোন ট্যাগ ব্যবহৃত হয়?',
    options: ['<link>', '<a>', '<href>', '<url>'],
    correctIndex: 1,
    explanation: 'অ্যাঙ্কর ট্যাগ <a href="..."> দিয়ে ওয়েবপেজে লিঙ্ক তৈরি করা হয়।',
  },
  {
    id: 'ict-16',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'আইসিটি',
    question: 'HTML-এ ছবি যুক্ত করার ট্যাগ কোনটি?',
    options: ['<picture>', '<image>', '<img>', '<photo>'],
    correctIndex: 2,
    explanation: '<img src="..." alt="..."> ট্যাগের মাধ্যমে ছবি দেখানো হয়।',
  },
  {
    id: 'ict-17',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'আইসিটি',
    question: 'SQL-এর পূর্ণরূপ কী?',
    options: ['Structured Query Language', 'Simple Queue Logic', 'System Quick Link', 'Sequential Query List'],
    correctIndex: 0,
    explanation: 'রিলেশনাল ডাটাবেজ পরিচালনার ভাষা SQL = Structured Query Language।',
  },
  {
    id: 'ict-18',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'আইসিটি',
    question: 'C প্রোগ্রামিং ভাষার উদ্ভাবক কে?',
    options: ['জেমস গসলিং', 'ডেনিস রিচি', 'গিডো ভ্যান রোসাম', 'টিম বার্নার্স-লি'],
    correctIndex: 1,
    explanation: '১৯৭২ সালে বেল ল্যাবসে ডেনিস রিচি C ভাষা তৈরি করেন।',
  },
  {
    id: 'ict-19',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'আইসিটি',
    question: 'World Wide Web (WWW)-এর জনক কে?',
    options: ['বিল গেটস', 'টিম বার্নার্স-লি', 'স্টিভ জবস', 'চার্লস ব্যাবেজ'],
    correctIndex: 1,
    explanation: '১৯৮৯ সালে টিম বার্নার্স-লি WWW উদ্ভাবন করেন।',
  },
  {
    id: 'ict-20',
    classLevel: '৬ষ্ঠ–৮ম শ্রেণি',
    subject: 'আইসিটি',
    question: 'আধুনিক কম্পিউটারের জনক কাকে বলা হয়?',
    options: ['চার্লস ব্যাবেজ', 'অ্যালান টুরিং', 'প্যাসকেল', 'মার্ক জাকারবার্গ'],
    correctIndex: 0,
    explanation: 'অ্যানালিটিক্যাল ইঞ্জিন ডিজাইন করায় চার্লস ব্যাবেজকে কম্পিউটারের জনক বলা হয়।',
  },
  {
    id: 'ict-21',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'আইসিটি',
    question: 'ই-মেইল পাঠানোর জন্য কোন প্রোটোকল ব্যবহৃত হয়?',
    options: ['HTTP', 'FTP', 'SMTP', 'DNS'],
    correctIndex: 2,
    explanation: 'SMTP (Simple Mail Transfer Protocol) ই-মেইল পাঠাতে ব্যবহৃত হয়।',
  },
  {
    id: 'ict-22',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'আইসিটি',
    question: 'ফাইবার অপটিক ক্যাবলে ডেটা কীভাবে প্রবাহিত হয়?',
    options: ['তড়িৎ সংকেত', 'আলোর পালস', 'শব্দ তরঙ্গ', 'চৌম্বক ক্ষেত্র'],
    correctIndex: 1,
    explanation: 'অপটিক্যাল ফাইবারে পূর্ণ অভ্যন্তরীণ প্রতিফলনের মাধ্যমে আলোর গতিতে ডেটা চলে।',
  },
  {
    id: 'ict-23',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'আইসিটি',
    question: 'PDF-এর পূর্ণরূপ কী?',
    options: ['Portable Document Format', 'Personal Data File', 'Public Digital Form', 'Print Document File'],
    correctIndex: 0,
    explanation: 'PDF = Portable Document Format।',
  },
  {
    id: 'ict-24',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'আইসিটি',
    question: 'IPv4 অ্যাড্রেস কত বিটের হয়?',
    options: ['১৬ বিট', '৩২ বিট', '৬৪ বিট', '১২৮ বিট'],
    correctIndex: 1,
    explanation: 'IPv4 হলো ৩২ বিটের এবং IPv6 হলো ১২৮ বিটের অ্যাড্রেস।',
  },
  {
    id: 'ict-25',
    classLevel: '৬ষ্ঠ–৮ম শ্রেণি',
    subject: 'আইসিটি',
    question: 'নিচের কোনটি আউটপুট ডিভাইস?',
    options: ['কিবোর্ড', 'মাউস', 'স্ক্যানার', 'প্রিন্টার'],
    correctIndex: 3,
    explanation: 'প্রিন্টার কম্পিউটারের প্রক্রিয়াকৃত তথ্য কাগজে ছাপিয়ে আউটপুট দেয়।',
  },
  {
    id: 'ict-26',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'আইসিটি',
    question: 'বুলিয়ান বীজগণিতে A + Ā সমান কত?',
    options: ['০', '১', 'A', 'Ā'],
    correctIndex: 1,
    explanation: 'যেকোনো চলক ও তার পূরকের OR মান সর্বদা ১ হয়।',
  },
  {
    id: 'ict-27',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'আইসিটি',
    question: 'বুলিয়ান বীজগণিতে A · Ā সমান কত?',
    options: ['০', '১', 'A', 'Ā'],
    correctIndex: 0,
    explanation: 'যেকোনো চলক ও তার পূরকের AND মান সর্বদা ০ হয়।',
  },
  {
    id: 'ict-28',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'আইসিটি',
    question: 'ASCII-7 কোডে মোট কতটি চিহ্ন বা ক্যারেক্টার প্রকাশ করা যায়?',
    options: ['৬৪টি', '১২৮টি', '২৫৬টি', '৫১২টি'],
    correctIndex: 1,
    explanation: '৭ বিট দিয়ে 2⁷ = ১২৮টি ভিন্ন ক্যারেক্টার কোড করা যায়।',
  },

  // ===================== বাংলাদেশ ও বিশ্বপরিচয় (২৮টি) =====================
  {
    id: 'bgs-1',
    classLevel: '৬ষ্ঠ–৮ম শ্রেণি',
    subject: 'বাংলাদেশ ও বিশ্বপরিচয়',
    question: 'পদ্মা নদীর তীরে কোন বিভাগীয় শহর অবস্থিত?',
    options: ['খুলনা', 'রাজশাহী', 'সিলেট', 'রংপুর'],
    correctIndex: 1,
    explanation: 'শিক্ষানগরী রাজশাহী পদ্মা নদীর উত্তর তীরে অবস্থিত।',
  },
  {
    id: 'bgs-2',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'বাংলাদেশ ও বিশ্বপরিচয়',
    question: 'বাংলাদেশের মুক্তিযুদ্ধ কত সালে সংঘটিত হয়?',
    options: ['১৯৫২', '১৯৬৯', '১৯৭১', '১৯৭৫'],
    correctIndex: 2,
    explanation: '১৯৭১ সালের মহান মুক্তিযুদ্ধের মাধ্যমে বাংলাদেশ স্বাধীনতা লাভ করে।',
  },
  {
    id: 'bgs-3',
    classLevel: '৬ষ্ঠ–৮ম শ্রেণি',
    subject: 'বাংলাদেশ ও বিশ্বপরিচয়',
    question: 'আন্তর্জাতিক মাতৃভাষা দিবস কবে পালিত হয়?',
    options: ['১৬ ডিসেম্বর', '২৬ মার্চ', '২১ ফেব্রুয়ারি', '১৪ এপ্রিল'],
    correctIndex: 2,
    explanation: '১৯৫২ সালের ভাষা আন্দোলনের স্মরণে ২১ ফেব্রুয়ারি পালিত হয়।',
  },
  {
    id: 'bgs-4',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'বাংলাদেশ ও বিশ্বপরিচয়',
    question: 'ঐতিহাসিক পাহাড়পুর বৌদ্ধবিহার (সোমপুর মহাবিহার) কোন বিভাগে অবস্থিত?',
    options: ['রাজশাহী', 'ঢাকা', 'চট্টগ্রাম', 'বরিশাল'],
    correctIndex: 0,
    explanation: 'রাজশাহী বিভাগের নওগাঁ জেলার বদলগাছী উপজেলায় অবস্থিত।',
  },
  {
    id: 'bgs-5',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'বাংলাদেশ ও বিশ্বপরিচয়',
    question: 'বাংলাদেশের মহান স্বাধীনতা দিবস কবে?',
    options: ['২১ ফেব্রুয়ারি', '২৬ মার্চ', '১৬ ডিসেম্বর', '১৭ এপ্রিল'],
    correctIndex: 1,
    explanation: 'প্রতি বছর ২৬ মার্চ বাংলাদেশের স্বাধীনতা দিবস পালিত হয়।',
  },
  {
    id: 'bgs-6',
    classLevel: '৬ষ্ঠ–৮ম শ্রেণি',
    subject: 'বাংলাদেশ ও বিশ্বপরিচয়',
    question: 'বাংলাদেশের বিজয় দিবস কবে?',
    options: ['৭ মার্চ', '২৬ মার্চ', '১৪ ডিসেম্বর', '১৬ ডিসেম্বর'],
    correctIndex: 3,
    explanation: '১৯৭১ সালের ১৬ ডিসেম্বর বিজয় অর্জনের স্মরণে বিজয় দিবস পালিত হয়।',
  },
  {
    id: 'bgs-7',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'বাংলাদেশ ও বিশ্বপরিচয়',
    question: 'ঐতিহাসিক মুজিবনগর সরকার কবে শপথ গ্রহণ করে?',
    options: ['২৬ মার্চ ১৯৭১', '১০ এপ্রিল ১৯৭১', '১৭ এপ্রিল ১৯৭১', '১৬ ডিসেম্বর ১৯৭১'],
    correctIndex: 2,
    explanation: 'মেহেরপুরের বৈদ্যনাথতলায় ১৭ এপ্রিল ১৯৭১ সালে মুজিবনগর সরকার শপথ নেয়।',
  },
  {
    id: 'bgs-8',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'বাংলাদেশ ও বিশ্বপরিচয়',
    question: 'বাংলাদেশের সংবিধান কবে গৃহীত হয়?',
    options: ['১৬ ডিসেম্বর ১৯৭১', '৪ নভেম্বর ১৯৭২', '১৬ ডিসেম্বর ১৯৭২', '২৬ মার্চ ১৯৭৩'],
    correctIndex: 1,
    explanation: '৪ নভেম্বর ১৯৭২ গণপরিষদে গৃহীত হয় এবং ১৬ ডিসেম্বর ১৯৭২ কার্যকর হয়।',
  },
  {
    id: 'bgs-9',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'বাংলাদেশ ও বিশ্বপরিচয়',
    question: 'বাংলাদেশের জাতীয় সংসদে মোট নির্বাচিত (সাধারণ) আসন সংখ্যা কত?',
    options: ['২৫০টি', '৩০০টি', '৩৫০টি', '৪০০টি'],
    correctIndex: 1,
    explanation: '৩০০টি সাধারণ নির্বাচিত আসন ও ৫০টি সংরক্ষিত নারী আসন (মোট ৩৫০টি)।',
  },
  {
    id: 'bgs-10',
    classLevel: '৬ষ্ঠ–৮ম শ্রেণি',
    subject: 'বাংলাদেশ ও বিশ্বপরিচয়',
    question: 'বাংলাদেশের মোট প্রশাসনিক বিভাগ কয়টি?',
    options: ['৬টি', '৭টি', '৮টি', '৯টি'],
    correctIndex: 2,
    explanation: 'বাংলাদেশে ৮টি বিভাগ ও ৬৪টি জেলা রয়েছে।',
  },
  {
    id: 'bgs-11',
    classLevel: '৬ষ্ঠ–৮ম শ্রেণি',
    subject: 'বাংলাদেশ ও বিশ্বপরিচয়',
    question: 'বিশ্বের বৃহত্তম ম্যানগ্রোভ বন কোনটি?',
    options: ['লাউয়াছড়া', 'সুন্দরবন', 'ভাওয়াল গড়', 'রাতারগুল'],
    correctIndex: 1,
    explanation: 'বাংলাদেশ ও ভারতে বিস্তৃত সুন্দরবন বিশ্বের সবচেয়ে বড় ম্যানগ্রোভ বনাঞ্চল।',
  },
  {
    id: 'bgs-12',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'বাংলাদেশ ও বিশ্বপরিচয়',
    question: 'বরেন্দ্র গবেষণা জাদুঘর কোন শহরে অবস্থিত?',
    options: ['বগুড়া', 'রাজশাহী', 'দিনাজপুর', 'রংপুর'],
    correctIndex: 1,
    explanation: '১৯১০ সালে প্রতিষ্ঠিত বাংলাদেশের প্রাচীনতম জাদুঘরটি রাজশাহী শহরে অবস্থিত।',
  },
  {
    id: 'bgs-13',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'বাংলাদেশ ও বিশ্বপরিচয়',
    question: 'রাজশাহী বিশ্ববিদ্যালয় কত সালে প্রতিষ্ঠিত হয়?',
    options: ['১৯২১', '১৯৫৩', '১৯৬৪', '১৯৭০'],
    correctIndex: 1,
    explanation: '৬ জুলাই ১৯৫৩ সালে রাজশাহী বিশ্ববিদ্যালয় প্রতিষ্ঠিত হয়।',
  },
  {
    id: 'bgs-14',
    classLevel: '৬ষ্ঠ–৮ম শ্রেণি',
    subject: 'বাংলাদেশ ও বিশ্বপরিচয়',
    question: 'বাংলাদেশের দীর্ঘতম নদী কোনটি?',
    options: ['মেঘনা', 'সুরমা', 'পদ্মা', 'যমুনা'],
    correctIndex: 0,
    explanation: 'বাংলাদেশের অভ্যন্তরে মেঘনা (সুরমা-মেঘনা ব্যবস্থা) দীর্ঘতম নদীগুলোর অন্যতম।',
  },
  {
    id: 'bgs-15',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'বাংলাদেশ ও বিশ্বপরিচয়',
    question: 'বাংলাদেশের সাথে কতটি দেশের আন্তর্জাতিক স্থল সীমান্ত রয়েছে?',
    options: ['১টি', '২টি', '৩টি', '৪টি'],
    correctIndex: 1,
    explanation: 'বাংলাদেশের স্থল সীমান্ত ভারত ও মায়ানমার—এই ২টি দেশের সাথে।',
  },
  {
    id: 'bgs-16',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'বাংলাদেশ ও বিশ্বপরিচয়',
    question: 'জাতিসংঘের (UN) সদর দপ্তর কোথায় অবস্থিত?',
    options: ['জেনেভা', 'প্যারিস', 'নিউইয়র্ক', 'লন্ডন'],
    correctIndex: 2,
    explanation: 'জাতিসংঘের প্রধান কার্যালয় যুক্তরাষ্ট্রের নিউইয়র্ক শহরে।',
  },
  {
    id: 'bgs-17',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'বাংলাদেশ ও বিশ্বপরিচয়',
    question: 'বাংলাদেশ কত সালে জাতিসংঘের সদস্যপদ লাভ করে?',
    options: ['১৯৭২', '১৯৭৩', '১৯৭৪', '১৯৭৫'],
    correctIndex: 2,
    explanation: '১৭ সেপ্টেম্বর ১৯৭৪ সালে বাংলাদেশ জাতিসংঘের ১৩৬তম সদস্য হয়।',
  },
  {
    id: 'bgs-18',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'বাংলাদেশ ও বিশ্বপরিচয়',
    question: 'সৌরজগতের সবচেয়ে বড় গ্রহ কোনটি?',
    options: ['পৃথিবী', 'মঙ্গল', 'বৃহস্পতি', 'শনি'],
    correctIndex: 2,
    explanation: 'আকার ও ভরের দিক থেকে বৃহস্পতি (Jupiter) সৌরজগতের বৃহত্তম গ্রহ।',
  },
  {
    id: 'bgs-19',
    classLevel: '৬ষ্ঠ–৮ম শ্রেণি',
    subject: 'বাংলাদেশ ও বিশ্বপরিচয়',
    question: 'সৌরজগতের কোন গ্রহটিকে “লাল গ্রহ” বলা হয়?',
    options: ['শুক্র', 'মঙ্গল', 'বুধ', 'ইউরেনাস'],
    correctIndex: 1,
    explanation: 'মাটিতে আয়রন অক্সাইডের আধিক্যের কারণে মঙ্গল গ্রহকে লাল দেখায়।',
  },
  {
    id: 'bgs-20',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'বাংলাদেশ ও বিশ্বপরিচয়',
    question: 'পৃথিবীর কোন কাল্পনিক রেখা বাংলাদেশের মধ্য দিয়ে অতিক্রম করেছে?',
    options: ['বিষুবরেখা', 'কর্কটক্রান্তি রেখা', 'মকরক্রান্তি রেখা', 'মূল মধ্যরেখা'],
    correctIndex: 1,
    explanation: '২৩.৫° উত্তর অক্ষাংশ বা কর্কটক্রান্তি রেখা বাংলাদেশের মধ্য দিয়ে গেছে।',
  },
  {
    id: 'bgs-21',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'বাংলাদেশ ও বিশ্বপরিচয়',
    question: 'বাংলাদেশের মুক্তিযুদ্ধে কয়টি সেক্টর ছিল?',
    options: ['৯টি', '১০টি', '১১টি', '১২টি'],
    correctIndex: 2,
    explanation: 'মুক্তিযুদ্ধ পরিচালনার জন্য সারা দেশকে ১১টি সেক্টরে ভাগ করা হয়েছিল।',
  },
  {
    id: 'bgs-22',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'বাংলাদেশ ও বিশ্বপরিচয়',
    question: '“সাবাস বাংলাদেশ” ভাস্কর্যটি কোথায় অবস্থিত?',
    options: ['ঢাকা বিশ্ববিদ্যালয়', 'রাজশাহী বিশ্ববিদ্যালয়', 'চট্টগ্রাম বিশ্ববিদ্যালয়', 'জাহাঙ্গীরনগর বিশ্ববিদ্যালয়'],
    correctIndex: 1,
    explanation: 'শিল্পী নিতুন কুন্ডু নির্মিত “সাবাস বাংলাদেশ” রাজশাহী বিশ্ববিদ্যালয় ক্যাম্পাসে অবস্থিত।',
  },
  {
    id: 'bgs-23',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'বাংলাদেশ ও বিশ্বপরিচয়',
    question: 'পুঠিয়া রাজবাড়ি কোন জেলায় অবস্থিত?',
    options: ['নাটোর', 'রাজশাহী', 'চাঁপাইনবাবগঞ্জ', 'নওগাঁ'],
    correctIndex: 1,
    explanation: 'ঐতিহাসিক পুঠিয়া রাজবাড়ি ও মন্দির কমপ্লেক্স রাজশাহী জেলায় অবস্থিত।',
  },
  {
    id: 'bgs-24',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'বাংলাদেশ ও বিশ্বপরিচয়',
    question: 'ঐতিহাসিক মহাস্থানগড় (পুণ্ড্রনগর) কোন জেলায় অবস্থিত?',
    options: ['রাজশাহী', 'বগুড়া', 'নওগাঁ', 'পাবনা'],
    correctIndex: 1,
    explanation: 'বাংলার প্রাচীনতম নগরী মহাস্থানগড় বগুড়া জেলার করতোয়া নদীর তীরে অবস্থিত।',
  },
  {
    id: 'bgs-25',
    classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
    subject: 'বাংলাদেশ ও বিশ্বপরিচয়',
    question: 'বাংলাদেশের কেন্দ্রীয় ব্যাংকের নাম কী?',
    options: ['সোনালী ব্যাংক', 'বাংলাদেশ ব্যাংক', 'জনতা ব্যাংক', 'কৃষি ব্যাংক'],
    correctIndex: 1,
    explanation: 'বাংলাদেশ ব্যাংক হলো দেশের মুদ্রানীতি ও ব্যাংকিং ব্যবস্থার নিয়ন্ত্রক কেন্দ্রীয় ব্যাংক।',
  },
  {
    id: 'bgs-26',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'বাংলাদেশ ও বিশ্বপরিচয়',
    question: 'বিশ্বের সবচেয়ে বড় মহাসাগর কোনটি?',
    options: ['আটলান্টিক', 'ভারত', 'প্রশান্ত', 'উত্তর'],
    correctIndex: 2,
    explanation: 'প্রশান্ত মহাসাগর (Pacific Ocean) পৃথিবীর বৃহত্তম ও গভীরতম মহাসাগর।',
  },
  {
    id: 'bgs-27',
    classLevel: '৯ম–১০ম শ্রেণি',
    subject: 'বাংলাদেশ ও বিশ্বপরিচয়',
    question: 'WHO (বিশ্ব স্বাস্থ্য সংস্থা)-এর সদর দপ্তর কোথায়?',
    options: ['নিউইয়র্ক', 'জেনেভা', 'রোম', 'ভিয়েনা'],
    correctIndex: 1,
    explanation: 'WHO-এর সদর দপ্তর সুইজারল্যান্ডের জেনেভা শহরে অবস্থিত।',
  },
  {
    id: 'bgs-28',
    classLevel: '৬ষ্ঠ–৮ম শ্রেণি',
    subject: 'বাংলাদেশ ও বিশ্বপরিচয়',
    question: 'বাংলাদেশের জাতীয় সংগীত “আমার সোনার বাংলা”-এর রচয়িতা কে?',
    options: ['কাজী নজরুল ইসলাম', 'রবীন্দ্রনাথ ঠাকুর', 'দ্বিজেন্দ্রলাল রায়', 'অতুলপ্রসাদ সেন'],
    correctIndex: 1,
    explanation: 'রবীন্দ্রনাথ ঠাকুর ১৯০৫ সালে “আমার সোনার বাংলা” গানটি রচনা করেন।',
  },
];

// ---------- Seen-Question History (Same-day for Free/Pro, 7-day for Super Admin) ----------

export function loadQuizSeenLog(): QuizSeenLog {
  try {
    const raw = localStorage.getItem(QUIZ_SEEN_LOG_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    const now = Date.now();
    const out: QuizSeenLog = {};
    for (const [id, entry] of Object.entries(parsed as Record<string, unknown>)) {
      if (
        entry &&
        typeof entry === 'object' &&
        typeof (entry as QuizSeenLogEntry).ts === 'number' &&
        typeof (entry as QuizSeenLogEntry).dateKey === 'string' &&
        now - (entry as QuizSeenLogEntry).ts <= SEEN_LOG_RETENTION_MS
      ) {
        out[id] = {
          ts: (entry as QuizSeenLogEntry).ts,
          dateKey: (entry as QuizSeenLogEntry).dateKey,
        };
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function saveQuizSeenLog(log: QuizSeenLog): void {
  try {
    localStorage.setItem(QUIZ_SEEN_LOG_STORAGE_KEY, JSON.stringify(log));
  } catch {
    // ignore storage quota errors
  }
}

/** Records served/completed question IDs with current timestamp & Dhaka calendar day. */
export function recordSeenQuizQuestions(questionIds: string[], nowMs: number = Date.now()): void {
  if (!questionIds.length) return;
  const dateKey = getTodayDhakaKey(new Date(nowMs));
  const current = loadQuizSeenLog();
  const next: QuizSeenLog = {};
  for (const [id, entry] of Object.entries(current)) {
    if (nowMs - entry.ts <= SEEN_LOG_RETENTION_MS) {
      next[id] = entry;
    }
  }
  for (const id of questionIds) {
    if (id && typeof id === 'string') {
      next[id] = { ts: nowMs, dateKey };
    }
  }
  saveQuizSeenLog(next);
}

/**
 * Returns a Set of question IDs that must NOT be shown again right now:
 * - Free / Pro users: any question seen on the same Asia/Dhaka day (`dateKey === todayKey`).
 * - Super Admin (`isAdmin`): any question seen within the last 7 days (`ADMIN_UNIQUE_WINDOW_MS`).
 * Merges both localStorage seen log and Firestore-synced `progress.attempts`.
 */
export function getExcludedQuizQuestionIds(
  progress: LearningProgressState,
  isAdmin: boolean,
  extraExcludedIds: Iterable<string> = [],
  nowMs: number = Date.now()
): Set<string> {
  const excluded = new Set<string>();
  const todayKey = getTodayDhakaKey(new Date(nowMs));

  const shouldExclude = (ts: number, dateKey: string): boolean => {
    if (isAdmin) {
      return ts > 0 && nowMs - ts < ADMIN_UNIQUE_WINDOW_MS;
    }
    return dateKey === todayKey;
  };

  const localLog = loadQuizSeenLog();
  for (const [id, entry] of Object.entries(localLog)) {
    if (shouldExclude(entry.ts, entry.dateKey)) {
      excluded.add(id);
    }
  }

  for (const att of progress.attempts || []) {
    if (!Array.isArray(att.questionIds) || att.questionIds.length === 0) continue;
    const parsedTs = Date.parse(att.completedAtIso || '');
    const ts = Number.isFinite(parsedTs) ? parsedTs : 0;
    const dKey = att.dateKey || (ts > 0 ? getTodayDhakaKey(new Date(ts)) : '');
    if (shouldExclude(ts, dKey)) {
      for (const qId of att.questionIds) {
        if (qId) excluded.add(qId);
      }
    }
  }

  for (const id of extraExcludedIds) {
    if (id) excluded.add(id);
  }

  return excluded;
}

// ---------- Deterministic Verified Procedural MCQ Fallback ----------

function buildNumericOptions(
  correct: number,
  deltas: number[],
  rng: () => number,
  format: (n: number) => string = (n) => bnDigits(n)
): { options: [string, string, string, string]; correctIndex: number } {
  const seen = new Set<number>([correct]);
  const distractors: number[] = [];
  for (const d of deltas) {
    const candidate = correct + d;
    if (candidate >= 0 && !seen.has(candidate)) {
      seen.add(candidate);
      distractors.push(candidate);
    }
    if (distractors.length === 3) break;
  }
  let step = 1;
  while (distractors.length < 3) {
    const candidate = correct + step;
    if (!seen.has(candidate)) {
      seen.add(candidate);
      distractors.push(candidate);
    }
    step += 1;
  }
  const values = [correct, ...distractors];
  shuffleInPlace(values, rng);
  const correctIndex = values.indexOf(correct);
  return {
    options: [format(values[0]), format(values[1]), format(values[2]), format(values[3])],
    correctIndex,
  };
}

function buildStringOptions(
  correct: string,
  candidates: string[],
  rng: () => number
): { options: [string, string, string, string]; correctIndex: number } {
  const uniqueDistractors: string[] = [];
  const seen = new Set<string>([correct]);
  for (const c of candidates) {
    if (c && !seen.has(c)) {
      seen.add(c);
      uniqueDistractors.push(c);
    }
    if (uniqueDistractors.length === 3) break;
  }
  const values = [correct, ...uniqueDistractors];
  shuffleInPlace(values, rng);
  return {
    options: [values[0], values[1], values[2], values[3]],
    correctIndex: values.indexOf(correct),
  };
}

/**
 * Generates mathematically verified, uniquely-ID'd NCTB MCQs (গণিত, আইসিটি, পদার্থবিজ্ঞান)
 * only when all unseen static questions in the active window have been exhausted.
 */
function generateSingleProceduralMcq(
  rng: () => number,
  excludedIds: Set<string>
): DailyQuizQuestion | null {
  for (let tries = 0; tries < 24; tries++) {
    const kind = Math.floor(rng() * 11);

    if (kind === 0) {
      // Multiplication
      const a = 11 + Math.floor(rng() * 35);
      const b = 6 + Math.floor(rng() * 24);
      const id = `pm-mul-${a}-${b}`;
      if (excludedIds.has(id)) continue;
      const ans = a * b;
      const opts = buildNumericOptions(ans, [a, -b, 10, -10, a + 1, -a], rng);
      return {
        id,
        classLevel: '৬ষ্ঠ–৮ম শ্রেণি',
        subject: 'গণিত',
        question: `${bnDigits(a)} × ${bnDigits(b)} এর মান কত?`,
        ...opts,
        explanation: `${bnDigits(a)} এবং ${bnDigits(b)} গুণ করলে ${bnDigits(ans)} পাওয়া যায়।`,
      };
    }

    if (kind === 1) {
      // Percentage (exact integer)
      const pctChoices = [10, 15, 20, 25, 30, 40, 50, 75];
      const pct = pctChoices[Math.floor(rng() * pctChoices.length)];
      const base = (4 + Math.floor(rng() * 45)) * 20;
      const id = `pm-pct-${pct}-${base}`;
      if (excludedIds.has(id)) continue;
      const ans = (base * pct) / 100;
      const opts = buildNumericOptions(ans, [10, -10, 20, -20, 15, -5], rng);
      return {
        id,
        classLevel: '৬ষ্ঠ–৮ম শ্রেণি',
        subject: 'গণিত',
        question: `${bnDigits(base)}-এর ${bnDigits(pct)}% কত?`,
        ...opts,
        explanation: `${bnDigits(base)} × (${bnDigits(pct)}/১০০) = ${bnDigits(ans)}।`,
      };
    }

    if (kind === 2) {
      // Linear equation ax + b = c
      const a = 2 + Math.floor(rng() * 8);
      const x = 2 + Math.floor(rng() * 25);
      const b = 1 + Math.floor(rng() * 30);
      const c = a * x + b;
      const id = `pm-lin-${a}-${b}-${c}`;
      if (excludedIds.has(id)) continue;
      const opts = buildNumericOptions(x, [1, -1, 2, -2, 3, -3], rng);
      return {
        id,
        classLevel: '৬ষ্ঠ–৮ম শ্রেণি',
        subject: 'গণিত',
        question: `${bnDigits(a)}x + ${bnDigits(b)} = ${bnDigits(c)} হলে x-এর মান কত?`,
        ...opts,
        explanation: `${bnDigits(a)}x = ${bnDigits(c)} − ${bnDigits(b)} = ${bnDigits(c - b)}, তাই x = ${bnDigits(x)}।`,
      };
    }

    if (kind === 3) {
      // Perfect square + square root
      const n = 5 + Math.floor(rng() * 30);
      const m = 3 + Math.floor(rng() * 20);
      const id = `pm-rt-${n}-${m}`;
      if (excludedIds.has(id)) continue;
      const ans = n + m;
      const opts = buildNumericOptions(ans, [2, -2, 3, -1, 4, -3], rng);
      return {
        id,
        classLevel: '৬ষ্ঠ–৮ম শ্রেণি',
        subject: 'গণিত',
        question: `√${bnDigits(n * n)} + √${bnDigits(m * m)} এর মান কত?`,
        ...opts,
        explanation: `√${bnDigits(n * n)} = ${bnDigits(n)} এবং √${bnDigits(m * m)} = ${bnDigits(m)}; অতএব যোগফল ${bnDigits(ans)}।`,
      };
    }

    if (kind === 4) {
      // Triangle area (even product so integer)
      const b = (2 + Math.floor(rng() * 20)) * 2;
      const h = 4 + Math.floor(rng() * 25);
      const id = `pm-tri-${b}-${h}`;
      if (excludedIds.has(id)) continue;
      const area = (b * h) / 2;
      const opts = buildNumericOptions(area, [h, -h, b, 10, -10, 6], rng, (v) => `${bnDigits(v)} বর্গ সেমি`);
      return {
        id,
        classLevel: '৬ষ্ঠ–৮ম শ্রেণি',
        subject: 'গণিত',
        question: `একটি ত্রিভুজের ভূমি ${bnDigits(b)} সেমি ও উচ্চতা ${bnDigits(h)} সেমি হলে ক্ষেত্রফল কত?`,
        ...opts,
        explanation: `ত্রিভুজের ক্ষেত্রফল = ½ × ভূমি × উচ্চতা = ½ × ${bnDigits(b)} × ${bnDigits(h)} = ${bnDigits(area)} বর্গ সেমি।`,
      };
    }

    if (kind === 5) {
      // Rectangle perimeter
      const l = 8 + Math.floor(rng() * 35);
      const w = 4 + Math.floor(rng() * 25);
      if (l === w) continue;
      const id = `pm-rect-${l}-${w}`;
      if (excludedIds.has(id)) continue;
      const perim = 2 * (l + w);
      const opts = buildNumericOptions(perim, [l, -w, 4, -4, 6, -2], rng, (v) => `${bnDigits(v)} সেমি`);
      return {
        id,
        classLevel: '৬ষ্ঠ–৮ম শ্রেণি',
        subject: 'গণিত',
        question: `একটি আয়তক্ষেত্রের দৈর্ঘ্য ${bnDigits(l)} সেমি ও প্রস্থ ${bnDigits(w)} সেমি হলে পরিসীমা কত?`,
        ...opts,
        explanation: `আয়তক্ষেত্রের পরিসীমা = ২ × (দৈর্ঘ্য + প্রস্থ) = ২ × (${bnDigits(l)} + ${bnDigits(w)}) = ${bnDigits(perim)} সেমি।`,
      };
    }

    if (kind === 6) {
      // ICT: Decimal to Binary
      const dec = 12 + Math.floor(rng() * 240);
      const id = `pi-d2b-${dec}`;
      if (excludedIds.has(id)) continue;
      const bin = dec.toString(2);
      const opts = buildStringOptions(
        `(${bin})₂`,
        [
          `(${(dec + 1).toString(2)})₂`,
          `(${(dec - 1).toString(2)})₂`,
          `(${(dec + 2).toString(2)})₂`,
          `(${(dec + 4).toString(2)})₂`,
        ],
        rng
      );
      return {
        id,
        classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
        subject: 'আইসিটি',
        question: `দশমিক সংখ্যা (${bnDigits(dec)})₁₀ এর বাইনারি মান কোনটি?`,
        ...opts,
        explanation: `${bnDigits(dec)} কে ক্রমাগত ২ দিয়ে ভাগ করে ভাগশেষ নিচ থেকে উপরে সাজালে (${bin})₂ পাওয়া যায়।`,
      };
    }

    if (kind === 7) {
      // ICT: Binary to Decimal
      const dec = 10 + Math.floor(rng() * 115);
      const bin = dec.toString(2);
      const id = `pi-b2d-${dec}`;
      if (excludedIds.has(id)) continue;
      const opts = buildNumericOptions(dec, [1, -1, 2, -2, 4, -4], rng, (v) => `(${bnDigits(v)})₁₀`);
      return {
        id,
        classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
        subject: 'আইসিটি',
        question: `বাইনারি সংখ্যা (${bin})₂ এর দশমিক মান কত?`,
        ...opts,
        explanation: `স্থানীয় মান অনুযায়ী রূপান্তর করলে (${bin})₂ = (${bnDigits(dec)})₁₀ হয়।`,
      };
    }

    if (kind === 8) {
      // ICT: Decimal to Hexadecimal
      const dec = 18 + Math.floor(rng() * 235);
      const id = `pi-d2h-${dec}`;
      if (excludedIds.has(id)) continue;
      const hex = dec.toString(16).toUpperCase();
      const opts = buildStringOptions(
        `(${hex})₁₆`,
        [
          `(${(dec + 1).toString(16).toUpperCase()})₁₆`,
          `(${(dec - 1).toString(16).toUpperCase()})₁₆`,
          `(${(dec + 16 <= 255 ? dec + 16 : dec - 16).toString(16).toUpperCase()})₁₆`,
          `(${(dec + 2).toString(16).toUpperCase()})₁₆`,
        ],
        rng
      );
      return {
        id,
        classLevel: 'একাদশ–দ্বাদশ শ্রেণি',
        subject: 'আইসিটি',
        question: `দশমিক সংখ্যা (${bnDigits(dec)})₁₀ এর হেক্সাডেসিমেল মান কোনটি?`,
        ...opts,
        explanation: `${bnDigits(dec)} কে ১৬ দিয়ে ভাগ করে ভাগশেষ সাজালে (${hex})₁₆ পাওয়া যায়।`,
      };
    }

    if (kind === 9) {
      // Physics: F = m * a
      const m = 2 + Math.floor(rng() * 25);
      const a = 2 + Math.floor(rng() * 14);
      const id = `pp-fma-${m}-${a}`;
      if (excludedIds.has(id)) continue;
      const f = m * a;
      const opts = buildNumericOptions(f, [m, -a, 4, -4, 6, -2], rng, (v) => `${bnDigits(v)} নিউটন`);
      return {
        id,
        classLevel: '৯ম–১০ম শ্রেণি',
        subject: 'পদার্থবিজ্ঞান',
        question: `${bnDigits(m)} কেজি ভরের কোনো বস্তুর ওপর বল প্রয়োগে ত্বরণ ${bnDigits(a)} m/s² হলে প্রযুক্ত বল কত?`,
        ...opts,
        explanation: `নিউটনের দ্বিতীয় সূত্র F = ma = ${bnDigits(m)} × ${bnDigits(a)} = ${bnDigits(f)} নিউটন।`,
      };
    }

    // Physics: V = I * R
    const current = 1 + Math.floor(rng() * 12);
    const res = 2 + Math.floor(rng() * 25);
    const id = `pp-vir-${current}-${res}`;
    if (excludedIds.has(id)) continue;
    const volt = current * res;
    const opts = buildNumericOptions(volt, [current, -current, res, 5, -5, 4], rng, (v) => `${bnDigits(v)} ভোল্ট`);
    return {
      id,
      classLevel: '৯ম–১০ম শ্রেণি',
      subject: 'পদার্থবিজ্ঞান',
      question: `${bnDigits(res)} ওহম রোধের মধ্য দিয়ে ${bnDigits(current)} অ্যাম্পিয়ার তড়িৎ প্রবাহিত হলে বিভব পার্থক্য কত?`,
      ...opts,
      explanation: `ওহমের সূত্র V = IR = ${bnDigits(current)} × ${bnDigits(res)} = ${bnDigits(volt)} ভোল্ট।`,
    };
  }
  return null;
}

/**
 * Returns `count` strictly unique NCTB MCQs avoiding every ID in `excludedIds`:
 * 1. Shuffles unseen static MCQs from `NCTB_DAILY_QUIZ_BANK` (never repeating within the round).
 * 2. Only if fewer than `count` static MCQs remain unseen in the active window, fills the
 *    remainder with mathematically verified, uniquely-ID'd procedural MCQs.
 */
export function getUniqueQuizQuestions(options: {
  seedKey: string;
  count?: number;
  excludedIds?: Set<string>;
}): DailyQuizQuestion[] {
  const count = options.count ?? 20;
  const rng = seededRandom(`reh-unique-quiz:${options.seedKey}`);
  const blockedIds = new Set<string>(options.excludedIds ?? []);
  const selectedTexts = new Set<string>();
  const result: DailyQuizQuestion[] = [];

  const unseenStatic = NCTB_DAILY_QUIZ_BANK.filter((q) => !blockedIds.has(q.id));
  shuffleInPlace(unseenStatic, rng);

  for (const q of unseenStatic) {
    if (result.length >= count) break;
    const textKey = q.question.trim().toLowerCase();
    if (blockedIds.has(q.id) || selectedTexts.has(textKey)) continue;
    result.push(q);
    blockedIds.add(q.id);
    selectedTexts.add(textKey);
  }

  // If unseen static pool is exhausted inside the active window (e.g., Super Admin 7-day window
  // or Pro user taking 12+ quizzes in one day), append unique verified procedural MCQs.
  let guard = 0;
  while (result.length < count && guard < count * 12) {
    guard += 1;
    const generated = generateSingleProceduralMcq(rng, blockedIds);
    if (!generated) continue;
    const textKey = generated.question.trim().toLowerCase();
    if (blockedIds.has(generated.id) || selectedTexts.has(textKey)) continue;
    result.push(generated);
    blockedIds.add(generated.id);
    selectedTexts.add(textKey);
  }

  return result;
}

/** Backwards-compatible wrapper for callers passing only a seedKey. */
export function getDailyQuizQuestions(seedKey: string, count = 20): DailyQuizQuestion[] {
  return getUniqueQuizQuestions({ seedKey, count });
}

export function loadLocalLearningProgress(): LearningProgressState {
  try {
    const raw = localStorage.getItem(LEARNING_PROGRESS_STORAGE_KEY);
    if (!raw) return { ...EMPTY_LEARNING_PROGRESS };
    const parsed = JSON.parse(raw) as Partial<LearningProgressState>;
    return {
      totalAttempts: Math.max(0, Number(parsed.totalAttempts) || 0),
      totalScore: Math.max(0, Number(parsed.totalScore) || 0),
      totalQuestions: Math.max(0, Number(parsed.totalQuestions) || 0),
      streakDays: Math.max(0, Number(parsed.streakDays) || 0),
      lastQuizDateKey: typeof parsed.lastQuizDateKey === 'string' ? parsed.lastQuizDateKey : '',
      attempts: Array.isArray(parsed.attempts) ? parsed.attempts.slice(0, 90) : [],
      savedQuestions: Array.isArray(parsed.savedQuestions) ? parsed.savedQuestions.slice(0, 120) : [],
    };
  } catch {
    return { ...EMPTY_LEARNING_PROGRESS };
  }
}

export function saveLocalLearningProgress(state: LearningProgressState): void {
  try {
    localStorage.setItem(LEARNING_PROGRESS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}
