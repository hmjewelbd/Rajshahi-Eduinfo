import type { Institution, NewsArticle, Review, StudyNote } from '../types';
import heroImg from '../assets/images/rajshahi_hero_campus_1797647787128.jpg';
import coachingImg from '../assets/images/coaching_classroom_1797647787412.jpg';
import notesImg from '../assets/images/rajshahi_library_notes_1797647788571.jpg';
import campusImg from '../assets/images/madrasa_school_campus_1797647788302.jpg';
import newsImg from '../assets/images/education_news_banner_1797647789569.jpg';

export const IMAGE_ASSETS = {
  hero: heroImg,
  coaching: coachingImg,
  notes: notesImg,
  campus: campusImg,
  news: newsImg,
} as const;

export function getInstitutionImage(imageKey?: string, category?: string): string {
  if (imageKey === 'hero') return IMAGE_ASSETS.hero;
  if (imageKey === 'coaching') return IMAGE_ASSETS.coaching;
  if (imageKey === 'notes') return IMAGE_ASSETS.notes;
  if (imageKey === 'campus') return IMAGE_ASSETS.campus;
  if (imageKey === 'news') return IMAGE_ASSETS.news;
  if (category === 'coaching') return IMAGE_ASSETS.coaching;
  if (category === 'university') return IMAGE_ASSETS.hero;
  if (category === 'school' || category === 'college' || category === 'madrasa') {
    return IMAGE_ASSETS.campus;
  }
  if (category === 'tutor') return IMAGE_ASSETS.notes;
  return IMAGE_ASSETS.notes;
}

