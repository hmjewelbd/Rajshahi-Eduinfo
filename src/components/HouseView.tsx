import { useMemo, useState } from 'react';
import { ModalBackButton } from './ModalBackButton';
import {
  Bath,
  BedDouble,
  Building,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Layers,
  MapPin,
  MessageCircle,
  Phone,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  buildMapsUrl,
  buildWhatsAppUrl,
  formatTaka,
  HOUSE_TYPE_LABELS,
  RAJSHAHI_AREAS,
  toBengaliDigits,
  type HouseListing,
  type HouseType,
} from '../types';
import { SAMPLE_HOUSES } from '../data/lifestyleData';
import { AreaSelect } from './AreaSelect';

const STORAGE_KEY = 'reh_custom_houses_v1';

function loadCustomHouses(): HouseListing[] {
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
  editedSamples?: Record<string, Partial<HouseListing>>;
  onEditSample?: (id: string, patch: Partial<HouseListing>) => Promise<void>;
  onHideSample?: (id: string) => Promise<void>;
  onNotify: (msg: string) => void;
}

const HOUSE_TYPE_BADGE: Record<HouseType, string> = {
  family: 'bg-slate-800 text-amber-300 dark:bg-amber-500/20 dark:text-amber-200',
  bachelor: 'bg-sky-100 text-sky-900 dark:bg-sky-950/60 dark:text-sky-200',
  sublet: 'bg-fuchsia-100 text-fuchsia-900 dark:bg-fuchsia-950/60 dark:text-fuchsia-200',
  student_flat: 'bg-teal-100 text-teal-900 dark:bg-teal-950/60 dark:text-teal-200',
  office: 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200',
};

