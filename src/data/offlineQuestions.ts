import {
  toBengaliDigits,
  type DiagramTemplateId,
  type GeneratedQuestion,
  type PaperLayoutMode,
  type QuestionPaper,
  type QuestionSectionType,
} from '../types';

export interface OfflinePaperParams {
  classLevel: string;
  subject: string;
  topic: string;
  paperType?: 'mcq' | 'short' | 'creative' | 'descriptive' | 'diagram' | 'mixed';
  questionCount?: number;
  simpleMcqCount?: number;
  multiMcqCount?: number;
  contextMcqCount?: number;
  shortCount?: number;
  cqCount?: number;
  descriptiveCount?: number;
  diagramCount?: number;
  cqMarks?: number;
  shortMarks?: number;
  descriptiveMarks?: number;
  diagramMarks?: number;
  mcqMarks?: number;
  layoutMode?: PaperLayoutMode;
  difficulty: string;
  institutionHeader?: string;
  boardName?: string;
  examName?: string;
  examYear?: string;
  subjectCode?: string;
  duration?: string;
  includeAnswerKey?: boolean;
  sectionOrder?: QuestionSectionType[];
  customPrompt?: string;
  fullMarksOverride?: number;
  answerCounts?: Partial<Record<QuestionSectionType, number>>;
}

