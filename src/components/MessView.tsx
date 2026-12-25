import { useMemo, useState } from 'react';
import { ModalBackButton } from './ModalBackButton';
import {
  CheckCircle2,
  Edit3,
  Home,
  MapPin,
  MessageCircle,
  Phone,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Users,
  Utensils,
  X,
} from 'lucide-react';
import {
  buildMapsUrl,
  buildWhatsAppUrl,
  formatTaka,
  MESS_GENDER_LABELS,
  RAJSHAHI_AREAS,
  toBengaliDigits,
  type MessGender,
  type MessListing,
} from '../types';
import { SAMPLE_MESS_LISTINGS } from '../data/lifestyleData';
import { AreaSelect } from './AreaSelect';

const STORAGE_KEY = 'reh_custom_mess_v1';

function loadCustomMess(): MessListing[] {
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
  editedSamples?: Record<string, Partial<MessListing>>;
  onEditSample?: (id: string, patch: Partial<MessListing>) => Promise<void>;
  onHideSample?: (id: string) => Promise<void>;
  onNotify: (msg: string) => void;
}

export function MessView({
  isAdmin = false,
  areas = RAJSHAHI_AREAS,
  hiddenSampleIds = [],
  editedSamples = {},
  onEditSample,
  onHideSample,
  onNotify,
}: Props) {
  const [customList, setCustomList] = useState<MessListing[]>(() => loadCustomMess());
  const [query, setQuery] = useState('');
  const [genderFilter, setGenderFilter] = useState<'all' | MessGender>('all');
  const [areaFilter, setAreaFilter] = useState('সকল এলাকা');
  const [maxRent, setMaxRent] = useState<number>(0);
  const [selected, setSelected] = useState<MessListing | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [editingTarget, setEditingTarget] = useState<MessListing | null>(null);

  // Add form state
  const [name, setName] = useState('');
  const [gender, setGender] = useState<MessGender>('male');
  const [area, setArea] = useState('কাদিরগঞ্জ');
  const [address, setAddress] = useState('');
  const [landmark, setLandmark] = useState('');
  const [rentMin, setRentMin] = useState('1800');
  const [rentMax, setRentMax] = useState('2500');
  const [mealSystem, setMealSystem] = useState('মিল সিস্টেম');
  const [mealRate, setMealRate] = useState('50');
  const [seatsAvailable, setSeatsAvailable] = useState('');
  const [facilitiesText, setFacilitiesText] = useState('Wi-Fi, সিসিটিভি, ফিল্টার পানি');
  const [phone, setPhone] = useState('');
  const [description, setDescription] = useState('');

  const allMess = useMemo(() => {
    const hiddenSet = new Set(hiddenSampleIds);
    const activeSamples = SAMPLE_MESS_LISTINGS.filter((item) => !hiddenSet.has(item.id))
      .slice(0, 20)
      .map((item) => (editedSamples[item.id] ? { ...item, ...editedSamples[item.id] } : item));
    return [...customList, ...activeSamples];
  }, [customList, hiddenSampleIds, editedSamples]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allMess.filter((item) => {
      if (genderFilter !== 'all' && item.gender !== genderFilter) return false;
      if (areaFilter !== 'সকল এলাকা') {
        const needle = areaFilter.trim().toLowerCase();
        if (!`${item.area} ${item.address}`.toLowerCase().includes(needle)) return false;
      }
      if (maxRent > 0 && item.seatRentMin > maxRent) return false;
      if (!q) return true;
      const hay = [
        item.name,
        item.area,
        item.address,
        item.nearbyLandmark,
        item.mealSystem,
        item.description,
        item.phone,
        ...item.facilities,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [allMess, query, genderFilter, areaFilter, maxRent]);

  function openEditMess(item: MessListing) {
    setEditingTarget(item);
    setName(item.name);
    setGender(item.gender);
    setArea(item.area);
    setAddress(item.address);
    setLandmark(item.nearbyLandmark || '');
    setRentMin(String(item.seatRentMin || 1500));
    setRentMax(String(item.seatRentMax || item.seatRentMin || 2000));
    setMealSystem(item.mealSystem || 'মিল সিস্টেম');
    setMealRate(item.avgMealRate ? String(item.avgMealRate) : '');
    setSeatsAvailable(item.seatsAvailable || '');
    setFacilitiesText((item.facilities || []).join(', '));
    setPhone(item.phone || '');
    setDescription(item.description || '');
    setSelected(null);
    setShowAdd(true);
  }

  async function handleDeleteMess(item: MessListing) {
    if (item.isCustom) {
      const next = customList.filter((m) => m.id !== item.id);
      setCustomList(next);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      if (selected?.id === item.id) setSelected(null);
      onNotify('মেস তথ্য মুছে ফেলা হয়েছে।');
      return;
    }
    if (!isAdmin || !onHideSample) return;
    await onHideSample(item.id);
    if (selected?.id === item.id) setSelected(null);
  }

  async function handlePromoteSampleMess(item: MessListing) {
    if (!isAdmin || item.isCustom) return;
    const promoted: MessListing = {
      ...item,
      id: `genuine-mess-${Date.now()}`,
      isCustom: true,
    };
    const next = [promoted, ...customList];
    setCustomList(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
    if (onHideSample) await onHideSample(item.id);
    setSelected(promoted);
    onNotify('নমুনা মেসটি জেনুইন এন্ট্রি হিসেবে সংরক্ষিত হয়েছে!');
  }

  async function handleSaveNewMess(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !address.trim() || !phone.trim()) {
      onNotify('নাম, ঠিকানা ও মোবাইল নম্বর অবশ্যই দিন।');
      return;
    }
    const minVal = Math.max(500, Number(rentMin) || 1500);
    const maxVal = Math.max(minVal, Number(rentMax) || minVal);
    const patch: Omit<MessListing, 'id'> = {
      name: name.trim(),
      gender,
      area,
      address: address.trim(),
      nearbyLandmark: landmark.trim() || `${area} সংলগ্ন`,
      seatRentMin: minVal,
      seatRentMax: maxVal,
      mealSystem: mealSystem.trim() || 'মিল সিস্টেম',
      avgMealRate: Number(mealRate) || undefined,
      seatsAvailable: seatsAvailable.trim() || 'যোগাযোগ করুন',
      facilities: facilitiesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      phone: phone.trim(),
      whatsapp: phone.trim(),
      description: description.trim() || 'রাজশাহীর শিক্ষার্থী ও কোচিং প্রার্থীদের জন্য আবাসিক মেস।',
    };

    if (editingTarget) {
      if (editingTarget.isCustom) {
        const next = customList.map((m) =>
          m.id === editingTarget.id ? { ...m, ...patch, isCustom: true } : m
        );
        setCustomList(next);
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        onNotify('মেস তথ্য আপডেট হয়েছে!');
      } else if (isAdmin && onEditSample) {
        await onEditSample(editingTarget.id, patch);
      }
      setEditingTarget(null);
    } else {
      const item: MessListing = {
        id: `custom-mess-${Date.now()}`,
        ...patch,
        isCustom: true,
      };
      const next = [item, ...customList];
      setCustomList(next);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      onNotify('নতুন মেস তথ্য সফলভাবে আপনার তালিকায় যুক্ত হয়েছে!');
    }

    setShowAdd(false);
    setName('');
    setAddress('');
    setLandmark('');
    setPhone('');
    setDescription('');
    setSeatsAvailable('');
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0C4A6E] via-[#0369A1] to-[#0E7490] text-white p-6 md:p-8 shadow-lg border border-sky-400/25">
        <div className="max-w-3xl space-y-2.5">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 border border-white/25 text-xs font-bold text-sky-100">
            <Home className="w-3.5 h-3.5" />
            রাজশাহী স্টুডেন্ট মেস ও হোস্টেল
          </span>
          <h1 className="font-display text-2xl md:text-3xl font-bold leading-snug">
            শিক্ষাপ্রতিষ্ঠানের পাশে নিরাপদ ছাত্র-ছাত্রী মেস ও ভাড়ার তথ্য
          </h1>
          <p className="text-xs sm:text-sm text-sky-100/90 leading-relaxed">
            মহিলা কলেজ, রাজশাহী কলেজ, রুয়েট, রাবি ও কোচিং এলাকার মেসের সিট ভাড়া, মিল রেট ও সুবিধাসমূহ এক জায়গায় দেখুন। (নমুনা তালিকা — আপনি সরাসরি নতুন মেস যোগ করতে পারবেন।)
          </p>
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="btn-cta-hover min-h-[42px] px-4 rounded-xl bg-white text-sky-900 hover:bg-sky-50 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 shadow-sm"
          >
            <Plus className="w-4 h-4" />
            নতুন মেস যুক্ত করুন
          </button>
          <span className="text-xs text-sky-100/90 font-semibold tabular-nums">
            মোট তালিকা: {toBengaliDigits(allMess.length)}টি
          </span>
        </div>
      </section>

      {/* Search & Filters */}
      <section className="rounded-2xl bg-white dark:bg-[#0D1A24] border border-sky-100 dark:border-sky-900/50 p-4 space-y-3 shadow-xs">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-sky-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="মেসের নাম, এলাকা, কলেজ/রুয়েট/রাবি বা সুবিধা লিখুন..."
              className="w-full min-h-[42px] pl-10 pr-4 rounded-xl border border-sky-200 dark:border-sky-900/60 bg-sky-50/40 dark:bg-[#09131B] text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/45"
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
            inputClassName="w-full min-w-0 min-h-[42px] px-3 rounded-xl border border-sky-500 bg-white dark:bg-[#09131B] text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/45"
            placeholder="যেকোনো এলাকা লিখুন..."
          />
          <select
            value={maxRent}
            onChange={(e) => setMaxRent(Number(e.target.value))}
            className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-[#263936] bg-slate-50 dark:bg-[#0E1715] text-sm"
          >
            <option value={0}>যেকোনো সিট ভাড়া</option>
            <option value={1600}>৳১,৬০০ এর নিচে</option>
            <option value={2000}>৳২,০০০ এর নিচে</option>
            <option value={2500}>৳২,৫০০ এর নিচে</option>
            <option value={3000}>৳৩,০০০ এর নিচে</option>
          </select>
        </div>

        <div className="flex flex-wrap gap-2">
          {(['all', 'male', 'female', 'coed'] as const).map((g) => {
            const active = genderFilter === g;
            return (
              <button
                key={g}
                type="button"
                onClick={() => setGenderFilter(g)}
                className={`min-h-[34px] px-3.5 rounded-xl text-xs font-bold border transition-all ${
                  active
                    ? 'bg-gradient-to-r from-sky-700 to-cyan-600 border-sky-700 text-white shadow-xs'
                    : 'bg-white dark:bg-[#09131B] border-sky-200/80 dark:border-sky-900/50 text-sky-900 dark:text-sky-200 hover:border-sky-500'
                }`}
              >
                {g === 'all' ? 'সব ধরন' : MESS_GENDER_LABELS[g]}
              </button>
            );
          })}
        </div>
      </section>

      {/* Cards Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#223330] p-10 text-center space-y-2">
          <p className="font-bold text-slate-700 dark:text-slate-200">
            এই ফিল্টারে কোনো মেস পাওয়া যায়নি
          </p>
          <p className="text-xs text-slate-500">
            ফিল্টার পরিবর্তন করে আবার চেষ্টা করুন অথবা নতুন মেস যুক্ত করুন।
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((item) => {
            const genderBadge =
              item.gender === 'female'
                ? 'bg-fuchsia-100 text-fuchsia-800 dark:bg-fuchsia-950/50 dark:text-fuchsia-200'
                : item.gender === 'male'
                ? 'bg-sky-100 text-sky-800 dark:bg-sky-950/50 dark:text-sky-200'
                : 'bg-purple-100 text-purple-800 dark:bg-purple-950/50 dark:text-purple-200';
            return (
              <article
                key={item.id}
                className="group rounded-2xl bg-white dark:bg-[#0D1A24] border border-sky-100 dark:border-sky-900/45 hover:border-sky-400 p-4 flex flex-col gap-3 shadow-xs hover:shadow-md transition-all"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className={`px-2.5 py-0.5 rounded-lg text-[11px] font-bold ${genderBadge}`}>
                      {MESS_GENDER_LABELS[item.gender]}
                    </span>
                    {item.isFeatured && (
                      <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-lg bg-amber-100 text-amber-800 text-[10px] font-bold">
                        <Sparkles className="w-2.5 h-2.5" />
                        জনপ্রিয়
                      </span>
                    )}
                    {item.isCustom && (
                      <span className="px-2 py-0.5 rounded-lg bg-cyan-100 text-cyan-800 text-[10px] font-bold">
                        আপনার যুক্ত করা
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] font-semibold text-sky-700 dark:text-sky-300 shrink-0">
                    {item.area}
                  </span>
                </div>

                <div>
                  <h3 className="font-bold text-base leading-snug text-slate-900 dark:text-white group-hover:text-sky-700 dark:group-hover:text-sky-300 transition-colors">
                    {item.name}
                  </h3>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 flex items-start gap-1">
                    <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5 text-sky-600" />
                    <span>{item.nearbyLandmark}</span>
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2 rounded-xl bg-sky-50/80 dark:bg-sky-950/35 border border-sky-100 dark:border-sky-900/40 p-2.5 text-xs">
                  <div>
                    <p className="text-[10px] text-sky-700 dark:text-sky-300 font-medium">মাসিক সিট ভাড়া</p>
                    <p className="font-extrabold text-sky-900 dark:text-sky-200 tabular-nums">
                      {formatTaka(item.seatRentMin)}–{formatTaka(item.seatRentMax)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-slate-500">আনুমানিক মিল রেট</p>
                    <p className="font-bold text-slate-800 dark:text-slate-200 tabular-nums flex items-center gap-1">
                      <Utensils className="w-3 h-3 text-amber-600" />
                      {item.avgMealRate ? `${formatTaka(item.avgMealRate)} / মিল` : 'আলাদা'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {item.facilities.slice(0, 4).map((f) => (
                    <span
                      key={f}
                      className="px-2 py-0.5 rounded-md bg-sky-50 dark:bg-sky-950/50 text-sky-800 dark:text-sky-200 text-[10px] font-medium"
                    >
                      {f}
                    </span>
                  ))}
                  {item.facilities.length > 4 && (
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-[#1C2B28] text-slate-600 dark:text-slate-300 text-[10px]">
                      +{toBengaliDigits(item.facilities.length - 4)}
                    </span>
                  )}
                </div>

                <div className="mt-auto pt-2 flex items-center gap-2 border-t border-sky-100/80 dark:border-sky-900/35">
                  <button
                    type="button"
                    onClick={() => setSelected(item)}
                    className="flex-1 min-h-[38px] px-3 rounded-xl bg-gradient-to-r from-sky-700 to-cyan-600 hover:from-sky-800 hover:to-cyan-700 text-white text-xs font-bold shadow-xs"
                  >
                    বিস্তারিত দেখুন
                  </button>
                  <a
                    href={buildMapsUrl(item.name, item.area, item.mapUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-[#263936] hover:bg-slate-50 dark:hover:bg-[#1C2B28] text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <MapPin className="w-3.5 h-3.5 text-blue-600" />
                    ম্যাপ
                  </a>
                  {(isAdmin || item.isCustom) && (
                    <>
                      <button
                        type="button"
                        onClick={() => openEditMess(item)}
                        title="এডিট করুন"
                        className="min-h-[38px] px-2.5 rounded-xl border border-amber-300 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteMess(item)}
                        title="মুছুন"
                        className="min-h-[38px] px-2.5 rounded-xl border border-rose-300 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Detail Modal */}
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
                  <span className="inline-flex px-2.5 py-0.5 rounded-lg bg-sky-100 dark:bg-sky-950 text-sky-800 dark:text-sky-200 text-xs font-bold">
                    {MESS_GENDER_LABELS[selected.gender]} · {selected.area}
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

            <div className="rounded-2xl bg-slate-50 dark:bg-[#09131B] p-3.5 space-y-2 text-xs">
              <p className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                <span>
                  <strong>ঠিকানা:</strong> {selected.address} ({selected.nearbyLandmark})
                </span>
              </p>
              <p className="flex items-center gap-2">
                <Users className="w-4 h-4 text-sky-600 shrink-0" />
                <span>
                  <strong>সিট অবস্থা:</strong> {selected.seatsAvailable || 'যোগাযোগ করে জানুন'}
                </span>
              </p>
              <p className="flex items-center gap-2">
                <Utensils className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  <strong>খাবার ব্যবস্থা:</strong> {selected.mealSystem}
                  {selected.avgMealRate ? ` (গড় ${formatTaka(selected.avgMealRate)} / মিল)` : ''}
                </span>
              </p>
            </div>

            <div className="rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800/60 px-4 py-3 flex items-center justify-between">
              <span className="text-xs font-semibold text-sky-900 dark:text-sky-200">
                মাসিক সিট ভাড়া
              </span>
              <span className="text-base font-extrabold text-sky-800 dark:text-sky-300 tabular-nums">
                {formatTaka(selected.seatRentMin)} – {formatTaka(selected.seatRentMax)}
              </span>
            </div>

            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {selected.description}
            </p>

            <div className="space-y-1.5">
              <h4 className="text-xs font-bold text-slate-700 dark:text-slate-200">সুবিধাসমূহ</h4>
              <div className="flex flex-wrap gap-1.5">
                {selected.facilities.map((f) => (
                  <span
                    key={f}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/45 text-xs font-medium"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-cyan-600" />
                    {f}
                  </span>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2">
              <a
                href={`tel:${selected.phone.replace(/\s+/g, '')}`}
                className="btn-cta-hover min-h-[42px] px-3 rounded-xl bg-gradient-to-r from-sky-700 to-cyan-600 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
              >
                <Phone className="w-4 h-4" />
                কল করুন
              </a>
              <a
                href={buildWhatsAppUrl(
                  selected.whatsapp || selected.phone,
                  `আসসালামু আলাইকুম, "${selected.name}" মেসের সিট ও ভাড়া সম্পর্কে জানতে চাই।`
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-wa-hover min-h-[42px] px-3 rounded-xl bg-emerald-600 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
              >
                <MessageCircle className="w-4 h-4" />
                WhatsApp
              </a>
              <a
                href={buildMapsUrl(selected.name, selected.area, selected.mapUrl)}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-map-hover min-h-[42px] px-3 rounded-xl bg-blue-600 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
              >
                <MapPin className="w-4 h-4" />
                ম্যাপে দেখুন
              </a>
            </div>
            {isAdmin && (
              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => openEditMess(selected)}
                  className="min-h-[36px] px-3 rounded-lg border border-sky-600 text-sky-700 dark:text-sky-300 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-sky-50 dark:hover:bg-sky-950/40"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  এডিট করুন
                </button>
                {!selected.isCustom && (
                  <button
                    type="button"
                    onClick={() => void handlePromoteSampleMess(selected)}
                    className="min-h-[36px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    জেনুইন করুন
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleDeleteMess(selected)}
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

      {/* Add Mess Modal */}
      {showAdd && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/60 backdrop-blur-sm p-0 md:p-6 overflow-hidden"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveNewMess}
            className="animate-sheet-up w-full max-w-full min-w-0 md:max-w-lg max-h-[90dvh] overflow-y-auto overflow-x-hidden rounded-t-3xl md:rounded-3xl bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#223330] p-5 sm:p-6 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <ModalBackButton
                  onClick={() => {
                    setShowAdd(false);
                    setEditingTarget(null);
                  }}
                />
                <h3 className="text-base sm:text-lg font-bold truncate">
                  {editingTarget ? 'মেস তথ্য এডিট করুন' : 'নতুন স্টুডেন্ট মেস যুক্ত করুন'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowAdd(false);
                  setEditingTarget(null);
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
              placeholder="মেস বা হোস্টেলের নাম *"
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-[#263936] bg-slate-50 dark:bg-[#0E1715] text-sm"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as MessGender)}
                className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-[#263936] bg-slate-50 dark:bg-[#0E1715] text-sm"
              >
                <option value="male">ছাত্র মেস</option>
                <option value="female">ছাত্রী মেস</option>
                <option value="coed">হোস্টেল / আবাসিক</option>
              </select>
              <AreaSelect
                value={area}
                onChange={setArea}
                areas={areas}
                ariaLabel="এলাকা নির্বাচন করুন"
                className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-[#263936] bg-slate-50 dark:bg-[#0E1715] text-sm"
                inputClassName="w-full min-w-0 min-h-[42px] px-3 rounded-xl border border-sky-500 bg-white dark:bg-[#0E1715] text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/45"
                placeholder="নতুন এলাকার নাম লিখুন..."
              />
            </div>
            <input
              type="text"
              required
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="পূর্ণ ঠিকানা *"
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-[#263936] bg-slate-50 dark:bg-[#0E1715] text-sm"
            />
            <input
              type="text"
              value={landmark}
              onChange={(e) => setLandmark(e.target.value)}
              placeholder="কাছের ল্যান্ডমার্ক (যেমন: মহিলা কলেজ গেট থেকে ২ মিনিট)"
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-[#263936] bg-slate-50 dark:bg-[#0E1715] text-sm"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                value={rentMin}
                onChange={(e) => setRentMin(e.target.value)}
                placeholder="সর্বনিম্ন ভাড়া"
                className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-[#263936] bg-slate-50 dark:bg-[#0E1715] text-sm"
              />
              <input
                type="number"
                value={rentMax}
                onChange={(e) => setRentMax(e.target.value)}
                placeholder="সর্বোচ্চ ভাড়া"
                className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-[#263936] bg-slate-50 dark:bg-[#0E1715] text-sm"
              />
              <input
                type="number"
                value={mealRate}
                onChange={(e) => setMealRate(e.target.value)}
                placeholder="গড় মিল রেট"
                className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-[#263936] bg-slate-50 dark:bg-[#0E1715] text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                value={mealSystem}
                onChange={(e) => setMealSystem(e.target.value)}
                placeholder="খাবার ব্যবস্থা"
                className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-[#263936] bg-slate-50 dark:bg-[#0E1715] text-sm"
              />
              <input
                type="text"
                value={seatsAvailable}
                onChange={(e) => setSeatsAvailable(e.target.value)}
                placeholder="খালি সিট (যেমন: ২টি)"
                className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-[#263936] bg-slate-50 dark:bg-[#0E1715] text-sm"
              />
            </div>
            <input
              type="text"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="যোগাযোগ / WhatsApp নম্বর *"
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-[#263936] bg-slate-50 dark:bg-[#0E1715] text-sm"
            />
            <input
              type="text"
              value={facilitiesText}
              onChange={(e) => setFacilitiesText(e.target.value)}
              placeholder="সুবিধা (কমা দিয়ে লিখুন: Wi-Fi, সিসিটিভি, ফ্রিজ)"
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-[#263936] bg-slate-50 dark:bg-[#0E1715] text-sm"
            />
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="সংক্ষিপ্ত বিবরণ"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-[#263936] bg-slate-50 dark:bg-[#0E1715] text-sm"
            />
            <button
              type="submit"
              className="btn-cta-hover w-full min-h-[44px] rounded-xl bg-gradient-to-r from-sky-700 to-cyan-600 hover:from-sky-800 hover:to-cyan-700 text-white text-sm font-bold"
            >
              তালিকায় সংরক্ষণ করুন
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
