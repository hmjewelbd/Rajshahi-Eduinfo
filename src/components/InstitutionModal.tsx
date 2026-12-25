import { useEffect, useState } from 'react';
import { ModalBackButton } from './ModalBackButton';
import {
  CheckCircle2,
  Clock,
  Edit3,
  ExternalLink,
  GitCompareArrows,
  MapPin,
  MessageCircle,
  Phone,
  Star,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  buildMapsUrl,
  buildWhatsAppUrl,
  CATEGORY_LABELS,
  formatTaka,
  STATUS_LABELS,
  toBengaliDigits,
  type Institution,
  type Review,
} from '../types';
import { getInstitutionImage } from '../data/seedData';

interface Props {
  institution: Institution;
  reviews: Review[];
  isCompared: boolean;
  canDeleteInstitution: boolean;
  user: User | null;
  isAdmin: boolean;
  onClose: () => void;
  onToggleCompare: (id: string) => void;
  onAddReview: (institutionId: string, rating: number, comment: string) => Promise<void>;
  onDeleteReview: (reviewId: string) => Promise<void>;
  onDeleteInstitution: (id: string) => Promise<void>;
  onAdminEdit: (institution: Institution) => void;
  onRequestEdit: (institution: Institution) => void;
  onPromoteSample?: (institution: Institution) => Promise<void>;
  onRequireLogin: () => void;
}

const institutionReviewDrafts = new Map<string, { rating: number; comment: string }>();

