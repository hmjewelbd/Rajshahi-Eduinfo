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

/** Returns YYYY-MM-DD in Asia/Dhaka timezone so every student sees the same daily quiz set. */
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

/** Deterministic PRNG (Mulberry32) seeded from date string or practice seed. */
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

export const NCTB_DAILY_QUIZ_BANK: DailyQuizQuestion[] = [
  // বাংলা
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

  // ইংরেজি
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

  // গণিত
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

  // পদার্থবিজ্ঞান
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

  // রসায়ন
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

  // জীববিজ্ঞান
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

  // তথ্য ও যোগাযোগ প্রযুক্তি (ICT)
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

  // বাংলাদেশ ও বিশ্বপরিচয়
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
];

/** Returns 20 varied NCTB MCQs deterministically seeded for the given dateKey (or practice seed). */
export function getDailyQuizQuestions(seedKey: string, count = 20): DailyQuizQuestion[] {
  const rng = seededRandom(`reh-daily-quiz:${seedKey}`);
  const copy = [...NCTB_DAILY_QUIZ_BANK];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, Math.min(count, copy.length));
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
