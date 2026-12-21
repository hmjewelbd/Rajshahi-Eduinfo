// Free client-side security, input sanitization, and anti-spam utilities.

const SAFE_URL_PROTOCOLS = new Set(['https:', 'http:', 'tel:', 'mailto:']);

export function sanitizeExternalUrl(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  // Reject control chars & javascript:/data:/vbscript: schemes
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) return '';
  try {
    const parsed = new URL(trimmed);
    if (!SAFE_URL_PROTOCOLS.has(parsed.protocol.toLowerCase())) {
      return '';
    }
    return parsed.toString();
  } catch {
    return '';
  }
}

export function stripControlChars(input: string, maxLen = 2000): string {
  return String(input || '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

const memoryCooldowns = new Map<string, number>();

/**
 * Lightweight client-side cooldown / anti-spam throttle.
 * Server-side rate limiting & Firestore security rules remain the authoritative gate.
 */
export function checkActionCooldown(
  actionKey: string,
  cooldownMs: number
): { allowed: boolean; waitSeconds: number } {
  const now = Date.now();
  const storageKey = `reh_rl_${actionKey}`;
  let lastTs = memoryCooldowns.get(actionKey) || 0;

  try {
    const stored = Number(localStorage.getItem(storageKey) || '0');
    if (Number.isFinite(stored) && stored > lastTs) {
      lastTs = stored;
    }
  } catch {
    // Ignore storage errors (private mode / quota)
  }

  const remainingMs = lastTs + cooldownMs - now;
  if (remainingMs > 0) {
    return {
      allowed: false,
      waitSeconds: Math.max(1, Math.ceil(remainingMs / 1000)),
    };
  }

  memoryCooldowns.set(actionKey, now);
  try {
    localStorage.setItem(storageKey, String(now));
  } catch {
    // Ignore storage errors
  }

  return { allowed: true, waitSeconds: 0 };
}

export interface SecurityLayerInfo {
  title: string;
  description: string;
  status: 'active' | 'recommended';
  cost: 'ফ্রি' | 'পেইড (Blaze)';
}

export const APP_SECURITY_LAYERS: SecurityLayerInfo[] = [
  {
    title: 'Firebase ইমেইল-ভেরিফাইড অথেনটিকেশন ও রুলস',
    description:
      'শুধুমাত্র ভেরিফাইড লগইন ব্যবহারকারীরা পোস্ট/রিভিউ/চ্যাট পাঠাতে পারে; অ্যাডমিন অনুমোদন ছাড়া কোনো তথ্য প্রকাশ্য হয় না।',
    status: 'active',
    cost: 'ফ্রি',
  },
  {
    title: 'সার্ভার রেট লিমিটিং ও সিকিউরিটি হেডার',
    description:
      'একই IP থেকে অতিরিক্ত AI প্রশ্নপত্র রিকোয়েস্ট স্বয়ংক্রিয়ভাবে ব্লক হয় (HTTP 429) এবং ব্রাউজার নিরাপত্তা হেডার সক্রিয় আছে।',
    status: 'active',
    cost: 'ফ্রি',
  },
  {
    title: 'অ্যান্টি-স্প্যাম কুলডাউন ও ইনপুট ভ্যালিডেশন',
    description:
      'দ্রুত বারবার ফর্ম সাবমিট, রিভিউ বা চ্যাট স্প্যাম ঠেকাতে কুলডাউন এবং ক্ষতিকর লিংক (javascript:/data:) ব্লকার চালু আছে।',
    status: 'active',
    cost: 'ফ্রি',
  },
  {
    title: 'Google ২-স্তরের লগইন (Google Authenticator / 2FA)',
    description:
      'যেহেতু অ্যাপে Google Sign-In ব্যবহৃত হয়, আপনার Google অ্যাকাউন্টে ২-Step Verification চালু করলেই সম্পূর্ণ ফ্রিতে Authenticator কোড সুরক্ষা পাবেন।',
    status: 'recommended',
    cost: 'ফ্রি',
  },
  {
    title: 'Firebase App Check (reCAPTCHA v3 / Play Integrity)',
    description:
      'Firebase Console থেকে ফ্রি reCAPTCHA v3 চালু করলে বট বা স্ক্রিপ্ট দিয়ে নকল রিকোয়েস্ট পাঠানো বন্ধ হবে।',
    status: 'recommended',
    cost: 'ফ্রি',
  },
  {
    title: 'Firebase Phone OTP (SMS) / Identity Platform TOTP',
    description:
      'অ্যাপের ভেতর সরাসরি মোবাইল SMS OTP বা নিজস্ব Authenticator MFA চালু করতে Firebase Blaze (পেইড) প্ল্যান লাগে।',
    status: 'recommended',
    cost: 'পেইড (Blaze)',
  },
];
