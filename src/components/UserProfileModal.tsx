import { useEffect, useRef, useState } from 'react';
import { sendEmailVerification } from 'firebase/auth';
import {
  BookOpen,
  Building2,
  Camera,
  Check,
  Clock,
  Crown,
  Edit3,
  FileText,
  LogOut,
  MailWarning,
  MapPin,
  MessageSquareText,
  Phone,
  RefreshCw,
  ShieldCheck,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  CATEGORY_LABELS,
  PAYMENT_METHOD_LABELS,
  PLAN_LABELS,
  PROFILE_EDIT_COOLDOWN_HOURS,
  PROFILE_EDIT_WINDOW_DAYS,
  PROFILE_MAX_EDITS_PER_WINDOW,
  RAJSHAHI_AREAS,
  STATUS_LABELS,
  toBengaliDigits,
  USER_PROFILE_ROLES,
  type AppTab,
  type EditRequest,
  type Institution,
  type ListingStatus,
  type PaymentRequest,
  type UserProfileData,
  type UserSubscription,
} from '../types';
import { compressImageToDataUrl } from '../utils/imageCompress';
import { AreaSelect } from './AreaSelect';
import { ModalBackButton } from './ModalBackButton';

export interface SaveProfileInput {
  displayName: string;
  photoUrl?: string;
  roleLabel?: string;
  area?: string;
  phone?: string;
  bio?: string;
}

interface Props {
  user: User;
  isAdmin: boolean;
  userProfile: UserProfileData | null;
  myInstitutions: Institution[];
  myEditRequests: EditRequest[];
  myPayments: PaymentRequest[];
  savedPapersCount?: number;
  subscription: UserSubscription | null;
  areas?: string[];
  onClose: () => void;
  onSaveProfile: (input: SaveProfileInput) => Promise<void>;
  onOpenAdmin: () => void;
  onOpenPayment: () => void;
  onOpenSupportChat?: () => void;
  onOpenLearningDashboard?: () => void;
  onNavigateTab?: (tab: AppTab) => void;
  unreadSupportCount?: number;
  onRequestEdit: (inst: Institution) => void;
  onRefreshUser?: () => void;
  onLogout: () => void;
}

const STATUS_CLASS: Record<ListingStatus, string> = {
  approved: 'text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40',
  pending: 'text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40',
  rejected: 'text-rose-800 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40',
};

function toMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (typeof ts === 'string') {
    const p = Date.parse(ts);
    return Number.isFinite(p) ? p : 0;
  }
  if (typeof ts === 'object') {
    const obj = ts as { toMillis?: () => number; seconds?: number };
    if (typeof obj.toMillis === 'function') return obj.toMillis();
    if (typeof obj.seconds === 'number') return obj.seconds * 1000;
  }
  return 0;
}