export const SAMPLE_INSTITUTIONS: Institution[] = [
  {
    id: 'sample-ru',
    name: 'রাজশাহী বিশ্ববিদ্যালয় (RU)',
    category: 'university',
    area: 'মতিহার',
    address: 'মতিহার, রাজশাহী-৬২০৫, বাংলাদেশ',
    phone: '0721-711100',
    mapUrl: 'https://www.google.com/maps/search/?api=1&query=University+of+Rajshahi,+Rajshahi',
    courseFee: 12000,
    feeLabel: 'বার্ষিক / সেমিস্টার আনুমানিক',
    hourlyFee: 0,
    hourlyNote: 'পাবলিক বিশ্ববিদ্যালয় (প্রাইভেট ঘণ্টাভিত্তিক নয়)',
    studyType: 'সরকারি পাবলিক · আবাসিক ও গবেষণা',
    headTeacher: 'উপাচার্য, রাজশাহী বিশ্ববিদ্যালয়',
    batchSize: 'বিভাগভেদে ৪০–৬০ জন',
    schedule: 'রবি–বৃহঃ, সকাল ৯:০০ – বিকাল ৫:০০',
    facilities: ['কেন্দ্রীয় লাইব্রেরি', 'আবাসিক হল', 'গবেষণা ল্যাব', 'খেলার মাঠ', 'মেডিকেল সেন্টার', 'পরিবহন সুবিধা'],
    subjects: ['বিজ্ঞান', 'কলা', 'ব্যবসায় শিক্ষা', 'প্রকৌশল', 'আইন', 'কৃষি'],
    description: '১৯৫৩ সালে প্রতিষ্ঠিত উত্তরবঙ্গের অন্যতম প্রধান ও ঐতিহ্যবাহী উচ্চশিক্ষা প্রতিষ্ঠান। ৭৫৩ একরের সবুজ ক্যাম্পাসে ১২টি অনুষদের অধীনে স্নাতক ও স্নাতকোত্তর পর্যায়ে পাঠদান করা হয়।',
    imageKey: 'hero',
    ownerId: 'system-sample',
    isSample: true,
  },
  {
    id: 'sample-ruet',
    name: 'রাজশাহী প্রকৌশল ও প্রযুক্তি বিশ্ববিদ্যালয় (RUET)',
    category: 'university',
    area: 'তালাইমারী',
    address: 'কাজলা, তালাইমারী, রাজশাহী-৬২০৪',
    phone: '0721-750742',
    mapUrl: 'https://www.google.com/maps/search/?api=1&query=RUET+Rajshahi+Bangladesh',
    courseFee: 15000,
    feeLabel: 'বার্ষিক আনুমানিক',
    hourlyFee: 0,
    hourlyNote: 'সরকারি প্রকৌশল বিশ্ববিদ্যালয়',
    studyType: 'সরকারি প্রকৌশল · আবাসিক',
    headTeacher: 'উপাচার্য, রুয়েট',
    batchSize: 'বিভাগভেদে ৩০–৬০ জন',
    schedule: 'শনি–বুধ, সকাল ৮:৩০ – বিকাল ৪:৩০',
    facilities: ['অত্যাধুনিক ল্যাব', 'আবাসিক হল', 'কম্পিউটার সেন্টার', 'লাইব্রেরি', 'অডিটোরিয়াম'],
    subjects: ['CSE', 'EEE', 'Civil', 'Mechanical', 'ETE', 'Architecture'],
    description: 'উত্তরবঙ্গের শীর্ষস্থানীয় প্রকৌশল ও প্রযুক্তি বিশ্ববিদ্যালয়। গবেষণামুখী পাঠ্যক্রম ও আধুনিক ল্যাব সুবিধার জন্য পরিচিত।',
    imageKey: 'news',
    ownerId: 'system-sample',
    isSample: true,
  },
  {
    id: 'sample-rc',
    name: 'রাজশাহী কলেজ',
    category: 'college',
    area: 'সাহেব বাজার',
    address: 'সাহেব বাজার, বোয়ালিয়া, রাজশাহী-৬১০০',
    phone: '0721-775475',
    mapUrl: 'https://www.google.com/maps/search/?api=1&query=Rajshahi+College,+Rajshahi',
    courseFee: 4500,
    feeLabel: 'ভর্তি ও বার্ষিক (আনুমানিক)',
    hourlyFee: 0,
    hourlyNote: 'সরকারি ঐতিহ্যবাহী কলেজ',
    studyType: 'সরকারি কলেজ · উচ্চ মাধ্যমিক ও অনার্স',
    headTeacher: 'অধ্যক্ষ, রাজশাহী কলেজ',
    batchSize: 'শাখাভেদে ৮০–১২০ জন',
    schedule: 'রবি–বৃহঃ, সকাল ৯:০০ – বিকাল ৩:৩০',
    facilities: ['মাল্টিমিডিয়া ক্লাসরুম', 'সমৃদ্ধ লাইব্রেরি', 'বিজ্ঞান ল্যাব', 'ডিবেটিং ক্লাব', 'হোস্টেল', 'বড় খেলার মাঠ'],
    subjects: ['বিজ্ঞান', 'মানবিক', 'ব্যবসায় শিক্ষা', 'অনার্স ও মাস্টার্স'],
    description: '১৮৭৩ সালে প্রতিষ্ঠিত দেশের অন্যতম সেরা ও ঐতিহ্যবাহী সরকারি কলেজ। এইচএসসি ফলাফল ও সহশিক্ষা কার্যক্রমে ধারাবাহিক শীর্ষ অবস্থান বজায় রেখেছে।',
    imageKey: 'campus',
    ownerId: 'system-sample',
    isSample: true,
  },
  {
    id: 'sample-padma-coaching',
    name: 'পদ্মা একাডেমিক কোচিং সেন্টার (নমুনা)',
    category: 'coaching',
    area: 'সাহেব বাজার',
    address: 'জিরো পয়েন্ট রোড, ২য় তলা, সাহেব বাজার, রাজশাহী',
    phone: '01700-112233',
    courseFee: 2800,
    feeLabel: 'মাসিক (সব বিষয়)',
    hourlyFee: 350,
    hourlyNote: 'একক প্রাইভেট / ঘণ্টাভিত্তিক সাপোর্ট',
    studyType: 'অফলাইন ব্যাচ · সাপ্তাহিক মডেল টেস্ট',
    headTeacher: 'মো. রফিকুল ইসলাম (পদার্থবিজ্ঞান)',
    batchSize: 'সর্বোচ্চ ২০ জন',
    schedule: 'বিকাল ৩:৩০ – রাত ৮:০০ (৩ দিন/সপ্তাহ)',
    facilities: ['এসি ক্লাসরুম', 'সিসিটিভি নিরাপত্তা', 'সাপ্তাহিক পরীক্ষা', 'লেকচার শীট', 'অভিভাবক এসএমএস'],
    subjects: ['গণিত', 'পদার্থবিজ্ঞান', 'রসায়ন', 'ইংরেজি', 'আইসিটি'],
    description: 'নমুনা এন্ট্রি: এসএসসি ও এইচএসসি বিজ্ঞান বিভাগের শিক্ষার্থীদের জন্য সীমিত আসনের ব্যাচে যত্নসহকারে পাঠদান ও নিয়মিত মূল্যায়ন করা হয়। আপনি নিজ প্রতিষ্ঠানের সঠিক তথ্য যোগ করতে পারেন।',
    imageKey: 'coaching',
    ownerId: 'system-sample',
    isSample: true,
  },
  {
    id: 'sample-talaimari-med',
    name: 'বরেন্দ্র ভর্তি ও মেডিকেল কেয়ার (নমুনা)',
    category: 'coaching',
    area: 'তালাইমারী',
    address: 'তালাইমারী মোড়, বিশ্ববিদ্যালয় রোড, রাজশাহী',
    phone: '01800-445566',
    courseFee: 14500,
    feeLabel: 'সম্পূর্ণ ভর্তি কোর্স (৫ মাস)',
    hourlyFee: 500,
    hourlyNote: 'প্রশ্ন সমাধান ও ওয়ান-টু-ওয়ান মেন্টরিং',
    studyType: 'অফলাইন ও অনলাইন হাইব্রিড',
    headTeacher: 'ডা. তানভীর আহমেদ (পরিচালক)',
    batchSize: 'সর্বোচ্চ ৩০ জন',
    schedule: 'সকাল ৮:০০ – দুপুর ১:০০ (দৈনিক)',
    facilities: ['ডেইলি কুইজ', 'OMR মূল্যায়ন', 'প্রিন্টেড বই সেট', 'মক ভাইভা', 'অনলাইন ক্লাস ব্যাকআপ'],
    subjects: ['জীববিজ্ঞান', 'রসায়ন', 'পদার্থবিজ্ঞান', 'ইংরেজি', 'সাধারণ জ্ঞান'],
    description: 'নমুনা এন্ট্রি: মেডিকেল, ডেন্টাল ও বিশ্ববিদ্যালয় ভর্তি পরীক্ষার জন্য অভিজ্ঞ শিক্ষকমণ্ডলীর পরিচালনায় নিবিড় প্রস্তুতিমূলক কোচিং।',
    imageKey: 'coaching',
    ownerId: 'system-sample',
    isSample: true,
  },
  {
    id: 'sample-lakshmipur-school',
    name: 'উত্তরা মডেল প্রাইভেট স্কুল (নমুনা)',
    category: 'school',
    area: 'লক্ষ্মীপুর',
    address: 'লক্ষ্মীপুর মোড় সংলগ্ন, রাজপাড়া, রাজশাহী',
    phone: '01900-778899',
    courseFee: 2200,
    feeLabel: 'মাসিক টিউশন ফি',
    hourlyFee: 250,
    hourlyNote: 'স্কুল-পরবর্তী স্পেশাল কেয়ার ক্লাস',
    studyType: 'ইংরেজি ভার্সন ও বাংলা মাধ্যম · ডে-কেয়ার',
    headTeacher: 'মিসেস নাসরিন সুলতানা (প্রধান শিক্ষিকা)',
    batchSize: 'সর্বোচ্চ ২৫ জন',
    schedule: 'সকাল ৮:০০ – দুপুর ২:০০',
    facilities: ['কম্পিউটার ল্যাব', 'সিসিটিভি', 'স্কুল ভ্যান', 'খেলার জায়গা', 'অভিভাবক অ্যাপ'],
    subjects: ['প্লে–১০ম শ্রেণি', 'বাংলা', 'ইংরেজি', 'গণিত', 'বিজ্ঞান', 'আইসিটি'],
    description: 'নমুনা এন্ট্রি: প্লে গ্রুপ থেকে দশম শ্রেণি পর্যন্ত আনন্দঘন পরিবেশে নৈতিক ও আধুনিক শিক্ষার সমন্বয়ে পরিচালিত একটি আদর্শ প্রাইভেট স্কুল।',
    imageKey: 'campus',
    ownerId: 'system-sample',
    isSample: true,
  },
  {
    id: 'sample-madrasa-darul',
    name: 'দারুল উলুম মডেল আলিম মাদ্রাসা (নমুনা)',
    category: 'madrasa',
    area: 'উপশহর',
    address: 'সেক্টর-২, উপশহর, বোয়ালিয়া, রাজশাহী',
    phone: '01711-223344',
    courseFee: 1800,
    feeLabel: 'মাসিক বেতন (অনাবাসিক)',
    hourlyFee: 200,
    hourlyNote: 'হিফজ ও আরবি ভাষা স্পেশাল ব্যাচ',
    studyType: 'আবাসিক ও অনাবাসিক · আলিয়া সিলেবাস',
    headTeacher: 'মাওলানা মো. আব্দুল করিম (অধ্যক্ষ)',
    batchSize: 'সর্বোচ্চ ২২ জন',
    schedule: 'সকাল ৭:৩০ – দুপুর ১:৩০',
    facilities: ['হিফজ বিভাগ', 'নিরাপদ আবাসন', 'মসজিদ', 'বিজ্ঞান ও আইসিটি ল্যাব', 'বৃত্তি ব্যবস্থা'],
    subjects: ['কুরআন ও হাদিস', 'আরবি', 'বাংলা', 'ইংরেজি', 'গণিত', 'বিজ্ঞান'],
    description: 'নমুনা এন্ট্রি: দ্বীনি শিক্ষার পাশাপাশি আধুনিক বিজ্ঞান, গণিত ও ইংরেজি ভাষায় দক্ষ করে গড়ে তুলতে দাখিল ও আলিম পর্যায়ের মাদ্রাসা।',
    imageKey: 'campus',
    ownerId: 'system-sample',
    isSample: true,
  },
  {
    id: 'sample-binodpur-ict',
    name: 'কাজলা গণিত ও আইসিটি ল্যাব (নমুনা)',
    category: 'other',
    area: 'বিনোদপুর',
    address: 'বিনোদপুর বাজার রোড, মতিহার, রাজশাহী',
    phone: '01600-556677',
    courseFee: 1500,
    feeLabel: 'মাসিক (প্রতি বিষয়)',
    hourlyFee: 400,
    hourlyNote: 'ব্যক্তিগত প্রোগ্রামিং ও গণিত সেশন',
    studyType: 'প্র্যাকটিক্যাল ল্যাব ও ছোট ব্যাচ',
    headTeacher: 'ইঞ্জিনিয়ার সাকিব হাসান',
    batchSize: 'সর্বোচ্চ ১২ জন',
    schedule: 'বিকাল ৪:০০ – রাত ৯:০০',
    facilities: ['ব্যক্তিগত কম্পিউটার', 'হাইস্পিড ইন্টারনেট', 'হ্যান্ডআউট নোট', 'প্রজেক্ট ভিত্তিক শিক্ষা'],
    subjects: ['HSC ICT', 'উচ্চতর গণিত', 'C/Python প্রোগ্রামিং', 'অফিস অ্যাপ্লিকেশন'],
    description: 'নমুনা এন্ট্রি: এইচএসসি আইসিটি প্র্যাকটিক্যাল, ওয়েব ডিজাইন ও উচ্চতর গণিতের জন্য হাতে-কলমে প্রশিক্ষণ কেন্দ্র।',
    imageKey: 'notes',
    ownerId: 'system-sample',
    isSample: true,
  },
  {
    id: 'sample-tutor-math',
    name: 'মো. শফিকুল ইসলাম — গণিত ও উচ্চতর গণিত প্রাইভেট (নমুনা)',
    category: 'tutor',
    listingType: 'tutor',
    area: 'তালাইমারী',
    address: 'তালাইমারী মোড়, বোয়ালিয়া, রাজশাহী (হোম টিউটর ও ছোট ব্যাচ)',
    phone: '01715-000111',
    whatsapp: '01715-000111',
    mapUrl: 'https://www.google.com/maps/search/?api=1&query=Talaimari,+Rajshahi',
    courseFee: 1200,
    feeLabel: 'মাসিক (সপ্তাহে ৩ দিন ব্যাচ)',
    hourlyFee: 180,
    hourlyNote: 'সবচেয়ে কম রেটে বাসায় বা অনলাইনে ক্লাস',
    studyType: 'প্রাইভেট টিউটর · ছোট ব্যাচ ও অনলাইন',
    headTeacher: 'মো. শফিকুল ইসলাম (এম.এস.সি, গণিত, রাবি)',
    batchSize: 'সর্বোচ্চ ৬ জন',
    schedule: 'বিকাল ৪:০০ – রাত ৯:০০ (শনি–বৃহঃ)',
    facilities: ['সাপ্তাহিক পরীক্ষা', 'হ্যান্ডনোট শীট', 'দুর্বলদের আলাদা যত্ন', 'অভিভাবক ফলোআপ'],
    subjects: ['গণিত', 'উচ্চতর গণিত', 'সাধারণ বিজ্ঞান'],
    specialties: ['দুর্বল শিক্ষার্থীদের গণিত ভিত্তি', 'সৃজনশীল ও MCQ শর্টকাট', 'SSC/HSC বোর্ড প্রস্তুতি'],
    description: 'নমুনা এন্ট্রি: রাজশাহী বিশ্ববিদ্যালয় থেকে গণিতে স্নাতকোত্তর সম্পন্ন অভিজ্ঞ প্রাইভেট শিক্ষক। সাশ্রয়ী রেটে এসএসসি ও এইচএসসি শিক্ষার্থীদের হাতে-কলমে গণিত শেখানো হয়।',
    imageKey: 'notes',
    ownerId: 'system-sample',
    status: 'approved',
    isSample: true,
  },
];

