import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  LogIn,
  Mail,
  UserPlus,
  X,
} from 'lucide-react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  updateProfile,
} from 'firebase/auth';
import { auth } from '../firebase';
import { APP_BRAND_NAME } from '../types';
import { isEmbeddedWebView, isNativeCapacitor } from '../utils/fileExport';
import { ModalBackButton } from './ModalBackButton';

type AuthMode = 'login' | 'signup' | 'reset';

interface Props {
  hostedWebAppUrl: string;
  onClose: () => void;
  onGoogleLogin: () => Promise<boolean>;
  onUserUpdated?: () => void;
  onSuccess: (message: string) => void;
}

function mapFirebaseAuthError(err: unknown): string {
  const code = (err as { code?: string } | null)?.code || '';
  switch (code) {
    case 'auth/operation-not-allowed':
      return 'ইমেইল ও পাসওয়ার্ড লগইন চালু করতে Firebase Console → Authentication → Sign-in method → Email/Password অপশনটি Enable করুন।';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'ইমেইল অথবা পাসওয়ার্ড সঠিক নয়। আবার যাচাই করে চেষ্টা করুন।';
    case 'auth/invalid-email':
      return 'সঠিক ইমেইল ঠিকানা লিখুন।';
    case 'auth/email-already-in-use':
      return 'এই ইমেইল দিয়ে আগেই অ্যাকাউন্ট খোলা আছে। “লগইন” ট্যাবে গিয়ে প্রবেশ করুন।';
    case 'auth/weak-password':
      return 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।';
    case 'auth/user-disabled':
      return 'এই অ্যাকাউন্টটি সাময়িকভাবে বন্ধ আছে। সহায়তার জন্য এডমিনের সাথে যোগাযোগ করুন।';
    case 'auth/too-many-requests':
      return 'অনেকবার ভুল চেষ্টা হয়েছে। কিছুক্ষণ অপেক্ষা করে আবার চেষ্টা করুন।';
    case 'auth/network-request-failed':
      return 'ইন্টারনেট সংযোগ দুর্বল। নেটওয়ার্ক যাচাই করে আবার চেষ্টা করুন।';
    case 'auth/web-storage-unsupported':
      return 'ব্রাউজারের কুকি বা স্টোরেজ বন্ধ আছে। Private মোড বন্ধ করে আবার চেষ্টা করুন।';
    case 'auth/internal-error':
      return 'লগইন সার্ভারে সাময়িক সমস্যা হয়েছে। কয়েক সেকেন্ড পর আবার চেষ্টা করুন।';
    default:
      return 'লগইন সম্পন্ন হয়নি। ইমেইল ও পাসওয়ার্ড যাচাই করে আবার চেষ্টা করুন।';
  }
}

