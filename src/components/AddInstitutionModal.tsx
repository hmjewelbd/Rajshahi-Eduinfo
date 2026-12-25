import { useEffect, useState } from 'react';
import { Building2, Clock, Copy, GraduationCap, MessageCircle, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import {
  CATEGORY_LIST,
  RAJSHAHI_AREAS,
  toBengaliDigits,
  type Institution,
  type InstitutionBatch,
  type InstitutionCategory,
} from '../types';
import { RoundImageUpload } from './RoundImageUpload';
import { MapPinHelper } from './MapPinHelper';
import { AreaSelect } from './AreaSelect';
import { ModalBackButton } from './ModalBackButton';

export interface NewInstitutionInput {
  name: string;
  category: InstitutionCategory;
  listingType: 'institution' | 'tutor';
  area: string;
  address: string;
  phone: string;
  whatsapp?: string;
  mapUrl?: string;
  courseFee?: number;
  feeLabel?: string;
  hourlyFee?: number;
  hourlyNote?: string;
  studyType?: string;
  headTeacher: string;
  batchSize?: string;
  schedule?: string;
  batches?: InstitutionBatch[];
  facilities: string[];
  subjects: string[];
  specialties: string[];
  description?: string;
  institutionPhoto?: string;
  headTeacherPhoto?: string;
}

export type InstitutionFormMode = 'create' | 'admin_edit' | 'edit_request';

interface Props {
  mode?: InstitutionFormMode;
  initial?: Institution | null;
  isAdmin?: boolean;
  areas?: string[];
  onClose: () => void;
  onSubmit: (data: NewInstitutionInput, requestNote?: string) => Promise<void>;
}

interface SavedInstitutionDraft {
  listingType: 'institution' | 'tutor';
  name: string;
  category: InstitutionCategory;
  area: string;
  address: string;
  phone: string;
  whatsapp: string;
  mapUrl: string;
  courseFee: string;
  feeLabel: string;
  hourlyFee: string;
  hourlyNote: string;
  studyType: string;
  headTeacher: string;
  batchSize: string;
  schedule: string;
  batches: InstitutionBatch[];
  subjectsText: string;
  specialtiesText: string;
  facilitiesText: string;
  description: string;
  institutionPhoto: string;
  headTeacherPhoto: string;
  requestNote: string;
}

// Persists unsaved edits in memory for the current tab session (cleared on submit, reset, or page refresh)
const institutionFormDrafts = new Map<string, SavedInstitutionDraft>();

function getInitialDraft(mode: InstitutionFormMode, initial: Institution | null): SavedInstitutionDraft {
  return {
    listingType: initial?.listingType || (initial?.category === 'tutor' ? 'tutor' : 'institution'),
    name: initial?.name || '',
    category: initial?.category || (mode === 'create' ? 'coaching' : 'coaching'),
    area: initial?.area || 'সাহেব বাজার',
    address: initial?.address || '',
    phone: initial?.phone || '',
    whatsapp: initial?.whatsapp || initial?.phone || '',
    mapUrl: initial?.mapUrl || '',
    courseFee: initial?.courseFee ? String(initial.courseFee) : '',
    feeLabel: initial?.feeLabel || 'মাসিক / কোর্স ফি',
    hourlyFee: initial?.hourlyFee ? String(initial.hourlyFee) : '',
    hourlyNote: initial?.hourlyNote || '',
    studyType: initial?.studyType || 'অফলাইন ব্যাচ',
    headTeacher: initial?.headTeacher || '',
    batchSize: initial?.batchSize || '',
    schedule: initial?.schedule || '',
    batches: initial?.batches || [],
    subjectsText: (initial?.subjects || []).join(', '),
    specialtiesText: (initial?.specialties || []).join(', '),
    facilitiesText: (initial?.facilities || []).join(', '),
    description: initial?.description || '',
    institutionPhoto: initial?.institutionPhoto || '',
    headTeacherPhoto: initial?.headTeacherPhoto || '',
    requestNote: '',
  };
}

export function AddInstitutionModal({
  mode = 'create',
  initial = null,
  isAdmin = false,
  areas = RAJSHAHI_AREAS,
  onClose,
  onSubmit,
}: Props) {
  const draftKey = `${mode}:${initial?.id || 'new'}`;
  const [restoredFromDraft, setRestoredFromDraft] = useState<boolean>(() =>
    institutionFormDrafts.has(draftKey)
  );
  const baseDraft = institutionFormDrafts.get(draftKey) || getInitialDraft(mode, initial);

  const [listingType, setListingType] = useState<'institution' | 'tutor'>(baseDraft.listingType);
  const [name, setName] = useState(baseDraft.name);
  const [category, setCategory] = useState<InstitutionCategory>(baseDraft.category);
  const [area, setArea] = useState(baseDraft.area);
  const [address, setAddress] = useState(baseDraft.address);
  const [phone, setPhone] = useState(baseDraft.phone);
  const [whatsapp, setWhatsapp] = useState(baseDraft.whatsapp);
  const [mapUrl, setMapUrl] = useState(baseDraft.mapUrl);
  const [courseFee, setCourseFee] = useState(baseDraft.courseFee);
  const [feeLabel, setFeeLabel] = useState(baseDraft.feeLabel);
  const [hourlyFee, setHourlyFee] = useState(baseDraft.hourlyFee);
  const [hourlyNote, setHourlyNote] = useState(baseDraft.hourlyNote);
  const [studyType, setStudyType] = useState(baseDraft.studyType);
  const [headTeacher, setHeadTeacher] = useState(baseDraft.headTeacher);
  const [batchSize, setBatchSize] = useState(baseDraft.batchSize);
  const [schedule, setSchedule] = useState(baseDraft.schedule);
  const [batches, setBatches] = useState<InstitutionBatch[]>(baseDraft.batches);
  const [subjectsText, setSubjectsText] = useState(baseDraft.subjectsText);
  const [specialtiesText, setSpecialtiesText] = useState(baseDraft.specialtiesText);
  const [facilitiesText, setFacilitiesText] = useState(baseDraft.facilitiesText);
  const [description, setDescription] = useState(baseDraft.description);
  const [institutionPhoto, setInstitutionPhoto] = useState(baseDraft.institutionPhoto);
  const [headTeacherPhoto, setHeadTeacherPhoto] = useState(baseDraft.headTeacherPhoto);
  const [requestNote, setRequestNote] = useState(baseDraft.requestNote);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Continuously save unsaved edits into in-memory draft store so closing/reopening preserves every field
  useEffect(() => {
    institutionFormDrafts.set(draftKey, {
      listingType,
      name,
      category,
      area,
      address,
      phone,
      whatsapp,
      mapUrl,
      courseFee,
      feeLabel,
      hourlyFee,
      hourlyNote,
      studyType,
      headTeacher,
      batchSize,
      schedule,
      batches,
      subjectsText,
      specialtiesText,
      facilitiesText,
      description,
      institutionPhoto,
      headTeacherPhoto,
      requestNote,
    });
  }, [
    draftKey,
    listingType,
    name,
    category,
    area,
    address,
    phone,
    whatsapp,
    mapUrl,
    courseFee,
    feeLabel,
    hourlyFee,
    hourlyNote,
    studyType,
    headTeacher,
    batchSize,
    schedule,
    batches,
    subjectsText,
    specialtiesText,
    facilitiesText,
    description,
    institutionPhoto,
    headTeacherPhoto,
    requestNote,
  ]);

  function handleResetDraft() {
    institutionFormDrafts.delete(draftKey);
    const fresh = getInitialDraft(mode, initial);
    setListingType(fresh.listingType);
    setName(fresh.name);
    setCategory(fresh.category);
    setArea(fresh.area);
    setAddress(fresh.address);
    setPhone(fresh.phone);
    setWhatsapp(fresh.whatsapp);
    setMapUrl(fresh.mapUrl);
    setCourseFee(fresh.courseFee);
    setFeeLabel(fresh.feeLabel);
    setHourlyFee(fresh.hourlyFee);
    setHourlyNote(fresh.hourlyNote);
    setStudyType(fresh.studyType);
    setHeadTeacher(fresh.headTeacher);
    setBatchSize(fresh.batchSize);
    setSchedule(fresh.schedule);
    setBatches(fresh.batches);
    setSubjectsText(fresh.subjectsText);
    setSpecialtiesText(fresh.specialtiesText);
    setFacilitiesText(fresh.facilitiesText);
    setDescription(fresh.description);
    setInstitutionPhoto(fresh.institutionPhoto);
    setHeadTeacherPhoto(fresh.headTeacherPhoto);
    setRequestNote(fresh.requestNote);
    setError('');
    setRestoredFromDraft(false);
  }

  const heading =
    mode === 'admin_edit'
      ? 'তথ্য সম্পাদনা করুন (সুপার এডমিন)'
      : mode === 'edit_request'
      ? 'তথ্য সংশোধনের রিকোয়েস্ট পাঠান'
      : isAdmin
      ? 'নতুন প্রতিষ্ঠান / শিক্ষক যুক্ত করুন'
      : 'প্রতিষ্ঠান / শিক্ষক সংযুক্তির আবেদন';

  const submitLabel =
    mode === 'admin_edit'
      ? 'পরিবর্তন সংরক্ষণ করুন'
      : mode === 'edit_request'
      ? 'এডিট রিকোয়েস্ট পাঠান'
      : isAdmin
      ? 'সরাসরি প্রকাশ করুন'
      : 'আবেদন জমা দিন';

  function handleSwitchListingType(next: 'institution' | 'tutor') {
    setListingType(next);
    if (next === 'tutor') {
      setCategory('tutor');
      if (!feeLabel || feeLabel === 'মাসিক / কোর্স ফি') setFeeLabel('মাসিক / প্রতি বিষয়');
    } else if (category === 'tutor') {
      setCategory('coaching');
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (phone.trim().length < 6) {
      setError('সঠিক WhatsApp / মোবাইল নম্বর লিখুন।');
      return;
    }
    if (name.trim().length < 2) {
      setError(
        listingType === 'tutor' ? 'শিক্ষকের / ব্যাচের নাম লিখুন।' : 'প্রতিষ্ঠানের নাম লিখুন (কমপক্ষে ২ অক্ষর)।'
      );
      return;
    }
    if (address.trim().length < 4) {
      setError('সম্পূর্ণ ঠিকানা লিখুন।');
      return;
    }
    if (headTeacher.trim().length < 2) {
      setError(
        listingType === 'tutor' ? 'শিক্ষকের পূর্ণ নাম ও যোগ্যতা লিখুন।' : 'শিক্ষক প্রধান বা পরিচালকের নাম লিখুন।'
      );
      return;
    }
    if (mapUrl.trim() && !/^https?:\/\//i.test(mapUrl.trim())) {
      setError('গুগল ম্যাপ লিংক অবশ্যই https:// দিয়ে শুরু হতে হবে।');
      return;
    }

    setError('');
    setSaving(true);
    try {
      const splitClean = (raw: string) =>
        raw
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

      await onSubmit(
        {
          name: name.trim().slice(0, 160),
          category: listingType === 'tutor' ? 'tutor' : category,
          listingType,
          area: area.trim().slice(0, 100),
          address: address.trim().slice(0, 300),
          phone: phone.trim().slice(0, 40),
          whatsapp: (whatsapp.trim() || phone.trim()).slice(0, 40),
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
          batches: batches
            .filter((b) => b.name.trim() && b.schedule.trim())
            .slice(0, 20)
            .map((b) => ({
              name: b.name.trim().slice(0, 80),
              level: (b.level || '').trim().slice(0, 60),
              schedule: b.schedule.trim().slice(0, 120),
              fee:
                b.fee !== undefined && Number.isFinite(Number(b.fee))
                  ? Math.max(0, Math.min(Number(b.fee), 5000000))
                  : 0,
              feeLabel: (b.feeLabel || 'মাসিক').trim().slice(0, 40),
              seatInfo: (b.seatInfo || '').trim().slice(0, 60),
              teacher: (b.teacher || '').trim().slice(0, 80),
            })),
          facilities: splitClean(facilitiesText),
          subjects: splitClean(subjectsText),
          specialties: splitClean(specialtiesText),
          description: description.trim().slice(0, 1200),
          institutionPhoto,
          headTeacherPhoto,
        },
        requestNote.trim().slice(0, 600)
      );
      institutionFormDrafts.delete(draftKey);
      setRestoredFromDraft(false);
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.startsWith('INST_DIAG:')) {
        setError(msg.slice('INST_DIAG:'.length));
      } else if (msg.includes('Missing or insufficient permissions') || msg.includes('permission-denied')) {
        setError(
          'সংরক্ষণের অনুমতি পাওয়া যায়নি। তথ্যগুলোর সীমা/ছবির সাইজ ঠিক আছে কিনা দেখুন অথবা লগআউট করে আবার Google লগইন করুন।'
        );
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
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/55 backdrop-blur-sm p-0 md:p-6 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-inst-title"
    >
      <div
        className="animate-sheet-up w-full max-w-full min-w-0 md:max-w-2xl max-h-[92dvh] overflow-y-auto overflow-x-hidden rounded-t-3xl md:rounded-3xl bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#223330]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-2 px-4 sm:px-5 py-4 bg-white/95 dark:bg-[#131E1C]/95 backdrop-blur border-b border-slate-200 dark:border-[#223330]">
          <div className="flex items-center gap-2.5 min-w-0">
            <ModalBackButton onClick={onClose} />
            <div className="min-w-0">
              <h2 id="add-inst-title" className="text-base sm:text-lg font-bold truncate">
                {heading}
              </h2>
              {mode === 'create' && !isAdmin && (
                <p className="text-xs text-amber-700 dark:text-amber-300 mt-0.5">
                  সুপার এডমিন যাচাই করে অনুমোদন করলে এটি সবার জন্য দেখা যাবে।
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-[#1C2B28]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-5">
          {restoredFromDraft && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-300 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/30 px-3.5 py-2.5 text-xs">
              <span className="text-amber-900 dark:text-amber-200 font-medium">
                আগের অসংরক্ষিত তথ্য স্বয়ংক্রিয়ভাবে রাখা হয়েছে।
              </span>
              <button
                type="button"
                onClick={handleResetDraft}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-[#131E1C] border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 font-bold shrink-0"
              >
                <RotateCcw className="w-3 h-3" />
                রিসেট
              </button>
            </div>
          )}
          {/* Listing Type Toggle */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => handleSwitchListingType('institution')}
              className={`min-h-[46px] rounded-xl border text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
                listingType === 'institution'
                  ? 'bg-teal-700 text-white border-teal-700'
                  : 'border-slate-300 dark:border-[#2B403C] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1C2B28]'
              }`}
            >
              <Building2 className="w-4 h-4" />
              শিক্ষাপ্রতিষ্ঠান / কোচিং
            </button>
            <button
              type="button"
              onClick={() => handleSwitchListingType('tutor')}
              className={`min-h-[46px] rounded-xl border text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
                listingType === 'tutor'
                  ? 'bg-teal-700 text-white border-teal-700'
                  : 'border-slate-300 dark:border-[#2B403C] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1C2B28]'
              }`}
            >
              <GraduationCap className="w-4 h-4" />
              ব্যক্তিগত শিক্ষক / স্যার
            </button>
          </div>

          {/* WhatsApp & Mobile Number FIRST (as requested) */}
          <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/70 dark:bg-emerald-950/20 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="flex items-center gap-1.5 text-xs font-bold text-emerald-900 dark:text-emerald-200 mb-1.5">
                <MessageCircle className="w-3.5 h-3.5" />
                WhatsApp / মোবাইল নাম্বার *
              </label>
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
              <label className="block text-xs font-semibold text-emerald-900 dark:text-emerald-200 mb-1.5">
                আলাদা WhatsApp নং (ঐচ্ছিক)
              </label>
              <input
                type="tel"
                maxLength={40}
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="একই হলে খালি রাখুন"
                className={inputCls}
              />
            </div>
          </div>

          {/* Smart Round Photos Upload with Interactive Cropper */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <RoundImageUpload
              label={listingType === 'tutor' ? 'প্রোফাইল / ব্যানার ছবি' : 'প্রতিষ্ঠানের ছবি (ক্রপসহ)'}
              hint="ছবি বেছে নিয়ে ইচ্ছেমতো ক্রপ, জুম ও ঘোরান"
              value={institutionPhoto}
              onChange={setInstitutionPhoto}
              shape="rounded"
              initialPreset="card"
              allowAspectSwitch={true}
              maxSize={640}
              maxChars={180000}
            />
            <RoundImageUpload
              label={listingType === 'tutor' ? 'শিক্ষক / স্যারের গোল ছবি' : 'প্রধান শিক্ষক / স্যারের গোল ছবি'}
              hint="কার্ডের এক কোণায় গোলাকার আকারে দেখা যাবে"
              value={headTeacherPhoto}
              onChange={setHeadTeacherPhoto}
              shape="circle"
              initialPreset="circle"
              allowAspectSwitch={false}
              maxSize={320}
              maxChars={110000}
            />
          </div>

          {/* Core Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1.5">
                {listingType === 'tutor' ? 'শিক্ষকের / ব্যাচের নাম *' : 'প্রতিষ্ঠানের নাম *'}
              </label>
              <input
                type="text"
                required
                maxLength={160}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={
                  listingType === 'tutor'
                    ? 'যেমন: মো: রাশেদুল ইসলাম — গণিত প্রাইভেট'
                    : 'যেমন: বরেন্দ্র সায়েন্স কোচিং সেন্টার'
                }
                className={inputCls}
              />
            </div>

            {listingType === 'institution' && (
              <div>
                <label className="block text-xs font-semibold mb-1.5">প্রতিষ্ঠানের ধরন *</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as InstitutionCategory)}
                  className={inputCls}
                >
                  {CATEGORY_LIST.filter((c) => c.id !== 'all' && c.id !== 'tutor').map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className={listingType === 'tutor' ? 'sm:col-span-2' : ''}>
              <label className="block text-xs font-semibold mb-1.5">এলাকা (রাজশাহী) *</label>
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

            <div className="sm:col-span-2 space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1.5">গুগল ম্যাপ লোকেশন লিংক (ঐচ্ছিক)</label>
                <input
                  type="url"
                  maxLength={500}
                  value={mapUrl}
                  onChange={(e) => setMapUrl(e.target.value)}
                  placeholder="https://maps.google.com/... অথবা নিচের ম্যাপে পিন বসান"
                  className={inputCls}
                />
              </div>
              <MapPinHelper
                area={area}
                mapUrl={mapUrl}
                onApplyMapUrl={(url) => setMapUrl(url)}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1.5">
                {listingType === 'tutor' ? 'শিক্ষকের নাম ও পদবি / যোগ্যতা *' : 'শিক্ষক প্রধান / পরিচালক *'}
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={headTeacher}
                onChange={(e) => setHeadTeacher(e.target.value)}
                placeholder="যেমন: মো: জুবায়ের আহমেদ (এম.এসসি, রাজশাহী বিশ্ববিদ্যালয়)"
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
                placeholder="যেমন: 2000"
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
                placeholder="মাসিক / প্রতি বিষয় / সম্পূর্ণ কোর্স"
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">ঘণ্টাভিত্তিক / প্রাইভেট রেট (টাকা)</label>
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
              <label className="block text-xs font-semibold mb-1.5">ঘণ্টাভিত্তিক নোট</label>
              <input
                type="text"
                maxLength={120}
                value={hourlyNote}
                onChange={(e) => setHourlyNote(e.target.value)}
                placeholder="হোম টিউশন / সলভ ক্লাস"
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
                placeholder="অফলাইন / অনলাইন / আবাসিক / হোম টিউটর"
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
                placeholder="যেমন: সর্বোচ্চ ১৫ জন"
                className={inputCls}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1.5">সাধারণ ক্লাসের সময়সূচি</label>
              <input
                type="text"
                maxLength={120}
                value={schedule}
                onChange={(e) => setSchedule(e.target.value)}
                placeholder="যেমন: রবি-মঙ্গল-বৃহঃ, বিকাল ৪টা – সন্ধ্যা ৭টা"
                className={inputCls}
              />
            </div>

            {/* Smart Multiple Batches, Separate Schedules & Fees Builder */}
            <div className="sm:col-span-2 rounded-2xl border border-teal-200/80 dark:border-teal-900/60 bg-teal-50/45 dark:bg-teal-950/20 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-teal-900 dark:text-teal-200 flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-teal-700 dark:text-teal-300" />
                    একাধিক ব্যাচ, আলাদা সময়সূচি ও ফি ({toBengaliDigits(batches.length)}/২০)
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                    প্রতিষ্ঠানের প্রতিটি ব্যাচের নাম, শ্রেণি, সময়সূচি, ফি ও আসন সংখ্যা আলাদাভাবে যুক্ত করুন।
                  </p>
                </div>
                <button
                  type="button"
                  disabled={batches.length >= 20}
                  onClick={() =>
                    setBatches((prev) => [
                      ...prev,
                      {
                        name: `ব্যাচ-${toBengaliDigits(prev.length + 1)}`,
                        level: '',
                        schedule: '',
                        fee: courseFee ? Number(courseFee) || 0 : 0,
                        feeLabel: 'মাসিক',
                        seatInfo: 'ভর্তি চলছে',
                        teacher: '',
                      },
                    ])
                  }
                  className="min-h-[36px] px-3 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  ব্যাচ যোগ করুন
                </button>
              </div>

              {/* Quick preset pills */}
              <div className="flex flex-wrap gap-1.5">
                {[
                  { name: 'মর্নিং ব্যাচ', schedule: 'শনি-সোম-বুধ · সকাল ৭:০০ – ৮:৩০' },
                  { name: 'বিকেল ব্যাচ', schedule: 'রবি-মঙ্গল-বৃহঃ · বিকাল ৪:০০ – ৫:৩০' },
                  { name: 'শুক্রবার স্পেশাল', schedule: 'প্রতি শুক্রবার · সকাল ৯:০০ – ১১:৩০' },
                  { name: 'অনলাইন ব্যাচ', schedule: 'রাত ৮:০০ – ৯:৩০ (Zoom/Live)' },
                ].map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    disabled={batches.length >= 20}
                    onClick={() =>
                      setBatches((prev) => [
                        ...prev,
                        {
                          name: preset.name,
                          level: '',
                          schedule: preset.schedule,
                          fee: courseFee ? Number(courseFee) || 0 : 0,
                          feeLabel: 'মাসিক',
                          seatInfo: 'ভর্তি চলছে',
                          teacher: '',
                        },
                      ])
                    }
                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#131E1C] border border-teal-300/70 dark:border-teal-800 text-[11px] font-semibold text-teal-800 dark:text-teal-300 hover:bg-teal-100/60"
                  >
                    + {preset.name}
                  </button>
                ))}
              </div>

              {batches.length > 0 && (
                <div className="space-y-2.5">
                  {batches.map((b, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#223330] p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-teal-700 dark:text-teal-300">
                          ব্যাচ #{toBengaliDigits(idx + 1)}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={batches.length >= 20}
                            onClick={() =>
                              setBatches((prev) => [
                                ...prev.slice(0, idx + 1),
                                { ...b, name: `${b.name} (কপি)` },
                                ...prev.slice(idx + 1),
                              ])
                            }
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-[#2B403C] text-slate-600 dark:text-slate-300 hover:bg-slate-50"
                            title="ডুপ্লিকেট করুন"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setBatches((prev) => prev.filter((_, i) => i !== idx))}
                            className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50"
                            title="মুছে ফেলুন"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          maxLength={80}
                          value={b.name}
                          onChange={(e) =>
                            setBatches((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, name: e.target.value } : item))
                            )
                          }
                          placeholder="ব্যাচের নাম * (যেমন: SSC বিজ্ঞান-১)"
                          className="w-full min-h-[38px] rounded-lg border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#0F1817] px-3 text-xs"
                        />
                        <input
                          type="text"
                          maxLength={60}
                          value={b.level || ''}
                          onChange={(e) =>
                            setBatches((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, level: e.target.value } : item))
                            )
                          }
                          placeholder="শ্রেণি/বিভাগ (যেমন: ৯ম-১০ম SSC)"
                          className="w-full min-h-[38px] rounded-lg border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#0F1817] px-3 text-xs"
                        />
                        <input
                          type="text"
                          maxLength={120}
                          value={b.schedule}
                          onChange={(e) =>
                            setBatches((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, schedule: e.target.value } : item))
                            )
                          }
                          placeholder="সময়সূচি * (যেমন: শনি-সোম বিকাল ৪টা–৫:৩০)"
                          className="w-full sm:col-span-2 min-h-[38px] rounded-lg border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#0F1817] px-3 text-xs"
                        />
                        <input
                          type="number"
                          min={0}
                          max={5000000}
                          value={b.fee ? String(b.fee) : ''}
                          onChange={(e) =>
                            setBatches((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, fee: Number(e.target.value) || 0 } : item
                              )
                            )
                          }
                          placeholder="ফি (টাকা, যেমন: 1500)"
                          className="w-full min-h-[38px] rounded-lg border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#0F1817] px-3 text-xs"
                        />
                        <input
                          type="text"
                          maxLength={40}
                          value={b.feeLabel || ''}
                          onChange={(e) =>
                            setBatches((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, feeLabel: e.target.value } : item))
                            )
                          }
                          placeholder="ফি-এর ধরন (মাসিক / কোর্স)"
                          className="w-full min-h-[38px] rounded-lg border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#0F1817] px-3 text-xs"
                        />
                        <input
                          type="text"
                          maxLength={60}
                          value={b.seatInfo || ''}
                          onChange={(e) =>
                            setBatches((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, seatInfo: e.target.value } : item))
                            )
                          }
                          placeholder="আসন / স্ট্যাটাস (যেমন: সর্বোচ্চ ১৫ জন)"
                          className="w-full min-h-[38px] rounded-lg border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#0F1817] px-3 text-xs"
                        />
                        <input
                          type="text"
                          maxLength={80}
                          value={b.teacher || ''}
                          onChange={(e) =>
                            setBatches((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, teacher: e.target.value } : item))
                            )
                          }
                          placeholder="দায়িত্বপ্রাপ্ত শিক্ষক (ঐচ্ছিক)"
                          className="w-full min-h-[38px] rounded-lg border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#0F1817] px-3 text-xs"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1.5">যেসব বিষয় পড়ানো হয় (কমা দিয়ে আলাদা করুন)</label>
              <input
                type="text"
                value={subjectsText}
                onChange={(e) => setSubjectsText(e.target.value)}
                placeholder="গণিত, পদার্থবিজ্ঞান, রসায়ন, ইংরেজি"
                className={inputCls}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1.5">বিশেষত্ব / স্মার্ট সার্চ ট্যাগ (কমা দিয়ে লিখুন)</label>
              <input
                type="text"
                value={specialtiesText}
                onChange={(e) => setSpecialtiesText(e.target.value)}
                placeholder="গণিত স্পেশাল, SSC বোর্ড প্রস্তুতি, কম খরচে ভালো পড়া"
                className={inputCls}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold mb-1.5">সুযোগ-সুবিধা (কমা দিয়ে আলাদা করুন)</label>
              <input
                type="text"
                value={facilitiesText}
                onChange={(e) => setFacilitiesText(e.target.value)}
                placeholder="এসি ক্লাসরুম, লেকচার শীট, মডেল টেস্ট, সিসিটিভি"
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
                placeholder="প্রতিষ্ঠান বা শিক্ষকের অভিজ্ঞতা, সাফল্য ও অন্যান্য প্রয়োজনীয় তথ্য..."
                className="w-full rounded-xl border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#0F1817] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
            </div>

            {mode === 'edit_request' && (
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-amber-800 dark:text-amber-300 mb-1.5">
                  কী পরিবর্তন করছেন? (সুপার এডমিনের জন্য নোট)
                </label>
                <textarea
                  rows={2}
                  maxLength={600}
                  value={requestNote}
                  onChange={(e) => setRequestNote(e.target.value)}
                  placeholder="যেমন: নতুন মোবাইল নম্বর ও আপডেট ফি যুক্ত করা হয়েছে..."
                  className="w-full rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/20 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
            )}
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
              {saving ? 'সংরক্ষণ হচ্ছে...' : submitLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