export const SAMPLE_REVIEWS: Review[] = [
  {
    id: 'sample-rev-1',
    institutionId: 'sample-padma-coaching',
    rating: 5,
    comment: 'পদার্থবিজ্ঞানের ক্লাসগুলো খুব পরিষ্কারভাবে বোঝানো হয় এবং প্রতি শুক্রবারের পরীক্ষা অনেক কাজে আসে।',
    authorId: 'sample-u1',
    authorName: 'ফারহানা আক্তার',
    createdAtLabel: '২ দিন আগে',
  },
  {
    id: 'sample-rev-2',
    institutionId: 'sample-rc',
    rating: 5,
    comment: 'রাজশাহী কলেজের পড়াশোনার পরিবেশ, লাইব্রেরি এবং শিক্ষকদের আন্তরিকতা সত্যিই প্রশংসনীয়।',
    authorId: 'sample-u2',
    authorName: 'মেহেদী হাসান',
    createdAtLabel: '১ সপ্তাহ আগে',
  },
  {
    id: 'sample-rev-3',
    institutionId: 'sample-talaimari-med',
    rating: 4,
    comment: 'মডেল টেস্টের প্রশ্ন মানসম্মত। তবে বড় ব্যাচে বসতে একটু আগে যেতে হয়।',
    authorId: 'sample-u3',
    authorName: 'তাসনিম জাহান',
    createdAtLabel: '১০ দিন আগে',
  },
];

