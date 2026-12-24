import { ArrowLeft, ExternalLink, GitCompareArrows, MessageCircle, Phone, Star, X } from 'lucide-react';
import {
  buildMapsUrl,
  buildWhatsAppUrl,
  CATEGORY_LABELS,
  formatTaka,
  toBengaliDigits,
  type Institution,
  type Review,
} from '../types';
import { getInstitutionImage } from '../data/seedData';

interface Props {
  institutions: Institution[];
  reviewsByInst: Record<string, Review[]>;
  onRemove: (id: string) => void;
  onClearAll: () => void;
  onSelectInstitution: (inst: Institution) => void;
  onGoToDirectory: () => void;
}

export function CompareView({
  institutions,
  reviewsByInst,
  onRemove,
  onClearAll,
  onSelectInstitution,
  onGoToDirectory,
}: Props) {
  if (institutions.length === 0) {
    return (
      <section className="py-16 text-center space-y-4">
        <div className="w-16 h-16 mx-auto rounded-2xl bg-indigo-100 dark:bg-indigo-950/70 flex items-center justify-center text-indigo-700 dark:text-indigo-300 shadow-sm">
          <GitCompareArrows className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-bold text-indigo-950 dark:text-indigo-100">তুলনা করার জন্য প্রতিষ্ঠান নির্বাচন করুন</h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
          ডিরেক্টরি থেকে সর্বোচ্চ ৩টি কোচিং সেন্টার, স্কুল, কলেজ বা মাদ্রাসায় “তুলনা” বাটনে ক্লিক করলে এখানে খরচ, ঘণ্টাভিত্তিক ফি, শিক্ষক ও সুবিধা পাশাপাশি দেখতে পারবেন।
        </p>
        <button
          type="button"
          onClick={onGoToDirectory}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white text-sm font-bold shadow-sm transition-all"
        >
          ডিরেক্টরিতে ফিরে যান
        </button>
      </section>
    );
  }

  const getAvg = (id: string) => {
    const list = reviewsByInst[id] || [];
    if (list.length === 0) return 'নতুন';
    const avg = list.reduce((s, r) => s + r.rating, 0) / list.length;
    return `${toBengaliDigits(avg.toFixed(1))} (${toBengaliDigits(list.length)})`;
  };

  const rows: { label: string; render: (inst: Institution) => React.ReactNode }[] = [
    {
      label: 'ধরন',
      render: (inst) => CATEGORY_LABELS[inst.category],
    },
    {
      label: 'এলাকা',
      render: (inst) => inst.area,
    },
    {
      label: 'কোর্স / মাসিক ফি',
      render: (inst) => (
        <span className="font-extrabold text-indigo-700 dark:text-indigo-300 tabular-nums">
          {formatTaka(inst.courseFee)}
          {inst.feeLabel ? <span className="block font-normal text-xs text-slate-500 dark:text-slate-400">{inst.feeLabel}</span> : null}
        </span>
      ),
    },
    {
      label: 'ঘণ্টাভিত্তিক ফি',
      render: (inst) => (
        <span className="tabular-nums">
          {inst.hourlyFee && inst.hourlyFee > 0 ? `${formatTaka(inst.hourlyFee)} / ঘণ্টা` : inst.hourlyNote || 'উল্লেখ নেই'}
        </span>
      ),
    },
    {
      label: 'পড়াশোনার ধরন',
      render: (inst) => inst.studyType || 'উল্লেখ নেই',
    },
    {
      label: 'শিক্ষক প্রধান',
      render: (inst) => inst.headTeacher,
    },
    {
      label: 'ব্যাচ সাইজ',
      render: (inst) => inst.batchSize || 'উল্লেখ নেই',
    },
    {
      label: 'সময়সূচি',
      render: (inst) => inst.schedule || 'উল্লেখ নেই',
    },
    {
      label: 'রিভিউ ও রেটিং',
      render: (inst) => (
        <span className="inline-flex items-center gap-1 font-semibold tabular-nums text-amber-600 dark:text-amber-400">
          <Star className="w-3.5 h-3.5 fill-current" />
          {getAvg(inst.id)}
        </span>
      ),
    },
    {
      label: 'সুযোগ-সুবিধা',
      render: (inst) =>
        inst.facilities && inst.facilities.length > 0 ? inst.facilities.join(', ') : 'উল্লেখ নেই',
    },
    {
      label: 'মোবাইল ও ম্যাপ',
      render: (inst) => {
        const contactNum = inst.whatsapp || inst.phone;
        const waUrl = contactNum ? buildWhatsAppUrl(contactNum, inst.name) : '';
        return (
          <div className="flex flex-col items-start gap-1.5">
            {waUrl ? (
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-semibold tabular-nums hover:underline"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                WhatsApp: {contactNum}
              </a>
            ) : null}
            <a
              href={`tel:${inst.phone.replace(/\s+/g, '')}`}
              className="inline-flex items-center gap-1.5 text-indigo-700 dark:text-indigo-300 font-semibold tabular-nums hover:underline"
            >
              <Phone className="w-3.5 h-3.5" />
              {inst.phone}
            </a>
            <a
              href={buildMapsUrl(inst.name, inst.area, inst.mapUrl)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300 hover:underline"
            >
              <ExternalLink className="w-3 h-3" />
              গুগল ম্যাপে দেখুন
            </a>
          </div>
        );
      },
    },
  ];

  return (
    <section className="space-y-5">
      <div className="rounded-3xl bg-gradient-to-br from-[#312E81] via-[#4338CA] to-[#6D28D9] text-white p-5 sm:p-6 shadow-md border border-indigo-400/25 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 border border-white/25 text-[11px] font-bold text-indigo-100">
            <GitCompareArrows className="w-3 h-3" />
            পাশাপাশি তুলনা ({toBengaliDigits(institutions.length)}/৩)
          </span>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight">প্রতিষ্ঠান তুলনা করুন</h2>
          <p className="text-xs sm:text-sm text-indigo-100/90">
            খরচ, ঘণ্টাভিত্তিক ফি, ব্যাচ সাইজ ও সুযোগ-সুবিধা সহজে যাচাই করুন
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onGoToDirectory}
            className="min-h-[40px] px-4 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            প্রতিষ্ঠান তালিকায় ফিরুন
          </button>
          <button
            type="button"
            onClick={onClearAll}
            className="min-h-[40px] px-4 py-1.5 rounded-xl bg-white/95 text-indigo-900 hover:bg-white text-xs font-bold shadow-xs"
          >
            সব মুছুন
          </button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-indigo-200/80 dark:border-indigo-900/50 bg-white dark:bg-[#131224] shadow-xs">
        <table className="w-full min-w-[640px] text-left border-collapse">
          <thead>
            <tr className="border-b border-indigo-100 dark:border-indigo-900/50 bg-indigo-50/70 dark:bg-indigo-950/35">
              <th className="w-36 p-4 text-xs font-bold text-indigo-800 dark:text-indigo-300 align-top">
                বৈশিষ্ট্য
              </th>
              {institutions.map((inst) => (
                <th key={inst.id} className="p-4 align-top">
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectInstitution(inst)}
                      className="text-left group flex items-start gap-2.5"
                    >
                      <div className="relative shrink-0">
                        <img
                          src={inst.institutionPhoto || getInstitutionImage(inst.imageKey, inst.category)}
                          alt={inst.name}
                          className="w-11 h-11 rounded-full object-cover border-2 border-indigo-200 dark:border-indigo-800"
                        />
                        {inst.headTeacherPhoto ? (
                          <img
                            src={inst.headTeacherPhoto}
                            alt={inst.headTeacher}
                            className="w-5 h-5 rounded-full object-cover border-2 border-white dark:border-[#131224] absolute -bottom-0.5 -right-0.5"
                          />
                        ) : null}
                      </div>
                      <span className="text-sm font-bold text-slate-900 dark:text-slate-100 group-hover:text-indigo-700 dark:group-hover:text-indigo-300 transition-colors leading-snug">
                        {inst.name}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemove(inst.id)}
                      aria-label={`${inst.name} বাদ দিন`}
                      className="p-1 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-indigo-50 dark:divide-indigo-900/30 text-sm">
            {rows.map((row) => (
              <tr key={row.label} className="hover:bg-indigo-50/40 dark:hover:bg-indigo-950/25">
                <td className="p-4 text-xs font-semibold text-indigo-800/80 dark:text-indigo-300/80 align-top">
                  {row.label}
                </td>
                {institutions.map((inst) => (
                  <td key={inst.id} className="p-4 align-top text-slate-800 dark:text-slate-200">
                    {row.render(inst)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
