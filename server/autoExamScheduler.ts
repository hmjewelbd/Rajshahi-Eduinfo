import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export type AutoExamDifficulty = 'hard' | 'medium_hard';

export interface AutoExamQuestion {
  id: string;
  question: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
  subjectTag?: string;
}

export interface AutoExamRecord {
  id: string; // e.g. auto_20261226
  dateKey: string; // YYYY-MM-DD (Asia/Dhaka)
  title: string;
  classLevel: string;
  subject: string;
  topic: string;
  medium: 'bn';
  examDate: string;
  startTime: string; // HH:mm 24h Dhaka
  endTime: string; // HH:mm 24h Dhaka
  resultTime: string; // HH:mm 24h Dhaka
  startAtMs: number;
  endAtMs: number;
  resultAtMs: number;
  durationSec: number;
  totalMarks: number;
  difficulty: 'hard' | 'medium';
  difficultyLabel: string;
  isEnabled: boolean;
  isAutoScheduled: true;
  isCancelled: boolean;
  resultPublished: boolean;
  questionSource: 'online_ai' | 'manual';
  grounded: boolean;
  adminEdited: boolean;
  preparedAtMs: number;
  questions: AutoExamQuestion[];
  updatedBy?: string;
  updatedAtMs: number;
}

export interface AutoExamSettings {
  enabled: boolean;
  startTime: string; // default '22:00'
  endTime: string; // default '22:10'
  resultTime: string; // default '22:15'
  durationSec: number; // default 300 (5 min)
  questionCount: number; // default 20
  noticeMinutesBefore: number; // default 30
  defaultDifficulty: 'hard' | 'medium_hard';
  updatedAtMs: number;
}

export interface UsedQuestionFingerprint {
  hash: string;
  text: string;
  examId: string;
  dateKey: string;
  usedAtMs: number;
}

export interface AutoExamSubmission {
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
}

interface AutoExamStateFile {
  settings: AutoExamSettings;
  exams: Record<string, AutoExamRecord>;
  cancelledDateKeys: string[];
  recentQuestions: UsedQuestionFingerprint[];
}

interface AutoExamSubmissionsFile {
  submissions: AutoExamSubmission[];
}

export const AUTO_EXAM_TITLE = 'দৈনিক অনলাইন মেধা যাচাই পরীক্ষা';
export const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;
export const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
export const TEN_DAYS_MS = 10 * 24 * 60 * 60 * 1000;

export const AUTO_EXAM_CLASSES = [
  '৬ষ্ঠ শ্রেণি',
  '৭ম শ্রেণি',
  '৮ম শ্রেণি',
  '৯ম-১০ম (SSC)',
  '১১শ-১২শ (HSC)',
  'বিশ্ববিদ্যালয় ভর্তি',
] as const;

export const AUTO_EXAM_SUBJECTS = [
  'বাংলা',
  'বাংলাদেশ',
  'বাংলা সাহিত্য',
  'গণিত',
  'ইংরেজি',
  'বিজ্ঞান',
  'ICT',
  'সাধারণ জ্ঞান',
  'ইসলাম ধর্ম',
] as const;

const STATE_PATH = path.resolve(process.cwd(), 'server', 'autoExamState.json');
const SUBMISSIONS_PATH = path.resolve(process.cwd(), 'server', 'autoExamSubmissions.json');

const DEFAULT_SETTINGS: AutoExamSettings = {
  enabled: true,
  startTime: '22:00',
  endTime: '22:10',
  resultTime: '22:15',
  durationSec: 300,
  questionCount: 20,
  noticeMinutesBefore: 30,
  defaultDifficulty: 'medium_hard',
  updatedAtMs: Date.now(),
};

