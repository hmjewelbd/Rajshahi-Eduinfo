import { useMemo, useState } from 'react';
import { ModalBackButton } from './ModalBackButton';
import {
  CheckCircle2,
  Clock,
  Edit3,
  MapPin,
  Phone,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import {
  buildMapsUrl,
  FOOD_CATEGORY_LABELS,
  formatTaka,
  RAJSHAHI_AREAS,
  toBengaliDigits,
  type FoodCategory,
  type FoodMenuItem,
  type FoodSpot,
} from '../types';
import { SAMPLE_FOOD_SPOTS } from '../data/lifestyleData';
import { AreaSelect } from './AreaSelect';

const STORAGE_KEY = 'reh_custom_food_v1';

function loadCustomFood(): FoodSpot[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

interface Props {
  isAdmin?: boolean;
  areas?: string[];
  hiddenSampleIds?: string[];
  editedSamples?: Record<string, Partial<FoodSpot>>;
  onEditSample?: (id: string, patch: Partial<FoodSpot>) => Promise<void>;
  onHideSample?: (id: string) => Promise<void>;
  onNotify: (msg: string) => void;
}

export function FoodView({
  isAdmin = false,
  areas = RAJSHAHI_AREAS,
  hiddenSampleIds = [],
  editedSamples = {},
  onEditSample,
  onHideSample,
  onNotify,
}: Props) {
  const [customSpots, setCustomSpots] = useState<FoodSpot[]>(() => loadCustomFood());
  const [query, setQuery] = useState('');
  const [catFilter, setCatFilter] = useState<'all' | FoodCategory>('all');
  const [areaFilter, setAreaFilter] = useState('সকল এলাকা');
  const [selected, setSelected] = useState<FoodSpot | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [editingSpot, setEditingSpot] = useState<FoodSpot | null>(null);

  // Add spot form state
  const [name, setName] = useState('');
  const [category, setCategory] = useState<FoodCategory>('fastfood');
  const [area, setArea] = useState('সাহেব বাজার');
  const [address, setAddress] = useState('');
  const [openHours, setOpenHours] = useState('দুপুর ১২:০০ – রাত ১১:০০');
  const [avgBudget, setAvgBudget] = useState('৳১৫০ – ৳৩০০');
  const [phone, setPhone] = useState('');
  const [specialty, setSpecialty] = useState('');
  const [description, setDescription] = useState('');
  const [menuDraft, setMenuDraft] = useState<{ name: string; price: string }[]>([
    { name: '', price: '' },
  ]);

  const allSpots = useMemo(() => {
    const hiddenSet = new Set(hiddenSampleIds);
    const activeSamples = SAMPLE_FOOD_SPOTS.filter((s) => !hiddenSet.has(s.id))
      .slice(0, 20)
      .map((s) => (editedSamples[s.id] ? { ...s, ...editedSamples[s.id] } : s));
    return [...customSpots, ...activeSamples];
  }, [customSpots, hiddenSampleIds, editedSamples]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allSpots.filter((spot) => {
      if (catFilter !== 'all' && spot.category !== catFilter) return false;
      if (areaFilter !== 'সকল এলাকা') {
        const needle = areaFilter.trim().toLowerCase();
        if (!`${spot.area} ${spot.address}`.toLowerCase().includes(needle)) return false;
      }
      if (!q) return true;
      const hay = [
        spot.name,
        spot.area,
        spot.address,
        spot.specialty,
        spot.description,
        FOOD_CATEGORY_LABELS[spot.category],
        ...spot.menu.map((m) => `${m.name} ${m.price} ${m.note || ''}`),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [allSpots, query, catFilter, areaFilter]);

  function openEditSpot(spot: FoodSpot) {
    setEditingSpot(spot);
    setName(spot.name);
    setCategory(spot.category);
    setArea(spot.area);
    setAddress(spot.address);
    setOpenHours(spot.openHours || 'দুপুর ১২:০০ – রাত ১১:০০');
    setAvgBudget(spot.avgBudget || '৳১৫০ – ৳৩০০');
    setPhone(spot.phone || '');
    setSpecialty(spot.specialty || '');
    setDescription(spot.description || '');
    setMenuDraft(
      spot.menu.length > 0
        ? spot.menu.map((m) => ({ name: m.name, price: String(m.price) }))
        : [{ name: '', price: '' }]
    );
    setSelected(null);
    setShowAdd(true);
  }

  async function handleDeleteSpot(spot: FoodSpot) {
    if (spot.isCustom) {
      const next = customSpots.filter((s) => s.id !== spot.id);
      setCustomSpots(next);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      if (selected?.id === spot.id) setSelected(null);
      onNotify('খাবার স্পটটি মুছে ফেলা হয়েছে।');
      return;
    }
    if (!isAdmin || !onHideSample) return;
    await onHideSample(spot.id);
    if (selected?.id === spot.id) setSelected(null);
  }

  async function handlePromoteSampleSpot(spot: FoodSpot) {
    if (!isAdmin || spot.isCustom) return;
    const promoted: FoodSpot = {
      ...spot,
      id: `genuine-food-${Date.now()}`,
      isCustom: true,
    };
    const next = [promoted, ...customSpots];
    setCustomSpots(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
    if (onHideSample) await onHideSample(spot.id);
    setSelected(promoted);
    onNotify('নমুনা খাবার স্পটটি জেনুইন এন্ট্রি হিসেবে সংরক্ষিত হয়েছে!');
  }

  async function handleSaveSpot(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !address.trim()) {
      onNotify('দোকানের নাম ও ঠিকানা অবশ্যই দিন।');
      return;
    }
    const menu: FoodMenuItem[] = menuDraft
      .map((m) => ({ name: m.name.trim(), price: Number(m.price) || 0 }))
      .filter((m) => m.name && m.price > 0);
    if (menu.length === 0) {
      onNotify('অন্তত একটি খাবারের নাম ও মূল্য যোগ করুন।');
      return;
    }
    const patch: Omit<FoodSpot, 'id'> = {
      name: name.trim(),
      category,
      area,
      address: address.trim(),
      openHours: openHours.trim() || 'দুপুর ১২:০০ – রাত ১১:০০',
      avgBudget: avgBudget.trim() || '৳১৫০ – ৳৩০০',
      rating: editingSpot?.rating || 4.5,
      phone: phone.trim() || undefined,
      specialty: specialty.trim() || menu[0].name,
      description: description.trim() || 'রাজশাহীর জনপ্রিয় খাবার ও ফাস্টফুড স্পট।',
      menu,
    };

    if (editingSpot) {
      if (editingSpot.isCustom) {
        const next = customSpots.map((s) =>
          s.id === editingSpot.id ? { ...s, ...patch, isCustom: true } : s
        );
        setCustomSpots(next);
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        onNotify('খাবার স্পট আপডেট হয়েছে!');
      } else if (isAdmin && onEditSample) {
        await onEditSample(editingSpot.id, patch);
      }
      setEditingSpot(null);
    } else {
      const spot: FoodSpot = {
        id: `custom-food-${Date.now()}`,
        ...patch,
        isCustom: true,
      };
      const next = [spot, ...customSpots];
      setCustomSpots(next);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      onNotify('নতুন খাবার স্পট ও মেনু সফলভাবে যুক্ত হয়েছে!');
    }

    setShowAdd(false);
    setName('');
    setAddress('');
    setSpecialty('');
    setDescription('');
    setPhone('');
    setMenuDraft([{ name: '', price: '' }]);
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#7C2D12] via-[#C2410C] to-[#D97706] text-white p-6 md:p-8 shadow-lg border border-amber-400/30">
        <div className="max-w-3xl space-y-2.5">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 border border-white/25 text-xs font-bold text-amber-100">
            <UtensilsCrossed className="w-3.5 h-3.5" />
            রাজশাহী ফুড ও ফাস্টফুড গাইড
          </span>
          <h1 className="font-display text-2xl md:text-3xl font-bold leading-snug">
            সেরা খাবার, ফাস্টফুড লোকেশন, মেনু ও মূল্য তালিকা
          </h1>
          <p className="text-xs sm:text-sm text-orange-100/90 leading-relaxed">
            সাহেব বাজার, কাদিরগঞ্জ, লক্ষ্মীপুর, আলুপট্টি, উপশহর ও তালাইমারীর জনপ্রিয় বার্গার, কাচ্চি, মোমো, কফি ও বাংলা খাবারের লোকেশন ও আনুমানিক মূল্য এক ক্লিকেই দেখুন। (নমুনা তালিকা — সহজেই আরও যোগ করতে পারবেন।)
          </p>
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="btn-cta-hover min-h-[42px] px-4 rounded-xl bg-white text-orange-900 hover:bg-orange-50 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 shadow-sm"
          >
            <Plus className="w-4 h-4" />
            নতুন খাবার স্পট ও মেনু যোগ করুন
          </button>
          <span className="text-xs text-amber-100/90 font-semibold tabular-nums">
            মোট স্পট: {toBengaliDigits(allSpots.length)}টি
          </span>
        </div>
      </section>

      {/* Search & Filters */}
      <section className="rounded-2xl bg-white dark:bg-[#1E140E] border border-orange-100 dark:border-orange-900/45 p-4 space-y-3 shadow-xs">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-orange-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="খাবারের নাম (যেমন: বার্গার, কাচ্চি, মোমো, কফি), এলাকা বা দোকানের নাম..."
              className="w-full min-h-[42px] pl-10 pr-4 rounded-xl border border-orange-200 dark:border-orange-900/55 bg-orange-50/40 dark:bg-[#140D09] text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/45"
            />
          </div>
          <AreaSelect
            value={areaFilter}
            onChange={setAreaFilter}
            areas={areas}
            includeAllOption
            commitOnButton
            ariaLabel="এলাকা নির্বাচন করুন"
            className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-[#263936] bg-slate-50 dark:bg-[#0E1715] text-sm"
            inputClassName="w-full min-w-0 min-h-[42px] px-3 rounded-xl border border-orange-500 bg-white dark:bg-[#140D09] text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/45"
            placeholder="যেকোনো এলাকা লিখুন..."
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {(['all', 'fastfood', 'biriyani', 'cafe', 'street', 'bengali'] as const).map((cat) => {
            const active = catFilter === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCatFilter(cat)}
                className={`min-h-[34px] px-3.5 rounded-xl text-xs font-bold border transition-all ${
                  active
                    ? 'bg-gradient-to-r from-orange-600 to-amber-500 border-orange-600 text-white shadow-xs'
                    : 'bg-white dark:bg-[#140D09] border-orange-200/80 dark:border-orange-900/50 text-orange-900 dark:text-orange-200 hover:border-orange-500'
                }`}
              >
                {cat === 'all' ? 'সব খাবার' : FOOD_CATEGORY_LABELS[cat]}
              </button>
            );
          })}
        </div>
      </section>

      {/* Food Spot Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#223330] p-10 text-center space-y-2">
          <p className="font-bold text-slate-700 dark:text-slate-200">
            এই সার্চে কোনো খাবার স্পট পাওয়া যায়নি
          </p>
          <p className="text-xs text-slate-500">
            অন্য খাবারের নাম বা এলাকা দিয়ে চেষ্টা করুন।
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((spot) => (
            <article
              key={spot.id}
              className="group rounded-2xl bg-white dark:bg-[#1E140E] border border-orange-100 dark:border-orange-900/40 hover:border-orange-400 p-4 flex flex-col gap-3 shadow-xs hover:shadow-md transition-all"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="px-2.5 py-0.5 rounded-lg bg-orange-100 dark:bg-orange-950/60 text-orange-800 dark:text-orange-200 text-[11px] font-bold">
                    {FOOD_CATEGORY_LABELS[spot.category]}
                  </span>
                  {spot.isFeatured && (
                    <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-lg bg-amber-100 text-amber-800 text-[10px] font-bold">
                      <Sparkles className="w-2.5 h-2.5" />
                      জনপ্রিয়
                    </span>
                  )}
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-600 tabular-nums shrink-0">
                  <Star className="w-3.5 h-3.5 fill-amber-500 text-amber-500" />
                  {toBengaliDigits(spot.rating.toFixed(1))}
                </span>
              </div>

              <div>
                <h3 className="font-bold text-base leading-snug group-hover:text-orange-700 dark:group-hover:text-orange-300 transition-colors">
                  {spot.name}
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                  <span className="truncate">{spot.area} · {spot.address}</span>
                </p>
              </div>

              {/* Popular Menu Preview */}
              <div className="rounded-xl bg-orange-50/80 dark:bg-orange-950/25 border border-orange-100 dark:border-orange-900/40 p-2.5 space-y-1.5">
                <p className="text-[10px] font-bold text-orange-900 dark:text-orange-200">
                  জনপ্রিয় মেনু ও মূল্য:
                </p>
                {spot.menu.slice(0, 3).map((m, i) => (
                  <div key={i} className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate text-slate-700 dark:text-slate-200">{m.name}</span>
                    <span className="font-bold text-orange-700 dark:text-amber-300 tabular-nums shrink-0">
                      {formatTaka(m.price)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-amber-600" />
                  {spot.openHours}
                </span>
                <span className="font-bold text-orange-800 dark:text-amber-300">{spot.avgBudget}</span>
              </div>

              <div className="mt-auto pt-2 flex items-center gap-2 border-t border-orange-100/80 dark:border-orange-900/35">
                <button
                  type="button"
                  onClick={() => setSelected(spot)}
                  className="flex-1 min-h-[38px] px-3 rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 hover:from-orange-700 hover:to-amber-600 text-white text-xs font-bold shadow-xs"
                >
                  সম্পূর্ণ মেনু ও মূল্য
                </button>
                <a
                  href={buildMapsUrl(spot.name, spot.area, spot.mapUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-[#263936] hover:bg-slate-50 dark:hover:bg-[#1C2B28] text-xs font-semibold inline-flex items-center gap-1"
                >
                  <MapPin className="w-3.5 h-3.5 text-blue-600" />
                  লোকেশন
                </a>
                {(isAdmin || spot.isCustom) && (
                  <>
                    <button
                      type="button"
                      onClick={() => openEditSpot(spot)}
                      title="এডিট করুন"
                      className="min-h-[38px] px-2.5 rounded-xl border border-amber-300 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteSpot(spot)}
                      title="মুছুন"
                      className="min-h-[38px] px-2.5 rounded-xl border border-rose-300 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Detail Menu Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/60 backdrop-blur-sm md:p-6"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelected(null)}
        >
          <div
            className="animate-sheet-up w-full md:max-w-lg max-h-[88vh] overflow-y-auto rounded-t-3xl md:rounded-3xl bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#223330] p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex items-start gap-2.5 min-w-0">
                <ModalBackButton onClick={() => setSelected(null)} />
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-orange-100 dark:bg-orange-950 text-orange-800 dark:text-orange-200 text-xs font-bold">
                    {FOOD_CATEGORY_LABELS[selected.category]} · {selected.area}
                  </span>
                  <h2 className="mt-1.5 text-lg font-bold leading-snug">{selected.name}</h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="বন্ধ করুন"
                className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-[#1C2B28]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-2xl bg-orange-50/60 dark:bg-[#140D09] p-3.5 space-y-1.5 text-xs">
              <p className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-orange-600 shrink-0 mt-0.5" />
                <span>{selected.address}</span>
              </p>
              <p className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-orange-600 shrink-0" />
                <span>খোলা থাকে: {selected.openHours}</span>
              </p>
              <p className="text-orange-800 dark:text-amber-300 font-semibold">
                বিশেষত্ব: {selected.specialty} · গড় খরচ: {selected.avgBudget}
              </p>
            </div>

            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {selected.description}
            </p>

            {/* Full Menu Price Table */}
            <div className="space-y-2">
              <h4 className="text-xs font-extrabold text-orange-900 dark:text-amber-200">
                মেনু ও মূল্য তালিকা ({toBengaliDigits(selected.menu.length)}টি আইটেম)
              </h4>
              <div className="rounded-2xl border border-orange-200/80 dark:border-orange-900/50 overflow-hidden divide-y divide-orange-100 dark:divide-orange-900/30">
                {selected.menu.map((m, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm bg-white dark:bg-[#140D09]"
                  >
                    <div className="min-w-0">
                      <span className="font-medium text-slate-800 dark:text-slate-100">
                        {m.name}
                      </span>
                      {m.note && (
                        <span className="ml-2 inline-flex px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                          {m.note}
                        </span>
                      )}
                    </div>
                    <span className="font-extrabold text-orange-700 dark:text-amber-300 tabular-nums shrink-0">
                      {formatTaka(m.price)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              {selected.phone ? (
                <a
                  href={`tel:${selected.phone.replace(/\s+/g, '')}`}
                  className="btn-cta-hover min-h-[42px] px-3 rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <Phone className="w-4 h-4" />
                  কল করুন
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-[#263936] text-xs font-semibold"
                >
                  বন্ধ করুন
                </button>
              )}
              <a
                href={buildMapsUrl(selected.name, selected.area, selected.mapUrl)}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-map-hover min-h-[42px] px-3 rounded-xl bg-blue-600 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
              >
                <MapPin className="w-4 h-4" />
                Google ম্যাপে দেখুন
              </a>
            </div>
            {isAdmin && (
              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-orange-100 dark:border-orange-900/40">
                <button
                  type="button"
                  onClick={() => openEditSpot(selected)}
                  className="min-h-[36px] px-3 rounded-lg border border-orange-600 text-orange-700 dark:text-amber-300 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-orange-50 dark:hover:bg-orange-950/40"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  এডিট করুন
                </button>
                {!selected.isCustom && (
                  <button
                    type="button"
                    onClick={() => void handlePromoteSampleSpot(selected)}
                    className="min-h-[36px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    জেনুইন করুন
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleDeleteSpot(selected)}
                  className="min-h-[36px] px-3 rounded-lg text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  মুছুন
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Add Food Spot Modal */}
      {showAdd && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/60 backdrop-blur-sm p-0 md:p-6 overflow-hidden"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveSpot}
            className="animate-sheet-up w-full max-w-full min-w-0 md:max-w-lg max-h-[90dvh] overflow-y-auto overflow-x-hidden rounded-t-3xl md:rounded-3xl bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#223330] p-5 sm:p-6 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <ModalBackButton
                  onClick={() => {
                    setShowAdd(false);
                    setEditingSpot(null);
                  }}
                />
                <h3 className="text-base sm:text-lg font-bold truncate">
                  {editingSpot ? 'খাবার স্পট এডিট করুন' : 'নতুন খাবার / ফাস্টফুড স্পট যোগ করুন'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowAdd(false);
                  setEditingSpot(null);
                }}
                className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-[#1C2B28]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="রেস্টুরেন্ট বা ফাস্টফুড দোকানের নাম *"
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-[#263936] bg-slate-50 dark:bg-[#0E1715] text-sm"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as FoodCategory)}
                className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-[#263936] bg-slate-50 dark:bg-[#0E1715] text-sm"
              >
                {(Object.keys(FOOD_CATEGORY_LABELS) as FoodCategory[]).map((k) => (
                  <option key={k} value={k}>
                    {FOOD_CATEGORY_LABELS[k]}
                  </option>
                ))}
              </select>
              <AreaSelect
                value={area}
                onChange={setArea}
                areas={areas}
                ariaLabel="এলাকা নির্বাচন করুন"
                className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-[#263936] bg-slate-50 dark:bg-[#0E1715] text-sm"
                inputClassName="w-full min-w-0 min-h-[42px] px-3 rounded-xl border border-orange-500 bg-white dark:bg-[#0E1715] text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/45"
                placeholder="নতুন এলাকার নাম লিখুন..."
              />
            </div>
            <input
              type="text"
              required
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="পূর্ণ ঠিকানা / লোকেশন *"
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-[#263936] bg-slate-50 dark:bg-[#0E1715] text-sm"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                value={openHours}
                onChange={(e) => setOpenHours(e.target.value)}
                placeholder="খোলার সময়"
                className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-[#263936] bg-slate-50 dark:bg-[#0E1715] text-sm"
              />
              <input
                type="text"
                value={avgBudget}
                onChange={(e) => setAvgBudget(e.target.value)}
                placeholder="গড় খরচ (যেমন: ৳১৫০–৳৩০০)"
                className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-[#263936] bg-slate-50 dark:bg-[#0E1715] text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
                placeholder="জনপ্রিয় / স্পেশাল খাবার"
                className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-[#263936] bg-slate-50 dark:bg-[#0E1715] text-sm"
              />
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="ফোন নম্বর (ঐচ্ছিক)"
                className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-[#263936] bg-slate-50 dark:bg-[#0E1715] text-sm"
              />
            </div>

            {/* Dynamic Menu Builder */}
            <div className="space-y-2 rounded-2xl bg-orange-50/75 dark:bg-orange-950/25 border border-orange-200/80 dark:border-orange-900/50 p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-orange-900 dark:text-amber-200">
                  মেনু ও মূল্য যোগ করুন *
                </span>
                <button
                  type="button"
                  onClick={() => setMenuDraft((prev) => [...prev, { name: '', price: '' }])}
                  className="text-xs font-bold text-orange-700 dark:text-amber-300 inline-flex items-center gap-0.5"
                >
                  <Plus className="w-3.5 h-3.5" /> আইটেম যোগ
                </button>
              </div>
              {menuDraft.map((row, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={row.name}
                    onChange={(e) =>
                      setMenuDraft((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x))
                      )
                    }
                    placeholder="খাবারের নাম (যেমন: চিকেন বার্গার)"
                    className="flex-1 min-h-[38px] px-2.5 rounded-lg border border-slate-200 dark:border-[#263936] bg-white dark:bg-[#0E1715] text-xs"
                  />
                  <input
                    type="number"
                    value={row.price}
                    onChange={(e) =>
                      setMenuDraft((prev) =>
                        prev.map((x, i) => (i === idx ? { ...x, price: e.target.value } : x))
                      )
                    }
                    placeholder="দাম (৳)"
                    className="w-24 min-h-[38px] px-2.5 rounded-lg border border-slate-200 dark:border-[#263936] bg-white dark:bg-[#0E1715] text-xs"
                  />
                  {menuDraft.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setMenuDraft((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="সংক্ষিপ্ত বিবরণ"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#263936] bg-slate-50 dark:bg-[#0E1715] text-sm"
            />
            <button
              type="submit"
              className="btn-cta-hover w-full min-h-[44px] rounded-xl bg-gradient-to-r from-orange-600 to-amber-500 hover:from-orange-700 hover:to-amber-600 text-white text-sm font-bold"
            >
              খাবার স্পট সংরক্ষণ করুন
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
