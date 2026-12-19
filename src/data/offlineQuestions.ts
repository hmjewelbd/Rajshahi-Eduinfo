import { toBengaliDigits, type GeneratedQuestion, type QuestionPaper } from '../types';

export interface OfflinePaperParams {
  classLevel: string;
  subject: string;
  topic: string;
  paperType?: 'mcq' | 'short' | 'creative' | 'mixed';
  questionCount?: number;
  simpleMcqCount?: number;
  multiMcqCount?: number;
  contextMcqCount?: number;
  shortCount?: number;
  cqCount?: number;
  difficulty: string;
  institutionHeader?: string;
  subjectCode?: string;
  duration?: string;
  includeAnswerKey?: boolean;
}

export function buildOfflineQuestionPaper(params: OfflinePaperParams): QuestionPaper {
  const {
    classLevel,
    subject,
    topic,
    paperType = 'mcq',
    questionCount = 10,
    difficulty,
    institutionHeader,
    subjectCode,
    duration,
    includeAnswerKey = true,
  } = params;

  const hasGranular =
    params.simpleMcqCount !== undefined ||
    params.multiMcqCount !== undefined ||
    params.contextMcqCount !== undefined ||
    params.shortCount !== undefined ||
    params.cqCount !== undefined;

  const simpleCount = hasGranular
    ? Math.max(0, Math.min(params.simpleMcqCount ?? 0, 35))
    : paperType === 'mcq'
    ? Math.max(3, Math.min(questionCount, 12))
    : paperType === 'mixed'
    ? 4
    : 0;
  const multiCount = hasGranular ? Math.max(0, Math.min(params.multiMcqCount ?? 0, 15)) : 0;
  const contextCount = hasGranular ? Math.max(0, Math.min(params.contextMcqCount ?? 0, 12)) : 0;
  const shortCount = hasGranular
    ? Math.max(0, Math.min(params.shortCount ?? 0, 20))
    : paperType === 'short'
    ? Math.max(3, Math.min(questionCount, 8))
    : paperType === 'mixed'
    ? 2
    : 0;
  const cqCount = hasGranular
    ? Math.max(0, Math.min(params.cqCount ?? 0, 8))
    : paperType === 'creative'
    ? Math.max(1, Math.min(questionCount, 4))
    : paperType === 'mixed'
    ? 1
    : 0;

  const s = subject.toLowerCase();
  const isMathOrScience =
    s.includes('গণিত') ||
    s.includes('পদার্থ') ||
    s.includes('রসায়ন') ||
    s.includes('বিজ্ঞান') ||
    s.includes('জীব') ||
    s.includes('math') ||
    s.includes('physics') ||
    s.includes('chemistry');

  const simpleBank = isMathOrScience
    ? [
        { q: 'sin²θ + cos²θ এর মান কত?', o: ['০', '১', '২', '−১'], a: '১', e: 'মৌলিক ত্রিকোণমিতিক অভেদ sin²θ + cos²θ = 1।' },
        { q: 'SI পদ্ধতিতে বলের একক কোনটি?', o: ['জুল', 'ওয়াট', 'নিউটন', 'প্যাসকেল'], a: 'নিউটন', e: 'F = ma অনুযায়ী বলের একক নিউটন।' },
        { q: 'সমকোণী ত্রিভুজের বৃহত্তম বাহুকে কী বলে?', o: ['লম্ব', 'ভূমি', 'অতিভুজ', 'কর্ণ'], a: 'অতিভুজ', e: 'সমকোণের বিপরীত বাহুই অতিভুজ।' },
        { q: 'পানির রাসায়নিক সংকেত কোনটি?', o: ['CO₂', 'H₂O', 'O₂', 'NaCl'], a: 'H₂O', e: '২টি হাইড্রোজেন ও ১টি অক্সিজেন পরমাণু।' },
        { q: 'তড়িৎ প্রবাহের একক কোনটি?', o: ['ভোল্ট', 'ওহম', 'অ্যাম্পিয়ার', 'কুলম্ব'], a: 'অ্যাম্পিয়ার', e: 'প্রতি সেকেন্ডে চার্জ প্রবাহের একক অ্যাম্পিয়ার।' },
        { q: 'নিচের কোনটি মৌলিক সংখ্যা?', o: ['৯', '১৫', '১৭', '২১'], a: '১৭', e: '১৭ কেবল ১ ও ১৭ দ্বারা বিভাজ্য।' },
        { q: 'tan 45° এর মান কত?', o: ['০', '১/২', '১', '√৩'], a: '১', e: 'sin 45° = cos 45° হওয়ায় tan 45° = 1।' },
        { q: 'কাজের এসআই একক কী?', o: ['নিউটন', 'জুল', 'ভোল্ট', 'হার্জ'], a: 'জুল', e: 'কাজ = বল × সরণ, একক জুল।' },
        { q: 'বেগের মাত্রা সমীকরণ কোনটি?', o: ['LT⁻¹', 'LT⁻²', 'MLT⁻¹', 'L²T⁻¹'], a: 'LT⁻¹', e: 'সরণ/সময় = L/T = LT⁻¹।' },
        { q: 'একটি বৃত্তের কেন্দ্রে উৎপন্ন কোণ কত ডিগ্রি?', o: ['৯০°', '১৮০°', '২৭০°', '৩৬০°'], a: '৩৬০°', e: 'পূর্ণ বৃত্তাকার কোণ ৩৬০°।' },
        { q: 'সোডিয়ামের পারমাণবিক সংখ্যা কত?', o: ['১০', '১১', '১২', '১৩'], a: '১১', e: 'পর্যায় সারণিতে Na-এর অবস্থান ১১।' },
        { q: 'এক সমকোণ সমান কত ডিগ্রি?', o: ['৪৫°', '৬০°', '৯০°', '১৮০°'], a: '৯০°', e: 'লম্ব রেখা দুটির মধ্যবর্তী কোণ ৯০°।' },
      ]
    : [
        { q: 'বাংলা ভাষায় স্বরবর্ণ কয়টি?', o: ['৯টি', '১০টি', '১১টি', '১২টি'], a: '১১টি', e: 'আধুনিক বাংলায় ১১টি স্বরবর্ণ রয়েছে।' },
        { q: 'উভয় পদের অর্থ প্রাধান্য পায় কোন সমাসে?', o: ['তৎপুরুষ', 'দ্বন্দ্ব', 'কর্মধারয়', 'বহুব্রীহি'], a: 'দ্বন্দ্ব', e: 'মা-বাবা, দোয়াত-কলম দ্বন্দ্ব সমাস।' },
        { q: 'বাংলাদেশের জাতীয় কবি কে?', o: ['রবীন্দ্রনাথ ঠাকুর', 'কাজী নজরুল ইসলাম', 'জসীমউদ্দীন', 'জীবনানন্দ দাশ'], a: 'কাজী নজরুল ইসলাম', e: 'কাজী নজরুল ইসলাম বাংলাদেশের জাতীয় কবি।' },
        { q: 'পদ্মা নদীর তীরে কোন বিভাগীয় শহর অবস্থিত?', o: ['খুলনা', 'রাজশাহী', 'সিলেট', 'রংপুর'], a: 'রাজশাহী', e: 'রাজশাহী শহর পদ্মা নদীর উত্তর তীরে অবস্থিত।' },
        { q: '“চিরন্তন সত্য” বুঝাতে কোন Tense ব্যবহৃত হয়?', o: ['Present Indefinite', 'Present Continuous', 'Past Indefinite', 'Future Indefinite'], a: 'Present Indefinite', e: 'চিরন্তন সত্য সর্বদা Present Indefinite Tense।' },
        { q: '“সূর্য” শব্দের সমার্থক শব্দ কোনটি?', o: ['শশী', 'রবি', 'নীর', 'বায়ু'], a: 'রবি', e: 'রবি, ভানু, তপন সূর্যের সমার্থক শব্দ।' },
        { q: 'বাংলা সাহিত্যের প্রাচীনতম নিদর্শন কোনটি?', o: ['শ্রীকৃষ্ণকীর্তন', 'চর্যাপদ', 'মঙ্গলকাব্য', 'পদাবলি'], a: 'চর্যাপদ', e: 'চর্যাপদ বাংলা ভাষার আদি নিদর্শন।' },
        { q: '“বিদ্যালয়” শব্দের সন্ধি-বিচ্ছেদ কোনটি?', o: ['বিদ্যা + আলয়', 'বিদ্য + আলয়', 'বিদ্যা + লয়', 'বিদ্য + লয়'], a: 'বিদ্যা + আলয়', e: 'আ + আ = আ স্বরসন্ধির নিয়ম।' },
        { q: 'সাধু ও চলিত রীতির পার্থক্য প্রধানত কোন পদে দেখা যায়?', o: ['বিশেষ্য ও বিশেষণ', 'ক্রিয়া ও সর্বনাম', 'অব্যয় ও বিশেষণ', 'বিশেষ্য ও অব্যয়'], a: 'ক্রিয়া ও সর্বনাম', e: 'ক্রিয়া ও সর্বনামের রূপে প্রধান পার্থক্য।' },
        { q: 'বাংলা ভাষায় ব্যঞ্জনবর্ণের সংখ্যা কত?', o: ['৩৭টি', '৩৮টি', '৩৯টি', '৪০টি'], a: '৩৯টি', e: 'বাংলা বর্ণমালায় ৩৯টি ব্যঞ্জনবর্ণ আছে।' },
      ];

  const multiBank = isMathOrScience
    ? [
        {
          q: `${topic} সংক্রান্ত নিচের তথ্যগুলো লক্ষ্য করো:\ni. সূত্রগুলোর সঠিক একক ব্যবহার জরুরি\nii. চিত্র ও গাণিতিক ব্যাখ্যা পরস্পর পরিপূরক\niii. একক ছাড়া গাণিতিক ফলাফল অসম্পূর্ণ\nনিচের কোনটি সঠিক?`,
          o: ['i ও ii', 'ii ও iii', 'i ও iii', 'i, ii ও iii'],
          a: 'i, ii ও iii',
          e: 'বিজ্ঞান ও গণিতে তিনটি বক্তব্যই সঠিক।',
        },
        {
          q: `একটি সমকোণী ত্রিভুজের ক্ষেত্রে—\ni. একটি কোণ ৯০°\nii. অতিভুজ² = লম্ব² + ভূমি²\niii. অপর দুটি কোণের সমষ্টি ১৮০°\nনিচের কোনটি সঠিক?`,
          o: ['i ও ii', 'i ও iii', 'ii ও iii', 'i, ii ও iii'],
          a: 'i ও ii',
          e: 'অপর দুটি কোণের সমষ্টি ৯০° হওয়ায় iii সঠিক নয়।',
        },
        {
          q: `ভৌত রাশি পরিমাপের ক্ষেত্রে—\ni. মৌলিক ও যৌগিক রাশি রয়েছে\nii. বল একটি মৌলিক রাশি\niii. বেগের একক m/s\nনিচের কোনটি সঠিক?`,
          o: ['i ও ii', 'i ও iii', 'ii ও iii', 'i, ii ও iii'],
          a: 'i ও iii',
          e: 'বল একটি যৌগিক/লব্ধ রাশি।',
        },
      ]
    : [
        {
          q: `“${topic}” অধ্যায়টির আলোকে—\ni. মূল ভাবনা স্পষ্টভাবে অনুধাবন করতে হয়\nii. বানান ও ব্যাকরণগত শুদ্ধতা গুরুত্বপূর্ণ\niii. প্রাসঙ্গিক উদাহরণ উত্তরের মান বাড়ায়\nনিচের কোনটি সঠিক?`,
          o: ['i ও ii', 'ii ও iii', 'i ও iii', 'i, ii ও iii'],
          a: 'i, ii ও iii',
          e: 'বোর্ড পরীক্ষার মানদণ্ডে তিনটি বক্তব্যই প্রযোজ্য।',
        },
        {
          q: `ভাষার শুদ্ধ প্রয়োগে প্রয়োজন—\ni. সঠিক শব্দচয়ন\nii. বিরামচিহ্নের যথাযথ ব্যবহার\niii. কেবল বিদেশি শব্দের ব্যবহার\nনিচের কোনটি সঠিক?`,
          o: ['i ও ii', 'i ও iii', 'ii ও iii', 'i, ii ও iii'],
          a: 'i ও ii',
          e: 'প্রমিত ভাষায় অপ্রয়োজনীয় বিদেশি শব্দ বর্জনীয়।',
        },
        {
          q: `ভালো রচনার বৈশিষ্ট্য হলো—\ni. সুসংগঠিত অনুচ্ছেদ\nii. তথ্যের নির্ভুলতা\niii. অপ্রাসঙ্গিক পুনরাবৃত্তি\nনিচের কোনটি সঠিক?`,
          o: ['i ও ii', 'ii ও iii', 'i ও iii', 'i, ii ও iii'],
          a: 'i ও ii',
          e: 'অপ্রাসঙ্গিক পুনরাবৃত্তি রচনার মান কমায়।',
        },
      ];

  const questions: GeneratedQuestion[] = [];
  let num = 1;

  // 1) Simple MCQs
  for (let i = 0; i < simpleCount; i++) {
    const item = simpleBank[i % simpleBank.length];
    const suffix = i >= simpleBank.length ? ` (অনুশীলন-${toBengaliDigits(i + 1)})` : '';
    questions.push({
      number: num++,
      type: 'mcq',
      mcqSubType: 'simple',
      marks: 1,
      question: `${item.q}${suffix}`,
      options: item.o,
      answer: item.a,
      explanation: item.e,
    });
  }

  // 2) Multi-statement MCQs (বহুপদী সমাপ্তিসূচক)
  for (let i = 0; i < multiCount; i++) {
    const item = multiBank[i % multiBank.length];
    questions.push({
      number: num++,
      type: 'mcq',
      mcqSubType: 'multi',
      marks: 1,
      question: item.q,
      options: item.o,
      answer: item.a,
      explanation: item.e,
    });
  }

  // 3) Context-based / shared-stem MCQs (অভিন্ন তথ্যভিত্তিক)
  let remainingContext = contextCount;
  let groupIdx = 1;
  while (remainingContext > 0) {
    const pairSize = remainingContext >= 2 ? 2 : 1;
    const startNum = num;
    const endNum = num + pairSize - 1;
    const groupId = `ctx-${groupIdx}`;
    const stemHeader =
      pairSize > 1
        ? `নিচের উদ্দীপকটি পড়ে ${toBengaliDigits(startNum)} ও ${toBengaliDigits(endNum)} নং প্রশ্নের উত্তর দাও:\nরাজশাহীর একটি মডেল পরীক্ষায় ${classLevel} শ্রেণির “${subject}” বিষয়ের “${topic}” অধ্যায় থেকে বাস্তবভিত্তিক একটি সমস্যা উপস্থাপন করা হয়েছে।`
        : `নিচের উদ্দীপকটি পড়ে ${toBengaliDigits(startNum)} নং প্রশ্নের উত্তর দাও:\n“${subject}” বিষয়ের “${topic}” অধ্যায়টি দৈনন্দিন জীবনের সাথে সরাসরি সম্পর্কিত।`;

    for (let j = 0; j < pairSize; j++) {
      questions.push({
        number: num++,
        type: 'mcq',
        mcqSubType: 'context',
        groupId,
        marks: 1,
        stem: j === 0 ? stemHeader : undefined,
        question:
          j === 0
            ? `উদ্দীপকের আলোকে “${topic}” অধ্যায়ের মূল ধারণাটি কোনটির সাথে সম্পর্কিত?`
            : `উদ্দীপকে বর্ণিত সমস্যাটির সমাধানে প্রথমে কোন ধাপটি অনুসরণ করা উচিত?`,
        options:
          j === 0
            ? ['তাত্ত্বিক সংজ্ঞা', 'ব্যবহারিক প্রয়োগ', 'কেবল মুখস্থবিদ্যা', 'কোনোটিই নয়']
            : ['অনুমান করা', 'সঠিক সূত্র/নিয়ম নির্ণয়', 'উত্তর বাদ দেওয়া', 'প্রশ্ন পরিবর্তন'],
        answer: j === 0 ? 'ব্যবহারিক প্রয়োগ' : 'সঠিক সূত্র/নিয়ম নির্ণয়',
        explanation: 'অভিন্ন তথ্যভিত্তিক প্রশ্নে উদ্দীপকের সাথে মিল রেখে সঠিক বিকল্পটি বেছে নিতে হয়।',
      });
    }
    remainingContext -= pairSize;
    groupIdx++;
  }

  // 4) Short Questions
  for (let i = 0; i < shortCount; i++) {
    questions.push({
      number: num++,
      type: 'short',
      marks: 2,
      question: `“${topic}” অধ্যায়ের গুরুত্বপূর্ণ ধারণা নং ${toBengaliDigits(i + 1)} সংক্ষেপে লেখো।`,
      answer: `পাঠ্যবই অনুযায়ী ${subject} বিষয়ের “${topic}” অধ্যায় থেকে মূল সংজ্ঞা ও ১টি প্রাসঙ্গিক উদাহরণ লিখতে হবে।`,
    });
  }

  // 5) Creative CQ Questions
  for (let i = 0; i < cqCount; i++) {
    questions.push({
      number: num++,
      type: 'creative',
      marks: 10,
      question: `নিচের উদ্দীপকটি পড়ে সংশ্লিষ্ট প্রশ্নগুলোর উত্তর দাও (সৃজনশীল-${toBengaliDigits(i + 1)}):`,
      stem: `রাজশাহী শহরের একজন শিক্ষার্থী ${classLevel} শ্রেণির “${subject}” বিষয়ের “${topic}” অধ্যায়টি বাস্তব উদাহরণের মাধ্যমে অনুশীলন করছিল এবং প্রাপ্ত ফলাফল খাতায় লিপিবদ্ধ করে শ্রেণিশিক্ষকের নিকট জমা দিল।`,
      subQuestions: [
        `ক. “${topic}” বলতে কী বোঝো? (১)`,
        `খ. ${subject} বিষয়ে “${topic}” অধ্যায়ের গুরুত্ব ব্যাখ্যা করো। (২)`,
        `গ. উদ্দীপকের আলোকে মূল সূত্র বা নিয়মটি প্রয়োগ করে সমাধান দেখাও। (৩)`,
        `ঘ. বাস্তব জীবনে এই জ্ঞানের ব্যবহার কতটুকু কার্যকর—বিশ্লেষণ করো। (৪)`,
      ],
      answer: 'ক ও খ-এ পাঠ্যবইভিত্তিক সংজ্ঞা ও ব্যাখ্যা এবং গ ও ঘ-এ ধাপে ধাপে প্রয়োগ ও বিশ্লেষণমূলক উত্তর দিতে হবে।',
    });
  }

  const totalMarks = questions.reduce((sum, q) => sum + (q.marks || 1), 0);
  const totalMcq = simpleCount + multiCount + contextCount;
  const computedType =
    [totalMcq > 0, shortCount > 0, cqCount > 0].filter(Boolean).length > 1
      ? 'mixed'
      : cqCount > 0
      ? 'creative'
      : shortCount > 0
      ? 'short'
      : 'mcq';

  const defaultTitle =
    computedType === 'mcq'
      ? `${subject} — বহুনির্বাচনী অভীক্ষা (অফলাইন নমুনা)`
      : computedType === 'creative'
      ? `${subject} — সৃজনশীল প্রশ্নপত্র (অফলাইন নমুনা)`
      : computedType === 'short'
      ? `${subject} — সংক্ষিপ্ত প্রশ্নপত্র (অফলাইন নমুনা)`
      : `${subject} — মডেল প্রশ্নপত্র (অফলাইন নমুনা)`;

  return {
    title: defaultTitle,
    instructions: 'সকল প্রশ্নের উত্তর দিতে হবে। (এটি অফলাইন নমুনা সেট — প্রয়োজনে এডিট করে ব্যবহার করুন)',
    institutionHeader,
    subjectCode,
    classLevel,
    subject,
    topic,
    paperType: computedType,
    difficulty,
    duration:
      duration ||
      (computedType === 'creative'
        ? '২ ঘণ্টা ৩০ মিনিট'
        : computedType === 'mixed'
        ? '১ ঘণ্টা ৩০ মিনিট'
        : `${toBengaliDigits(Math.max(15, totalMcq))} মিনিট`),
    totalMarks,
    includeAnswerKey,
    questions,
  };
}