// Curated Bengali fallback bank (hard & medium-hard) across all 9 mixed subjects.
// Guarantees nightly 22:00 exams work reliably even if Gemini API is unavailable or rate-limited.
const CURATED_FALLBACK_BANK: Array<Omit<AutoExamQuestion, 'id'>> = [
  // বাংলা ও বাংলা সাহিত্য
  {
    subjectTag: 'বাংলা',
    question: '“রবীন্দ্রনাথ ঠাকুরের ‘গীতাঞ্জলি’ কাব্যের ইংরেজি অনুবাদ ‘Song Offerings’-এ ভূমিকা লিখেছিলেন কে?”',
    options: ['উইলিয়াম বাটলার ইয়েটস', 'এজরা পাউন্ড', 'টি. এস. এলিয়ট', 'রবার্ট ফ্রস্ট'],
    correctIndex: 0,
    explanation: '১৯১২ সালে প্রকাশিত Song Offerings-এর ভূমিকা লিখেন আইরিশ কবি ডব্লিউ. বি. ইয়েটস।',
  },
  {
    subjectTag: 'বাংলা সাহিত্য',
    question: 'কোনটি কাজী নজরুল ইসলামের ‘অগ্নিবীণা’ কাব্যগ্রন্থের প্রথম কবিতা?',
    options: ['বিদ্রোহী', 'প্রলয়োল্লাস', 'ধূমকেতু', 'কামাল পাশা'],
    correctIndex: 1,
    explanation: '১৯২২ সালে প্রকাশিত ‘অগ্নিবীণা’ কাব্যের প্রথম কবিতা ‘প্রলয়োল্লাস’ এবং দ্বিতীয় কবিতা ‘বিদ্রোহী’।',
  },
  {
    subjectTag: 'বাংলা',
    question: '‘সঞ্চয়িতা’ কোন সমাসের উদাহরণ?',
    options: ['কর্মধারয়', 'তৎপুরুষ', 'বহুব্রীহি', 'অব্যয়ীভাব'],
    correctIndex: 0,
    explanation: '“সঞ্চয়িতা” বলতে সঞ্চিত কবিতার সংকলন বোঝায়; ব্যাকরণে এটি কর্মধারয় বা কৃদন্ত রূপ (সম্ + চি + ত + আ)।',
  },
  {
    subjectTag: 'বাংলা',
    question: 'বাংলা ভাষায় ‘মৌলিক স্বরধ্বনি’ মোট কয়টি?',
    options: ['১১টি', '৯টি', '৭টি', '৬টি'],
    correctIndex: 2,
    explanation: 'বাংলায় মোট ৭টি মৌলিক স্বরধ্বনি রয়েছে: অ, আ, ই, উ, এ, ও, অ্যা।',
  },
  {
    subjectTag: 'বাংলা সাহিত্য',
    question: '‘লালসালু’ উপন্যাসটি প্রথম কত সালে প্রকাশিত হয়?',
    options: ['১৯৪৫', '১৯৪৮', '১৯৫২', '১৯৫৮'],
    correctIndex: 1,
    explanation: 'সৈয়দ ওয়ালীউল্লাহ্‌র কালজয়ী উপন্যাস ‘লালসালু’ ১৯৪৮ সালে প্রথম প্রকাশিত হয়।',
  },
  {
    subjectTag: 'বাংলা সাহিত্য',
    question: '‘চর্যাপদ’ কোন ছন্দে রচিত?',
    options: ['অক্ষরবৃত্ত', 'স্বরবৃত্ত', 'মাত্রাবৃত্ত', 'গদ্যছন্দ'],
    correctIndex: 2,
    explanation: 'বাংলা সাহিত্যের প্রাচীনতম নিদর্শন চর্যাপদের পদগুলো মূলত মাত্রাবৃত্ত ছন্দে রচিত।',
  },
  {
    subjectTag: 'বাংলা',
    question: '“যে নারীর স্বামী ও পুত্র নেই” — এক কথায় কী বলে?',
    options: ['বিধবা', 'অবীরা', 'অনূঢ়া', 'প্রোষিতভর্তৃকা'],
    correctIndex: 1,
    explanation: 'স্বামী ও পুত্রহীনা নারীকে এক কথায় ‘অবীরা’ বলা হয়।',
  },
  {
    subjectTag: 'বাংলা সাহিত্য',
    question: 'বাংলা সাহিত্যে ‘ভোরের পাখি’ নামে পরিচিত কে?',
    options: ['মাইকেল মধুসূদন দত্ত', 'বিহারীলাল চক্রবর্তী', 'রঙ্গলাল বন্দ্যোপাধ্যায়', 'কায়কোবাদ'],
    correctIndex: 1,
    explanation: 'রবীন্দ্রনাথ ঠাকুর কবি বিহারীলাল চক্রবর্তীকে ‘ভোরের পাখি’ আখ্যা দেন।',
  },
  {
    subjectTag: 'বাংলা',
    question: '‘সন্ধি’ শব্দের সঠিক সন্ধি-বিচ্ছেদ কোনটি?',
    options: ['সন্ + ধি', 'সম্ + ধি', 'সম + ধি', 'সন্ধ + ই'],
    correctIndex: 1,
    explanation: '‘ম’-এর পর ‘ধ’ থাকায় অনুস্বার/দন্ত্য-ন হয়েছে; তাই সঠিক বিচ্ছেদ সম্ + ধি।',
  },
  {
    subjectTag: 'বাংলা সাহিত্য',
    question: '‘বিষাদ-সিন্ধু’ উপন্যাসটি কয়টি পর্বে বিভক্ত?',
    options: ['২টি', '৩টি', '৪টি', '৫টি'],
    correctIndex: 1,
    explanation: 'মীর মশাররফ হোসেনের ‘বিষাদ-সিন্ধু’ ৩টি পর্বে (মহররম, উদ্ধার ও এজিদ-বধ) বিভক্ত।',
  },

  // বাংলাদেশ
  {
    subjectTag: 'বাংলাদেশ',
    question: '১৯৭১ সালের মুক্তিযুদ্ধকালে মুজিবনগর সরকারের অস্থায়ী রাষ্ট্রপতি কে ছিলেন?',
    options: ['তাজউদ্দীন আহমদ', 'সৈয়দ নজরুল ইসলাম', 'ক্যাপ্টেন এম. মনসুর আলী', 'এ. এইচ. এম. কামারুজ্জামান'],
    correctIndex: 1,
    explanation: 'বঙ্গবন্ধু শেখ মুজিবুর রহমানের অনুপস্থিতিতে সৈয়দ নজরুল ইসলাম অস্থায়ী রাষ্ট্রপতির দায়িত্ব পালন করেন।',
  },
  {
    subjectTag: 'বাংলাদেশ',
    question: 'বাংলাদেশের সংবিধানের কোন অনুচ্ছেদে ‘তথ্য ও বাক-স্বাধীনতার’ নিশ্চয়তা দেওয়া হয়েছে?',
    options: ['অনুচ্ছেদ ২৭', 'অনুচ্ছেদ ৩২', 'অনুচ্ছেদ ৩৯', 'অনুচ্ছেদ ৪৪'],
    correctIndex: 2,
    explanation: 'সংবিধানের ৩৯ নম্বর অনুচ্ছেদে চিন্তা ও বিবেকের স্বাধীনতা এবং বাক-স্বাধীনতার নিশ্চয়তা রয়েছে।',
  },
  {
    subjectTag: 'বাংলাদেশ',
    question: 'পদ্মা নদীর কোন স্থানে ‘হার্ডিঞ্জ ব্রিজ’ নির্মিত হয়েছে?',
    options: ['মাওয়া', 'পাকশী (ঈশ্বরদী)', 'দৌলতদিয়া', 'গোদাগাড়ী'],
    correctIndex: 1,
    explanation: '১৯১৫ সালে চালু হওয়া ঐতিহাসিক রেলসেতু হার্ডিঞ্জ ব্রিজ পাবনার ঈশ্বরদীর পাকশীতে অবস্থিত।',
  },
  {
    subjectTag: 'বাংলাদেশ',
    question: 'ঐতিহাসিক ৬ দফা কর্মসূচি ১৯৬৬ সালের কোন তারিখে লাহোরে উত্থাপিত হয়?',
    options: ['৫ ফেব্রুয়ারি', '২১ ফেব্রুয়ারি', '২৩ মার্চ', '৭ জুন'],
    correctIndex: 0,
    explanation: '১৯৬৬ সালের ৫ ফেব্রুয়ারি লাহোরে বিরোধী দলসমূহের সম্মেলনে ঐতিহাসিক ৬ দফা উত্থাপন করা হয়।',
  },
  {
    subjectTag: 'বাংলাদেশ',
    question: 'বাংলাদেশের একমাত্র পাহাড়ি দ্বীপ কোনটি?',
    options: ['সেন্টমার্টিন', 'সন্দ্বীপ', 'মহেশখালী', 'হাতিয়া'],
    correctIndex: 2,
    explanation: 'কক্সবাজারের মহেশখালী বাংলাদেশের একমাত্র পাহাড়ি দ্বীপ, যেখানে আদিনাথ মন্দির অবস্থিত।',
  },
  {
    subjectTag: 'বাংলাদেশ',
    question: 'বরেন্দ্র গবেষণা জাদুঘর রাজশাহীতে কোন সালে প্রতিষ্ঠিত হয়?',
    options: ['১৯০৫', '১৯১০', '১৯১৫', '১৯২০'],
    correctIndex: 1,
    explanation: '১৯১০ সালে রাজশাহীতে প্রতিষ্ঠিত বরেন্দ্র গবেষণা জাদুঘর বাংলাদেশের প্রাচীনতম জাদুঘর।',
  },
  {
    subjectTag: 'বাংলাদেশ',
    question: 'মুক্তিযুদ্ধের সময় রাজশাহী অঞ্চল প্রধানত কোন সেক্টরের অধীনে ছিল?',
    options: ['সেক্টর ৫', 'সেক্টর ৬', 'সেক্টর ৭', 'সেক্টর ৮'],
    correctIndex: 2,
    explanation: 'রাজশাহী, পাবনা, বগুড়া ও দিনাজপুরের দক্ষিণাংশ ৭ নম্বর সেক্টরের অন্তর্ভুক্ত ছিল।',
  },

  // গণিত
  {
    subjectTag: 'গণিত',
    question: 'যদি x + 1/x = 4 হয়, তবে x² + 1/x² এর মান কত?',
    options: ['১২', '১৪', '১৬', '১৮'],
    correctIndex: 1,
    explanation: 'x² + 1/x² = (x + 1/x)² - 2 = 4² - 2 = 16 - 2 = 14।',
  },
  {
    subjectTag: 'গণিত',
    question: 'একটি সমকোণী ত্রিভুজের অতিভুজ ১৩ সেমি এবং এক বাহু ৫ সেমি হলে, অপর বাহু ও ক্ষেত্রফল যথাক্রমে কত?',
    options: ['১২ সেমি ও ৩০ বর্গসেমি', '১২ সেমি ও ৬০ বর্গসেমি', '১০ সেমি ও ২৫ বর্গসেমি', '৮ সেমি ও ২০ বর্গসেমি'],
    correctIndex: 0,
    explanation: 'অপর বাহু = √(13² - 5²) = 12 সেমি; ক্ষেত্রফল = ½ × 5 × 12 = 30 বর্গসেমি।',
  },
  {
    subjectTag: 'গণিত',
    question: 'log₂(32) + log₃(9) এর মান কত?',
    options: ['৬', '৭', '৮', '৯'],
    correctIndex: 1,
    explanation: 'log₂(2⁵) + log₃(3²) = 5 + 2 = 7।',
  },
  {
    subjectTag: 'গণিত',
    question: 'দুটি ক্রমিক জোড় সংখ্যার বর্গের অন্তর ৫২ হলে সংখ্যা দুটি কী কী?',
    options: ['১০ ও ১২', '১২ ও ১৪', '১৪ ও ১৬', '১৬ ও ১৮'],
    correctIndex: 1,
    explanation: '(x+2)² - x² = 4x + 4 = 52 ⇒ 4x = 48 ⇒ x = 12; সংখ্যা দুটি ১২ ও ১৪।',
  },
  {
    subjectTag: 'গণিত',
    question: '১ থেকে ২০ পর্যন্ত মৌলিক সংখ্যাগুলোর যোগফল কত?',
    options: ['৭৫', '৭৭', '৭৯', '৮১'],
    correctIndex: 1,
    explanation: 'মৌলিক সংখ্যাগুলো: ২+৩+৫+৭+১১+১৩+১৭+১৯ = ৭৭।',
  },
  {
    subjectTag: 'গণিত',
    question: 'যদি sinθ = 3/5 এবং θ সূক্ষ্মকোণ হয়, তবে tanθ এর মান কত?',
    options: ['3/4', '4/3', '4/5', '5/4'],
    correctIndex: 0,
    explanation: 'cosθ = √(1 - 9/25) = 4/5, অতএব tanθ = sinθ/cosθ = 3/4।',
  },
  {
    subjectTag: 'গণিত',
    question: 'কোনো আসল ৫ বছরে সুদে-আসলে দ্বিগুণ হলে বার্ষিক সরল সুদের হার কত?',
    options: ['১৫%', '১৮%', '২০%', '২৫%'],
    correctIndex: 2,
    explanation: 'সুদ = আসল (P), তাই R = (100 × I)/(P × T) = (100 × P)/(P × 5) = ২০%।',
  },
  {
    subjectTag: 'গণিত',
    question: 'একটি সুষম ষড়ভুজের প্রতিটি অন্তঃকোণের পরিমাণ কত ডিগ্রি?',
    options: ['১০৮°', '১২০°', '১৩৫°', '১৪০°'],
    correctIndex: 1,
    explanation: 'অন্তঃকোণ = {(6-2) × 180°} / 6 = 720° / 6 = 120°।',
  },

  // ইংরেজি
  {
    subjectTag: 'ইংরেজি',
    question: 'Choose the correct sentence:',
    options: [
      'Scarcely had he reached the station than the train left.',
      'Scarcely had he reached the station when the train left.',
      'Scarcely he had reached the station when the train left.',
      'Scarcely did he reached the station when the train left.',
    ],
    correctIndex: 1,
    explanation: 'Correlative conjunction “Scarcely ... when” takes inversion (“had he reached”) followed by “when”.',
  },
  {
    subjectTag: 'ইংরেজি',
    question: 'What is the synonym of the word “Ephemeral”?',
    options: ['Eternal', 'Transitory', 'Rigid', 'Abundant'],
    correctIndex: 1,
    explanation: '“Ephemeral” means lasting for a very short time; “transitory” is its closest synonym.',
  },
  {
    subjectTag: 'ইংরেজি',
    question: 'Identify the correct passive voice: “Whom did you invite?”',
    options: [
      'Whom was invited by you?',
      'Who was invited by you?',
      'Who were invited by you?',
      'By whom you were invited?',
    ],
    correctIndex: 1,
    explanation: '“Whom” changes to subject “Who” in the passive form: “Who was invited by you?”',
  },
  {
    subjectTag: 'ইংরেজি',
    question: 'He is averse ___ telling a lie. (Fill in the blank)',
    options: ['from', 'of', 'to', 'with'],
    correctIndex: 2,
    explanation: 'The adjective “averse” is followed by the preposition “to”.',
  },
  {
    subjectTag: 'ইংরেজি',
    question: 'Which figure of speech is used in “The camel is the ship of the desert”?',
    options: ['Simile', 'Metaphor', 'Personification', 'Hyperbole'],
    correctIndex: 1,
    explanation: 'An implied comparison without “like” or “as” is a metaphor.',
  },
  {
    subjectTag: 'ইংরেজি',
    question: 'Choose the antonym of “Pragmatic”:',
    options: ['Practical', 'Realistic', 'Idealistic', 'Sensible'],
    correctIndex: 2,
    explanation: '“Pragmatic” means practical/realistic; its opposite is “idealistic”.',
  },
  {
    subjectTag: 'ইংরেজি',
    question: 'Neither the teacher nor the students ___ present yesterday.',
    options: ['was', 'were', 'is', 'has been'],
    correctIndex: 1,
    explanation: 'With “neither ... nor”, the verb agrees with the nearer subject (“students” → plural “were”).',
  },

  // বিজ্ঞান
  {
    subjectTag: 'বিজ্ঞান',
    question: 'কোন ভিটামিনের অভাবে রক্ত জমাট বাঁধতে বিলম্ব হয়?',
    options: ['ভিটামিন A', 'ভিটামিন C', 'ভিটামিন D', 'ভিটামিন K'],
    correctIndex: 3,
    explanation: 'ভিটামিন K লিভারে প্রোথ্রম্বিন তৈরিতে সহায়তা করে, যা রক্ত জমাট বাঁধার জন্য অপরিহার্য।',
  },
  {
    subjectTag: 'বিজ্ঞান',
    question: 'আলো যখন বায়ু থেকে কাঁচে প্রবেশ করে, তখন আলোর কোন বৈশিষ্ট্যটি অপরিবর্তিত থাকে?',
    options: ['বেগ', 'তরঙ্গদৈর্ঘ্য', 'কম্পাঙ্ক', 'দিক'],
    correctIndex: 2,
    explanation: 'প্রতিসরণের সময় মাধ্যম পরিবর্তনে আলোর বেগ ও তরঙ্গদৈর্ঘ্য বদলালেও কম্পাঙ্ক অপরিবর্তিত থাকে।',
  },
  {
    subjectTag: 'বিজ্ঞান',
    question: 'আধুনিক পর্যায় সারণিতে সবচেয়ে তড়িৎ-ঋণাত্মক (electronegative) মৌল কোনটি?',
    options: ['অক্সিজেন', 'ক্লোরিন', 'ফ্লোরিন', 'নাইট্রোজেন'],
    correctIndex: 2,
    explanation: 'পলিং স্কেলে ফ্লোরিনের তড়িৎ-ঋণাত্মকতার মান সর্বাধিক (৩.৯৮)।',
  },
  {
    subjectTag: 'বিজ্ঞান',
    question: 'মানবদেহের কোষ বিভাজনে ‘মাইটোসিস’ প্রক্রিয়ার কোন ধাপে ক্রোমোজোমগুলো বিষুবীয় অঞ্চলে অবস্থান করে?',
    options: ['প্রোফেজ', 'মেটাফেজ', 'অ্যানাফেজ', 'টেলোফেজ'],
    correctIndex: 1,
    explanation: 'মেটাফেজ ধাপে ক্রোমোজোমগুলো কোষের কেন্দ্র বরাবর বিষুবীয় তলে সাজানো থাকে।',
  },
  {
    subjectTag: 'বিজ্ঞান',
    question: 'নিচের কোনটি গ্রিনহাউস গ্যাস নয়?',
    options: ['মিথেন (CH₄)', 'কার্বন ডাই-অক্সাইড (CO₂)', 'নাইট্রোজেন (N₂)', 'জলীয় বাষ্প (H₂O)'],
    correctIndex: 2,
    explanation: 'বায়ুমণ্ডলের প্রধান উপাদান নাইট্রোজেন (N₂) অবলোহিত বিকিরণ শোষণ করে না, তাই এটি গ্রিনহাউস গ্যাস নয়।',
  },
  {
    subjectTag: 'বিজ্ঞান',
    question: 'একটি বস্তুর ভর ১০ কেজি এবং তার ওপর ২০ নিউটন বল প্রয়োগ করলে ত্বরণ কত হবে?',
    options: ['০.৫ মি./সে.²', '২ মি./সে.²', '১০ মি./সে.²', '২০০ মি./সে.²'],
    correctIndex: 1,
    explanation: 'নিউটনের ২য় সূত্র: F = ma ⇒ a = F/m = 20/10 = 2 মি./সে.²।',
  },
  {
    subjectTag: 'বিজ্ঞান',
    question: 'রক্তের pH মান সাধারণত কত থাকে?',
    options: ['৬.৩৫ – ৬.৪৫', '৭.০০ – ৭.১০', '৭.৩৫ – ৭.৪৫', '৮.০০ – ৮.২০'],
    correctIndex: 2,
    explanation: 'স্বাভাবিক মানব রক্ত সামান্য ক্ষারীয় এবং এর pH ৭.৩৫ থেকে ৭.৪৫-এর মধ্যে থাকে।',
  },

  // ICT
  {
    subjectTag: 'ICT',
    question: 'বাইনারি সংখ্যা (101101)₂ এর দশমিক (Decimal) মান কত?',
    options: ['৪১', '৪৩', '৪৫', '৪৭'],
    correctIndex: 2,
    explanation: '32 + 0 + 8 + 4 + 0 + 1 = 45।',
  },
  {
    subjectTag: 'ICT',
    question: 'কোন লজিক গেটটিকে ‘ইউনিভার্সাল গেট’ (Universal Gate) বলা হয়?',
    options: ['AND ও OR', 'NAND ও NOR', 'XOR ও XNOR', 'NOT ও AND'],
    correctIndex: 1,
    explanation: 'কেবল NAND অথবা কেবল NOR গেট দিয়েই অন্যান্য সকল মৌলিক লজিক গেট বাস্তবায়ন করা যায়।',
  },
  {
    subjectTag: 'ICT',
    question: 'HTML-এ হাইপারলিঙ্ক তৈরির জন্য কোন ট্যাগ ও অ্যাট্রিবিউট ব্যবহৃত হয়?',
    options: ['<link src="...">', '<a href="...">', '<url ref="...">', '<nav go="...">'],
    correctIndex: 1,
    explanation: 'অ্যাঙ্কর ট্যাগ <a> এবং href অ্যাট্রিবিউট দিয়ে হাইপারলিঙ্ক তৈরি করা হয়।',
  },
  {
    subjectTag: 'ICT',
    question: 'IPv4 অ্যাড্রেস মোট কত বিটের হয়ে থাকে?',
    options: ['১৬ বিট', '৩২ বিট', '৬৪ বিট', '১২৮ বিট'],
    correctIndex: 1,
    explanation: 'IPv4 হলো ৩২ বিটের অ্যাড্রেস (৪টি ৮-বিট অক্টেট), আর IPv6 হলো ১২৮ বিটের।',
  },
  {
    subjectTag: 'ICT',
    question: 'বুলিয়ান অ্যালজেব্রায় (A + A′) এবং (A · A′) এর মান যথাক্রমে কত?',
    options: ['0 এবং 1', '1 এবং 0', 'A এবং 0', '1 এবং A'],
    correctIndex: 1,
    explanation: 'পরিপূরক উপপাদ্য অনুযায়ী A + A′ = 1 এবং A · A′ = 0।',
  },
  {
    subjectTag: 'ICT',
    question: 'DBMS-এ কোন ‘Key’ একটি টেবিলের প্রতিটি রেকর্ডকে অদ্বিতীয়ভাবে (Uniquely) শনাক্ত করে?',
    options: ['Foreign Key', 'Primary Key', 'Secondary Key', 'Composite Flag'],
    correctIndex: 1,
    explanation: 'Primary Key কখনো NULL হয় না এবং টেবিলের প্রতিটি সারিকে অনন্যভাবে চিহ্নিত করে।',
  },
  {
    subjectTag: 'ICT',
    question: 'অপটিক্যাল ফাইবার ক্যাবলের মাধ্যমে ডেটা কোন নীতির ওপর ভিত্তি করে সঞ্চালিত হয়?',
    options: ['আলোর ব্যতিচার', 'আলোর পূর্ণ অভ্যন্তরীণ প্রতিফলন', 'আলোর সমবর্তন', 'আলোর অপবর্তন'],
    correctIndex: 1,
    explanation: 'কোরের প্রতিসরাঙ্ক ক্ল্যাডিংয়ের চেয়ে বেশি হওয়ায় পূর্ণ অভ্যন্তরীণ প্রতিফলনে আলো এগিয়ে যায়।',
  },

  // সাধারণ জ্ঞান
  {
    subjectTag: 'সাধারণ জ্ঞান',
    question: 'জাতিসংঘের নিরাপত্তা পরিষদের স্থায়ী সদস্য সংখ্যা কত এবং তাদের বিশেষ ক্ষমতা কী?',
    options: ['৪টি, ইম্পিচমেন্ট', '৫টি, ভেটো ক্ষমতা', '৬টি, ভেটো ক্ষমতা', '৭টি, অর্থায়ন'],
    correctIndex: 1,
    explanation: 'স্থায়ী ৫টি সদস্য (যুক্তরাষ্ট্র, যুক্তরাজ্য, ফ্রান্স, রাশিয়া ও চীন) ভেটো ক্ষমতার অধিকারী।',
  },
  {
    subjectTag: 'সাধারণ জ্ঞান',
    question: 'পৃথিবীর গভীরতম সমুদ্র খাত ‘মারিয়ানা ট্রেঞ্চ’ কোন মহাসাগরে অবস্থিত?',
    options: ['আটলান্টিক', 'ভারত মহাসাগর', 'প্রশান্ত মহাসাগর', 'উত্তর মহাসাগর'],
    correctIndex: 2,
    explanation: 'প্রশান্ত মহাসাগরে অবস্থিত মারিয়ানা ট্রেঞ্চের চ্যালেঞ্জার ডিপ গভীরতম স্থান (~১১ কিমি)।',
  },
  {
    subjectTag: 'সাধারণ জ্ঞান',
    question: 'নোবেল পুরস্কার প্রথম প্রদান শুরু হয় কোন সালে?',
    options: ['১৮৯৫', '১৯০০', '১৯০১', '১৯০৫'],
    correctIndex: 2,
    explanation: 'আলফ্রেড নোবেলের উইল অনুসারে ১৯০১ সাল থেকে নোবেল পুরস্কার প্রদান শুরু হয়।',
  },
  {
    subjectTag: 'সাধারণ জ্ঞান',
    question: 'কোন প্রণালী এশিয়া ও ইউরোপ মহাদেশকে পৃথক করেছে?',
    options: ['জিব্রাল্টার প্রণালী', 'বসফরাস প্রণালী', 'হরমুজ প্রণালী', 'মালাক্কা প্রণালী'],
    correctIndex: 1,
    explanation: 'তুরস্কের বসফরাস প্রণালী এশিয়া ও ইউরোপকে পৃথক করে এবং কৃষ্ণসাগর ও মর্মর সাগরকে যুক্ত করে।',
  },
  {
    subjectTag: 'সাধারণ জ্ঞান',
    question: 'বিশ্ব স্বাস্থ্য সংস্থার (WHO) সদর দপ্তর কোথায় অবস্থিত?',
    options: ['নিউইয়র্ক', 'প্যারিস', 'জেনেভা', 'ভিয়েনা'],
    correctIndex: 2,
    explanation: 'WHO-এর সদর দপ্তর সুইজারল্যান্ডের জেনেভায় অবস্থিত।',
  },
  {
    subjectTag: 'সাধারণ জ্ঞান',
    question: 'সৌরজগতের কোন গ্রহের ঘূর্ণন দিক অন্যান্য অধিকাংশ গ্রহের বিপরীত (পূর্ব থেকে পশ্চিমে)?',
    options: ['মঙ্গল', 'বৃহস্পতি', 'শুক্র', 'শনি'],
    correctIndex: 2,
    explanation: 'শুক্র (এবং ইউরেনাস) গ্রহ বিপরীতমুখী ঘূর্ণন দেখায়; ফলে শুক্রে সূর্য পশ্চিমে ওঠে।',
  },

  // ইসলাম ধর্ম
  {
    subjectTag: 'ইসলাম ধর্ম',
    question: 'পবিত্র কুরআনের কোন সূরায় কোনো ‘বিসমিল্লাহ’ নেই?',
    options: ['সূরা আনফাল', 'সূরা তাওবা', 'সূরা কাহাফ', 'সূরা ইউসুফ'],
    correctIndex: 1,
    explanation: 'সূরা তাওবা (নবম সূরা)-এর শুরুতে বিসমিল্লাহির রাহমানির রাহীম নেই।',
  },
  {
    subjectTag: 'ইসলাম ধর্ম',
    question: 'ইসলামের ইতিহাসে ‘হুদায়বিয়ার সন্ধি’ কোন হিজরিতে স্বাক্ষরিত হয়েছিল?',
    options: ['৪র্থ হিজরি', '৫ম হিজরি', '৬ষ্ঠ হিজরি', '৮ম হিজরি'],
    correctIndex: 2,
    explanation: '৬ষ্ঠ হিজরি (৬২৮ খ্রিস্টাব্দ)-এ মুসলিম ও মক্কার কুরাইশদের মধ্যে হুদায়বিয়ার সন্ধি স্বাক্ষরিত হয়।',
  },
  {
    subjectTag: 'ইসলাম ধর্ম',
    question: 'সিহাহ সিত্তাহ-র (ছয়টি বিশুদ্ধ হাদিসগ্রন্থ) প্রথম ও সর্বাধিক বিশুদ্ধ গ্রন্থ কোনটি?',
    options: ['সহীহ মুসলিম', 'সুনানে তিরমিযী', 'সহীহ বুখারী', 'সুনানে আবু দাউদ'],
    correctIndex: 2,
    explanation: 'ইমাম বুখারী (রহ.) সংকলিত ‘সহীহ বুখারী’ কুরআনের পর সর্বাধিক বিশুদ্ধ গ্রন্থ হিসেবে বিবেচিত।',
  },
  {
    subjectTag: 'ইসলাম ধর্ম',
    question: 'ইসলামে যাকাত ফরজ হওয়ার জন্য স্বর্ণের নিসাব পরিমাণ কত?',
    options: ['৫.৫ তোলা (ভরি)', '৭.৫ তোলা (ভরি)', '১০.৫ তোলা (ভরি)', '৫২.৫ তোলা (ভরি)'],
    correctIndex: 1,
    explanation: 'স্বর্ণের নিসাব সাড়ে সাত (৭.৫) তোলা বা ভরি এবং রৌপ্যের নিসাব সাড়ে বায়ান্ন (৫২.৫) তোলা।',
  },
  {
    subjectTag: 'ইসলাম ধর্ম',
    question: 'কোন সাহাবিকে ‘যুন-নূরাইন’ (দুই নূরের অধিকারী) উপাধি দেওয়া হয়েছিল?',
    options: ['হযরত আবু বকর (রা.)', 'হযরত উমর (রা.)', 'হযরত উসমান (রা.)', 'হযরত আলী (রা.)'],
    correctIndex: 2,
    explanation: 'রাসুল (সা.)-এর দুই কন্যা রুকাইয়্যা ও উম্মে কুলসুমকে পর্যায়ক্রমে বিবাহ করায় হযরত উসমান (রা.)-কে যুন-নূরাইন বলা হয়।',
  },
  {
    subjectTag: 'ইসলাম ধর্ম',
    question: 'পবিত্র কুরআনে সর্বমোট কয়টি মাক্কী ও কয়টি মাদানী সূরা রয়েছে (প্রসিদ্ধ মতানুসারে)?',
    options: ['৮৬টি মাক্কী, ২৮টি মাদানী', '৮০টি মাক্কী, ৩৪টি মাদানী', '৯০টি মাক্কী, ২৪টি মাদানী', '৭৬টি মাক্কী, ৩৮টি মাদানী'],
    correctIndex: 0,
    explanation: 'প্রসিদ্ধ মতানুসারে কুরআনের ১১৪টি সূরার মধ্যে ৮৬টি মাক্কী এবং ২৮টি মাদানী সূরা।',
  },
  {
    subjectTag: 'ইসলাম ধর্ম',
    question: 'তাকবীরে তাহরীমা ও কিরাআতের ক্ষেত্রে নামাযে মোট কয়টি ফরজ রয়েছে?',
    options: ['১১টি', '১৩টি', '১৪টি', '১৭টি'],
    correctIndex: 1,
    explanation: 'নামাযের বাইরে ৭টি (আহকাম) এবং ভেতরে ৬টি (আরকান) সহ মোট ১৩টি ফরজ রয়েছে।',
  },
];

