import { useState } from 'react';
import { Check, Copy, Crown, LogIn, ShieldCheck, X } from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  PAYMENT_METHOD_LABELS,
  PLAN_LABELS,
  toBengaliDigits,
  type PaymentMethod,
  type PaymentSettings,
  type PlanId,
  type UserSubscription,
} from '../types';
import { ModalBackButton } from './ModalBackButton';

interface Props {
  user: User | null;
  subscription: UserSubscription | null;
  settings: PaymentSettings;
  onClose: () => void;
  onRequireLogin: () => void;
  onSubmitPayment: (input: {
    planId: PlanId;
    amount: number;
    method: PaymentMethod;
    senderNumber: string;
    trxId: string;
  }) => Promise<void>;
}

const METHOD_COLORS: Record<PaymentMethod, string> = {
  bkash: 'border-pink-600 bg-pink-50 text-pink-900 dark:bg-pink-950/30 dark:text-pink-200',
  nagad: 'border-orange-600 bg-orange-50 text-orange-900 dark:bg-orange-950/30 dark:text-orange-200',
  rocket: 'border-purple-600 bg-purple-50 text-purple-900 dark:bg-purple-950/30 dark:text-purple-200',
};

export function PaymentModal({
  user,
  subscription,
  settings,
  onClose,
  onRequireLogin,
  onSubmitPayment,
}: Props) {
  const [planId, setPlanId] = useState<PlanId>('pro_monthly');
  const [method, setMethod] = useState<PaymentMethod>('bkash');
  const [senderNumber, setSenderNumber] = useState('');
  const [trxId, setTrxId] = useState('');
  const [copied, setCopied] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const amount = planId === 'pro_monthly' ? settings.monthlyPrice : settings.yearlyPrice;
  const receiverNumber =
    method === 'bkash'
      ? settings.bkashNumber
      : method === 'nagad'
      ? settings.nagadNumber
      : settings.rocketNumber;

  const isProActive =
    subscription?.status === 'active' &&
    new Date(subscription.expiresAt).getTime() > Date.now();

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(receiverNumber);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      onRequireLogin();
      return;
    }
    if (senderNumber.trim().length < 6) {
      setError('যে নম্বর থেকে টাকা পাঠিয়েছেন সেটি সঠিকভাবে লিখুন।');
      return;
    }
    if (trxId.trim().length < 4) {
      setError('সঠিক Transaction ID (TrxID) লিখুন।');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      await onSubmitPayment({
        planId,
        amount,
        method,
        senderNumber: senderNumber.trim().slice(0, 24),
        trxId: trxId.trim().toUpperCase().slice(0, 40),
      });
      setSuccess(true);
      setSenderNumber('');
      setTrxId('');
    } catch {
      setError('পেমেন্ট তথ্য জমা দিতে সমস্যা হয়েছে। আবার চেষ্টা করুন।');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/55 backdrop-blur-sm p-0 md:p-6 overflow-hidden"
      role="dialog"
      aria-modal="true"
    >
      <div
        className="animate-sheet-up w-full max-w-full min-w-0 md:max-w-xl max-h-[92dvh] overflow-y-auto overflow-x-hidden rounded-t-3xl md:rounded-3xl bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#223330]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-2 px-4 sm:px-5 py-4 bg-white/95 dark:bg-[#131E1C]/95 backdrop-blur border-b border-slate-200 dark:border-[#223330]">
          <div className="flex items-center gap-2.5 min-w-0">
            <ModalBackButton onClick={onClose} />
            <Crown className="w-5 h-5 text-amber-600 shrink-0" />
            <h2 className="text-base sm:text-lg font-bold truncate">Rajshahi Edu Hub প্রো প্ল্যান</h2>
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

        <div className="p-5 space-y-5">
          {isProActive && subscription && (
            <div className="rounded-2xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 p-4 flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-emerald-700 dark:text-emerald-300 shrink-0 mt-0.5" />
              <div className="text-xs sm:text-sm space-y-0.5">
                <p className="font-bold text-emerald-900 dark:text-emerald-200">
                  আপনার {PLAN_LABELS[subscription.planId]} সাবস্ক্রিপশন চালু আছে
                </p>
                <p className="text-emerald-800/80 dark:text-emerald-300/80">
                  মেয়াদ শেষ: {new Date(subscription.expiresAt).toLocaleDateString('bn-BD')}
                </p>
              </div>
            </div>
          )}

          {/* Plan cards */}
          <div className="grid grid-cols-2 gap-3">
            {(['pro_monthly', 'pro_yearly'] as PlanId[]).map((pid) => {
              const price = pid === 'pro_monthly' ? settings.monthlyPrice : settings.yearlyPrice;
              const selected = planId === pid;
              return (
                <button
                  key={pid}
                  type="button"
                  onClick={() => setPlanId(pid)}
                  className={`text-left rounded-2xl border-2 p-4 transition-colors ${
                    selected
                      ? 'border-teal-700 bg-teal-50/70 dark:bg-teal-950/30'
                      : 'border-slate-200 dark:border-[#243734] hover:border-teal-500/60'
                  }`}
                >
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {PLAN_LABELS[pid]}
                  </p>
                  <p className="text-2xl font-bold tabular-nums text-teal-800 dark:text-teal-300 mt-1">
                    ৳{toBengaliDigits(price)}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {pid === 'pro_monthly' ? 'প্রতি মাস (৩০ দিন)' : 'প্রতি বছর (৩৬৫ দিন)'}
                  </p>
                </button>
              );
            })}
          </div>

          <ul className="text-xs text-slate-600 dark:text-slate-300 space-y-1.5 bg-slate-50 dark:bg-[#0F1817] rounded-2xl p-4">
            <li>• আনলিমিটেড প্রিন্ট-রেডি A4 প্রশ্নপত্র ক্লাউড সংরক্ষণ ও ব্যাকআপ</li>
            <li>• প্রতিষ্ঠানের প্রোফাইলে ভেরিফায়েড / ফিচার্ড অগ্রাধিকার</li>
            <li>• সুপার এডমিন যাচাই করে বিকাশ, নগদ বা রকেট পেমেন্ট অনুমোদন করবেন</li>
          </ul>

          {!user ? (
            <div className="text-center space-y-3 rounded-2xl border border-slate-200 dark:border-[#243734] p-5">
              <p className="text-sm font-semibold">পেইড প্ল্যান নিতে আগে সাধারণ Google লগইন করুন</p>
              <button
                type="button"
                onClick={onRequireLogin}
                className="min-h-[44px] px-6 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold inline-flex items-center gap-2"
              >
                <LogIn className="w-4 h-4" />
                Google দিয়ে লগইন করুন
              </button>
            </div>
          ) : success ? (
            <div className="text-center space-y-3 rounded-2xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/20 p-5">
              <Check className="w-8 h-8 mx-auto text-emerald-700 dark:text-emerald-300" />
              <p className="text-sm font-bold text-emerald-900 dark:text-emerald-200">
                আপনার পেমেন্ট তথ্য সফলভাবে জমা হয়েছে!
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                সুপার এডমিন যাচাই করে অনুমোদন করলেই আপনার প্রোফাইলে প্রো প্ল্যান চালু হবে। প্রোফাইল প্যানেলে স্ট্যাটাস দেখতে পারবেন।
              </p>
              <button
                type="button"
                onClick={() => setSuccess(false)}
                className="min-h-[40px] px-4 rounded-xl bg-teal-700 text-white text-xs font-semibold"
              >
                আরেকটি পেমেন্ট জমা দিন
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Method Selection */}
              <div>
                <p className="text-xs font-semibold mb-2">পেমেন্ট মাধ্যম নির্বাচন করুন</p>
                <div className="grid grid-cols-3 gap-2">
                  {(['bkash', 'nagad', 'rocket'] as PaymentMethod[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMethod(m)}
                      className={`min-h-[44px] px-2 rounded-xl border-2 text-xs font-bold transition-colors ${
                        method === m
                          ? METHOD_COLORS[m]
                          : 'border-slate-200 dark:border-[#243734] text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {PAYMENT_METHOD_LABELS[m].split(' ')[0]}
                    </button>
                  ))}
                </div>
              </div>

              {/* Receiver Number Box */}
              <div className="rounded-2xl border border-slate-200 dark:border-[#243734] bg-slate-50 dark:bg-[#0F1817] p-4 space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {PAYMENT_METHOD_LABELS[method]} নম্বর (Send Money)
                    </p>
                    <p className="text-lg font-bold tracking-wide tabular-nums text-slate-900 dark:text-slate-100">
                      {receiverNumber}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#131E1C] text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'কপি হয়েছে' : 'কপি'}
                  </button>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {settings.instructions}
                </p>
                <p className="text-xs font-bold text-teal-800 dark:text-teal-300">
                  পরিশোধযোগ্য টাকা: ৳{toBengaliDigits(amount)}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    যে নম্বর থেকে পাঠিয়েছেন *
                  </label>
                  <input
                    type="tel"
                    required
                    maxLength={24}
                    value={senderNumber}
                    onChange={(e) => setSenderNumber(e.target.value)}
                    placeholder="017XX-XXXXXX"
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#0F1817] px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1.5">
                    Transaction ID (TrxID) *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={40}
                    value={trxId}
                    onChange={(e) => setTrxId(e.target.value)}
                    placeholder="যেমন: BI78KL92PQ"
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#0F1817] px-3.5 text-sm uppercase focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
              </div>

              {error && (
                <p className="text-xs text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 rounded-xl px-3.5 py-2">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[46px] rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-bold"
              >
                {submitting ? 'জমা হচ্ছে...' : `পেমেন্ট নিশ্চিত করুন (৳${toBengaliDigits(amount)})`}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
