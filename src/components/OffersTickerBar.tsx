import { ChevronRight, Flame, Megaphone, PackageCheck, Percent, Sparkles } from 'lucide-react';
import { OFFER_BADGE_LABELS, type OfferBadge, type OfferItem } from '../types';

interface Props {
  offers: OfferItem[];
  isAdmin?: boolean;
  onSelectOffer: (offer: OfferItem) => void;
  onOpenOffersTab: () => void;
}

const BADGE_ICON: Record<OfferBadge, typeof Flame> = {
  hot: Flame,
  discount: Percent,
  package: PackageCheck,
  admission: Sparkles,
  notice: Megaphone,
};

const BADGE_CHIP: Record<OfferBadge, string> = {
  hot: 'bg-white text-purple-900',
  discount: 'bg-fuchsia-200 text-purple-950',
  package: 'bg-white/95 text-violet-900',
  admission: 'bg-purple-200 text-purple-950',
  notice: 'bg-amber-200 text-purple-950',
};

export function OffersTickerBar({ offers, isAdmin, onSelectOffer, onOpenOffersTab }: Props) {
  const tickerItems = offers.filter(
    (o) =>
      o.isActive !== false &&
      (o.status === 'approved' || !o.status) &&
      (o.isPinnedTicker || o.isPaid)
  );

  const list = tickerItems.length > 0 ? tickerItems : offers.slice(0, 5);
  if (list.length === 0) return null;

  // Repeat list twice so CSS translate3d(0) -> translate3d(-50%) scrolls seamlessly right-to-left
  const looped = [...list, ...list];

  return (
    <div
      className={`no-print relative overflow-hidden border-b text-white shadow-sm ${
        isAdmin
          ? 'bg-gradient-to-r from-[#3B0764] via-[#5B21B6] to-[#4C1D95] border-amber-400/55'
          : 'bg-gradient-to-r from-[#4C1D95] via-[#6D28D9] to-[#5B21B6] border-purple-300/35'
      }`}
    >
      <div className="max-w-7xl mx-auto flex items-center h-10 sm:h-11">
        {/* Left distinct white/purple live label */}
        <button
          type="button"
          onClick={onOpenOffersTab}
          className="relative z-20 shrink-0 h-full px-3 sm:px-4 bg-white hover:bg-purple-50 text-purple-900 text-[11px] sm:text-xs font-extrabold inline-flex items-center gap-1.5 shadow-[4px_0_14px_rgba(46,16,101,0.35)]"
        >
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-fuchsia-500 opacity-80" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-purple-700" />
          </span>
          <span className="whitespace-nowrap">অফার ও নোটিশ</span>
        </button>

        {/* Slow right-to-left scrolling viewport */}
        <div
          className="reh-ticker-viewport relative flex-1 overflow-hidden h-full flex items-center"
          aria-label="চলমান অফার ও নোটিশ"
        >
          <div className="pointer-events-none absolute inset-y-0 left-0 w-7 bg-gradient-to-r from-[#4C1D95] to-transparent z-10" />
          <div className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-[#5B21B6] to-transparent z-10" />

          <div className="reh-ticker-track items-center gap-4 sm:gap-6 pl-5">
            {looped.map((offer, idx) => {
              const Icon = BADGE_ICON[offer.badge] || Flame;
              const chipCls = BADGE_CHIP[offer.badge] || BADGE_CHIP.hot;
              return (
                <button
                  key={`${offer.id}-${idx}`}
                  type="button"
                  onClick={() => onSelectOffer(offer)}
                  className="group shrink-0 inline-flex items-center gap-2 py-1 px-3 rounded-full bg-white/14 hover:bg-white/25 border border-white/25 text-[11px] sm:text-xs font-medium text-white whitespace-nowrap transition-all"
                >
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold leading-none shadow-xs ${chipCls}`}
                  >
                    <Icon className="w-2.5 h-2.5" />
                    {OFFER_BADGE_LABELS[offer.badge]}
                  </span>
                  <span className="font-semibold text-white group-hover:text-purple-100 transition-colors">
                    {offer.title}
                  </span>
                  <span className="text-purple-100/80 hidden md:inline">
                    · {offer.institutionName}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right quick link */}
        <button
          type="button"
          onClick={onOpenOffersTab}
          className="relative z-20 hidden sm:inline-flex shrink-0 h-full px-3.5 items-center gap-1 text-[11px] font-bold bg-white/12 hover:bg-white hover:text-purple-900 text-white border-l border-white/20 whitespace-nowrap transition-colors"
        >
          সব দেখুন
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
