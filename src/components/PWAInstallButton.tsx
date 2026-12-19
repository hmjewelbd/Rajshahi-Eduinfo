import { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  async function handleClick() {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        className="min-h-[44px] px-4 py-2 rounded-xl bg-white/95 hover:bg-white text-teal-900 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors border border-white/40"
      >
        <Download className="w-4 h-4 shrink-0" />
        অ্যাপ ইনস্টল
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/55 backdrop-blur-sm md:p-6"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="animate-sheet-up w-full md:max-w-md rounded-t-3xl md:rounded-3xl bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#223330] p-6 space-y-4 text-slate-900 dark:text-slate-100"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/60 flex items-center justify-center text-teal-700 dark:text-teal-300">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold">মোবাইলে অ্যাপ ইনস্টল করুন</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    রাজশিক্ষা — এক ক্লিকে হোম স্ক্রিনে রাখুন
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="বন্ধ করুন"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-[#1C2B28]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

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
                  মোবাইল Chrome ব্রাউজারের উপরে ডানপাশের <strong>মেনু (⋮)</strong> বাটনে ট্যাপ করুন।
                </li>
                <li>
                  <strong>“Install app”</strong> বা <strong>“Add to Home screen”</strong> নির্বাচন করুন।
                </li>
                <li>
                  <strong>“Install”</strong> চাপলেই ফুল-স্ক্রিন অ্যাপ হিসেবে মোবাইলে সেট হয়ে যাবে।
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full min-h-[44px] rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold transition-colors"
            >
              বুঝেছি
            </button>
          </div>
        </div>
      )}
    </>
  );
}