export function HouseView({
  isAdmin = false,
  areas = RAJSHAHI_AREAS,
  hiddenSampleIds = [],
  editedSamples = {},
  onEditSample,
  onHideSample,
  onNotify,
}: Props) {
  const [customList, setCustomList] = useState<HouseListing[]>(() => loadCustomHouses());
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | HouseType>('all');
  const [areaFilter, setAreaFilter] = useState('সকল এলাকা');
  const [maxRent, setMaxRent] = useState<number>(0);
  const [minBeds, setMinBeds] = useState<number>(0);
  const [sortBy, setSortBy] = useState<'default' | 'rent_asc' | 'rent_desc'>('default');
  const [selected, setSelected] = useState<HouseListing | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [editingTarget, setEditingTarget] = useState<HouseListing | null>(null);

  // Add / Edit form state
  const [title, setTitle] = useState('');
  const [houseType, setHouseType] = useState<HouseType>('family');
  const [area, setArea] = useState('উপশহর');
  const [address, setAddress] = useState('');
  const [landmark, setLandmark] = useState('');
  const [monthlyRent, setMonthlyRent] = useState('10000');
  const [serviceCharge, setServiceCharge] = useState('500');
  const [advanceMonths, setAdvanceMonths] = useState('2');
  const [bedrooms, setBedrooms] = useState('2');
  const [bathrooms, setBathrooms] = useState('2');
  const [floor, setFloor] = useState('৩য় তলা');
  const [sizeSqft, setSizeSqft] = useState('950');
  const [availableFrom, setAvailableFrom] = useState('চলতি মাস থেকে');
  const [utilities, setUtilities] = useState('আলাদা বিদ্যুৎ মিটার');
  const [facilitiesText, setFacilitiesText] = useState('টাইলস ফ্লোর, সিসিটিভি, গ্যারেজ, ২৪ ঘণ্টা পানি');
  const [phone, setPhone] = useState('');
  const [description, setDescription] = useState('');

  const allHouses = useMemo(() => {
    const hiddenSet = new Set(hiddenSampleIds);
    const activeSamples = SAMPLE_HOUSES.filter((item) => !hiddenSet.has(item.id))
      .slice(0, 20)
      .map((item) => (editedSamples[item.id] ? { ...item, ...editedSamples[item.id] } : item));
    return [...customList, ...activeSamples];
  }, [customList, hiddenSampleIds, editedSamples]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = allHouses.filter((item) => {
      if (typeFilter !== 'all' && item.houseType !== typeFilter) return false;
      if (areaFilter !== 'সকল এলাকা') {
        const needle = areaFilter.trim().toLowerCase();
        if (!`${item.area} ${item.address}`.toLowerCase().includes(needle)) return false;
      }
      if (maxRent > 0 && item.monthlyRent > maxRent) return false;
      if (minBeds > 0 && item.bedrooms < minBeds) return false;
      if (!q) return true;
      const hay = [
        item.title,
        item.area,
        item.address,
        item.nearbyLandmark,
        HOUSE_TYPE_LABELS[item.houseType],
        item.description,
        item.utilities || '',
        item.phone,
        ...item.facilities,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
    if (sortBy === 'rent_asc') {
      return [...list].sort((a, b) => a.monthlyRent - b.monthlyRent);
    }
    if (sortBy === 'rent_desc') {
      return [...list].sort((a, b) => b.monthlyRent - a.monthlyRent);
    }
    return list;
  }, [allHouses, query, typeFilter, areaFilter, maxRent, minBeds, sortBy]);

  function openNewHouse() {
    setEditingTarget(null);
    setTitle('');
    setHouseType('family');
    setArea('উপশহর');
    setAddress('');
    setLandmark('');
    setMonthlyRent('10000');
    setServiceCharge('500');
    setAdvanceMonths('2');
    setBedrooms('2');
    setBathrooms('2');
    setFloor('৩য় তলা');
    setSizeSqft('950');
    setAvailableFrom('চলতি মাস থেকে');
    setUtilities('আলাদা বিদ্যুৎ মিটার');
    setFacilitiesText('টাইলস ফ্লোর, সিসিটিভি, গ্যারেজ, ২৪ ঘণ্টা পানি');
    setPhone('');
    setDescription('');
    setShowAdd(true);
  }

  function openEditHouse(item: HouseListing) {
    setEditingTarget(item);
    setTitle(item.title);
    setHouseType(item.houseType);
    setArea(item.area);
    setAddress(item.address);
    setLandmark(item.nearbyLandmark || '');
    setMonthlyRent(String(item.monthlyRent || 10000));
    setServiceCharge(String(item.serviceCharge ?? 0));
    setAdvanceMonths(String(item.advanceMonths ?? 1));
    setBedrooms(String(item.bedrooms || 2));
    setBathrooms(String(item.bathrooms || 1));
    setFloor(item.floor || '');
    setSizeSqft(item.sizeSqft ? String(item.sizeSqft) : '');
    setAvailableFrom(item.availableFrom || '');
    setUtilities(item.utilities || '');
    setFacilitiesText((item.facilities || []).join(', '));
    setPhone(item.phone || '');
    setDescription(item.description || '');
    setSelected(null);
    setShowAdd(true);
  }

  async function handleDeleteHouse(item: HouseListing) {
    if (item.isCustom) {
      const next = customList.filter((h) => h.id !== item.id);
      setCustomList(next);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      if (selected?.id === item.id) setSelected(null);
      onNotify('বাসা ভাড়ার তথ্য মুছে ফেলা হয়েছে।');
      return;
    }
    if (!isAdmin || !onHideSample) return;
    await onHideSample(item.id);
    if (selected?.id === item.id) setSelected(null);
  }

  async function handlePromoteSampleHouse(item: HouseListing) {
    if (!isAdmin || item.isCustom) return;
    const promoted: HouseListing = {
      ...item,
      id: `genuine-house-${Date.now()}`,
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
    onNotify('নমুনা বাসা ভাড়াটি জেনুইন এন্ট্রি হিসেবে সংরক্ষিত হয়েছে!');
  }

  async function handleSaveHouse(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !address.trim() || !phone.trim()) {
      onNotify('শিরোনাম, ঠিকানা ও মোবাইল নম্বর অবশ্যই দিন।');
      return;
    }
    const patch: Omit<HouseListing, 'id'> = {
      title: title.trim(),
      houseType,
      area,
      address: address.trim(),
      nearbyLandmark: landmark.trim() || `${area} সংলগ্ন`,
      monthlyRent: Math.max(1000, Number(monthlyRent) || 8000),
      serviceCharge: Math.max(0, Number(serviceCharge) || 0),
      advanceMonths: Math.max(0, Math.min(12, Number(advanceMonths) || 1)),
      bedrooms: Math.max(1, Math.min(10, Number(bedrooms) || 2)),
      bathrooms: Math.max(1, Math.min(8, Number(bathrooms) || 1)),
      floor: floor.trim() || '২য় তলা',
      sizeSqft: Number(sizeSqft) || undefined,
      availableFrom: availableFrom.trim() || 'চলতি মাস থেকে',
      utilities: utilities.trim() || 'আলাদা বিদ্যুৎ মিটার',
      facilities: facilitiesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      phone: phone.trim(),
      whatsapp: phone.trim(),
      description:
        description.trim() || 'রাজশাহী শহরের আবাসিক ও যাতায়াত-বান্ধব এলাকায় ভাড়ার উপযোগী বাসা।',
    };

    if (editingTarget) {
      if (editingTarget.isCustom) {
        const next = customList.map((h) =>
          h.id === editingTarget.id ? { ...h, ...patch, isCustom: true } : h
        );
        setCustomList(next);
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        onNotify('বাসা ভাড়ার তথ্য আপডেট হয়েছে!');
      } else if (isAdmin && onEditSample) {
        await onEditSample(editingTarget.id, patch);
      }
      setEditingTarget(null);
    } else {
      const item: HouseListing = {
        id: `custom-house-${Date.now()}`,
        ...patch,
        isCustom: true,
      };
      const next = [item, ...customList];
      setCustomList(next);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      onNotify('নতুন বাসা ভাড়ার বিজ্ঞাপন সফলভাবে যুক্ত হয়েছে!');
    }

    setShowAdd(false);
  }

  return (
    <div className="space-y-6">
      {/* Architectural Slate & Warm Gold Header Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#1E293B] via-[#334155] to-[#0F172A] text-white p-6 md:p-8 shadow-lg border border-amber-400/30">
        <div className="max-w-3xl space-y-2.5">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/18 border border-amber-300/35 text-xs font-bold text-amber-200">
            <Building className="w-3.5 h-3.5" />
            রাজশাহী বাসা ভাড়া ও ফ্ল্যাট ডিরেক্টরি
          </span>
          <h1 className="font-display text-2xl md:text-3xl font-bold leading-snug">
            ফ্যামিলি ফ্ল্যাট, ব্যাচেলর বাসা, সাবলেট ও অফিস স্পেস
          </h1>
          <p className="text-xs sm:text-sm text-slate-200/90 leading-relaxed">
            পদ্মা আবাসিক, উপশহর, লক্ষ্মীপুর, সাহেব বাজার, কাজলা ও তালাইমারীসহ রাজশাহীর বর্তমান বাজারদর অনুযায়ী {toBengaliDigits(allHouses.length)}টি বাসা ভাড়ার নমুনা তথ্য। সরাসরি নতুন To-Let বিজ্ঞাপনও যোগ করতে পারবেন।
          </p>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={openNewHouse}
            className="btn-cta-hover min-h-[42px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 shadow-sm"
          >
            <Plus className="w-4 h-4" />
            নতুন বাসা / To-Let যুক্ত করুন
          </button>
          <a
            href="https://bikroy.com/en/ads/rajshahi/property"
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[42px] px-3.5 rounded-xl bg-white/12 hover:bg-white/20 border border-white/25 text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <ExternalLink className="w-3.5 h-3.5 text-amber-300" />
            Bikroy লাইভ To-Let
          </a>
          <a
            href="https://www.thetolet.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[42px] px-3.5 rounded-xl bg-white/12 hover:bg-white/20 border border-white/25 text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <ExternalLink className="w-3.5 h-3.5 text-amber-300" />
            TheToLet পোর্টাল
          </a>
          <a
            href="https://www.facebook.com/search/groups/?q=Rajshahi%20To-Let"
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[42px] px-3.5 rounded-xl bg-white/12 hover:bg-white/20 border border-white/25 text-white text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <ExternalLink className="w-3.5 h-3.5 text-amber-300" />
            FB To-Let গ্রুপ
          </a>
        </div>
      </section>

      {/* Search & Filters */}
      <section className="rounded-2xl bg-white dark:bg-[#131820] border border-slate-200 dark:border-slate-700/70 p-4 space-y-3 shadow-xs">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
          <div className="relative md:col-span-5">
            <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="এলাকা, ফ্ল্যাটের ধরন, লিফট, গ্যারেজ বা ঠিকানা লিখুন..."
              className="w-full min-h-[42px] pl-10 pr-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1218] text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/50"
            />
          </div>
          <AreaSelect
            value={areaFilter}
            onChange={setAreaFilter}
            areas={areas}
            includeAllOption
            commitOnButton
            ariaLabel="এলাকা নির্বাচন করুন"
            wrapperClassName="md:col-span-2"
            className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1218] text-sm"
            inputClassName="w-full min-w-0 min-h-[42px] px-3 rounded-xl border border-amber-500 bg-white dark:bg-[#0D1218] text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/50"
            placeholder="যেকোনো এলাকা লিখুন..."
          />
          <select
            value={maxRent}
            onChange={(e) => setMaxRent(Number(e.target.value))}
            className="md:col-span-2 min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1218] text-sm"
          >
            <option value={0}>যেকোনো ভাড়া</option>
            <option value={5000}>৳৫,০০০ এর নিচে</option>
            <option value={10000}>৳১০,০০০ এর নিচে</option>
            <option value={15000}>৳১৫,০০০ এর নিচে</option>
            <option value={20000}>৳২০,০০০ এর নিচে</option>
          </select>
          <select
            value={minBeds}
            onChange={(e) => setMinBeds(Number(e.target.value))}
            className="md:col-span-1.5 min-h-[42px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1218] text-sm"
          >
            <option value={0}>বেড: সব</option>
            <option value={1}>১+ বেড</option>
            <option value={2}>২+ বেড</option>
            <option value={3}>৩+ বেড</option>
          </select>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'default' | 'rent_asc' | 'rent_desc')}
            className="md:col-span-1.5 min-h-[42px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1218] text-sm"
          >
            <option value="default">সাজান: স্বাভাবিক</option>
            <option value="rent_asc">কম ভাড়া আগে</option>
            <option value="rent_desc">বেশি ভাড়া আগে</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            {(['all', 'family', 'bachelor', 'sublet', 'student_flat', 'office'] as const).map(
              (t) => {
                const active = typeFilter === t;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTypeFilter(t)}
                    className={`min-h-[34px] px-3.5 rounded-xl text-xs font-bold border transition-all ${
                      active
                        ? 'bg-gradient-to-r from-slate-800 to-slate-700 border-slate-800 text-amber-300 shadow-xs'
                        : 'bg-white dark:bg-[#0D1218] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-amber-500'
                    }`}
                  >
                    {t === 'all' ? 'সব ধরন' : HOUSE_TYPE_LABELS[t]}
                  </button>
                );
              }
            )}
          </div>
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
            পাওয়া গেছে: {toBengaliDigits(filtered.length)}টি
          </span>
        </div>
      </section>

      {/* Cards Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#131820] border border-slate-200 dark:border-slate-700 p-10 text-center space-y-2">
          <p className="font-bold text-slate-800 dark:text-slate-100">
            এই ফিল্টারে কোনো বাসা পাওয়া যায়নি
          </p>
          <p className="text-xs text-slate-500">
            ফিল্টার পরিবর্তন করে আবার চেষ্টা করুন অথবা নতুন বাসা ভাড়ার তথ্য যুক্ত করুন।
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((item) => (
            <article
              key={item.id}
              className="group rounded-2xl bg-white dark:bg-[#131820] border border-slate-200 dark:border-slate-700/80 hover:border-amber-500 p-4 flex flex-col gap-3 shadow-xs hover:shadow-md transition-all"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`px-2.5 py-0.5 rounded-lg text-[11px] font-bold ${
                      HOUSE_TYPE_BADGE[item.houseType]
                    }`}
                  >
                    {HOUSE_TYPE_LABELS[item.houseType]}
                  </span>
                  {item.isFeatured && (
                    <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-lg bg-amber-100 text-amber-900 text-[10px] font-bold">
                      <Sparkles className="w-2.5 h-2.5" />
                      সেরা পছন্দ
                    </span>
                  )}
                  {item.isCustom && (
                    <span className="px-2 py-0.5 rounded-lg bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                      আপনার যুক্ত করা
                    </span>
                  )}
                </div>
                <span className="text-[11px] font-bold text-slate-600 dark:text-amber-300 shrink-0">
                  {item.area}
                </span>
              </div>

              <div>
                <h3 className="font-bold text-base leading-snug text-slate-900 dark:text-white group-hover:text-amber-700 dark:group-hover:text-amber-300 transition-colors">
                  {item.title}
                </h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 flex items-start gap-1">
                  <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600" />
                  <span>{item.nearbyLandmark}</span>
                </p>
              </div>

              {/* Rent & Quick Spec Box */}
              <div className="rounded-xl bg-slate-50 dark:bg-[#0D1218] border border-slate-200/80 dark:border-slate-700/60 p-3 space-y-2">
                <div className="flex items-baseline justify-between gap-2">
                  <div>
                    <p className="text-[10px] text-slate-500 font-medium">মাসিক ভাড়া</p>
                    <p className="text-lg font-extrabold text-slate-900 dark:text-amber-300 tabular-nums">
                      {formatTaka(item.monthlyRent)}
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        {' '}
                        / মাস
                      </span>
                    </p>
                  </div>
                  <div className="text-right text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {item.serviceCharge && item.serviceCharge > 0 ? (
                      <p>সার্ভিস চার্জ: {formatTaka(item.serviceCharge)}</p>
                    ) : (
                      <p>সার্ভিস চার্জ নেই</p>
                    )}
                    {item.availableFrom && (
                      <p className="font-semibold text-emerald-700 dark:text-emerald-300">
                        {item.availableFrom}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1.5 border-t border-slate-200/70 dark:border-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <BedDouble className="w-3.5 h-3.5 text-amber-600" />
                    {toBengaliDigits(item.bedrooms)} বেড
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Bath className="w-3.5 h-3.5 text-sky-600" />
                    {toBengaliDigits(item.bathrooms)} বাথ
                  </span>
                  {item.floor && (
                    <span className="inline-flex items-center gap-1">
                      <Layers className="w-3.5 h-3.5 text-slate-500" />
                      {item.floor}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {item.facilities.slice(0, 4).map((f) => (
                  <span
                    key={f}
                    className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 text-[10px] font-medium"
                  >
                    {f}
                  </span>
                ))}
                {item.facilities.length > 4 && (
                  <span className="px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 text-[10px] font-semibold">
                    +{toBengaliDigits(item.facilities.length - 4)}
                  </span>
                )}
              </div>

              <div className="mt-auto pt-2 flex items-center gap-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setSelected(item)}
                  className="flex-1 min-h-[38px] px-3 rounded-xl bg-gradient-to-r from-slate-800 to-slate-700 hover:from-slate-900 hover:to-slate-800 text-amber-300 text-xs font-bold shadow-xs"
                >
                  বিস্তারিত দেখুন
                </button>
                <a
                  href={buildMapsUrl(item.title, item.area, item.mapUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold inline-flex items-center gap-1"
                >
                  <MapPin className="w-3.5 h-3.5 text-amber-600" />
                  ম্যাপ
                </a>
                {(isAdmin || item.isCustom) && (
                  <>
                    <button
                      type="button"
                      onClick={() => openEditHouse(item)}
                      title="এডিট করুন"
                      className="min-h-[38px] px-2.5 rounded-xl border border-amber-300 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/30"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteHouse(item)}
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

      {/* Detail Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/60 backdrop-blur-sm md:p-6"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelected(null)}
        >
          <div
            className="animate-sheet-up w-full md:max-w-lg max-h-[88vh] overflow-y-auto rounded-t-3xl md:rounded-3xl bg-white dark:bg-[#131820] border border-slate-200 dark:border-slate-700 p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex items-start gap-2.5 min-w-0">
                <ModalBackButton onClick={() => setSelected(null)} />
                <div className="min-w-0">
                  <span
                    className={`inline-flex px-2.5 py-0.5 rounded-lg text-xs font-bold ${
                      HOUSE_TYPE_BADGE[selected.houseType]
                    }`}
                  >
                    {HOUSE_TYPE_LABELS[selected.houseType]} · {selected.area}
                  </span>
                  <h2 className="mt-1.5 text-lg font-bold leading-snug">{selected.title}</h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="বন্ধ করুন"
                className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-2xl bg-slate-50 dark:bg-[#0D1218] border border-slate-200/80 dark:border-slate-700/60 p-3.5 space-y-2 text-xs">
              <p>
                <strong>ঠিকানা:</strong> {selected.address}
              </p>
              <p>
                <strong>নিকটবর্তী স্থান:</strong> {selected.nearbyLandmark}
              </p>
              <div className="grid grid-cols-2 gap-2 pt-1 tabular-nums">
                <p>
                  <strong>মাসিক ভাড়া:</strong> {formatTaka(selected.monthlyRent)}
                </p>
                <p>
                  <strong>সার্ভিস চার্জ:</strong>{' '}
                  {selected.serviceCharge ? formatTaka(selected.serviceCharge) : 'নেই'}
                </p>
                <p>
                  <strong>বেড / বাথ:</strong> {toBengaliDigits(selected.bedrooms)} /{' '}
                  {toBengaliDigits(selected.bathrooms)}
                </p>
                <p>
                  <strong>ফ্লোর:</strong> {selected.floor || 'তথ্য নেই'}
                </p>
                {selected.sizeSqft && (
                  <p>
                    <strong>আয়তন:</strong> {toBengaliDigits(selected.sizeSqft)} বর্গফুট
                  </p>
                )}
                {selected.advanceMonths !== undefined && (
                  <p>
                    <strong>অগ্রিম (Advance):</strong> {toBengaliDigits(selected.advanceMonths)} মাস
                  </p>
                )}
              </div>
              {selected.utilities && (
                <p>
                  <strong>ইউটিলিটি / বিল:</strong> {selected.utilities}
                </p>
              )}
              {selected.availableFrom && (
                <p className="text-emerald-700 dark:text-emerald-300 font-semibold">
                  <strong>ফাঁকা হবে:</strong> {selected.availableFrom}
                </p>
              )}
            </div>

            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {selected.description}
            </p>

            <div className="space-y-1.5">
              <p className="text-xs font-bold">সুবিধাসমূহ:</p>
              <div className="flex flex-wrap gap-1.5">
                {selected.facilities.map((f) => (
                  <span
                    key={f}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-[11px] font-medium"
                  >
                    <CheckCircle2 className="w-3 h-3 text-amber-600" />
                    {f}
                  </span>
                ))}
              </div>
            </div>

            {selected.sourceLabel && (
              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800 pt-2">
                <span>তথ্যসূত্র: {selected.sourceLabel}</span>
                {selected.sourceUrl && (
                  <a
                    href={selected.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-amber-700 dark:text-amber-300 inline-flex items-center gap-1 hover:underline"
                  >
                    লাইভ দেখুন
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            )}

            <div className="grid grid-cols-3 gap-2 pt-1">
              <a
                href={`tel:${selected.phone.replace(/[^\d+]/g, '')}`}
                className="min-h-[42px] px-3 rounded-xl bg-slate-800 hover:bg-slate-900 text-amber-300 text-xs font-bold inline-flex items-center justify-center gap-1.5"
              >
                <Phone className="w-3.5 h-3.5" />
                কল করুন
              </a>
              <a
                href={buildWhatsAppUrl(
                  selected.whatsapp || selected.phone,
                  `আসসালামু আলাইকুম, "${selected.title}" বাসা ভাড়া সম্পর্কে বিস্তারিত জানতে চাই।`
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[42px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                WhatsApp
              </a>
              <a
                href={buildMapsUrl(selected.title, selected.area, selected.mapUrl)}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold inline-flex items-center justify-center gap-1.5"
              >
                <MapPin className="w-3.5 h-3.5 text-amber-600" />
                ম্যাপ
              </a>
            </div>
            {isAdmin && (
              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => openEditHouse(selected)}
                  className="min-h-[36px] px-3 rounded-lg border border-amber-600 text-amber-800 dark:text-amber-300 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-amber-50 dark:hover:bg-amber-950/40"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  এডিট করুন
                </button>
                {!selected.isCustom && (
                  <button
                    type="button"
                    onClick={() => void handlePromoteSampleHouse(selected)}
                    className="min-h-[36px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    জেনুইন করুন
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleDeleteHouse(selected)}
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

      {/* Add / Edit House Modal */}
      {showAdd && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/60 backdrop-blur-sm p-0 md:p-6 overflow-hidden"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => void handleSaveHouse(e)}
            onClick={(e) => e.stopPropagation()}
            className="animate-sheet-up w-full max-w-full min-w-0 md:max-w-lg max-h-[90dvh] overflow-y-auto overflow-x-hidden rounded-t-3xl md:rounded-3xl bg-white dark:bg-[#131820] border border-slate-200 dark:border-slate-700 p-5 sm:p-6 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <ModalBackButton
                  onClick={() => {
                    setShowAdd(false);
                    setEditingTarget(null);
                  }}
                />
                <h2 className="text-base sm:text-lg font-bold truncate">
                  {editingTarget ? 'বাসা ভাড়ার তথ্য এডিট করুন' : 'নতুন বাসা / To-Let যুক্ত করুন'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowAdd(false);
                  setEditingTarget(null);
                }}
                aria-label="বন্ধ করুন"
                className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              <div>
                <label className="block font-semibold mb-1">শিরোনাম *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="যেমন: উপশহরে ২ বেডরুম ফ্যামিলি ফ্ল্যাট"
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1218]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold mb-1">বাসার ধরন</label>
                  <select
                    value={houseType}
                    onChange={(e) => setHouseType(e.target.value as HouseType)}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1218]"
                  >
                    {(Object.keys(HOUSE_TYPE_LABELS) as HouseType[]).map((k) => (
                      <option key={k} value={k}>
                        {HOUSE_TYPE_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">এলাকা</label>
                  <AreaSelect
                    value={area}
                    onChange={setArea}
                    areas={areas}
                    ariaLabel="এলাকা নির্বাচন করুন"
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1218]"
                    inputClassName="w-full min-w-0 min-h-[40px] px-3 rounded-xl border border-amber-500 bg-white dark:bg-[#0D1218] text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                    placeholder="নতুন এলাকার নাম লিখুন..."
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">পূর্ণ ঠিকানা *</label>
                <input
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="বাসা/রোড নম্বর ও এলাকার নাম"
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1218]"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">নিকটবর্তী ল্যান্ডমার্ক</label>
                <input
                  type="text"
                  value={landmark}
                  onChange={(e) => setLandmark(e.target.value)}
                  placeholder="যেমন: বাজার/কলেজ/রুয়েট থেকে ৩ মিনিট"
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1218]"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-semibold mb-1">মাসিক ভাড়া (৳)</label>
                  <input
                    type="number"
                    min={1000}
                    value={monthlyRent}
                    onChange={(e) => setMonthlyRent(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1218]"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">সার্ভিস চার্জ</label>
                  <input
                    type="number"
                    min={0}
                    value={serviceCharge}
                    onChange={(e) => setServiceCharge(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1218]"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">অগ্রিম (মাস)</label>
                  <input
                    type="number"
                    min={0}
                    max={12}
                    value={advanceMonths}
                    onChange={(e) => setAdvanceMonths(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1218]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2">
                <div>
                  <label className="block font-semibold mb-1">বেড</label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={bedrooms}
                    onChange={(e) => setBedrooms(e.target.value)}
                    className="w-full min-h-[40px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1218]"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">বাথ</label>
                  <input
                    type="number"
                    min={1}
                    max={8}
                    value={bathrooms}
                    onChange={(e) => setBathrooms(e.target.value)}
                    className="w-full min-h-[40px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1218]"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block font-semibold mb-1">ফ্লোর ও সাইজ</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      type="text"
                      value={floor}
                      onChange={(e) => setFloor(e.target.value)}
                      placeholder="৩য় তলা"
                      className="w-full min-h-[40px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1218]"
                    />
                    <input
                      type="number"
                      value={sizeSqft}
                      onChange={(e) => setSizeSqft(e.target.value)}
                      placeholder="sq ft"
                      className="w-full min-h-[40px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1218]"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold mb-1">মোবাইল / WhatsApp *</label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="01XXXXXXXXX"
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1218]"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">ফাঁকা হবে</label>
                  <input
                    type="text"
                    value={availableFrom}
                    onChange={(e) => setAvailableFrom(e.target.value)}
                    placeholder="চলতি মাস / ১ তারিখ থেকে"
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1218]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">সুবিধাসমূহ (কমা দিয়ে লিখুন)</label>
                <input
                  type="text"
                  value={facilitiesText}
                  onChange={(e) => setFacilitiesText(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1218]"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">ইউটিলিটি / বিল</label>
                <input
                  type="text"
                  value={utilities}
                  onChange={(e) => setUtilities(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1218]"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1">সংক্ষিপ্ত বিবরণ</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1218]"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full min-h-[44px] rounded-xl bg-slate-800 hover:bg-slate-900 text-amber-300 text-sm font-bold"
            >
              {editingTarget ? 'পরিবর্তন সংরক্ষণ করুন' : 'বাসা ভাড়া তালিকাভুক্ত করুন'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