// Additional varied backup questions (Bangladesh/Math/English/Science/ICT/Literature)
// ensures > 70 unique items so fallback alone covers multiple days without repeating
const EXTRA_FALLBACK_BANK: Array<Omit<AutoExamQuestion, 'id'>> = [
  {
    subjectTag: 'বাংলা সাহিত্য',
    question: '‘কবর’ কবিতাটি জসীমউদ্‌দীনের কোন কাব্যগ্রন্থের অন্তর্গত?',
    options: ['নকশী কাঁথার মাঠ', 'রাখালী', 'বালুচর', 'সোজন বাদিয়ার ঘাট'],
    correctIndex: 1,
    explanation: '‘কবর’ কবিতাটি কবি জসীমউদ্‌দীনের প্রথম কাব্যগ্রন্থ ‘রাখালী’ (১৯২৭)-এ সংকলিত হয়।',
  },
  {
    subjectTag: 'বাংলা',
    question: '‘দোলনচাঁপা’ শব্দের ‘দোলন’ কোন ধরনের পদ?',
    options: ['বিশেষ্য', 'বিশেষণ', 'সর্বনাম', 'অব্যয়'],
    correctIndex: 1,
    explanation: 'চাঁপা ফুলকে বিশেষিত করায় ‘দোলন’ এখানে নাম বিশেষণ।',
  },
  {
    subjectTag: 'বাংলাদেশ',
    question: 'বাংলাদেশের প্রথম জাতীয় সংসদ নির্বাচন কোন সালে অনুষ্ঠিত হয়?',
    options: ['১৯৭২', '১৯৭৩', '১৯৭৪', '১৯৭৫'],
    correctIndex: 1,
    explanation: '১৯৭৩ সালের ৭ মার্চ স্বাধীন বাংলাদেশের প্রথম জাতীয় সংসদ নির্বাচন অনুষ্ঠিত হয়।',
  },
  {
    subjectTag: 'গণিত',
    question: 'a + b = 7 এবং ab = 10 হলে (a - b)² এর মান কত?',
    options: ['৭', '৯', '১২', '১৫'],
    correctIndex: 1,
    explanation: '(a - b)² = (a + b)² - 4ab = 49 - 40 = 9।',
  },
  {
    subjectTag: 'গণিত',
    question: 'একটি বৃত্তের ব্যাসার্ধ দ্বিগুণ করলে তার ক্ষেত্রফল কত গুণ বৃদ্ধি পাবে?',
    options: ['২ গুণ', '৩ গুণ', '৪ গুণ', '৮ গুণ'],
    correctIndex: 2,
    explanation: 'ক্ষেত্রফল A = πr²; r দ্বিগুণ করলে A′ = π(2r)² = 4πr², অর্থাৎ ৪ গুণ হবে।',
  },
  {
    subjectTag: 'ইংরেজি',
    question: 'Which word is correctly spelt?',
    options: ['Accomodation', 'Accommodation', 'Acommodation', 'Accommodetion'],
    correctIndex: 1,
    explanation: '“Accommodation” has double “c” and double “m”.',
  },
  {
    subjectTag: 'বিজ্ঞান',
    question: 'ওজোন স্তর (Ozone Layer) বায়ুমণ্ডলের কোন স্তরে অবস্থিত?',
    options: ['ট্রপোস্ফিয়ার', 'স্ট্রাটোস্ফিয়ার', 'মেসোস্ফিয়ার', 'থার্মোস্ফিয়ার'],
    correctIndex: 1,
    explanation: 'সূর্যের ক্ষতিকর অতিবেগুনি রশ্মি শোষণকারী ওজোন স্তর স্ট্রাটোস্ফিয়ারে থাকে।',
  },
  {
    subjectTag: 'ICT',
    question: 'কোন নেটওয়ার্ক টপোলজিতে প্রতিটি নোড একটি কেন্দ্রীয় হাব বা সুইচের সাথে যুক্ত থাকে?',
    options: ['বাস টপোলজি', 'রিং টপোলজি', 'স্টার টপোলজি', 'মেশ টপোলজি'],
    correctIndex: 2,
    explanation: 'স্টার টপোলজিতে কেন্দ্রীয় হাব/সুইচের মাধ্যমে সব ডিভাইস যুক্ত থাকে।',
  },
  {
    subjectTag: 'সাধারণ জ্ঞান',
    question: 'আন্তর্জাতিক মাতৃভাষা দিবস হিসেবে ২১ ফেব্রুয়ারিকে ইউনেস্কো কবে স্বীকৃতি দেয়?',
    options: ['১৭ নভেম্বর ১৯৯৯', '২১ ফেব্রুয়ারি ২০০০', '১৬ ডিসেম্বর ১৯৯৮', '২৬ মার্চ ১৯৯৯'],
    correctIndex: 0,
    explanation: '১৯৯৯ সালের ১৭ নভেম্বর ইউনেস্কো ২১ ফেব্রুয়ারিকে আন্তর্জাতিক মাতৃভাষা দিবস ঘোষণা করে।',
  },
  {
    subjectTag: 'ইসলাম ধর্ম',
    question: 'আল্লাহর নিকট সবচেয়ে প্রিয় ইবাদতসমূহের অন্যতম ‘যাকাত’ শব্দের আভিধানিক অর্থ কী?',
    options: ['দান ও সাদাকা', 'পবিত্রতা ও বৃদ্ধি', 'সহায়তা ও সেবা', 'ক্ষমা ও তওবা'],
    correctIndex: 1,
    explanation: '‘যাকাত’ শব্দের আভিধানিক অর্থ পবিত্রতা, পরিশুদ্ধি ও ক্রমবৃদ্ধি।',
  },
  {
    subjectTag: 'বাংলা',
    question: 'কোনটি ‘অগ্নি’ শব্দের সমার্থক শব্দ নয়?',
    options: ['হুতাশন', 'বৈশ্বানর', 'অনিল', 'পাবক'],
    correctIndex: 2,
    explanation: '‘অনিল’ অর্থ বায়ু/বাতাস; বাকি তিনটি (হুতাশন, বৈশ্বানর, পাবক) অগ্নির সমার্থক।',
  },
  {
    subjectTag: 'বিজ্ঞান',
    question: 'শব্দের বেগ নিচের কোন মাধ্যমে সবচেয়ে বেশি?',
    options: ['শূন্যস্থান', 'বায়ু', 'পানি', 'কঠিন লোহা'],
    correctIndex: 3,
    explanation: 'কঠিন মাধ্যমের কণাগুলো ঘনভাবে সন্নিবেশিত থাকায় লোহায় শব্দের বেগ সবচেয়ে বেশি।',
  },
  {
    subjectTag: 'গণিত',
    question: 'একটি ক্লাসে ৩০ জন ছাত্রের গড় বয়স ১৪ বছর। শিক্ষকের বয়স যুক্ত হলে গড় ১ বছর বাড়ে। শিক্ষকের বয়স কত?',
    options: ['৪০ বছর', '৪৩ বছর', '৪৫ বছর', '৪৮ বছর'],
    correctIndex: 2,
    explanation: 'মোট = 31 × 15 - 30 × 14 = 465 - 420 = ৪৫ বছর।',
  },
  {
    subjectTag: 'ইংরেজি',
    question: '“Once in a blue moon” idiom means:',
    options: ['Every night', 'Very rarely', 'In moonlight', 'Always'],
    correctIndex: 1,
    explanation: '“Once in a blue moon” refers to something that happens very rarely.',
  },
  {
    subjectTag: 'ICT',
    question: 'কম্পিউটারের কোন মেমোরিটি ‘ভোলাটাইল’ (Volatile) অর্থাৎ বিদ্যুৎ চলে গেলে ডেটা মুছে যায়?',
    options: ['ROM', 'SSD', 'RAM', 'Hard Disk'],
    correctIndex: 2,
    explanation: 'RAM একটি অস্থায়ী (volatile) মেমোরি; বিদ্যুৎ বন্ধ হলে এতে থাকা তথ্য মুছে যায়।',
  },
  {
    subjectTag: 'বাংলাদেশ',
    question: 'বাংলাদেশের সংবিধান কার্যকর হয় কোন তারিখ থেকে?',
    options: ['৪ নভেম্বর ১৯৭২', '১৬ ডিসেম্বর ১৯৭২', '২৬ মার্চ ১৯৭৩', '১০ জানুয়ারি ১৯৭২'],
    correctIndex: 1,
    explanation: '৪ নভেম্বর ১৯৭২ গৃহীত হয়ে ১৬ ডিসেম্বর ১৯৭২ (প্রথম বিজয় দিবসে) সংবিধান কার্যকর হয়।',
  },
];