export function buildOfflineQuestionPaper(params: OfflinePaperParams): QuestionPaper {
  const {
    classLevel,
    subject,
    topic,
    paperType = 'mixed',
    questionCount = 10,
    difficulty,
    institutionHeader,
    boardName,
    examName,
    examYear,
    subjectCode,
    duration,
    includeAnswerKey = true,
    layoutMode = 'a4_2p_2col',
  } = params;

  const cqMarks = Math.max(0.5, Math.min(Number(params.cqMarks) || 10, 100));
  const shortMarks = Math.max(0.5, Math.min(Number(params.shortMarks) || 2, 50));
  const descriptiveMarks = Math.max(0.5, Math.min(Number(params.descriptiveMarks) || 10, 100));
  const diagramMarks = Math.max(0.5, Math.min(Number(params.diagramMarks) || 5, 50));
  const mcqMarks = Math.max(0.25, Math.min(Number(params.mcqMarks) || 1, 20));

  const hasGranular =
    params.simpleMcqCount !== undefined ||
    params.multiMcqCount !== undefined ||
    params.contextMcqCount !== undefined ||
    params.shortCount !== undefined ||
    params.cqCount !== undefined ||
    params.descriptiveCount !== undefined ||
    params.diagramCount !== undefined;

  const simpleCount = hasGranular
    ? Math.max(0, Math.min(params.simpleMcqCount ?? 0, 100))
    : paperType === 'mcq'
    ? Math.max(3, Math.min(questionCount, 100))
    : paperType === 'mixed'
    ? 14
    : 0;
  const multiCount = hasGranular
    ? Math.max(0, Math.min(params.multiMcqCount ?? 0, 30))
    : paperType === 'mixed'
    ? 4
    : 0;
  const contextCount = hasGranular
    ? Math.max(0, Math.min(params.contextMcqCount ?? 0, 20))
    : paperType === 'mixed'
    ? 2
    : 0;
  const shortCount = hasGranular
    ? Math.max(0, Math.min(params.shortCount ?? 0, 30))
    : paperType === 'short'
    ? Math.max(3, Math.min(questionCount, 20))
    : 0;
  const cqCount = hasGranular
    ? Math.max(0, Math.min(params.cqCount ?? 0, 12))
    : paperType === 'creative'
    ? Math.max(1, Math.min(questionCount, 8))
    : paperType === 'mixed'
    ? 2
    : 0;
  const descriptiveCount = hasGranular
    ? Math.max(0, Math.min(params.descriptiveCount ?? 0, 20))
    : paperType === 'descriptive'
    ? Math.max(1, Math.min(questionCount, 12))
    : paperType === 'mixed'
    ? 1
    : 0;
  const diagramCount = hasGranular
    ? Math.max(0, Math.min(params.diagramCount ?? 0, 8))
    : paperType === 'diagram'
    ? 2
    : 0;

  const s = subject.toLowerCase();
  const isPhysics = s.includes('পদার্থ') || s.includes('physics');
  const isBiology = s.includes('জীব') || s.includes('biology');
  const isEnglish = s.includes('ইংরেজি') || s.includes('english');
  const isBangla = s.includes('বাংলা') || s.includes('bangla');
  const isMathOrScience =
    isPhysics ||
    isBiology ||
    s.includes('গণিত') ||
    s.includes('রসায়ন') ||
    s.includes('বিজ্ঞান') ||
    s.includes('math') ||
    s.includes('chemistry') ||
    s.includes('ict') ||
    s.includes('তথ্য');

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
        { q: 'π একটি কোন ধরনের সংখ্যা?', o: ['স্বাভাবিক', 'মূলদ', 'অমূলদ', 'পূর্ণসংখ্যা'], a: 'অমূলদ', e: 'π অসীম অনাবৃত দশমিক হওয়ায় অমূলদ।' },
        { q: '√১৬ এর মান কত?', o: ['২', '৪', '৮', '১৬'], a: '৪', e: '৪ × ৪ = ১৬।' },
        { q: 'তাপমাত্রার এসআই একক কোনটি?', o: ['সেলসিয়াস', 'ফারেনহাইট', 'কেলভিন', 'জুল'], a: 'কেলভিন', e: 'SI এককে তাপমাত্রা কেলভিন (K)।' },
        { q: 'HTTPS-এর “S” কী নির্দেশ করে?', o: ['Simple', 'Server', 'Software', 'Secure'], a: 'Secure', e: 'HTTPS নিরাপদ এনক্রিপ্টেড সংযোগ নির্দেশ করে।' },
        { q: 'এক বাইট সমান কত বিট?', o: ['৪', '৮', '১৬', '৩২'], a: '৮', e: '১ বাইট = ৮ বিট।' },
        { q: 'পরমাণুর কেন্দ্রস্থলে কী থাকে?', o: ['ইলেকট্রন', 'নিউক্লিয়াস', 'ফোটন', 'আয়ন'], a: 'নিউক্লিয়াস', e: 'প্রোটন ও নিউট্রন নিউক্লিয়াসে অবস্থান করে।' },
        { q: 'আলোর গতি প্রতি সেকেন্ডে প্রায় কত?', o: ['৩×১০⁸ m/s', '৩×১০⁶ m/s', '৩×১০⁵ m/s', '৩×১০⁷ m/s'], a: '৩×১০⁸ m/s', e: 'শূন্যস্থানে আলোর বেগ ৩×১০⁸ মি./সে.।' },
        { q: 'সবচেয়ে হালকা মৌল কোনটি?', o: ['হিলিয়াম', 'হাইড্রোজেন', 'লিথিয়াম', 'কার্বন'], a: 'হাইড্রোজেন', e: 'হাইড্রোজেনের পারমাণবিক ভর ১।' },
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
        { q: '“অম্বর” শব্দের অর্থ কী?', o: ['পৃথিবী', 'আকাশ', 'সাগর', 'পর্বত'], a: 'আকাশ', e: 'অম্বর অর্থ আকাশ বা গগন।' },
        { q: 'বাংলা ব্যাকরণের আলোচ্য বিষয় কয়টি?', o: ['৩টি', '৪টি', '৫টি', '৬টি'], a: '৪টি', e: 'ধ্বনিতত্ত্ব, রূপতত্ত্ব, বাক্যতত্ত্ব ও অর্থতত্ত্ব।' },
        { q: '“অমাবস্যা” শব্দের বিপরীতার্থক শব্দ কোনটি?', o: ['পূর্ণিমা', 'প্রতিপদ', 'সংক্রান্তি', 'দ্বাদশী'], a: 'পূর্ণিমা', e: 'অমাবস্যার বিপরীত শব্দ পূর্ণিমা।' },
        { q: '“যে দেশকে ভালোবাসে”—এক কথায় কী?', o: ['দেশদ্রোহী', 'দেশপ্রেমিক', 'পরদেশি', 'বিশ্বভ্রমণকারী'], a: 'দেশপ্রেমিক', e: 'স্বদেশপ্রেমী বা দেশপ্রেমিক।' },
        { q: '“চোখে ধুলো দেওয়া” বাগধারার অর্থ কী?', o: ['ধুলো পরিষ্কার করা', 'প্রতারণা করা', 'অসুস্থ হওয়া', 'অবাক হওয়া'], a: 'প্রতারণা করা', e: 'ফাঁকি বা প্রতারণা করা।' },
        { q: 'শুদ্ধ বানান কোনটি?', o: ['মুমুর্ষু', 'মুমূর্ষু', 'মুমূর্ষ', 'মুমুর্ষ'], a: 'মুমূর্ষু', e: 'সঠিক বানান মুমূর্ষু।' },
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
          e: 'পরীক্ষার মানদণ্ডে তিনটি বক্তব্যই প্রযোজ্য।',
        },
        {
          q: `ভাষার শুদ্ধ প্রয়োগে প্রয়োজন—\ni. সঠিক শব্দচয়ন\nii. বিরামচিহ্নের যথাযথ ব্যবহার\niii. কেবল বিদেশি শব্দের ব্যবহার\nনিচের কোনটি সঠিক?`,
          o: ['i ও ii', 'i ও iii', 'ii ও iii', 'i, ii ও iii'],
          a: 'i ও ii',
          e: 'প্রমিত ভাষায় অপ্রয়োজনীয় বিদেশি শব্দ বর্জনীয়।',
        },
      ];

  const descriptiveBank: { q: string; sub?: string[]; wordBox?: string[]; ans: string }[] = isEnglish
    ? [
        {
          q: 'Complete the text using the words in the box as needed. You may need to change the forms of some of the words.',
          wordBox: ['to', 'in', 'the', 'a', 'living', 'what', 'live', 'amity', 'peace', 'society'],
          sub: [
            'We love (a) ___ in society peacefully. Therefore, we must learn (b) ___ art of (c) ___ in (d) ___ and harmony with others. (e) ___ is the duty of every citizen to build (f) ___ healthy nation.',
          ],
          ans: 'a. to live, b. the, c. living, d. peace, e. It, f. a',
        },
        {
          q: 'Suppose, you are a student of Class X. Write an application to the Headmaster/Principal of your institution requesting to set up a multimedia classroom with internet facilities (in about 200 words).',
          ans: 'আবেদনের সঠিক কাঠামো (Date, Recipient, Subject, Body, Closing) অনুসরণ করে লিখতে হবে।',
        },
        {
          q: 'Write a paragraph on “Climate Change and Bangladesh” or “Importance of Learning English” answering the key prompts clearly.',
          ans: 'সংজ্ঞা, কারণ, প্রভাব ও সমাধানসহ একটি সুসংগঠিত অনুচ্ছেদ।',
        },
      ]
    : isBangla
    ? [
        {
          q: `“${topic}” অবলম্বনে একটি তথ্যনিষ্ঠ প্রবন্ধ রচনা করো (যেকোনো একটি):\nক. দৈনন্দিন জীবনে বিজ্ঞান ও প্রযুক্তি\nখ. ছাত্রজীবনের দায়িত্ব ও কর্তব্য\nগ. জলবায়ু পরিবর্তন ও বাংলাদেশ`,
          ans: 'ভূমিকা, মূল আলোচনা (পয়েন্টভিত্তিক) ও উপসংহারসহ প্রবন্ধ লিখতে হবে।',
        },
        {
          q: 'সারাংশ লেখো:\nমানুষ একা বাঁচতে পারে না। পরিবার, সমাজ ও রাষ্ট্রের সঙ্গে তার জীবন গভীরভাবে যুক্ত। পারস্পরিক সহযোগিতা, সহমর্মিতা ও দায়িত্ববোধ মানুষের জীবনকে সুন্দর করে। যে ব্যক্তি কেবল নিজের স্বার্থের কথা ভাবে, সে সমাজের কল্যাণে অবদান রাখতে পারে না।',
          ans: 'মূল ভাব: মানুষ সামাজিক জীব; পরোপকার ও পারস্পরিক সহযোগিতাই প্রকৃত মানবতা।',
        },
        {
          q: 'ভাব-সম্প্রসারণ লেখো:\n“পরিশ্রম সৌভাগ্যের প্রসূতি।” অথবা “জ্ঞানহীন মানুষ পশুর সমান।”',
          ans: 'মূলভাব, সম্প্রসারিত ভাব ও মন্তব্যসহ তিনটি অনুচ্ছেদে লিখতে হবে।',
        },
        {
          q: 'তোমার বিদ্যালয়ের গ্রন্থাগারে নতুন বই সংযোজনের প্রয়োজনীয়তা জানিয়ে প্রধান শিক্ষকের নিকট একটি আবেদনপত্র লেখো।',
          ans: 'তারিখ, প্রাপক, বিষয়, মূল বক্তব্য ও নিবেদকসহ সঠিক পত্ররীতি অনুসরণ।',
        },
      ]
    : [
        {
          q: `“${topic}” বিষয়ের মূল তত্ত্ব, গুরুত্বপূর্ণ সূত্র/বৈশিষ্ট্য এবং বাস্তব প্রয়োগ উদাহরণসহ বর্ণনা করো।`,
          sub: [
            `ক. মূল ধারণা ও সংজ্ঞা উল্লেখ করো।\t${toBengaliDigits(Math.max(1, Math.round(descriptiveMarks * 0.3)))}`,
            `খ. বিস্তারিত ব্যাখ্যা ও বাস্তব প্রয়োগ আলোচনা করো।\t${toBengaliDigits(Math.max(1, descriptiveMarks - Math.max(1, Math.round(descriptiveMarks * 0.3))))}`,
          ],
          ans: `পাঠ্যবইয়ের আলোকে “${topic}” অধ্যায়ের সুসংগঠিত ব্যাখ্যা ও প্রাসঙ্গিক উদাহরণ।`,
        },
        {
          q: `${subject} বিষয়ে “${topic}” অধ্যায়ের গুরুত্ব ও দৈনন্দিন জীবনে এর প্রভাব বিশ্লেষণমূলকভাবে লেখো।`,
          ans: 'ভূমিকা, পয়েন্টভিত্তিক বিশ্লেষণ ও উপসংহারসহ উত্তর লিখতে হবে।',
        },
        {
          q: `“${topic}” সংক্রান্ত দুটি প্রধান পদ্ধতির তুলনামূলক আলোচনা করো এবং কোনটি বেশি কার্যকর যুক্তিসহ লেখো।`,
          ans: 'উভয় পদ্ধতির পার্থক্য, সুবিধা-অসুবিধা ও যৌক্তিক উপসংহার।',
        },
      ];

  const diagramTemplates: {
    template: DiagramTemplateId;
    caption: string;
    q: string;
    sub: string[];
    ans: string;
  }[] = isPhysics
    ? [
        {
          template: 'electric_circuit',
          caption: 'চিত্র-১: একটি সরল বৈদ্যুতিক বর্তনী',
          q: 'পাশের বৈদ্যুতিক বর্তনীটি লক্ষ্য করে নিচের প্রশ্নগুলোর উত্তর দাও:',
          sub: [
            'ক. বর্তনীতে সংযুক্ত অ্যামিটার (A) কী পরিমাপ করে?\t১',
            'খ. রোধ R₁ = ১০Ω এবং V = ২০V হলে তড়িৎ প্রবাহ I নির্ণয় করো।\t৪',
          ],
          ans: 'ক. তড়িৎ প্রবাহ। খ. ওহমের সূত্র I = V/R = ২০/১০ = ২ অ্যাম্পিয়ার।',
        },
        {
          template: 'ray_diagram',
          caption: 'চিত্র-২: অবতল দর্পণে প্রতিফলন',
          q: 'পাশের রশ্মিচিত্রটি দেখে নিচের প্রশ্নগুলোর উত্তর দাও:',
          sub: [
            'ক. প্রধান ফোকাস (F) বলতে কী বোঝো?\t১',
            'খ. চিত্রের বস্তুটির প্রতিবিম্বের অবস্থান ও প্রকৃতি ব্যাখ্যা করো।\t৪',
          ],
          ans: 'ক. প্রধান অক্ষের সমান্তরাল রশ্মি প্রতিফলনের পর যে বিন্দুতে মিলিত হয়। খ. বক্রতার কেন্দ্র ও ফোকাসের মধ্যে বাস্তব ও উল্টো প্রতিবিম্ব।',
        },
      ]
    : isBiology
    ? [
        {
          template: 'plant_cell',
          caption: 'চিত্র-১: একটি আদর্শ উদ্ভিদ কোষ',
          q: 'চিত্রটি ভালোভাবে পর্যবেক্ষণ করে নিচের প্রশ্নগুলোর উত্তর দাও:',
          sub: [
            'ক. কোষ প্রাচীরের প্রধান কাজ কী?\t১',
            'খ. চিত্রে চিহ্নিত নিউক্লিয়াস ও কোষ গহ্বরের ভূমিকা সংক্ষেপে লেখো।\t৪',
          ],
          ans: 'ক. কোষকে দৃঢ়তা ও সুরক্ষা প্রদান। খ. নিউক্লিয়াস কোষের সব কাজ নিয়ন্ত্রণ করে; কোষ গহ্বর রস ধারণ করে।',
        },
      ]
    : isMathOrScience
    ? [
        {
          template: 'right_triangle',
          caption: 'চিত্র-১: সমকোণী ত্রিভুজ ABC (∠B = ৯০°)',
          q: 'উপরের চিত্রটি দেখে নিচের প্রশ্নগুলোর উত্তর দাও (ধরো AB = ৬ সে.মি., BC = ৮ সে.মি.):',
          sub: [
            'ক. পিথাগোরাসের সূত্রটি লেখো এবং অতিভুজ AC-এর দৈর্ঘ্য নির্ণয় করো।\t২',
            'খ. ΔABC এর ক্ষেত্রফল ও sin θ এর মান নির্ণয় করো।\t৩',
          ],
          ans: 'ক. AC² = AB² + BC² ⇒ AC = ১০ সে.মি.। খ. ক্ষেত্রফল = ২৪ বর্গ সে.মি., sin θ = ৬/১০ = ০.৬।',
        },
        {
          template: 'circle_chord',
          caption: 'চিত্র-২: O কেন্দ্রবিশিষ্ট বৃত্ত ও জ্যা AB',
          q: 'চিত্রে O বৃত্তের কেন্দ্র, ব্যাসার্ধ r = ৫ সে.মি. এবং OM ⊥ AB হলে—',
          sub: [
            'ক. AM ও BM এর মধ্যে সম্পর্ক কী?\t১',
            'খ. OM = ৩ সে.মি. হলে জ্যা AB এর দৈর্ঘ্য নির্ণয় করো।\t৪',
          ],
          ans: 'ক. AM = BM (কেন্দ্র থেকে লম্ব জ্যাকে সমদ্বিখণ্ডিত করে)। খ. AM = √(৫²−৩²) = ৪ সে.মি. ⇒ AB = ৮ সে.মি.।',
        },
      ]
    : [
        {
          template: 'bar_chart',
          caption: 'চিত্র-১: শিক্ষার্থীদের ফলাফলের স্তম্ভ লেখ',
          q: 'পাশের স্তম্ভ লেখচিত্রটি পর্যবেক্ষণ করে নিচের প্রশ্নগুলোর উত্তর দাও:',
          sub: [
            'ক. কোন শ্রেণিতে/দলে সর্বোচ্চ ফলাফল অর্জিত হয়েছে?\t১',
            'খ. চিত্রের চারটি দলের গড় নম্বর নির্ণয় করে সংক্ষেপে মতামত লেখো।\t৪',
          ],
          ans: 'ক. ঘ দল (৮০)। খ. গড় = (৪০+৭০+৫৫+৮০)/৪ = ৬১.২৫।',
        },
      ];

  const order: QuestionSectionType[] =
    params.sectionOrder && params.sectionOrder.length > 0
      ? params.sectionOrder
      : ['creative', 'short', 'descriptive', 'mcq'];

  const questions: GeneratedQuestion[] = [];
  let globalNum = 1;

  for (const sec of order) {
    let secNum = 1;

    if (sec === 'creative' && cqCount > 0) {
      const m1 = Math.max(1, Math.round(cqMarks * 0.1));
      const m2 = Math.max(1, Math.round(cqMarks * 0.2));
      const m3 = Math.max(1, Math.round(cqMarks * 0.3));
      const m4 = Math.max(1, cqMarks - m1 - m2 - m3);
      for (let i = 0; i < cqCount; i++) {
        questions.push({
          number: globalNum++,
          sectionNumber: secNum++,
          type: 'creative',
          marks: cqMarks,
          stem: `রাজশাহীর একটি বিদ্যালয়ে ${classLevel} শ্রেণির “${subject}” বিষয়ের “${topic}” অধ্যায় থেকে বাস্তবভিত্তিক সমস্যা নং ${toBengaliDigits(i + 1)} উপস্থাপন করা হলো। শিক্ষার্থীরা প্রাপ্ত তথ্য বিশ্লেষণ করে সমাধান নির্ণয় করে।`,
          question: `উদ্দীপকের আলোকে নিচের প্রশ্নগুলোর উত্তর দাও:`,
          subQuestions: [
            `ক. “${topic}” বলতে কী বোঝো?\t${toBengaliDigits(m1)}`,
            `খ. ${subject} বিষয়ে এই ধারণার গুরুত্ব ব্যাখ্যা করো।\t${toBengaliDigits(m2)}`,
            `গ. উদ্দীপকের তথ্য প্রয়োগ করে সমস্যাটির সমাধান দেখাও।\t${toBengaliDigits(m3)}`,
            `ঘ. প্রাপ্ত ফলাফলের বাস্তব উপযোগিতা বিশ্লেষণ করো।\t${toBengaliDigits(m4)}`,
          ],
          answer: 'ক ও খ-এ পাঠ্যবইভিত্তিক সংজ্ঞা ও ব্যাখ্যা; গ ও ঘ-এ ধাপে ধাপে প্রয়োগ ও বিশ্লেষণমূলক উত্তর।',
        });
      }
    }

    if (sec === 'short' && shortCount > 0) {
      for (let i = 0; i < shortCount; i++) {
        questions.push({
          number: globalNum++,
          sectionNumber: secNum++,
          type: 'short',
          marks: shortMarks,
          question: `“${topic}” অধ্যায়ের গুরুত্বপূর্ণ ধারণা নং ${toBengaliDigits(i + 1)} সংক্ষেপে লেখো।`,
          answer: `পাঠ্যবই অনুযায়ী ${subject} বিষয়ের “${topic}” অধ্যায় থেকে মূল সংজ্ঞা ও ১টি উদাহরণ লিখতে হবে।`,
        });
      }
    }

    if (sec === 'descriptive' && descriptiveCount > 0) {
      for (let i = 0; i < descriptiveCount; i++) {
        const item = descriptiveBank[i % descriptiveBank.length];
        questions.push({
          number: globalNum++,
          sectionNumber: secNum++,
          type: 'descriptive',
          marks: descriptiveMarks,
          question: item.q,
          wordBox: item.wordBox,
          subQuestions: item.sub,
          answer: item.ans,
        });
      }
    }

    if (sec === 'diagram' && diagramCount > 0) {
      for (let i = 0; i < diagramCount; i++) {
        const dt = diagramTemplates[i % diagramTemplates.length];
        questions.push({
          number: globalNum++,
          sectionNumber: secNum++,
          type: 'diagram',
          marks: diagramMarks,
          diagramTemplate: dt.template,
          diagramCaption: dt.caption,
          question: dt.q,
          subQuestions: dt.sub,
          answer: dt.ans,
        });
      }
    }

    if (sec === 'mcq') {
      for (let i = 0; i < simpleCount; i++) {
        const item = simpleBank[i % simpleBank.length];
        const suffix = i >= simpleBank.length ? ` (${toBengaliDigits(Math.floor(i / simpleBank.length) + 1)})` : '';
        questions.push({
          number: globalNum++,
          sectionNumber: secNum++,
          type: 'mcq',
          mcqSubType: 'simple',
          marks: mcqMarks,
          question: `${item.q}${suffix}`,
          options: item.o,
          answer: item.a,
          explanation: item.e,
        });
      }

      for (let i = 0; i < multiCount; i++) {
        const item = multiBank[i % multiBank.length];
        questions.push({
          number: globalNum++,
          sectionNumber: secNum++,
          type: 'mcq',
          mcqSubType: 'multi',
          marks: mcqMarks,
          question: item.q,
          options: item.o,
          answer: item.a,
          explanation: item.e,
        });
      }

      let remainingContext = contextCount;
      let groupIdx = 1;
      while (remainingContext > 0) {
        const pairSize = remainingContext >= 2 ? 2 : 1;
        const startSecNum = secNum;
        const endSecNum = secNum + pairSize - 1;
        const groupId = `ctx-${groupIdx}`;
        const stemHeader =
          pairSize > 1
            ? `উদ্দীপকটি পড়ে ${toBengaliDigits(startSecNum)} ও ${toBengaliDigits(endSecNum)} নং প্রশ্নের উত্তর দাও:\n${classLevel} শ্রেণির “${subject}” বিষয়ের “${topic}” অধ্যায় থেকে বাস্তবভিত্তিক একটি তথ্য নিচে দেওয়া হলো।`
            : `উদ্দীপকটি পড়ে ${toBengaliDigits(startSecNum)} নং প্রশ্নের উত্তর দাও:\n“${subject}” বিষয়ের “${topic}” অধ্যায়টি দৈনন্দিন জীবনের সাথে সরাসরি সম্পর্কিত।`;

        for (let j = 0; j < pairSize; j++) {
          questions.push({
            number: globalNum++,
            sectionNumber: secNum++,
            type: 'mcq',
            mcqSubType: 'context',
            groupId,
            marks: mcqMarks,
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
    }
  }

  const sectionMarksMap: Record<string, number[]> = {};
  for (const q of questions) {
    if (!sectionMarksMap[q.type]) sectionMarksMap[q.type] = [];
    sectionMarksMap[q.type].push(q.marks || 1);
  }
  const sectionMeta: QuestionPaper['sectionMeta'] = {};
  let computedTotal = 0;
  for (const [secKey, arr] of Object.entries(sectionMarksMap)) {
    const rawAns = params.answerCounts?.[secKey as QuestionSectionType];
    if (typeof rawAns === 'number' && rawAns > 0 && rawAns < arr.length) {
      sectionMeta[secKey as QuestionSectionType] = {
        answerCount: rawAns,
        instruction: `মোট ${toBengaliDigits(arr.length)}টি প্রশ্ন থেকে যেকোনো ${toBengaliDigits(rawAns)}টির উত্তর দাও।`,
      };
      computedTotal += arr.slice(0, rawAns).reduce((s, m) => s + m, 0);
    } else {
      computedTotal += arr.reduce((s, m) => s + m, 0);
    }
  }
  const overrideNum =
    typeof params.fullMarksOverride === 'number' && params.fullMarksOverride > 0
      ? Number(params.fullMarksOverride.toFixed(2))
      : undefined;
  const totalMarks = overrideNum ?? Number(computedTotal.toFixed(2));
  const totalMcq = simpleCount + multiCount + contextCount;
  const activeKinds = [
    cqCount > 0,
    shortCount > 0,
    descriptiveCount > 0,
    diagramCount > 0,
    totalMcq > 0,
  ].filter(Boolean).length;
  const computedType =
    activeKinds > 1
      ? 'mixed'
      : cqCount > 0
      ? 'creative'
      : descriptiveCount > 0
      ? 'descriptive'
      : diagramCount > 0
      ? 'diagram'
      : shortCount > 0
      ? 'short'
      : 'mcq';

  const defaultTitle =
    examName?.trim() ||
    (computedType === 'mcq'
      ? `${subject} — বহুনির্বাচনি অভীক্ষা`
      : computedType === 'creative'
      ? `${subject} — সৃজনশীল প্রশ্নপত্র`
      : computedType === 'descriptive'
      ? `${subject} — বর্ণনামূলক প্রশ্নপত্র`
      : computedType === 'diagram'
      ? `${subject} — চিত্রভিত্তিক প্রশ্নপত্র`
      : computedType === 'short'
      ? `${subject} — সংক্ষিপ্ত প্রশ্নপত্র`
      : `${subject} — মডেল টেস্ট প্রশ্নপত্র`);

  return {
    title: defaultTitle,
    instructions: 'ডান পাশে উল্লিখিত সংখ্যা প্রশ্নের পূর্ণমান জ্ঞাপক। প্রতিটি বিভাগের ক্রমিক নম্বর স্বতন্ত্র।',
    institutionHeader,
    boardName: boardName || 'রাজশাহী শিক্ষা বোর্ড',
    examName: examName || defaultTitle,
    examYear: examYear || toBengaliDigits(new Date().getFullYear()),
    subjectCode,
    classLevel,
    subject,
    topic,
    paperType: computedType,
    difficulty,
    layoutMode,
    marksPerSection: {
      creative: cqMarks,
      short: shortMarks,
      descriptive: descriptiveMarks,
      diagram: diagramMarks,
      mcq: mcqMarks,
    },
    sectionMeta: Object.keys(sectionMeta).length > 0 ? sectionMeta : undefined,
    fullMarksOverride: overrideNum,
    customPrompt: params.customPrompt?.trim() || undefined,
    duration:
      duration ||
      (totalMarks >= 80
        ? '৩ ঘণ্টা'
        : totalMarks >= 50
        ? '১ ঘণ্টা ৩০ মিনিট'
        : totalMarks >= 30
        ? '১ ঘণ্টা'
        : `${toBengaliDigits(Math.max(20, Math.round(totalMcq * 0.8 + shortCount * 3)))} মিনিট`),
    totalMarks,
    includeAnswerKey,
    sectionOrder: order,
    pageBreakBeforeSection:
      activeKinds > 1 && totalMcq > 0 && (cqCount > 0 || shortCount > 0 || descriptiveCount > 0 || diagramCount > 0)
        ? 'mcq'
        : '',
    questions,
  };
}
