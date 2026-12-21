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
    title: 'Firebase ইমেইল-ভেরিফাইড অথ ও রুলস',
    description:
      'সার্ভারে Google RSA-SHA256 দিয়ে ID টোকেন যাচাই হয় এবং Firestore রুলস প্রতিটি রিকোয়েস্টে মালিকানা ও রোল পরীক্ষা করে।',
    status: 'active',
    cost: 'ফ্রি',
  },
  {
    title: 'Rate Limit ও Brute-Force ব্লক (HTTP 429)',
    description:
      'লগইন, OTP, ২FA ও AI প্রশ্নপত্র এন্ডপয়েন্টে IP ও ইউজারভিত্তিক লিমিট এবং পরপর ভুল কোডে ১৫ মিনিটের লকআউট চালু আছে।',
    status: 'active',
    cost: 'ফ্রি',
  },
  {
    title: 'HttpOnly; Secure; SameSite সেশন কুকি ও CSP',
    description:
      'সেশন টোকেন localStorage-এ না রেখে signed HttpOnly কুকিতে রাখা হয় এবং CSP, nosniff, HSTS ও CSRF Origin চেক সক্রিয় আছে।',
    status: 'active',
    cost: 'ফ্রি',
  },
  {
    title: 'Google Authenticator (TOTP RFC-6238) ২FA',
    description:
      'অফলাইন স্থানীয় QR কোড, ৬ ডিজিট টাইম-বেজড কোড, রিপ্লে প্রটেকশন এবং scrypt-হ্যাশকৃত ৮টি একবার-ব্যবহারযোগ্য রিকভারি কোড।',
    status: 'active',
    cost: 'ফ্রি',
  },
  {
    title: 'Cloudflare Turnstile বট ও স্প্যাম সুরক্ষা',
    description:
      'সার্ভার-সাইড যাচাই প্রস্তুত। Cloudflare থেকে ফ্রি Site Key ও Secret Key Secrets প্যানেলে বসালেই লাইভ চ্যালেঞ্জ চালু হবে।',
    status: 'recommended',
    cost: 'ফ্রি',
  },
  {
    title: 'Firebase Phone OTP (SMS)',
    description:
      'OTP রিকোয়েস্ট এন্ডপয়েন্টে রেট লিমিট চালু আছে; সরাসরি SMS পাঠাতে Firebase Blaze প্ল্যান বা SMS গেটওয়ে সংযোগ প্রয়োজন।',
    status: 'recommended',
    cost: 'পেইড (Blaze)',
  },
];
