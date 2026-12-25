import { useEffect, useState } from 'react';
import { ModalBackButton } from './ModalBackButton';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { APP_BRAND_NAME } from '../types';

export type PWAInstallVariant = 'hero' | 'header' | 'banner' | 'footer';

interface Props {
  variant?: PWAInstallVariant;
  isAdminHeader?: boolean;
  onBannerVisibleChange?: (visible: boolean) => void;
}

const DISMISS_KEY = 'rajshahi_edu_install_banner_dismissed';

export function PWAInstallButton({
  variant = 'hero',
  isAdminHeader = false,
  onBannerVisibleChange,
}: Props) {
  const { isInstallable, isInstalled, isIOS, isAndroid, isInIframe, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copied, setCopied] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return sessionStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });

  const isBannerShowing = variant === 'banner' && !isInstalled && !bannerDismissed;

  useEffect(() => {
    if (variant === 'banner' && onBannerVisibleChange) {
      onBannerVisibleChange(isBannerShowing);
    }
  }, [isBannerShowing, onBannerVisibleChange, variant]);

  // Hide completely if already running as installed standalone PWA or Android APK
  if (isInstalled) {
    return null;
  }

  if (variant === 'banner' && bannerDismissed) {
    return null;
  }

  const pageUrl =
    typeof window !== 'undefined' ? window.location.href : '';

  async function handleClick() {
    if (isInstallable) {
      const ok = await install();
      if (!ok) {
        setShowGuide(false);
      }
      return;
    }
    setShowGuide(true);
  }

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(pageUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  }

  function handleDismissBanner() {
    setBannerDismissed(true);
    try {
      sessionStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // ignore storage errors
    }
  }

  const triggerEl =
    variant === 'header' ? (
      <button
        type="button"
        onClick={() => void handleClick()}
        aria-label="মোবাইলে অ্যাপ ইনস্টল করুন"
        title="Android মোবাইলে ইনস্টল করুন"
        className={`btn-cta-hover min-h-[38px] px-2.5 sm:px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${
          isAdminHeader
            ? 'border-teal-400/60 bg-teal-600/25 text-teal-200 hover:bg-teal-600/40'
            : 'border-teal-600/35 bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-200 hover:bg-teal-100 dark:hover:bg-teal-900/50'
        }`}
      >
        <Smartphone className="w-3.5 h-3.5 shrink-0" />
        <span className="hidden sm:inline">ইনস্টল</span>
      </button>
    ) : variant === 'footer' ? (
      <button
        type="button"
        onClick={() => void handleClick()}
        className="btn-cta-hover min-h-[34px] px-3 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-white text-[11px] font-semibold inline-flex items-center gap-1.5"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        Android অ্যাপ ইনস্টল
      </button>
    ) : variant === 'banner' ? (
      <div className="no-print lg:hidden fixed bottom-[70px] left-3 right-3 z-30 rounded-2xl bg-gradient-to-r from-teal-800 to-emerald-800 text-white shadow-xl border border-teal-400/35 px-3.5 py-2.5 flex items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src={`${import.meta.env.BASE_URL}logo-transparent.png`}
            alt={`${APP_BRAND_NAME} আইকন`}
            className="w-10 h-9 object-contain shrink-0 drop-shadow-[0_1px_3px_rgba(0,0,0,0.3)]"
          />
          <div className="min-w-0">
            <p className="text-xs font-bold truncate">{APP_BRAND_NAME} অ্যাপ</p>
            <p className="text-[10.5px] text-teal-100 truncate">
              {isInstallable
                ? 'এক ক্লিকে Android ফোনে ইনস্টল করুন'
                : 'হোম স্ক্রিনে রেখে সহজেই ব্যবহার করুন'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => void handleClick()}
            className="min-h-[34px] px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold whitespace-nowrap"
          >
            ইনস্টল
          </button>
          <button
            type="button"
            onClick={handleDismissBanner}
            aria-label="ব্যানার বন্ধ করুন"
            className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-white/80 hover:bg-white/15"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    ) : (
      <button
        type="button"
        onClick={() => void handleClick()}
        className="btn-cta-hover min-h-[44px] px-4 py-2 rounded-xl bg-white/95 hover:bg-white text-teal-900 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 border border-white/50 shadow-sm"
      >
        <Download className="w-4 h-4 shrink-0" />
        {isAndroid ? 'Android-এ ইনস্টল' : 'অ্যাপ ইনস্টল'}
      </button>
    );

  return (
    <>
      {triggerEl}

      {showGuide && (
        <div
          className="fixed inset-0 z-[70] flex items-end md:items-center justify-center bg-black/60 backdrop-blur-sm md:p-6"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="animate-sheet-up w-full md:max-w-md rounded-t-3xl md:rounded-3xl bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#223330] p-5 sm:p-6 space-y-4 text-slate-900 dark:text-slate-100 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <ModalBackButton onClick={() => setShowGuide(false)} />
                <img
                  src={`${import.meta.env.BASE_URL}logo-transparent.png`}
                  alt={`${APP_BRAND_NAME} আইকন`}
                  className="w-10 h-9 object-contain shrink-0"
                />
                <div className="min-w-0">
                  <h3 className="text-base font-bold truncate">Android মোবাইলে অ্যাপ ইনস্টল করুন</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {APP_BRAND_NAME} — দ্রুত ও ফুল-স্ক্রিন হোম স্ক্রিন অ্যাপ
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="বন্ধ করুন"
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-[#1C2B28]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isInIframe && (
              <div className="rounded-2xl border border-amber-300 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/30 p-3.5 space-y-2.5">
                <p className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                  এই পেজটি এখন প্রিভিউ ফ্রেমের ভেতরে খোলা আছে। সরাসরি ১-ক্লিকে Android-এ ইনস্টল করতে নিচের বাটনে চাপ দিয়ে <strong>নতুন Chrome ট্যাবে</strong> খুলুন।
                </p>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={pageUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-cta-hover flex-1 min-h-[40px] px-3.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    সরাসরি নতুন ট্যাবে খুলুন
                  </a>
                  <button
                    type="button"
                    onClick={() => void handleCopyLink()}
                    className="min-h-[40px] px-3 rounded-xl border border-amber-400 dark:border-amber-700 bg-white dark:bg-[#131E1C] text-amber-900 dark:text-amber-200 text-xs font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'কপি হয়েছে' : 'লিংক কপি'}
                  </button>
                </div>
              </div>
            )}

            {isIOS ? (
              <ol className="space-y-2.5 text-sm text-slate-700 dark:text-slate-300 list-decimal list-inside leading-relaxed">
                <li>
                  Safari ব্রাউজারের নিচে <Share className="w-4 h-4 inline mx-1 text-teal-700 dark:text-teal-300" />
                  <strong>Share</strong> বাটনে ট্যাপ করুন।
                </li>
                <li>
                  নিচে স্ক্রল করে <strong>“Add to Home Screen”</strong> নির্বাচন করুন।
                </li>
                <li>
                  উপরের ডানপাশে <strong>“Add”</strong> চাপলেই অ্যাপটি হোম স্ক্রিনে যুক্ত হবে।
                </li>
              </ol>
            ) : (
              <ol className="space-y-2.5 text-sm text-slate-700 dark:text-slate-300 list-decimal list-inside leading-relaxed">
                <li>
                  Android ফোনের <strong>Chrome</strong> ব্রাউজারে এই লিংকটি খুলুন।
                </li>
                <li>
                  উপরে ডানপাশের <strong>মেনু (⋮)</strong> বাটনে ট্যাপ করে <strong>“Install app”</strong> বা <strong>“Add to Home screen”</strong> নির্বাচন করুন।
                </li>
                <li>
                  <strong>“Install”</strong> চাপলেই {APP_BRAND_NAME} সাধারণ মোবাইল অ্যাপের মতো হোম স্ক্রিনে সেট হয়ে যাবে!
                </li>
              </ol>
            )}

            {!isInIframe && (
              <button
                type="button"
                onClick={() => void handleCopyLink()}
                className="w-full min-h-[42px] rounded-xl border border-teal-300 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/30 text-teal-800 dark:text-teal-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                {copied ? 'অ্যাপের লিংক কপি হয়েছে — মোবাইলে পেস্ট করুন!' : 'অ্যাপের লিংক কপি করুন (মোবাইলে পাঠাতে)'}
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="btn-cta-hover w-full min-h-[44px] rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold"
            >
              বুঝেছি
            </button>
          </div>
        </div>
      )}
    </>
  );
}