export function AuthModal({
  hostedWebAppUrl,
  onClose,
  onGoogleLogin,
  onUserUpdated,
  onSuccess,
}: Props) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const nativeApk = isNativeCapacitor() || isEmbeddedWebView();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('সঠিক ইমেইল ঠিকানা লিখুন।');
      return;
    }

    if (mode === 'reset') {
      setBusy(true);
      try {
        await sendPasswordResetEmail(auth, cleanEmail);
        setNotice(
          'পাসওয়ার্ড রিসেটের লিংক আপনার ইমেইলে পাঠানো হয়েছে। ইনবক্স বা স্প্যাম ফোল্ডার চেক করুন।'
        );
      } catch (err) {
        setError(mapFirebaseAuthError(err));
      } finally {
        setBusy(false);
      }
      return;
    }

    if (password.length < 6) {
      setError('পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।');
      return;
    }

    if (mode === 'signup') {
      if (fullName.trim().length < 2) {
        setError('আপনার নাম লিখুন (কমপক্ষে ২ অক্ষর)।');
        return;
      }
      if (password !== confirmPassword) {
        setError('দুইটি পাসওয়ার্ড এক হয়নি। আবার মিলিয়ে লিখুন।');
        return;
      }
    }

    setBusy(true);
    try {
      if (mode === 'signup') {
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        await updateProfile(cred.user, { displayName: fullName.trim().slice(0, 80) });
        onUserUpdated?.();
        await sendEmailVerification(cred.user).catch(() => null);
        onSuccess('অ্যাকাউন্ট তৈরি ও লগইন সফল হয়েছে! আপনার ইমেইলে ভেরিফিকেশন লিংক পাঠানো হয়েছে।');
        onClose();
      } else {
        const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
        onUserUpdated?.();
        if (!cred.user.emailVerified) {
          onSuccess('লগইন সফল হয়েছে! পূর্ণ সুবিধার জন্য ইমেইল ভেরিফিকেশন লিংকটি যাচাই করুন।');
        } else {
          onSuccess('সফলভাবে লগইন হয়েছে!');
        }
        onClose();
      }
    } catch (err) {
      setError(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogleClick() {
    setError('');
    setNotice('');
    if (nativeApk) {
      setNotice(
        'Google-এর নিরাপত্তা নীতির কারণে Android APK বা ইন-অ্যাপ WebView-তে সরাসরি Google পপআপ বন্ধ থাকে। ব্রাউজারে না গিয়েই উপরের “ইমেইল ও পাসওয়ার্ড” ফর্ম দিয়ে সরাসরি এই অ্যাপের ভেতরেই লগইন বা নতুন অ্যাকাউন্ট তৈরি করুন।'
      );
      return;
    }
    setGoogleBusy(true);
    try {
      const ok = await onGoogleLogin();
      if (ok) {
        onClose();
      } else {
        setNotice(
          'মোবাইল ব্রাউজারে পপআপ বা কুকি সীমাবদ্ধতার কারণে Google লগইন সম্পন্ন না হলে উপরের “ইমেইল ও পাসওয়ার্ড” ফর্ম ব্যবহার করে সহজেই লগইন করুন।'
        );
      }
    } finally {
      setGoogleBusy(false);
    }
  }

  const inputCls =
    'w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-[#2B403C] bg-slate-50 dark:bg-[#0F1817] px-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600';

  return (
    <div
      className="fixed inset-0 z-[75] flex items-end md:items-center justify-center bg-black/60 backdrop-blur-sm p-0 md:p-6 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div
        className="animate-sheet-up w-full max-w-full min-w-0 md:max-w-md max-h-[92dvh] overflow-y-auto overflow-x-hidden rounded-t-3xl md:rounded-3xl bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#223330] p-5 sm:p-6 space-y-4 text-slate-900 dark:text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <ModalBackButton
              onClick={() => {
                if (mode !== 'login') {
                  setMode('login');
                  setError('');
                  setNotice('');
                } else {
                  onClose();
                }
              }}
            />
            <img
              src={`${import.meta.env.BASE_URL}logo-transparent.png`}
              alt={`${APP_BRAND_NAME} লোগো`}
              className="w-10 h-9 object-contain shrink-0"
            />
            <div className="min-w-0">
              <h2 id="auth-modal-title" className="font-display text-lg sm:text-xl font-bold leading-snug">
                {APP_BRAND_NAME}-এ প্রবেশ করুন
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                কোনো ব্রাউজারে না গিয়েই সরাসরি অ্যাপের ভেতর থেকে লগইন করুন
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-[#1C2B28]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Switch Tabs */}
        {mode !== 'reset' && (
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#0D1614]">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
                setNotice('');
              }}
              className={`min-h-[38px] rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all ${
                mode === 'login'
                  ? 'bg-white dark:bg-[#1A2926] text-teal-800 dark:text-teal-300 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <LogIn className="w-3.5 h-3.5" />
              লগইন করুন
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setError('');
                setNotice('');
              }}
              className={`min-h-[38px] rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all ${
                mode === 'signup'
                  ? 'bg-white dark:bg-[#1A2926] text-teal-800 dark:text-teal-300 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              নতুন অ্যাকাউন্ট
            </button>
          </div>
        )}

        {/* Email & Password Form (Works natively inside APK WebView!) */}
        <form onSubmit={handleSubmit} className="space-y-3">
          {mode === 'signup' && (
            <div>
              <label className="block text-xs font-semibold mb-1">পূর্ণ নাম *</label>
              <input
                type="text"
                required
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="আপনার নাম লিখুন"
                className={inputCls}
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold mb-1">ইমেইল / Gmail *</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="example@gmail.com"
                className={`${inputCls} pl-10`}
              />
            </div>
          </div>

          {mode !== 'reset' && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold">পাসওয়ার্ড *</label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('reset');
                      setError('');
                      setNotice('');
                    }}
                    className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline"
                  >
                    পাসওয়ার্ড ভুলে গেছেন?
                  </button>
                )}
              </div>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="কমপক্ষে ৬ অক্ষর"
                  className={`${inputCls} pl-10 pr-10`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          )}

          {mode === 'signup' && (
            <div>
              <label className="block text-xs font-semibold mb-1">পাসওয়ার্ড নিশ্চিত করুন *</label>
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="একই পাসওয়ার্ড আবার লিখুন"
                className={inputCls}
              />
            </div>
          )}

          {error && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 p-3 flex items-start gap-2 text-xs text-rose-800 dark:text-rose-200 leading-relaxed">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {notice && (
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 p-3 flex items-start gap-2 text-xs text-emerald-900 dark:text-emerald-200 leading-relaxed">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{notice}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="btn-cta-hover w-full min-h-[44px] rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-bold inline-flex items-center justify-center gap-2"
          >
            {busy
              ? 'অপেক্ষা করুন...'
              : mode === 'login'
              ? 'লগইন করুন'
              : mode === 'signup'
              ? 'অ্যাকাউন্ট তৈরি করুন'
              : 'রিসেট লিংক পাঠান'}
          </button>

          {mode === 'reset' && (
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
                setNotice('');
              }}
              className="w-full min-h-[38px] text-xs font-semibold text-slate-600 dark:text-slate-300 hover:underline"
            >
              লগইন ফর্মে ফিরে যান
            </button>
          )}
        </form>

        {/* Divider + Google Sign-In */}
        <div className="flex items-center gap-3 text-[11px] text-slate-400">
          <span className="h-px flex-1 bg-slate-200 dark:bg-[#243734]" />
          <span>অথবা</span>
          <span className="h-px flex-1 bg-slate-200 dark:bg-[#243734]" />
        </div>

        <button
          type="button"
          disabled={googleBusy}
          onClick={() => void handleGoogleClick()}
          className="w-full min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#0F1817] hover:bg-slate-50 dark:hover:bg-[#192825] text-sm font-semibold inline-flex items-center justify-center gap-2.5 transition-colors disabled:opacity-60"
        >
          <span className="w-5 h-5 rounded-full bg-gradient-to-br from-blue-500 via-red-500 to-amber-400 text-white text-[11px] font-black flex items-center justify-center">
            G
          </span>
          {googleBusy ? 'Google লগইন হচ্ছে...' : 'Google দিয়ে লগইন করুন'}
        </button>

        {nativeApk && (
          <div className="pt-1 text-center">
            <a
              href={hostedWebAppUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-teal-700 dark:hover:text-teal-300"
            >
              <ExternalLink className="w-3 h-3" />
              চাইলে ওয়েব ব্রাউজারে Google লগইন খুলুন
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
