import { useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, Loader2, Stethoscope, Trash2, X } from 'lucide-react';
import {
  DOCTOR_CATEGORY_LABELS,
  type DoctorCategory,
  type DoctorProfile,
} from '../types';
import { compressImageToDataUrl } from '../utils/imageCompress';
import { AreaSelect } from './AreaSelect';
import { ModalBackButton } from './ModalBackButton';

export type DoctorFormMode = 'create' | 'admin_edit' | 'edit_request';

export type NewDoctorInput = Omit<
  DoctorProfile,
  'id' | 'ownerId' | 'createdAt' | 'updatedAt' | 'status' | 'isInitialVerified'
>;

interface Props {
  mode: DoctorFormMode;
  initial?: DoctorProfile | null;
  isAdmin: boolean;
  areas: string[];
  onClose: () => void;
  onSubmit: (data: NewDoctorInput, requestNote?: string) => Promise<void>;
}

const DOCTOR_CATEGORY_OPTIONS: { id: DoctorCategory; label: string }[] = (
  Object.keys(DOCTOR_CATEGORY_LABELS) as Array<'all' | DoctorCategory>
)
  .filter((k): k is DoctorCategory => k !== 'all')
  .map((id) => ({ id, label: DOCTOR_CATEGORY_LABELS[id] }));

const DRAFT_PREFIX = 'reh_doctor_form_draft_v1_';
const doctorFormMemoryDrafts = new Map<string, Record<string, string>>();

