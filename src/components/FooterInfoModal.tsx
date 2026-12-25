import { ModalBackButton } from './ModalBackButton';
import {
  BookOpen,
  Clock,
  HelpCircle,
  Info,
  Mail,
  MapPin,
  MessageCircle,
  MessageSquareText,
  Phone,
  Shield,
  ScrollText,
  X,
} from 'lucide-react';
import {
  APP_BRAND_NAME,
  buildWhatsAppUrl,
  toBengaliDigits,
  type SiteSettings,
} from '../types';

export type FooterInfoPage = 'about' | 'terms' | 'privacy' | 'faq' | 'guide' | 'contact';

interface FooterInfoModalProps {
  page: FooterInfoPage | null;
  settings: SiteSettings;
  institutionCount: number;
  noteCount: number;
  reviewCount: number;
  onClose: () => void;
  onOpenSupportChat?: () => void;
}

const PAGE_TITLES: Record<FooterInfoPage, { title: string; subtitle: string; icon: typeof Info }> = {
  about: {
    title: 'আমাদের সম্পর্কে',
    subtitle: `${APP_BRAND_NAME}-এর লক্ষ্য ও সেবাসমূহ`,
    icon: Info,
  },
  terms: {
    title: 'নীতি ও শর্তাবলী',
    subtitle: 'প্ল্যাটফর্ম ব্যবহারের সাধারণ নিয়মাবলি',
    icon: ScrollText,
  },
  privacy: {
    title: 'গোপনীয়তা নীতি',
    subtitle: 'আপনার তথ্যের নিরাপত্তা ও গোপনীয়তা সুরক্ষা',
    icon: Shield,
  },
  faq: {
    title: 'সাধারণ প্রশ্ন (FAQ)',
    subtitle: 'সচরাচর জিজ্ঞাসিত প্রশ্ন ও উত্তর',
    icon: HelpCircle,
  },
  guide: {
    title: 'ব্যবহার নির্দেশিকা',
    subtitle: 'শিক্ষার্থী, অভিভাবক ও শিক্ষকদের দ্রুত সহায়িকা',
    icon: BookOpen,
  },
  contact: {
    title: 'যোগাযোগ ও সহায়তা',
    subtitle: 'আমাদের সাপোর্ট টিমের সাথে সরাসরি যুক্ত হোন',
    icon: Phone,
  },
};