export const SAMPLE_NOTES: StudyNote[] = [
  {
    id: 'sample-note-1',
    title: 'HSC পদার্থবিজ্ঞান ১ম পত্র — ভেক্টর গুরুত্বপূর্ণ সূত্র ও শর্টকাট',
    classLevel: '১১শ-১২শ (HSC)',
    subject: 'পদার্থবিজ্ঞান',
    materialType: 'lecture_sheet',
    authorName: 'Rajshahi Edu Hub ডেস্ক',
    summary: 'ভেক্টর যোগ, ডট গুণন, ক্রস গুণন, নদী-নৌকা ও বৃষ্টির অঙ্কের দ্রুত সমাধানের পূর্ণাঙ্গ সূত্রাবলি।',
    contentText: `১. দুটি ভেক্টর P ও Q এর মধ্যবর্তী কোণ θ হলে লব্ধি:
R = √(P² + Q² + 2PQ cosθ)
লব্ধির দিক: tanα = (Q sinθ) / (P + Q cosθ)

২. ডট গুণন (স্কেলার গুণন):
A · B = |A||B| cosθ = AxBx + AyBy + AzBz
• দুটি ভেক্টর লম্ব হওয়ার শর্ত: A · B = 0

৩. ক্রস গুণন (ভেক্টর গুণন):
|A × B| = |A||B| sinθ
• দুটি ভেক্টর সমান্তরাল হওয়ার শর্ত: A × B = 0
• সামান্তরিকের ক্ষেত্রফল = |A × B|
• ত্রিভুজের ক্ষেত্রফল = ½ |A × B|

৪. নদী-নৌকা সমস্যা:
• ন্যূনতম সময়ে নদী পার হতে সময়: t_min = d / v (স্রোতের সাথে লম্বভাবে যাত্রা)
• ন্যূনতম দূরত্বে (সোজা) পার হতে কোণ: cosα = -u / v`,
    uploaderId: 'system-sample',
    isSample: true,
  },
  {
    id: 'sample-note-2',
    title: 'SSC সাধারণ গণিত — ত্রিকোণমিতিক অনুপাত ও মান নির্ণয় নোট',
    classLevel: '৯ম-১০ম (SSC)',
    subject: 'গণিত',
    materialType: 'handnote',
    authorName: 'মো. আরিফুল হক',
    summary: 'নবম-দশম শ্রেণির শিক্ষার্থীদের জন্য ত্রিকোণমিতির মূল অভেদাবলি এবং ০° থেকে ৯০° পর্যন্ত মান মনে রাখার সহজ কৌশল।',
    contentText: `মৌলিক ত্রিকোণমিতিক অভেদাবলি:
১. sin²θ + cos²θ = 1
২. sec²θ - tan²θ = 1
৩. cosec²θ - cot²θ = 1

বিপরীত সম্পর্ক:
• sinθ = 1 / cosecθ
• cosθ = 1 / secθ
• tanθ = sinθ / cosθ = 1 / cotθ

দ্রুত মান চার্ট:
• 0° : sin=0, cos=1, tan=0
• 30° : sin=1/2, cos=√3/2, tan=1/√3
• 45° : sin=1/√2, cos=1/√2, tan=1
• 60° : sin=√3/2, cos=1/2, tan=√3
• 90° : sin=1, cos=0, tan=অসংজ্ঞায়িত`,
    uploaderId: 'system-sample',
    isSample: true,
  },
  {
    id: 'sample-note-3',
    title: '৮ম শ্রেণি ইংরেজি ২য় পত্র — Right Form of Verbs শর্ট সাজেশন',
    classLevel: '৮ম শ্রেণি',
    subject: 'ইংরেজি',
    materialType: 'suggestion',
    authorName: 'নাসরিন আক্তার',
    summary: 'বার্ষিক পরীক্ষার আগে অবশ্যই দেখে নেওয়া দরকার এমন ১০টি গুরুত্বপূর্ণ নিয়ম ও উদাহরণ।',
    contentText: `১. চিরন্তন সত্য (Universal Truth) ও অভ্যাসগত কাজ সর্বদা Present Indefinite Tense হয়।
উদাহরণ: The sun rises in the east.

২. always, regularly, daily, often, sometimes থাকলে Present Indefinite Tense হয়।
৩. now, at this moment, at present থাকলে Present Continuous Tense হয়।
৪. just, just now, already, yet, ever, lately, recently থাকলে Present Perfect Tense হয়।
৫. while-এর ঠিক পরেই verb এলে verb+ing বসে।
৬. cannot help, could not help, look forward to, with a view to এর পর verb+ing বসে।`,
    uploaderId: 'system-sample',
    isSample: true,
  },
  {
    id: 'sample-note-4',
    title: 'বিশ্ববিদ্যালয় ভর্তি — বাংলা ব্যাকরণ সমাস ও সন্ধি রিভিশন শীট',
    classLevel: 'বিশ্ববিদ্যালয় ভর্তি',
    subject: 'বাংলা',
    materialType: 'model_test',
    authorName: 'রাজশাহী ভর্তি সহায়িকা',
    summary: 'রাজশাহী বিশ্ববিদ্যালয় ও গুচ্ছ ভর্তি পরীক্ষার বিগত বছরের প্রশ্ন বিশ্লেষণে সাজানো গুরুত্বপূর্ণ টপিক।',
    contentText: `সমাস মনে রাখার মূল চাবিকাঠি:
• দ্বন্দ্ব সমাস: উভয় পদের অর্থ প্রাধান্য পায় (যেমন: মা-বাবা, দোয়াত-কলম)।
• কর্মধারয় সমাস: পরপদের অর্থ প্রাধান্য পায় (বিশেষণ + বিশেষ্য)।
• তৎপুরুষ সমাস: পূর্বপদের বিভক্তি লোপ পায় (যেমন: রথদেখা = রথকে দেখা)।
• বহুব্রীহি সমাস: পূর্বপদ বা পরপদ নয়, অন্য কোনো অর্থ প্রাধান্য পায় (যেমন: নীলকণ্ঠ, বীণাপাণি)।
• দ্বিগু সমাস: সমাহার বা সমষ্টি বোঝায় (যেমন: ত্রিফলা, শতাব্দী)।
• অব্যয়ীভাব সমাস: পূর্বপদে অব্যয় থাকে ও তারই অর্থ প্রাধান্য পায় (যেমন: যথারীতি, উপজেলা)।`,
    uploaderId: 'system-sample',
    isSample: true,
  },
];

