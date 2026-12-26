import { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Calculator,
  CalendarDays,
  Check,
  CheckSquare,
  Copy,
  MapPin,
  Phone,
  Plus,
  RotateCcw,
  Share2,
  ShieldAlert,
  Square,
  Trash2,
} from 'lucide-react';
import {
  ACADEMIC_CALENDAR_EVENTS,
  BUDGET_AREA_OPTIONS,
  DEFAULT_PARENT_CHECKLIST,
  EMERGENCY_CONTACTS,
  FOOD_PLAN_OPTIONS,
  HOUSING_OPTIONS,
  RAJSHAHI_LOCATIONS,
  RAJSHAHI_ROUTES,
  type EmergencyCategory,
  type HousingTypeId,
  type ParentChecklistItem,
} from '../data/smartHubData';
import { toBengaliDigits } from '../types';

export type LifeToolKey = 'budget' | 'emergency' | 'routes' | 'parents';

interface SmartHubLifeToolsProps {
  activeSubTool?: LifeToolKey | 'all';
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const PARENT_CHECK_KEY = 'reh_parent_checked_v1';
const PARENT_CUSTOM_KEY = 'reh_parent_custom_v1';

function loadStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function saveStorage(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage errors
  }
}

export function SmartHubLifeTools({ activeSubTool = 'all', onNotify }: SmartHubLifeToolsProps) {
  /* -------------------- 5. Budget Calculator -------------------- */
  const [selectedArea, setSelectedArea] = useState(BUDGET_AREA_OPTIONS[0].name);
  const [housingType, setHousingType] = useState<HousingTypeId>('mess_shared');
  const [foodPlan, setFoodPlan] = useState<'budget' | 'standard' | 'comfort'>('standard');
  const [tuitionCost, setTuitionCost] = useState<number>(2000);
  const [transportCost, setTransportCost] = useState<number>(700);
  const [miscCost, setMiscCost] = useState<number>(800);

  const budgetCalc = useMemo(() => {
    const areaObj = BUDGET_AREA_OPTIONS.find((a) => a.name === selectedArea) || BUDGET_AREA_OPTIONS[0];
    const houseObj = HOUSING_OPTIONS.find((h) => h.id === housingType) || HOUSING_OPTIONS[0];
    const foodObj = FOOD_PLAN_OPTIONS.find((f) => f.id === foodPlan) || FOOD_PLAN_OPTIONS[1];

    const rent = Math.round((houseObj.baseRent * areaObj.multiplier) / 50) * 50;
    const utility = houseObj.utility;
    const food = foodObj.monthlyCost;
    const total = rent + utility + food + tuitionCost + transportCost + miscCost;
    return { areaObj, houseObj, foodObj, rent, utility, food, total };
  }, [selectedArea, housingType, foodPlan, tuitionCost, transportCost, miscCost]);

  async function copyBudgetSummary() {
    const lines = [
      `রাজশাহী শিক্ষার্থী বাজেট অনুমান (${selectedArea})`,
      `• আবাসন (${budgetCalc.houseObj.label}): ৳${toBengaliDigits(budgetCalc.rent)}`,
      `• ইউটিলিটি ও ইন্টারনেট: ৳${toBengaliDigits(budgetCalc.utility)}`,
      `• খাবার (${budgetCalc.foodObj.label}): ৳${toBengaliDigits(budgetCalc.food)}`,
      `• কোচিং / প্রাইভেট: ৳${toBengaliDigits(tuitionCost)}`,
      `• যাতায়াত: ৳${toBengaliDigits(transportCost)}`,
      `• বই ও অন্যান্য: ৳${toBengaliDigits(miscCost)}`,
      `মোট আনুমানিক মাসিক খরচ: ৳${toBengaliDigits(budgetCalc.total)}`,
      '— Rajshahi Edu Hub',
    ].join('\n');
    try {
      await navigator.clipboard.writeText(lines);
      onNotify('বাজেট হিসাব কপি হয়েছে—সহজেই অভিভাবক বা বন্ধুকে পাঠান।', 'success');
    } catch {
      onNotify('কপি করা যায়নি, অনুগ্রহ করে আবার চেষ্টা করুন।', 'error');
    }
  }

  /* -------------------- 6. Emergency Pocket Guide -------------------- */
  const [emCat, setEmCat] = useState<EmergencyCategory>('all');
  const [copiedPhone, setCopiedPhone] = useState<string>('');

  const filteredContacts = useMemo(
    () => (emCat === 'all' ? EMERGENCY_CONTACTS : EMERGENCY_CONTACTS.filter((c) => c.category === emCat)),
    [emCat]
  );

  async function copyPhone(phone: string) {
    try {
      await navigator.clipboard.writeText(phone);
      setCopiedPhone(phone);
      onNotify(`নম্বর কপি হয়েছে: ${phone}`, 'success');
      window.setTimeout(() => setCopiedPhone(''), 1800);
    } catch {
      onNotify('নম্বর কপি করা যায়নি।', 'error');
    }
  }

  /* -------------------- 7. Route & Fare Finder -------------------- */
  const [fromLoc, setFromLoc] = useState<string>('');
  const [toLoc, setToLoc] = useState<string>('');

  const matchedRoutes = useMemo(() => {
    const f = fromLoc.trim();
    const t = toLoc.trim();
    return RAJSHAHI_ROUTES.filter((r) => {
      if (!f && !t) return true;
      const forward = (!f || r.from === f) && (!t || r.to === t);
      const reverse = (!f || r.to === f) && (!t || r.from === t);
      return forward || reverse;
    });
  }, [fromLoc, toLoc]);

  /* -------------------- 8. Parent Checklist & Calendar -------------------- */
  const [checkedIds, setCheckedIds] = useState<string[]>(() =>
    loadStorage<string[]>(PARENT_CHECK_KEY, [])
  );
  const [customItems, setCustomItems] = useState<ParentChecklistItem[]>(() =>
    loadStorage<ParentChecklistItem[]>(PARENT_CUSTOM_KEY, [])
  );
  const [newCheckText, setNewCheckText] = useState('');
  const [calFilter, setCalFilter] = useState<'all' | 'holiday' | 'exam' | 'scholarship'>('all');

  const allChecklist = useMemo(() => [...customItems, ...DEFAULT_PARENT_CHECKLIST], [customItems]);
  const doneCount = allChecklist.filter((item) => checkedIds.includes(item.id)).length;

  function toggleCheck(id: string) {
    setCheckedIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      saveStorage(PARENT_CHECK_KEY, next);
      return next;
    });
  }

  function handleAddCheck(e: React.FormEvent) {
    e.preventDefault();
    const text = newCheckText.trim();
    if (!text) return;
    const item: ParentChecklistItem = {
      id: `pc-custom-${Date.now()}`,
      group: 'দৈনন্দিন অভ্যাস',
      text,
    };
    const next = [item, ...customItems].slice(0, 10);
    setCustomItems(next);
    saveStorage(PARENT_CUSTOM_KEY, next);
    setNewCheckText('');
  }

  function removeCustomCheck(id: string) {
    const next = customItems.filter((c) => c.id !== id);
    setCustomItems(next);
    saveStorage(PARENT_CUSTOM_KEY, next);
    setCheckedIds((prev) => {
      const nextChecked = prev.filter((x) => x !== id);
      saveStorage(PARENT_CHECK_KEY, nextChecked);
      return nextChecked;
    });
  }

  const filteredCalendar = useMemo(
    () =>
      calFilter === 'all'
        ? ACADEMIC_CALENDAR_EVENTS
        : ACADEMIC_CALENDAR_EVENTS.filter((e) => e.type === calFilter),
    [calFilter]
  );

  const showBudget = activeSubTool === 'all' || activeSubTool === 'budget';
  const showEmergency = activeSubTool === 'all' || activeSubTool === 'emergency';
  const showRoutes = activeSubTool === 'all' || activeSubTool === 'routes';
  const showParents = activeSubTool === 'all' || activeSubTool === 'parents';

  return (
    <div className="space-y-5">
      {/* 5. Smart Budget Calculator */}
      {showBudget && (
        <section className="rounded-3xl border border-slate-200/90 dark:border-[#1E2E2B] bg-white dark:bg-[#131E1C] p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-9 h-9 rounded-2xl bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 inline-flex items-center justify-center shrink-0">
                <Calculator className="w-4.5 h-4.5" />
              </span>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                  স্মার্ট বাজেট ও খরচ ক্যালকুলেটর
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  রাজশাহীতে শিক্ষার্থীর এলাকা ও লাইফস্টাইল অনুযায়ী মাসিক খরচের আনুমানিক হিসাব
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void copyBudgetSummary()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <Share2 className="w-3.5 h-3.5" />
              হিসাব কপি/শেয়ার
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1.5 block">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    এলাকা নির্বাচন
                  </span>
                  <select
                    value={selectedArea}
                    onChange={(e) => setSelectedArea(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl text-xs sm:text-sm bg-slate-50 dark:bg-[#0E1715] border border-slate-200 dark:border-[#243834] text-slate-900 dark:text-white"
                  >
                    {BUDGET_AREA_OPTIONS.map((a) => (
                      <option key={a.name} value={a.name}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                  <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                    {budgetCalc.areaObj.note}
                  </span>
                </label>

                <label className="space-y-1.5 block">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    থাকার ধরন
                  </span>
                  <select
                    value={housingType}
                    onChange={(e) => setHousingType(e.target.value as HousingTypeId)}
                    className="w-full px-3 py-2.5 rounded-xl text-xs sm:text-sm bg-slate-50 dark:bg-[#0E1715] border border-slate-200 dark:border-[#243834] text-slate-900 dark:text-white"
                  >
                    {HOUSING_OPTIONS.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="space-y-1.5">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-200 block">
                  খাবারের ধরন
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {FOOD_PLAN_OPTIONS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFoodPlan(f.id)}
                      className={`text-left p-3 rounded-xl border transition-all ${
                        foodPlan === f.id
                          ? 'border-sky-600 bg-sky-50 dark:bg-sky-950/45'
                          : 'border-slate-200 dark:border-[#243834] bg-slate-50/70 dark:bg-[#0E1715]'
                      }`}
                    >
                      <p className="text-xs font-bold text-slate-900 dark:text-white">{f.label}</p>
                      <p className="text-[11px] font-semibold text-sky-700 dark:text-sky-300 tabular-nums mt-0.5">
                        ৳{toBengaliDigits(f.monthlyCost)} / মাস
                      </p>
                      <p className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5">{f.desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="space-y-1 block">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200">
                    <span>কোচিং / টিউশন</span>
                    <span className="tabular-nums text-sky-700 dark:text-sky-300">
                      ৳{toBengaliDigits(tuitionCost)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={8000}
                    step={250}
                    value={tuitionCost}
                    onChange={(e) => setTuitionCost(Number(e.target.value))}
                    className="w-full accent-sky-600"
                  />
                </label>

                <label className="space-y-1 block">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200">
                    <span>যাতায়াত</span>
                    <span className="tabular-nums text-sky-700 dark:text-sky-300">
                      ৳{toBengaliDigits(transportCost)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={3000}
                    step={100}
                    value={transportCost}
                    onChange={(e) => setTransportCost(Number(e.target.value))}
                    className="w-full accent-sky-600"
                  />
                </label>

                <label className="space-y-1 block">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200">
                    <span>বই ও অন্যান্য</span>
                    <span className="tabular-nums text-sky-700 dark:text-sky-300">
                      ৳{toBengaliDigits(miscCost)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={4000}
                    step={100}
                    value={miscCost}
                    onChange={(e) => setMiscCost(Number(e.target.value))}
                    className="w-full accent-sky-600"
                  />
                </label>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-2xl bg-slate-50 dark:bg-[#0E1715] border border-slate-200/80 dark:border-[#1E2E2B] p-4 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div>
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    আনুমানিক মাসিক খরচ
                  </p>
                  <p className="text-3xl font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                    ৳{toBengaliDigits(budgetCalc.total)}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    বছরে আনুমানিক ৳{toBengaliDigits(budgetCalc.total * 12)}
                  </p>
                </div>

                {/* Stacked breakdown bar */}
                <div className="w-full h-3 rounded-full overflow-hidden flex bg-slate-200 dark:bg-slate-800">
                  {[
                    { val: budgetCalc.rent + budgetCalc.utility, color: 'bg-sky-600' },
                    { val: budgetCalc.food, color: 'bg-emerald-500' },
                    { val: tuitionCost, color: 'bg-indigo-500' },
                    { val: transportCost + miscCost, color: 'bg-amber-500' },
                  ].map((seg, i) => (
                    <div
                      key={i}
                      className={`${seg.color} h-full transition-all duration-300`}
                      style={{
                        width: `${budgetCalc.total > 0 ? (seg.val / budgetCalc.total) * 100 : 0}%`,
                      }}
                    />
                  ))}
                </div>

                <div className="space-y-2 text-xs">
                  {[
                    { label: 'বাসা ভাড়া', val: budgetCalc.rent, dot: 'bg-sky-600' },
                    { label: 'ইউটিলিটি ও ওয়াইফাই', val: budgetCalc.utility, dot: 'bg-sky-400' },
                    { label: 'খাবার ও ডাইনিং', val: budgetCalc.food, dot: 'bg-emerald-500' },
                    { label: 'কোচিং / প্রাইভেট', val: tuitionCost, dot: 'bg-indigo-500' },
                    { label: 'যাতায়াত', val: transportCost, dot: 'bg-amber-500' },
                    { label: 'বই, প্রিন্ট ও অন্যান্য', val: miscCost, dot: 'bg-amber-400' },
                  ].map((row) => (
                    <div key={row.label} className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-300">
                        <span className={`w-2 h-2 rounded-full ${row.dot}`} />
                        {row.label}
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                        ৳{toBengaliDigits(row.val)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <p className="text-[10.5px] text-slate-500 dark:text-slate-400 leading-relaxed">
                এটি রাজশাহীর প্রচলিত হার অনুযায়ী আনুমানিক হিসাব। রুমমেট সংখ্যা ও বাস্তব চুক্তিভেদে খরচ কম-বেশি হতে পারে।
              </p>
            </div>
          </div>
        </section>
      )}

      {/* 6. One-Tap Emergency Pocket Guide */}
      {showEmergency && (
        <section className="rounded-3xl border border-slate-200/90 dark:border-[#1E2E2B] bg-white dark:bg-[#131E1C] p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-9 h-9 rounded-2xl bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 inline-flex items-center justify-center shrink-0">
                <ShieldAlert className="w-4.5 h-4.5" />
              </span>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                  জরুরি সহায়তা পকেট গাইড
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  এক ট্যাপে জরুরি কল ও রাজশাহীর গুরুত্বপূর্ণ সেবা
                </p>
              </div>
            </div>
            <a
              href="tel:999"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold whitespace-nowrap shrink-0 tabular-nums"
            >
              <Phone className="w-3.5 h-3.5" />
              সরাসরি ৯৯৯
            </a>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {(
              [
                { id: 'all', label: 'সব সেবা' },
                { id: 'national', label: 'জাতীয় হেল্পলাইন' },
                { id: 'hospital', label: 'হাসপাতাল ও ওষুধ' },
                { id: 'police', label: 'পুলিশ ও থানা' },
                { id: 'fire', label: 'ফায়ার সার্ভিস' },
                { id: 'blood', label: 'ব্লাড ব্যাংক' },
              ] as const
            ).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setEmCat(cat.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  emCat === cat.id
                    ? 'bg-rose-700 text-white'
                    : 'bg-slate-100 dark:bg-[#192825] text-slate-600 dark:text-slate-300'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {filteredContacts.map((c) => (
              <article
                key={c.id}
                className="rounded-2xl border border-slate-200/80 dark:border-[#1E2E2B] bg-slate-50/70 dark:bg-[#0E1715] p-3.5 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1">
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                    {c.name}
                  </h4>
                  <p className="text-[11px] font-medium text-teal-700 dark:text-teal-300">
                    {c.hours}
                    {c.area ? ` · ${c.area}` : ''}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {c.note}
                  </p>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <a
                    href={`tel:${c.phone}`}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold tabular-nums whitespace-nowrap"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    {c.phone}
                  </a>
                  <button
                    type="button"
                    onClick={() => void copyPhone(c.phone)}
                    aria-label="নম্বর কপি করুন"
                    className="p-2 rounded-xl border border-slate-200 dark:border-[#243834] bg-white dark:bg-[#131E1C] text-slate-600 dark:text-slate-300 hover:text-teal-700"
                  >
                    {copiedPhone === c.phone ? (
                      <Check className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* 7. Rajshahi Route & Fare Finder */}
      {showRoutes && (
        <section className="rounded-3xl border border-slate-200/90 dark:border-[#1E2E2B] bg-white dark:bg-[#131E1C] p-4 sm:p-5 space-y-4">
          <div className="flex items-center gap-2">
            <span className="w-9 h-9 rounded-2xl bg-teal-100 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 inline-flex items-center justify-center shrink-0">
              <MapPin className="w-4.5 h-4.5" />
            </span>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                রুট ও ভাড়া ফাইন্ডার
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                নতুন শিক্ষার্থীদের জন্য রাজশাহী শহরের আনুমানিক অটো/রিকশা ভাড়া ও সময়
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] gap-2 items-center">
            <select
              value={fromLoc}
              onChange={(e) => setFromLoc(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl text-xs sm:text-sm bg-slate-50 dark:bg-[#0E1715] border border-slate-200 dark:border-[#243834] text-slate-900 dark:text-white"
            >
              <option value="">কোথা থেকে (সব রুট)</option>
              {RAJSHAHI_LOCATIONS.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => {
                setFromLoc(toLoc);
                setToLoc(fromLoc);
              }}
              aria-label="অদলবদল করুন"
              className="justify-self-center p-2.5 rounded-xl border border-slate-200 dark:border-[#243834] bg-slate-50 dark:bg-[#0E1715] text-slate-600 dark:text-slate-300 hover:border-teal-500"
            >
              <ArrowLeftRight className="w-4 h-4" />
            </button>

            <select
              value={toLoc}
              onChange={(e) => setToLoc(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl text-xs sm:text-sm bg-slate-50 dark:bg-[#0E1715] border border-slate-200 dark:border-[#243834] text-slate-900 dark:text-white"
            >
              <option value="">কোথায় যাবেন (সব গন্তব্য)</option>
              {RAJSHAHI_LOCATIONS.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {[
              ['রেলস্টেশন', 'বিনোদপুর (রাবি)'],
              ['বিনোদপুর (রাবি)', 'লক্ষ্মীপুর (মেডিকেল)'],
              ['সাহেববাজার', 'নওদাপাড়া'],
              ['কাজলা', 'সিএন্ডবি মোড়'],
              ['ভদ্রা মোড়', 'লক্ষ্মীপুর (মেডিকেল)'],
            ].map(([a, b]) => (
              <button
                key={`${a}-${b}`}
                type="button"
                onClick={() => {
                  setFromLoc(a);
                  setToLoc(b);
                }}
                className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-100 dark:bg-[#192825] text-slate-700 dark:text-slate-200 hover:bg-teal-50 dark:hover:bg-teal-950/50 whitespace-nowrap shrink-0"
              >
                {a} ↔ {b}
              </button>
            ))}
            {(fromLoc || toLoc) && (
              <button
                type="button"
                onClick={() => {
                  setFromLoc('');
                  setToLoc('');
                }}
                className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:underline whitespace-nowrap shrink-0"
              >
                ফিল্টার মুছুন
              </button>
            )}
          </div>

          {matchedRoutes.length === 0 ? (
            <div className="rounded-2xl bg-slate-50 dark:bg-[#0E1715] border border-dashed border-slate-200 dark:border-[#243834] p-5 text-center space-y-1">
              <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                এই দুটি স্থানের সরাসরি রুট তালিকায় পাওয়া যায়নি
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                সাহেববাজার, রেলগেট বা ভদ্রা মোড় হয়ে যাওয়ার সাধারণ ভাড়া ১৫–৩৫ টাকা। অন্য যেকোনো একটি স্থান বাছাই করে দেখুন।
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {matchedRoutes.map((r) => (
                <div
                  key={r.id}
                  className="rounded-2xl border border-slate-200/80 dark:border-[#1E2E2B] bg-slate-50/70 dark:bg-[#0E1715] p-3.5 space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                      {r.from} ↔ {r.to}
                    </p>
                    <span className="text-xs font-bold text-teal-700 dark:text-teal-300 tabular-nums whitespace-nowrap shrink-0">
                      ৳{toBengaliDigits(r.fareMin)}–{toBengaliDigits(r.fareMax)}
                    </span>
                  </div>
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {r.mode} · {r.minutes} · {r.distanceKm}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300">{r.tip}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 8. Parent Pocket Checklist & Academic Holiday Calendar */}
      {showParents && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <section className="rounded-3xl border border-slate-200/90 dark:border-[#1E2E2B] bg-white dark:bg-[#131E1C] p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-9 h-9 rounded-2xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 inline-flex items-center justify-center shrink-0">
                  <CheckSquare className="w-4.5 h-4.5" />
                </span>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                    অভিভাবক পকেট চেকলিস্ট
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    সম্পন্ন: {toBengaliDigits(doneCount)} / {toBengaliDigits(allChecklist.length)}
                  </p>
                </div>
              </div>
              {doneCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setCheckedIds([]);
                    saveStorage(PARENT_CHECK_KEY, []);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  রিসেট
                </button>
              )}
            </div>

            <form onSubmit={handleAddCheck} className="flex gap-2">
              <input
                type="text"
                value={newCheckText}
                onChange={(e) => setNewCheckText(e.target.value)}
                placeholder="সন্তানের জন্য নিজের চেক পয়েন্ট লিখুন..."
                maxLength={100}
                className="flex-1 px-3 py-2 rounded-xl text-xs bg-slate-50 dark:bg-[#0E1715] border border-slate-200 dark:border-[#243834] text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                যোগ
              </button>
            </form>

            <div className="space-y-1.5 max-h-[340px] overflow-y-auto pr-1">
              {allChecklist.map((item) => {
                const checked = checkedIds.includes(item.id);
                const isCustom = item.id.startsWith('pc-custom-');
                return (
                  <div
                    key={item.id}
                    className={`flex items-start justify-between gap-2 rounded-xl border px-3 py-2.5 transition-colors ${
                      checked
                        ? 'border-emerald-300/80 dark:border-emerald-900/50 bg-emerald-50/60 dark:bg-emerald-950/30'
                        : 'border-slate-200/80 dark:border-[#1E2E2B] bg-slate-50/60 dark:bg-[#0E1715]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleCheck(item.id)}
                      className="flex-1 flex items-start gap-2.5 text-left"
                    >
                      {checked ? (
                        <CheckSquare className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                      )}
                      <span className="min-w-0">
                        <span
                          className={`block text-xs sm:text-[13px] leading-snug ${
                            checked
                              ? 'line-through text-slate-500 dark:text-slate-400'
                              : 'font-medium text-slate-800 dark:text-slate-100'
                          }`}
                        >
                          {item.text}
                        </span>
                        <span className="block text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {item.group}
                        </span>
                      </span>
                    </button>
                    {isCustom && (
                      <button
                        type="button"
                        onClick={() => removeCustomCheck(item.id)}
                        aria-label="মুছুন"
                        className="p-1 text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          <section className="rounded-3xl border border-slate-200/90 dark:border-[#1E2E2B] bg-white dark:bg-[#131E1C] p-4 sm:p-5 space-y-4">
            <div className="flex items-center gap-2">
              <span className="w-9 h-9 rounded-2xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 inline-flex items-center justify-center shrink-0">
                <CalendarDays className="w-4.5 h-4.5" />
              </span>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                  স্কুল ছুটি ও শিক্ষা ক্যালেন্ডার
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  গুরুত্বপূর্ণ সরকারি ছুটি, পরীক্ষা ও বৃত্তির সময়সূচি
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {(
                [
                  { id: 'all', label: 'সব' },
                  { id: 'holiday', label: 'ছুটি' },
                  { id: 'exam', label: 'পরীক্ষা' },
                  { id: 'scholarship', label: 'উৎসব ও বৃত্তি' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setCalFilter(t.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 ${
                    calFilter === t.id
                      ? 'bg-amber-600 text-white'
                      : 'bg-slate-100 dark:bg-[#192825] text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
              {filteredCalendar.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-xl border border-slate-200/80 dark:border-[#1E2E2B] bg-slate-50/70 dark:bg-[#0E1715] p-3 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                      {ev.title}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{ev.note}</p>
                  </div>
                  <span className="text-[11px] font-bold text-teal-700 dark:text-teal-300 whitespace-nowrap shrink-0">
                    {ev.dateLabel}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
