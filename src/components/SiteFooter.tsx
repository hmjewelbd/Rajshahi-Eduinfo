import { useMemo, useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Crown,
  Edit3,
  ExternalLink,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  MessageSquareText,
  Phone,
  Plus,
  Search,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { db } from '../firebase';
import {
  APP_BRAND_NAME,
  buildWhatsAppUrl,
  getMenuLabel,
  RAJSHAHI_AREAS,
  toBengaliDigits,
  type AppTab,
  type SiteSettings,
} from '../types';
import { FooterInfoModal, type FooterInfoPage } from './FooterInfoModal';


const NEWSLETTER_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NEWSLETTER_CACHE_KEY = 'reh_newsletter_subscribed_v1';

async function hashEmailToDocId(email: string): Promise<string> {
  const normalized = email.trim().toLowerCase();
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const encoded = new TextEncoder().encode(normalized);
      const buf = await crypto.subtle.digest('SHA-256', encoded);
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // fallback below
  }
  // Safe deterministic fallback matching ^[a-zA-Z0-9_-]+$
  let h = 2166136261;
  for (let i = 0; i < normalized.length; i++) {
    h ^= normalized.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `sub_${(h >>> 0).toString(16)}_${normalized.length}`;
}

interface Props {
  settings: SiteSettings;
  isAdmin: boolean;
  areas?: string[];
  institutionCount: number;
  noteCount: number;
  reviewCount: number;
  onNavigateTab: (tab: AppTab) => void;
  onOpenCompare?: () => void;
  onQuickSearch: (area: string, queryText: string) => void;
  onOpenAddInstitution: () => void;
  onOpenPayment: () => void;
  onOpenEditSiteSettings: () => void;
  onOpenSupportChat?: () => void;
  onNotify?: (msg: string) => void;
}

export function SiteFooter({
  settings,
  isAdmin,
  areas = RAJSHAHI_AREAS,
  institutionCount,
  noteCount,
  reviewCount,
  onNavigateTab,
  onOpenCompare,
  onQuickSearch,
  onOpenAddInstitution,
  onOpenPayment,
  onOpenEditSiteSettings,
  onOpenSupportChat,
  onNotify,
}: Props) {
  const waHref = buildWhatsAppUrl(
    settings.supportWhatsapp || settings.supportPhone,
    `আসসালামু আলাইকুম, ${APP_BRAND_NAME} সম্পর্কে আমার কিছু জানার আছে।`
  );

  const [footerAreaQuery, setFooterAreaQuery] = useState('');
  const [showAllAreas, setShowAllAreas] = useState(false);
  const [infoPage, setInfoPage] = useState<FooterInfoPage | null>(null);

  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterStatus, setNewsletterStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [newsletterMessage, setNewsletterMessage] = useState('');

  const allAreas = useMemo(
    () => areas.filter((a) => a && a !== 'সকল এলাকা'),
    [areas]
  );

  const customAddedSet = useMemo(
    () => new Set((settings.customAreas || []).map((a) => a.trim().toLowerCase())),
    [settings.customAreas]
  );

  const filteredAreas = useMemo(() => {
    const q = footerAreaQuery.trim().toLowerCase();
    if (!q) return allAreas;
    return allAreas.filter((a) => a.toLowerCase().includes(q));
  }, [allAreas, footerAreaQuery]);

  const visibleAreas = useMemo(() => {
    if (footerAreaQuery.trim() || showAllAreas) return filteredAreas;
    return filteredAreas.slice(0, 8);
  }, [filteredAreas, footerAreaQuery, showAllAreas]);

  const quickTopics: Array<{ label: string; q?: string; tab?: AppTab }> = [
    { label: 'গণিত সেরা কোচিং/স্যার', q: 'গণিত কোথায় ভালো পড়ানো হয়?' },
    { label: 'কম রেটে প্রাইভেট স্যার', q: 'কোন স্যারের রেট কম?' },
    { label: 'কম খরচে পড়াশোনা', q: 'কোথায় পড়লে খরচ কম?' },
    { label: 'ইংরেজি ও ICT ব্যাচ', q: 'ইংরেজি ICT' },
    { label: 'এডমিশন ক্যালেন্ডার ও ফরম পূরণ', tab: 'admission' },
    { label: 'ছাত্র/ছাত্রী মেস ও বাসা ভাড়া', tab: 'house' },
    { label: 'রাজশাহীর বিশেষজ্ঞ ডাক্তার ও চেম্বার', tab: 'doctors' },
  ];

  function handleFooterAreaSubmit(e: React.FormEvent) {
    e.preventDefault();
    const clean = footerAreaQuery.trim().replace(/\s+/g, ' ');
    if (!clean) {
      onQuickSearch('সকল এলাকা', '');
      return;
    }
    const exact = allAreas.find((a) => a.toLowerCase() === clean.toLowerCase());
    onQuickSearch(exact || clean, '');
    setFooterAreaQuery('');
  }

  async function handleNewsletterSubmit(e: React.FormEvent) {
    e.preventDefault();
    const clean = newsletterEmail.trim().toLowerCase();
    if (!clean || clean.length > 160 || !NEWSLETTER_EMAIL_REGEX.test(clean)) {
      setNewsletterStatus('error');
      setNewsletterMessage('অনুগ্রহ করে একটি সঠিক ইমেইল ঠিকানা লিখুন।');
      return;
    }
    try {
      const savedListRaw = localStorage.getItem(NEWSLETTER_CACHE_KEY);
      const savedList: string[] = savedListRaw ? JSON.parse(savedListRaw) : [];
      if (Array.isArray(savedList) && savedList.includes(clean)) {
        setNewsletterStatus('success');
        setNewsletterMessage('এই ইমেইলটি ইতিমধ্যেই শিক্ষা আপডেট তালিকায় যুক্ত আছে।');
        setNewsletterEmail('');
        return;
      }
    } catch {
      // ignore storage read error
    }

    setNewsletterStatus('loading');
    setNewsletterMessage('');
    try {
      const subId = await hashEmailToDocId(clean);
      await setDoc(doc(db, 'newsletterSubscribers', subId), {
        email: clean,
        source: 'footer',
        createdAt: serverTimestamp(),
      });
      try {
        const prevRaw = localStorage.getItem(NEWSLETTER_CACHE_KEY);
        const prev: string[] = prevRaw ? JSON.parse(prevRaw) : [];
        const next = Array.from(new Set([...(Array.isArray(prev) ? prev : []), clean])).slice(-10);
        localStorage.setItem(NEWSLETTER_CACHE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage write error
      }
      setNewsletterStatus('success');
      setNewsletterMessage('ধন্যবাদ! আপনি সফলভাবে শিক্ষা আপডেট নিউজলেটারে যুক্ত হয়েছেন।');
      setNewsletterEmail('');
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'permission-denied') {
        // Deterministic ID already exists (updates are locked for privacy)
        setNewsletterStatus('success');
        setNewsletterMessage('আপনার ইমেইলটি ইতিমধ্যেই আমাদের আপডেট তালিকায় সংরক্ষিত রয়েছে।');
        setNewsletterEmail('');
      } else {
        setNewsletterStatus('error');
        setNewsletterMessage('এখনই সাবস্ক্রাইব করা যায়নি। একটু পর আবার চেষ্টা করুন।');
      }
    }
  }

  const footerInfoLinks: Array<{ id: FooterInfoPage; label: string }> = [
    { id: 'about', label: 'আমাদের সম্পর্কে' },
    { id: 'terms', label: 'নীতি ও শর্তাবলী' },
    { id: 'privacy', label: 'গোপনীয়তা নীতি' },
    { id: 'faq', label: 'সাধারণ প্রশ্ন (FAQ)' },
    { id: 'guide', label: 'ব্যবহার নির্দেশিকা' },
    { id: 'contact', label: 'যোগাযোগ' },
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
            <div className="flex items-center gap-3">
              <img
                src={`${import.meta.env.BASE_URL}logo-transparent.png`}
                alt={`${APP_BRAND_NAME} লোগো`}
                loading="lazy"
                decoding="async"
                className="w-12 h-11 object-contain shrink-0 drop-shadow-[0_2px_6px_rgba(0,0,0,0.35)]"
              />
              <div className="min-w-0">
                <p className="font-display text-xl font-bold tracking-tight text-white">
                  {APP_BRAND_NAME}
                </p>
                <p className={`text-xs font-medium mt-0.5 ${isAdmin ? 'text-amber-300' : 'text-teal-300'}`}>
                  {settings.tagline}
                </p>
              </div>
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
                  onClick={() => (onOpenCompare ? onOpenCompare() : onNavigateTab('directory'))}
                  className="hover:text-indigo-300 transition-colors"
                >
                  • {getMenuLabel(settings, 'compare')} টুল (প্রতিষ্ঠানের ভেতর)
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
                  • {getMenuLabel(settings, 'generator')} জেনারেটর (প্রো)
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateTab('doctors')}
                  className="hover:text-cyan-300 transition-colors font-semibold text-cyan-200"
                >
                  • {getMenuLabel(settings, 'doctors')} ও চেম্বার তথ্য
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
              {settings.showNewsMenu === true && (
                <li>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('news')}
                    className="hover:text-rose-300 transition-colors"
                  >
                    • {getMenuLabel(settings, 'news')} ও আপডেট
                  </button>
                </li>
              )}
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
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wide text-amber-300">
                জনপ্রিয় এলাকা ও স্মার্ট খোঁজ
              </h3>
              <span className="text-[10px] font-semibold text-teal-300 tabular-nums">
                {toBengaliDigits(allAreas.length)}টি এলাকা
              </span>
            </div>

            {/* Smart Inline Area Search (supports any custom area too) */}
            <form onSubmit={handleFooterAreaSubmit} className="relative flex items-center gap-1.5">
              <div className="relative flex-1 min-w-0">
                <Search className="w-3.5 h-3.5 text-teal-300 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  maxLength={100}
                  value={footerAreaQuery}
                  onChange={(e) => setFooterAreaQuery(e.target.value)}
                  placeholder="যেকোনো এলাকা লিখে খুঁজুন..."
                  aria-label="যেকোনো এলাকা লিখে খুঁজুন"
                  className="w-full min-h-[34px] pl-8 pr-2.5 rounded-lg bg-white/10 hover:bg-white/14 focus:bg-white/15 border border-white/15 focus:border-teal-400 text-[11px] text-white placeholder:text-slate-400 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="min-h-[34px] px-2.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-[11px] font-semibold shrink-0"
              >
                খুঁজুন
              </button>
            </form>

            <div className="flex flex-wrap gap-1.5">
              {visibleAreas.map((area) => {
                const isCustom = customAddedSet.has(area.trim().toLowerCase());
                return (
                  <button
                    key={area}
                    type="button"
                    onClick={() => onQuickSearch(area, '')}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] transition-colors ${
                      isCustom
                        ? 'bg-teal-500/20 hover:bg-teal-500/35 border-teal-400/45 text-teal-100'
                        : 'bg-white/8 hover:bg-white/16 border-white/10 text-slate-100'
                    }`}
                  >
                    {area}
                  </button>
                );
              })}
              {footerAreaQuery.trim() && filteredAreas.length === 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onQuickSearch(footerAreaQuery.trim(), '');
                    setFooterAreaQuery('');
                  }}
                  className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-[11px] text-amber-200 font-semibold"
                >
                  “{footerAreaQuery.trim()}” এলাকায় খুঁজুন →
                </button>
              )}
            </div>

            {!footerAreaQuery.trim() && filteredAreas.length > 8 && (
              <button
                type="button"
                onClick={() => setShowAllAreas((v) => !v)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-300 hover:text-amber-300 transition-colors"
              >
                {showAllAreas ? (
                  <>
                    <ChevronUp className="w-3.5 h-3.5" />
                    কম এলাকা দেখান
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-3.5 h-3.5" />
                    আরো {toBengaliDigits(filteredAreas.length - 8)}টি এলাকা দেখুন
                  </>
                )}
              </button>
            )}

            <ul className="space-y-1.5 pt-1 border-t border-white/10 text-xs text-slate-300">
              {quickTopics.map((item) => (
                <li key={item.label}>
                  <button
                    type="button"
                    onClick={() => {
                      if (item.tab) onNavigateTab(item.tab);
                      else onQuickSearch('সকল এলাকা', item.q || '');
                    }}
                    className="hover:text-teal-300 transition-colors text-left"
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
                    <span>WhatsApp সাপোর্ট</span>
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

        {/* Newsletter Subscription Strip */}
        <div
          className={`rounded-2xl border p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 ${
            isAdmin
              ? 'bg-amber-500/8 border-amber-400/25'
              : 'bg-white/5 border-white/10'
          }`}
        >
          <div className="space-y-1 max-w-xl">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Mail className="w-4 h-4 text-amber-300 shrink-0" />
              শিক্ষা আপডেট ও ভর্তি বিজ্ঞপ্তি নিউজলেটার
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              রাজশাহীর গুরুত্বপূর্ণ ভর্তি বিজ্ঞপ্তি, পরীক্ষার রুটিন, ফলাফল ও নতুন নোটস আপডেট সরাসরি জানতে ইমেইল যুক্ত করুন।
            </p>
          </div>

          <form onSubmit={handleNewsletterSubmit} className="w-full md:w-auto md:min-w-[340px] space-y-1.5">
            <div className="flex items-center gap-2">
              <input
                type="email"
                maxLength={160}
                value={newsletterEmail}
                onChange={(e) => {
                  setNewsletterEmail(e.target.value);
                  if (newsletterStatus !== 'idle') setNewsletterStatus('idle');
                }}
                placeholder="আপনার ইমেইল ঠিকানা লিখুন..."
                aria-label="নিউজলেটার ইমেইল ঠিকানা"
                className="flex-1 min-w-0 min-h-[40px] px-3.5 rounded-xl bg-white/10 focus:bg-white/15 border border-white/15 focus:border-teal-400 text-xs text-white placeholder:text-slate-400 focus:outline-none"
              />
              <button
                type="submit"
                disabled={newsletterStatus === 'loading'}
                className="min-h-[40px] px-4 rounded-xl bg-teal-600 hover:bg-teal-500 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 transition-colors"
              >
                {newsletterStatus === 'loading' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                সাবস্ক্রাইব
              </button>
            </div>
            {newsletterMessage && (
              <p
                className={`text-[11px] flex items-center gap-1.5 ${
                  newsletterStatus === 'success' ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {newsletterStatus === 'success' && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                <span>{newsletterMessage}</span>
              </p>
            )}
          </form>
        </div>



        {/* Bottom Legal, Info Links & Copyright Row */}
        <div className="pt-5 border-t border-white/10 space-y-3">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-5 gap-y-2 text-xs text-slate-300">
            {footerInfoLinks.map((link) => (
              <button
                key={link.id}
                type="button"
                onClick={() => setInfoPage(link.id)}
                className="hover:text-amber-300 transition-colors font-medium"
              >
                {link.label}
              </button>
            ))}
          </div>
          <div className="flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-400">
            <span>{settings.copyrightText}</span>
            <span>তৈরি ও পরিচালনায়: {APP_BRAND_NAME} · রাজশাহী, বাংলাদেশ</span>
          </div>
        </div>
      </div>

      <FooterInfoModal
        page={infoPage}
        settings={settings}
        institutionCount={institutionCount}
        noteCount={noteCount}
        reviewCount={reviewCount}
        onClose={() => setInfoPage(null)}
        onOpenSupportChat={onOpenSupportChat}
      />
    </footer>
  );
}