export const SAMPLE_NEWS: NewsArticle[] = [
  {
    id: 'sample-news-1',
    title: 'রাজশাহী বিশ্ববিদ্যালয়ে স্নাতক ভর্তি পরীক্ষার প্রস্তুতি ও গুরুত্বপূর্ণ নির্দেশিকা',
    category: 'admission',
    source: 'Rajshahi Edu Hub ডেস্ক',
    publishedLabel: 'আজকের আপডেট',
    excerpt: 'ভর্তি পরীক্ষার্থীদের জন্য প্রবেশপত্র, সিটপ্ল্যান, ইউনিটভিত্তিক মানবণ্টন ও প্রয়োজনীয় কাগজপত্র নিয়ে সংক্ষিপ্ত নির্দেশিকা।',
    body: 'রাজশাহী বিশ্ববিদ্যালয়ে ভর্তি পরীক্ষায় অংশগ্রহণকারী শিক্ষার্থীদের পরীক্ষার অন্তত ৪৫ মিনিট আগে নির্ধারিত কেন্দ্রে উপস্থিত থাকার পরামর্শ দেওয়া হয়। প্রবেশপত্রের রঙিন প্রিন্ট কপি, উচ্চ মাধ্যমিক পরীক্ষার রেজিস্ট্রেশন কার্ড এবং নির্ধারিত কলম সঙ্গে রাখা বাধ্যতামূলক। পরীক্ষা চলাকালে কোনো ধরনের ইলেকট্রনিক ডিভাইস, মোবাইল ফোন বা স্মার্টওয়াচ বহন করা সম্পূর্ণ নিষিদ্ধ।\n\nএছাড়াও শহরের বাইরে থেকে আগত শিক্ষার্থী ও অভিভাবকদের জন্য কাজলা, বিনোদপুর ও তালাইমারী এলাকা থেকে পর্যাপ্ত যাতায়াত সুবিধা থাকে। সিটপ্ল্যান ও সর্বশেষ সময়সূচি অবশ্যই বিশ্ববিদ্যালয়ের অফিসিয়াল ওয়েবসাইট থেকে যাচাই করে নেবেন।',
    authorId: 'system-sample',
    isSample: true,
  },
  {
    id: 'sample-news-2',
    title: 'এসএসসি ও এইচএসসি শিক্ষার্থীদের জন্য কার্যকর রিভিশন রুটিন তৈরির ৫টি কৌশল',
    category: 'routine',
    source: 'শিক্ষা পরামর্শ বিভাগ',
    publishedLabel: '২ দিন আগে',
    excerpt: 'অল্প সময়ে পুরো সিলেবাস রিভিশন এবং মডেল টেস্ট দিয়ে নিজের দুর্বলতা দূর করার বাস্তবসম্মত পদ্ধতি।',
    body: '১. প্রথমেই কঠিন ও বেশি নম্বরের অধ্যায়গুলো চিহ্নিত করুন।\n২. প্রতিদিন সকালের শান্ত সময়ে গণিত, পদার্থবিজ্ঞান বা জটিল সূত্রের বিষয়গুলো অনুশীলন করুন।\n৩. প্রতি সপ্তাহে অন্তত একটি পূর্ণাঙ্গ মডেল টেস্ট দিয়ে সময় ব্যবস্থাপনা পরীক্ষা করুন।\n৪. ভুল হওয়া প্রশ্নগুলো একটি আলাদা খাতায় নোট করে পরীক্ষার আগের দিন দেখুন।\n৫. পর্যাপ্ত ঘুম ও স্বাস্থ্যকর খাবার নিশ্চিত করুন, যাতে পরীক্ষার হলে মনোযোগ অটুট থাকে।',
    authorId: 'system-sample',
    isSample: true,
  },
  {
    id: 'sample-news-3',
    title: 'সরকারি ও বেসরকারি শিক্ষাবৃত্তি আবেদনের সময় যা যা খেয়াল রাখবেন',
    category: 'scholarship',
    source: 'বৃত্তি তথ্য ডেস্ক',
    publishedLabel: '৪ দিন আগে',
    excerpt: 'শিক্ষাবৃত্তি ও উপবৃত্তির ফরম পূরণে ব্যাংক হিসাব, জন্মনিবন্ধন ও প্রতিষ্ঠান প্রধানের প্রত্যয়নপত্র সংক্রান্ত জরুরি তথ্য।',
    body: 'দেশের বিভিন্ন শিক্ষা বোর্ড, প্রধানমন্ত্রীর শিক্ষা সহায়তা ট্রাস্ট এবং বিভিন্ন ফাউন্ডেশন প্রতিবছর মেধাবী ও অসচ্ছল শিক্ষার্থীদের জন্য বৃত্তি প্রদান করে। আবেদনের সময় শিক্ষার্থীর নাম, জন্মনিবন্ধন নম্বর, অভিভাবকের জাতীয় পরিচয়পত্র ও সক্রিয় ব্যাংক/মোবাইল ব্যাংকিং হিসাবের তথ্য নির্ভুলভাবে দিতে হবে।\n\nঅসম্পূর্ণ তথ্য বা ভুল মোবাইল নম্বর দিলে অনুমোদন প্রক্রিয়া বিলম্বিত হতে পারে। তাই চূড়ান্ত জমা দেওয়ার আগে প্রতিটি তথ্য অন্তত দুইবার যাচাই করুন এবং প্রিন্ট কপি সংরক্ষণ করুন।',
    authorId: 'system-sample',
    isSample: true,
  },
  {
    id: 'sample-news-4',
    title: 'রাজশাহী শিক্ষাবোর্ডের পরীক্ষা ও ফলাফল সংক্রান্ত সর্বশেষ সতর্কবার্তা',
    category: 'notice',
    source: 'রাজশাহী শিক্ষা বার্তা',
    publishedLabel: '১ সপ্তাহ আগে',
    excerpt: 'গুজবে কান না দিয়ে যেকোনো রুটিন, পুনঃনিরীক্ষণ ও ফলাফলের জন্য অফিসিয়াল পোর্টাল ব্যবহারের আহ্বান।',
    body: 'পরীক্ষার সময়সূচি পরিবর্তন বা ফলাফল প্রকাশের তারিখ নিয়ে সামাজিক যোগাযোগমাধ্যমে অনেক সময় ভ্রান্ত তথ্য ছড়ানো হয়। শিক্ষার্থী ও অভিভাবকদের প্রতি অনুরোধ, কেবল রাজশাহী মাধ্যমিক ও উচ্চ মাধ্যমিক শিক্ষা বোর্ড এবং নিজ নিজ শিক্ষাপ্রতিষ্ঠানের অফিসিয়াল নোটিশের ওপর নির্ভর করুন।',
    authorId: 'system-sample',
    isSample: true,
  },
];
