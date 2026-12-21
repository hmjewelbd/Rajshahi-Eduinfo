import crypto from 'node:crypto';
import type express from 'express';

// Ephemeral CSPRNG fallback when env secret is unset (never hardcoded, never in .env.example)
const SESSION_KEY = process.env.SESSION_SECRET?.trim()
  ? crypto.createHash('sha256').update(process.env.SESSION_SECRET.trim()).digest()
  : crypto.randomBytes(32);

const DATA_ENC_KEY = process.env.DATA_ENCRYPTION_KEY?.trim()
  ? crypto.createHash('sha256').update(process.env.DATA_ENCRYPTION_KEY.trim()).digest()
  : crypto.createHash('sha256').update(SESSION_KEY).update('totp-enc-v1').digest();

export const SESSION_COOKIE_NAME = 'reh_session';
export const SESSION_MAX_AGE_SEC = 60 * 60 * 24; // 24 hours

// -------- AES-256-GCM Encryption for TOTP Secrets in Memory --------
export function encryptSecret(plaintext: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', DATA_ENC_KEY, iv);
  const enc = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${tag.toString('base64url')}.${enc.toString('base64url')}`;
}

export function decryptSecret(payload: string): string {
  const parts = payload.split('.');
  if (parts.length !== 3) throw new Error('Invalid encrypted payload');
  const [ivB64, tagB64, dataB64] = parts;
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    DATA_ENC_KEY,
    Buffer.from(ivB64, 'base64url')
  );
  decipher.setAuthTag(Buffer.from(tagB64, 'base64url'));
  return Buffer.concat([
    decipher.update(Buffer.from(dataB64, 'base64url')),
    decipher.final(),
  ]).toString('utf8');
}

// -------- Scrypt Password / Recovery Code Hashing --------
export function hashWithScrypt(secret: string): string {
  const salt = crypto.randomBytes(16);
  const derived = crypto.scryptSync(secret, salt, 32, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt.toString('base64url')}$${derived.toString('base64url')}`;
}

