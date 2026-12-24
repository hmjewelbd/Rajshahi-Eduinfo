import { useRef, useState } from 'react';
import {
  Camera,
  Edit3,
  Eye,
  EyeOff,
  Megaphone,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  toBengaliDigits,
  type PromotionItem,
  type PromotionKind,
  type PromotionPlacement,
  type PromotionTheme,
} from '../types';
import { compressImageToDataUrl } from '../utils/imageCompress';

export type NewPromotionInput = Omit<PromotionItem, 'id' | 'updatedAt'>;

interface Props {
  promotions: PromotionItem[];
  onCreate: (data: NewPromotionInput) => Promise<void>;
  onUpdate: (id: string, patch: Partial<NewPromotionInput>) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

const PLACEMENT_LABELS: Record<PromotionPlacement, string> = {
  top_banner: 'হোম টপ ব্যানার',
  inline_card: 'ইন-ফিড কার্ড',
  floating_card: 'ভাসমান স্মার্ট কার্ড',
};

const THEME_LABELS: Record<PromotionTheme, string> = {
  teal: 'টিল-সবুজ',
  amber: 'সোনালি-অ্যাম্বার',
  indigo: 'নীল-ইন্ডিগো',
  rose: 'গোলাপি-রোজ',
};

const EMPTY_FORM: NewPromotionInput = {
  title: '',
  message: '',
  ctaLabel: 'বিস্তারিত দেখুন',
  ctaUrl: 'tab:offers',
  imageUrl: '',
  placement: 'top_banner',
  kind: 'admin_promo',
  sponsorName: '',
  theme: 'teal',
  priority: 50,
  isActive: true,
  startDate: '',
  endDate: '',
};

export function AdminPromotionsSection({ promotions, onCreate, onUpdate, onDelete }: Props) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<NewPromotionInput>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [imgErr, setImgErr] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);

  const inputCls =
    'w-full min-h-[40px] rounded-xl border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#0F1817] px-3 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-teal-600';

  function startTemplate(tpl: 'share' | 'notice' | 'sponsored') {
    setEditingId(null);
    setImgErr('');
    if (tpl === 'share') {
      setForm({
        ...EMPTY_FORM,
        title: 'বন্ধু ও অভিভাবকদের সাথে Rajshahi Edu Hub শেয়ার করুন!',
        message: 'রাজশাহীর সেরা কোচিং, স্কুল, কলেজ, মেস, খাবার ও নোটস—সবাই মিলে সহজেই খুঁজে নিন এক ঠিকানায়।',
        ctaLabel: 'এখনই শেয়ার করুন',
        ctaUrl: 'tab:share',
        placement: 'top_banner',
        kind: 'admin_promo',
        theme: 'teal',
        priority: 80,
      });
    } else if (tpl === 'notice') {
      setForm({
        ...EMPTY_FORM,
        title: 'বিশেষ ভর্তি ও স্কলারশিপ আপডেট প্রকাশিত!',
        message: '২০২৬ সালের সর্বশেষ ভর্তি বিজ্ঞপ্তি ও আবেদন তারিখ এক নজরে দেখে নিন।',
        ctaLabel: 'ভর্তি ক্যালেন্ডার দেখুন',
        ctaUrl: 'tab:admission',
        placement: 'floating_card',
        kind: 'admin_promo',
        theme: 'indigo',
        priority: 70,
      });
    } else {
      setForm({
        ...EMPTY_FORM,
        title: 'বিশেষ ব্যাচে ভর্তি চলছে — সীমিত আসন!',
        message: 'স্পন্সরড গ্রাহকের অফার বা ভর্তির সংক্ষিপ্ত বিবরণ লিখুন।',
        ctaLabel: 'WhatsApp / বিস্তারিত',
        ctaUrl: 'https://wa.me/8801609620060',
        placement: 'inline_card',
        kind: 'sponsored',
        sponsorName: 'পেইড ক্লায়েন্ট নাম',
        theme: 'amber',
        priority: 60,
      });
    }
    setShowForm(true);
  }

  function startEdit(item: PromotionItem) {
    setEditingId(item.id);
    setImgErr('');
    setForm({
      title: item.title || '',
      message: item.message || '',
      ctaLabel: item.ctaLabel || 'বিস্তারিত দেখুন',
      ctaUrl: item.ctaUrl || '',
      imageUrl: item.imageUrl || '',
      placement: item.placement || 'top_banner',
      kind: item.kind || 'admin_promo',
      sponsorName: item.sponsorName || '',
      theme: item.theme || 'teal',
      priority: Number(item.priority) || 50,
      isActive: item.isActive !== false,
      startDate: item.startDate || '',
      endDate: item.endDate || '',
    });
    setShowForm(true);
  }

  async function handleImagePick(file: File | undefined) {
    if (!file) return;
    setImgErr('');
    try {
      const dataUrl = await compressImageToDataUrl(file, {
        maxSize: 960,
        quality: 0.72,
        maxChars: 140000,
      });
      setForm((prev) => ({ ...prev, imageUrl: dataUrl }));
    } catch (err) {
      setImgErr(err instanceof Error ? err.message : 'ছবি প্রসেস করা যায়নি।');
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.title.trim()) return;
    setSaving(true);
    try {
      const payload: NewPromotionInput = {
        title: form.title.trim().slice(0, 120),
        message: form.message.trim().slice(0, 300),
        ctaLabel: (form.ctaLabel || 'বিস্তারিত দেখুন').trim().slice(0, 40),
        ctaUrl: (form.ctaUrl || '').trim().slice(0, 300),
        imageUrl: (form.imageUrl || '').trim().slice(0, 145000),
        placement: form.placement,
        kind: form.kind,
        sponsorName: (form.sponsorName || '').trim().slice(0, 100),
        theme: form.theme,
        priority: Math.max(1, Math.min(100, Math.round(Number(form.priority) || 50))),
        isActive: form.isActive,
        startDate: form.startDate || '',
        endDate: form.endDate || '',
      };
      if (editingId) {
        await onUpdate(editingId, payload);
      } else {
        await onCreate(payload);
      }
      setShowForm(false);
      setEditingId(null);
      setForm(EMPTY_FORM);
    } finally {
      setSaving(false);
    }
  }

  const sorted = [...promotions].sort((a, b) => (b.priority || 0) - (a.priority || 0));

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-teal-200 dark:border-teal-800/60 bg-teal-50/60 dark:bg-teal-950/20 p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Megaphone className="w-4 h-4 text-teal-700 dark:text-teal-300" />
              স্মার্ট প্রচার, নোটিশ ও পেইড স্পন্সরড বিজ্ঞাপন
            </h3>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
              ব্যবহারকারীদের বিরক্ত না করে (প্রতিটি × বাটনে বন্ধযোগ্য) অ্যাপ প্রচার, জরুরি নোটিশ ও পেইড গ্রাহকদের স্পন্সরড বিজ্ঞাপন নির্ধারিত স্থানে প্রদর্শন করুন।
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setEditingId(null);
              setForm(EMPTY_FORM);
              setShowForm((v) => !v);
            }}
            className="min-h-[36px] px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            নতুন প্রচার / বিজ্ঞাপন
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => startTemplate('share')}
            className="min-h-[32px] px-3 rounded-lg bg-white dark:bg-[#131E1C] border border-teal-300 dark:border-teal-700 text-[11px] font-semibold text-teal-800 dark:text-teal-200 hover:bg-teal-50"
          >
            + অ্যাপ শেয়ার প্রচার
          </button>
          <button
            type="button"
            onClick={() => startTemplate('notice')}
            className="min-h-[32px] px-3 rounded-lg bg-white dark:bg-[#131E1C] border border-indigo-300 dark:border-indigo-700 text-[11px] font-semibold text-indigo-800 dark:text-indigo-200 hover:bg-indigo-50"
          >
            + জরুরি নোটিশ (ভাসমান)
          </button>
          <button
            type="button"
            onClick={() => startTemplate('sponsored')}
            className="min-h-[32px] px-3 rounded-lg bg-white dark:bg-[#131E1C] border border-amber-300 dark:border-amber-700 text-[11px] font-semibold text-amber-800 dark:text-amber-200 hover:bg-amber-50 inline-flex items-center gap-1"
          >
            <Sparkles className="w-3 h-3" />
            + পেইড স্পন্সরড এড
          </button>
        </div>
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-slate-200 dark:border-[#243734] bg-slate-50/70 dark:bg-[#0E1715] p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold">
              {editingId ? 'প্রচার / বিজ্ঞাপন সম্পাদনা' : 'নতুন প্রচার / বিজ্ঞাপন তৈরি'}
            </h4>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
              }}
              className="text-xs text-slate-500 hover:text-rose-600 font-semibold"
            >
              বাতিল
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold mb-1">ধরন</label>
              <select
                value={form.kind}
                onChange={(e) => setForm({ ...form, kind: e.target.value as PromotionKind })}
                className={inputCls}
              >
                <option value="admin_promo">নিজস্ব প্রচার / নোটিশ</option>
                <option value="sponsored">পেইড স্পন্সরড বিজ্ঞাপন</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1">প্রদর্শনের স্থান (স্লট)</label>
              <select
                value={form.placement}
                onChange={(e) => setForm({ ...form, placement: e.target.value as PromotionPlacement })}
                className={inputCls}
              >
                <option value="top_banner">হোম টপ ব্যানার (হালকা স্ট্রিপ)</option>
                <option value="inline_card">ডিরেক্টরি ইন-ফিড কার্ড (নেটিভ কার্ড)</option>
                <option value="floating_card">ভাসমান স্মার্ট কার্ড (কোনায় ছোট)</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold mb-1">শিরোনাম *</label>
              <input
                type="text"
                required
                maxLength={120}
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="যেমন: Rajshahi Edu Hub বন্ধুদের শেয়ার করুন!"
                className={inputCls}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold mb-1">সংক্ষিপ্ত বার্তা</label>
              <textarea
                rows={2}
                maxLength={300}
                value={form.message}
                onChange={(e) => setForm({ ...form, message: e.target.value })}
                placeholder="১-২ লাইনে আকর্ষণীয় অফার, নোটিশ বা বিজ্ঞাপনের বিবরণ..."
                className="w-full rounded-xl border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#0F1817] p-2.5 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            {form.kind === 'sponsored' && (
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold mb-1">স্পন্সর / প্রতিষ্ঠানের নাম</label>
                <input
                  type="text"
                  maxLength={100}
                  value={form.sponsorName || ''}
                  onChange={(e) => setForm({ ...form, sponsorName: e.target.value })}
                  placeholder="যেমন: রাজশাহী সায়েন্স একাডেমি"
                  className={inputCls}
                />
              </div>
            )}

            <div>
              <label className="block text-[11px] font-semibold mb-1">বাটন টেক্সট</label>
              <input
                type="text"
                maxLength={40}
                value={form.ctaLabel}
                onChange={(e) => setForm({ ...form, ctaLabel: e.target.value })}
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold mb-1">লিংক বা শর্টকাট (tab:offers / HTTPS)</label>
              <input
                type="text"
                maxLength={300}
                value={form.ctaUrl || ''}
                onChange={(e) => setForm({ ...form, ctaUrl: e.target.value })}
                placeholder="tab:share, tab:offers, tab:admission বা https://..."
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold mb-1">কালার থিম</label>
              <select
                value={form.theme}
                onChange={(e) => setForm({ ...form, theme: e.target.value as PromotionTheme })}
                className={inputCls}
              >
                {(Object.keys(THEME_LABELS) as PromotionTheme[]).map((k) => (
                  <option key={k} value={k}>
                    {THEME_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold mb-1">অগ্রাধিকার (১–১০০)</label>
              <input
                type="number"
                min={1}
                max={100}
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: Number(e.target.value) })}
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold mb-1">শুরুর তারিখ (ঐচ্ছিক)</label>
              <input
                type="date"
                value={form.startDate || ''}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold mb-1">শেষ তারিখ (ঐচ্ছিক)</label>
              <input
                type="date"
                value={form.endDate || ''}
                onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                className={inputCls}
              />
            </div>

            {form.placement === 'inline_card' && (
              <div className="sm:col-span-2 space-y-1.5">
                <label className="block text-[11px] font-semibold">কার্ড ছবি (ঐচ্ছিক)</label>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void handleImagePick(e.target.files?.[0])}
                  />
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="min-h-[36px] px-3 rounded-xl border border-slate-300 dark:border-[#2B403C] text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    ছবি আপলোড
                  </button>
                  <input
                    type="url"
                    maxLength={300}
                    value={form.imageUrl && /^https?:\/\//i.test(form.imageUrl) ? form.imageUrl : ''}
                    onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                    placeholder="অথবা https:// ছবির লিংক"
                    className={`${inputCls} flex-1 min-w-[180px]`}
                  />
                  {form.imageUrl && (
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, imageUrl: '' })}
                      className="text-xs text-rose-600 font-semibold"
                    >
                      ছবি মুছুন
                    </button>
                  )}
                </div>
                {imgErr && <p className="text-[11px] text-rose-600">{imgErr}</p>}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                className="w-4 h-4 accent-teal-700"
              />
              এখনই সক্রিয় রাখুন
            </label>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[40px] px-5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-xs font-bold"
            >
              {saving ? 'সংরক্ষণ হচ্ছে...' : editingId ? 'আপডেট সংরক্ষণ করুন' : 'প্রচার প্রকাশ করুন'}
            </button>
          </div>
        </form>
      )}

      {sorted.length === 0 ? (
        <p className="text-xs text-center text-slate-500 dark:text-slate-400 py-8 rounded-2xl border border-dashed border-slate-300 dark:border-[#243734]">
          এখনো কোনো প্রচার বা স্পন্সরড বিজ্ঞাপন যুক্ত করা হয়নি। উপরের যেকোনো টেমপ্লেটে ট্যাপ করে দ্রুত তৈরি করুন।
        </p>
      ) : (
        <div className="space-y-2.5">
          {sorted.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl border border-slate-200 dark:border-[#243734] bg-white dark:bg-[#131E1C] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                      item.kind === 'sponsored'
                        ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200'
                        : 'bg-teal-100 dark:bg-teal-950/60 text-teal-800 dark:text-teal-200'
                    }`}
                  >
                    {item.kind === 'sponsored' ? 'স্পন্সরড' : 'নিজস্ব প্রচার'}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-[#1E2E2B] text-[10px] font-semibold">
                    {PLACEMENT_LABELS[item.placement]}
                  </span>
                  <span className="text-[10px] font-semibold text-slate-500 tabular-nums">
                    অগ্রাধিকার {toBengaliDigits(item.priority || 50)}
                  </span>
                  {!item.isActive && (
                    <span className="px-2 py-0.5 rounded-md bg-rose-100 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 text-[10px] font-bold">
                      বন্ধ
                    </span>
                  )}
                </div>
                <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                  {item.title}
                </p>
                {item.message && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                    {item.message}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={busyId === item.id}
                  onClick={async () => {
                    setBusyId(item.id);
                    try {
                      await onUpdate(item.id, { isActive: !item.isActive });
                    } finally {
                      setBusyId(null);
                    }
                  }}
                  title={item.isActive ? 'বন্ধ করুন' : 'সক্রিয় করুন'}
                  className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 dark:border-[#2B403C] text-[11px] font-semibold inline-flex items-center gap-1"
                >
                  {item.isActive ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  {item.isActive ? 'বন্ধ' : 'চালু'}
                </button>
                <button
                  type="button"
                  onClick={() => startEdit(item)}
                  className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 dark:border-[#2B403C] text-[11px] font-semibold inline-flex items-center gap-1"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  এডিট
                </button>
                <button
                  type="button"
                  disabled={busyId === item.id}
                  onClick={async () => {
                    setBusyId(item.id);
                    try {
                      await onDelete(item.id);
                    } finally {
                      setBusyId(null);
                    }
                  }}
                  aria-label="মুছে ফেলুন"
                  className="min-h-[34px] w-[34px] rounded-lg border border-rose-300 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 inline-flex items-center justify-center"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