const FULL_FALLBACK_BANK = [...CURATED_FALLBACK_BANK, ...EXTRA_FALLBACK_BANK];

export type OnlineQuestionGeneratorFn = (params: {
  classLevel: string;
  subjects: string[];
  difficulty: 'hard' | 'medium_hard';
  count: number;
  avoidQuestions: string[];
}) => Promise<{ grounded: boolean; questions: AutoExamQuestion[] }>;

function ensureDirExists(filePath: string) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function normalizeQuestionText(text: string): string {
  return String(text || '')
    .toLowerCase()
    .replace(/[“”"'‘’`।.,!?;:()[\]{}\-_—–/\\|@#$%^&*+=~]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function hashQuestionText(text: string): string {
  return crypto.createHash('sha256').update(normalizeQuestionText(text)).digest('hex').slice(0, 24);
}

export function getDhakaNowParts(nowMs: number = Date.now()): {
  dateKey: string;
  hour: number;
  minute: number;
  second: number;
  minutesOfDay: number;
} {
  const shifted = new Date(nowMs + DHAKA_OFFSET_MS);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const d = String(shifted.getUTCDate()).padStart(2, '0');
  const hour = shifted.getUTCHours();
  const minute = shifted.getUTCMinutes();
  const second = shifted.getUTCSeconds();
  return {
    dateKey: `${y}-${m}-${d}`,
    hour,
    minute,
    second,
    minutesOfDay: hour * 60 + minute,
  };
}

export function dhakaDateAndTimeToMs(dateKey: string, timeHHmm: string): number {
  const dateParts = String(dateKey || '').split('-').map((n) => parseInt(n, 10));
  const timeParts = String(timeHHmm || '22:00').split(':').map((n) => parseInt(n, 10));
  const y = Number.isFinite(dateParts[0]) ? dateParts[0] : 2026;
  const mo = Number.isFinite(dateParts[1]) ? dateParts[1] : 1;
  const d = Number.isFinite(dateParts[2]) ? dateParts[2] : 1;
  const hh = Number.isFinite(timeParts[0]) ? Math.max(0, Math.min(23, timeParts[0])) : 22;
  const mm = Number.isFinite(timeParts[1]) ? Math.max(0, Math.min(59, timeParts[1])) : 0;
  return Date.UTC(y, mo - 1, d, hh, mm, 0, 0) - DHAKA_OFFSET_MS;
}

export function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map((n) => parseInt(n, 10));
  const utc = Date.UTC(y, (m || 1) - 1, (d || 1) + deltaDays, 12, 0, 0, 0);
  const dt = new Date(utc);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
    dt.getUTCDate()
  ).padStart(2, '0')}`;
}

export function dateKeyToExamId(dateKey: string): string {
  return `auto_${dateKey.replace(/-/g, '')}`;
}

function deterministicSeedInt(seedStr: string): number {
  const hex = crypto.createHash('sha256').update(seedStr).digest('hex').slice(0, 8);
  return parseInt(hex, 16) >>> 0;
}

function seededShuffle<T>(arr: readonly T[], seedStr: string): T[] {
  const out = [...arr];
  let state = deterministicSeedInt(seedStr) || 1;
  for (let i = out.length - 1; i > 0; i -= 1) {
    state = (state * 1664525 + 1013904223) >>> 0;
    const j = state % (i + 1);
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

export function pickDailyClassAndSubjects(dateKey: string): {
  classLevel: string;
  subjects: string[];
  subjectLabel: string;
  topicLabel: string;
  difficulty: 'hard' | 'medium';
  difficultyLabel: string;
} {
  const prevDateKey = shiftDateKey(dateKey, -1);
  const prevIdx = deterministicSeedInt(`class:${prevDateKey}`) % AUTO_EXAM_CLASSES.length;
  let classIdx = deterministicSeedInt(`class:${dateKey}`) % AUTO_EXAM_CLASSES.length;
  if (classIdx === prevIdx) {
    classIdx = (classIdx + 1) % AUTO_EXAM_CLASSES.length;
  }
  const classLevel = AUTO_EXAM_CLASSES[classIdx];

  // Rotate subject priority order deterministically, keeping ALL 9 core subjects in mixed paper
  const shuffledSubjects = seededShuffle(AUTO_EXAM_SUBJECTS, `subj:${dateKey}`);
  const highlightSubjects = shuffledSubjects.slice(0, 5);
  const difficultyRoll = deterministicSeedInt(`diff:${dateKey}`) % 2;
  const difficulty: 'hard' | 'medium' = difficultyRoll === 0 ? 'hard' : 'medium';
  const difficultyLabel = difficulty === 'hard' ? 'কঠিন' : 'মাঝারি কঠিন';

  return {
    classLevel,
    subjects: shuffledSubjects,
    subjectLabel: 'মিশ্র বিষয় (বাংলা, সাহিত্য, বাংলাদেশ, গণিত, ইংরেজি, বিজ্ঞান, ICT, সা. জ্ঞান, ইসলাম)',
    topicLabel: `প্রাধান্য: ${highlightSubjects.join(', ')} ও সব মিশ্র বিষয় — ${difficultyLabel} মান`,
    difficulty,
    difficultyLabel,
  };
}

function readState(): AutoExamStateFile {
  try {
    if (!fs.existsSync(STATE_PATH)) {
      return {
        settings: { ...DEFAULT_SETTINGS },
        exams: {},
        cancelledDateKeys: [],
        recentQuestions: [],
      };
    }
    const raw = fs.readFileSync(STATE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<AutoExamStateFile>;
    return {
      settings: {
        ...DEFAULT_SETTINGS,
        ...(parsed.settings || {}),
      },
      exams: parsed.exams && typeof parsed.exams === 'object' ? parsed.exams : {},
      cancelledDateKeys: Array.isArray(parsed.cancelledDateKeys) ? parsed.cancelledDateKeys : [],
      recentQuestions: Array.isArray(parsed.recentQuestions) ? parsed.recentQuestions : [],
    };
  } catch {
    return {
      settings: { ...DEFAULT_SETTINGS },
      exams: {},
      cancelledDateKeys: [],
      recentQuestions: [],
    };
  }
}

function writeState(state: AutoExamStateFile) {
  try {
    ensureDirExists(STATE_PATH);
    const tmp = `${STATE_PATH}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
    fs.renameSync(tmp, STATE_PATH);
  } catch (err) {
    console.error('AutoExam writeState error:', err);
  }
}

