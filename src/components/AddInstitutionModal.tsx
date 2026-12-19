import { useState } from 'react';
import { X } from 'lucide-react';
import {
  CATEGORY_LIST,
  RAJSHAHI_AREAS,
  type InstitutionCategory,
} from '../types';

export interface NewInstitutionInput {
  name: string;
  category: InstitutionCategory;
  area: string;
  address: string;
  phone: string;
  mapUrl?: string;
  courseFee?: number;
  feeLabel?: string;
  hourlyFee?: number;
  hourlyNote?: string;
  studyType?: string;
  headTeacher: string;
  batchSize?: string;
  schedule?: string;
  facilities: string[];
  subjects: string[];
  description?: string;
}

interface Props {
  onClose: () => void;
  onSubmit: (data: NewInstitutionInput) => Promise<void>;
}

export function AddInstitutionModal({ onClose, onSubmit }: Props) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<InstitutionCategory>('coaching');
  const [area, setArea] = useState('সাহেব বাজার');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [mapUrl, setMapUrl] = useState('');
  const [courseFee, setCourseFee] = useState('');
  const [feeLabel, setFeeLabel] = useState('মাসিক / কোর্স ফি');
  const [hourlyFee, setHourlyFee] = useState('');
  const [hourlyNote, setHourlyNote] = useState('');
  const [studyType, setStudyType] = useState('অফলাইন ব্যাচ');
  const [headTeacher, setHeadTeacher] = useState('');
  const [batchSize, setBatchSize] = useState('');
  const [schedule, setSchedule] = useState('');
  const [facilitiesText, setFacilitiesText] = useState('');
  const [subjectsText, setSubjectsText] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (name.trim().length < 2) {
      setError('প্রতিষ্ঠানের নাম লিখুন (কমপক্ষে ২ অক্ষর)।');
      return;
    }
    if (address.trim().length < 4) {
      setError('সম্পূর্ণ ঠিকানা লিখুন।');
      return;
    }
    if (phone.trim().length < 6) {
      setError('সঠিক মোবাইল নম্বর লিখুন।');
      return;
    }
    if (headTeacher.trim().length < 2) {
      setError('শিক্ষক প্রধান বা পরিচালকের নাম লিখুন।');
      return;
    }
    if (mapUrl.trim() && !/^https?:\/\//i.test(mapUrl.trim())) {
      setError('গুগল ম্যাপ লিংক অবশ্যই https:// দিয়ে শুরু হতে হবে।');
      return;
    }

    setError('');
    setSaving(true);
    try {
      const facilities = facilitiesText
        .split(',')
        .map((s) => s.trim().slice(0, 100))
        .filter(Boolean)
        .slice(0, 16);
      const subjects = subjectsText
        .split(',')
        .map((s) => s.trim().slice(0, 100))
        .filter(Boolean)
        .slice(0, 16);
      const cleanMapUrl = mapUrl
        .replace(/[\r\n]+/g, '')
        .trim()
        .replace(/^https?:\/\//i, (m) => m.toLowerCase())
        .slice(0, 500);
      const parsedCourseFee = Number(courseFee);
      const parsedHourlyFee = Number(hourlyFee);

      await onSubmit({
        name: name.trim().slice(0, 160),
        category,
        area: area.trim().slice(0, 100),
        address: address.trim().slice(0, 300),
        phone: phone.trim().slice(0, 40),
        mapUrl: cleanMapUrl,
        courseFee:
          courseFee && Number.isFinite(parsedCourseFee)
            ? Math.max(0, Math.min(parsedCourseFee, 5000000))
            : 0,
        feeLabel: feeLabel.trim().slice(0, 80),
        hourlyFee:
          hourlyFee && Number.isFinite(parsedHourlyFee)
            ? Math.max(0, Math.min(parsedHourlyFee, 200000))
            : 0,
        hourlyNote: hourlyNote.trim().slice(0, 120),
        studyType: studyType.trim().slice(0, 120),
        headTeacher: headTeacher.trim().slice(0, 120),
        batchSize: batchSize.trim().slice(0, 60),
        schedule: schedule.trim().slice(0, 120),
        facilities,
        subjects,
        description: description.trim().slice(0, 1200),
      });
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('Missing or insufficient permissions') || msg.includes('permission-denied')) {
        setError('সংরক্ষণের অনুমতি পাওয়া যায়নি। অনুগ্রহ করে লগআউট করে আবার Google লগিন করুন অথবা লিংক/তথ্য যাচাই করুন।');
      } else {
        setError('সংরক্ষণ করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।');
      }
    } finally {
      setSaving(false);
    }
  }

  const inputCls =
    'w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#0F1817] px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-600';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/55 backdrop-blur-sm md:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-inst-title"
      onClick={onClose}
    >
      <div
        className="animate-sheet-up w-full md:max-w-2xl max-h-[92vh] overflow-y-auto rounded-t-3xl md:rounded-3xl bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#223330]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 bg-white/95 dark:bg-[#131E1C]/95 backdrop-blur border-b border-slate-200 dark:border-[#223330]">
          <h2 id="add-inst-title" className="text-lg font-bold">
            নতুন শিক্ষাপ্রতিষ্ঠান যোগ করুন
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-[#1C2B28]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1.5">প্রতিষ্ঠানের নাম *</label>
              <input
                type="text"
                required
                maxLength={160}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="যেমন: বরেন্দ্র সায়েন্স কোচিং সেন্টার"
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">প্রতিষ্ঠানের ধরন *</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as InstitutionCategory)}
                className={inputCls}
              >
                {CATEGORY_LIST.filter((c) => c.id !== 'all').map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">এলাকা (রাজশাহী) *</label>
              <select value={area} onChange={(e) => setArea(e.target.value)} className={inputCls}>
                {RAJSHAHI_AREAS.filter((a) => a !== 'সকল এলাকা').map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1.5">সম্পূর্ণ ঠিকানা *</label>
              <input
                type="text"
                required
                maxLength={300}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="বাড়ি/মার্কেট নং, রোড, এলাকা, রাজশাহী"
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">মোবাইল নাম্বার *</label>
              <input
                type="tel"
                required
                maxLength={40}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="017XX-XXXXXX"
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">শিক্ষক প্রধান / পরিচালক *</label>
              <input
                type="text"
                required
                maxLength={120}
                value={headTeacher}
                onChange={(e) => setHeadTeacher(e.target.value)}
                placeholder="নাম ও পদবি"
                className={inputCls}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1.5">গুগল ম্যাপ লোকেশন লিংক (ঐচ্ছিক)</label>
              <input
                type="url"
                maxLength={500}
                value={mapUrl}
                onChange={(e) => setMapUrl(e.target.value)}
                placeholder="https://maps.google.com/..."
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">কোর্স / মাসিক ফি (টাকা)</label>
              <input
                type="number"
                min={0}
                max={5000000}
                value={courseFee}
                onChange={(e) => setCourseFee(e.target.value)}
                placeholder="যেমন: 2500"
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">ফি-এর ধরন</label>
              <input
                type="text"
                maxLength={80}
                value={feeLabel}
                onChange={(e) => setFeeLabel(e.target.value)}
                placeholder="মাসিক / সম্পূর্ণ কোর্স / বার্ষিক"
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">ঘণ্টাভিত্তিক ফি (টাকা, ঐচ্ছিক)</label>
              <input
                type="number"
                min={0}
                max={200000}
                value={hourlyFee}
                onChange={(e) => setHourlyFee(e.target.value)}
                placeholder="যেমন: 350"
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">ঘণ্টাভিত্তিক নোট (ঐচ্ছিক)</label>
              <input
                type="text"
                maxLength={120}
                value={hourlyNote}
                onChange={(e) => setHourlyNote(e.target.value)}
                placeholder="একক প্রাইভেট / সলভ ক্লাস"
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">পড়াশোনার ধরন</label>
              <input
                type="text"
                maxLength={120}
                value={studyType}
                onChange={(e) => setStudyType(e.target.value)}
                placeholder="অফলাইন / অনলাইন / আবাসিক"
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">ব্যাচ সাইজ</label>
              <input
                type="text"
                maxLength={60}
                value={batchSize}
                onChange={(e) => setBatchSize(e.target.value)}
                placeholder="যেমন: সর্বোচ্চ ২০ জন"
                className={inputCls}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1.5">ক্লাসের সময়সূচি</label>
              <input
                type="text"
                maxLength={120}
                value={schedule}
                onChange={(e) => setSchedule(e.target.value)}
                placeholder="যেমন: রবি-মঙ্গল-বৃহঃ, বিকাল ৪টা – সন্ধ্যা ৭টা"
                className={inputCls}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1.5">বিষয়সমূহ (কমা দিয়ে আলাদা করুন)</label>
              <input
                type="text"
                value={subjectsText}
                onChange={(e) => setSubjectsText(e.target.value)}
                placeholder="গণিত, পদার্থবিজ্ঞান, রসায়ন, ইংরেজি"
                className={inputCls}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1.5">সুযোগ-সুবিধা (কমা দিয়ে আলাদা করুন)</label>
              <input
                type="text"
                value={facilitiesText}
                onChange={(e) => setFacilitiesText(e.target.value)}
                placeholder="এসি ক্লাসরুম, সিসিটিভি, লেকচার শীট, মডেল টেস্ট"
                className={inputCls}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1.5">বিস্তারিত বিবরণ</label>
              <textarea
                rows={3}
                maxLength={1200}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="প্রতিষ্ঠানের বিশেষত্ব, সাফল্য ও অন্যান্য প্রয়োজনীয় তথ্য..."
                className="w-full rounded-xl border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#0F1817] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>
          </div>

          {error && (
            <p className="text-sm text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 rounded-xl px-3.5 py-2.5">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 dark:border-[#2B403C] text-sm font-semibold hover:bg-slate-100 dark:hover:bg-[#1C2B28]"
            >
              বাতিল
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] px-6 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold"
            >
              {saving ? 'সংরক্ষণ হচ্ছে...' : 'প্রতিষ্ঠান যোগ করুন'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
