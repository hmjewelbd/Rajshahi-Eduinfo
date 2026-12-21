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
  hot: 'bg-rose-500 text-white',
  discount: 'bg-amber-400 text-slate-950',
  package: 'bg-emerald-400 text-slate-950',
  admission: 'bg-sky-400 text-slate-950',
  notice: 'bg-white text-teal-950',
};

export function OffersTickerBar({ offers, isAdmin, onSelectOffer, onOpenOffersTab }: Props) {
  const tickerItems = offers.filter(
    (o) =>
      o.isActive !== false &&
      (o.status === 'approved' || !o.status) &&
      (o.isPinnedTicker || o.isPaid)
  );

  const list = tickerItems.length > 0 ? tickerItems : offers.slice(0, 4);
  if (list.length === 0) return null;

  // Repeat list twice so CSS translate3d(-50%) creates a seamless infinite loop
  const looped = [...list, ...list];

  return (
    <div
      className={`no-print relative overflow-hidden border-b text-white ${
        isAdmin
          ? 'bg-gradient-to-r from-[#2D1F0D] via-[#3B2609] to-[#1D1710] border-amber-500/40'
          : 'bg-gradient-to-r from-[#073E38] via-[#0A5A51] to-[#0B3B46] border-teal-500/30'
      }`}
    >
      <div className="max-w-7xl mx-auto flex items-center h-9 sm:h-10">
        {/* Left live label */}
        <button
          type="button"
          onClick={onOpenOffersTab}
          className="relative z-10 shrink-0 h-full px-3 sm:px-4 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 text-[11px] sm:text-xs font-extrabold inline-flex items-center gap-1.5 shadow-md"
        >
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-600 opacity-85" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-700" />
          </span>
          <span className="whitespace-nowrap">অফার ও নোটিশ</span>
        </button>

        {/* Scrolling viewport */}
        <div className="reh-ticker-viewport relative flex-1 overflow-hidden h-full flex items-center">
          <div className="pointer-events-none absolute inset-y-0 left-0 w-5 bg-gradient-to-r from-[#073E38] to-transparent z-10" />
          <div className="pointer-events-none absolute inset-y-0 right-0 w-6 bg-gradient-to-l from-[#0B3B46] to-transparent z-10" />

          <div className="reh-ticker-track items-center gap-5 sm:gap-7 pl-4">
            {looped.map((offer, idx) => {
              const Icon = BADGE_ICON[offer.badge] || Flame;
              const chipCls = BADGE_CHIP[offer.badge] || BADGE_CHIP.hot;
              return (
                <button
                  key={`${offer.id}-${idx}`}
                  type="button"
                  onClick={() => onSelectOffer(offer)}
                  className="group shrink-0 inline-flex items-center gap-2 py-1 px-2.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-[11px] sm:text-xs font-medium text-white whitespace-nowrap transition-colors"
                >
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold leading-none ${chipCls}`}
                  >
                    <Icon className="w-2.5 h-2.5" />
                    {OFFER_BADGE_LABELS[offer.badge]}
                  </span>
                  <span className="font-semibold group-hover:text-amber-200 transition-colors">
                    {offer.title}
                  </span>
                  <span className="text-white/65 hidden md:inline">· {offer.institutionName}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right quick link */}
        <button
          type="button"
          onClick={onOpenOffersTab}
          className="relative z-10 hidden sm:inline-flex shrink-0 h-full px-3 items-center gap-1 text-[11px] font-bold text-amber-200 hover:text-white border-l border-white/15 whitespace-nowrap"
        >
          সব দেখুন
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
