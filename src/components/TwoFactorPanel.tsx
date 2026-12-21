import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  CheckCircle2,
  Copy,
  KeyRound,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { encodeQrMatrix, qrMatrixToSvgPath } from '../utils/qrCode';
import { TurnstileWidget } from './TurnstileWidget';
import { toBengaliDigits } from '../types';

interface Props {
  user: User;
}

interface SecurityStatus {
  headersHardened: boolean;
  cspEnabled: boolean;
  rateLimitingActive: boolean;
  bruteForceProtection: boolean;
  httpOnlySessionCookie: boolean;
  turnstileEnforced: boolean;
  sessionSecretConfigured: boolean;
  recoveryCodeHash: string;
  secretEncryption: string;
}

export function TwoFactorPanel({ user }: Props) {
  const [status, setStatus] = useState<SecurityStatus | null>(null);
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(false);
  const [recoveryRemaining, setRecoveryRemaining] = useState(0);
  const [enrollData, setEnrollData] = useState<{
    otpauthUri: string;
    manualKey: string;
    accountLabel: string;
  } | null>(null);
  const [codeInput, setCodeInput] = useState('');
  const [disableCode, setDisableCode] = useState('');
  const [showDisable, setShowDisable] = useState(false);
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleTurnstileToken = useCallback((tok: string) => {
    setTurnstileToken(tok);
  }, []);

  const authHeaders = useCallback(async (): Promise<Record<string, string>> => {
    const token = await user.getIdToken();
    return {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      'X-Requested-With': 'XMLHttpRequest',
    };
  }, [user]);

  useEffect(() => {
    let active = true;
    fetch('/api/security/status')
      .then((r) => r.json())
      .then((data: SecurityStatus) => {
        if (active) setStatus(data);
      })
      .catch(() => null);

    fetch('/api/auth/me', { credentials: 'include' })
      .then((r) => r.json())
      .then((data: { twoFactorEnabled?: boolean; recoveryCodesRemaining?: number }) => {
        if (active) {
          setTwoFactorEnabled(Boolean(data.twoFactorEnabled));
          setRecoveryRemaining(Number(data.recoveryCodesRemaining || 0));
        }
      })
      .catch(() => null);

    return () => {
      active = false;
    };
  }, [user.uid]);

  const qrSvg = useMemo(() => {
    if (!enrollData?.otpauthUri) return null;
    return qrMatrixToSvgPath(encodeQrMatrix(enrollData.otpauthUri), 3);
  }, [enrollData?.otpauthUri]);

  async function syncHttpOnlySession() {
    setLoading(true);
    setMsg(null);
    try {
      const headers = await authHeaders();
      const resp = await fetch('/api/auth/session', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({ turnstileToken }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setMsg({ type: 'err', text: data.error || 'সেশন কুকি চালু করা যায়নি।' });
        return;
      }
      setTwoFactorEnabled(Boolean(data.twoFactorEnabled));
      setRecoveryRemaining(Number(data.recoveryCodesRemaining || 0));
      setMsg({
        type: 'ok',
        text: 'নিরাপদ HttpOnly সেশন কুকি সফলভাবে চালু ও যাচাই হয়েছে!',
      });
    } catch {
      setMsg({ type: 'err', text: 'নেটওয়ার্ক সমস্যা হয়েছে।' });
    } finally {
      setLoading(false);
    }
  }

  async function startEnroll() {
    setLoading(true);
    setMsg(null);
    setRecoveryCodes(null);
    try {
      const headers = await authHeaders();
      const resp = await fetch('/api/2fa/enroll', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({ turnstileToken }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setMsg({ type: 'err', text: data.error || 'QR কোড তৈরি করা যায়নি।' });
        return;
      }
      setEnrollData(data);
    } catch {
      setMsg({ type: 'err', text: 'নেটওয়ার্ক সমস্যা হয়েছে।' });
    } finally {
      setLoading(false);
    }
  }

  async function confirmEnroll(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\d{6}$/.test(codeInput.trim())) {
      setMsg({ type: 'err', text: 'অবশ্যই ৬ ডিজিটের সংখ্যা দিন।' });
      return;
    }
    setLoading(true);
    setMsg(null);
    try {
      const headers = await authHeaders();
      const resp = await fetch('/api/2fa/confirm', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({ code: codeInput.trim() }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setMsg({ type: 'err', text: data.error || 'কোড সঠিক নয়।' });
        return;
      }
      setTwoFactorEnabled(true);
      setRecoveryCodes(data.recoveryCodes || []);
      setRecoveryRemaining((data.recoveryCodes || []).length);
      setEnrollData(null);
      setCodeInput('');
      setMsg({ type: 'ok', text: data.message || '২FA সফলভাবে সক্রিয় হয়েছে!' });
    } catch {
      setMsg({ type: 'err', text: 'সার্ভারের সাথে সংযোগ ব্যর্থ হয়েছে।' });
    } finally {
      setLoading(false);
    }
  }

  async function verifyCodeTest(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setMsg(null);
    try {
      const headers = await authHeaders();
      const resp = await fetch('/api/2fa/verify', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({ code: codeInput.trim() }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setMsg({ type: 'err', text: `${resp.status}: ${data.error || 'কোড ভুল।'}` });
        return;
      }
      setRecoveryRemaining(Number(data.recoveryCodesRemaining || 0));
      setCodeInput('');
      setMsg({
        type: 'ok',
        text: data.usedRecoveryCode
          ? 'রিকভারি কোড যাচাই সফল! (এই কোডটি আর ব্যবহার হবে না)'
          : 'Google Authenticator কোড যাচাই সফল হয়েছে!',
      });
    } catch {
      setMsg({ type: 'err', text: 'নেটওয়ার্ক সমস্যা হয়েছে।' });
    } finally {
      setLoading(false);
    }
  }

  async function handleDisable(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setMsg(null);
    try {
      const headers = await authHeaders();
      const resp = await fetch('/api/2fa/disable', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({ code: disableCode.trim() }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setMsg({ type: 'err', text: data.error || 'কোড সঠিক নয়।' });
        return;
      }
      setTwoFactorEnabled(false);
      setRecoveryCodes(null);
      setRecoveryRemaining(0);
      setShowDisable(false);
      setDisableCode('');
      setMsg({ type: 'ok', text: 'Google Authenticator (2FA) বন্ধ করা হয়েছে।' });
    } catch {
      setMsg({ type: 'err', text: 'নেটওয়ার্ক সমস্যা হয়েছে।' });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-3 pt-2 border-t border-teal-200/70 dark:border-teal-900/50">
      {/* Live Server Security Badges */}
      {status && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10px]">
          <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 px-2 py-1.5 text-emerald-800 dark:text-emerald-200 font-semibold flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3 shrink-0" />
            Rate Limit (429)
          </div>
          <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 px-2 py-1.5 text-emerald-800 dark:text-emerald-200 font-semibold flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3 shrink-0" />
            HttpOnly Cookie
          </div>
          <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 px-2 py-1.5 text-emerald-800 dark:text-emerald-200 font-semibold flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3 shrink-0" />
            CSP + Headers
          </div>
          <div
            className={`rounded-lg border px-2 py-1.5 font-semibold flex items-center gap-1 ${
              status.turnstileEnforced
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 text-emerald-800 dark:text-emerald-200'
                : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 text-amber-800 dark:text-amber-200'
            }`}
          >
            <ShieldAlert className="w-3 h-3 shrink-0" />
            {status.turnstileEnforced ? 'Turnstile চালু' : 'Turnstile কী বাকি'}
          </div>
        </div>
      )}

      <TurnstileWidget onToken={handleTurnstileToken} />

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={loading}
          onClick={syncHttpOnlySession}
          className="min-h-[36px] px-3 rounded-xl border border-teal-600/50 text-teal-800 dark:text-teal-200 bg-white dark:bg-[#131E1C] hover:bg-teal-50 text-[11px] font-bold inline-flex items-center gap-1.5"
        >
          <Lock className="w-3.5 h-3.5" />
          HttpOnly সেশন সিঙ্ক করুন
        </button>

        {!twoFactorEnabled && !enrollData && (
          <button
            type="button"
            disabled={loading}
            onClick={startEnroll}
            className="min-h-[36px] px-3.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-[11px] font-bold inline-flex items-center gap-1.5"
          >
            <Smartphone className="w-3.5 h-3.5" />
            Google Authenticator (QR) চালু করুন
          </button>
        )}
      </div>

      {msg && (
        <div
          className={`rounded-xl px-3 py-2 text-xs font-semibold ${
            msg.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800'
              : 'bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-200 border border-rose-200 dark:border-rose-800'
          }`}
        >
          {msg.text}
        </div>
      )}

      {/* QR Code Onboarding */}
      {enrollData && qrSvg && (
        <form
          onSubmit={confirmEnroll}
          className="rounded-2xl bg-white dark:bg-[#0E1715] border border-purple-200 dark:border-purple-900/60 p-4 space-y-3"
        >
          <p className="text-xs font-bold text-purple-900 dark:text-purple-200 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4" />
            Google Authenticator অ্যাপ দিয়ে নিচের QR স্ক্যান করুন (সম্পূর্ণ অফলাইন/স্থানীয় QR)
          </p>
          <div className="flex flex-col sm:flex-row items-center gap-4">
            <div className="bg-white p-2 rounded-xl border border-slate-200 shrink-0">
              <svg
                width="148"
                height="148"
                viewBox={`0 0 ${qrSvg.viewBoxSize} ${qrSvg.viewBoxSize}`}
                shapeRendering="crispEdges"
                aria-label="Google Authenticator QR Code"
              >
                <rect width={qrSvg.viewBoxSize} height={qrSvg.viewBoxSize} fill="#ffffff" />
                <path d={qrSvg.pathD} fill="#000000" />
              </svg>
            </div>
            <div className="space-y-2 text-xs flex-1 min-w-0">
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                স্ক্যান করতে না পারলে নিচের সিক্রেট কী-টি কপি করে Google Authenticator-এ <strong>Enter a setup key</strong> হিসেবে বসান:
              </p>
              <div className="flex items-center gap-1.5">
                <code className="flex-1 truncate px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-[#1C2B28] text-[11px] font-mono">
                  {enrollData.manualKey}
                </code>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(enrollData.manualKey);
                    setMsg({ type: 'ok', text: 'সিক্রেট কী কপি হয়েছে!' });
                  }}
                  className="p-1.5 rounded-lg border border-slate-300 dark:border-[#2B403C]"
                  aria-label="কপি করুন"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex gap-2 pt-1">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="৬ ডিজিট কোড"
                  className="flex-1 min-h-[38px] px-3 rounded-xl border border-purple-300 dark:border-purple-800 bg-slate-50 dark:bg-[#131E1C] text-sm font-mono tracking-widest text-center"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="min-h-[38px] px-4 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-bold shrink-0"
                >
                  চালু করুন
                </button>
              </div>
            </div>
          </div>
        </form>
      )}

      {/* Newly Generated Single-Use Recovery Codes */}
      {recoveryCodes && recoveryCodes.length > 0 && (
        <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-extrabold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
              <KeyRound className="w-4 h-4" />
              একবার-ব্যবহারযোগ্য রিকভারি কোড (নিরাপদ স্থানে সংরক্ষণ করুন!)
            </p>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(recoveryCodes.join('\n'));
                setMsg({ type: 'ok', text: 'সবগুলো রিকভারি কোড কপি হয়েছে!' });
              }}
              className="text-[11px] font-bold text-amber-900 dark:text-amber-200 inline-flex items-center gap-1 underline"
            >
              <Copy className="w-3 h-3" /> কপি
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 font-mono text-xs">
            {recoveryCodes.map((c) => (
              <div
                key={c}
                className="px-2 py-1 rounded-lg bg-white dark:bg-[#131E1C] border border-amber-200 dark:border-amber-800/60 text-center font-bold"
              >
                {c}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Active 2FA Verification & Disable Controls */}
      {twoFactorEnabled && (
        <div className="rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-900 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-bold text-emerald-800 dark:text-emerald-200 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" />
              Google Authenticator ২FA সক্রিয় আছে
            </span>
            <span className="text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
              রিকভারি কোড বাকি: {toBengaliDigits(recoveryRemaining)}টি
            </span>
          </div>
          <form onSubmit={verifyCodeTest} className="flex gap-2">
            <input
              type="text"
              required
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              placeholder="৬ ডিজিট কোড বা XXXX-XXXX রিকভারি কোড যাচাই"
              className="flex-1 min-h-[38px] px-3 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-[#0E1715] text-xs font-mono"
            />
            <button
              type="submit"
              disabled={loading}
              className="min-h-[38px] px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shrink-0"
            >
              যাচাই করুন
            </button>
          </form>
          {!showDisable ? (
            <button
              type="button"
              onClick={() => setShowDisable(true)}
              className="text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:underline"
            >
              ২FA বন্ধ করতে চান?
            </button>
          ) : (
            <form onSubmit={handleDisable} className="flex gap-2 pt-1">
              <input
                type="text"
                required
                value={disableCode}
                onChange={(e) => setDisableCode(e.target.value)}
                placeholder="বন্ধ করতে বর্তমান কোড দিন"
                className="flex-1 min-h-[36px] px-3 rounded-xl border border-rose-300 bg-white dark:bg-[#0E1715] text-xs font-mono"
              />
              <button
                type="submit"
                disabled={loading}
                className="min-h-[36px] px-3 rounded-xl bg-rose-600 text-white text-xs font-bold"
              >
                বন্ধ করুন
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
