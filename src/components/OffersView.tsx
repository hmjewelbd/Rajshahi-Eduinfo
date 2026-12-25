import { useMemo, useState } from 'react';
import { ModalBackButton } from './ModalBackButton';
import { AreaSelect } from './AreaSelect';
import {
  BadgeCheck,
  Building2,
  CalendarClock,
  Check,
  Copy,
  Edit3,
  ExternalLink,
  Flame,
  Megaphone,
  MessageCircle,
  PackageCheck,
  Percent,
  Phone,
  Pin,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  buildWhatsAppUrl,
  formatTaka,
  OFFER_BADGE_LABELS,
  RAJSHAHI_AREAS,
  toBengaliDigits,
  type Institution,
  type OfferBadge,
  type OfferItem,
} from '../types';
import { sanitizeExternalUrl } from '../utils/security';

export interface NewOfferInput {
  title: string;
  badge: OfferBadge;
  institutionId?: string;
  institutionName: string;
  area?: string;
  summary: string;
  details: string;
  promoCode?: string;
  originalFee?: number;
  offerFee?: number;
  validUntil?: string;
  phone?: string;
  whatsapp?: string;
  externalUrl?: string;
  isPaid?: boolean;
  isPinnedTicker?: boolean;
}

interface Props {
  offers: OfferItem[];
  institutions: Institution[];
  activeOffer: OfferItem | null;
  user: User | null;
  isAdmin: boolean;
  areas?: string[];
  onSelectOffer: (offer: OfferItem | null) => void;
  onOpenInstitution: (institutionId: string) => void;
  onAddOffer: (data: NewOfferInput) => Promise<void>;
  onEditOffer?: (offer: OfferItem, data: NewOfferInput) => Promise<void>;
  onApproveOffer: (offer: OfferItem) => Promise<void>;
  onToggleTickerPin: (offer: OfferItem) => Promise<void>;
  onDeleteOffer: (offerId: string) => Promise<void>;
  onRequireLogin: () => void;
  onNotify: (msg: string) => void;
}

const BADGE_STYLE: Record<OfferBadge, { bg: string; icon: typeof Flame }> = {
  hot: {
    bg: 'bg-rose-600 text-white',
    icon: Flame,
  },
  discount: {
    bg: 'bg-amber-500 text-slate-950',
    icon: Percent,
  },
  package: {
    bg: 'bg-emerald-600 text-white',
    icon: PackageCheck,
  },
  admission: {
    bg: 'bg-sky-600 text-white',
    icon: Sparkles,
  },
  notice: {
    bg: 'bg-purple-700 text-white',
    icon: Megaphone,
  },
};

function getDiscountPercent(original?: number, offer?: number): number {
  if (!original || original <= 0 || offer === undefined || offer < 0 || offer >= original) {
    return 0;
  }
  return Math.round(((original - offer) / original) * 100);
}