export function verifyScryptHash(secret: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const salt = Buffer.from(parts[1], 'base64url');
  const expected = Buffer.from(parts[2], 'base64url');
  const actual = crypto.scryptSync(secret, salt, expected.length, { N: 16384, r: 8, p: 1 });
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

// -------- Base32 (RFC 4648) & TOTP (RFC 6238, SHA-1, 6 digits, 30s) --------
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function base32Decode(input: string): Buffer {
  const clean = input.toUpperCase().replace(/=+$/g, '').replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function generateTotpSecret(): string {
  return base32Encode(crypto.randomBytes(20)); // 160-bit secret
}

export function buildOtpAuthUri(accountLabel: string, base32Secret: string, issuer = 'RajshahiEduHub'): string {
  const cleanIssuer = encodeURIComponent(issuer);
  const cleanAccount = encodeURIComponent(accountLabel.slice(0, 80));
  return `otpauth://totp/${cleanIssuer}:${cleanAccount}?secret=${base32Secret}&issuer=${cleanIssuer}&algorithm=SHA1&digits=6&period=30`;
}

export function computeTotpCode(base32Secret: string, counter: number): string {
  const key = base32Decode(base32Secret);
  const msg = Buffer.alloc(8);
  const high = Math.floor(counter / 0x100000000);
  const low = counter >>> 0;
  msg.writeUInt32BE(high, 0);
  msg.writeUInt32BE(low, 4);
  const hmac = crypto.createHmac('sha1', key).update(msg).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const codeInt =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(codeInt % 1_000_000).padStart(6, '0');
}

export function verifyTotpCode(
  base32Secret: string,
  submittedCode: string,
  lastAcceptedCounter = -1,
  windowSteps = 1
): { valid: boolean; matchedCounter: number } {
  const clean = String(submittedCode || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(clean)) return { valid: false, matchedCounter: -1 };
  const currentCounter = Math.floor(Date.now() / 1000 / 30);
  const submittedBuf = Buffer.from(clean, 'utf8');

  for (let delta = -windowSteps; delta <= windowSteps; delta++) {
    const candidateCounter = currentCounter + delta;
    if (candidateCounter <= lastAcceptedCounter) continue; // Replay protection
    const expected = computeTotpCode(base32Secret, candidateCounter);
    const expectedBuf = Buffer.from(expected, 'utf8');
    if (crypto.timingSafeEqual(submittedBuf, expectedBuf)) {
      return { valid: true, matchedCounter: candidateCounter };
    }
  }
  return { valid: false, matchedCounter: -1 };
}

export function generateRecoveryCodes(count = 8): string[] {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const codes: string[] = [];
  for (let i = 0; i < count; i++) {
    const bytes = crypto.randomBytes(8);
    let raw = '';
    for (const b of bytes) {
      raw += chars[b % chars.length];
    }
    codes.push(`${raw.slice(0, 4)}-${raw.slice(4, 8)}`);
  }
  return codes;
}

export function normalizeRecoveryCode(code: string): string {
  return String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

// -------- Signed HttpOnly Session Cookie (HMAC-SHA256) --------
export interface SessionPayload {
  uid: string;
  email: string;
  name?: string;
  twoFactorVerified: boolean;
  iat: number;
  exp: number;
}

export function signSessionToken(payload: Omit<SessionPayload, 'iat' | 'exp'>): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const full: SessionPayload = {
    uid: payload.uid,
    email: payload.email,
    name: payload.name,
    twoFactorVerified: Boolean(payload.twoFactorVerified),
    iat: nowSec,
    exp: nowSec + SESSION_MAX_AGE_SEC,
  };
  const body = Buffer.from(JSON.stringify(full), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_KEY).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifySessionToken(token?: string | null): SessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_KEY).update(body).digest();
  let actualSig: Buffer;
  try {
    actualSig = Buffer.from(sig, 'base64url');
  } catch {
    return null;
  }
  if (actualSig.length !== expectedSig.length || !crypto.timingSafeEqual(actualSig, expectedSig)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed.uid || !parsed.exp || parsed.exp <= Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function parseCookies(cookieHeader?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

export function emitSecureSessionCookie(res: express.Response, token: string): void {
  const cookie = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${SESSION_MAX_AGE_SEC}`,
    'HttpOnly',
    'Secure',
    'SameSite=None',
    'Partitioned',
  ].join('; ');
  res.setHeader('Set-Cookie', cookie);
}

export function clearSecureSessionCookie(res: express.Response): void {
  const cookie = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'Max-Age=0',
    'HttpOnly',
    'Secure',
    'SameSite=None',
    'Partitioned',
  ].join('; ');
  res.setHeader('Set-Cookie', cookie);
}

// -------- Cloudflare Turnstile Server-Side Verification --------
export async function verifyTurnstileToken(
  token: unknown,
  remoteIp: string
): Promise<{ ok: boolean; enforced: boolean; reason?: string }> {
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret) {
    return { ok: true, enforced: false, reason: 'unconfigured' };
  }
  if (typeof token !== 'string' || token.trim().length < 10) {
    return { ok: false, enforced: true, reason: 'missing_token' };
  }
  try {
    const form = new URLSearchParams();
    form.set('secret', secret);
    form.set('response', token.trim());
    if (remoteIp && remoteIp !== 'unknown') {
      form.set('remoteip', remoteIp);
    }
    const resp = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
      signal: AbortSignal.timeout(5000),
    });
    if (!resp.ok) {
      return { ok: false, enforced: true, reason: 'upstream_error' };
    }
    const data = (await resp.json()) as { success?: boolean };
    return {
      ok: Boolean(data.success),
      enforced: true,
      reason: data.success ? 'verified' : 'invalid_token',
    };
  } catch {
    return { ok: false, enforced: true, reason: 'network_error' };
  }
}

// -------- Firebase ID Token Verification (Pure Node RSA-SHA256, Zero IAM) --------
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let certCache: { certs: Record<string, string>; expiresAt: number } = {
  certs: {},
  expiresAt: 0,
};

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (certCache.expiresAt > now && Object.keys(certCache.certs).length > 0) {
    return certCache.certs;
  }
  const resp = await fetch(GOOGLE_CERTS_URL, { signal: AbortSignal.timeout(5000) });
  if (!resp.ok) {
    throw new Error('Failed to fetch Google public certificates');
  }
  const cc = resp.headers.get('cache-control') || '';
  const match = cc.match(/max-age=(\d+)/i);
  const maxAgeMs = match ? Math.max(60, Math.min(Number(match[1]), 21600)) * 1000 : 3600 * 1000;
  const certs = (await resp.json()) as Record<string, string>;
  certCache = { certs, expiresAt: now + maxAgeMs };
  return certs;
}

export interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  name?: string;
}

export async function verifyFirebaseIdToken(
  idToken: string,
  projectId: string
): Promise<VerifiedFirebaseUser | null> {
  if (!idToken || !projectId) return null;
  const parts = idToken.split('.');
  if (parts.length !== 3) return null;

  try {
    const [headerB64, payloadB64, sigB64] = parts;
    const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    if (header.alg !== 'RS256' || !header.kid) return null;

    const certs = await getGooglePublicCerts();
    const cert = certs[header.kid];
    if (!cert) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const sigValid = verifier.verify(cert, Buffer.from(sigB64, 'base64url'));
    if (!sigValid) return null;

    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      iss?: string;
      aud?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      email?: string;
      email_verified?: boolean;
      name?: string;
    };

    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.iss !== `https://securetoken.google.com/${projectId}`) return null;
    if (payload.aud !== projectId) return null;
    if (!payload.sub || typeof payload.sub !== 'string' || payload.sub.length > 128) return null;
    if (!payload.exp || payload.exp <= nowSec) return null;
    if (payload.iat && payload.iat > nowSec + 120) return null;

    return {
      uid: payload.sub,
      email: typeof payload.email === 'string' ? payload.email : '',
      emailVerified: Boolean(payload.email_verified),
      name: typeof payload.name === 'string' ? payload.name.slice(0, 100) : undefined,
    };
  } catch {
    return null;
  }
}

// -------- Encrypted Server-Side TOTP Vault --------
export interface TwoFactorRecord {
  uid: string;
  email: string;
  enabled: boolean;
  secretEnc: string;
  pendingSecretEnc?: string;
  lastAcceptedCounter: number;
  recoveryHashes: string[];
  updatedAt: number;
}

const twoFactorStore = new Map<string, TwoFactorRecord>();

export function getTwoFactorRecord(uid: string): TwoFactorRecord | undefined {
  return twoFactorStore.get(uid);
}

export function setTwoFactorPending(uid: string, email: string, secret: string): void {
  const existing = twoFactorStore.get(uid);
  twoFactorStore.set(uid, {
    uid,
    email,
    enabled: existing?.enabled ?? false,
    secretEnc: existing?.secretEnc ?? '',
    pendingSecretEnc: encryptSecret(secret),
    lastAcceptedCounter: existing?.lastAcceptedCounter ?? -1,
    recoveryHashes: existing?.recoveryHashes ?? [],
    updatedAt: Date.now(),
  });
}

export function activateTwoFactor(
  uid: string,
  secret: string,
  matchedCounter: number,
  recoveryCodes: string[]
): void {
  const existing = twoFactorStore.get(uid);
  twoFactorStore.set(uid, {
    uid,
    email: existing?.email || '',
    enabled: true,
    secretEnc: encryptSecret(secret),
    pendingSecretEnc: undefined,
    lastAcceptedCounter: matchedCounter,
    recoveryHashes: recoveryCodes.map((c) => hashWithScrypt(normalizeRecoveryCode(c))),
    updatedAt: Date.now(),
  });
}

export function updateTwoFactorCounter(uid: string, counter: number): void {
  const rec = twoFactorStore.get(uid);
  if (!rec) return;
  rec.lastAcceptedCounter = Math.max(rec.lastAcceptedCounter, counter);
  rec.updatedAt = Date.now();
}

export function consumeRecoveryCode(uid: string, submittedCode: string): boolean {
  const rec = twoFactorStore.get(uid);
  if (!rec || !rec.enabled) return false;
  const normalized = normalizeRecoveryCode(submittedCode);
  if (normalized.length < 6) return false;
  const idx = rec.recoveryHashes.findIndex((h) => verifyScryptHash(normalized, h));
  if (idx === -1) return false;
  rec.recoveryHashes.splice(idx, 1); // Single-use deletion
  rec.updatedAt = Date.now();
  return true;
}

export function disableTwoFactor(uid: string): void {
  twoFactorStore.delete(uid);
}

export function getClientIp(req: express.Request): string {
  const ip =
    (typeof req.ip === 'string' && req.ip) ||
    (typeof req.socket?.remoteAddress === 'string' && req.socket.remoteAddress) ||
    'unknown';
  return ip.slice(0, 64);
}