export function FooterInfoModal({
  page,
  settings,
  institutionCount,
  noteCount,
  reviewCount,
  onClose,
  onOpenSupportChat,
}: FooterInfoModalProps) {
  if (!page) return null;

  const meta = PAGE_TITLES[page];
  const Icon = meta.icon;
  const waHref = buildWhatsAppUrl(
    settings.supportWhatsapp || settings.supportPhone,
    `আসসালামু আলাইকুম, ${APP_BRAND_NAME} সম্পর্কে আমার কিছু জানার আছে।`
  );

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label={meta.title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-full min-w-0 sm:max-w-2xl max-h-[88dvh] flex flex-col rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#101A18] border border-slate-200 dark:border-[#223532] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-2.5 px-4 sm:px-5 py-4 border-b border-slate-200 dark:border-[#1E2E2B]">
          <div className="flex items-center gap-2.5 min-w-0">
            <ModalBackButton onClick={onClose} />
            <span className="w-9 h-9 rounded-2xl bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 inline-flex items-center justify-center shrink-0">
              <Icon className="w-4.5 h-4.5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
                {meta.title}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{meta.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="min-h-[36px] min-w-[36px] rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-[#1C2B28] inline-flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 overflow-y-auto text-sm leading-relaxed text-slate-700 dark:text-slate-200 space-y-4">
          {page === 'about' && (
            <>
              <p>{settings.aboutText}</p>
              <div className="grid grid-cols-3 gap-2.5 text-center pt-1">
                <div className="rounded-2xl border border-slate-200 dark:border-[#223532] p-3">
                  <p className="text-lg font-bold tabular-nums text-teal-700 dark:text-teal-300">
                    {toBengaliDigits(institutionCount)}+
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">অনুমোদিত তালিকা</p>
                </div>
                <div className="rounded-2xl border border-slate-200 dark:border-[#223532] p-3">
                  <p className="text-lg font-bold tabular-nums text-teal-700 dark:text-teal-300">
                    {toBengaliDigits(noteCount)}+
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">নোটস ও শীট</p>
                </div>
                <div className="rounded-2xl border border-slate-200 dark:border-[#223532] p-3">
                  <p className="text-lg font-bold tabular-nums text-teal-700 dark:text-teal-300">
                    {toBengaliDigits(reviewCount)}+
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">শিক্ষার্থীর রিভিউ</p>
                </div>
              </div>
              <div className="space-y-1.5 text-xs">
                <h3 className="font-bold text-slate-900 dark:text-slate-100">প্রধান সুবিধাসমূহ</h3>
                <ul className="space-y-1 list-disc pl-5 text-slate-600 dark:text-slate-300">
                  <li>রাজশাহীর কোচিং সেন্টার, প্রাইভেট শিক্ষক, স্কুল, কলেজ, মাদ্রাসা ও বিশ্ববিদ্যালয়ের যাচাইকৃত ডিরেক্টরি।</li>
                  <li>ভর্তি ক্যালেন্ডার, সরাসরি আবেদন লিংক ও সর্বশেষ রাজশাহী/জাতীয় শিক্ষা সংবাদ।</li>
                  <li>পাশাপাশি ৩টি প্রতিষ্ঠানের ফি, রেটিং ও সুবিধা তুলনা।</li>
                  <li>লেকচার শীট, নোটস ও প্রো সদস্যদের জন্য A4 / A3 বুকলেট প্রশ্নপত্র জেনারেটর।</li>
                  <li>শিক্ষার্থীদের জন্য মেস/হোস্টেল, বাসা ভাড়া ও খাবারের প্রয়োজনীয় তথ্য।</li>
                </ul>
              </div>
            </>
          )}

          {page === 'terms' && (
            <div className="space-y-3 text-xs sm:text-sm">
              <p>
                <strong>১. তথ্য যাচাই ও অনুমোদন:</strong> নতুন প্রতিষ্ঠান, শিক্ষক বা অফার যুক্ত করলে তা সুপার এডমিন যাচাই ও অনুমোদনের পর সর্বজনীনভাবে প্রদর্শিত হয়।
              </p>
              <p>
                <strong>২. তথ্য সংশোধন:</strong> কোনো তালিকার তথ্য পরিবর্তন করতে হলে আবেদনকারীর লগইন অ্যাকাউন্ট থেকে সংশোধন অনুরোধ পাঠাতে হবে।
              </p>
              <p>
                <strong>৩. ভর্তি আবেদন লিংক:</strong> প্রতিটি ভর্তি কার্ডে সরকারি/অফিসিয়াল সরাসরি আবেদন লিংক যুক্ত করা হয়; আবেদনের আগে সংশ্লিষ্ট প্রতিষ্ঠানের মূল বিজ্ঞপ্তি দেখে নেওয়া বাধ্যতামূলক।
              </p>
              <p>
                <strong>৪. প্রো সদস্যতা ও প্রশ্নপত্র জেনারেটর:</strong> প্রশ্নপত্র জেনারেটর শুধুমাত্র সক্রিয় প্রো সদস্য ও সুপার এডমিনের জন্য সংরক্ষিত। তৈরি প্রশ্নপত্র শিক্ষামূলক ও ব্যক্তিগত/প্রাতিষ্ঠানিক ব্যবহারের জন্য প্রযোজ্য।
              </p>
              <p>
                <strong>৫. শালীনতা ও রিভিউ নীতি:</strong> ভিত্তিহীন অভিযোগ, বিদ্বেষমূলক মন্তব্য বা ভুয়া তথ্য প্রকাশ করলে এডমিন তা যেকোনো সময় অপসারণ করতে পারবেন।
              </p>
            </div>
          )}

          {page === 'privacy' && (
            <div className="space-y-3 text-xs sm:text-sm">
              <p>
                <strong>১. সংগৃহীত তথ্য:</strong> Google লগইনের মাধ্যমে শুধু আপনার নাম, ইমেইল এবং প্রোফাইল ছবি নেওয়া হয়। আপনি নিজে প্রতিষ্ঠান, নোটস, রিভিউ বা নিউজলেটারে তথ্য জমা না দিলে অতিরিক্ত কোনো ব্যক্তিগত তথ্য সংরক্ষণ করা হয় না।
              </p>
              <p>
                <strong>২. নিউজলেটার ও পেমেন্ট গোপনীয়তা:</strong> নিউজলেটারে দেওয়া ইমেইল ও পেমেন্ট যাচাইয়ের তথ্য সর্বজনীনভাবে প্রদর্শিত হয় না; শুধু সুপার এডমিন নিরাপত্তা নীতির আওতায় তা দেখতে পারেন।
              </p>
              <p>
                <strong>৩. তৃতীয় পক্ষের কাছে বিক্রি নয়:</strong> আমরা কখনোই ব্যবহারকারীর ব্যক্তিগত তথ্য বিজ্ঞাপনদাতা বা কোনো তৃতীয় পক্ষের কাছে বিক্রি করি না।
              </p>
              <p>
                <strong>৪. তথ্য মুছে ফেলা:</strong> আপনার ব্যক্তিগত অ্যাকাউন্ট বা সংরক্ষিত তথ্য সংশোধন/মুছে ফেলতে নিচের যোগাযোগের মাধ্যমে সরাসরি অনুরোধ জানাতে পারবেন।
              </p>
            </div>
          )}

          {page === 'faq' && (
            <div className="space-y-3 text-xs sm:text-sm">
              <div>
                <p className="font-bold text-slate-900 dark:text-slate-100">
                  আমার প্রতিষ্ঠান বা কোচিং কীভাবে তালিকায় যুক্ত করব?
                </p>
                <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                  লগইন করে “প্রতিষ্ঠান / শিক্ষক যুক্ত করুন” বাটনে তথ্য জমা দিন। সুপার এডমিন যাচাই করে অনুমোদন করলে তা সাথে সাথে ডিরেক্টরিতে দেখাবে।
                </p>
              </div>
              <div>
                <p className="font-bold text-slate-900 dark:text-slate-100">
                  প্রশ্নপত্র জেনারেটর কি সবার জন্য ফ্রি?
                </p>
                <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                  প্রশ্নপত্র জেনারেটর প্রো (Pro) সদস্যদের জন্য সংরক্ষিত। সক্রিয় প্রো প্ল্যানে PDF ও Word (.docx) ফরম্যাটে A4/A3 বুকলেট প্রশ্নপত্র তৈরি ও সংরক্ষণ করা যায়।
                </p>
              </div>
              <div>
                <p className="font-bold text-slate-900 dark:text-slate-100">
                  কোনো প্রতিষ্ঠানের তথ্য ভুল থাকলে কী করব?
                </p>
                <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                  প্রতিষ্ঠানের বিস্তারিত পাতায় “তথ্য সংশোধন অনুরোধ” অপশন ব্যবহার করুন অথবা হেল্প চ্যাটে জানান।
                </p>
              </div>
              <div>
                <p className="font-bold text-slate-900 dark:text-slate-100">
                  তালিকায় আমার এলাকা না থাকলে কীভাবে খুঁজব?
                </p>
                <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                  এলাকা ড্রপডাউনের নিচে “+ অন্যান্য এলাকা (নিজে লিখুন)” সিলেক্ট করে অথবা ফুটারের সার্চ বক্সে সরাসরি এলাকার নাম লিখে খুঁজতে পারবেন।
                </p>
              </div>
            </div>
          )}

          {page === 'guide' && (
            <div className="space-y-3 text-xs sm:text-sm">
              <p>
                <strong>শিক্ষার্থীদের জন্য:</strong> স্মার্ট সার্চ ও এলাকা ফিল্টার ব্যবহার করে সেরা কোচিং/শিক্ষক খুঁজুন, তুলনা টুলে সর্বোচ্চ ৩টি প্রতিষ্ঠান পাশাপাশি মিলিয়ে দেখুন, এবং ভর্তি ও শিক্ষা নিউজ মেনু থেকে আপডেট নিন।
              </p>
              <p>
                <strong>শিক্ষক ও প্রতিষ্ঠান প্রধানদের জন্য:</strong> নিজের প্রতিষ্ঠান/ব্যাচ যুক্ত করুন, প্রয়োজনীয় নোটস বা লেকচার শীট শেয়ার করুন এবং প্রো প্ল্যান নিয়ে বিভাগভিত্তিক ছাপার উপযোগী প্রশ্নপত্র (PDF/DOCX) তৈরি করুন।
              </p>
              <p>
                <strong>আবাসন ও খাবার খুঁজতে:</strong> উপরের বা নিচের নেভিগেশন বার থেকে “মেস”, “বাসা” ও “খাবার” মেনুতে গিয়ে রাজশাহীর এলাকাভিত্তিক প্রয়োজনীয় তথ্য দেখুন।
              </p>
            </div>
          )}

          {page === 'contact' && (
            <div className="space-y-3 text-xs sm:text-sm">
              <p className="text-slate-600 dark:text-slate-300">
                প্রতিষ্ঠান যুক্তকরণ, তথ্য সংশোধন, প্রো প্ল্যান পেমেন্ট অথবা যেকোনো কারিগরি সহায়তার জন্য সরাসরি যোগাযোগ করুন:
              </p>
              <div className="space-y-2 rounded-2xl border border-slate-200 dark:border-[#223532] p-4">
                {settings.officeAddress && (
                  <p className="flex items-start gap-2">
                    <MapPin className="w-4 h-4 text-teal-600 dark:text-teal-300 shrink-0 mt-0.5" />
                    <span>{settings.officeAddress}</span>
                  </p>
                )}
                {settings.officeHours && (
                  <p className="flex items-start gap-2">
                    <Clock className="w-4 h-4 text-teal-600 dark:text-teal-300 shrink-0 mt-0.5" />
                    <span>{settings.officeHours}</span>
                  </p>
                )}
                {settings.supportPhone && (
                  <a
                    href={`tel:${settings.supportPhone.replace(/\s+/g, '')}`}
                    className="flex items-center gap-2 font-semibold text-teal-700 dark:text-teal-300 hover:underline tabular-nums"
                  >
                    <Phone className="w-4 h-4 shrink-0" />
                    <span>{settings.supportPhone}</span>
                  </a>
                )}
                {settings.supportEmail && (
                  <a
                    href={`mailto:${settings.supportEmail}`}
                    className="flex items-center gap-2 font-semibold text-teal-700 dark:text-teal-300 hover:underline break-all"
                  >
                    <Mail className="w-4 h-4 shrink-0" />
                    <span>{settings.supportEmail}</span>
                  </a>
                )}
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                {onOpenSupportChat && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenSupportChat();
                    }}
                    className="min-h-[40px] px-4 rounded-xl bg-teal-700 hover:bg-teal-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <MessageSquareText className="w-4 h-4" />
                    লাইভ হেল্প চ্যাট খুলুন
                  </button>
                )}
                {waHref && (
                  <a
                    href={waHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>WhatsApp সাপোর্ট</span>
                  </a>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