function readSubmissions(): AutoExamSubmissionsFile {
  try {
    if (!fs.existsSync(SUBMISSIONS_PATH)) return { submissions: [] };
    const raw = fs.readFileSync(SUBMISSIONS_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<AutoExamSubmissionsFile>;
    return {
      submissions: Array.isArray(parsed.submissions) ? parsed.submissions : [],
    };
  } catch {
    return { submissions: [] };
  }
}

function writeSubmissions(data: AutoExamSubmissionsFile) {
  try {
    ensureDirExists(SUBMISSIONS_PATH);
    const tmp = `${SUBMISSIONS_PATH}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmp, SUBMISSIONS_PATH);
  } catch (err) {
    console.error('AutoExam writeSubmissions error:', err);
  }
}

function pruneOldFingerprints(list: UsedQuestionFingerprint[], nowMs: number): UsedQuestionFingerprint[] {
  return list.filter((item) => item && item.hash && nowMs - Number(item.usedAtMs || 0) <= TEN_DAYS_MS);
}

export function getBlockedHashesLast7Days(
  state: AutoExamStateFile,
  nowMs: number,
  excludeExamId?: string
): Set<string> {
  const blocked = new Set<string>();
  for (const item of state.recentQuestions) {
    if (excludeExamId && item.examId === excludeExamId) continue;
    if (nowMs - Number(item.usedAtMs || 0) < SEVEN_DAYS_MS) {
      blocked.add(item.hash);
    }
  }
  return blocked;
}

function getBlockedTextsLast7Days(
  state: AutoExamStateFile,
  nowMs: number,
  excludeExamId?: string
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of state.recentQuestions) {
    if (excludeExamId && item.examId === excludeExamId) continue;
    if (nowMs - Number(item.usedAtMs || 0) < SEVEN_DAYS_MS && item.text && !seen.has(item.hash)) {
      seen.add(item.hash);
      out.push(item.text);
    }
  }
  return out;
}

function buildFallbackQuestions(
  targetCount: number,
  blockedHashes: Set<string>,
  seedStr: string
): AutoExamQuestion[] {
  const shuffled = seededShuffle(FULL_FALLBACK_BANK, `fb:${seedStr}`);
  const picked: AutoExamQuestion[] = [];
  const usedInBatch = new Set<string>();

  // Pass 1: strictly exclude any question used within last 7 days
  for (const q of shuffled) {
    if (picked.length >= targetCount) break;
    const h = hashQuestionText(q.question);
    if (blockedHashes.has(h) || usedInBatch.has(h)) continue;
    usedInBatch.add(h);
    picked.push({
      ...q,
      id: `auto-fb-${seedStr}-${picked.length + 1}`,
    });
  }

  // Pass 2: if an unusually high number of consecutive fallback-only runs exhausted 7-day reserve,
  // still pick unique items from the oldest fallback bank so the exam never crashes empty
  if (picked.length < targetCount) {
    for (const q of shuffled) {
      if (picked.length >= targetCount) break;
      const h = hashQuestionText(q.question);
      if (usedInBatch.has(h)) continue;
      usedInBatch.add(h);
      picked.push({
        ...q,
        id: `auto-fb-${seedStr}-${picked.length + 1}`,
      });
    }
  }

  return picked;
}

function buildSkeletonExam(dateKey: string, settings: AutoExamSettings, isCancelled: boolean): AutoExamRecord {
  const meta = pickDailyClassAndSubjects(dateKey);
  const startAtMs = dhakaDateAndTimeToMs(dateKey, settings.startTime);
  const endAtMs = dhakaDateAndTimeToMs(dateKey, settings.endTime);
  const resultAtMs = dhakaDateAndTimeToMs(dateKey, settings.resultTime);
  const nowMs = Date.now();
  return {
    id: dateKeyToExamId(dateKey),
    dateKey,
    title: AUTO_EXAM_TITLE,
    classLevel: meta.classLevel,
    subject: meta.subjectLabel,
    topic: meta.topicLabel,
    medium: 'bn',
    examDate: dateKey,
    startTime: settings.startTime,
    endTime: settings.endTime,
    resultTime: settings.resultTime,
    startAtMs,
    endAtMs,
    resultAtMs,
    durationSec: settings.durationSec,
    totalMarks: settings.questionCount,
    difficulty: meta.difficulty,
    difficultyLabel: meta.difficultyLabel,
    isEnabled: settings.enabled && !isCancelled,
    isAutoScheduled: true,
    isCancelled,
    resultPublished: nowMs >= resultAtMs,
    questionSource: 'online_ai',
    grounded: false,
    adminEdited: false,
    preparedAtMs: 0,
    questions: [],
    updatedAtMs: nowMs,
  };
}

let inFlightPrepDateKey: string | null = null;
let generatorFnRef: OnlineQuestionGeneratorFn | null = null;
let schedulerInterval: NodeJS.Timeout | null = null;

function isValidTimeHHmm(val: unknown): val is string {
  return typeof val === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(val.trim());
}

export function stripQuestionsForStudent(
  exam: AutoExamRecord,
  nowMs: number = Date.now()
): AutoExamRecord {
  const isResultReleased = exam.resultPublished || nowMs >= exam.resultAtMs;
  const hasStarted = nowMs >= exam.startAtMs;

  if (!hasStarted) {
    return {
      ...exam,
      resultPublished: isResultReleased,
      questions: [],
    };
  }

  if (!isResultReleased) {
    return {
      ...exam,
      resultPublished: false,
      questions: exam.questions.map((q) => ({
        id: q.id,
        question: q.question,
        options: q.options,
        correctIndex: 0, // masked — graded authoritatively on server
        explanation: '',
        subjectTag: q.subjectTag,
      })),
    };
  }

  return {
    ...exam,
    resultPublished: true,
  };
}

function recordFingerprints(
  state: AutoExamStateFile,
  examId: string,
  dateKey: string,
  questions: AutoExamQuestion[],
  usedAtMs: number
) {
  const existingWithoutThisExam = state.recentQuestions.filter((item) => item.examId !== examId);
  const newEntries: UsedQuestionFingerprint[] = questions.map((q) => ({
    hash: hashQuestionText(q.question),
    text: q.question.slice(0, 180),
    examId,
    dateKey,
    usedAtMs,
  }));
  state.recentQuestions = pruneOldFingerprints([...existingWithoutThisExam, ...newEntries], usedAtMs);
}

export async function prepareAutoExamForDate(
  dateKey: string,
  options?: { forceRegenerate?: boolean; generator?: OnlineQuestionGeneratorFn }
): Promise<AutoExamRecord> {
  const force = Boolean(options?.forceRegenerate);
  const generator = options?.generator || generatorFnRef;
  const nowMs = Date.now();
  const state = readState();
  const examId = dateKeyToExamId(dateKey);
  const isCancelled = state.cancelledDateKeys.includes(dateKey);
  const existing = state.exams[dateKey];

  if (!force && existing && existing.questions.length >= 15) {
    // Make sure resultPublished reflects current time automatically
    if (nowMs >= existing.resultAtMs && !existing.resultPublished) {
      existing.resultPublished = true;
      existing.updatedAtMs = nowMs;
      writeState(state);
    }
    return existing;
  }

  if (inFlightPrepDateKey === dateKey && existing) {
    return existing;
  }

  inFlightPrepDateKey = dateKey;
  try {
    const base = existing
      ? { ...existing }
      : buildSkeletonExam(dateKey, state.settings, isCancelled);
    const meta = pickDailyClassAndSubjects(dateKey);
    const blockedHashes = getBlockedHashesLast7Days(state, nowMs, examId);
    const blockedTexts = getBlockedTextsLast7Days(state, nowMs, examId);
    const targetCount = Math.max(10, Math.min(30, state.settings.questionCount || 20));

    let collected: AutoExamQuestion[] = [];
    let grounded = false;
    let source: 'online_ai' | 'manual' = 'online_ai';

    if (generator) {
      try {
        const result = await generator({
          classLevel: base.classLevel || meta.classLevel,
          subjects: meta.subjects,
          difficulty: state.settings.defaultDifficulty || 'medium_hard',
          count: targetCount,
          avoidQuestions: blockedTexts.slice(-60),
        });
        grounded = result.grounded;
        const batchSet = new Set<string>();
        for (const q of result.questions || []) {
          const text = String(q.question || '').trim();
          if (text.length < 6) continue;
          const h = hashQuestionText(text);
          if (blockedHashes.has(h) || batchSet.has(h)) continue;
          batchSet.add(h);
          collected.push({
            id: q.id || `auto-ai-${dateKey}-${collected.length + 1}`,
            question: text,
            options: q.options,
            correctIndex: q.correctIndex,
            explanation: String(q.explanation || 'পাঠ্যবইয়ের সংশ্লিষ্ট অধ্যায় পর্যালোচনা করুন।').trim(),
            subjectTag: q.subjectTag,
          });
          if (collected.length >= targetCount) break;
        }
      } catch (err) {
        console.error('AutoExam online generation failed, using curated fallback:', err);
      }
    }

    if (collected.length < targetCount) {
      const needed = targetCount - collected.length;
      const extendedBlocked = new Set<string>(blockedHashes);
      for (const q of collected) extendedBlocked.add(hashQuestionText(q.question));
      const extras = buildFallbackQuestions(needed, extendedBlocked, `${dateKey}-${force ? nowMs : 'std'}`);
      collected = [...collected, ...extras].slice(0, targetCount);
    }

    const updated: AutoExamRecord = {
      ...base,
      id: examId,
      dateKey,
      title: base.title || AUTO_EXAM_TITLE,
      classLevel: base.classLevel || meta.classLevel,
      subject: base.subject || meta.subjectLabel,
      topic: base.topic || meta.topicLabel,
      difficulty: base.difficulty || meta.difficulty,
      difficultyLabel: base.difficultyLabel || meta.difficultyLabel,
      totalMarks: collected.length,
      isCancelled,
      isEnabled: state.settings.enabled && !isCancelled,
      resultPublished: nowMs >= base.resultAtMs,
      questionSource: source,
      grounded,
      preparedAtMs: nowMs,
      questions: collected,
      updatedAtMs: nowMs,
    };

    const freshState = readState();
    freshState.exams[dateKey] = updated;
    recordFingerprints(freshState, examId, dateKey, collected, nowMs);
    writeState(freshState);

    return updated;
  } finally {
    if (inFlightPrepDateKey === dateKey) {
      inFlightPrepDateKey = null;
    }
  }
}

export function ensureAutoExamsMaterialized(nowMs: number = Date.now()): {
  state: AutoExamStateFile;
  todayKey: string;
  tomorrowKey: string;
} {
  const state = readState();
  const dhakaNow = getDhakaNowParts(nowMs);
  const todayKey = dhakaNow.dateKey;
  const tomorrowKey = shiftDateKey(todayKey, 1);
  let dirty = false;

  for (const key of [todayKey, tomorrowKey]) {
    const cancelled = state.cancelledDateKeys.includes(key);
    if (!state.exams[key]) {
      state.exams[key] = buildSkeletonExam(key, state.settings, cancelled);
      dirty = true;
    } else {
      const rec = state.exams[key];
      const shouldEnable = state.settings.enabled && !cancelled;
      if (rec.isCancelled !== cancelled || rec.isEnabled !== shouldEnable) {
        rec.isCancelled = cancelled;
        rec.isEnabled = shouldEnable;
        dirty = true;
      }
      if (nowMs >= rec.resultAtMs && !rec.resultPublished) {
        rec.resultPublished = true;
        dirty = true;
      }
    }
  }

  const pruned = pruneOldFingerprints(state.recentQuestions, nowMs);
  if (pruned.length !== state.recentQuestions.length) {
    state.recentQuestions = pruned;
    dirty = true;
  }

  if (dirty) writeState(state);
  return { state, todayKey, tomorrowKey };
}

export function getPublicAutoSchedule(nowMs: number = Date.now()) {
  const { state, todayKey, tomorrowKey } = ensureAutoExamsMaterialized(nowMs);
  const todayExam = state.exams[todayKey];
  const tomorrowExam = state.exams[tomorrowKey];

  // If today's exam hasn't finished releasing results yet (and isn't cancelled), keep it active.
  // The exact moment resultAtMs passes, immediately roll over currentExam to tomorrow's 22:00 exam!
  const todayStillPending =
    state.settings.enabled &&
    !todayExam.isCancelled &&
    nowMs < todayExam.resultAtMs;

  const activeExamRaw = todayStillPending ? todayExam : tomorrowExam;
  const activeExam = stripQuestionsForStudent(activeExamRaw, nowMs);

  const msUntilStart = activeExamRaw.startAtMs - nowMs;
  const noticeWindowMs = (state.settings.noticeMinutesBefore || 30) * 60_000;
  const isPreExamNoticeWindow =
    state.settings.enabled &&
    !activeExamRaw.isCancelled &&
    msUntilStart > 0 &&
    msUntilStart <= noticeWindowMs;

  // Completed auto exams (results already released) for the "ফলাফল" tab
  const completedExams: AutoExamRecord[] = Object.values(state.exams)
    .filter((ex) => !ex.isCancelled && (ex.resultPublished || nowMs >= ex.resultAtMs) && ex.questions.length > 0)
    .sort((a, b) => b.resultAtMs - a.resultAtMs)
    .slice(0, 7)
    .map((ex) => stripQuestionsForStudent(ex, nowMs));

  const subData = readSubmissions();
  const countMap = new Map<string, number>();
  for (const s of subData.submissions) {
    countMap.set(s.examId, (countMap.get(s.examId) || 0) + 1);
  }

  return {
    serverNowMs: nowMs,
    settings: state.settings,
    todayDateKey: todayKey,
    currentAutoExam: state.settings.enabled ? activeExam : null,
    todayExamMeta: {
      id: todayExam.id,
      dateKey: todayExam.dateKey,
      classLevel: todayExam.classLevel,
      subject: todayExam.subject,
      startAtMs: todayExam.startAtMs,
      endAtMs: todayExam.endAtMs,
      resultAtMs: todayExam.resultAtMs,
      isCancelled: todayExam.isCancelled,
      isEnabled: todayExam.isEnabled,
      resultPublished: todayExam.resultPublished || nowMs >= todayExam.resultAtMs,
      questionCount: todayExam.questions.length,
      submissionCount: countMap.get(todayExam.id) || 0,
    },
    completedAutoExams: completedExams.map((ex) => ({
      ...ex,
      submissionCount: countMap.get(ex.id) || 0,
    })),
    isPreExamNoticeWindow,
  };
}

export function getAdminAutoOverview(nowMs: number = Date.now()) {
  const { state, todayKey, tomorrowKey } = ensureAutoExamsMaterialized(nowMs);
  const todayExam = state.exams[todayKey];
  const tomorrowExam = state.exams[tomorrowKey];
  const subData = readSubmissions();

  const countMap = new Map<string, number>();
  for (const s of subData.submissions) {
    countMap.set(s.examId, (countMap.get(s.examId) || 0) + 1);
  }

  const noticeWindowMs = (state.settings.noticeMinutesBefore || 30) * 60_000;
  const activeTarget = !todayExam.isCancelled && nowMs < todayExam.endAtMs ? todayExam : tomorrowExam;
  const msUntilStart = activeTarget.startAtMs - nowMs;
  const isPreExamNoticeWindow =
    state.settings.enabled &&
    !activeTarget.isCancelled &&
    msUntilStart > 0 &&
    msUntilStart <= noticeWindowMs;

  const active7DayFingerprints = state.recentQuestions.filter(
    (item) => nowMs - Number(item.usedAtMs || 0) < SEVEN_DAYS_MS
  ).length;

  return {
    serverNowMs: nowMs,
    settings: state.settings,
    todayDateKey: todayKey,
    tomorrowDateKey: tomorrowKey,
    isPreExamNoticeWindow,
    msUntilNextStart: Math.max(0, msUntilStart),
    active7DayUniqueQuestionsCount: active7DayFingerprints,
    todayExam: {
      ...todayExam,
      submissionCount: countMap.get(todayExam.id) || 0,
    },
    tomorrowExam: {
      ...tomorrowExam,
      submissionCount: countMap.get(tomorrowExam.id) || 0,
    },
  };
}

export function updateAutoExamSettings(patch: Partial<AutoExamSettings>) {
  const state = readState();
  const next: AutoExamSettings = {
    ...state.settings,
    enabled: typeof patch.enabled === 'boolean' ? patch.enabled : state.settings.enabled,
    startTime: isValidTimeHHmm(patch.startTime) ? patch.startTime.trim() : state.settings.startTime,
    endTime: isValidTimeHHmm(patch.endTime) ? patch.endTime.trim() : state.settings.endTime,
    resultTime: isValidTimeHHmm(patch.resultTime) ? patch.resultTime.trim() : state.settings.resultTime,
    durationSec:
      typeof patch.durationSec === 'number' && patch.durationSec >= 60 && patch.durationSec <= 3600
        ? Math.round(patch.durationSec)
        : state.settings.durationSec,
    questionCount:
      typeof patch.questionCount === 'number' && patch.questionCount >= 10 && patch.questionCount <= 30
        ? Math.round(patch.questionCount)
        : state.settings.questionCount,
    noticeMinutesBefore:
      typeof patch.noticeMinutesBefore === 'number' &&
      patch.noticeMinutesBefore >= 5 &&
      patch.noticeMinutesBefore <= 120
        ? Math.round(patch.noticeMinutesBefore)
        : state.settings.noticeMinutesBefore,
    defaultDifficulty:
      patch.defaultDifficulty === 'hard' || patch.defaultDifficulty === 'medium_hard'
        ? patch.defaultDifficulty
        : state.settings.defaultDifficulty,
    updatedAtMs: Date.now(),
  };

  state.settings = next;

  // Propagate schedule time changes to non-admin-edited upcoming exams
  const nowMs = Date.now();
  for (const rec of Object.values(state.exams)) {
    if (!rec.adminEdited && nowMs < rec.startAtMs) {
      rec.startTime = next.startTime;
      rec.endTime = next.endTime;
      rec.resultTime = next.resultTime;
      rec.startAtMs = dhakaDateAndTimeToMs(rec.dateKey, next.startTime);
      rec.endAtMs = dhakaDateAndTimeToMs(rec.dateKey, next.endTime);
      rec.resultAtMs = dhakaDateAndTimeToMs(rec.dateKey, next.resultTime);
      rec.durationSec = next.durationSec;
      rec.isEnabled = next.enabled && !rec.isCancelled;
      rec.updatedAtMs = nowMs;
    } else if (nowMs < rec.endAtMs) {
      rec.isEnabled = next.enabled && !rec.isCancelled;
      rec.updatedAtMs = nowMs;
    }
  }

  writeState(state);
  return getAdminAutoOverview(nowMs);
}

export function overrideAutoExamForDate(params: {
  dateKey: string;
  adminEmail: string;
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
  questions?: AutoExamQuestion[];
}) {
  const { state } = ensureAutoExamsMaterialized();
  const dateKey = /^\d{4}-\d{2}-\d{2}$/.test(params.dateKey)
    ? params.dateKey
    : getDhakaNowParts().dateKey;
  const nowMs = Date.now();
  const existing = state.exams[dateKey] || buildSkeletonExam(dateKey, state.settings, false);

  if (typeof params.isCancelled === 'boolean') {
    const set = new Set(state.cancelledDateKeys);
    if (params.isCancelled) set.add(dateKey);
    else set.delete(dateKey);
    state.cancelledDateKeys = Array.from(set);
    existing.isCancelled = params.isCancelled;
    existing.isEnabled = state.settings.enabled && !params.isCancelled;
  }

  if (typeof params.title === 'string' && params.title.trim()) {
    existing.title = params.title.trim().slice(0, 120);
  }
  if (typeof params.classLevel === 'string' && params.classLevel.trim()) {
    existing.classLevel = params.classLevel.trim().slice(0, 80);
  }
  if (typeof params.subject === 'string' && params.subject.trim()) {
    existing.subject = params.subject.trim().slice(0, 140);
  }
  if (typeof params.topic === 'string' && params.topic.trim()) {
    existing.topic = params.topic.trim().slice(0, 220);
  }
  if (isValidTimeHHmm(params.startTime)) existing.startTime = params.startTime.trim();
  if (isValidTimeHHmm(params.endTime)) existing.endTime = params.endTime.trim();
  if (isValidTimeHHmm(params.resultTime)) existing.resultTime = params.resultTime.trim();

  existing.startAtMs = dhakaDateAndTimeToMs(dateKey, existing.startTime);
  existing.endAtMs = dhakaDateAndTimeToMs(dateKey, existing.endTime);
  existing.resultAtMs = dhakaDateAndTimeToMs(dateKey, existing.resultTime);

  if (typeof params.durationSec === 'number' && params.durationSec >= 60 && params.durationSec <= 3600) {
    existing.durationSec = Math.round(params.durationSec);
  }
  if (params.difficulty === 'hard' || params.difficulty === 'medium') {
    existing.difficulty = params.difficulty;
    existing.difficultyLabel = params.difficulty === 'hard' ? 'কঠিন' : 'মাঝারি কঠিন';
  }
  if (Array.isArray(params.questions) && params.questions.length >= 5) {
    const cleaned: AutoExamQuestion[] = params.questions
      .slice(0, 40)
      .map((q, idx) => ({
        id: String(q.id || `auto-edit-${dateKey}-${idx + 1}`).slice(0, 64),
        question: String(q.question || '').trim().slice(0, 500),
        options: [
          String(q.options?.[0] || '').trim().slice(0, 220),
          String(q.options?.[1] || '').trim().slice(0, 220),
          String(q.options?.[2] || '').trim().slice(0, 220),
          String(q.options?.[3] || '').trim().slice(0, 220),
        ] as [string, string, string, string],
        correctIndex: (
          Number.isInteger(Number(q.correctIndex)) && Number(q.correctIndex) >= 0 && Number(q.correctIndex) <= 3
            ? Number(q.correctIndex)
            : 0
        ) as 0 | 1 | 2 | 3,
        explanation: String(q.explanation || '').trim().slice(0, 450),
        subjectTag: q.subjectTag ? String(q.subjectTag).trim().slice(0, 40) : undefined,
      }))
      .filter((q) => q.question.length >= 4);

    if (cleaned.length >= 5) {
      existing.questions = cleaned;
      existing.totalMarks = cleaned.length;
      existing.questionSource = 'manual';
      recordFingerprints(state, existing.id, dateKey, cleaned, nowMs);
    }
  }

  existing.adminEdited = true;
  existing.updatedBy = params.adminEmail;
  existing.updatedAtMs = nowMs;
  state.exams[dateKey] = existing;
  writeState(state);

  return getAdminAutoOverview(nowMs);
}

export function publishAutoExamResultNow(dateKey: string, adminEmail: string) {
  const { state } = ensureAutoExamsMaterialized();
  const exam = state.exams[dateKey];
  if (!exam) return null;
  const nowMs = Date.now();
  exam.resultPublished = true;
  exam.resultAtMs = Math.min(exam.resultAtMs, nowMs);
  exam.updatedBy = adminEmail;
  exam.updatedAtMs = nowMs;
  writeState(state);
  return getAdminAutoOverview(nowMs);
}

export function submitAutoExam(params: {
  examId: string;
  studentName: string;
  mobile: string;
  studentClass: string;
  answers: number[];
  durationSec: number;
}): { ok: boolean; error?: string; status?: number; submission?: { score: number; totalMarks: number; submittedAtMs: number; resultAtMs: number } } {
  const nowMs = Date.now();
  const { state } = ensureAutoExamsMaterialized(nowMs);
  const exam = Object.values(state.exams).find((ex) => ex.id === params.examId);
  if (!exam) {
    return { ok: false, status: 404, error: 'নির্ধারিত অটো পরীক্ষাটি পাওয়া যায়নি।' };
  }
  if (!state.settings.enabled || exam.isCancelled) {
    return { ok: false, status: 400, error: 'আজকের অটো পরীক্ষাটি বাতিল বা স্থগিত রয়েছে।' };
  }
  if (nowMs < exam.startAtMs) {
    return { ok: false, status: 400, error: 'পরীক্ষা এখনো শুরু হয়নি।' };
  }
  if (nowMs > exam.endAtMs + 60_000) {
    return { ok: false, status: 400, error: 'পরীক্ষার নির্ধারিত সময় শেষ হয়ে গেছে।' };
  }
  if (exam.questions.length === 0) {
    return { ok: false, status: 503, error: 'প্রশ্নপত্র প্রস্তুত হয়নি, অনুগ্রহ করে একটু পর চেষ্টা করুন।' };
  }

  const name = String(params.studentName || '').trim().slice(0, 80);
  const mobile = String(params.mobile || '').replace(/\D/g, '').slice(0, 11);
  const studentClass = String(params.studentClass || '').trim().slice(0, 60);

  if (name.length < 2) {
    return { ok: false, status: 400, error: 'অনুগ্রহ করে আপনার পূর্ণ নাম লিখুন।' };
  }
  if (!/^01[3-9][0-9]{8}$/.test(mobile)) {
    return { ok: false, status: 400, error: 'সঠিক ১১ ডিজিটের বাংলাদেশি মোবাইল নম্বর দিন (01XXXXXXXXX)।' };
  }

  const subData = readSubmissions();
  const already = subData.submissions.find(
    (s) => s.examId === exam.id && s.mobile === mobile
  );
  if (already) {
    return {
      ok: false,
      status: 409,
      error: 'এই মোবাইল নম্বর থেকে ইতিমধ্যেই এই পরীক্ষায় উত্তরপত্র জমা দেওয়া হয়েছে।',
    };
  }

  const safeAnswers = exam.questions.map((_, i) => {
    const val = Number(params.answers?.[i]);
    return Number.isInteger(val) && val >= 0 && val <= 3 ? val : -1;
  });

  let score = 0;
  exam.questions.forEach((q, idx) => {
    if (safeAnswers[idx] === q.correctIndex) score += 1;
  });

  const safeDuration = Math.max(
    1,
    Math.min(exam.durationSec || 300, Math.round(Number(params.durationSec) || 1))
  );

  const entry: AutoExamSubmission = {
    id: `asub_${exam.id}_${crypto.randomBytes(4).toString('hex')}`,
    examId: exam.id,
    examTitle: exam.title,
    classLevel: exam.classLevel,
    subject: exam.subject,
    studentName: name,
    mobile,
    studentClass: studentClass || exam.classLevel,
    answers: safeAnswers,
    score,
    totalMarks: exam.questions.length,
    durationSec: safeDuration,
    submittedAtMs: nowMs,
  };

  subData.submissions.push(entry);
  writeSubmissions(subData);

  return {
    ok: true,
    submission: {
      score: entry.score,
      totalMarks: entry.totalMarks,
      submittedAtMs: entry.submittedAtMs,
      resultAtMs: exam.resultAtMs,
    },
  };
}

export function getAutoExamPublicResults(examId: string, nowMs: number = Date.now()) {
  const { state } = ensureAutoExamsMaterialized(nowMs);
  const exam = Object.values(state.exams).find((ex) => ex.id === examId);
  if (!exam) {
    return { ok: false as const, status: 404, error: 'পরীক্ষার তথ্য পাওয়া যায়নি।' };
  }

  const released = exam.resultPublished || nowMs >= exam.resultAtMs;
  if (!released) {
    return {
      ok: true as const,
      released: false,
      releaseAtMs: exam.resultAtMs,
      exam: {
        id: exam.id,
        title: exam.title,
        classLevel: exam.classLevel,
        subject: exam.subject,
        examDate: exam.examDate,
        totalMarks: exam.totalMarks,
      },
      results: [],
      answerKey: [],
    };
  }

  const subData = readSubmissions();
  const ranked = subData.submissions
    .filter((s) => s.examId === exam.id)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (a.durationSec !== b.durationSec) return a.durationSec - b.durationSec;
      return a.submittedAtMs - b.submittedAtMs;
    })
    .map((s) => ({
      id: s.id,
      examId: s.examId,
      studentName: s.studentName,
      studentClass: s.studentClass,
      score: s.score,
      totalMarks: s.totalMarks,
      durationSec: s.durationSec,
      submittedAtMs: s.submittedAtMs,
    }));

  return {
    ok: true as const,
    released: true,
    releaseAtMs: exam.resultAtMs,
    exam: {
      id: exam.id,
      title: exam.title,
      classLevel: exam.classLevel,
      subject: exam.subject,
      examDate: exam.examDate,
      startTime: exam.startTime,
      endTime: exam.endTime,
      resultTime: exam.resultTime,
      totalMarks: exam.questions.length || exam.totalMarks,
      difficultyLabel: exam.difficultyLabel,
    },
    results: ranked,
    answerKey: exam.questions,
  };
}

export function getAutoExamAdminSubmissions(examId: string) {
  const subData = readSubmissions();
  return subData.submissions
    .filter((s) => s.examId === examId)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (a.durationSec !== b.durationSec) return a.durationSec - b.durationSec;
      return a.submittedAtMs - b.submittedAtMs;
    });
}

async function runSchedulerTick() {
  try {
    const nowMs = Date.now();
    const { state, todayKey, tomorrowKey } = ensureAutoExamsMaterialized(nowMs);
    if (!state.settings.enabled) return;

    const todayExam = state.exams[todayKey];
    const tomorrowExam = state.exams[tomorrowKey];

    // Prepare today's auto exam automatically at least 35 minutes before startTime (21:25 for 22:00)
    // so by the 30-min Super Admin notice (21:30), the complete question paper is already ready!
    const prepLeadMs = Math.max(35, (state.settings.noticeMinutesBefore || 30) + 5) * 60_000;
    const msToTodayStart = todayExam.startAtMs - nowMs;
    if (
      !todayExam.isCancelled &&
      todayExam.questions.length < 15 &&
      msToTodayStart <= prepLeadMs &&
      nowMs <= todayExam.endAtMs
    ) {
      await prepareAutoExamForDate(todayKey);
    }

    // If today's exam is still un-prepared earlier in the day, prepare quietly too if server is running
    // after 18:00 Dhaka so admin can preview anytime during evening
    const dhaka = getDhakaNowParts(nowMs);
    if (
      !todayExam.isCancelled &&
      todayExam.questions.length < 15 &&
      dhaka.hour >= 18 &&
      nowMs <= todayExam.endAtMs
    ) {
      await prepareAutoExamForDate(todayKey);
    }

    // Once today's result release finishes, ensure tomorrow's skeleton exists (already handled above)
    // and mark today's resultPublished cleanly.
    if (!todayExam.resultPublished && nowMs >= todayExam.resultAtMs) {
      todayExam.resultPublished = true;
      todayExam.updatedAtMs = nowMs;
      writeState(state);
    }

    void tomorrowExam;
  } catch (err) {
    console.error('AutoExam scheduler tick error:', err);
  }
}

export function startAutoExamScheduler(generator?: OnlineQuestionGeneratorFn) {
  if (generator) generatorFnRef = generator;
  ensureAutoExamsMaterialized(Date.now());

  if (schedulerInterval) {
    clearInterval(schedulerInterval);
    schedulerInterval = null;
  }

  // Initial check shortly after server start (non-blocking)
  setTimeout(() => {
    void runSchedulerTick();
  }, 4_000);

  // Check every 60 seconds
  schedulerInterval = setInterval(() => {
    void runSchedulerTick();
  }, 60_000);
}