function formatDateBn(ms: number): string {
  try {
    return new Intl.DateTimeFormat('bn-BD', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleDateString();
  }
}

interface SavedProfileDraft {
  editing: boolean;
  displayName: string;
  photoUrl: string;
  roleLabel: string;
  area: string;
  phone: string;
  bio: string;
}

const profileEditDraftCache = new Map<string, SavedProfileDraft>();

export function UserProfileModal({
  user,
  isAdmin,
  userProfile,
  myInstitutions,
  myEditRequests,
  myPayments,
  savedPapersCount = 0,
  subscription,
  areas = RAJSHAHI_AREAS,
  onClose,
  onSaveProfile,
  onOpenAdmin,
  onOpenPayment,
  onOpenSupportChat,
  onOpenLearningDashboard,
  onNavigateTab,
  unreadSupportCount = 0,
  onRequestEdit,
  onRefreshUser,
  onLogout,
}: Props) {
  const effectiveName = (userProfile?.displayName || user.displayName || 'ব্যবহারকারী').trim();
  const effectivePhoto = userProfile?.photoUrl ?? user.photoURL ?? '';

  const [verifMsg, setVerifMsg] = useState('');
  const [verifBusy, setVerifBusy] = useState(false);

  const savedDraft = profileEditDraftCache.get(user.uid);
  const [editing, setEditing] = useState(Boolean(savedDraft?.editing));
  const [draftName, setDraftName] = useState(savedDraft?.displayName ?? effectiveName);
  const [draftPhoto, setDraftPhoto] = useState(savedDraft?.photoUrl ?? effectivePhoto);
  const [draftRole, setDraftRole] = useState(savedDraft?.roleLabel ?? (userProfile?.roleLabel || ''));
  const [draftArea, setDraftArea] = useState(savedDraft?.area ?? (userProfile?.area || ''));
  const [draftPhone, setDraftPhone] = useState(savedDraft?.phone ?? (userProfile?.phone || ''));
  const [draftBio, setDraftBio] = useState(savedDraft?.bio ?? (userProfile?.bio || ''));
  const [photoBusy, setPhotoBusy] = useState(false);
  const [saveBusy, setSaveBusy] = useState(false);
  const [profileErr, setProfileErr] = useState('');
  const [profileOk, setProfileOk] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (editing) {
      profileEditDraftCache.set(user.uid, {
        editing: true,
        displayName: draftName,
        photoUrl: draftPhoto,
        roleLabel: draftRole,
        area: draftArea,
        phone: draftPhone,
        bio: draftBio,
      });
    }
  }, [user.uid, editing, draftName, draftPhoto, draftRole, draftArea, draftPhone, draftBio]);

  const isProActive =
    subscription?.status === 'active' &&
    new Date(subscription.expiresAt).getTime() > Date.now();

  // Compute server-aligned edit quota for non-admin users
  const nowMs = Date.now();
  const windowMs = PROFILE_EDIT_WINDOW_DAYS * 24 * 60 * 60 * 1000;
  const cooldownMs = PROFILE_EDIT_COOLDOWN_HOURS * 60 * 60 * 1000;
  const windowStartMs = toMillis(userProfile?.windowStartAt);
  const lastEditMs = toMillis(userProfile?.lastEditedAt);
  const windowExpired = !windowStartMs || nowMs >= windowStartMs + windowMs;
  const usedEdits = windowExpired ? 0 : userProfile?.editCount || 0;
  const remainingEdits = Math.max(0, PROFILE_MAX_EDITS_PER_WINDOW - usedEdits);
  const nextWindowResetMs = windowStartMs ? windowStartMs + windowMs : 0;
  const nextCooldownMs = lastEditMs ? lastEditMs + cooldownMs : 0;
  const inCooldown = !isAdmin && !windowExpired && lastEditMs > 0 && nowMs < nextCooldownMs;
  const quotaExhausted = !isAdmin && !windowExpired && remainingEdits <= 0;
  const canEditNow = isAdmin || (user.emailVerified && !quotaExhausted && !inCooldown);

  function openEditForm() {
    const cached = profileEditDraftCache.get(user.uid);
    if (cached) {
      setDraftName(cached.displayName);
      setDraftPhoto(cached.photoUrl);
      setDraftRole(cached.roleLabel);
      setDraftArea(cached.area);
      setDraftPhone(cached.phone);
      setDraftBio(cached.bio);
    } else {
      setDraftName(effectiveName);
      setDraftPhoto(effectivePhoto);
      setDraftRole(userProfile?.roleLabel || '');
      setDraftArea(userProfile?.area || '');
      setDraftPhone(userProfile?.phone || '');
      setDraftBio(userProfile?.bio || '');
    }
    setProfileErr('');
    setProfileOk('');
    setEditing(true);
  }

  async function handlePhotoPick(file?: File | null) {
    if (!file) return;
    setPhotoBusy(true);
    setProfileErr('');
    try {
      const compressed = await compressImageToDataUrl(file, {
        maxSize: 320,
        quality: 0.78,
        maxChars: 95000,
      });
      setDraftPhoto(compressed);
    } catch (err) {
      setProfileErr(err instanceof Error ? err.message : 'ছবি প্রসেস করা যায়নি।');
    } finally {
      setPhotoBusy(false);
    }
  }

  async function handleProfileSubmit(e: React.FormEvent) {
    e.preventDefault();
    setProfileErr('');
    setProfileOk('');
    const cleanName = draftName.trim();
    if (cleanName.length < 2) {
      setProfileErr('নাম অন্তত ২ অক্ষরের হতে হবে।');
      return;
    }
    if (!isAdmin && !user.emailVerified) {
      setProfileErr('তথ্য পরিবর্তনের আগে অনুগ্রহ করে ইমেইল ভেরিফাই করুন।');
      return;
    }
    setSaveBusy(true);
    try {
      await onSaveProfile({
        displayName: cleanName.slice(0, 80),
        photoUrl: draftPhoto.trim(),
        roleLabel: draftRole.trim().slice(0, 40),
        area: draftArea.trim().slice(0, 80),
        phone: draftPhone.trim().slice(0, 24),
        bio: draftBio.trim().slice(0, 200),
      });
      profileEditDraftCache.delete(user.uid);
      setEditing(false);
      setProfileOk('আপনার প্রোফাইল তথ্য সফলভাবে আপডেট হয়েছে!');
    } catch (err) {
      setProfileErr(err instanceof Error ? err.message : 'প্রোফাইল আপডেট করা যায়নি।');
    } finally {
      setSaveBusy(false);
    }
  }

  async function handleResendVerification() {
    setVerifBusy(true);
    setVerifMsg('');
    try {
      await sendEmailVerification(user);
      setVerifMsg('ভেরিফিকেশন ইমেইল পাঠানো হয়েছে! ইনবক্স বা স্প্যাম ফোল্ডার চেক করে লিংকে ক্লিক করুন।');
    } catch {
      setVerifMsg('ইমেইল পাঠাতে কিছুক্ষণ অপেক্ষা করে আবার চেষ্টা করুন।');
    } finally {
      setVerifBusy(false);
    }
  }

  async function handleReloadVerification() {
    setVerifBusy(true);
    try {
      await user.reload();
      await user.getIdToken(true);
      if (user.emailVerified) {
        onRefreshUser?.();
        setVerifMsg('ইমেইল ভেরিফাইড হয়েছে! আপনার অ্যাকাউন্ট সক্রিয় হয়েছে।');
      } else {
        setVerifMsg('এখনো ভেরিফাই হয়নি। ইমেইলের লিংকে ক্লিক করে আবার চেষ্টা করুন।');
      }
    } catch {
      setVerifMsg('স্ট্যাটাস রিফ্রেশ করা যায়নি।');
    } finally {
      setVerifBusy(false);
    }
  }

  const inputCls =
    'w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#0F1817] px-3 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/55 backdrop-blur-sm p-0 md:p-6 overflow-hidden"
      role="dialog"
      aria-modal="true"
    >
      <div
        className="animate-sheet-up w-full max-w-full min-w-0 md:max-w-2xl max-h-[92dvh] overflow-y-auto overflow-x-hidden rounded-t-3xl md:rounded-3xl bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#223330]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sticky Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-2 px-4 sm:px-5 py-4 bg-white/95 dark:bg-[#131E1C]/95 backdrop-blur border-b border-slate-200 dark:border-[#223330]">
          <div className="flex items-center gap-2.5 min-w-0">
            <ModalBackButton
              onClick={() => {
                if (editing) {
                  profileEditDraftCache.set(user.uid, {
                    editing: false,
                    displayName: draftName,
                    photoUrl: draftPhoto,
                    roleLabel: draftRole,
                    area: draftArea,
                    phone: draftPhone,
                    bio: draftBio,
                  });
                  setEditing(false);
                } else {
                  onClose();
                }
              }}
            />
            {effectivePhoto ? (
              <img
                src={effectivePhoto}
                alt={effectiveName}
                referrerPolicy="no-referrer"
                className={`w-12 h-12 rounded-full object-cover ring-2 shrink-0 ${
                  isAdmin ? 'ring-amber-400' : 'ring-teal-600/40'
                }`}
              />
            ) : (
              <div className="w-12 h-12 rounded-full bg-gradient-to-br from-teal-700 to-emerald-600 text-white font-bold text-lg flex items-center justify-center shrink-0">
                {effectiveName[0] || 'U'}
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="text-base font-bold truncate">{effectiveName}</p>
                {isAdmin && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gradient-to-r from-amber-50 to-amber-100/80 dark:from-amber-950/70 dark:to-amber-900/50 border border-amber-300/80 dark:border-amber-600/50 text-amber-800 dark:text-amber-200 text-[10.5px] font-bold tracking-tight shadow-[0_1px_2px_rgba(245,158,11,0.12)] shrink-0">
                    <ShieldCheck className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
                    সুপার এডমিন
                  </span>
                )}
                {!isAdmin && userProfile?.roleLabel && (
                  <span className="px-2 py-0.5 rounded-md bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-200 text-[10px] font-semibold">
                    {userProfile.roleLabel}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{user.email}</p>
              {(userProfile?.area || userProfile?.bio) && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5 flex items-center gap-1">
                  {userProfile?.area && (
                    <span className="inline-flex items-center gap-0.5">
                      <MapPin className="w-3 h-3 shrink-0" />
                      {userProfile.area}
                    </span>
                  )}
                  {userProfile?.area && userProfile?.bio && <span>·</span>}
                  {userProfile?.bio && <span className="truncate">{userProfile.bio}</span>}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-[#1C2B28] shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {!user.emailVerified && (
            <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800/70 p-4 space-y-2.5">
              <div className="flex items-start gap-2.5 text-amber-900 dark:text-amber-200">
                <MailWarning className="w-5 h-5 shrink-0 mt-0.5" />
                <div className="space-y-1 text-xs leading-relaxed">
                  <p className="font-bold">আপনার ইমেইল এখনো ভেরিফাই হয়নি</p>
                  <p>
                    তথ্য যোগ, রিভিউ ও প্রোফাইল আপডেট সুবিধা পেতে ইমেইলের ভেরিফিকেশন লিংকে ক্লিক করুন।
                  </p>
                </div>
              </div>
              {verifMsg && (
                <p className="text-[11px] font-medium text-teal-800 dark:text-teal-300">{verifMsg}</p>
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={verifBusy}
                  onClick={() => void handleResendVerification()}
                  className="min-h-[36px] px-3 rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-xs font-bold"
                >
                  ভেরিফিকেশন লিংক পাঠান
                </button>
                <button
                  type="button"
                  disabled={verifBusy}
                  onClick={() => void handleReloadVerification()}
                  className="min-h-[36px] px-3 rounded-lg border border-amber-400 text-amber-900 dark:text-amber-200 text-xs font-semibold inline-flex items-center gap-1"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  যাচাই রিফ্রেশ
                </button>
              </div>
            </div>
          )}

          {profileOk && (
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 px-3.5 py-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              <span>{profileOk}</span>
            </div>
          )}

          {/* Account Summary Strip (shown for regular users only; Super Admin has a compact header badge) */}
          {!isAdmin && (
            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="rounded-2xl bg-slate-50 dark:bg-[#0E1715] border border-slate-200 dark:border-[#223330] p-3">
                <p className="text-lg font-extrabold tabular-nums text-teal-700 dark:text-teal-300">
                  {toBengaliDigits(myInstitutions.length)}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">আমার আবেদন</p>
              </div>
              <div className="rounded-2xl bg-slate-50 dark:bg-[#0E1715] border border-slate-200 dark:border-[#223330] p-3">
                <p className="text-lg font-extrabold tabular-nums text-blue-700 dark:text-blue-300">
                  {toBengaliDigits(savedPapersCount)}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">সংরক্ষিত প্রশ্ন</p>
              </div>
              <div className="rounded-2xl bg-slate-50 dark:bg-[#0E1715] border border-slate-200 dark:border-[#223330] p-3">
                <p
                  className={`text-sm font-extrabold mt-0.5 ${
                    isProActive
                      ? 'text-emerald-700 dark:text-emerald-300'
                      : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {isProActive ? 'প্রো চালু' : 'সাধারণ'}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">অ্যাকাউন্ট</p>
              </div>
            </div>
          )}

          {/* Primary Actions */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => (editing ? setEditing(false) : openEditForm())}
              className="min-h-[40px] px-3.5 rounded-xl bg-slate-900 dark:bg-teal-600 hover:bg-slate-800 dark:hover:bg-teal-500 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Edit3 className="w-3.5 h-3.5" />
              {editing ? 'এডিট বন্ধ করুন' : 'প্রোফাইল এডিট করুন'}
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAdmin();
                }}
                className="min-h-[40px] px-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5"
              >
                <ShieldCheck className="w-4 h-4" />
                এডমিন প্যানেল
              </button>
            )}
            {!isAdmin && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenPayment();
                }}
                className="min-h-[40px] px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Crown className="w-3.5 h-3.5" />
                {isProActive ? 'প্রো প্ল্যান' : 'প্রো প্ল্যান নিন'}
              </button>
            )}
            {onOpenSupportChat && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSupportChat();
                }}
                className="min-h-[40px] px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <MessageSquareText className="w-3.5 h-3.5" />
                {isAdmin ? 'হেল্প ইনবক্স' : 'লাইভ হেল্প চ্যাট'}
                {unreadSupportCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold tabular-nums">
                    {toBengaliDigits(unreadSupportCount)}
                  </span>
                )}
              </button>
            )}
            {!isAdmin && onOpenLearningDashboard && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenLearningDashboard();
                }}
                className="min-h-[40px] px-3.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <BookOpen className="w-3.5 h-3.5" />
                লার্নিং ড্যাশবোর্ড
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onClose();
                onLogout();
              }}
              className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 dark:border-[#2B403C] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-[#1C2B28]"
            >
              <LogOut className="w-3.5 h-3.5" />
              লগআউট
            </button>
          </div>

          {/* Editable Personal Profile Form (time-limited for non-admin users) */}
          {editing && (
            <form
              onSubmit={handleProfileSubmit}
              className="rounded-2xl border border-teal-200 dark:border-teal-900/60 bg-teal-50/40 dark:bg-[#0E1715] p-4 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold flex items-center gap-1.5 text-slate-900 dark:text-white">
                  <UserIcon className="w-4 h-4 text-teal-700 dark:text-teal-300" />
                  ব্যক্তিগত তথ্য ও ছবি পরিবর্তন
                </h3>
                {isAdmin ? (
                  <span className="px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 text-[10px] font-bold">
                    সীমাহীন এডিট
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#223330] text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                    <Clock className="w-3 h-3" />
                    {toBengaliDigits(PROFILE_EDIT_WINDOW_DAYS)} দিনে বাকি {toBengaliDigits(remainingEdits)}/{toBengaliDigits(PROFILE_MAX_EDITS_PER_WINDOW)} বার
                  </span>
                )}
              </div>

              {!isAdmin && (quotaExhausted || inCooldown) && (
                <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 px-3 py-2 text-[11px] text-amber-900 dark:text-amber-200 leading-relaxed">
                  {quotaExhausted
                    ? `গত ${toBengaliDigits(PROFILE_EDIT_WINDOW_DAYS)} দিনে সর্বোচ্চ ${toBengaliDigits(PROFILE_MAX_EDITS_PER_WINDOW)} বার পরিবর্তন সম্পন্ন হয়েছে। আবার পরিবর্তন করতে পারবেন ${formatDateBn(nextWindowResetMs)} তারিখের পরে।`
                    : `দুটি পরিবর্তনের মধ্যে কমপক্ষে ${toBengaliDigits(PROFILE_EDIT_COOLDOWN_HOURS)} ঘণ্টা বিরতি প্রয়োজন। আবার চেষ্টা করুন ${formatDateBn(nextCooldownMs)} তারিখের পরে।`}
                </div>
              )}

              {/* Photo Picker */}
              <div className="flex items-center gap-4">
                {draftPhoto ? (
                  <img
                    src={draftPhoto}
                    alt="প্রোফাইল প্রিভিউ"
                    referrerPolicy="no-referrer"
                    className="w-16 h-16 rounded-full object-cover ring-2 ring-teal-600/40 shrink-0"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-full bg-teal-700 text-white font-bold text-xl flex items-center justify-center shrink-0">
                    {(draftName || 'U')[0]}
                  </div>
                )}
                <div className="space-y-1.5">
                  <div className="flex flex-wrap gap-2">
                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        void handlePhotoPick(e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      disabled={photoBusy || !canEditNow}
                      onClick={() => fileRef.current?.click()}
                      className="min-h-[36px] px-3 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      {photoBusy ? 'প্রসেস হচ্ছে...' : 'ছবি পরিবর্তন'}
                    </button>
                    {draftPhoto && (
                      <button
                        type="button"
                        disabled={!canEditNow}
                        onClick={() => setDraftPhoto('')}
                        className="min-h-[36px] px-2.5 rounded-lg border border-slate-300 dark:border-[#2B403C] text-xs font-semibold inline-flex items-center gap-1 text-rose-700 dark:text-rose-300 disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        সরান
                      </button>
                    )}
                  </div>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">
                    JPG, PNG বা WebP (স্বয়ংক্রিয়ভাবে ছোট ও নিরাপদ সাইজে সংরক্ষিত হবে)
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">প্রদর্শিত নাম *</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    disabled={!canEditNow}
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">পরিচয় / ভূমিকা (ঐচ্ছিক)</label>
                  <select
                    disabled={!canEditNow}
                    value={draftRole}
                    onChange={(e) => setDraftRole(e.target.value)}
                    className={inputCls}
                  >
                    <option value="">নির্বাচন করুন</option>
                    {USER_PROFILE_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">এলাকা (ঐচ্ছিক)</label>
                  <AreaSelect
                    disabled={!canEditNow}
                    value={draftArea}
                    onChange={setDraftArea}
                    areas={areas}
                    includeEmptyOption
                    emptyOptionLabel="নির্বাচন করুন"
                    ariaLabel="এলাকা নির্বাচন করুন"
                    className={inputCls}
                    inputClassName={inputCls}
                    placeholder="নতুন এলাকার নাম লিখুন..."
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">মোবাইল নম্বর (ঐচ্ছিক)</label>
                  <input
                    type="tel"
                    maxLength={24}
                    disabled={!canEditNow}
                    value={draftPhone}
                    onChange={(e) => setDraftPhone(e.target.value)}
                    placeholder="01XXXXXXXXX"
                    className={inputCls}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold mb-1">সংক্ষিপ্ত পরিচয় / লক্ষ্য (ঐচ্ছিক)</label>
                  <input
                    type="text"
                    maxLength={200}
                    disabled={!canEditNow}
                    value={draftBio}
                    onChange={(e) => setDraftBio(e.target.value)}
                    placeholder="যেমন: এইচএসসি পরীক্ষার্থী, রাজশাহী কলেজ"
                    className={inputCls}
                  />
                </div>
              </div>

              {profileErr && (
                <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">{profileErr}</p>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="submit"
                  disabled={saveBusy || photoBusy || !canEditNow}
                  className="min-h-[40px] px-5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white text-xs font-bold"
                >
                  {saveBusy ? 'সংরক্ষণ হচ্ছে...' : 'পরিবর্তন সেভ করুন'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    profileEditDraftCache.delete(user.uid);
                    setEditing(false);
                  }}
                  className="min-h-[40px] px-4 rounded-xl border border-slate-300 dark:border-[#2B403C] text-xs font-semibold"
                >
                  বাতিল
                </button>
              </div>
            </form>
          )}

          {/* Optional Personal Info Readout (only when set) */}
          {!editing && (userProfile?.phone || userProfile?.area || userProfile?.bio) && (
            <section className="rounded-2xl border border-slate-200 dark:border-[#223330] bg-slate-50/70 dark:bg-[#0E1715] p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              {userProfile?.area && (
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
                  <MapPin className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                  <span>এলাকা: <strong>{userProfile.area}</strong></span>
                </div>
              )}
              {userProfile?.phone && (
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200 tabular-nums">
                  <Phone className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                  <span>মোবাইল: <strong>{userProfile.phone}</strong></span>
                </div>
              )}
              {userProfile?.bio && (
                <div className="sm:col-span-2 text-slate-600 dark:text-slate-300">
                  {userProfile.bio}
                </div>
              )}
            </section>
          )}

          {/* Useful Quick Shortcuts (regular users only) */}
          {!isAdmin && onNavigateTab && (
            <section className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigateTab('generator');
                }}
                className="rounded-2xl border border-blue-200 dark:border-blue-900/50 bg-blue-50/70 dark:bg-blue-950/25 p-3 text-left flex items-center gap-2.5 hover:border-blue-400 transition-colors"
              >
                <span className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
                  <FileText className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 dark:text-white truncate">প্রশ্নপত্র তৈরি</p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">সংরক্ষিত: {toBengaliDigits(savedPapersCount)}টি</p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigateTab('notes');
                }}
                className="rounded-2xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/70 dark:bg-emerald-950/25 p-3 text-left flex items-center gap-2.5 hover:border-emerald-400 transition-colors"
              >
                <span className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <BookOpen className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 dark:text-white truncate">নোটস ও শীট</p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">PDF ডাউনলোড ও পড়া</p>
                </div>
              </button>
            </section>
          )}

          {/* My Institutions / Applications */}
          <section className="space-y-2.5">
            <h3 className="text-sm font-bold flex items-center gap-1.5">
              <Building2 className="w-4 h-4 text-teal-700 dark:text-teal-300" />
              আমার প্রতিষ্ঠান / শিক্ষক আবেদন ({toBengaliDigits(myInstitutions.length)})
            </h3>
            {myInstitutions.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 rounded-xl border border-dashed border-slate-300 dark:border-[#2B403C] p-4">
                আপনি এখনো কোনো প্রতিষ্ঠান বা শিক্ষকের তথ্য যুক্ত করেননি।
              </p>
            ) : (
              <div className="space-y-2.5">
                {myInstitutions.map((inst) => {
                  const st: ListingStatus = inst.status || 'approved';
                  return (
                    <div
                      key={inst.id}
                      className="rounded-xl border border-slate-200 dark:border-[#223330] p-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold truncate">{inst.name}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {CATEGORY_LABELS[inst.category]} · {inst.area}
                        </p>
                        <span className={`inline-block mt-1.5 px-2 py-0.5 rounded-lg text-[11px] font-semibold ${STATUS_CLASS[st]}`}>
                          {STATUS_LABELS[st]}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onRequestEdit(inst);
                        }}
                        className="min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-[#2B403C] text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 hover:bg-slate-50 dark:hover:bg-[#1C2B28]"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        এডিট রিকোয়েস্ট
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* My Edit Requests */}
          {myEditRequests.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-sm font-bold">আমার পাঠানো এডিট রিকোয়েস্ট</h3>
              <div className="space-y-2">
                {myEditRequests.map((req) => (
                  <div
                    key={req.id}
                    className="rounded-xl border border-slate-200 dark:border-[#223330] p-3 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-bold truncate">{req.institutionName}</p>
                      {req.note && <p className="text-slate-500 dark:text-slate-400 truncate mt-0.5">{req.note}</p>}
                    </div>
                    <span className={`px-2 py-0.5 rounded-lg font-semibold shrink-0 ${STATUS_CLASS[req.status]}`}>
                      {STATUS_LABELS[req.status]}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* My Payments */}
          {myPayments.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-sm font-bold">পেমেন্ট ইতিহাস</h3>
              <div className="space-y-2">
                {myPayments.map((pay) => (
                  <div
                    key={pay.id}
                    className="rounded-xl border border-slate-200 dark:border-[#223330] p-3 flex items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <p className="font-bold">
                        {PLAN_LABELS[pay.planId]} · ৳{toBengaliDigits(pay.amount)} ({PAYMENT_METHOD_LABELS[pay.method].split(' ')[0]})
                      </p>
                      <p className="text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                        TrxID: {pay.trxId} · {pay.senderNumber}
                      </p>
                    </div>
                    <span className={`px-2 py-0.5 rounded-lg font-semibold shrink-0 ${STATUS_CLASS[pay.status]}`}>
                      {STATUS_LABELS[pay.status]}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