export function DoctorFormModal({
  mode,
  initial,
  isAdmin,
  areas,
  onClose,
  onSubmit,
}: Props) {
  const draftKey = `${DRAFT_PREFIX}${mode}_${initial?.id || 'new'}`;

  const [name, setName] = useState(initial?.name || '');
  const [nameEn, setNameEn] = useState(initial?.nameEn || '');
  const [degrees, setDegrees] = useState(initial?.degrees || '');
  const [specialty, setSpecialty] = useState(initial?.specialty || '');
  const [specialtyCategory, setSpecialtyCategory] = useState<DoctorCategory>(
    initial?.specialtyCategory || 'medicine'
  );
  const [experience, setExperience] = useState(initial?.experience || '');
  const [workplace, setWorkplace] = useState(initial?.workplace || '');
  const [chamber, setChamber] = useState(initial?.chamber || '');
  const [roomNo, setRoomNo] = useState(initial?.roomNo || '');
  const [area, setArea] = useState(initial?.area || 'লক্ষ্মীপুর');
  const [location, setLocation] = useState(initial?.location || '');
  const [visitingHours, setVisitingHours] = useState(initial?.visitingHours || '');
  const [visitingDays, setVisitingDays] = useState(initial?.visitingDays || '');
  const [feeNew, setFeeNew] = useState(initial?.feeNew || '');
  const [feeFollowup, setFeeFollowup] = useState(initial?.feeFollowup || '');
  const [serialPhone, setSerialPhone] = useState(initial?.serialPhone || '');
  const [whatsapp, setWhatsapp] = useState(initial?.whatsapp || '');
  const [mapUrl, setMapUrl] = useState(initial?.mapUrl || '');
  const [photoUrl, setPhotoUrl] = useState(initial?.photoUrl || '');
  const [gender, setGender] = useState<'male' | 'female'>(initial?.gender || 'male');
  const [sourceNote, setSourceNote] = useState(initial?.sourceNote || '');
  const [sourceUrl, setSourceUrl] = useState(initial?.sourceUrl || '');
  const [requestNote, setRequestNote] = useState('');

  const [photoBusy, setPhotoBusy] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errMsg, setErrMsg] = useState('');
  const [restoredDraft, setRestoredDraft] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const hydratedRef = useRef(false);

  // Restore unsaved draft on reopen if accidental close happened (memory fallback + sessionStorage)
  useEffect(() => {
    try {
      let d: Record<string, string> | null = doctorFormMemoryDrafts.get(draftKey) || null;
      if (!d) {
        const raw = sessionStorage.getItem(draftKey);
        if (raw) d = JSON.parse(raw) as Record<string, string>;
      }
      if (d) {
        if (d.name !== undefined) setName(d.name);
        if (d.nameEn !== undefined) setNameEn(d.nameEn);
        if (d.degrees !== undefined) setDegrees(d.degrees);
        if (d.specialty !== undefined) setSpecialty(d.specialty);
        if (d.specialtyCategory) setSpecialtyCategory(d.specialtyCategory as DoctorCategory);
        if (d.experience !== undefined) setExperience(d.experience);
        if (d.workplace !== undefined) setWorkplace(d.workplace);
        if (d.chamber !== undefined) setChamber(d.chamber);
        if (d.roomNo !== undefined) setRoomNo(d.roomNo);
        if (d.area !== undefined) setArea(d.area);
        if (d.location !== undefined) setLocation(d.location);
        if (d.visitingHours !== undefined) setVisitingHours(d.visitingHours);
        if (d.visitingDays !== undefined) setVisitingDays(d.visitingDays);
        if (d.feeNew !== undefined) setFeeNew(d.feeNew);
        if (d.feeFollowup !== undefined) setFeeFollowup(d.feeFollowup);
        if (d.serialPhone !== undefined) setSerialPhone(d.serialPhone);
        if (d.whatsapp !== undefined) setWhatsapp(d.whatsapp);
        if (d.mapUrl !== undefined) setMapUrl(d.mapUrl);
        if (d.photoUrl !== undefined) setPhotoUrl(d.photoUrl);
        if (d.gender === 'female' || d.gender === 'male') setGender(d.gender);
        if (d.sourceNote !== undefined) setSourceNote(d.sourceNote);
        if (d.sourceUrl !== undefined) setSourceUrl(d.sourceUrl);
        if (d.requestNote !== undefined) setRequestNote(d.requestNote);
        setRestoredDraft(true);
      }
    } catch {
      // ignore storage errors
    } finally {
      hydratedRef.current = true;
    }
  }, [draftKey]);

  // Continuously persist unsaved inputs to both in-memory Map and sessionStorage
  useEffect(() => {
    if (!hydratedRef.current) return;
    const snapshot: Record<string, string> = {
      name,
      nameEn,
      degrees,
      specialty,
      specialtyCategory,
      experience,
      workplace,
      chamber,
      roomNo,
      area,
      location,
      visitingHours,
      visitingDays,
      feeNew,
      feeFollowup,
      serialPhone,
      whatsapp,
      mapUrl,
      photoUrl,
      gender,
      sourceNote,
      sourceUrl,
      requestNote,
    };
    doctorFormMemoryDrafts.set(draftKey, snapshot);
    try {
      sessionStorage.setItem(draftKey, JSON.stringify(snapshot));
    } catch {
      // ignore quota error
    }
  }, [
    draftKey,
    name,
    nameEn,
    degrees,
    specialty,
    specialtyCategory,
    experience,
    workplace,
    chamber,
    roomNo,
    area,
    location,
    visitingHours,
    visitingDays,
    feeNew,
    feeFollowup,
    serialPhone,
    whatsapp,
    mapUrl,
    photoUrl,
    gender,
    sourceNote,
    sourceUrl,
    requestNote,
  ]);

  function clearDraftAndClose() {
    doctorFormMemoryDrafts.delete(draftKey);
    try {
      sessionStorage.removeItem(draftKey);
    } catch {
      // ignore
    }
    onClose();
  }

  async function handlePhotoUpload(file?: File | null) {
    if (!file) return;
    setPhotoBusy(true);
    setErrMsg('');
    try {
      const dataUrl = await compressImageToDataUrl(file, {
        maxSize: 480,
        quality: 0.78,
        maxChars: 130000,
      });
      setPhotoUrl(dataUrl);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'ছবি প্রসেস করা যায়নি।');
    } finally {
      setPhotoBusy(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrMsg('');
    if (name.trim().length < 3) {
      setErrMsg('ডাক্তারের সঠিক নাম লিখুন।');
      return;
    }
    if (degrees.trim().length < 2 || specialty.trim().length < 2) {
      setErrMsg('ডিগ্রি ও কোন বিষয়ে বিশেষজ্ঞ তা উল্লেখ করুন।');
      return;
    }
    if (chamber.trim().length < 2 || location.trim().length < 3) {
      setErrMsg('চেম্বার ও লোকেশন সঠিকভাবে লিখুন।');
      return;
    }
    if (serialPhone.trim().length < 6) {
      setErrMsg('সিরিয়ালের ফোন/হটলাইন নম্বর লিখুন।');
      return;
    }
    if (mode === 'edit_request' && requestNote.trim().length < 4) {
      setErrMsg('কী তথ্য সংশোধন করতে চাচ্ছেন সংক্ষেপে লিখুন (যেমন: নতুন চেম্বার সময় বা সঠিক ফি)।');
      return;
    }

    setSubmitting(true);
    try {
      const updatedPrimaryChamber = {
        chamber: chamber.trim(),
        roomNo: roomNo.trim(),
        location: location.trim(),
        area: area.trim() || 'লক্ষ্মীপুর',
        visitingHours: visitingHours.trim() || 'কল করে সময় নিশ্চিত করুন',
        visitingDays: visitingDays.trim() || 'শনি – বৃহঃ',
        serialPhone: serialPhone.trim(),
        whatsapp: whatsapp.trim(),
        mapUrl: mapUrl.trim(),
      };
      const preservedChambers =
        initial?.chambers && initial.chambers.length > 0
          ? [updatedPrimaryChamber, ...initial.chambers.slice(1)]
          : undefined;
      await onSubmit(
        {
          name: name.trim(),
          nameEn: nameEn.trim(),
          degrees: degrees.trim(),
          specialty: specialty.trim(),
          specialtyCategory,
          experience: experience.trim() || 'অভিজ্ঞ বিশেষজ্ঞ চিকিৎসক',
          workplace: workplace.trim() || 'রাজশাহী',
          chamber: chamber.trim(),
          roomNo: roomNo.trim(),
          location: location.trim(),
          area: area.trim() || 'লক্ষ্মীপুর',
          visitingHours: visitingHours.trim() || 'কল করে সময় নিশ্চিত করুন',
          visitingDays: visitingDays.trim() || 'শনি – বৃহঃ',
          ...(preservedChambers ? { chambers: preservedChambers } : {}),
          feeNew: feeNew.trim() || 'চেম্বারে যোগাযোগ সাপেক্ষে',
          feeFollowup: feeFollowup.trim(),
          serialPhone: serialPhone.trim(),
          whatsapp: whatsapp.trim(),
          mapUrl: mapUrl.trim(),
          photoUrl: photoUrl.trim(),
          gender,
          sourceNote: sourceNote.trim(),
          sourceUrl: sourceUrl.trim(),
          verifiedAt: initial?.verifiedAt || 'যাচাইকৃত',
        },
        mode === 'edit_request' ? requestNote.trim() : undefined
      );
      try {
        sessionStorage.removeItem(draftKey);
      } catch {
        // ignore
      }
      onClose();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'তথ্য সংরক্ষণ করা যায়নি।');
    } finally {
      setSubmitting(false);
    }
  }

  const titleText =
    mode === 'admin_edit'
      ? 'ডাক্তারের তথ্য সম্পাদনা (সুপার এডমিন)'
      : mode === 'edit_request'
      ? 'ডাক্তারের তথ্য সংশোধন আবেদন'
      : isAdmin
      ? 'নতুন বিশেষজ্ঞ ডাক্তার যুক্ত করুন (সুপার এডমিন)'
      : 'নতুন ডাক্তারের তথ্য জমা দিন';

  return (
    <div
      className="fixed inset-0 z-[72] flex items-end md:items-center justify-center bg-black/60 backdrop-blur-sm p-0 md:p-4 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label={titleText}
    >
      <div
        className="animate-sheet-up w-full max-w-full min-w-0 md:max-w-2xl max-h-[92dvh] flex flex-col rounded-t-3xl md:rounded-3xl bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#223330] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="shrink-0 px-4 sm:px-5 py-4 border-b border-slate-200 dark:border-[#223330] bg-gradient-to-r from-cyan-800 to-teal-700 text-white flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <ModalBackButton onClick={onClose} variant="onDark" />
            <span className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Stethoscope className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold truncate">{titleText}</h2>
              <p className="text-[11px] text-cyan-100 truncate">
                {mode === 'edit_request'
                  ? 'ভুল বা পুরোনো তথ্য সংশোধনের প্রস্তাব পাঠান — সুপার এডমিন যাচাই করে আপডেট করবেন।'
                  : 'ডাক্তারের সঠিক ডিগ্রি, অভিজ্ঞতা, চেম্বার, সময়সূচি ও ফি নির্ভুলভাবে লিখুন।'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4 text-sm">
          {restoredDraft && (
            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 px-3.5 py-2 flex items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
              <span>আপনার আগের অসমাপ্ত তথ্য অক্ষুণ্ণ রাখা হয়েছে।</span>
              <button
                type="button"
                onClick={clearDraftAndClose}
                className="font-bold underline shrink-0"
              >
                ড্রাফট বাদ দিন
              </button>
            </div>
          )}

          {mode === 'edit_request' && (
            <div className="rounded-2xl bg-cyan-50/80 dark:bg-cyan-950/25 border border-cyan-200 dark:border-cyan-800/60 p-3.5 space-y-1.5">
              <label className="block text-xs font-bold text-cyan-900 dark:text-cyan-200">
                কী সংশোধন প্রয়োজন? (আবশ্যক) *
              </label>
              <textarea
                rows={2}
                required
                value={requestNote}
                onChange={(e) => setRequestNote(e.target.value)}
                placeholder="যেমন: নতুন চেম্বার সময়সূচি বিকেল ৫টা থেকে ৮টা হয়েছে, অথবা নতুন ফি ৳১,০০০..."
                className="w-full rounded-xl border border-cyan-300 dark:border-cyan-700 bg-white dark:bg-[#0E1715] px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-cyan-600"
              />
            </div>
          )}

          {/* Photo upload + Gender */}
          <div className="flex flex-wrap items-center gap-4 p-3.5 rounded-2xl border border-slate-200 dark:border-[#243734] bg-slate-50/70 dark:bg-[#0F1817]">
            <div className="relative w-16 h-16 rounded-2xl overflow-hidden bg-cyan-100 dark:bg-cyan-950/60 flex items-center justify-center shrink-0 border border-cyan-200 dark:border-cyan-800">
              {photoUrl ? (
                <img
                  src={photoUrl}
                  alt="ডাক্তারের ছবি"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <Stethoscope className="w-7 h-7 text-cyan-700 dark:text-cyan-300" />
              )}
            </div>
            <div className="flex-1 min-w-[200px] space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handlePhotoUpload(e.target.files?.[0])}
                />
                <button
                  type="button"
                  disabled={photoBusy}
                  onClick={() => fileRef.current?.click()}
                  className="min-h-[34px] px-3 rounded-xl bg-cyan-700 hover:bg-cyan-800 text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  {photoBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
                  ছবি আপলোড করুন
                </button>
                {photoUrl && (
                  <button
                    type="button"
                    onClick={() => setPhotoUrl('')}
                    className="min-h-[34px] px-2.5 rounded-xl border border-rose-300 text-rose-600 text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    ছবি সরান
                  </button>
                )}
              </div>
              <input
                type="url"
                value={photoUrl.startsWith('data:') ? '' : photoUrl}
                onChange={(e) => setPhotoUrl(e.target.value)}
                placeholder="অথবা ছবির সরাসরি https:// লিংক পেস্ট করুন (ঐচ্ছিক)"
                className="w-full min-h-[34px] px-3 rounded-lg border border-slate-300 dark:border-[#243734] bg-white dark:bg-[#131E1C] text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1">ডাক্তারের পূর্ণ নাম (বাংলায়) *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="অধ্যাপক ডা. ..."
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-[#243734] bg-white dark:bg-[#0F1817] text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">ইংরেজি নাম (সার্চের জন্য)</label>
              <input
                type="text"
                value={nameEn}
                onChange={(e) => setNameEn(e.target.value)}
                placeholder="Prof. Dr. ..."
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-[#243734] bg-white dark:bg-[#0F1817] text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold mb-1">ডিগ্রি ও যোগ্যতা *</label>
              <input
                type="text"
                required
                value={degrees}
                onChange={(e) => setDegrees(e.target.value)}
                placeholder="MBBS, BCS (Health), FCPS / MD..."
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-[#243734] bg-white dark:bg-[#0F1817] text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">বিভাগ *</label>
              <select
                value={specialtyCategory}
                onChange={(e) => setSpecialtyCategory(e.target.value as DoctorCategory)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-[#243734] bg-white dark:bg-[#0F1817] text-xs"
              >
                {DOCTOR_CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold mb-1">কোন বিষয়ে বিশেষজ্ঞ *</label>
              <input
                type="text"
                required
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
                placeholder="হৃদরোগ ও মেডিসিন বিশেষজ্ঞ"
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-[#243734] bg-white dark:bg-[#0F1817] text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">পুরুষ / মহিলা</label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value === 'female' ? 'female' : 'male')}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-[#243734] bg-white dark:bg-[#0F1817] text-xs"
              >
                <option value="male">পুরুষ</option>
                <option value="female">মহিলা</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1">অভিজ্ঞতা</label>
              <input
                type="text"
                value={experience}
                onChange={(e) => setExperience(e.target.value)}
                placeholder="যেমন: ১৫+ বছর ক্লিনিক্যাল অভিজ্ঞতা"
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-[#243734] bg-white dark:bg-[#0F1817] text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">বর্তমান চাকুরিস্থল ও পদবি</label>
              <input
                type="text"
                value={workplace}
                onChange={(e) => setWorkplace(e.target.value)}
                placeholder="রাজশাহী মেডিকেল কলেজ ও হাসপাতাল"
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-[#243734] bg-white dark:bg-[#0F1817] text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold mb-1">চেম্বার / হাসপাতালের নাম *</label>
              <input
                type="text"
                required
                value={chamber}
                onChange={(e) => setChamber(e.target.value)}
                placeholder="পপুলার / ইবনে সিনা / ল্যাবএইড..."
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-[#243734] bg-white dark:bg-[#0F1817] text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">ফ্লোর / রুম নং</label>
              <input
                type="text"
                value={roomNo}
                onChange={(e) => setRoomNo(e.target.value)}
                placeholder="লেভেল-৭, রুম ৭১০"
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-[#243734] bg-white dark:bg-[#0F1817] text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1">এলাকা</label>
              <AreaSelect
                value={area}
                onChange={setArea}
                areas={areas}
                includeAllOption={false}
                className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-[#243734] bg-white dark:bg-[#0F1817] px-3 text-xs"
                inputClassName="w-full min-h-[42px] rounded-xl border border-teal-500 bg-white dark:bg-[#0F1817] px-3 text-xs"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold mb-1">বিস্তারিত লোকেশন / ঠিকানা *</label>
              <input
                type="text"
                required
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="বাড়ি নং, রোড ও পরিচিত চিহ্ন"
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-[#243734] bg-white dark:bg-[#0F1817] text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1">রোগী দেখার সময়সূচি</label>
              <input
                type="text"
                value={visitingHours}
                onChange={(e) => setVisitingHours(e.target.value)}
                placeholder="বিকেল ৪:০০ – রাত ৮:০০"
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-[#243734] bg-white dark:bg-[#0F1817] text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">রোগী দেখার বার ও বন্ধের দিন</label>
              <input
                type="text"
                value={visitingDays}
                onChange={(e) => setVisitingDays(e.target.value)}
                placeholder="শনি – বৃহঃ (শুক্রবার বন্ধ)"
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-[#243734] bg-white dark:bg-[#0F1817] text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1">নতুন রোগী ভিজিট ফি</label>
              <input
                type="text"
                value={feeNew}
                onChange={(e) => setFeeNew(e.target.value)}
                placeholder="৳১,০০০ বা চেম্বারে যোগাযোগ সাপেক্ষে"
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-[#243734] bg-white dark:bg-[#0F1817] text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">ফলো-আপ / রিপোর্ট ফি (ঐচ্ছিক)</label>
              <input
                type="text"
                value={feeFollowup}
                onChange={(e) => setFeeFollowup(e.target.value)}
                placeholder="৳৫০০ / ৳৬০০"
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-[#243734] bg-white dark:bg-[#0F1817] text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1">সিরিয়ালের নম্বর *</label>
              <input
                type="tel"
                required
                value={serialPhone}
                onChange={(e) => setSerialPhone(e.target.value)}
                placeholder="09610009636 / 017..."
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-[#243734] bg-white dark:bg-[#0F1817] text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">WhatsApp (ঐচ্ছিক)</label>
              <input
                type="tel"
                value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)}
                placeholder="01XXXXXXXXX"
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-[#243734] bg-white dark:bg-[#0F1817] text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Google Maps লিংক</label>
              <input
                type="url"
                value={mapUrl}
                onChange={(e) => setMapUrl(e.target.value)}
                placeholder="https://maps.google.com/..."
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-[#243734] bg-white dark:bg-[#0F1817] text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1">তথ্যের উৎস / নোট</label>
              <input
                type="text"
                value={sourceNote}
                onChange={(e) => setSourceNote(e.target.value)}
                placeholder="চেম্বার ওয়েবসাইট / হটলাইন থেকে যাচাইকৃত"
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-[#243734] bg-white dark:bg-[#0F1817] text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">উৎস ওয়েব লিংক (ঐচ্ছিক)</label>
              <input
                type="url"
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                placeholder="https://..."
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-[#243734] bg-white dark:bg-[#0F1817] text-xs"
              />
            </div>
          </div>

          {errMsg && (
            <p className="rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-800 px-3.5 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300">
              {errMsg}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-200 dark:border-[#223330]">
            <button
              type="button"
              onClick={clearDraftAndClose}
              className="min-h-[42px] px-4 rounded-xl border border-slate-300 dark:border-[#2B403C] text-xs font-semibold"
            >
              বাতিল
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="btn-cta-hover min-h-[42px] px-5 rounded-xl bg-cyan-700 hover:bg-cyan-800 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              {mode === 'admin_edit'
                ? 'পরিবর্তন সংরক্ষণ করুন'
                : mode === 'edit_request'
                ? 'সংশোধন প্রস্তাব জমা দিন'
                : isAdmin
                ? 'ডাক্তার যুক্ত করুন'
                : 'অনুমোদনের জন্য জমা দিন'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
