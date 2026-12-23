import { Copy, MessageCircle, Share2 } from 'lucide-react';

interface QuickShareBarProps {
  url?: string;
  title?: string;
  text?: string;
  compact?: boolean;
  tone?: 'light' | 'dark';
  onCopied?: (msg: string) => void;
}

export function QuickShareBar({
  url,
  title = 'Rajshahi Edu Hub',
  text = 'Rajshahi Edu Hub — রাজশাহীর শিক্ষাপ্রতিষ্ঠান, ভর্তি আপডেট, নোটস, প্রশ্নপত্র ও আজকের কুইজ এক অ্যাপে!',
  compact = false,
  tone = 'light',
  onCopied,
}: QuickShareBarProps) {
  const shareUrl =
    url || (typeof window !== 'undefined' ? window.location.href : 'https://raj-edu-hub.ai.studio');
  const combinedText = `${text}\n${shareUrl}`;
  const waHref = `https://wa.me/?text=${encodeURIComponent(combinedText)}`;
  const fbHref = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}&quote=${encodeURIComponent(title)}`;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(shareUrl);
      onCopied?.('শেয়ার লিংক কপি হয়েছে!');
    } catch {
      onCopied?.('লিংক কপি করা যায়নি, অনুগ্রহ করে ম্যানুয়ালি কপি করুন।');
    }
  }

  const labelCls =
    tone === 'dark'
      ? 'text-slate-300'
      : 'text-slate-600 dark:text-slate-300';

  const copyBtnCls =
    tone === 'dark'
      ? 'bg-white/12 hover:bg-white/22 text-white border border-white/20'
      : 'bg-slate-100 hover:bg-slate-200 dark:bg-[#1C2B28] dark:hover:bg-[#243734] text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-[#2A3F3B]';

  return (
    <div className={`flex flex-wrap items-center gap-2 ${compact ? '' : 'justify-between'}`}>
      <span className={`text-xs font-bold inline-flex items-center gap-1.5 ${labelCls}`}>
        <Share2 className="w-3.5 h-3.5 shrink-0" />
        লিংক শেয়ার করুন
      </span>
      <div className="flex flex-wrap items-center gap-1.5">
        <a
          href={waHref}
          target="_blank"
          rel="noopener noreferrer"
          className="btn-wa-hover min-h-[34px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
        >
          <MessageCircle className="w-3.5 h-3.5 shrink-0" />
          WhatsApp
        </a>
        <a
          href={fbHref}
          target="_blank"
          rel="noopener noreferrer"
          className="min-h-[34px] px-3 rounded-xl bg-[#1877F2] hover:bg-[#166FE5] text-white text-[11px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
        >
          <Share2 className="w-3.5 h-3.5 shrink-0" />
          Facebook
        </a>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className={`min-h-[34px] px-3 rounded-xl text-[11px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap ${copyBtnCls}`}
        >
          <Copy className="w-3.5 h-3.5 shrink-0" />
          Copy Link
        </button>
      </div>
    </div>
  );
}
