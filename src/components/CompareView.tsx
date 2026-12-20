import { ExternalLink, GitCompareArrows, MessageCircle, Phone, Star, X } from 'lucide-react';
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
        <div className="w-14 h-14 mx-auto rounded-2xl bg-teal-50 dark:bg-teal-950/60 flex items-center justify-center text-teal-700 dark:text-teal-300">
          <GitCompareArrows className="w-7 h-7" />
        </div>
        <h2 className="text-xl font-bold">তুলনা করার জন্য প্রতিষ্ঠান নির্বাচন করুন</h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
          ডিরেক্টরি থেকে সর্বোচ্চ ৩টি কোচিং সেন্টার, স্কুল, কলেজ বা মাদ্রাসায় “তুলনা” বাটনে ক্লিক করলে এখানে খরচ, ঘণ্টাভিত্তিক ফি, শিক্ষক ও সুবিধা পাশাপাশি দেখতে পারবেন।
        </p>
        <button
          type="button"
          onClick={onGoToDirectory}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold transition-colors"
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
        <span className="font-bold text-teal-800 dark:text-teal-300 tabular-nums">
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
              className="inline-flex items-center gap-1.5 text-teal-700 dark:text-teal-300 font-semibold tabular-nums hover:underline"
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
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">প্রতিষ্ঠান তুলনা করুন</h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            খরচ, ঘণ্টাভিত্তিক ফি, ব্যাচ সাইজ ও সুযোগ-সুবিধা পাশাপাশি যাচাই করুন ({toBengaliDigits(institutions.length)}/৩)
          </p>
        </div>
        <button
          type="button"
          onClick={onClearAll}
          className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-slate-300 dark:border-[#2B403C] text-xs font-semibold hover:bg-slate-100 dark:hover:bg-[#1C2B28]"
        >
          সব মুছুন
        </button>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-[#223330] bg-white dark:bg-[#131E1C]">
        <table className="w-full min-w-[640px] text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 dark:border-[#223330]">
              <th className="w-36 p-4 text-xs font-semibold text-slate-500 dark:text-slate-400 align-top">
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
                          className="w-11 h-11 rounded-full object-cover border border-slate-200 dark:border-[#2B403C]"
                        />
                        {inst.headTeacherPhoto ? (
                          <img
                            src={inst.headTeacherPhoto}
                            alt={inst.headTeacher}
                            className="w-5 h-5 rounded-full object-cover border-2 border-white dark:border-[#131E1C] absolute -bottom-0.5 -right-0.5"
                          />
                        ) : null}
                      </div>
                      <span className="text-sm font-bold text-slate-900 dark:text-slate-100 group-hover:text-teal-700 dark:group-hover:text-teal-300 transition-colors leading-snug">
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
          <tbody className="divide-y divide-slate-100 dark:divide-[#1F2F2C] text-sm">
            {rows.map((row) => (
              <tr key={row.label} className="hover:bg-slate-50/70 dark:hover:bg-[#172422]/60">
                <td className="p-4 text-xs font-semibold text-slate-500 dark:text-slate-400 align-top">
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
