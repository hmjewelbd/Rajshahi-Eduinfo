import { Building2, Crown, Edit3, LogOut, MessageSquareText, ShieldCheck, X } from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  CATEGORY_LABELS,
  PAYMENT_METHOD_LABELS,
  PLAN_LABELS,
  STATUS_LABELS,
  toBengaliDigits,
  type EditRequest,
  type Institution,
  type ListingStatus,
  type PaymentRequest,
  type UserSubscription,
} from '../types';

interface Props {
  user: User;
  isAdmin: boolean;
  myInstitutions: Institution[];
  myEditRequests: EditRequest[];
  myPayments: PaymentRequest[];
  subscription: UserSubscription | null;
  onClose: () => void;
  onOpenAdmin: () => void;
  onOpenPayment: () => void;
  onOpenSupportChat?: () => void;
  unreadSupportCount?: number;
  onRequestEdit: (inst: Institution) => void;
  onLogout: () => void;
}

const STATUS_CLASS: Record<ListingStatus, string> = {
  approved: 'text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40',
  pending: 'text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40',
  rejected: 'text-rose-800 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40',
};

export function UserProfileModal({
  user,
  isAdmin,
  myInstitutions,
  myEditRequests,
  myPayments,
  subscription,
  onClose,
  onOpenAdmin,
  onOpenPayment,
  onOpenSupportChat,
  unreadSupportCount = 0,
  onRequestEdit,
  onLogout,
}: Props) {
  const isProActive =
    subscription?.status === 'active' &&
    new Date(subscription.expiresAt).getTime() > Date.now();

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/55 backdrop-blur-sm md:p-6"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="animate-sheet-up w-full md:max-w-2xl max-h-[92vh] overflow-y-auto rounded-t-3xl md:rounded-3xl bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#223330]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 bg-white/95 dark:bg-[#131E1C]/95 backdrop-blur border-b border-slate-200 dark:border-[#223330]">
          <div className="flex items-center gap-3 min-w-0">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName || 'User'}
                referrerPolicy="no-referrer"
                className="w-10 h-10 rounded-full object-cover ring-2 ring-teal-600/30"
              />
            ) : (
              <div className="w-10 h-10 rounded-full bg-teal-700 text-white font-bold flex items-center justify-center">
                {(user.displayName || 'U')[0]}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-sm font-bold truncate">{user.displayName || 'ব্যবহারকারী'}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{user.email}</p>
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

        <div className="p-5 space-y-6">
          {/* Quick Actions */}
          <div className="flex flex-wrap gap-2.5">
            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAdmin();
                }}
                className="min-h-[42px] px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <ShieldCheck className="w-4 h-4" />
                সুপার এডমিন প্যানেল
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenPayment();
              }}
              className="min-h-[42px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Crown className="w-4 h-4" />
              {isProActive ? 'প্রো প্ল্যান চালু আছে' : 'প্রো প্ল্যান নিন (বিকাশ/নগদ)'}
            </button>
            {onOpenSupportChat && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSupportChat();
                }}
                className="min-h-[42px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <MessageSquareText className="w-4 h-4" />
                {isAdmin ? 'হেল্প চ্যাট ইনবক্স' : 'লাইভ হেল্প চ্যাট'}
                {unreadSupportCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold tabular-nums">
                    {toBengaliDigits(unreadSupportCount)}
                  </span>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onClose();
                onLogout();
              }}
              className="min-h-[42px] px-4 rounded-xl border border-slate-300 dark:border-[#2B403C] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-[#1C2B28]"
            >
              <LogOut className="w-4 h-4" />
              লগআউট
            </button>
          </div>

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
