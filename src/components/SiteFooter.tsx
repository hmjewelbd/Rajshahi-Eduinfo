import {
  Clock,
  Crown,
  Edit3,
  ExternalLink,
  Mail,
  MapPin,
  MessageCircle,
  MessageSquareText,
  Phone,
  Plus,
  ShieldCheck,
} from 'lucide-react';
import {
  APP_BRAND_NAME,
  buildWhatsAppUrl,
  getMenuLabel,
  toBengaliDigits,
  type AppTab,
  type SiteSettings,
} from '../types';

interface Props {
  settings: SiteSettings;
  isAdmin: boolean;
  institutionCount: number;
  noteCount: number;
  reviewCount: number;
  onNavigateTab: (tab: AppTab) => void;
  onQuickSearch: (area: string, queryText: string) => void;
  onOpenAddInstitution: () => void;
  onOpenPayment: () => void;
  onOpenEditSiteSettings: () => void;
  onOpenSupportChat?: () => void;
}

export function SiteFooter({
  settings,
  isAdmin,
  institutionCount,
  noteCount,
  reviewCount,
  onNavigateTab,
  onQuickSearch,
  onOpenAddInstitution,
  onOpenPayment,
  onOpenEditSiteSettings,
  onOpenSupportChat,
}: Props) {
  const waHref = buildWhatsAppUrl(
    settings.supportWhatsapp || settings.supportPhone,
    `আসসালামু আলাইকুম, ${APP_BRAND_NAME} সম্পর্কে আমার কিছু জানার আছে।`
  );

  const popularAreas = ['সাহেব বাজার', 'তালাইমারী', 'লক্ষ্মীপুর', 'উপশহর', 'বিনোদপুর', 'কাজলা'];
  const quickTopics = [
    { label: 'গণিত সেরা কোচিং/স্যার', q: 'গণিত কোথায় ভালো পড়ানো হয়?' },
    { label: 'কম রেটে প্রাইভেট স্যার', q: 'কোন স্যারের রেট কম?' },
    { label: 'কম খরচে পড়াশোনা', q: 'কোথায় পড়লে খরচ কম?' },
    { label: 'ইংরেজি ও ICT ব্যাচ', q: 'ইংরেজি ICT' },
  ];

  return (
    <footer
      className={`no-print mt-14 border-t transition-colors ${
        isAdmin
          ? 'bg-gradient-to-b from-[#1E1912] to-[#14100B] text-amber-50 border-amber-500/45'
          : 'bg-[#0F2421] text-slate-100 border-teal-900/60'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 md:px-6 pt-10 md:pt-12 pb-[calc(5.25rem+env(safe-area-inset-bottom))] lg:pb-[max(2rem,env(safe-area-inset-bottom))] space-y-8">
        {/* Top Notice Strip */}
        {(settings.noticeText || isAdmin) && (
          <div
            className={`rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs border ${
              isAdmin
                ? 'bg-amber-500/12 border-amber-400/35 text-amber-100'
                : 'bg-teal-900/45 border-teal-700/50 text-teal-100'
            }`}
          >
            <div className="flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-amber-300" />
              <p className="leading-relaxed">{settings.noticeText}</p>
            </div>
            {isAdmin && (
              <button
                type="button"
                onClick={onOpenEditSiteSettings}
                className="min-h-[36px] px-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Edit3 className="w-3.5 h-3.5" />
                ফুটার তথ্য এডিট করুন
              </button>
            )}
          </div>
        )}

        {/* Main 4-Column Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 text-sm">
          {/* Col 1: Brand & Live Stats */}
          <div className="space-y-3.5">
            <div>
              <p className="font-display text-xl font-bold tracking-tight text-white">
                {APP_BRAND_NAME}
              </p>
              <p className={`text-xs font-medium mt-0.5 ${isAdmin ? 'text-amber-300' : 'text-teal-300'}`}>
                {settings.tagline}
              </p>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              {settings.aboutText}
            </p>
            <div className="grid grid-cols-3 gap-2 pt-1 text-center">
              <div className="rounded-xl bg-white/7 border border-white/10 py-2 px-1">
                <p className="text-sm font-bold tabular-nums text-white">{toBengaliDigits(institutionCount)}</p>
                <p className="text-[10px] text-slate-300">প্রতিষ্ঠান</p>
              </div>
              <div className="rounded-xl bg-white/7 border border-white/10 py-2 px-1">
                <p className="text-sm font-bold tabular-nums text-white">{toBengaliDigits(noteCount)}</p>
                <p className="text-[10px] text-slate-300">নোটস</p>
              </div>
              <div className="rounded-xl bg-white/7 border border-white/10 py-2 px-1">
                <p className="text-sm font-bold tabular-nums text-white">{toBengaliDigits(reviewCount)}</p>
                <p className="text-[10px] text-slate-300">রিভিউ</p>
              </div>
            </div>
          </div>

          {/* Col 2: Quick Navigation */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wide text-amber-300">
              দ্রুত মেনু
            </h3>
            <ul className="space-y-2 text-xs text-slate-200">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateTab('directory')}
                  className="hover:text-amber-300 transition-colors"
                >
                  • {getMenuLabel(settings, 'directory')} ডিরেক্টরি
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateTab('offers')}
                  className="hover:text-purple-300 transition-colors"
                >
                  • {getMenuLabel(settings, 'offers')} ও নোটিশ
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateTab('compare')}
                  className="hover:text-indigo-300 transition-colors"
                >
                  • {getMenuLabel(settings, 'compare')} টুল
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateTab('admission')}
                  className="hover:text-cyan-300 transition-colors font-semibold text-cyan-200"
                >
                  • {getMenuLabel(settings, 'admission')} ক্যালেন্ডার ও ফরম পূরণ
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateTab('notes')}
                  className="hover:text-emerald-300 transition-colors"
                >
                  • {getMenuLabel(settings, 'notes')} ও লেকচার শীট
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateTab('generator')}
                  className="hover:text-blue-300 transition-colors"
                >
                  • {getMenuLabel(settings, 'generator')} জেনারেটর
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateTab('mess')}
                  className="hover:text-sky-300 transition-colors"
                >
                  • {getMenuLabel(settings, 'mess')} ও হোস্টেল তথ্য
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateTab('house')}
                  className="hover:text-amber-300 transition-colors"
                >
                  • {getMenuLabel(settings, 'house')} ভাড়া ও ফ্ল্যাট
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateTab('food')}
                  className="hover:text-orange-300 transition-colors"
                >
                  • {getMenuLabel(settings, 'food')} ও ফাস্টফুড
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateTab('news')}
                  className="hover:text-rose-300 transition-colors"
                >
                  • {getMenuLabel(settings, 'news')} ও আপডেট
                </button>
              </li>
              <li className="pt-1 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={onOpenAddInstitution}
                  className="min-h-[34px] px-3 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  তালিকায় যুক্ত হন
                </button>
                <button
                  type="button"
                  onClick={onOpenPayment}
                  className="min-h-[34px] px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-bold inline-flex items-center gap-1"
                >
                  <Crown className="w-3.5 h-3.5" />
                  প্রো প্ল্যান
                </button>
              </li>
            </ul>
          </div>

          {/* Col 3: Popular Areas & Smart Queries */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wide text-amber-300">
              জনপ্রিয় এলাকা ও স্মার্ট খোঁজ
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {popularAreas.map((area) => (
                <button
                  key={area}
                  type="button"
                  onClick={() => onQuickSearch(area, '')}
                  className="px-2.5 py-1 rounded-lg bg-white/8 hover:bg-white/16 border border-white/10 text-[11px] text-slate-100"
                >
                  {area}
                </button>
              ))}
            </div>
            <ul className="space-y-1.5 pt-1 text-xs text-slate-300">
              {quickTopics.map((item) => (
                <li key={item.label}>
                  <button
                    type="button"
                    onClick={() => onQuickSearch('সকল এলাকা', item.q)}
                    className="hover:text-teal-300 transition-colors"
                  >
                    → {item.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Col 4: Contact & Helpline */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wide text-amber-300">
              যোগাযোগ ও হেল্পলাইন
            </h3>
            <div className="space-y-2.5 text-xs text-slate-200">
              {settings.officeAddress && (
                <p className="flex items-start gap-2">
                  <MapPin className="w-4 h-4 text-teal-300 shrink-0 mt-0.5" />
                  <span>{settings.officeAddress}</span>
                </p>
              )}
              {settings.officeHours && (
                <p className="flex items-start gap-2">
                  <Clock className="w-4 h-4 text-teal-300 shrink-0 mt-0.5" />
                  <span>{settings.officeHours}</span>
                </p>
              )}
              {settings.supportPhone && (
                <a
                  href={`tel:${settings.supportPhone.replace(/\s+/g, '')}`}
                  className="flex items-center gap-2 hover:text-teal-300 tabular-nums"
                >
                  <Phone className="w-4 h-4 text-teal-300 shrink-0" />
                  <span>{settings.supportPhone}</span>
                </a>
              )}
              {settings.supportEmail && (
                <a
                  href={`mailto:${settings.supportEmail}`}
                  className="flex items-center gap-2 hover:text-teal-300 break-all"
                >
                  <Mail className="w-4 h-4 text-teal-300 shrink-0" />
                  <span>{settings.supportEmail}</span>
                </a>
              )}

              <div className="flex flex-wrap gap-2 pt-1">
                {onOpenSupportChat && (
                  <button
                    type="button"
                    onClick={onOpenSupportChat}
                    className="min-h-[36px] px-3 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-[11px] font-semibold inline-flex items-center gap-1.5"
                  >
                    <MessageSquareText className="w-3.5 h-3.5" />
                    লাইভ হেল্প চ্যাট
                  </button>
                )}
                {waHref && (
                  <a
                    href={waHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[36px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold inline-flex items-center gap-1.5"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    WhatsApp সাপোর্ট
                  </a>
                )}
                {settings.facebookUrl && /^https?:\/\//i.test(settings.facebookUrl) && (
                  <a
                    href={settings.facebookUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[36px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                  >
                    <ExternalLink className="w-3 h-3" />
                    Facebook
                  </a>
                )}
                {settings.youtubeUrl && /^https?:\/\//i.test(settings.youtubeUrl) && (
                  <a
                    href={settings.youtubeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[36px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                  >
                    <ExternalLink className="w-3 h-3" />
                    YouTube
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Copyright Row */}
        <div className="pt-5 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-400">
          <span>{settings.copyrightText}</span>
          <span>তৈরি ও পরিচালনায়: {APP_BRAND_NAME} · রাজশাহী, বাংলাদেশ</span>
        </div>
      </div>
    </footer>
  );
}