export function InstitutionModal({
  institution,
  reviews,
  isCompared,
  canDeleteInstitution,
  user,
  isAdmin,
  onClose,
  onToggleCompare,
  onAddReview,
  onDeleteReview,
  onDeleteInstitution,
  onAdminEdit,
  onRequestEdit,
  onPromoteSample,
}: Props) {
  const [rating, setRating] = useState(() => institutionReviewDrafts.get(institution.id)?.rating ?? 5);
  const [comment, setComment] = useState(() => institutionReviewDrafts.get(institution.id)?.comment ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    if (comment.trim().length > 0 || rating !== 5) {
      institutionReviewDrafts.set(institution.id, { rating, comment });
    } else {
      institutionReviewDrafts.delete(institution.id);
    }
  }, [institution.id, rating, comment]);

  const avgRating =
    reviews.length > 0
      ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
      : 0;

  const mapHref = buildMapsUrl(institution.name, institution.area, institution.mapUrl);
  const waHref = buildWhatsAppUrl(
    institution.whatsapp || institution.phone,
    `আসসালামু আলাইকুম, Rajshahi Edu Hub থেকে ${institution.name} সম্পর্কে জানতে চাই।`
  );
  const coverSrc =
    institution.institutionPhoto || getInstitutionImage(institution.imageKey, institution.category);

  async function handleSubmitReview(e: React.FormEvent) {
    e.preventDefault();
    const clean = comment.trim();
    if (clean.length < 2) {
      setError('অনুগ্রহ করে সংক্ষিপ্ত একটি মতামত লিখুন।');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      await onAddReview(institution.id, rating, clean);
      institutionReviewDrafts.delete(institution.id);
      setComment('');
      setRating(5);
    } catch {
      setError('রিভিউ জমা দিতে সমস্যা হয়েছে। আবার চেষ্টা করুন।');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/55 backdrop-blur-sm p-0 md:p-6 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="institution-modal-title"
    >
      <div
        className="animate-sheet-up relative w-full max-w-full min-w-0 md:max-w-2xl max-h-[92dvh] overflow-y-auto overflow-x-hidden rounded-t-3xl md:rounded-3xl bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#223330] text-slate-900 dark:text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="md:hidden pt-3 pb-1 flex justify-center">
          <span className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-600" />
        </div>

        <div className="relative h-52 md:h-60 w-full overflow-hidden bg-teal-950/20">
          {!imgFailed ? (
            <img
              src={coverSrc}
              alt={institution.name}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="h-full w-full flex items-center justify-center bg-gradient-to-br from-teal-800 to-emerald-950 text-white/80 font-display text-xl px-6 text-center">
              {institution.name}
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/82 via-black/30 to-transparent" />
          <ModalBackButton
            variant="overlay"
            onClick={onClose}
            className="absolute top-3 left-3 min-h-[44px] min-w-[44px]"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="absolute top-3 right-3 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-black/50 text-white hover:bg-black/70 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>

          {/* Head Teacher / Sir round corner photo */}
          {institution.headTeacherPhoto && (
            <img
              src={institution.headTeacherPhoto}
              alt={institution.headTeacher}
              title={institution.headTeacher}
              className="absolute bottom-4 right-4 w-16 h-16 md:w-20 md:h-20 rounded-full object-cover ring-3 ring-white shadow-lg bg-white"
            />
          )}

          <div className={`absolute bottom-4 left-5 ${institution.headTeacherPhoto ? 'right-24 md:right-28' : 'right-5'} text-white`}>
            <div className="flex flex-wrap items-center gap-x-2 text-xs text-white/85 mb-1">
              <span>{CATEGORY_LABELS[institution.category]}</span>
              <span aria-hidden="true">·</span>
              <span>{institution.area}, রাজশাহী</span>
              {institution.status && institution.status !== 'approved' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-300 font-semibold">{STATUS_LABELS[institution.status]}</span>
                </>
              )}
              {avgRating > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 tabular-nums text-amber-300 font-semibold">
                    <Star className="w-3.5 h-3.5 fill-amber-300" />
                    {toBengaliDigits(avgRating.toFixed(1))} ({toBengaliDigits(reviews.length)} রিভিউ)
                  </span>
                </>
              )}
            </div>
            <h2 id="institution-modal-title" className="text-xl md:text-2xl font-bold leading-snug">
              {institution.name}
            </h2>
          </div>
        </div>

        <div className="p-5 md:p-6 space-y-6">
          {/* Quick Actions: Call, WhatsApp, Map, Compare */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <a
              href={`tel:${institution.phone.replace(/\s+/g, '')}`}
              className="btn-cta-hover min-h-[44px] px-3 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Phone className="w-4 h-4 shrink-0" />
              কল করুন
            </a>
            {waHref && (
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-wa-hover min-h-[44px] px-3 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                WhatsApp
              </a>
            )}
            <a
              href={mapHref}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-map-hover min-h-[44px] px-3 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <ExternalLink className="w-4 h-4 shrink-0" />
              Google Map
            </a>
            <button
              type="button"
              onClick={() => onToggleCompare(institution.id)}
              className={`btn-cmp-hover min-h-[44px] px-3 py-2.5 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap border ${
                isCompared
                  ? 'bg-amber-600 text-white border-amber-600 hover:bg-amber-700'
                  : 'border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-200 hover:bg-amber-50 dark:hover:bg-amber-950/30'
              }`}
            >
              <GitCompareArrows className="w-4 h-4 shrink-0" />
              {isCompared ? 'তুলনায় যুক্ত' : 'তুলনা'}
            </button>
          </div>

          {institution.isSample && (
            <p className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 rounded-xl px-3.5 py-2.5">
              এটি একটি প্রারম্ভিক নমুনা তথ্য। ভর্তি বা যোগাযোগের আগে সরাসরি প্রতিষ্ঠানে যাচাই করুন অথবা “প্রতিষ্ঠান যোগ করুন” থেকে হালনাগাদ তথ্য দিন।
            </p>
          )}

          {/* Key Info Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-4 gap-x-6 border-y border-slate-200 dark:border-[#223330] py-5 text-sm">
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">কোর্স / মাসিক ফি</p>
              <p className="font-bold text-base text-teal-800 dark:text-teal-300 tabular-nums mt-0.5">
                {formatTaka(institution.courseFee)}
                {institution.feeLabel ? (
                  <span className="font-normal text-xs text-slate-500 dark:text-slate-400 ml-1.5">
                    · {institution.feeLabel}
                  </span>
                ) : null}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">ঘণ্টাভিত্তিক / প্রাইভেট ফি</p>
              <p className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
                {institution.hourlyFee && institution.hourlyFee > 0
                  ? `${formatTaka(institution.hourlyFee)} / ঘণ্টা`
                  : institution.hourlyNote || 'প্রযোজ্য নয়'}
              </p>
              {institution.hourlyFee && institution.hourlyFee > 0 && institution.hourlyNote && (
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{institution.hourlyNote}</p>
              )}
            </div>
            <div className="flex items-start gap-2.5">
              <UserCheck className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">শিক্ষক / প্রতিষ্ঠান প্রধান</p>
                <p className="font-medium mt-0.5">{institution.headTeacher}</p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <MapPin className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">সম্পূর্ণ ঠিকানা</p>
                <p className="font-medium mt-0.5">{institution.address}</p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Users className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">ব্যাচ সাইজ ও ধরন</p>
                <p className="font-medium mt-0.5">
                  {[institution.batchSize, institution.studyType].filter(Boolean).join(' · ') || 'উল্লেখ নেই'}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <Clock className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">ক্লাসের সময়সূচি</p>
                <p className="font-medium mt-0.5">{institution.schedule || 'প্রতিষ্ঠানে যোগাযোগ করুন'}</p>
              </div>
            </div>
          </div>

          {/* Multiple Batches, Separate Schedules & Fees */}
          {institution.batches && institution.batches.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="text-sm font-bold flex items-center gap-1.5 text-teal-900 dark:text-teal-200">
                <Clock className="w-4 h-4 text-teal-700 dark:text-teal-300" />
                চলমান ব্যাচ, আলাদা সময়সূচি ও ফি ({toBengaliDigits(institution.batches.length)}টি ব্যাচ)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {institution.batches.map((b, idx) => (
                  <div
                    key={`${b.name}-${idx}`}
                    className="rounded-xl border border-teal-200/80 dark:border-teal-900/60 bg-teal-50/45 dark:bg-teal-950/20 p-3 space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-slate-900 dark:text-slate-100 leading-snug">
                          {b.name}
                        </p>
                        {b.level && (
                          <p className="text-[11px] text-teal-800 dark:text-teal-300 font-medium">
                            {b.level}
                          </p>
                        )}
                      </div>
                      <span className="shrink-0 px-2 py-0.5 rounded-lg bg-teal-700 text-white text-[11px] font-bold tabular-nums">
                        {b.fee && b.fee > 0 ? formatTaka(b.fee) : 'আলোচনা সাপেক্ষে'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                      {b.schedule}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {b.feeLabel && <span>{b.feeLabel}</span>}
                      {b.seatInfo && <span>· {b.seatInfo}</span>}
                      {b.teacher && <span>· শিক্ষক: {b.teacher}</span>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Mobile / WhatsApp & Role-Gated Edit/Delete Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <div>
              <span className="text-slate-500 dark:text-slate-400">WhatsApp / মোবাইল: </span>
              <span className="font-semibold tabular-nums">{institution.whatsapp || institution.phone}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onAdminEdit(institution);
                  }}
                  className="min-h-[38px] px-3 rounded-lg border border-teal-600 text-teal-700 dark:text-teal-300 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-teal-50 dark:hover:bg-teal-950/40"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  এডিট করুন
                </button>
              )}
              {isAdmin && institution.isSample && onPromoteSample && (
                <button
                  type="button"
                  onClick={async () => {
                    await onPromoteSample(institution);
                  }}
                  className="min-h-[38px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  জেনুইন করুন
                </button>
              )}
              {!institution.isSample && user && !isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onRequestEdit(institution);
                  }}
                  className="min-h-[38px] px-3 rounded-lg border border-amber-500 text-amber-800 dark:text-amber-300 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-amber-50 dark:hover:bg-amber-950/40"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  এডিট রিকোয়েস্ট
                </button>
              )}
              {canDeleteInstitution && (
                <button
                  type="button"
                  onClick={() => onDeleteInstitution(institution.id)}
                  className="min-h-[38px] px-3 rounded-lg text-xs font-semibold text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center gap-1.5 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  মুছুন
                </button>
              )}
            </div>
          </div>

          {institution.description && (
            <div>
              <h3 className="text-sm font-bold mb-1.5">বিস্তারিত পরিচিতি</h3>
              <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                {institution.description}
              </p>
            </div>
          )}

          {institution.subjects && institution.subjects.length > 0 && (
            <div>
              <h3 className="text-sm font-bold mb-1.5">পাঠদানকৃত বিষয় / বিভাগ</h3>
              <p className="text-sm text-slate-700 dark:text-slate-300">
                {institution.subjects.join(' · ')}
              </p>
            </div>
          )}

          {institution.specialties && institution.specialties.length > 0 && (
            <div>
              <h3 className="text-sm font-bold mb-1.5">বিশেষত্ব</h3>
              <p className="text-sm text-teal-800 dark:text-teal-300 font-medium">
                {institution.specialties.join(' · ')}
              </p>
            </div>
          )}

          {institution.facilities && institution.facilities.length > 0 && (
            <div>
              <h3 className="text-sm font-bold mb-1.5">সুযোগ-সুবিধাসমূহ</h3>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-sm text-slate-700 dark:text-slate-300">
                {institution.facilities.map((fac, idx) => (
                  <li key={`${fac}-${idx}`} className="flex items-center gap-2">
                    <span className="text-teal-700 dark:text-teal-400 font-bold">✓</span>
                    <span>{fac}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Reviews Section */}
          <div className="pt-4 border-t border-slate-200 dark:border-[#223330] space-y-4">
            <div className="flex items-baseline justify-between">
              <h3 className="text-base font-bold">রিভিউ ও রেটিং</h3>
              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                মোট {toBengaliDigits(reviews.length)}টি মতামত
              </span>
            </div>

            <form onSubmit={handleSubmitReview} className="space-y-3 pb-4 border-b border-slate-200 dark:border-[#223330]">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">আপনার রেটিং:</span>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setRating(num)}
                      aria-label={`${toBengaliDigits(num)} স্টার`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-[#1C2B28] transition-colors"
                    >
                      <Star
                        className={`w-5 h-5 ${
                          num <= rating
                            ? 'text-amber-500 fill-amber-500'
                            : 'text-slate-300 dark:text-slate-600'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>
              <textarea
                rows={3}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                maxLength={1000}
                placeholder="এই প্রতিষ্ঠানের পড়াশোনার মান, শিক্ষক ও পরিবেশ সম্পর্কে আপনার অভিজ্ঞতা লিখুন..."
                className="w-full rounded-xl border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#0F1817] px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
              {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
              <div className="flex flex-wrap items-center justify-between gap-2">
                {!user ? (
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    লগিন ছাড়া দিলে রিভিউটি এই ডিভাইসে সংরক্ষিত হবে।
                  </span>
                ) : (
                  <span />
                )}
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors"
                >
                  {submitting ? 'জমা হচ্ছে...' : 'রিভিউ জমা দিন'}
                </button>
              </div>
            </form>

            {reviews.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-3">
                এখনো কোনো রিভিউ দেওয়া হয়নি। প্রথম রিভিউটি আপনিই দিন।
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-[#1F2F2C]">
                {reviews.map((rev) => {
                  const canDelete =
                    rev.id.startsWith('local-') ||
                    (!rev.id.startsWith('sample-') &&
                      Boolean(user && (rev.authorId === user.uid || isAdmin)));
                  return (
                    <div key={rev.id} className="py-3.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                            {rev.authorName}
                          </span>
                          <span aria-hidden="true" className="text-slate-400">·</span>
                          <span className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-400 font-semibold tabular-nums">
                            <Star className="w-3.5 h-3.5 fill-current" />
                            {toBengaliDigits(rev.rating)}
                          </span>
                          {rev.createdAtLabel && (
                            <>
                              <span aria-hidden="true" className="text-slate-400">·</span>
                              <span className="text-slate-500 dark:text-slate-400">{rev.createdAtLabel}</span>
                            </>
                          )}
                        </div>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => onDeleteReview(rev.id)}
                            aria-label="রিভিউ মুছুন"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                      <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                        {rev.comment}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