export function OffersView({
  offers,
  institutions,
  activeOffer,
  user,
  isAdmin,
  areas = RAJSHAHI_AREAS,
  onSelectOffer,
  onOpenInstitution,
  onAddOffer,
  onEditOffer,
  onApproveOffer,
  onToggleTickerPin,
  onDeleteOffer,
  onRequireLogin,
  onNotify,
}: Props) {
  const [selectedBadge, setSelectedBadge] = useState<'all' | OfferBadge>('all');
  const [queryText, setQueryText] = useState('');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingOffer, setEditingOffer] = useState<OfferItem | null>(null);

  // Add offer form state
  const [title, setTitle] = useState('');
  const [badge, setBadge] = useState<OfferBadge>('hot');
  const [institutionId, setInstitutionId] = useState('');
  const [institutionName, setInstitutionName] = useState('');
  const [area, setArea] = useState('কাদিরগঞ্জ');
  const [summary, setSummary] = useState('');
  const [details, setDetails] = useState('');
  const [promoCode, setPromoCode] = useState('');
  const [originalFee, setOriginalFee] = useState('');
  const [offerFee, setOfferFee] = useState('');
  const [validUntil, setValidUntil] = useState('');
  const [phone, setPhone] = useState('');
  const [externalUrl, setExternalUrl] = useState('');
  const [isPaid, setIsPaid] = useState(false);
  const [isPinnedTicker, setIsPinnedTicker] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return offers.filter((o) => {
      if (!isAdmin && o.status && o.status !== 'approved' && o.ownerId !== user?.uid) {
        return false;
      }
      if (selectedBadge !== 'all' && o.badge !== selectedBadge) return false;
      if (!q) return true;
      return (
        o.title.toLowerCase().includes(q) ||
        o.institutionName.toLowerCase().includes(q) ||
        (o.area || '').toLowerCase().includes(q) ||
        o.summary.toLowerCase().includes(q) ||
        (o.promoCode || '').toLowerCase().includes(q)
      );
    });
  }, [offers, selectedBadge, queryText, isAdmin, user?.uid]);

  async function handleCopyPromo(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      onNotify(`প্রোমো কোড "${code}" কপি হয়েছে!`);
      window.setTimeout(() => setCopiedCode(null), 2000);
    } catch {
      onNotify('কপি করা যায়নি।');
    }
  }

  function handleSelectInstitutionPreset(id: string) {
    setInstitutionId(id);
    const found = institutions.find((i) => i.id === id);
    if (found) {
      setInstitutionName(found.name);
      setArea(found.area);
      setPhone(found.whatsapp || found.phone);
    }
  }

  function openEditOffer(offer: OfferItem) {
    setEditingOffer(offer);
    setTitle(offer.title);
    setBadge(offer.badge);
    setInstitutionId(offer.institutionId || '');
    setInstitutionName(offer.institutionName);
    setArea(offer.area || 'কাদিরগঞ্জ');
    setSummary(offer.summary);
    setDetails(offer.details);
    setPromoCode(offer.promoCode || '');
    setOriginalFee(offer.originalFee ? String(offer.originalFee) : '');
    setOfferFee(offer.offerFee !== undefined ? String(offer.offerFee) : '');
    setValidUntil(offer.validUntil || '');
    setPhone(offer.phone || offer.whatsapp || '');
    setExternalUrl(offer.externalUrl || '');
    setIsPaid(Boolean(offer.isPaid));
    setIsPinnedTicker(Boolean(offer.isPinnedTicker));
    setFormError('');
    setShowAddForm(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      onRequireLogin();
      return;
    }
    if (title.trim().length < 3 || institutionName.trim().length < 2) {
      setFormError('অফারের শিরোনাম ও প্রতিষ্ঠানের নাম সঠিকভাবে লিখুন।');
      return;
    }
    if (summary.trim().length < 4 || details.trim().length < 4) {
      setFormError('সংক্ষিপ্ত বিবরণ ও বিস্তারিত তথ্য লিখুন।');
      return;
    }
    if (externalUrl.trim() && !sanitizeExternalUrl(externalUrl)) {
      setFormError('সঠিক https:// লিংক দিন।');
      return;
    }

    setFormError('');
    setSaving(true);
    try {
      const payload: NewOfferInput = {
        title: title.trim().slice(0, 180),
        badge,
        institutionId: institutionId || undefined,
        institutionName: institutionName.trim().slice(0, 160),
        area: area.trim().slice(0, 100),
        summary: summary.trim().slice(0, 320),
        details: details.trim().slice(0, 3000),
        promoCode: promoCode.trim().toUpperCase().slice(0, 40) || undefined,
        originalFee: originalFee ? Math.max(0, Number(originalFee) || 0) : undefined,
        offerFee: offerFee !== '' ? Math.max(0, Number(offerFee) || 0) : undefined,
        validUntil: validUntil.trim().slice(0, 60) || undefined,
        phone: phone.trim().slice(0, 40) || undefined,
        whatsapp: phone.trim().slice(0, 40) || undefined,
        externalUrl: externalUrl.trim().slice(0, 500) || undefined,
        isPaid: isAdmin ? isPaid : false,
        isPinnedTicker: isAdmin ? isPinnedTicker : false,
      };
      if (editingOffer && onEditOffer) {
        await onEditOffer(editingOffer, payload);
      } else {
        await onAddOffer(payload);
      }
      setEditingOffer(null);
      setTitle('');
      setInstitutionId('');
      setInstitutionName('');
      setSummary('');
      setDetails('');
      setPromoCode('');
      setOriginalFee('');
      setOfferFee('');
      setValidUntil('');
      setPhone('');
      setExternalUrl('');
      setIsPaid(false);
      setIsPinnedTicker(false);
      setShowAddForm(false);
    } catch {
      setFormError('অফার জমা দিতে সমস্যা হয়েছে। আবার চেষ্টা করুন।');
    } finally {
      setSaving(false);
    }
  }

  const inputCls =
    'w-full min-h-[42px] rounded-xl border border-purple-200 dark:border-purple-900/60 bg-white dark:bg-[#161022] px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-600';

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="rounded-3xl overflow-hidden bg-gradient-to-br from-[#3B0764] via-[#6B21A8] to-[#86198F] text-white p-5 sm:p-7 shadow-lg border border-fuchsia-400/30">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400 text-slate-950 text-[11px] font-extrabold shadow-xs">
              <Flame className="w-3.5 h-3.5" />
              হট অফার, প্যাকেজ ও জরুরি নোটিশ
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold leading-snug">
              রাজশাহীর সেরা ভর্তি ছাড় ও স্পেশাল প্যাকেজ
            </h1>
            <p className="text-xs sm:text-sm text-purple-100/90 leading-relaxed">
              বিভিন্ন স্কুল, কলেজ, মাদ্রাসা ও কোচিং সেন্টারের পেইড অফার, প্রোমো কোড, ফ্রি ডেমো ক্লাস ও গুরুত্বপূর্ণ বিজ্ঞপ্তি এক সাথে দেখুন।
            </p>
          </div>
          <button
            type="button"
            onClick={() => (user ? setShowAddForm(true) : onRequireLogin())}
            className="btn-cta-hover shrink-0 min-h-[46px] px-5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow"
          >
            <Plus className="w-4 h-4" />
            {isAdmin ? 'নতুন অফার/নোটিশ যোগ করুন' : 'অফার পোস্ট করার আবেদন'}
          </button>
        </div>
      </section>

      {/* Filter & Search Row */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {(['all', 'hot', 'package', 'discount', 'admission', 'notice'] as const).map((key) => {
            const active = selectedBadge === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setSelectedBadge(key)}
                className={`shrink-0 min-h-[38px] px-3.5 rounded-xl text-xs font-bold border transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-gradient-to-r from-purple-700 to-fuchsia-600 text-white border-purple-700 shadow-xs'
                    : 'bg-white dark:bg-[#191326] border-purple-200/80 dark:border-purple-900/50 text-purple-900 dark:text-purple-200 hover:border-purple-500'
                }`}
              >
                {key === 'all' ? `সকল (${toBengaliDigits(offers.length)})` : OFFER_BADGE_LABELS[key]}
              </button>
            );
          })}
        </div>

        <div className="relative md:w-72">
          <Search className="w-4 h-4 text-purple-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="অফার, প্রতিষ্ঠান বা প্রোমো খুঁজুন..."
            className="w-full min-h-[42px] pl-10 pr-3 rounded-xl border border-purple-200 dark:border-purple-900/60 bg-white dark:bg-[#191326] text-sm focus:outline-none focus:ring-2 focus:ring-purple-600"
          />
        </div>
      </div>

      {/* Offers Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-[#2B403C] p-10 text-center text-sm text-slate-500 dark:text-slate-400">
          এই ফিল্টারে কোনো অফার বা নোটিশ পাওয়া যায়নি।
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((offer) => {
            const style = BADGE_STYLE[offer.badge] || BADGE_STYLE.hot;
            const Icon = style.icon;
            const pct = getDiscountPercent(offer.originalFee, offer.offerFee);
            return (
              <article
                key={offer.id}
                className={`group rounded-2xl border p-4 flex flex-col justify-between transition-all hover:-translate-y-0.5 hover:shadow-lg hover:border-purple-400 ${
                  offer.isPaid || offer.isPinnedTicker
                    ? 'bg-gradient-to-b from-purple-50/90 via-white to-white dark:from-purple-950/30 dark:via-[#191326] dark:to-[#191326] border-amber-400/80 dark:border-amber-600/60'
                    : 'bg-white dark:bg-[#191326] border-purple-100 dark:border-purple-900/40'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-extrabold ${style.bg}`}
                    >
                      <Icon className="w-3 h-3" />
                      {OFFER_BADGE_LABELS[offer.badge]}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {offer.isPaid && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-purple-100 text-purple-900 dark:bg-purple-950/70 dark:text-purple-200 text-[10px] font-bold">
                          <BadgeCheck className="w-3 h-3" />
                          স্পন্সরড
                        </span>
                      )}
                      {offer.status === 'pending' && (
                        <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[10px] font-bold">
                          অপেক্ষায়
                        </span>
                      )}
                      {pct > 0 && (
                        <span className="px-2 py-0.5 rounded-md bg-fuchsia-100 text-fuchsia-700 dark:bg-fuchsia-950/60 dark:text-fuchsia-300 text-[10px] font-extrabold tabular-nums">
                          {toBengaliDigits(pct)}% ছাড়
                        </span>
                      )}
                    </div>
                  </div>

                  <h3
                    onClick={() => onSelectOffer(offer)}
                    className="font-display text-base font-bold leading-snug cursor-pointer group-hover:text-purple-700 dark:group-hover:text-purple-300 transition-colors"
                  >
                    {offer.title}
                  </h3>

                  <p className="text-xs text-slate-600 dark:text-slate-300 font-medium inline-flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-purple-700 dark:text-purple-300 shrink-0" />
                    <span className="truncate">
                      {offer.institutionName}
                      {offer.area ? ` · ${offer.area}` : ''}
                    </span>
                  </p>

                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">
                    {offer.summary}
                  </p>

                  {(offer.offerFee !== undefined || offer.originalFee) && (
                    <div className="flex items-baseline gap-2 tabular-nums">
                      {offer.offerFee !== undefined && (
                        <span className="text-base font-extrabold text-purple-800 dark:text-purple-300">
                          {offer.offerFee === 0 ? 'সম্পূর্ণ ফ্রি!' : formatTaka(offer.offerFee)}
                        </span>
                      )}
                      {offer.originalFee && offer.originalFee > 0 && (
                        <span className="text-xs text-slate-400 line-through">
                          {formatTaka(offer.originalFee)}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="pt-3.5 mt-3.5 border-t border-purple-100 dark:border-purple-900/40 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    {offer.validUntil ? (
                      <span className="inline-flex items-center gap-1">
                        <CalendarClock className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                        মেয়াদ: {offer.validUntil}
                      </span>
                    ) : (
                      <span />
                    )}
                    {offer.promoCode && (
                      <button
                        type="button"
                        onClick={() => void handleCopyPromo(offer.promoCode!)}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-dashed border-fuchsia-500/80 bg-fuchsia-50/70 dark:bg-fuchsia-950/30 text-purple-800 dark:text-fuchsia-200 font-bold"
                      >
                        {copiedCode === offer.promoCode ? (
                          <Check className="w-3 h-3" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        {offer.promoCode}
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectOffer(offer)}
                      className="btn-cta-hover flex-1 min-h-[38px] px-3 rounded-xl bg-gradient-to-r from-purple-700 to-fuchsia-600 hover:from-purple-800 hover:to-fuchsia-700 text-white text-xs font-bold shadow-xs"
                    >
                      বিস্তারিত দেখুন
                    </button>
                    {isAdmin && (
                      <>
                        {!offer.isSample && offer.status === 'pending' && (
                          <button
                            type="button"
                            onClick={() => void onApproveOffer(offer)}
                            className="min-h-[38px] px-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                            title="অনুমোদন করুন"
                          >
                            <Check className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditOffer(offer)}
                          className="min-h-[38px] px-2.5 rounded-xl border border-amber-300 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30"
                          title="এডিট করুন"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void onToggleTickerPin(offer)}
                          className={`min-h-[38px] px-2.5 rounded-xl border text-xs font-bold ${
                            offer.isPinnedTicker
                              ? 'bg-amber-400 border-amber-500 text-slate-950'
                              : 'border-slate-300 dark:border-[#2B403C]'
                          }`}
                          title="চলমান বারে পিন/আনপিন"
                        >
                          <Pin className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteOffer(offer.id)}
                          className="min-h-[38px] px-2.5 rounded-xl border border-rose-300 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                          title="মুছুন"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Active Offer Detail Modal */}
      {activeOffer && (
        <div
          className="fixed inset-0 z-[70] flex items-end md:items-center justify-center bg-black/60 backdrop-blur-sm p-0 md:p-6 overflow-hidden"
          role="dialog"
          aria-modal="true"
          onClick={() => onSelectOffer(null)}
        >
          <div
            className="animate-sheet-up w-full max-w-full min-w-0 md:max-w-lg max-h-[90dvh] overflow-y-auto overflow-x-hidden rounded-t-3xl md:rounded-3xl bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#223330] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-[#223330] flex items-start justify-between gap-2.5">
              <div className="flex items-start gap-2.5 min-w-0">
                <ModalBackButton onClick={() => onSelectOffer(null)} />
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                      (BADGE_STYLE[activeOffer.badge] || BADGE_STYLE.hot).bg
                    }`}
                  >
                    {OFFER_BADGE_LABELS[activeOffer.badge]}
                  </span>
                  {activeOffer.isPaid && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-purple-700 dark:text-purple-300">
                      <BadgeCheck className="w-3.5 h-3.5" />
                      পেইড / ভেরিফাইড অফার
                    </span>
                  )}
                </div>
                <h2 className="font-display text-xl font-bold leading-snug">{activeOffer.title}</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {activeOffer.institutionName}
                  {activeOffer.area ? ` · ${activeOffer.area}, রাজশাহী` : ''}
                </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onSelectOffer(null)}
                aria-label="বন্ধ করুন"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-[#1C2B28]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {(activeOffer.offerFee !== undefined || activeOffer.originalFee || activeOffer.promoCode) && (
                <div className="rounded-2xl bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800/60 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] text-purple-700 dark:text-purple-300 font-semibold">অফার মূল্য</p>
                    <div className="flex items-baseline gap-2 tabular-nums">
                      <span className="text-xl font-extrabold text-purple-900 dark:text-purple-200">
                        {activeOffer.offerFee === 0
                          ? 'সম্পূর্ণ ফ্রি!'
                          : formatTaka(activeOffer.offerFee ?? activeOffer.originalFee)}
                      </span>
                      {activeOffer.originalFee &&
                        activeOffer.offerFee !== undefined &&
                        activeOffer.originalFee > activeOffer.offerFee && (
                          <span className="text-sm text-slate-400 line-through">
                            {formatTaka(activeOffer.originalFee)}
                          </span>
                        )}
                    </div>
                  </div>
                  {activeOffer.promoCode && (
                    <button
                      type="button"
                      onClick={() => void handleCopyPromo(activeOffer.promoCode!)}
                      className="min-h-[40px] px-3.5 rounded-xl bg-white dark:bg-[#191326] border border-dashed border-fuchsia-600 text-purple-800 dark:text-fuchsia-200 text-xs font-extrabold inline-flex items-center gap-1.5"
                    >
                      {copiedCode === activeOffer.promoCode ? (
                        <Check className="w-4 h-4" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                      কোড: {activeOffer.promoCode}
                    </button>
                  )}
                </div>
              )}

              <p className="text-sm text-slate-700 dark:text-slate-200 whitespace-pre-line leading-relaxed">
                {activeOffer.details}
              </p>

              {activeOffer.validUntil && (
                <p className="text-xs font-semibold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/35 rounded-xl px-3 py-2 inline-flex items-center gap-1.5">
                  <CalendarClock className="w-4 h-4" />
                  অফারের মেয়াদ: {activeOffer.validUntil}
                </p>
              )}

              <div className="flex flex-wrap gap-2.5 pt-2">
                {activeOffer.phone && (
                  <a
                    href={`tel:${activeOffer.phone.replace(/\s+/g, '')}`}
                    className="btn-cta-hover flex-1 min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-purple-700 to-fuchsia-600 hover:from-purple-800 hover:to-fuchsia-700 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5"
                  >
                    <Phone className="w-4 h-4" />
                    কল করুন
                  </a>
                )}
                {(activeOffer.whatsapp || activeOffer.phone) && (
                  <a
                    href={buildWhatsAppUrl(
                      activeOffer.whatsapp || activeOffer.phone,
                      `আসসালামু আলাইকুম, Rajshahi Edu Hub-এর "${activeOffer.title}" অফার সম্পর্কে জানতে চাই।`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-wa-hover flex-1 min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5"
                  >
                    <MessageCircle className="w-4 h-4" />
                    WhatsApp
                  </a>
                )}
                {activeOffer.institutionId && (
                  <button
                    type="button"
                    onClick={() => {
                      const id = activeOffer.institutionId!;
                      onSelectOffer(null);
                      onOpenInstitution(id);
                    }}
                    className="w-full min-h-[42px] px-4 rounded-xl border border-purple-500 text-purple-800 dark:text-purple-200 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 hover:bg-purple-50 dark:hover:bg-purple-950/35"
                  >
                    <Building2 className="w-4 h-4" />
                    প্রতিষ্ঠানের সম্পূর্ণ তথ্য ও ব্যাচ দেখুন
                  </button>
                )}
                {activeOffer.externalUrl && sanitizeExternalUrl(activeOffer.externalUrl) && (
                  <a
                    href={sanitizeExternalUrl(activeOffer.externalUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full min-h-[42px] px-4 rounded-xl border border-slate-300 dark:border-[#2B403C] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <ExternalLink className="w-4 h-4" />
                    বিস্তারিত লিংক খুলুন
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add Offer Modal */}
      {showAddForm && (
        <div
          className="fixed inset-0 z-[70] flex items-end md:items-center justify-center bg-black/60 backdrop-blur-sm p-0 md:p-6 overflow-hidden"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="animate-sheet-up w-full max-w-full min-w-0 md:max-w-xl max-h-[92dvh] overflow-y-auto overflow-x-hidden rounded-t-3xl md:rounded-3xl bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#223330]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 z-10 px-4 sm:px-5 py-4 bg-white/95 dark:bg-[#131E1C]/95 backdrop-blur border-b border-slate-200 dark:border-[#223330] flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <ModalBackButton
                  onClick={() => {
                    setShowAddForm(false);
                    setEditingOffer(null);
                  }}
                />
                <h3 className="text-base font-bold truncate">
                  {editingOffer
                    ? 'অফার / নোটিশ এডিট করুন'
                    : isAdmin
                    ? 'নতুন অফার / নোটিশ প্রকাশ করুন'
                    : 'অফার পোস্ট করার আবেদন'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowAddForm(false);
                  setEditingOffer(null);
                }}
                className="min-h-[38px] min-w-[38px] rounded-full flex items-center justify-center hover:bg-slate-100 dark:hover:bg-[#1C2B28]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold mb-1">অফারের শিরোনাম *</label>
                <input
                  type="text"
                  required
                  maxLength={180}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="যেমন: SSC বিজ্ঞান ব্যাচে ২৫% ছাড়!"
                  className={inputCls}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">ধরন / ব্যাজ</label>
                  <select
                    value={badge}
                    onChange={(e) => setBadge(e.target.value as OfferBadge)}
                    className={inputCls}
                  >
                    {(Object.keys(OFFER_BADGE_LABELS) as OfferBadge[]).map((b) => (
                      <option key={b} value={b}>
                        {OFFER_BADGE_LABELS[b]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">তালিকাভুক্ত প্রতিষ্ঠান নির্বাচন (ঐচ্ছিক)</label>
                  <select
                    value={institutionId}
                    onChange={(e) => handleSelectInstitutionPreset(e.target.value)}
                    className={inputCls}
                  >
                    <option value="">— ম্যানুয়ালি লিখুন —</option>
                    {institutions.slice(0, 150).map((inst) => (
                      <option key={inst.id} value={inst.id}>
                        {inst.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">প্রতিষ্ঠানের নাম *</label>
                  <input
                    type="text"
                    required
                    maxLength={160}
                    value={institutionName}
                    onChange={(e) => setInstitutionName(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">এলাকা</label>
                  <AreaSelect
                    value={area}
                    onChange={setArea}
                    areas={areas}
                    ariaLabel="এলাকা নির্বাচন করুন"
                    className={inputCls}
                    inputClassName={inputCls}
                    placeholder="নতুন এলাকার নাম লিখুন..."
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">সংক্ষিপ্ত সারসংক্ষেপ *</label>
                <input
                  type="text"
                  required
                  maxLength={320}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="কার্ডে ও প্রিভিউতে দেখা যাবে এমন ১–২ লাইন..."
                  className={inputCls}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">বিস্তারিত বিবরণ *</label>
                <textarea
                  rows={3}
                  required
                  maxLength={3000}
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  placeholder="শর্তাবলী, ব্যাচের সুবিধা, ক্লাস সংখ্যা..."
                  className="w-full rounded-xl border border-purple-200 dark:border-purple-900/60 bg-white dark:bg-[#161022] px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-purple-600"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold mb-1">পূর্বের ফি</label>
                  <input
                    type="number"
                    min={0}
                    value={originalFee}
                    onChange={(e) => setOriginalFee(e.target.value)}
                    placeholder="2800"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">অফার ফি</label>
                  <input
                    type="number"
                    min={0}
                    value={offerFee}
                    onChange={(e) => setOfferFee(e.target.value)}
                    placeholder="2100"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">প্রোমো কোড</label>
                  <input
                    type="text"
                    maxLength={40}
                    value={promoCode}
                    onChange={(e) => setPromoCode(e.target.value)}
                    placeholder="REH25"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">মেয়াদ</label>
                  <input
                    type="text"
                    maxLength={60}
                    value={validUntil}
                    onChange={(e) => setValidUntil(e.target.value)}
                    placeholder="৩১ ডিসেম্বর"
                    className={inputCls}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">যোগাযোগ / WhatsApp</label>
                  <input
                    type="tel"
                    maxLength={40}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="017XX-XXXXXX"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">বিস্তারিত লিংক (ঐচ্ছিক)</label>
                  <input
                    type="url"
                    maxLength={500}
                    value={externalUrl}
                    onChange={(e) => setExternalUrl(e.target.value)}
                    placeholder="https://..."
                    className={inputCls}
                  />
                </div>
              </div>

              {isAdmin && (
                <div className="flex flex-wrap gap-4 pt-1 text-xs font-semibold">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isPaid}
                      onChange={(e) => setIsPaid(e.target.checked)}
                      className="w-4 h-4 accent-purple-700"
                    />
                    পেইড / স্পন্সরড ব্যাজ দেখান
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isPinnedTicker}
                      onChange={(e) => setIsPinnedTicker(e.target.checked)}
                      className="w-4 h-4 accent-amber-600"
                    />
                    সবার উপরের চলমান বারে দেখান
                  </label>
                </div>
              )}

              {formError && (
                <p className="text-xs text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 rounded-xl px-3 py-2">
                  {formError}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="min-h-[42px] px-4 rounded-xl border border-slate-300 dark:border-[#2B403C] text-sm font-semibold"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[42px] px-5 rounded-xl bg-gradient-to-r from-purple-700 to-fuchsia-600 hover:from-purple-800 hover:to-fuchsia-700 disabled:opacity-60 text-white text-sm font-bold shadow-xs"
                >
                  {saving ? 'সংরক্ষণ হচ্ছে...' : isAdmin ? 'প্রকাশ করুন' : 'আবেদন জমা দিন'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
