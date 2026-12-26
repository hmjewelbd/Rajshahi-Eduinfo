import express from 'express';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dns from 'node:dns/promises';
import net from 'node:net';
import { GoogleGenAI } from '@google/genai';
import {
  activateTwoFactor,
  buildOtpAuthUri,
  clearSecureSessionCookie,
  consumeRecoveryCode,
  decryptSecret,
  disableTwoFactor,
  emitSecureSessionCookie,
  generateRecoveryCodes,
  generateTotpSecret,
  getClientIp,
  getTwoFactorRecord,
  parseCookies,
  SESSION_COOKIE_NAME,
  setTwoFactorPending,
  signSessionToken,
  updateTwoFactorCounter,
  verifyFirebaseIdToken,
  verifySessionToken,
  verifyTotpCode,
} from './server/securityCore.ts';
import {
  getAdminAutoOverview,
  getAutoExamAdminSubmissions,
  getAutoExamPublicResults,
  getPublicAutoSchedule,
  overrideAutoExamForDate,
  prepareAutoExamForDate,
  publishAutoExamResultNow,
  startAutoExamScheduler,
  submitAutoExam,
  updateAutoExamSettings,
  type AutoExamQuestion,
  type OnlineQuestionGeneratorFn,
} from './server/autoExamScheduler.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Read Firebase project ID & database ID for IAM-free RSA JWT verification and REST subscription checks
let defaultFirebaseProjectId = process.env.FIREBASE_PROJECT_ID?.trim() || '';
let defaultFirestoreDatabaseId = process.env.FIRESTORE_DATABASE_ID?.trim() || '(default)';
try {
  const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
      projectId?: string;
      firestoreDatabaseId?: string;
    };
    if (!defaultFirebaseProjectId && cfg.projectId) {
      defaultFirebaseProjectId = cfg.projectId;
    }
    if (process.env.FIRESTORE_DATABASE_ID?.trim()) {
      defaultFirestoreDatabaseId = process.env.FIRESTORE_DATABASE_ID.trim();
    } else if (cfg.firestoreDatabaseId) {
      defaultFirestoreDatabaseId = cfg.firestoreDatabaseId;
    }
  }
} catch {
  // ignore missing config
}

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.disable('x-powered-by');
app.set('trust proxy', 1);

// Hardened HTTP security headers (iframe-compatible: intentionally omits X-Frame-Options)
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  res.setHeader(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=(), payment=(), usb=()'
  );
  if (process.env.NODE_ENV === 'production') {
    res.setHeader(
      'Content-Security-Policy',
      [
        "default-src 'self'",
        "base-uri 'self'",
        "object-src 'none'",
        "script-src 'self' 'unsafe-inline' 'unsafe-eval' blob: https://challenges.cloudflare.com https://apis.google.com https://*.google.com https://*.gstatic.com https://*.googleapis.com https://*.googleusercontent.com",
        "worker-src 'self' blob:",
        "manifest-src 'self'",
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "font-src 'self' https://fonts.gstatic.com data:",
        "img-src 'self' data: blob: https:",
        "media-src 'self' data: blob: https:",
        "frame-src 'self' https://challenges.cloudflare.com https://accounts.google.com https://*.firebaseapp.com https://*.google.com",
        "connect-src 'self' https: wss:",
      ].join('; ')
    );
  }
  if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

app.use(express.json({ limit: '100kb' }));

// Allow cross-origin API requests only from Capacitor Android APK and GitHub Pages
const ALLOWED_ORIGIN_PATTERNS = [
  /^https?:\/\/localhost(:\d+)?$/,
  /^capacitor:\/\/localhost$/,
  /^ionic:\/\/localhost$/,
  /^https:\/\/[a-z0-9-]+\.github\.io$/,
];

app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && ALLOWED_ORIGIN_PATTERNS.some((re) => re.test(origin))) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
  }
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  next();
});

// CSRF origin check for cookie-authenticated mutating routes
function verifyCsrfOrigin(req: express.Request, res: express.Response, next: express.NextFunction) {
  const origin = req.headers.origin;
  const xRequestedWith = req.headers['x-requested-with'];
  if (xRequestedWith === 'XMLHttpRequest') return next();
  if (!origin) return next();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  try {
    const originHost = new URL(origin).host;
    if (originHost === host || ALLOWED_ORIGIN_PATTERNS.some((re) => re.test(origin))) {
      return next();
    }
  } catch {
    // malformed Origin header
  }
  return res.status(403).json({ error: 'নিরাপত্তা যাচাই ব্যর্থ হয়েছে (Invalid Origin)।' });
}

// Sliding-window rate limiter (IP + optional user/account key) with standard 429 & X-RateLimit headers
function createRateLimiter(options: {
  windowMs: number;
  max: number;
  message: string;
  keyFn?: (req: express.Request) => string;
}) {
  const hits = new Map<string, number[]>();
  let lastSweep = Date.now();

  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const now = Date.now();
    if (now - lastSweep > options.windowMs * 2) {
      lastSweep = now;
      for (const [k, list] of hits.entries()) {
        const active = list.filter((t) => now - t < options.windowMs);
        if (active.length === 0) hits.delete(k);
        else hits.set(k, active);
      }
    }

    const clientIp = getClientIp(req);
    const extraKey = options.keyFn ? options.keyFn(req).slice(0, 80) : '';
    const key = extraKey ? `${clientIp}:${extraKey}` : clientIp;
    const windowStart = now - options.windowMs;
    const recent = (hits.get(key) || []).filter((t) => t > windowStart);

    res.setHeader('X-RateLimit-Limit', String(options.max));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, options.max - recent.length)));

    if (recent.length >= options.max) {
      const retryAfterSec = Math.max(1, Math.ceil((recent[0] + options.windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.setHeader('X-RateLimit-Remaining', '0');
      return res.status(429).json({
        error: options.message,
        retryAfterSeconds: retryAfterSec,
      });
    }

    recent.push(now);
    hits.set(key, recent);
    next();
  };
}

const apiGeneralLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 120,
  message: 'অতিরিক্ত অনুরোধ পাঠানো হয়েছে। অনুগ্রহ করে ১ মিনিট পর আবার চেষ্টা করুন।',
});

const authBruteForceLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 15,
  message: 'অতিরিক্ত লগইন প্রচেষ্টা শনাক্ত হয়েছে। নিরাপত্তার জন্য ১৫ মিনিট পর আবার চেষ্টা করুন।',
});

const twoFactorBruteForceLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: 'পরপর ভুল ২FA কোড দেওয়া হয়েছে। অ্যাকাউন্ট সুরক্ষায় ১৫ মিনিটের জন্য লক করা হলো।',
  keyFn: (req) => {
    const cookies = parseCookies(req.headers.cookie);
    const sess = verifySessionToken(cookies[SESSION_COOKIE_NAME]);
    return sess?.uid || '';
  },
});

const otpRequestLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 3,
  message: 'অতিরিক্ত OTP অনুরোধ পাঠানো হয়েছে। অনুগ্রহ করে ১০ মিনিট পর আবার চেষ্টা করুন।',
  keyFn: (req) => String((req.body as { target?: unknown } | undefined)?.target || '').slice(0, 40),
});

const turnstileCheckLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 20,
  message: 'বট যাচাইয়ের সীমা অতিক্রম করেছে। ১ মিনিট পর চেষ্টা করুন।',
});

const questionGenMinuteLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 10,
  message: 'খুব দ্রুত প্রশ্নপত্র তৈরির চেষ্টা হচ্ছে। অনুগ্রহ করে ১ মিনিট অপেক্ষা করে আবার চেষ্টা করুন।',
});

const questionGenHourLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000,
  max: 60,
  message: 'আপনার ঘণ্টাভিত্তিক প্রশ্নপত্র তৈরির সীমা শেষ হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।',
});

app.use('/api', apiGeneralLimiter);

// Helper: authenticate caller via HttpOnly signed session cookie OR verified Firebase Bearer ID token
async function resolveAuthenticatedUser(
  req: express.Request
): Promise<{ uid: string; email: string; name?: string; twoFactorVerified: boolean; fromCookie: boolean } | null> {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const fbUser = await verifyFirebaseIdToken(token, defaultFirebaseProjectId);
    if (fbUser && fbUser.emailVerified) {
      const cookies = parseCookies(req.headers.cookie);
      const sess = verifySessionToken(cookies[SESSION_COOKIE_NAME]);
      return {
        uid: fbUser.uid,
        email: fbUser.email,
        name: fbUser.name,
        twoFactorVerified: Boolean(sess && sess.uid === fbUser.uid && sess.twoFactorVerified),
        fromCookie: false,
      };
    }
  }
  const cookies = parseCookies(req.headers.cookie);
  const sess = verifySessionToken(cookies[SESSION_COOKIE_NAME]);
  if (sess) {
    return {
      uid: sess.uid,
      email: sess.email,
      name: sess.name,
      twoFactorVerified: sess.twoFactorVerified,
      fromCookie: true,
    };
  }
  return null;
}

function cleanText(val: unknown, fallback: string, maxLen: number): string {
  const s = String(val ?? fallback)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim();
  return (s || fallback).slice(0, maxLen);
}

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

interface GenerateQuestionRequest {
  classLevel?: string;
  subject?: string;
  subjectCode?: string;
  topic?: string;
  paperType?: string;
  questionCount?: number;
  simpleMcqCount?: number;
  multiMcqCount?: number;
  contextMcqCount?: number;
  shortCount?: number;
  cqCount?: number;
  descriptiveCount?: number;
  diagramCount?: number;
  cqMarks?: number;
  shortMarks?: number;
  descriptiveMarks?: number;
  diagramMarks?: number;
  mcqMarks?: number;
  layoutMode?: string;
  includeAnswerKey?: boolean;
  difficulty?: string;
  institutionHeader?: string;
  boardName?: string;
  examName?: string;
  examYear?: string;
  sectionOrder?: string[];
  duration?: string;
  totalMarks?: number;
  customPrompt?: string;
  fullMarksOverride?: number;
  answerCounts?: Partial<Record<'creative' | 'short' | 'descriptive' | 'diagram' | 'mcq', number>>;
}

const QUESTION_PAPER_SCHEMA = {
  type: 'object',
  properties: {
    title: {
      type: 'string',
      description: 'Formal Bengali exam paper title.',
    },
    instructions: {
      type: 'string',
      description: 'Short exam instructions in Bengali.',
    },
    questions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          number: { type: 'integer' },
          sectionNumber: { type: 'integer' },
          type: {
            type: 'string',
            enum: ['mcq', 'short', 'descriptive', 'creative', 'diagram'],
          },
          mcqSubType: {
            type: 'string',
            enum: ['simple', 'multi', 'context'],
          },
          groupId: { type: 'string' },
          marks: { type: 'number' },
          question: { type: 'string' },
          stem: { type: 'string' },
          wordBox: {
            type: 'array',
            items: { type: 'string' },
            description: 'Optional clue words ONLY when the question itself is a fill-in-the-blanks with box clues.',
          },
          diagramTemplate: {
            type: 'string',
            enum: [
              'right_triangle',
              'circle_chord',
              'electric_circuit',
              'rectangle_diagonal',
              'bar_chart',
              'ray_diagram',
              'plant_cell',
              'equilateral_triangle',
              'coordinate_graph',
            ],
          },
          diagramCaption: { type: 'string' },
          options: {
            type: 'array',
            items: { type: 'string' },
          },
          subQuestions: {
            type: 'array',
            items: { type: 'string' },
            description: 'Sub-questions with tab-separated clean mark digit and NO brackets, e.g. "ক. ...\\t১".',
          },
          answer: { type: 'string' },
          explanation: { type: 'string' },
        },
        required: ['number', 'type', 'marks', 'question', 'answer'],
      },
    },
  },
  required: ['title', 'instructions', 'questions'],
};

async function verifyUserHasProAccessServer(
  req: express.Request,
  caller: { uid: string; email: string }
): Promise<{ ok: true; isAdmin: boolean } | { ok: false; status: number; code: string; message: string }> {
  if (caller.email.trim().toLowerCase() === SUPER_ADMIN_EMAIL) {
    return { ok: true, isAdmin: true };
  }
  const authHeader = req.headers.authorization;
  const bearerToken =
    typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : '';
  if (!bearerToken) {
    return {
      ok: false,
      status: 401,
      code: 'auth_required',
      message: 'প্রশ্নপত্র তৈরি করতে পুনরায় লগইন করুন।',
    };
  }
  if (!defaultFirebaseProjectId) {
    return {
      ok: false,
      status: 503,
      code: 'subscription_check_unavailable',
      message: 'সাবস্ক্রিপশন যাচাই সেবা এখন অনুপলব্ধ। একটু পরে চেষ্টা করুন।',
    };
  }
  const dbSegment = encodeURIComponent(defaultFirestoreDatabaseId || '(default)');
  const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(defaultFirebaseProjectId)}/databases/${dbSegment}/documents/subscriptions/${encodeURIComponent(caller.uid)}`;
  try {
    const resp = await fetch(docUrl, {
      method: 'GET',
      headers: { Authorization: `Bearer ${bearerToken}` },
      signal: AbortSignal.timeout(8000),
    });
    if (resp.status === 404) {
      return {
        ok: false,
        status: 403,
        code: 'pro_required',
        message: 'প্রশ্নপত্র জেনারেটর শুধুমাত্র প্রো সদস্যদের জন্য।',
      };
    }
    if (resp.status === 401) {
      return {
        ok: false,
        status: 401,
        code: 'auth_required',
        message: 'লগইন সেশন মেয়াদোত্তীর্ণ হয়েছে। পুনরায় লগইন করুন।',
      };
    }
    if (!resp.ok) {
      return {
        ok: false,
        status: 503,
        code: 'subscription_check_unavailable',
        message: 'প্রো সদস্যতা যাচাই করা যায়নি। অনুগ্রহ করে একটু পর আবার চেষ্টা করুন।',
      };
    }
    const docData = (await resp.json()) as {
      fields?: {
        status?: { stringValue?: string };
        expiresAt?: { stringValue?: string; timestampValue?: string; integerValue?: string };
      };
    };
    const status = docData.fields?.status?.stringValue;
    const rawExpires =
      docData.fields?.expiresAt?.timestampValue ||
      docData.fields?.expiresAt?.stringValue ||
      docData.fields?.expiresAt?.integerValue;
    const expiresMs = rawExpires
      ? /^\d+$/.test(rawExpires)
        ? Number(rawExpires)
        : Date.parse(rawExpires)
      : NaN;
    if (status === 'active' && Number.isFinite(expiresMs) && expiresMs > Date.now()) {
      return { ok: true, isAdmin: false };
    }
    return {
      ok: false,
      status: 403,
      code: 'pro_required',
      message: 'প্রশ্নপত্র জেনারেটর শুধুমাত্র সক্রিয় প্রো সদস্যদের জন্য।',
    };
  } catch {
    return {
      ok: false,
      status: 503,
      code: 'subscription_check_unavailable',
      message: 'প্রো সদস্যতা যাচাই করতে সংযোগ সমস্যা হয়েছে। আবার চেষ্টা করুন।',
    };
  }
}

app.post('/api/generate-questions', questionGenMinuteLimiter, questionGenHourLimiter, async (req, res) => {
  try {
    // 1. Server-authoritative authentication check BEFORE quota/Turnstile/Gemini calls
    const caller = await resolveAuthenticatedUser(req);
    if (!caller) {
      return res.status(401).json({
        error: 'প্রশ্নপত্র তৈরি করতে আগে লগইন করুন।',
        code: 'auth_required',
      });
    }

    // 2. Server-authoritative Pro subscription verification via Firestore REST (Super Admin allowed)
    const proCheck = await verifyUserHasProAccessServer(req, caller);
    if (!proCheck.ok) {
      return res.status(proCheck.status).json({
        error: proCheck.message,
        code: proCheck.code,
      });
    }

    if (!process.env.GEMINI_API_KEY) {
      return res.status(500).json({
        error: 'সার্ভারে GEMINI_API_KEY সেট করা নেই। অনুগ্রহ করে Settings > Secrets থেকে API Key যুক্ত করুন।',
      });
    }

    const body = (req.body ?? {}) as GenerateQuestionRequest;
    if (typeof body !== 'object' || Array.isArray(body)) {
      return res.status(400).json({ error: 'অবৈধ অনুরোধ ফরম্যাট।' });
    }
    const classLevel = cleanText(body.classLevel, '৯ম-১০ম (SSC)', 80);
    const subject = cleanText(body.subject, 'গণিত', 100);
    const subjectCode = cleanText(body.subjectCode, '', 20);
    const topic = cleanText(body.topic, 'সম্পূর্ণ সিলেবাস', 160);
    const paperType = cleanText(body.paperType, 'mixed', 40);
    const difficulty = cleanText(body.difficulty, 'মাঝারি', 40);
    const institutionHeader = cleanText(body.institutionHeader, '', 160);
    const boardName = cleanText(body.boardName, 'সকল বোর্ড মান', 80);
    const examName = cleanText(body.examName, '', 100);
    const examYear = cleanText(body.examYear, '', 20);
    const layoutMode = cleanText(body.layoutMode, 'a4_2p_2col', 30);
    const sectionOrder = Array.isArray(body.sectionOrder) && body.sectionOrder.length > 0
      ? body.sectionOrder.filter((s) => ['creative', 'short', 'descriptive', 'diagram', 'mcq'].includes(s))
      : ['creative', 'short', 'descriptive', 'mcq'];

    const customPrompt = cleanText(body.customPrompt, '', 1500);
    const rawFullOverride = Number(body.fullMarksOverride);
    const fullMarksOverride =
      Number.isFinite(rawFullOverride) && rawFullOverride > 0 && rawFullOverride <= 500
        ? Number(rawFullOverride.toFixed(2))
        : undefined;
    const rawAnswerCounts =
      body.answerCounts && typeof body.answerCounts === 'object' ? body.answerCounts : {};
    const sanitizeAnswerCount = (key: 'creative' | 'short' | 'descriptive' | 'diagram' | 'mcq', maxPrinted: number) => {
      const n = Number(rawAnswerCounts[key]);
      if (!Number.isFinite(n) || n <= 0) return undefined;
      const floored = Math.floor(n);
      return floored < maxPrinted ? floored : undefined;
    };

    const cqMarks = Math.max(0.5, Math.min(Number(body.cqMarks) || 10, 100));
    const shortMarks = Math.max(0.5, Math.min(Number(body.shortMarks) || 2, 50));
    const descriptiveMarks = Math.max(0.5, Math.min(Number(body.descriptiveMarks) || 10, 100));
    const diagramMarks = Math.max(0.5, Math.min(Number(body.diagramMarks) || 5, 50));
    const mcqMarks = Math.max(0.25, Math.min(Number(body.mcqMarks) || 1, 20));

    const hasGranular =
      body.simpleMcqCount !== undefined ||
      body.multiMcqCount !== undefined ||
      body.contextMcqCount !== undefined ||
      body.shortCount !== undefined ||
      body.cqCount !== undefined ||
      body.descriptiveCount !== undefined ||
      body.diagramCount !== undefined;

    let typeInstruction = '';
    const effectiveAnswerCounts: Partial<Record<'creative' | 'short' | 'descriptive' | 'diagram' | 'mcq', number>> = {};

    if (hasGranular) {
      const simpleMcq = Math.max(0, Math.min(Number(body.simpleMcqCount) || 0, 100));
      const multiMcq = Math.max(0, Math.min(Number(body.multiMcqCount) || 0, 30));
      const contextMcq = Math.max(0, Math.min(Number(body.contextMcqCount) || 0, 20));
      const shortQ = Math.max(0, Math.min(Number(body.shortCount) || 0, 30));
      const cqQ = Math.max(0, Math.min(Number(body.cqCount) || 0, 15));
      const descQ = Math.max(0, Math.min(Number(body.descriptiveCount) || 0, 20));
      const diagramQ = Math.max(0, Math.min(Number(body.diagramCount) || 0, 10));
      const totalMcq = simpleMcq + multiMcq + contextMcq;
      const totalPrinted = totalMcq + shortQ + cqQ + descQ + diagramQ;

      if (totalPrinted === 0 && !customPrompt) {
        return res.status(400).json({ error: 'কমপক্ষে ১টি প্রশ্ন সংখ্যা অথবা কাস্টম চাহিদা লিখুন।' });
      }
      if (totalPrinted > 105) {
        return res.status(400).json({ error: 'একটি প্রশ্নপত্রে সর্বোচ্চ ১০৫টি প্রশ্ন তৈরি করা যায়।' });
      }

      if (totalPrinted === 0 && customPrompt) {
        typeInstruction =
          'ব্যবহারকারীর কাস্টম চাহিদা অনুযায়ী উপযুক্ত বিভাগ (creative / short / descriptive / diagram / mcq), প্রশ্ন সংখ্যা, প্রতি প্রশ্নের মান (marks), উদ্দীপক/wordBox/options/subQuestions এবং sectionNumber (প্রতিটি বিভাগে আলাদাভাবে ১ থেকে শুরু) নির্ধারণ করে সম্পূর্ণ প্রশ্নপত্র তৈরি করুন।';
      } else {
        const parts: string[] = [];
        const cqAns = sanitizeAnswerCount('creative', cqQ);
        const shortAns = sanitizeAnswerCount('short', shortQ);
        const descAns = sanitizeAnswerCount('descriptive', descQ);
        const diagAns = sanitizeAnswerCount('diagram', diagramQ);
        const mcqAns = sanitizeAnswerCount('mcq', totalMcq);
        if (cqAns) effectiveAnswerCounts.creative = cqAns;
        if (shortAns) effectiveAnswerCounts.short = shortAns;
        if (descAns) effectiveAnswerCounts.descriptive = descAns;
        if (diagAns) effectiveAnswerCounts.diagram = diagAns;
        if (mcqAns) effectiveAnswerCounts.mcq = mcqAns;

        for (const sec of sectionOrder) {
          if (sec === 'creative' && cqQ > 0) {
            const pickNote = cqAns ? ` (মোট ${cqQ}টি প্রশ্ন থাকবে, যেকোনো ${cqAns}টির উত্তর দিতে হবে)` : '';
            parts.push(
              `সৃজনশীল বিভাগ: ঠিক ${cqQ}টি সৃজনশীল প্রশ্ন${pickNote} (type: "creative", marks: ${cqMarks}, sectionNumber: ১ থেকে ${cqQ})। প্রতিটি প্রশ্নে সংক্ষিপ্ত বাস্তবভিত্তিক উদ্দীপক (stem), ৪টি subQuestions যেখানে প্রতিটি লাইনের শেষে ট্যাব (\\t) দিয়ে কোনো ব্র্যাকেট ছাড়াই শুধু নম্বর থাকবে (যেমন: "ক. জ্ঞানমূলক প্রশ্ন?\\t১", "খ. ...\\t২", "গ. ...\\t৩", "ঘ. ...\\t৪") — কোনো [] বা () ব্র্যাকেট ব্যবহার করবেন না।`
            );
          }
          if (sec === 'short' && shortQ > 0) {
            const pickNote = shortAns ? ` (মোট ${shortQ}টি প্রশ্ন থেকে যেকোনো ${shortAns}টির উত্তর দিতে হবে)` : '';
            parts.push(
              `সংক্ষিপ্ত বিভাগ: ঠিক ${shortQ}টি সংক্ষিপ্ত প্রশ্ন${pickNote} (type: "short", marks: ${shortMarks}, sectionNumber: ১ থেকে ${shortQ}, answer-এ স্পষ্ট সংক্ষিপ্ত উত্তর)।`
            );
          }
          if (sec === 'descriptive' && descQ > 0) {
            const pickNote = descAns ? ` (মোট ${descQ}টি প্রশ্ন থেকে যেকোনো ${descAns}টির উত্তর দিতে হবে)` : '';
            parts.push(
              `বর্ণনামূলক বিভাগ: ঠিক ${descQ}টি বর্ণনামূলক প্রশ্ন${pickNote} (type: "descriptive", marks: ${descriptiveMarks}, sectionNumber: ১ থেকে ${descQ}; প্রবন্ধ/অনুচ্ছেদ/সারাংশ/ভাবসম্প্রসারণ/পত্র/আবেদনপত্র/অনুবাদ/বিস্তারিত আলোচনা/ব্যাখ্যা। উপ-প্রশ্ন থাকলে শেষে ট্যাব দিয়ে ব্র্যাকেটবিহীন নম্বর দিন)। শূন্যস্থান পূরণের ক্লু-বক্স প্রশ্ন হলে কেবল wordBox অ্যারেতে শব্দ দিন।`
            );
          }
          if (sec === 'diagram' && diagramQ > 0) {
            const pickNote = diagAns ? ` (মোট ${diagramQ}টি প্রশ্ন থেকে যেকোনো ${diagAns}টির উত্তর দিতে হবে)` : '';
            parts.push(
              `চিত্রভিত্তিক বিভাগ: ঠিক ${diagramQ}টি চিত্রভিত্তিক প্রশ্ন${pickNote} (type: "diagram", marks: ${diagramMarks}, sectionNumber: ১ থেকে ${diagramQ})। মানানসই diagramTemplate, diagramCaption ও ব্র্যাকেটবিহীন ট্যাব-নম্বরসহ subQuestions দিন।`
            );
          }
          if (sec === 'mcq' && totalMcq > 0) {
            const mcqDetails: string[] = [];
            if (simpleMcq > 0) {
              mcqDetails.push(
                `${simpleMcq}টি সাধারণ MCQ (mcqSubType: "simple", marks: ${mcqMarks}, ৪টি options ক/খ/গ/ঘ ছাড়া শুধু উত্তর)`
              );
            }
            if (multiMcq > 0) {
              mcqDetails.push(
                `${multiMcq}টি বহুপদী সমাপ্তিসূচক MCQ (mcqSubType: "multi", marks: ${mcqMarks}; নতুন লাইনে i. ..., ii. ..., iii. ... ও শেষ লাইনে "নিচের কোনটি সঠিক?"; options: ["i ও ii", "ii ও iii", "i ও iii", "i, ii ও iii"])`
              );
            }
            if (contextMcq > 0) {
              mcqDetails.push(
                `${contextMcq}টি অভিন্ন তথ্যভিত্তিক MCQ (mcqSubType: "context", marks: ${mcqMarks}; ২টি করে groupId যেমন "ctx-1" দিন, প্রথমটির stem-এ "উদ্দীপকটি পড়ে X ও Y নং প্রশ্নের উত্তর দাও:\\n<উদ্দীপক>" যেখানে X ও Y হবে MCQ বিভাগের নিজস্ব sectionNumber)`
              );
            }
            const pickNote = mcqAns ? ` (মোট ${totalMcq}টি থেকে যেকোনো ${mcqAns}টির উত্তর দিতে হবে)` : '';
            parts.push(
              `বহুনির্বাচনি বিভাগ (sectionNumber আলাদাভাবে ১ থেকে ${totalMcq} পর্যন্ত শুরু হবে)${pickNote}: ${mcqDetails.join('; ')}।`
            );
          }
        }
        typeInstruction = `অত্যন্ত গুরুত্বপূর্ণ: প্রতিটি বিভাগের প্রশ্নের sectionNumber আলাদাভাবে ১ থেকে শুরু করতে হবে। ক্রম অনুসারে তৈরি করুন:\n- ${parts.join('\n- ')}\nপ্রতিটি MCQ-এর answer-এ অবশ্যই সঠিক option-টির হুবহু টেক্সট থাকবে।`;
      }
    } else {
      const count = Math.min(Math.max(Number(body.questionCount) || 10, 3), 100);
      typeInstruction =
        paperType === 'mcq'
          ? `ঠিক ${count}টি বহুনির্বাচনি প্রশ্ন (type: "mcq", mcqSubType: "simple", marks: ${mcqMarks}) তৈরি করুন। প্রতিটি প্রশ্নে ৪টি options (ক, খ, গ, ঘ ছাড়াই) থাকবে এবং answer-এ সঠিক option-টির হুবহু টেক্সট থাকবে।`
          : paperType === 'short'
          ? `ঠিক ${count}টি সংক্ষিপ্ত প্রশ্ন (type: "short", marks: ${shortMarks}) তৈরি করুন।`
          : paperType === 'descriptive'
          ? `ঠিক ${Math.min(count, 15)}টি বর্ণনামূলক প্রশ্ন (type: "descriptive", marks: ${descriptiveMarks}) তৈরি করুন।`
          : paperType === 'creative'
          ? `ঠিক ${Math.min(count, 8)}টি সৃজনশীল প্রশ্ন (type: "creative", marks: ${cqMarks}) তৈরি করুন।`
          : `একটি মিশ্র প্রশ্নপত্র তৈরি করুন যেখানে প্রতিটি বিভাগের sectionNumber আলাদাভাবে ১ থেকে শুরু হবে: ২টি সৃজনশীল প্রশ্ন (creative, ${cqMarks}), ১টি বর্ণনামূলক প্রশ্ন (descriptive, ${descriptiveMarks}), এবং ২০টি MCQ (mcq, ${mcqMarks})।`;
    }

    const layoutNote =
      layoutMode === 'a3_booklet'
        ? 'A3 বুকলেট প্রিন্ট (১০০ নম্বরের জন্য উপযোগী, ২ প্যানেল ল্যান্ডস্কেপ)'
        : layoutMode === 'a4_1p_1col'
        ? 'A4 এক পৃষ্ঠা সিঙ্গেল কলাম'
        : layoutMode === 'a4_1p_2col'
        ? 'A4 এক পৃষ্ঠা ডাবল কলাম'
        : layoutMode === 'a4_2p_1col'
        ? 'A4 দুই পৃষ্ঠা সিঙ্গেল কলাম'
        : 'A4 দুই পৃষ্ঠা ডাবল কলাম';

    const prompt = `বাংলাদেশের জাতীয় শিক্ষাক্রম ও পাঠ্যপুস্তক বোর্ড (NCTB) এবং "${boardName}"-এর বাস্তব বোর্ড/স্কুল/কলেজ পরীক্ষার প্রশ্নপত্রের আদলে সম্পূর্ণ শুদ্ধ বাংলা ভাষায় একটি ছাপার উপযোগী ও নির্ভুল প্রশ্নপত্র তৈরি করুন।

বোর্ড মান: ${boardName}
${examName ? `পরীক্ষার নাম: ${examName}` : ''}
${examYear ? `সাল: ${examYear}` : ''}
শ্রেণি: ${classLevel}
বিষয়: ${subject}${subjectCode ? ` (কোড: ${subjectCode})` : ''}
অধ্যায় / টপিক: ${topic}
কাঠিন্যের মাত্রা: ${difficulty}
কাগজের লেআউট: ${layoutNote}
${institutionHeader ? `প্রতিষ্ঠানের নাম: ${institutionHeader}` : ''}
${fullMarksOverride ? `নির্ধারিত পূর্ণমান: ${fullMarksOverride}` : ''}
${customPrompt ? `\nব্যবহারকারীর বিশেষ/কাস্টম চাহিদা (সর্বোচ্চ অগ্রাধিকার দিয়ে হুবহু পূরণ করুন):\n"""\n${customPrompt}\n"""\n` : ''}
নির্দেশনা: ${typeInstruction}

শর্তাবলী:
- প্রশ্নপত্রের ভাষা হবে প্রাঞ্জল, একাডেমিক, সংক্ষিপ্ত ও নির্ভুল — অপ্রয়োজনীয় বাড়তি বাক্য বর্জনীয়।
- কোনো প্রশ্নের বা উপ-প্রশ্নের নম্বরের চারপাশে [] বা () ব্র্যাকেট দেবেন না। উপ-প্রশ্নের শেষে ট্যাব (\\t) দিয়ে শুধু মান সংখ্যা লিখুন (যেমন: "ক. ...\\t১")।
- গণিত/বিজ্ঞানের ক্ষেত্রে পরিষ্কার ইউনিকোড চিহ্ন ব্যবহার করুন (x², H₂O, θ, √, ±, °, →, ⊥, Δ, ∠)।
- answer এবং explanation স্পষ্ট ও সংক্ষিপ্ত বাংলায় দিন।
- সব লেখা বাংলায় রাখুন (শুধু ইংরেজি বিষয়ের ক্ষেত্রে বা ব্যবহারকারী ইংরেজিতে চাহিদা দিলে ইংরেজি বাক্য ব্যবহার করুন)।`;

    let interaction;
    try {
      interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        system_instruction:
          'আপনি বাংলাদেশের একজন অভিজ্ঞ প্রধান শিক্ষক ও সকল শিক্ষাবোর্ডের প্রশ্নপত্র প্রণেতা। দ্রুত, নির্ভুল, পরিষ্কার ও A4 প্রিন্ট-উপযোগী JSON প্রশ্নপত্র তৈরি করুন। প্রতিটি বিভাগের sectionNumber অবশ্যই ১ থেকে শুরু করুন।',
        generation_config: {
          thinking_level: 'minimal',
        },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: QUESTION_PAPER_SCHEMA,
        },
      });
    } catch (primaryErr) {
      const msg = primaryErr instanceof Error ? primaryErr.message : '';
      if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
        throw primaryErr;
      }
      interaction = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: prompt,
        system_instruction:
          'আপনি বাংলাদেশের একজন অভিজ্ঞ প্রধান শিক্ষক ও সকল শিক্ষাবোর্ডের প্রশ্নপত্র প্রণেতা। দ্রুত, নির্ভুল, পরিষ্কার ও A4 প্রিন্ট-উপযোগী JSON প্রশ্নপত্র তৈরি করুন। প্রতিটি বিভাগের sectionNumber অবশ্যই ১ থেকে শুরু করুন।',
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: QUESTION_PAPER_SCHEMA,
        },
      });
    }

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      return res.status(502).json({
        error: 'প্রশ্নপত্র তৈরি করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।',
      });
    }

    const parsed = JSON.parse(rawText);
    const normalizedQuestions = Array.isArray(parsed.questions)
      ? (() => {
          const secCounters: Record<string, number> = {};
          return parsed.questions.map((q: Record<string, unknown>, idx: number) => {
            const type = String(q.type || 'mcq');
            secCounters[type] = (secCounters[type] || 0) + 1;
            return {
              ...q,
              number: idx + 1,
              sectionNumber: secCounters[type],
            };
          });
        })()
      : [];

    const sectionCounts: Record<string, number> = {};
    const sectionMarksByType: Record<string, number[]> = {};
    for (const q of normalizedQuestions) {
      const t = String(q.type || 'mcq');
      sectionCounts[t] = (sectionCounts[t] || 0) + 1;
      if (!sectionMarksByType[t]) sectionMarksByType[t] = [];
      sectionMarksByType[t].push(Number(q.marks) || 1);
    }

    const sectionMeta: Record<string, { answerCount?: number; instruction?: string }> = {};
    const bnDigits = (n: number) =>
      String(n).replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]);
    let computedTotal = 0;
    for (const [secKey, marksArr] of Object.entries(sectionMarksByType)) {
      const ans = effectiveAnswerCounts[secKey as 'creative' | 'short' | 'descriptive' | 'diagram' | 'mcq'];
      if (ans && ans > 0 && ans < marksArr.length) {
        sectionMeta[secKey] = {
          answerCount: ans,
          instruction: `মোট ${bnDigits(marksArr.length)}টি প্রশ্ন থেকে যেকোনো ${bnDigits(ans)}টির উত্তর দাও।`,
        };
        computedTotal += marksArr.slice(0, ans).reduce((a, b) => a + b, 0);
      } else {
        computedTotal += marksArr.reduce((a, b) => a + b, 0);
      }
    }

    const totalMarks = fullMarksOverride ?? Number(computedTotal.toFixed(2));
    const presentTypes = Array.from(
      new Set(normalizedQuestions.map((q: { type?: unknown }) => String(q.type || 'mcq')))
    );
    const computedPaperType = presentTypes.length > 1 ? 'mixed' : presentTypes[0] || paperType;
    const includeAnswerKey = body.includeAnswerKey !== false;

    return res.json({
      ...parsed,
      questions: normalizedQuestions,
      classLevel,
      subject,
      subjectCode,
      topic,
      paperType: computedPaperType,
      layoutMode,
      marksPerSection: {
        creative: cqMarks,
        short: shortMarks,
        descriptive: descriptiveMarks,
        diagram: diagramMarks,
        mcq: mcqMarks,
      },
      sectionMeta: Object.keys(sectionMeta).length > 0 ? sectionMeta : undefined,
      fullMarksOverride,
      customPrompt: customPrompt || undefined,
      difficulty,
      institutionHeader,
      boardName,
      examName: examName || parsed.title,
      examYear,
      sectionOrder,
      includeAnswerKey,
      duration: String(
        body.duration ||
          (totalMarks >= 80
            ? '৩ ঘণ্টা'
            : totalMarks >= 50
            ? '১ ঘণ্টা ৩০ মিনিট'
            : computedPaperType === 'creative' || computedPaperType === 'descriptive'
            ? '২ ঘণ্টা ৩০ মিনিট'
            : '৩০ মিনিট')
      ),
      totalMarks,
    });
  } catch (err) {
    console.error('Question generation error:', err);
    const message = err instanceof Error ? err.message : 'Unknown error';
    if (message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED') || message.includes('403')) {
      return res.status(502).json({
        error: 'Gemini API Key সঠিক নয় বা অনুমতি নেই। Settings > Secrets প্যানেলে API Key পরীক্ষা করুন।',
      });
    }
    if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
      return res.status(429).json({
        error: 'API কোটা শেষ হয়ে গেছে। কিছুক্ষণ পর আবার চেষ্টা করুন।',
      });
    }
    return res.status(500).json({
      error: 'প্রশ্নপত্র তৈরি করতে সমস্যা হয়েছে। অনুগ্রহ করে একটু পর আবার চেষ্টা করুন।',
    });
  }
});

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

// Rate limiters for live admission auto-sync
const admissionLiveLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 30,
  message: 'অনেকবার ভর্তি তথ্য অনুরোধ করা হয়েছে। ১ মিনিট পর চেষ্টা করুন।',
});

const admissionForceLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 3,
  message: 'লাইভ রিফ্রেশ সীমা অতিক্রম করেছে। কিছুক্ষণ পর আবার চেষ্টা করুন।',
});

interface LiveAdmissionItemPayload {
  id: string;
  shortCode: string;
  name: string;
  nameEn?: string;
  category: 'university' | 'engineering' | 'medical' | 'rajshahi_board' | 'rajshahi_school' | 'madrasa';
  session?: string;
  applyStart?: string;
  applyEnd?: string;
  applyWindowLabel: string;
  examDate?: string;
  examDateLabel: string;
  feeLabel: string;
  officialUrl: string;
  officialDomain: string;
  portalNote?: string;
  highlights?: string[];
  admitCardNote?: string;
  isRajshahi?: boolean;
}

interface LiveAdmissionCache {
  items: LiveAdmissionItemPayload[];
  sources: Array<{ url: string; title?: string }>;
  syncedAt: string;
  fetchedAtMs: number;
}

const ADMISSION_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours automatic SWR refresh
const ADMISSION_FORCE_COOLDOWN_MS = 10 * 60 * 1000; // 10 min global cooldown for forced refreshes
const OFFICIAL_BD_DOMAIN_RE = /\.(ac|edu|gov|org|com|mil)\.bd$/i;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const SAFE_ADM_ID_RE = /^[a-z0-9-]{3,48}$/;

const ADMISSION_LIVE_SCHEMA = {
  type: 'object',
  properties: {
    updates: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          shortCode: { type: 'string' },
          name: { type: 'string' },
          nameEn: { type: 'string' },
          category: {
            type: 'string',
            enum: ['university', 'engineering', 'medical', 'rajshahi_board', 'rajshahi_school', 'madrasa'],
          },
          session: { type: 'string' },
          applyStart: { type: 'string' },
          applyEnd: { type: 'string' },
          applyWindowLabel: { type: 'string' },
          examDate: { type: 'string' },
          examDateLabel: { type: 'string' },
          feeLabel: { type: 'string' },
          officialUrl: { type: 'string' },
          portalNote: { type: 'string' },
          admitCardNote: { type: 'string' },
          isRajshahi: { type: 'boolean' },
          highlights: {
            type: 'array',
            items: { type: 'string' },
          },
        },
        required: [
          'id',
          'shortCode',
          'name',
          'category',
          'applyWindowLabel',
          'examDateLabel',
          'feeLabel',
          'officialUrl',
        ],
      },
    },
  },
  required: ['updates'],
};

let liveAdmissionCache: LiveAdmissionCache | null = null;
let lastForcedAdmissionMs = 0;
let inFlightAdmissionSync: Promise<LiveAdmissionCache> | null = null;

function sanitizeSafeHttpsUrl(raw: unknown): { url: string; hostname: string } | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || /[\u0000-\u001F\u007F]/.test(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    if (
      !host ||
      host === 'localhost' ||
      /^\d+\.\d+\.\d+\.\d+$/.test(host) ||
      host.includes(':')
    ) {
      return null;
    }
    parsed.protocol = 'https:';
    return { url: parsed.toString(), hostname: host };
  } catch {
    return null;
  }
}

function normalizeLiveAdmissionItem(raw: unknown): LiveAdmissionItemPayload | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const id = cleanText(obj.id, '', 48).toLowerCase();
  if (!SAFE_ADM_ID_RE.test(id)) return null;

  const catRaw = String(obj.category || '');
  const category: LiveAdmissionItemPayload['category'] =
    catRaw === 'university' ||
    catRaw === 'engineering' ||
    catRaw === 'medical' ||
    catRaw === 'rajshahi_board' ||
    catRaw === 'rajshahi_school' ||
    catRaw === 'madrasa'
      ? catRaw
      : 'university';

  const safeLink = sanitizeSafeHttpsUrl(obj.officialUrl);
  if (!safeLink || !OFFICIAL_BD_DOMAIN_RE.test(safeLink.hostname)) {
    return null;
  }

  const name = cleanText(obj.name, '', 140);
  const shortCode = cleanText(obj.shortCode, '', 12).toUpperCase();
  const applyWindowLabel = cleanText(obj.applyWindowLabel, '', 100);
  const examDateLabel = cleanText(obj.examDateLabel, '', 100);
  const feeLabel = cleanText(obj.feeLabel, '', 80);
  if (!name || !shortCode || !applyWindowLabel || !examDateLabel || !feeLabel) return null;

  const applyStartRaw = cleanText(obj.applyStart, '', 10);
  const applyEndRaw = cleanText(obj.applyEnd, '', 10);
  const examDateRaw = cleanText(obj.examDate, '', 10);

  const highlights = Array.isArray(obj.highlights)
    ? obj.highlights
        .map((h) => cleanText(h, '', 120))
        .filter(Boolean)
        .slice(0, 5)
    : undefined;

  return {
    id,
    shortCode,
    name,
    nameEn: cleanText(obj.nameEn, '', 140) || undefined,
    category,
    session: cleanText(obj.session, '২০২৬–২৭', 24),
    applyStart: ISO_DATE_RE.test(applyStartRaw) ? applyStartRaw : undefined,
    applyEnd: ISO_DATE_RE.test(applyEndRaw) ? applyEndRaw : undefined,
    applyWindowLabel,
    examDate: ISO_DATE_RE.test(examDateRaw) ? examDateRaw : undefined,
    examDateLabel,
    feeLabel,
    officialUrl: safeLink.url,
    officialDomain: safeLink.hostname,
    portalNote: cleanText(obj.portalNote, '', 220) || undefined,
    admitCardNote: cleanText(obj.admitCardNote, '', 140) || undefined,
    isRajshahi: typeof obj.isRajshahi === 'boolean' ? obj.isRajshahi : undefined,
    highlights: highlights && highlights.length > 0 ? highlights : undefined,
  };
}

async function fetchLiveAdmissionsFromGoogle(): Promise<LiveAdmissionCache> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('MISSING_GEMINI_KEY');
  }

  const todayIso = new Date().toISOString().slice(0, 10);
  const prompt = `আজকের তারিখ: ${todayIso}। Google Search ব্যবহার করে বাংলাদেশের ২০২৬–২৭ শিক্ষাবর্ষের সরকারি বিশ্ববিদ্যালয়, ইঞ্জিনিয়ারিং, মেডিকেল/নার্সিং, রাজশাহী বোর্ডের ফরম পূরণ এবং রাজশাহী শহরের সকল সরকারি ও বেসরকারি স্কুল, কলেজ, ক্যাডেট কলেজ, বেসরকারি বিশ্ববিদ্যালয় ও মাদ্রাসা যাদের ওয়েবভিত্তিক অনলাইন আবেদন/ফরম পূরণ সুবিধা আছে তাদের সর্বশেষ ভর্তির সময়সূচি, আবেদনের শুরু ও শেষ তারিখ, পরীক্ষার তারিখ, আবেদন ফি এবং অফিসিয়াল .ac.bd/.edu.bd/.gov.bd/.mil.bd/.com.bd (teletalk) ওয়েবসাইট যাচাই করে নিচের JSON কাঠামোতে ফিরিয়ে দিন।

অবশ্যই এই id গুলোর যেগুলোর সাম্প্রতিক তথ্য পাওয়া গেছে সেগুলো আপডেট করুন:
adm-du, adm-ru, adm-ju, adm-cu, adm-ku, adm-jnu, adm-sust, adm-gst, adm-agri, adm-bup, adm-nu, adm-buet, adm-ruet, adm-kuet, adm-cuet, adm-butex, adm-mist, adm-iut, adm-mbbs, adm-afmc, adm-dgnm, adm-hsc-ff, adm-ssc-ff, adm-xi, adm-rc, adm-ngdc, adm-gsa, adm-bteb, adm-rajcpsc, adm-rmsc, adm-rebmsc, adm-rcs, adm-pn, adm-sghs, adm-rus, adm-agrani, adm-cadet, adm-rgcc, adm-rgwc, adm-skcr, adm-rcc, adm-vu, adm-rdskm, adm-mukm, adm-bmeb, adm-iau

এছাড়া রাজশাহী শহরের অন্য কোনো সরকারি/বেসরকারি স্কুল, কলেজ বা মাদ্রাসার নতুন সক্রিয় অনলাইন ভর্তি বা ফরম পূরণের অফিসিয়াল পোর্টাল পাওয়া গেলে তা নতুন id দিয়ে যুক্ত করুন।

নিয়ম:
- সকল লেখা (name, applyWindowLabel, examDateLabel, feeLabel, portalNote, highlights, session) শুদ্ধ বাংলায় দিন।
- applyStart, applyEnd, examDate অবশ্যই YYYY-MM-DD ফরম্যাটে দিন (নিশ্চিত না হলে ফাঁকা রাখুন)।
- officialUrl অবশ্যই শুধুমাত্র অফিসিয়াল .ac.bd, .edu.bd, .gov.bd, .mil.bd, .org.bd বা teletalk.com.bd HTTPS লিংক হতে হবে।
- অনুমান করে কোনো ভুল তারিখ দেবেন না; শুধুমাত্র সার্চে যাচাইকৃত সাম্প্রতিক তথ্য দিন।`;

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: prompt,
    system_instruction:
      'আপনি বাংলাদেশের একজন নির্ভুল শিক্ষা ও ভর্তি তথ্য গবেষক। Google Search থেকে যাচাইকৃত সর্বশেষ অফিসিয়াল ভর্তি সময়সূচি, ফি ও .ac.bd/.edu.bd/.gov.bd লিংক JSON আকারে প্রদান করুন।',
    tools: [{ type: 'google_search' }],
    generation_config: {
      thinking_level: 'low',
    },
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: ADMISSION_LIVE_SCHEMA,
    },
  });

  // Extract grounded Google Search web citation URLs
  const sourceMap = new Map<string, { url: string; title?: string }>();
  for (const step of interaction.steps ?? []) {
    if (step.type === 'model_output') {
      for (const block of step.content ?? []) {
        if (block.type === 'text') {
          for (const ann of block.annotations ?? []) {
            if (ann.type === 'url_citation' && ann.url) {
              const safe = sanitizeSafeHttpsUrl(ann.url);
              if (safe && !sourceMap.has(safe.url)) {
                sourceMap.set(safe.url, {
                  url: safe.url,
                  title: cleanText(ann.title, safe.hostname, 90),
                });
              }
            }
          }
        }
      }
    }
  }

  let rawJson = (interaction.output_text || '').trim();
  if (rawJson.startsWith('```')) {
    rawJson = rawJson.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  }
  const parsed = JSON.parse(rawJson || '{"updates":[]}') as { updates?: unknown[] };
  const normalizedMap = new Map<string, LiveAdmissionItemPayload>();
  if (Array.isArray(parsed.updates)) {
    for (const entry of parsed.updates) {
      const cleanItem = normalizeLiveAdmissionItem(entry);
      if (cleanItem) {
        normalizedMap.set(cleanItem.id, cleanItem);
      }
    }
  }

  return {
    items: Array.from(normalizedMap.values()).slice(0, 40),
    sources: Array.from(sourceMap.values()).slice(0, 12),
    syncedAt: new Date().toISOString(),
    fetchedAtMs: Date.now(),
  };
}

function triggerAdmissionBackgroundSync(): Promise<LiveAdmissionCache> {
  if (!inFlightAdmissionSync) {
    inFlightAdmissionSync = fetchLiveAdmissionsFromGoogle().then((data) => {
      liveAdmissionCache = data;
      return data;
    }).finally(() => {
      inFlightAdmissionSync = null;
    });
  }
  return inFlightAdmissionSync;
}

app.get('/api/admissions/live', admissionLiveLimiter, async (req, res) => {
  const force = req.query.force === '1';
  const now = Date.now();
  const isFresh =
    liveAdmissionCache && now - liveAdmissionCache.fetchedAtMs < ADMISSION_CACHE_TTL_MS;

  // Serve fresh cache immediately
  if (!force && isFresh && liveAdmissionCache) {
    return res.json({
      ok: true,
      cached: true,
      items: liveAdmissionCache.items,
      sources: liveAdmissionCache.sources,
      syncedAt: liveAdmissionCache.syncedAt,
    });
  }

  // Stale-while-revalidate: serve stale cache instantly while refreshing in background
  if (!force && liveAdmissionCache) {
    void triggerAdmissionBackgroundSync().catch((err) => {
      console.error('Background admission sync error:', err instanceof Error ? err.message : err);
    });
    return res.json({
      ok: true,
      cached: true,
      refreshing: true,
      items: liveAdmissionCache.items,
      sources: liveAdmissionCache.sources,
      syncedAt: liveAdmissionCache.syncedAt,
    });
  }

  // Cooldown guard for manual forced refresh
  if (force) {
    const cooledDown = now - lastForcedAdmissionMs >= ADMISSION_FORCE_COOLDOWN_MS;
    if (!cooledDown && liveAdmissionCache) {
      return res.json({
        ok: true,
        cached: true,
        throttled: true,
        items: liveAdmissionCache.items,
        sources: liveAdmissionCache.sources,
        syncedAt: liveAdmissionCache.syncedAt,
      });
    }
    if (!cooledDown && !liveAdmissionCache) {
      return res.status(429).json({
        ok: false,
        error: 'কিছুক্ষণ আগে যাচাই করা হয়েছে। অনুগ্রহ করে কয়েক মিনিট পর আবার চেষ্টা করুন।',
      });
    }
    lastForcedAdmissionMs = now;
  }

  try {
    const data = await triggerAdmissionBackgroundSync();
    return res.json({
      ok: true,
      cached: false,
      items: data.items,
      sources: data.sources,
      syncedAt: data.syncedAt,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown error';
    console.error('Live admission sync error:', msg);
    if (msg === 'MISSING_GEMINI_KEY') {
      return res.status(503).json({
        ok: false,
        error: 'লাইভ Google আপডেট চালু করতে সার্ভারে GEMINI_API_KEY সেট থাকা প্রয়োজন।',
      });
    }
    if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
      return res.status(502).json({
        ok: false,
        error: 'Gemini API Key সঠিক নয় বা অনুমতি নেই।',
      });
    }
    if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
      return res.status(429).json({
        ok: false,
        error: 'লাইভ আপডেটের কোটা সাময়িকভাবে পূর্ণ। একটু পর আবার চেষ্টা করুন।',
      });
    }
    return res.status(502).json({
      ok: false,
      error: 'গুগল থেকে সর্বশেষ ভর্তি তথ্য এখন আনা যায়নি। স্থানীয় যাচাইকৃত তালিকা দেখানো হচ্ছে।',
    });
  }
});

// =============================================================================
// Smart Rajshahi Education News Collector (Super Admin + Pending Queue Only)
// Uses Google Search grounding via @google/genai Interactions API (no unauthorized scraping).
// Note: In-memory scheduler runs while the Node server is active.
// =============================================================================
const SUPER_ADMIN_EMAIL = 'rajeduhub3821@gmail.com';
const NEWS_VALID_CATEGORIES = new Set([
  'admission',
  'routine',
  'result',
  'institution',
  'recruitment',
  'scholarship',
  'board',
  'ministry',
  'campus',
  'notice',
]);

const newsCollectLimiter = createRateLimiter({
  windowMs: 10 * 60 * 1000,
  max: 6,
  message: 'অনেকবার সংবাদ সংগ্রহের চেষ্টা করা হয়েছে। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন।',
});

interface NewsCollectedDraftPayload {
  title: string;
  category: string;
  source: string;
  sourceDomain: string;
  publishedLabel: string;
  publishedAtMs: number;
  excerpt: string;
  body: string;
  externalUrl: string;
  status: 'pending';
  isPinned: false;
  isFeatured: false;
  isAutoCollected: true;
  fingerprint: string;
}

interface NewsScheduleState {
  autoCollectEnabled: boolean;
  intervalHours: 6 | 12 | 24;
  requireApproval: true;
  lastCollectedAt: string;
  lastCollectedCount: number;
  lastSkippedDuplicates: number;
  nextRunAtMs: number;
  bufferedDrafts: NewsCollectedDraftPayload[];
}

const newsScheduleState: NewsScheduleState = {
  autoCollectEnabled: false,
  intervalHours: 12,
  requireApproval: true,
  lastCollectedAt: '',
  lastCollectedCount: 0,
  lastSkippedDuplicates: 0,
  nextRunAtMs: 0,
  bufferedDrafts: [],
};

let newsSchedulerTimer: NodeJS.Timeout | null = null;
let inFlightNewsCollect: Promise<{
  items: NewsCollectedDraftPayload[];
  skippedDuplicates: number;
  sources: { url: string; title?: string }[];
  collectedAt: string;
}> | null = null;

const NEWS_COLLECT_SCHEMA = {
  type: 'object',
  properties: {
    articles: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          category: {
            type: 'string',
            enum: [
              'admission',
              'routine',
              'result',
              'institution',
              'recruitment',
              'scholarship',
              'board',
              'ministry',
              'campus',
              'notice',
            ],
          },
          source: { type: 'string' },
          publishedLabel: { type: 'string' },
          excerpt: { type: 'string' },
          body: { type: 'string' },
          externalUrl: { type: 'string' },
        },
        required: ['title', 'category', 'source', 'excerpt', 'body', 'externalUrl'],
      },
    },
  },
  required: ['articles'],
};

const NEWS_ENHANCE_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    excerpt: { type: 'string' },
    body: { type: 'string' },
  },
  required: ['title', 'excerpt', 'body'],
};

const NEWS_BATCH_ENRICH_SCHEMA = {
  type: 'object',
  properties: {
    summaries: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          idx: { type: 'number' },
          excerpt: { type: 'string' },
          body: { type: 'string' },
        },
        required: ['idx', 'excerpt', 'body'],
      },
    },
  },
  required: ['summaries'],
};

function normalizeNewsUrlKeyServer(rawUrl?: string): string {
  const safe = rawUrl ? sanitizeSafeHttpsUrl(rawUrl) : null;
  if (!safe) return '';
  try {
    const parsed = new URL(safe.url);
    parsed.hash = '';
    const keepParams = new URLSearchParams();
    parsed.searchParams.forEach((value, key) => {
      const k = key.toLowerCase();
      if (!k.startsWith('utm_') && k !== 'fbclid' && k !== 'gclid') {
        keepParams.set(k, value);
      }
    });
    const qs = keepParams.toString();
    const path = parsed.pathname.replace(/\/+$/, '') || '/';
    return `${parsed.hostname.replace(/^www\./i, '').toLowerCase()}${path.toLowerCase()}${qs ? `?${qs}` : ''}`;
  } catch {
    return '';
  }
}

function tokenizeNewsTitle(title: string): string[] {
  return (title || '')
    .toLowerCase()
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[।,:;!?()[\]{}"'“”‘’—–|/\\-]+/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
}

function computeServerNewsFingerprint(title: string, url?: string): string {
  const urlKey = normalizeNewsUrlKeyServer(url);
  if (urlKey) return `u:${urlKey.slice(0, 180)}`;
  return `t:${tokenizeNewsTitle(title).join(' ').slice(0, 160)}`;
}

function isLikelyDuplicateTitle(candidate: string, existingTokenSets: Set<string>[]): boolean {
  const candTokens = new Set(tokenizeNewsTitle(candidate));
  if (candTokens.size < 3) return false;
  for (const prev of existingTokenSets) {
    if (prev.size < 3) continue;
    let overlap = 0;
    for (const tok of candTokens) {
      if (prev.has(tok)) overlap++;
    }
    const union = candTokens.size + prev.size - overlap;
    if (union > 0 && overlap / union >= 0.72) return true;
  }
  return false;
}

async function requireSuperAdminCaller(req: express.Request): Promise<{ uid: string; email: string } | null> {
  const caller = await resolveAuthenticatedUser(req);
  if (!caller) return null;
  if (caller.email.trim().toLowerCase() !== SUPER_ADMIN_EMAIL) return null;
  return { uid: caller.uid, email: caller.email };
}

let geminiSearchCooldownUntilMs = 0;
let geminiTextCooldownUntilMs = 0;

const SERVER_NAMED_ENTITIES: Record<string, string> = {
  nbsp: ' ',
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  ndash: '–',
  mdash: '—',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  hellip: '…',
  bull: '•',
  middot: '·',
  copy: '©',
  reg: '®',
  trade: '™',
  zwnj: '',
  zwj: '',
  lrm: '',
  rlm: '',
};

function decodeXmlEntities(raw: string): string {
  let out = String(raw || '');
  for (let pass = 0; pass < 2; pass++) {
    out = out
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
      .replace(/&([a-zA-Z]+);/g, (match, name) => {
        const key = String(name).toLowerCase();
        return Object.prototype.hasOwnProperty.call(SERVER_NAMED_ENTITIES, key)
          ? SERVER_NAMED_ENTITIES[key]
          : match;
      })
      .replace(/&#(\d+);/g, (_m, code) => {
        const n = Number(code);
        if (!Number.isFinite(n) || n === 160 || n < 32) return ' ';
        return String.fromCharCode(n);
      })
      .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
        const n = parseInt(hex, 16);
        if (!Number.isFinite(n) || n === 0xa0 || n < 32) return ' ';
        return String.fromCharCode(n);
      });
  }
  return out;
}

function stripHtmlPlainText(raw: string): string {
  return decodeXmlEntities(raw)
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function normalizeNewsCmp(text: string): string {
  return (text || '')
    .toLowerCase()
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[।,:;!?()[\]{}"'“”‘’—–|/\\\-…\.]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripDuplicateTitleAndSource(rawText: string, title: string, sourceName: string): string {
  let out = stripHtmlPlainText(rawText).replace(/\s+/g, ' ').trim();
  const escapedSource = sourceName ? sourceName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : '';
  if (escapedSource) {
    out = out
      .replace(new RegExp(`\\s*(?:—|–|-|\\||সূত্র\\s*:)\\s*${escapedSource}\\s*।?\\s*$`, 'gi'), '')
      .replace(new RegExp(`\\s*${escapedSource}\\s*$`, 'gi'), '')
      .trim();
  }
  if (title && out.startsWith(title)) {
    out = out.slice(title.length).replace(/^[—–\-:|\s]+/, '').trim();
  }
  const cmp = normalizeNewsCmp(out);
  const titleCmp = normalizeNewsCmp(title);
  const sourceCmp = normalizeNewsCmp(sourceName);
  if (!cmp || cmp === titleCmp || cmp === sourceCmp || cmp === `${titleCmp} ${sourceCmp}`) {
    return '';
  }
  return out;
}

const VAGUE_NEWS_LINE_RE =
  /^(?:বিস্তারিত\s+মূল\s+প্রতিবেদন|সম্পূর্ণ\s+বিবরণ\s+জানতে|মূল\s+প্রতিবেদনের\s+সম্পূর্ণ|আবেদনের\s+নির্ধারিত\s+সময়\s+ও\s+প্রক্রিয়া\s+সম্পর্কিত\s+বিস্তারিত|.*(?:মূল\s+সূত্র\s+লিংকে\s+(?:গিয়ে|ভিজিট|ক্লিক)|প্রতিবেদনটি\s+দেখার\s+জন্য\s+অনুরোধ|গুরুত্বপূর্ণ\s+তথ্যটি\s+জানানো\s+হয়েছে))/i;

function stripBoilerplateFillerLines(text: string): string {
  const rawParas = stripHtmlPlainText(text)
    .split(/\n+/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const kept: string[] = [];
  for (const para of rawParas) {
    const sentences = para
      .split(/(?<=[।?!])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 10 && !VAGUE_NEWS_LINE_RE.test(s));
    if (sentences.length > 0) {
      kept.push(sentences.join(' '));
    }
  }
  return kept.join('\n\n');
}

function deduplicateNewsBody(rawBody: string, title: string, source: string): string {
  const cleaned = stripHtmlPlainText(rawBody)
    .replace(/\*\*|__|##+|```/g, '')
    .replace(/\r\n/g, '\n');
  const titleCmp = normalizeNewsCmp(title);
  const sourceCmp = normalizeNewsCmp(source);
  const seenSentences = new Set<string>();
  const paragraphs: string[] = [];

  for (const para of cleaned.split(/\n+/)) {
    const rawLine = para.replace(/\s+/g, ' ').trim();
    if (!rawLine || rawLine.length < 14) continue;
    const sentences = rawLine.split(/(?<=[।?!])\s+/).map((s) => s.trim()).filter(Boolean);
    const outSentences: string[] = [];
    for (const s of sentences) {
      if (VAGUE_NEWS_LINE_RE.test(s)) continue;
      const cmp = normalizeNewsCmp(s);
      if (!cmp || cmp.length < 12) continue;
      if (cmp === titleCmp || cmp === sourceCmp || cmp === `${titleCmp} ${sourceCmp}`) continue;
      if (seenSentences.has(cmp)) continue;
      // Check high token overlap (>= 78%) against already kept sentences to prevent paraphrased repetition
      const sTokens = new Set(cmp.split(' ').filter((w) => w.length >= 2));
      let nearDuplicate = false;
      if (sTokens.size >= 4) {
        for (const prev of seenSentences) {
          const prevTokens = new Set(prev.split(' ').filter((w) => w.length >= 2));
          if (prevTokens.size < 4) continue;
          let common = 0;
          for (const w of sTokens) {
            if (prevTokens.has(w)) common++;
          }
          const overlap = common / Math.min(sTokens.size, prevTokens.size);
          if (overlap >= 0.78) {
            nearDuplicate = true;
            break;
          }
        }
      }
      if (nearDuplicate) continue;
      seenSentences.add(cmp);
      outSentences.push(s);
    }
    if (outSentences.length > 0) {
      paragraphs.push(outSentences.join(' '));
    }
  }
  return paragraphs.join('\n\n').slice(0, 7500);
}

function isPrivateOrReservedIp(ip: string): boolean {
  const lower = (ip || '').trim().toLowerCase();
  if (!lower) return true;
  if (lower.startsWith('::ffff:')) {
    const v4 = lower.slice(7);
    if (net.isIPv4(v4)) return isPrivateOrReservedIp(v4);
  }
  if (net.isIPv4(lower)) {
    const parts = lower.split('.').map((n) => Number(n));
    if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 192 && b === 0 && parts[2] === 0) return true;
    if (a === 192 && b === 0 && parts[2] === 2) return true;
    if (a === 198 && (b === 18 || b === 19)) return true;
    if (a === 198 && b === 51 && parts[2] === 100) return true;
    if (a === 203 && b === 0 && parts[2] === 113) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(lower)) {
    const clean = lower.split('%')[0];
    if (clean === '::' || clean === '::1' || /^0+:0+:0+:0+:0+:0+:0+:[01]$/.test(clean)) return true;
    if (/^(?:fc|fd)[0-9a-f]{2}:/i.test(clean)) return true; // ULA fc00::/7
    if (/^fe[89ab][0-9a-f]:/i.test(clean)) return true; // Link-local fe80::/10
    if (/^ff[0-9a-f]{2}:/i.test(clean)) return true; // Multicast ff00::/8
    if (clean.startsWith('2001:db8:')) return true; // Documentation
    return false;
  }
  return true;
}

async function assertPublicHttpsUrl(rawUrl: string): Promise<URL | null> {
  if (!rawUrl) return null;
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:') return null;
  const host = parsed.hostname.toLowerCase();
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    return null;
  }
  if (net.isIP(host)) {
    return isPrivateOrReservedIp(host) ? null : parsed;
  }
  try {
    const records = await dns.lookup(host, { all: true });
    if (records.length === 0 || records.some((r) => isPrivateOrReservedIp(r.address))) {
      return null;
    }
  } catch {
    return null;
  }
  return parsed;
}

const BROWSER_FETCH_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

async function decodeGoogleNewsUrl(googleNewsUrl: string): Promise<string> {
  try {
    const parsed = await assertPublicHttpsUrl(googleNewsUrl);
    if (!parsed || parsed.hostname.toLowerCase() !== 'news.google.com') return '';
    const html = await fetch(parsed.toString(), {
      headers: {
        'User-Agent': BROWSER_FETCH_UA,
        Accept: 'text/html,application/xhtml+xml',
      },
      signal: AbortSignal.timeout(5500),
    }).then((r) => (r.ok ? r.text() : ''));
    if (!html) return '';
    const dataPMatch = html.match(/data-p="([^"]+)"/);
    if (!dataPMatch?.[1]) return '';
    const decodedAttr = decodeXmlEntities(dataPMatch[1]);
    if (!decodedAttr.startsWith('%.@.')) return '';
    const obj = JSON.parse(decodedAttr.replace('%.@.', '["garturlreq",')) as unknown[];
    if (!Array.isArray(obj) || obj.length < 5) return '';
    const gart = ['garturlreq', obj[1], obj[2], obj[obj.length - 2], obj[obj.length - 1]];
    const form = new URLSearchParams({
      'f.req': JSON.stringify([[['Fbv4je', JSON.stringify(gart), null, 'generic']]]),
    });
    const batch = await fetch('https://news.google.com/_/DotsSplashUi/data/batchexecute', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
        'User-Agent': BROWSER_FETCH_UA,
      },
      body: form.toString(),
      signal: AbortSignal.timeout(5500),
    }).then((r) => (r.ok ? r.text() : ''));
    const urls = batch.match(/https?:\/\/[^"\\]+/g) || [];
    for (const candidate of urls) {
      const safe = await assertPublicHttpsUrl(candidate);
      if (safe && !safe.hostname.endsWith('.google.com') && !safe.hostname.endsWith('.gstatic.com')) {
        return safe.toString();
      }
    }
  } catch {
    // ignore Google News decode failure
  }
  return '';
}

async function resolveNewsPublisherUrl(
  externalUrl: string,
  title: string,
  source: string
): Promise<string> {
  if (externalUrl) {
    try {
      const parsed = new URL(externalUrl);
      const host = parsed.hostname.toLowerCase();
      if (host === 'news.google.com') {
        const decoded = await decodeGoogleNewsUrl(externalUrl);
        if (decoded) return decoded;
      } else if (!host.endsWith('.google.com')) {
        const safe = await assertPublicHttpsUrl(externalUrl);
        if (safe) return safe.toString();
      }
    } catch {
      // fall through to RSS lookup
    }
  }

  // Fallback: locate matching news item via Google News Bangla RSS search and decode its publisher link
  if (title.trim().length >= 8) {
    try {
      const query = `${title} ${source}`.trim().slice(0, 140);
      const rssUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=bn&gl=BD&ceid=BD:bn`;
      const xml = await fetch(rssUrl, {
        headers: { 'User-Agent': BROWSER_FETCH_UA },
        signal: AbortSignal.timeout(5000),
      }).then((r) => (r.ok ? r.text() : ''));
      const itemBlocks = xml.match(/<item\b[\s\S]*?<\/item>/gi) || [];
      const targetTokens = new Set(tokenizeNewsTitle(title));
      let bestLink = '';
      let bestScore = 0;
      for (const block of itemBlocks.slice(0, 6)) {
        const rawT = stripHtmlPlainText((block.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '');
        const rawL = decodeXmlEntities((block.match(/<link\b[^>]*>([\s\S]*?)<\/link>/i) || [])[1] || '').trim();
        if (!rawL) continue;
        const candTokens = new Set(tokenizeNewsTitle(rawT));
        let common = 0;
        for (const t of targetTokens) {
          if (candTokens.has(t)) common++;
        }
        const score = targetTokens.size > 0 ? common / targetTokens.size : 0;
        if (score > bestScore) {
          bestScore = score;
          bestLink = rawL;
        }
      }
      if (bestLink && bestScore >= 0.45) {
        const decoded = await decodeGoogleNewsUrl(bestLink);
        if (decoded) return decoded;
      }
    } catch {
      // ignore search lookup failure
    }
  }

  return '';
}

async function fetchPublisherArticleText(
  rawUrl: string
): Promise<{ text: string; finalUrl: string }> {
  const safeInitial = await assertPublicHttpsUrl(rawUrl);
  if (!safeInitial) return { text: '', finalUrl: '' };
  const initialHost = safeInitial.hostname.toLowerCase();
  if (initialHost === 'news.google.com' || initialHost.endsWith('.google.com')) {
    return { text: '', finalUrl: '' };
  }

  let currentUrl = safeInitial;
  for (let hop = 0; hop < 4; hop++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6500);
    try {
      const resp = await fetch(currentUrl.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': BROWSER_FETCH_UA,
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'bn-BD,bn;q=0.9,en;q=0.8',
        },
      });
      if (resp.status >= 300 && resp.status < 400) {
        const loc = resp.headers.get('location');
        if (!loc) return { text: '', finalUrl: '' };
        const nextResolved = new URL(loc, currentUrl).toString();
        const safeNext = await assertPublicHttpsUrl(nextResolved);
        if (!safeNext) return { text: '', finalUrl: '' };
        currentUrl = safeNext;
        continue;
      }
      if (!resp.ok) return { text: '', finalUrl: '' };
      const ct = (resp.headers.get('content-type') || '').toLowerCase();
      if (!ct.includes('text/html') && !ct.includes('application/xhtml')) {
        return { text: '', finalUrl: '' };
      }
      const rawHtml = (await resp.text()).slice(0, 600_000);
      const mainMatch =
        rawHtml.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i) ||
        rawHtml.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
      const scope = (mainMatch ? mainMatch[1] : rawHtml).replace(
        /<(script|style|noscript|svg|nav|header|footer|aside|form|button|iframe|figure)\b[^>]*>[\s\S]*?<\/\1>/gi,
        ' '
      );

      const paragraphs: string[] = [];
      const seenPara = new Set<string>();
      const pRe = /<p\b[^>]*>([\s\S]*?)<\/p>/gi;
      let m: RegExpExecArray | null;
      while ((m = pRe.exec(scope)) !== null) {
        const text = stripHtmlPlainText(m[1] || '').replace(/\s+/g, ' ').trim();
        if (text.length < 28) continue;
        // Skip hashtag clouds, breadcrumbs, cookie notices, "read more" promos
        if (/^#/.test(text) && (text.match(/#/g) || []).length >= 2) continue;
        if (/^(?:আরও পড়ুন|আরও দেখুন|সংবাদটি শেয়ার|কপিরাইট|সর্বস্বত্ব|প্রকাশ\s*:|আপডেট\s*:|ছবি\s*:|Read More|Share)/i.test(text)) {
          continue;
        }
        const cmp = normalizeNewsCmp(text);
        if (!cmp || seenPara.has(cmp)) continue;
        seenPara.add(cmp);
        paragraphs.push(text);
        if (paragraphs.join('\n\n').length >= 7500) break;
      }
      if (paragraphs.length >= 2) {
        return { text: paragraphs.join('\n\n').slice(0, 7500), finalUrl: currentUrl.toString() };
      }
      const fallbackText = stripHtmlPlainText(scope).slice(0, 5000);
      return { text: fallbackText, finalUrl: currentUrl.toString() };
    } catch {
      return { text: '', finalUrl: '' };
    } finally {
      clearTimeout(timer);
    }
  }
  return { text: '', finalUrl: '' };
}

function pickBoundedPublisherUrl(candidate: string, fallback = ''): string {
  const tryFit = (raw: string): string => {
    const trimmed = String(raw || '').trim();
    if (!/^https:\/\//i.test(trimmed)) return '';
    try {
      const u = new URL(trimmed);
      for (const k of [...u.searchParams.keys()]) {
        if (/^(?:utm_|fbclid|gclid|ref|mc_cid|mc_eid)/i.test(k)) {
          u.searchParams.delete(k);
        }
      }
      const clean = u.toString();
      return clean.length <= 500 ? clean : '';
    } catch {
      return trimmed.length <= 500 ? trimmed : '';
    }
  };
  return tryFit(candidate) || tryFit(fallback);
}

async function enrichNewsWithGemini(input: {
  title: string;
  source: string;
  snippet: string;
  externalUrl?: string;
}): Promise<{
  title: string;
  excerpt: string;
  body: string;
  grounded: boolean;
  resolvedUrl: string;
} | null> {
  // 1. Resolve Google News wrapper links / search fallback to the real publisher article URL
  const resolvedUrl = await resolveNewsPublisherUrl(
    input.externalUrl || '',
    input.title,
    input.source
  );
  const fetched = resolvedUrl ? await fetchPublisherArticleText(resolvedUrl) : { text: '', finalUrl: '' };
  const publisherText = fetched.text;
  const finalPublisherUrl = pickBoundedPublisherUrl(
    fetched.finalUrl || resolvedUrl,
    input.externalUrl || ''
  );

  const cleanExistingDraft = stripBoilerplateFillerLines(input.snippet || '');
  const combinedEvidence = publisherText
    ? [
        `মূল প্রকাশিত প্রতিবেদন (${input.source}):\n${publisherText}`,
        cleanExistingDraft && cleanExistingDraft.length >= 80
          ? `বর্তমান খসড়া:\n${cleanExistingDraft.slice(0, 1200)}`
          : '',
      ]
        .filter(Boolean)
        .join('\n\n')
        .slice(0, 7500)
    : cleanExistingDraft.slice(0, 4000);

  if (!process.env.GEMINI_API_KEY || Date.now() < geminiTextCooldownUntilMs) {
    if (publisherText.length >= 100) {
      const deduped = deduplicateNewsBody(publisherText, input.title, input.source);
      const firstPara = deduped.split(/\n+/)[0] || '';
      const excerpt = firstPara.length > 220 ? `${firstPara.slice(0, 217).trim()}…` : firstPara;
      if (deduped.length >= 80) {
        return {
          title: input.title,
          excerpt: excerpt || `${input.source} প্রকাশিত শিক্ষা সংবাদ।`,
          body: deduped,
          grounded: true,
          resolvedUrl: finalPublisherUrl,
        };
      }
    }
    return null;
  }

  const buildPrompt = (withSearch: boolean) => `আপনি একজন অভিজ্ঞ, পেশাদার বাংলা শিক্ষা সংবাদ সম্পাদক। নিচের তথ্যের ভিত্তিতে একটি **স্বয়ংসম্পূর্ণ, পরিপূর্ণ, বিস্তারিত, শুদ্ধ ও পুনরাবৃত্তিহীন বাংলা সংবাদ প্রতিবেদন** তৈরি করুন — পাঠক যেন মূল ওয়েবসাইটে না গিয়েও এখান থেকেই সম্পূর্ণ খবর, সময়সূচি, নিয়ম ও তথ্য স্পষ্টভাবে জানতে পারেন।

শিরোনাম: ${input.title}
মূল সূত্র: ${input.source}
${finalPublisherUrl ? `প্রকাশক লিংক: ${finalPublisherUrl}` : ''}
${combinedEvidence ? `\nপ্রাপ্ত তথ্য:\n${combinedEvidence}` : '\n(বর্তমানে শুধু শিরোনাম ও সূত্র রয়েছে)'}

কঠোর নির্দেশনা:
${withSearch ? '- Google Search ব্যবহার করে এই নির্দিষ্ট সংবাদটির পূর্ণাঙ্গ ও যাচাইকৃত তথ্য (তারিখ, আবেদন শুরু/শেষ, সময়সূচি, ফি, জরিমানা, আসন/আবেদন সংখ্যা, শর্ত ও প্রক্রিয়া) সংগ্রহ করে সম্পূর্ণ প্রতিবেদন লিখুন।' : '- উপরে প্রদত্ত মূল প্রকাশিত প্রতিবেদনের প্রতিটি গুরুত্বপূর্ণ ও সুনির্দিষ্ট তথ্য (তারিখ, সময়সীমা, ফি, জরিমানা, আবেদন সংখ্যা, ইউনিট/বিভাগভিত্তিক তথ্য, নিয়মাবলি ও প্রাসঙ্গিক প্রেক্ষাপট) পরিষ্কার, সহজ ও প্রমিত বাংলায় গুছিয়ে লিখুন।'}
- কোনো সুনির্দিষ্ট তথ্য বাদ দেবেন না — তারিখ, সংখ্যা, টাকার অঙ্ক, সময়সীমা, প্রক্রিয়া ও শর্ত অবশ্যই স্পষ্টভাবে উল্লেখ করবেন।
- কোনো অস্পষ্ট ফাঁকা বাক্য যেমন “বিস্তারিত মূল প্রতিবেদনে রয়েছে”, “মূল সূত্র লিংকে গিয়ে দেখুন”, “এই গুরুত্বপূর্ণ তথ্যটি জানানো হয়েছে” বা একই কথার পুনরাবৃত্তি কখনোই লিখবেন না।
- শিরোনাম বা সূত্রের নাম বারবার লিখবেন না এবং কোনো HTML চিহ্ন (&nbsp; ইত্যাদি) বা মার্কডাউন চিহ্ন (**, ##, *) ব্যবহার করবেন না।
- প্রদত্ত বা যাচাইকৃত তথ্যের বাইরে কোনো কাল্পনিক তারিখ, সংখ্যা বা গুজব যোগ করবেন না।
- **title**: নির্ভুল বাংলা শিরোনাম (১৮০ অক্ষরের মধ্যে; সূত্রের নাম বাদ দিন)।
- **excerpt**: খবরের মূল বিষয়বস্তু ধরে ১–২টি তথ্যপূর্ণ বাক্য (২৬০ অক্ষরের মধ্যে), শিরোনামের হুবহু কপি নয়।
- **body**: পূর্ণাঙ্গ ও স্বয়ংসম্পূর্ণ বিস্তারিত সংবাদ — ৪ থেকে ৭টি পরিষ্কার, পুনরাবৃত্তিহীন অনুচ্ছেদে সাজানো (অনুচ্ছেদের মাঝে একটি ফাঁকা লাইন দিন)।`;

  const tryGenerate = async (model: string, withSearch: boolean) => {
    const interaction = await ai.interactions.create({
      model,
      input: buildPrompt(withSearch),
      system_instruction:
        'আপনি একজন জ্যেষ্ঠ বাংলা শিক্ষা সংবাদ সম্পাদক। প্রদত্ত প্রতিবেদন বা যাচাইকৃত তথ্যের সব সুনির্দিষ্ট বিবরণ নিয়ে একটি স্বয়ংসম্পূর্ণ, বিস্তারিত ও পুনরাবৃত্তিহীন বাংলা সংবাদ JSON আকারে দিন। কখনোই অস্পষ্ট ফিলার বাক্য লিখবেন না বা অসত্য তথ্য বানাবেন না।',
      ...(withSearch ? { tools: [{ type: 'google_search' as const }] } : {}),
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: NEWS_ENHANCE_SCHEMA,
      },
    });
    let rawJson = (interaction.output_text || '').trim();
    if (rawJson.startsWith('```')) {
      rawJson = rawJson.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
    }
    const parsed = JSON.parse(rawJson || '{}') as {
      title?: string;
      excerpt?: string;
      body?: string;
    };
    const cleanTitle = cleanText(stripHtmlPlainText(parsed.title || ''), input.title, 200);
    let cleanExcerpt = stripDuplicateTitleAndSource(parsed.excerpt || '', cleanTitle, input.source);
    if (VAGUE_NEWS_LINE_RE.test(cleanExcerpt)) cleanExcerpt = '';
    const cleanBody = deduplicateNewsBody(parsed.body || '', cleanTitle, input.source);
    if (!cleanExcerpt && cleanBody) {
      const firstLine = cleanBody.split(/\n+/)[0] || '';
      cleanExcerpt = firstLine.length > 220 ? `${firstLine.slice(0, 217).trim()}…` : firstLine;
    }
    if (cleanExcerpt.length >= 16 && cleanBody.length >= 90) {
      return {
        title: cleanTitle,
        excerpt: cleanExcerpt.slice(0, 350),
        body: cleanBody,
        grounded: withSearch || Boolean(publisherText),
        resolvedUrl: finalPublisherUrl,
      };
    }
    return null;
  };

  // Only burn Search Grounding quota if we could NOT scrape publisher article text
  if (publisherText.length < 200 && Date.now() >= geminiSearchCooldownUntilMs) {
    try {
      const groundedResult = await tryGenerate('gemini-helium', true);
      if (groundedResult) return groundedResult;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429') || msg.includes('quota')) {
        geminiSearchCooldownUntilMs = Date.now() + 5 * 60 * 1000;
      }
      // Fall through cleanly to non-search text generation
    }
  }

  // Regular text synthesis (separate quota; has full quota even when google_search is limited)
  if (Date.now() >= geminiTextCooldownUntilMs) {
    for (const model of ['gemini-helium', 'gemini-3.5-flash-lite']) {
      try {
        const res = await tryGenerate(model, false);
        if (res) return res;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429') || msg.includes('quota')) {
          if (model === 'gemini-3.5-flash-lite') {
            geminiTextCooldownUntilMs = Date.now() + 2 * 60 * 1000;
          }
          continue;
        }
        break;
      }
    }
  }

  // Deterministic full-article fallback from fetched publisher paragraphs (zero repetition, zero vague filler)
  if (publisherText.length >= 100) {
    const deduped = deduplicateNewsBody(publisherText, input.title, input.source);
    const firstPara = deduped.split(/\n+/)[0] || '';
    const excerpt = firstPara.length > 220 ? `${firstPara.slice(0, 217).trim()}…` : firstPara;
    if (deduped.length >= 80) {
      return {
        title: input.title,
        excerpt: excerpt || `${input.source} প্রকাশিত শিক্ষা সংবাদ।`,
        body: deduped,
        grounded: true,
        resolvedUrl: finalPublisherUrl,
      };
    }
  }

  return null;
}

async function enrichRssBatchWithGemini(
  items: { title: string; source: string; snippet: string }[]
): Promise<Map<number, { excerpt: string; body: string }>> {
  const result = new Map<number, { excerpt: string; body: string }>();
  if (items.length === 0 || !process.env.GEMINI_API_KEY || Date.now() < geminiTextCooldownUntilMs) {
    return result;
  }
  try {
    const listText = items
      .map(
        (it, idx) =>
          `[${idx}] শিরোনাম: ${it.title}\nসূত্র: ${it.source}\nতথ্য: ${it.snippet || '(শুধু শিরোনাম ও সূত্র)'}`
      )
      .join('\n\n');
    const prompt = `নিচের প্রতিটি শিক্ষা সংবাদের জন্য শুদ্ধ, পুনরাবৃত্তিহীন, স্বয়ংসম্পূর্ণ বাংলা সংক্ষেপ (excerpt) এবং বিস্তারিত মূল অংশ (body) JSON আকারে দিন।

${listText}

কঠোর নিয়ম:
- কোনো HTML কোড (&nbsp; ইত্যাদি) বা মার্কডাউন (**, ##) রাখবেন না।
- শিরোনাম বা একই বাক্য বারবার রিপিট করবেন না।
- কোনো অস্পষ্ট ফিলার বাক্য (“বিস্তারিত মূল প্রতিবেদনে রয়েছে”, “সূত্র লিংকে দেখুন”) লিখবেন না; প্রদত্ত প্রতিবেদনের সব সুনির্দিষ্ট তারিখ, ফি ও তথ্য পরিষ্কারভাবে উল্লেখ করুন।
- প্রদত্ত তথ্যে না থাকা কোনো কাল্পনিক তারিখ, সংখ্যা বা বক্তব্য বানাবেন না।
- excerpt: ১–২টি তথ্যপূর্ণ বাক্য (২৪০ অক্ষরের মধ্যে), শিরোনামের হুবহু কপি নয়।
- body: ৩–৫টি সুগঠিত, পুনরাবৃত্তিহীন বাংলা অনুচ্ছেদ।`;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      system_instruction:
        'আপনি একজন জ্যেষ্ঠ বাংলা শিক্ষা সংবাদ সম্পাদক। প্রদত্ত প্রতিবেদনের ভিত্তিতে বিস্তারিত, স্বয়ংসম্পূর্ণ ও পুনরাবৃত্তিহীন বাংলা সংবাদ JSON আকারে দিন।',
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: NEWS_BATCH_ENRICH_SCHEMA,
      },
    });
    let rawJson = (interaction.output_text || '').trim();
    if (rawJson.startsWith('```')) {
      rawJson = rawJson.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
    }
    const parsed = JSON.parse(rawJson || '{"summaries":[]}') as {
      summaries?: { idx?: number; excerpt?: string; body?: string }[];
    };
    if (Array.isArray(parsed.summaries)) {
      for (const s of parsed.summaries) {
        if (typeof s.idx !== 'number' || !items[s.idx]) continue;
        const ref = items[s.idx];
        const excerpt = stripDuplicateTitleAndSource(s.excerpt || '', ref.title, ref.source);
        const body = deduplicateNewsBody(s.body || '', ref.title, ref.source).slice(0, 6000);
        if (excerpt.length >= 16 && body.length >= 50) {
          result.set(s.idx, { excerpt: excerpt.slice(0, 300), body });
        }
      }
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429') || msg.includes('quota')) {
      geminiTextCooldownUntilMs = Date.now() + 2 * 60 * 1000;
    }
  }
  return result;
}

function inferNewsCategory(title: string, desc: string): string {
  const txt = `${title} ${desc}`.toLowerCase();
  if (/ভর্তি|admission|আবেদন|সার্কুলার|রুয়েট|রাজশাহী বিশ্ববিদ্যালয়|জিএসটি|মেডিকেল/.test(txt)) return 'admission';
  if (/রুটিন|routine|সূচি|পরীক্ষার তারিখ/.test(txt)) return 'routine';
  if (/ফলাফল|ফল|result|জিপিএ|gpa/.test(txt)) return 'result';
  if (/নিয়োগ|ntrca|শিক্ষক নিয়োগ|চাকরি/.test(txt)) return 'recruitment';
  if (/বৃত্তি|উপবৃত্তি|scholarship/.test(txt)) return 'scholarship';
  if (/শিক্ষা বোর্ড|বোর্ড|board/.test(txt)) return 'board';
  if (/মন্ত্রণালয়|মাউশি|ministry|অধিদপ্তর/.test(txt)) return 'ministry';
  if (/স্কুল|কলেজ|মাদ্রাসা|বিশ্ববিদ্যালয়|ক্যাম্পাস/.test(txt)) return 'institution';
  return 'notice';
}

function formatBengaliPublishedLabel(dateStr: string): string {
  const ms = Date.parse(dateStr);
  if (!Number.isFinite(ms)) return 'সাম্প্রতিক';
  const diffHours = Math.floor((Date.now() - ms) / (3600 * 1000));
  if (diffHours <= 1) return 'এইমাত্র';
  if (diffHours < 24) return `${diffHours} ঘণ্টা আগে`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays <= 7) return `${diffDays} দিন আগে`;
  return new Date(ms).toLocaleDateString('bn-BD', { day: 'numeric', month: 'short', year: 'numeric' });
}

async function collectNewsFromLiveRssFeeds(existingInput?: {
  existingFingerprints?: string[];
  existingUrls?: string[];
  existingTitles?: string[];
}): Promise<{
  items: NewsCollectedDraftPayload[];
  skippedDuplicates: number;
  sources: { url: string; title?: string }[];
  collectedAt: string;
}> {
  const feedQueries = [
    'রাজশাহী শিক্ষা OR রাজশাহী বিশ্ববিদ্যালয় OR রুয়েট ভর্তি',
    'বাংলাদেশ ভর্তি বিজ্ঞপ্তি OR এসএসসি OR এইচএসসি ফলাফল রুটিন',
    'রাজশাহী শিক্ষা বোর্ড OR শিক্ষক নিয়োগ OR বৃত্তি নোটিশ',
  ];
  const feedUrls = feedQueries.map(
    (q) => `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=bn&gl=BD&ceid=BD:bn`
  );

  const seenFingerprints = new Set<string>(
    (existingInput?.existingFingerprints || []).map((f) => String(f || '').trim()).filter(Boolean)
  );
  const seenUrlKeys = new Set<string>(
    (existingInput?.existingUrls || []).map((u) => normalizeNewsUrlKeyServer(String(u || ''))).filter(Boolean)
  );
  const seenTokenSets: Set<string>[] = (existingInput?.existingTitles || [])
    .map((t) => new Set(tokenizeNewsTitle(String(t || ''))))
    .filter((s) => s.size >= 3);

  const items: NewsCollectedDraftPayload[] = [];
  const sourceMap = new Map<string, { url: string; title?: string }>();
  let skippedDuplicates = 0;

  const responses = await Promise.allSettled(
    feedUrls.map((url) =>
      fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; RajshahiEduHub/1.0)',
          Accept: 'application/rss+xml, application/xml, text/xml',
        },
        signal: AbortSignal.timeout(9000),
      }).then((r) => (r.ok ? r.text() : ''))
    )
  );

  for (const res of responses) {
    if (res.status !== 'fulfilled' || !res.value) continue;
    const xml = res.value;
    const itemBlocks = xml.match(/<item\b[\s\S]*?<\/item>/gi) || [];
    for (const block of itemBlocks) {
      if (items.length >= 10) break;
      const rawTitle = (block.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '';
      const rawLink = (block.match(/<link\b[^>]*>([\s\S]*?)<\/link>/i) || [])[1] || '';
      const rawDesc = (block.match(/<description\b[^>]*>([\s\S]*?)<\/description>/i) || [])[1] || '';
      const rawPubDate = (block.match(/<pubDate\b[^>]*>([\s\S]*?)<\/pubDate>/i) || [])[1] || '';
      const rawSourceName = (block.match(/<source\b[^>]*>([\s\S]*?)<\/source>/i) || [])[1] || '';
      const rawSourceUrl = (block.match(/<source\b[^>]*url="([^"]+)"/i) || [])[1] || '';

      let title = stripHtmlPlainText(rawTitle);
      const sourceName = cleanText(stripHtmlPlainText(rawSourceName), 'শিক্ষা সংবাদ ডেস্ক', 100);
      if (sourceName && title.endsWith(` - ${sourceName}`)) {
        title = title.slice(0, -(sourceName.length + 3)).trim();
      }
      const safeLink = sanitizeSafeHttpsUrl(decodeXmlEntities(rawLink).trim());
      if (!safeLink || title.length < 6) continue;

      const urlKey = normalizeNewsUrlKeyServer(safeLink.url);
      const fp = computeServerNewsFingerprint(title, safeLink.url);
      if (
        seenFingerprints.has(fp) ||
        (urlKey && seenUrlKeys.has(urlKey)) ||
        isLikelyDuplicateTitle(title, seenTokenSets)
      ) {
        skippedDuplicates++;
        continue;
      }

      const rawSnippet = stripDuplicateTitleAndSource(rawDesc, title, sourceName);
      const pubMs = Date.parse(decodeXmlEntities(rawPubDate).trim());
      const publishedAtMs = Number.isFinite(pubMs) ? pubMs : Date.now() - items.length * 1000;
      const publishedLabel = formatBengaliPublishedLabel(decodeXmlEntities(rawPubDate).trim());
      const category = inferNewsCategory(title, rawSnippet || title);

      const fallbackExcerpt = rawSnippet
        ? (rawSnippet.length > 210 ? `${rawSnippet.slice(0, 207).trim()}…` : rawSnippet)
        : `${sourceName} কর্তৃক প্রকাশিত সাম্প্রতিক শিক্ষা সংবাদ।`;
      const fallbackBody = rawSnippet
        ? `${rawSnippet}\n\nমূল প্রতিবেদনের সম্পূর্ণ বিবরণ জানতে নিচের যাচাইকৃত সূত্র লিংকে ভিজিট করুন।`
        : `এই প্রতিবেদনটি ${sourceName} থেকে সংগৃহীত। মূল প্রতিবেদনের সম্পূর্ণ ও হালনাগাদ তথ্য জানতে নিচের যাচাইকৃত সূত্র লিংকে ভিজিট করুন।`;

      seenFingerprints.add(fp);
      if (urlKey) seenUrlKeys.add(urlKey);
      const tokSet = new Set(tokenizeNewsTitle(title));
      if (tokSet.size >= 3) seenTokenSets.push(tokSet);

      const safeSourceHost = sanitizeSafeHttpsUrl(rawSourceUrl)?.hostname || safeLink.hostname;
      if (!sourceMap.has(safeLink.url)) {
        sourceMap.set(safeLink.url, { url: safeLink.url, title: sourceName });
      }

      items.push({
        title: cleanText(title, title, 200),
        category: NEWS_VALID_CATEGORIES.has(category) ? category : 'notice',
        source: sourceName,
        sourceDomain: safeSourceHost.replace(/^www\./i, ''),
        publishedLabel,
        publishedAtMs,
        excerpt: cleanText(fallbackExcerpt, fallbackExcerpt, 300),
        body: cleanText(fallbackBody, fallbackBody, 3600),
        externalUrl: safeLink.url,
        status: 'pending',
        isPinned: false,
        isFeatured: false,
        isAutoCollected: true,
        fingerprint: fp,
      });
    }
  }

  // Resolve real publisher URLs & fetch real article paragraphs in parallel so RSS drafts contain factual details
  const finalItems = items.slice(0, 10);
  if (finalItems.length > 0) {
    const fetchedSnippets = await Promise.all(
      finalItems.map(async (it) => {
        try {
          const decodedUrl = await decodeGoogleNewsUrl(it.externalUrl);
          const targetUrl = decodedUrl || it.externalUrl;
          const fetched = await fetchPublisherArticleText(targetUrl);
          return {
            resolvedUrl: fetched.finalUrl || decodedUrl || '',
            articleText: fetched.text || '',
          };
        } catch {
          return { resolvedUrl: '', articleText: '' };
        }
      })
    );

    fetchedSnippets.forEach((f, idx) => {
      if (f.resolvedUrl && finalItems[idx]) {
        const boundedUrl = pickBoundedPublisherUrl(f.resolvedUrl, finalItems[idx].externalUrl);
        if (boundedUrl) {
          finalItems[idx].externalUrl = boundedUrl;
          try {
            finalItems[idx].sourceDomain = new URL(boundedUrl).hostname.replace(/^www\./i, '');
          } catch {
            // ignore URL parse error
          }
        }
      }
      if (f.articleText && f.articleText.length >= 100 && finalItems[idx]) {
        const deduped = deduplicateNewsBody(f.articleText, finalItems[idx].title, finalItems[idx].source);
        if (deduped.length >= 80) {
          finalItems[idx].body = deduped.slice(0, 6000);
          const firstPara = deduped.split(/\n+/)[0] || '';
          if (firstPara.length >= 24) {
            finalItems[idx].excerpt =
              firstPara.length > 220 ? `${firstPara.slice(0, 217).trim()}…` : firstPara;
          }
        }
      }
    });

    const aiSummaries = await enrichRssBatchWithGemini(
      finalItems.map((it, idx) => ({
        title: it.title,
        source: it.source,
        snippet:
          fetchedSnippets[idx]?.articleText ||
          stripDuplicateTitleAndSource(it.body || it.excerpt, it.title, it.source),
      }))
    );
    for (const [idx, enriched] of aiSummaries.entries()) {
      if (finalItems[idx]) {
        finalItems[idx].excerpt = enriched.excerpt;
        finalItems[idx].body = enriched.body;
      }
    }
  }

  const collectedAt = new Date().toISOString();
  newsScheduleState.lastCollectedAt = collectedAt;
  newsScheduleState.lastCollectedCount = finalItems.length;
  newsScheduleState.lastSkippedDuplicates = skippedDuplicates;

  return {
    items: finalItems,
    skippedDuplicates,
    sources: Array.from(sourceMap.values()).slice(0, 12),
    collectedAt,
  };
}

async function collectLatestRajshahiEduNews(existingInput?: {
  existingFingerprints?: string[];
  existingUrls?: string[];
  existingTitles?: string[];
}): Promise<{
  items: NewsCollectedDraftPayload[];
  skippedDuplicates: number;
  sources: { url: string; title?: string }[];
  collectedAt: string;
}> {
  const canTryGemini = Boolean(process.env.GEMINI_API_KEY) && Date.now() >= geminiSearchCooldownUntilMs;

  if (canTryGemini) {
    try {
      const todayIso = new Date().toISOString().slice(0, 10);
      const prompt = `আজকের তারিখ: ${todayIso}। Google Search ব্যবহার করে রাজশাহী অঞ্চল এবং বাংলাদেশের সাম্প্রতিক ও যাচাইকৃত শিক্ষা সংবাদ সংগ্রহ করে নিচের JSON কাঠামোতে সর্বোচ্চ ৮টি সংবাদ ফিরিয়ে দিন।

অবশ্যই নিচের বিষয়গুলো প্রাধান্য দিন:
- ভর্তি বিজ্ঞপ্তি (admission): রাজশাহী বিশ্ববিদ্যালয়, রুয়েট, রাজশাহী কলেজ, মেডিকেল, GST, সরকারি স্কুল/কলেজ
- পরীক্ষার রুটিন (routine): এসএসসি, এইচএসসি, রাজশাহী শিক্ষা বোর্ড, জাতীয় বিশ্ববিদ্যালয়
- ফলাফল (result): বোর্ড পরীক্ষা, ভর্তি পরীক্ষা, বৃত্তি ফল
- শিক্ষাপ্রতিষ্ঠান (institution): রাজশাহীর স্কুল, কলেজ ও মাদ্রাসার গুরুত্বপূর্ণ খবর
- শিক্ষক নিয়োগ (recruitment): NTRCA, সরকারি/বেসরকারি শিক্ষক নিয়োগ বিজ্ঞপ্তি
- বৃত্তি (scholarship): সরকারি/বেসরকারি মেধাবৃত্তি ও উপবৃত্তি
- শিক্ষা বোর্ড (board): রাজশাহী শিক্ষা বোর্ডের নতুন নোটিশ
- শিক্ষা মন্ত্রণালয় (ministry): মাধ্যমিক ও উচ্চশিক্ষা অধিদপ্তর বা শিক্ষা মন্ত্রণালয়ের ঘোষণা

কঠোর নিয়ম:
- প্রতিটি সংবাদ অবশ্যই Google Search-এ পাওয়া বাস্তব ও যাচাইকৃত সূত্র থেকে হতে হবে।
- externalUrl অবশ্যই মূল প্রকাশিত প্রতিবেদনের বৈধ HTTPS লিংক হতে হবে (কল্পনা করে কোনো লিংক বানাবেন না)।
- title, source, publishedLabel, excerpt, body শুদ্ধ বাংলায় লিখুন।
- excerpt ২ লাইনের মধ্যে (সর্বোচ্চ ৩২০ অক্ষর) এবং body পরিপূর্ণ বিস্তারিত সংবাদ প্রতিবেদন (৪–৫টি সুগঠিত ও তথ্যবহুল অনুচ্ছেদ, কোনো HTML কোড বা পুনরাবৃত্তি ছাড়া) হিসেবে লিখুন — হুবহু কপি-পেস্ট করবেন না।
- পুরানো বা অপ্রাসঙ্গিক সংবাদ দেবেন না।`;

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        system_instruction:
          'আপনি রাজশাহী এডুকেশন হাবের একজন দায়িত্বশীল বাংলা শিক্ষা সংবাদ সম্পাদক। শুধুমাত্র Google Search থেকে যাচাইকৃত সাম্প্রতিক শিক্ষা সংবাদ ও বৈধ HTTPS সূত্র JSON আকারে প্রদান করুন।',
        tools: [{ type: 'google_search' }],
        generation_config: {
          thinking_level: 'low',
        },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: NEWS_COLLECT_SCHEMA,
        },
      });

      const sourceMap = new Map<string, { url: string; title?: string }>();
      for (const step of interaction.steps ?? []) {
        if (step.type === 'model_output') {
          for (const block of step.content ?? []) {
            if (block.type === 'text') {
              for (const ann of block.annotations ?? []) {
                if (ann.type === 'url_citation' && ann.url) {
                  const safe = sanitizeSafeHttpsUrl(ann.url);
                  if (safe && !sourceMap.has(safe.url)) {
                    sourceMap.set(safe.url, {
                      url: safe.url,
                      title: cleanText(ann.title, safe.hostname, 90),
                    });
                  }
                }
              }
            }
          }
        }
      }

      let rawJson = (interaction.output_text || '').trim();
      if (rawJson.startsWith('```')) {
        rawJson = rawJson.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
      }
      const parsed = JSON.parse(rawJson || '{"articles":[]}') as { articles?: unknown[] };

      const seenFingerprints = new Set<string>(
        (existingInput?.existingFingerprints || []).map((f) => String(f || '').trim()).filter(Boolean)
      );
      const seenUrlKeys = new Set<string>(
        (existingInput?.existingUrls || []).map((u) => normalizeNewsUrlKeyServer(String(u || ''))).filter(Boolean)
      );
      const seenTokenSets: Set<string>[] = (existingInput?.existingTitles || [])
        .map((t) => new Set(tokenizeNewsTitle(String(t || ''))))
        .filter((s) => s.size >= 3);

      const items: NewsCollectedDraftPayload[] = [];
      let skippedDuplicates = 0;
      const nowMs = Date.now();

      if (Array.isArray(parsed.articles)) {
        for (const rawEntry of parsed.articles) {
          if (!rawEntry || typeof rawEntry !== 'object') continue;
          const obj = rawEntry as Record<string, unknown>;
          const source = cleanText(stripHtmlPlainText(String(obj.source || '')), 'শিক্ষা সংবাদ ডেস্ক', 100);
          const title = cleanText(stripHtmlPlainText(String(obj.title || '')), '', 200);
          const rawExcerpt = stripDuplicateTitleAndSource(String(obj.excerpt || ''), title, source);
          const excerpt = cleanText(rawExcerpt || stripHtmlPlainText(String(obj.excerpt || '')), '', 320);
          const body = cleanText(stripHtmlPlainText(String(obj.body || '')), '', 4000);
          const rawCat = cleanText(obj.category, 'notice', 30);
          const category = NEWS_VALID_CATEGORIES.has(rawCat) ? rawCat : 'notice';
          const publishedLabel = cleanText(stripHtmlPlainText(String(obj.publishedLabel || '')), 'সাম্প্রতিক', 50);
          const safeLink = sanitizeSafeHttpsUrl(String(obj.externalUrl || ''));

          if (title.length < 6 || excerpt.length < 8 || body.length < 20 || !safeLink) {
            continue;
          }

          const urlKey = normalizeNewsUrlKeyServer(safeLink.url);
          const fp = computeServerNewsFingerprint(title, safeLink.url);

          if (
            seenFingerprints.has(fp) ||
            (urlKey && seenUrlKeys.has(urlKey)) ||
            isLikelyDuplicateTitle(title, seenTokenSets)
          ) {
            skippedDuplicates++;
            continue;
          }

          seenFingerprints.add(fp);
          if (urlKey) seenUrlKeys.add(urlKey);
          const tokSet = new Set(tokenizeNewsTitle(title));
          if (tokSet.size >= 3) seenTokenSets.push(tokSet);

          items.push({
            title,
            category,
            source,
            sourceDomain: safeLink.hostname.replace(/^www\./i, ''),
            publishedLabel,
            publishedAtMs: nowMs - items.length * 1000,
            excerpt,
            body,
            externalUrl: safeLink.url,
            status: 'pending',
            isPinned: false,
            isFeatured: false,
            isAutoCollected: true,
            fingerprint: fp,
          });
        }
      }

      if (items.length > 0 || skippedDuplicates > 0) {
        const collectedAt = new Date().toISOString();
        newsScheduleState.lastCollectedAt = collectedAt;
        newsScheduleState.lastCollectedCount = items.length;
        newsScheduleState.lastSkippedDuplicates = skippedDuplicates;
        return {
          items: items.slice(0, 10),
          skippedDuplicates,
          sources: Array.from(sourceMap.values()).slice(0, 12),
          collectedAt,
        };
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429') || msg.includes('quota')) {
        geminiSearchCooldownUntilMs = Date.now() + 5 * 60 * 1000;
      }
      console.warn('Gemini news search unavailable, falling back to live Bangla RSS:', msg);
    }
  }

  return collectNewsFromLiveRssFeeds(existingInput);
}

function reconfigureNewsScheduler(enabled: boolean, intervalHours: 6 | 12 | 24) {
  if (newsSchedulerTimer) {
    clearInterval(newsSchedulerTimer);
    newsSchedulerTimer = null;
  }
  newsScheduleState.autoCollectEnabled = enabled;
  newsScheduleState.intervalHours = intervalHours;
  if (!enabled) {
    newsScheduleState.nextRunAtMs = 0;
    return;
  }
  const intervalMs = intervalHours * 60 * 60 * 1000;
  newsScheduleState.nextRunAtMs = Date.now() + intervalMs;
  newsSchedulerTimer = setInterval(() => {
    newsScheduleState.nextRunAtMs = Date.now() + intervalMs;
    if (inFlightNewsCollect) return;
    const existingFp = newsScheduleState.bufferedDrafts.map((d) => d.fingerprint);
    const existingUrls = newsScheduleState.bufferedDrafts.map((d) => d.externalUrl);
    const existingTitles = newsScheduleState.bufferedDrafts.map((d) => d.title);
    inFlightNewsCollect = collectLatestRajshahiEduNews({
      existingFingerprints: existingFp,
      existingUrls,
      existingTitles,
    })
      .then((res) => {
        if (res.items.length > 0) {
          newsScheduleState.bufferedDrafts = [
            ...res.items,
            ...newsScheduleState.bufferedDrafts,
          ].slice(0, 25);
        }
        return res;
      })
      .finally(() => {
        inFlightNewsCollect = null;
      });
  }, intervalMs);
}

app.get('/api/news/schedule-status', async (req, res) => {
  const admin = await requireSuperAdminCaller(req);
  if (!admin) {
    return res.status(403).json({ ok: false, error: 'শুধুমাত্র সুপার এডমিন এই তথ্য দেখতে পারবেন।' });
  }
  return res.json({
    ok: true,
    autoCollectEnabled: newsScheduleState.autoCollectEnabled,
    intervalHours: newsScheduleState.intervalHours,
    requireApproval: true,
    lastCollectedAt: newsScheduleState.lastCollectedAt,
    lastCollectedCount: newsScheduleState.lastCollectedCount,
    lastSkippedDuplicates: newsScheduleState.lastSkippedDuplicates,
    nextRunAtMs: newsScheduleState.nextRunAtMs,
    bufferedCount: newsScheduleState.bufferedDrafts.length,
    bufferedDrafts: newsScheduleState.bufferedDrafts,
    schedulerMode: 'in-memory',
  });
});

app.post('/api/news/schedule-config', verifyCsrfOrigin, async (req, res) => {
  const admin = await requireSuperAdminCaller(req);
  if (!admin) {
    return res.status(403).json({ ok: false, error: 'শুধুমাত্র সুপার এডমিন এই সেটিংস পরিবর্তন করতে পারবেন।' });
  }
  const body = (req.body || {}) as { autoCollectEnabled?: unknown; intervalHours?: unknown };
  const enabled = Boolean(body.autoCollectEnabled);
  const rawHours = Number(body.intervalHours);
  const intervalHours: 6 | 12 | 24 = rawHours === 6 || rawHours === 24 ? rawHours : 12;
  reconfigureNewsScheduler(enabled, intervalHours);
  return res.json({
    ok: true,
    autoCollectEnabled: newsScheduleState.autoCollectEnabled,
    intervalHours: newsScheduleState.intervalHours,
    requireApproval: true,
    nextRunAtMs: newsScheduleState.nextRunAtMs,
    schedulerMode: 'in-memory',
  });
});

app.post('/api/news/collect', newsCollectLimiter, verifyCsrfOrigin, async (req, res) => {
  const admin = await requireSuperAdminCaller(req);
  if (!admin) {
    return res.status(403).json({ ok: false, error: 'শুধুমাত্র সুপার এডমিন নতুন সংবাদ সংগ্রহ করতে পারবেন।' });
  }

  const body = (req.body || {}) as {
    existingFingerprints?: unknown;
    existingUrls?: unknown;
    existingTitles?: unknown;
    consumeBuffer?: unknown;
  };

  try {
    if (!inFlightNewsCollect) {
      inFlightNewsCollect = collectLatestRajshahiEduNews({
        existingFingerprints: Array.isArray(body.existingFingerprints)
          ? body.existingFingerprints.slice(0, 200).map((x) => String(x || ''))
          : [],
        existingUrls: Array.isArray(body.existingUrls)
          ? body.existingUrls.slice(0, 200).map((x) => String(x || ''))
          : [],
        existingTitles: Array.isArray(body.existingTitles)
          ? body.existingTitles.slice(0, 200).map((x) => String(x || ''))
          : [],
      }).finally(() => {
        inFlightNewsCollect = null;
      });
    }
    const result = await inFlightNewsCollect;
    if (body.consumeBuffer) {
      newsScheduleState.bufferedDrafts = [];
    }
    return res.json({
      ok: true,
      items: result.items,
      skippedDuplicates: result.skippedDuplicates,
      sources: result.sources,
      collectedAt: result.collectedAt,
      schedulerMode: 'in-memory',
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown error';
    console.error('News collect error:', msg);
    if (newsScheduleState.bufferedDrafts.length > 0) {
      return res.json({
        ok: true,
        items: newsScheduleState.bufferedDrafts.slice(0, 10),
        skippedDuplicates: 0,
        sources: [],
        collectedAt: new Date().toISOString(),
        schedulerMode: 'in-memory',
      });
    }
    return res.status(502).json({
      ok: false,
      error: 'এই মুহূর্তে সংবাদ ফিডে সংযোগ করা যায়নি। অনুগ্রহ করে একটু পর আবার চেষ্টা করুন।',
    });
  }
});

// Super Admin: fetch source article / search-ground and generate a full, detailed, clean authentic Bengali news article
app.post('/api/news/enhance', newsCollectLimiter, verifyCsrfOrigin, async (req, res) => {
  const admin = await requireSuperAdminCaller(req);
  if (!admin) {
    return res.status(403).json({ ok: false, error: 'শুধুমাত্র সুপার এডমিন সংবাদ পরিমার্জন করতে পারবেন।' });
  }
  const body = (req.body || {}) as {
    title?: unknown;
    source?: unknown;
    excerpt?: unknown;
    body?: unknown;
    externalUrl?: unknown;
  };
  const source = cleanText(stripHtmlPlainText(String(body.source || '')), 'শিক্ষা সংবাদ ডেস্ক', 100);
  const title = cleanText(stripHtmlPlainText(String(body.title || '')), '', 200);
  if (title.length < 4) {
    return res.status(400).json({ ok: false, error: 'সঠিক সংবাদের শিরোনাম প্রয়োজন।' });
  }
  const rawExternalUrl = String(body.externalUrl || '').trim();
  const safeExternalUrl = /^https:\/\//i.test(rawExternalUrl) ? rawExternalUrl.slice(0, 500) : '';
  const rawSnippet = stripBoilerplateFillerLines(
    stripDuplicateTitleAndSource(
      `${String(body.excerpt || '')}\n${String(body.body || '')}`,
      title,
      source
    )
  ).slice(0, 5000);

  const enriched = await enrichNewsWithGemini({
    title,
    source,
    snippet: rawSnippet,
    externalUrl: safeExternalUrl,
  });
  if (enriched) {
    return res.json({
      ok: true,
      mode: enriched.grounded ? 'ai_grounded' : 'ai',
      title: enriched.title,
      source,
      excerpt: enriched.excerpt,
      body: enriched.body,
      resolvedUrl: enriched.resolvedUrl || safeExternalUrl,
    });
  }

  const resolvedFallbackUrl = await resolveNewsPublisherUrl(safeExternalUrl, title, source);
  const fetched = resolvedFallbackUrl
    ? await fetchPublisherArticleText(resolvedFallbackUrl)
    : { text: '', finalUrl: '' };
  const fallbackBodySource = deduplicateNewsBody(fetched.text || rawSnippet, title, source);
  const cleanFallbackExcerpt = fallbackBodySource
    ? (fallbackBodySource.length > 210 ? `${fallbackBodySource.slice(0, 207).trim()}…` : fallbackBodySource)
    : `${source} কর্তৃক প্রকাশিত গুরুত্বপূর্ণ শিক্ষা সংবাদ।`;
  const cleanFallbackBody =
    fallbackBodySource ||
    `এই প্রতিবেদনটি ${source} থেকে সংগৃহীত। মূল প্রতিবেদনের সম্পূর্ণ বিবরণ জানতে নিচের যাচাইকৃত সূত্র লিংকে ভিজিট করুন।`;

  return res.json({
    ok: true,
    mode: fetched.text.length >= 100 ? 'ai_grounded' : 'clean',
    title,
    source,
    excerpt: cleanFallbackExcerpt,
    body: cleanFallbackBody,
    resolvedUrl: pickBoundedPublisherUrl(fetched.finalUrl || resolvedFallbackUrl, safeExternalUrl),
  });
});

// Force refresh endpoint restricted strictly to Super Admin with stricter rate limiting
app.post('/api/admissions/refresh', admissionForceLimiter, verifyCsrfOrigin, async (req, res) => {
  const adminCaller = await requireSuperAdminCaller(req);
  if (!adminCaller) {
    return res.status(403).json({
      ok: false,
      error: 'এই কার্যক্রম শুধুমাত্র সুপার এডমিনের জন্য সংরক্ষিত।',
    });
  }
  const now = Date.now();
  if (now - lastForcedAdmissionMs < ADMISSION_FORCE_COOLDOWN_MS && liveAdmissionCache) {
    return res.json({
      ok: true,
      cached: true,
      throttled: true,
      items: liveAdmissionCache.items,
      sources: liveAdmissionCache.sources,
      syncedAt: liveAdmissionCache.syncedAt,
    });
  }
  lastForcedAdmissionMs = now;
  try {
    const data = await triggerAdmissionBackgroundSync();
    return res.json({
      ok: true,
      cached: false,
      items: data.items,
      sources: data.sources,
      syncedAt: data.syncedAt,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown error';
    return res.status(502).json({
      ok: false,
      error:
        msg === 'MISSING_GEMINI_KEY'
          ? 'সার্ভারে GEMINI_API_KEY সেট করা নেই।'
          : 'লাইভ ভর্তি তথ্য রিফ্রেশ করা যায়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।',
    });
  }
});

// =============================================================================
// Live Rajshahi Doctors Web Verification Endpoint (Google Search Grounded)
// =============================================================================
const DOCTOR_LIVE_SCHEMA = {
  type: 'object',
  properties: {
    doctors: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          degrees: { type: 'string' },
          specialty: { type: 'string' },
          chamber: { type: 'string' },
          workplace: { type: 'string' },
          location: { type: 'string' },
          visitingHours: { type: 'string' },
          visitingDays: { type: 'string' },
          feeNew: { type: 'string' },
          serialPhone: { type: 'string' },
        },
        required: ['name', 'specialty', 'chamber'],
      },
    },
  },
  required: ['doctors'],
};

interface LiveDoctorCacheEntry {
  items: Array<{
    name: string;
    degrees?: string;
    specialty: string;
    chamber: string;
    workplace?: string;
    location?: string;
    visitingHours?: string;
    visitingDays?: string;
    feeNew?: string;
    serialPhone?: string;
  }>;
  sources: Array<{ url: string; title?: string }>;
  syncedAt: string;
  fetchedAtMs: number;
}

const doctorLiveCache = new Map<string, LiveDoctorCacheEntry>();
const DOCTOR_CACHE_TTL_MS = 12 * 60 * 60 * 1000;

app.get('/api/doctors/live', admissionLiveLimiter, async (req, res) => {
  const specialty = cleanText(req.query.specialty, '', 80);
  const force = req.query.force === '1';
  const cacheKey = specialty.toLowerCase() || 'all';
  const cached = doctorLiveCache.get(cacheKey);
  if (!force && cached && Date.now() - cached.fetchedAtMs < DOCTOR_CACHE_TTL_MS) {
    return res.json({
      ok: true,
      cached: true,
      items: cached.items,
      sources: cached.sources,
      syncedAt: cached.syncedAt,
    });
  }

  if (!process.env.GEMINI_API_KEY) {
    return res.status(503).json({
      ok: false,
      error: 'লাইভ Google যাচাইয়ের জন্য সার্ভারে GEMINI_API_KEY প্রয়োজন।',
    });
  }

  try {
    const queryTopic = specialty
      ? `Rajshahi specialist doctors "${specialty}" Popular Diagnostic Centre Ibn Sina Islami Bank Hospital Labaid chamber visiting hours serial phone`
      : 'Rajshahi top specialist doctors Popular Diagnostic Centre Laxmipur Ibn Sina Kazihata Islami Bank Hospital Labaid chamber visiting hours serial phone';

    const prompt = `Google Search ব্যবহার করে বাংলাদেশের রাজশাহী শহরের বাস্তব ও কর্মরত বিশেষজ্ঞ চিকিৎসকদের (${specialty || 'মেডিসিন, হৃদরোগ, গাইনি, শিশু, নিউরোলজি, অর্থোপেডিক্স'}) সর্বশেষ যাচাইকৃত চেম্বার তথ্য সংগ্রহ করুন।
অনুসন্ধানের দিকনির্দেশনা: ${queryTopic}

শর্তাবলি:
- শুধুমাত্র সার্চে যাচাইকৃত বাস্তব ডাক্তারদের নাম, ডিগ্রি, বিশেষজ্ঞ বিষয়, চেম্বারের নাম, কর্মস্থল, ঠিকানা, রোগী দেখার সময়সূচি ও সিরিয়াল নম্বর দিন।
- ভিজিট ফি নির্দিষ্ট না পেলে অনুমান করে লিখবেন না; "চেম্বার সিরিয়াল ডেস্কে নিশ্চিত করুন" লিখুন।
- কমপক্ষে ৬ থেকে ১২ জন ডাক্তারের নির্ভুল তালিকা বাংলায় (ডিগ্রি ইংরেজিতে) JSON আকারে দিন।`;

    let interaction;
    try {
      interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        system_instruction:
          'আপনি বাংলাদেশের একজন নির্ভুল মেডিকেল ডিরেক্টরি গবেষক। Google Search-এ পাওয়া রাজশাহীর ডাক্তারদের সঠিক চেম্বার ও সময়সূচি JSON ফরম্যাটে প্রদান করুন।',
        tools: [{ type: 'google_search' }],
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: DOCTOR_LIVE_SCHEMA,
        },
      });
    } catch {
      interaction = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: prompt,
        system_instruction:
          'আপনি বাংলাদেশের একজন নির্ভুল মেডিকেল ডিরেক্টরি গবেষক। Google Search-এ পাওয়া রাজশাহীর ডাক্তারদের সঠিক চেম্বার ও সময়সূচি JSON ফরম্যাটে প্রদান করুন।',
        tools: [{ type: 'google_search' }],
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: DOCTOR_LIVE_SCHEMA,
        },
      });
    }

    const sourceMap = new Map<string, { url: string; title?: string }>();
    for (const step of interaction.steps ?? []) {
      if (step.type === 'model_output') {
        for (const block of step.content ?? []) {
          if (block.type === 'text') {
            for (const ann of block.annotations ?? []) {
              if (ann.type === 'url_citation' && ann.url) {
                const safe = sanitizeSafeHttpsUrl(ann.url);
                if (safe && !sourceMap.has(safe.url)) {
                  sourceMap.set(safe.url, {
                    url: safe.url,
                    title: cleanText(ann.title, safe.hostname, 90),
                  });
                }
              }
            }
          }
        }
      }
    }

    let rawJson = (interaction.output_text || '').trim();
    if (rawJson.startsWith('```')) {
      rawJson = rawJson.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
    }
    const parsed = JSON.parse(rawJson || '{"doctors":[]}') as { doctors?: Array<Record<string, unknown>> };
    const cleanItems = (Array.isArray(parsed.doctors) ? parsed.doctors : [])
      .map((d) => ({
        name: cleanText(d.name, '', 140),
        degrees: cleanText(d.degrees, '', 180) || undefined,
        specialty: cleanText(d.specialty, '', 160),
        chamber: cleanText(d.chamber, '', 160),
        workplace: cleanText(d.workplace, '', 180) || undefined,
        location: cleanText(d.location, '', 200) || undefined,
        visitingHours: cleanText(d.visitingHours, '', 140) || undefined,
        visitingDays: cleanText(d.visitingDays, '', 120) || undefined,
        feeNew: cleanText(d.feeNew, 'চেম্বার সিরিয়াল ডেস্কে নিশ্চিত করুন', 100),
        serialPhone: cleanText(d.serialPhone, '', 40) || undefined,
      }))
      .filter((d) => d.name.length >= 3 && d.specialty.length >= 2 && d.chamber.length >= 2)
      .slice(0, 15);

    const entry: LiveDoctorCacheEntry = {
      items: cleanItems,
      sources: Array.from(sourceMap.values()).slice(0, 8),
      syncedAt: new Date().toISOString(),
      fetchedAtMs: Date.now(),
    };
    doctorLiveCache.set(cacheKey, entry);

    return res.json({
      ok: true,
      cached: false,
      items: entry.items,
      sources: entry.sources,
      syncedAt: entry.syncedAt,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown error';
    console.error('Doctors live sync error:', msg);
    if (cached) {
      return res.json({
        ok: true,
        cached: true,
        items: cached.items,
        sources: cached.sources,
        syncedAt: cached.syncedAt,
      });
    }
    return res.status(502).json({
      ok: false,
      error: 'গুগল থেকে ডাক্তারের লাইভ তালিকা এখন যাচাই করা যায়নি। স্থানীয় যাচাইকৃত তালিকা দেখানো হচ্ছে।',
    });
  }
});

// =============================================================================
// Online Class-Wise Very Hard 20-MCQ Exam Generator (Super Admin Only)
// =============================================================================
const LIVE_EXAM_MCQ_SCHEMA = {
  type: 'object',
  properties: {
    questions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          question: { type: 'string' },
          options: {
            type: 'array',
            items: { type: 'string' },
          },
          correctIndex: { type: 'integer' },
          explanation: { type: 'string' },
        },
        required: ['question', 'options', 'correctIndex', 'explanation'],
      },
    },
  },
  required: ['questions'],
};

app.post('/api/exam/generate-questions', questionGenMinuteLimiter, verifyCsrfOrigin, async (req, res) => {
  const admin = await requireSuperAdminCaller(req);
  if (!admin) {
    return res.status(403).json({
      ok: false,
      error: 'শুধুমাত্র সুপার এডমিন অনলাইন পরীক্ষার প্রশ্ন সংগ্রহ বা তৈরি করতে পারবেন।',
    });
  }
  if (!process.env.GEMINI_API_KEY) {
    return res.status(503).json({
      ok: false,
      error: 'সার্ভারে GEMINI_API_KEY সেট করা নেই।',
    });
  }

  const body = (req.body || {}) as {
    classLevel?: unknown;
    subject?: unknown;
    topic?: unknown;
    medium?: unknown;
    difficulty?: unknown;
  };
  const classLevel = cleanText(body.classLevel, '৯ম-১০ম (SSC)', 80);
  const subject = cleanText(body.subject, 'সাধারণ বিজ্ঞান ও গণিত', 100);
  const topic = cleanText(body.topic, 'সম্পূর্ণ বই ও বোর্ড/ভর্তি স্ট্যান্ডার্ড', 180);
  const medium = body.medium === 'en' ? 'en' : 'bn';
  const difficultyRaw = typeof body.difficulty === 'string' ? body.difficulty : 'very_hard';
  const difficulty: 'easy' | 'medium' | 'hard' | 'very_hard' =
    difficultyRaw === 'easy' || difficultyRaw === 'medium' || difficultyRaw === 'hard' || difficultyRaw === 'very_hard'
      ? difficultyRaw
      : 'very_hard';

  const difficultyGuide: Record<typeof difficulty, string> = {
    easy: 'সহজ (Easy — মৌলিক ধারণা, সরাসরি পাঠ্যবই ও প্রাথমিক অনুধাবনমূলক)',
    medium: 'মধ্যম (Medium — বোর্ড পরীক্ষার স্বাভাবিক স্ট্যান্ডার্ড, অনুধাবন ও সাধারণ প্রয়োগমূলক)',
    hard: 'কঠিন (Hard — বিশ্লেষণধর্মী, সৃজনশীল প্রয়োগ ও গাণিতিক যুক্তিনির্ভর)',
    very_hard: 'খুব কঠিন (Very Hard — উচ্চতর দক্ষতা, বহুপদী সমাপ্তিসূচক, অলিম্পিয়াড ও ভর্তি পরীক্ষার গভীর বিশ্লেষণমূলক)',
  };

  const mediumGuide =
    medium === 'en'
      ? 'English Medium / English Version: Write ALL questions, 4 options, and concise explanations in clear, grammatically accurate academic English (use standard Unicode symbols like x², √, θ, H₂O).'
      : 'বাংলা মাধ্যম: প্রশ্ন, ৪টি বিকল্প ও সংক্ষিপ্ত ব্যাখ্যা শুদ্ধ ও প্রাঞ্জল বাংলায় লিখুন (ইংরেজি বা ICT-র প্রযোজ্য পরিভাষা ও গণিত/বিজ্ঞানের পরিষ্কার ইউনিকোড চিহ্ন x², √, θ, H₂O ব্যবহার করুন)।';

  const buildExamPrompt = (neededCount: number, existingQuestions: string[] = []) => {
    const avoidBlock =
      existingQuestions.length > 0
        ? `\n\nএই প্রশ্নগুলো ইতিমধ্যে নেওয়া হয়েছে, এগুলোর কোনো পুনরাবৃত্তি করবেন না:\n- ${existingQuestions.slice(0, 30).join('\n- ')}`
        : '';
    return `বাংলাদেশের NCTB পাঠ্যক্রম অনুযায়ী "${classLevel}" শ্রেণির "${subject}" বিষয়ের (অধ্যায়/টপিক: ${topic}) উপর অনলাইন পরীক্ষার প্রশ্নব্যাংক থেকে অন্তত ${neededCount}টি সম্পূর্ণ মৌলিক, নির্ভুল ও মানসম্মত বহুনির্বাচনি প্রশ্ন (MCQ) সংগ্রহ ও প্রণয়ন করুন যাতে সুপার এডমিন যাচাই করে সেরা ২০টি বাছাই করতে পারেন।

কঠোর নিয়মাবলি:
1. মোট প্রশ্ন সংখ্যা অবশ্যই ${neededCount}টি হতে হবে (কোনোভাবেই এর কম নয়)।
2. মাধ্যম: ${mediumGuide}
3. কঠিনতার মান: ${difficultyGuide[difficulty]}
4. প্রতিটি প্রশ্নে options অ্যারেতে ঠিক ৪টি স্পষ্ট ও পরস্পর ভিন্ন বিকল্প দিন (বিকল্পগুলোর সামনে ক/খ/গ/ঘ বা A/B/C/D লিখবেন না)।
5. correctIndex হবে 0, 1, 2 বা 3 (সঠিক বিকল্পের শূন্য-ভিত্তিক ইনডেক্স)।
6. explanation-এ ১–২ লাইনে সংক্ষিপ্ত ও নির্ভুল ব্যাখ্যা দিন।${avoidBlock}`;
  };

  const parseQuestionsFromRaw = (rawText: string, prefixSeed: number) => {
    let rawJson = (rawText || '').trim();
    if (rawJson.startsWith('```')) {
      rawJson = rawJson.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
    }
    const parsed = JSON.parse(rawJson || '{"questions":[]}') as {
      questions?: Array<Record<string, unknown>>;
    };
    return (Array.isArray(parsed.questions) ? parsed.questions : [])
      .map((q, idx) => {
        const optsRaw = Array.isArray(q.options) ? q.options : [];
        const opts = optsRaw
          .map((o) => cleanText(o, '', 220).replace(/^[কখগঘABCDabcd][.)]\s*/, ''))
          .filter(Boolean)
          .slice(0, 4);
        while (opts.length < 4) opts.push(medium === 'en' ? `Option ${opts.length + 1}` : `বিকল্প ${opts.length + 1}`);
        const rawIdx = Number(q.correctIndex);
        const correctIndex = (Number.isInteger(rawIdx) && rawIdx >= 0 && rawIdx <= 3 ? rawIdx : 0) as
          | 0
          | 1
          | 2
          | 3;
        return {
          id: `exam-q-${prefixSeed}-${idx + 1}`,
          question: cleanText(q.question, '', 500),
          options: [opts[0], opts[1], opts[2], opts[3]] as [string, string, string, string],
          correctIndex,
          explanation: cleanText(
            q.explanation,
            medium === 'en' ? 'Review the relevant textbook chapter.' : 'পাঠ্যবইয়ের সংশ্লিষ্ট অধ্যায় দেখুন।',
            450
          ),
        };
      })
      .filter((q) => q.question.length >= 6);
  };

  const runPoolCall = async (promptText: string, useSearch: boolean) => {
    if (useSearch) {
      return ai.interactions.create({
        model: 'gemini-helium',
        input: promptText,
        system_instruction:
          'আপনি বাংলাদেশের একজন অভিজ্ঞ বোর্ড ও ভর্তি পরীক্ষার প্রশ্নপ্রণেতা। অনলাইন ও NCTB সিলেবাস অনুসরণ করে চাওয়া সংখ্যক সম্পূর্ণ নির্ভুল MCQ JSON আকারে প্রদান করুন।',
        tools: [{ type: 'google_search' }],
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: LIVE_EXAM_MCQ_SCHEMA,
        },
      });
    }
    return ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      input: promptText,
      system_instruction:
        'আপনি বাংলাদেশের একজন অভিজ্ঞ বোর্ড ও ভর্তি পরীক্ষার প্রশ্নপ্রণেতা। চাওয়া সংখ্যক নির্ভুল ও মানসম্মত MCQ JSON আকারে প্রদান করুন।',
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: LIVE_EXAM_MCQ_SCHEMA,
      },
    });
  };

  let grounded = false;
  try {
    const seed = Date.now();
    let interaction;
    try {
      interaction = await runPoolCall(buildExamPrompt(42), true);
      grounded = true;
    } catch {
      interaction = await runPoolCall(buildExamPrompt(42), false);
    }

    const dedupeMap = new Map<string, ReturnType<typeof parseQuestionsFromRaw>[number]>();
    for (const item of parseQuestionsFromRaw(interaction.output_text || '', seed)) {
      const key = item.question.toLowerCase().replace(/\s+/g, ' ').trim();
      if (!dedupeMap.has(key)) dedupeMap.set(key, item);
    }

    // Top-up pass if fewer than 40 unique questions returned
    if (dedupeMap.size < 40) {
      const remaining = Math.max(12, 42 - dedupeMap.size);
      const existingTitles = Array.from(dedupeMap.values()).map((q) => q.question);
      try {
        const topUp = await runPoolCall(buildExamPrompt(remaining, existingTitles), false);
        for (const item of parseQuestionsFromRaw(topUp.output_text || '', seed + 1000)) {
          const key = item.question.toLowerCase().replace(/\s+/g, ' ').trim();
          if (!dedupeMap.has(key)) dedupeMap.set(key, item);
        }
      } catch {
        // Proceed with whatever unique pool was fetched
      }
    }

    const pool = Array.from(dedupeMap.values()).slice(0, 48);

    if (pool.length < 20) {
      return res.status(502).json({
        ok: false,
        error: 'পর্যাপ্ত মানসম্মত প্রশ্ন তৈরি হয়নি। অনুগ্রহ করে আবার চেষ্টা করুন।',
      });
    }

    return res.json({
      ok: true,
      grounded,
      questions: pool,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unknown error';
    console.error('Exam generate questions error:', msg);
    return res.status(502).json({
      ok: false,
      error: 'অনলাইন থেকে পরীক্ষার প্রশ্ন সংগ্রহ করতে সমস্যা হয়েছে। একটু পর আবার চেষ্টা করুন।',
    });
  }
});

// --- Daily 10:00 PM Automatic Live Exam Endpoints ---
const generateAutoExamQuestionsOnline: OnlineQuestionGeneratorFn = async ({
  classLevel,
  subjects,
  difficulty,
  count,
  avoidQuestions,
}) => {
  if (!process.env.GEMINI_API_KEY) {
    return { grounded: false, questions: [] };
  }

  const diffDesc =
    difficulty === 'hard'
      ? 'কঠিন (Hard — বিশ্লেষণধর্মী, উচ্চতর দক্ষতা ও ভর্তি/বোর্ড স্ট্যান্ডার্ড)'
      : 'মাঝারি কঠিন (Medium-Hard — বোর্ড ও প্রতিযোগিতামূলক পরীক্ষার মানসম্মত বিশ্লেষণী প্রশ্ন)';

  const avoidBlock =
    avoidQuestions.length > 0
      ? `\n\nগত ৭ দিনে ব্যবহৃত এই প্রশ্নগুলোর একটিও যেন কোনোভাবেই পুনরাবৃত্তি না হয় (অর্থ বা কাঠামো মিললেও বাদ দিন):\n- ${avoidQuestions
          .slice(0, 45)
          .join('\n- ')}`
      : '';

  const promptText = `বাংলাদেশের NCTB পাঠ্যক্রম ও জাতীয় মান অনুযায়ী "${classLevel}" শ্রেণির জন্য একটি মিশ্র বিষয়ের 'দৈনিক অনলাইন মেধা যাচাই পরীক্ষা'-র ঠিক ${count}টি সম্পূর্ণ মৌলিক ও নির্ভুল বহুনির্বাচনি প্রশ্ন (MCQ) সংগ্রহ ও তৈরি করুন।

অন্তর্ভুক্ত বিষয়সমূহ (সব বিষয় থেকে সুষমভাবে মিশ্র প্রশ্ন রাখুন):
${subjects.join(', ')}

কঠোর নিয়মাবলি:
1. মোট প্রশ্ন সংখ্যা অবশ্যই ${count}টি (সব বিষয় মিলিয়ে সুষম বণ্টন)।
2. কঠিনতার মান: ${diffDesc}।
3. প্রশ্ন, ৪টি বিকল্প ও সংক্ষিপ্ত ব্যাখ্যা শুদ্ধ ও প্রাঞ্জল বাংলায় লিখুন (ইংরেজি বিষয়ের প্রশ্ন ইংরেজিতে এবং গণিত/বিজ্ঞানের ক্ষেত্রে পরিষ্কার ইউনিকোড চিহ্ন x², √, θ, H₂O ব্যবহার করুন)।
4. options অ্যারেতে ঠিক ৪টি স্পষ্ট ও পরস্পর ভিন্ন বিকল্প দিন (সামনে ক/খ/গ/ঘ লিখবেন না)।
5. correctIndex হবে 0, 1, 2 বা 3।
6. explanation-এ ১–২ লাইনে সংক্ষিপ্ত সঠিক ব্যাখ্যা দিন।${avoidBlock}`;

  const parseAutoRaw = (rawText: string, seed: number): AutoExamQuestion[] => {
    let rawJson = (rawText || '').trim();
    if (rawJson.startsWith('```')) {
      rawJson = rawJson.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
    }
    const parsed = JSON.parse(rawJson || '{"questions":[]}') as {
      questions?: Array<Record<string, unknown>>;
    };
    return (Array.isArray(parsed.questions) ? parsed.questions : [])
      .map((q, idx) => {
        const optsRaw = Array.isArray(q.options) ? q.options : [];
        const opts = optsRaw
          .map((o) => cleanText(o, '', 220).replace(/^[কখগঘABCDabcd][.)]\s*/, ''))
          .filter(Boolean)
          .slice(0, 4);
        while (opts.length < 4) opts.push(`বিকল্প ${opts.length + 1}`);
        const rawIdx = Number(q.correctIndex);
        const correctIndex = (Number.isInteger(rawIdx) && rawIdx >= 0 && rawIdx <= 3 ? rawIdx : 0) as
          | 0
          | 1
          | 2
          | 3;
        return {
          id: `auto-ai-${seed}-${idx + 1}`,
          question: cleanText(q.question, '', 500),
          options: [opts[0], opts[1], opts[2], opts[3]] as [string, string, string, string],
          correctIndex,
          explanation: cleanText(q.explanation, 'পাঠ্যবইয়ের সংশ্লিষ্ট অধ্যায় দেখুন।', 450),
        };
      })
      .filter((q) => q.question.length >= 6);
  };

  let grounded = false;
  let interaction;
  try {
    interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: promptText,
      system_instruction:
        'আপনি বাংলাদেশের একজন অভিজ্ঞ বোর্ড ও বিশ্ববিদ্যালয় ভর্তি পরীক্ষার প্রশ্নপ্রণেতা। অনলাইন ও NCTB পাঠ্যক্রম অনুসরণ করে সম্পূর্ণ মৌলিক, নির্ভুল ও কঠিন/মাঝারি কঠিন মানের মিশ্র বিষয়ের MCQ JSON আকারে প্রদান করুন।',
      tools: [{ type: 'google_search' }],
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: LIVE_EXAM_MCQ_SCHEMA,
      },
    });
    grounded = true;
  } catch {
    interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      input: promptText,
      system_instruction:
        'আপনি বাংলাদেশের একজন অভিজ্ঞ বোর্ড ও বিশ্ববিদ্যালয় ভর্তি পরীক্ষার প্রশ্নপ্রণেতা। মৌলিক, নির্ভুল ও কঠিন/মাঝারি কঠিন মানের মিশ্র বিষয়ের MCQ JSON আকারে প্রদান করুন।',
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: LIVE_EXAM_MCQ_SCHEMA,
      },
    });
  }

  return {
    grounded,
    questions: parseAutoRaw(interaction.output_text || '', Date.now()),
  };
};

// Public schedule endpoint (never leaks answers before resultAtMs or questions before startAtMs)
app.get('/api/exam/auto-schedule', (_req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    return res.json({
      ok: true,
      ...getPublicAutoSchedule(Date.now()),
    });
  } catch (err) {
    console.error('auto-schedule error:', err);
    return res.status(500).json({ ok: false, error: 'অটো পরীক্ষার তথ্য লোড করা যায়নি।' });
  }
});

// Simple per-IP throttle for auto exam submissions
const autoSubmitBuckets = new Map<string, { count: number; resetAt: number }>();
app.post('/api/exam/auto-submit', verifyCsrfOrigin, (req, res) => {
  const ip = getClientIp(req);
  const now = Date.now();
  const bucket = autoSubmitBuckets.get(ip);
  if (bucket && now < bucket.resetAt && bucket.count >= 25) {
    return res.status(429).json({ ok: false, error: 'অতিরিক্ত অনুরোধ। অনুগ্রহ করে কিছুক্ষণ পর চেষ্টা করুন।' });
  }
  if (!bucket || now >= bucket.resetAt) {
    autoSubmitBuckets.set(ip, { count: 1, resetAt: now + 10 * 60_000 });
  } else {
    bucket.count += 1;
  }

  const body = (req.body || {}) as {
    examId?: unknown;
    studentName?: unknown;
    mobile?: unknown;
    studentClass?: unknown;
    answers?: unknown;
    durationSec?: unknown;
  };
  const result = submitAutoExam({
    examId: String(body.examId || ''),
    studentName: String(body.studentName || ''),
    mobile: String(body.mobile || ''),
    studentClass: String(body.studentClass || ''),
    answers: Array.isArray(body.answers) ? body.answers.map((n) => Number(n)) : [],
    durationSec: Number(body.durationSec) || 1,
  });

  if (!result.ok) {
    return res.status(result.status || 400).json({ ok: false, error: result.error });
  }
  return res.json({ ok: true, submission: result.submission });
});

// Public auto-released ranked merit list (non-PII, automatically unlocked at resultAtMs)
app.get('/api/exam/auto-results', (req, res) => {
  const examId = cleanText(req.query.examId, '', 80);
  if (!examId) {
    return res.status(400).json({ ok: false, error: 'examId প্রয়োজন।' });
  }
  res.setHeader('Cache-Control', 'no-store');
  const data = getAutoExamPublicResults(examId, Date.now());
  if (!data.ok) {
    return res.status(data.status || 404).json({ ok: false, error: data.error });
  }
  return res.json(data);
});

// Super Admin: full overview including questions, answers & 30-min pre-exam notice status
app.get('/api/exam/auto-admin', async (req, res) => {
  const admin = await requireSuperAdminCaller(req);
  if (!admin) {
    return res.status(403).json({ ok: false, error: 'শুধুমাত্র সুপার এডমিন এই তথ্য দেখতে পারবেন।' });
  }
  res.setHeader('Cache-Control', 'no-store');
  return res.json({ ok: true, ...getAdminAutoOverview(Date.now()) });
});

// Super Admin: update global auto-exam settings (ON/OFF, times, duration, difficulty)
app.post('/api/exam/auto-admin/settings', verifyCsrfOrigin, async (req, res) => {
  const admin = await requireSuperAdminCaller(req);
  if (!admin) {
    return res.status(403).json({ ok: false, error: 'শুধুমাত্র সুপার এডমিন সেটিংস পরিবর্তন করতে পারবেন।' });
  }
  const body = (req.body || {}) as Record<string, unknown>;
  const overview = updateAutoExamSettings({
    enabled: typeof body.enabled === 'boolean' ? body.enabled : undefined,
    startTime: typeof body.startTime === 'string' ? body.startTime : undefined,
    endTime: typeof body.endTime === 'string' ? body.endTime : undefined,
    resultTime: typeof body.resultTime === 'string' ? body.resultTime : undefined,
    durationSec: typeof body.durationSec === 'number' ? body.durationSec : undefined,
    questionCount: typeof body.questionCount === 'number' ? body.questionCount : undefined,
    noticeMinutesBefore: typeof body.noticeMinutesBefore === 'number' ? body.noticeMinutesBefore : undefined,
    defaultDifficulty:
      body.defaultDifficulty === 'hard' || body.defaultDifficulty === 'medium_hard'
        ? body.defaultDifficulty
        : undefined,
  });
  return res.json({ ok: true, ...overview });
});

// Super Admin: edit or cancel/restore a specific date's auto exam
app.post('/api/exam/auto-admin/override', verifyCsrfOrigin, async (req, res) => {
  const admin = await requireSuperAdminCaller(req);
  if (!admin) {
    return res.status(403).json({ ok: false, error: 'শুধুমাত্র সুপার এডমিন অটো পরীক্ষা পরিবর্তন বা বাতিল করতে পারবেন।' });
  }
  const body = (req.body || {}) as Record<string, unknown>;
  const overview = overrideAutoExamForDate({
    dateKey: typeof body.dateKey === 'string' ? body.dateKey : '',
    adminEmail: admin.email || 'admin',
    isCancelled: typeof body.isCancelled === 'boolean' ? body.isCancelled : undefined,
    title: typeof body.title === 'string' ? body.title : undefined,
    classLevel: typeof body.classLevel === 'string' ? body.classLevel : undefined,
    subject: typeof body.subject === 'string' ? body.subject : undefined,
    topic: typeof body.topic === 'string' ? body.topic : undefined,
    startTime: typeof body.startTime === 'string' ? body.startTime : undefined,
    endTime: typeof body.endTime === 'string' ? body.endTime : undefined,
    resultTime: typeof body.resultTime === 'string' ? body.resultTime : undefined,
    durationSec: typeof body.durationSec === 'number' ? body.durationSec : undefined,
    difficulty: body.difficulty === 'hard' || body.difficulty === 'medium' ? body.difficulty : undefined,
    questions: Array.isArray(body.questions) ? (body.questions as AutoExamQuestion[]) : undefined,
  });
  return res.json({ ok: true, ...overview });
});

// Super Admin: regenerate fresh questions (strictly avoiding last 7 days' questions)
app.post('/api/exam/auto-admin/regenerate', questionGenMinuteLimiter, verifyCsrfOrigin, async (req, res) => {
  const admin = await requireSuperAdminCaller(req);
  if (!admin) {
    return res.status(403).json({ ok: false, error: 'শুধুমাত্র সুপার এডমিন প্রশ্ন পুনর্গঠন করতে পারবেন।' });
  }
  const body = (req.body || {}) as { dateKey?: unknown };
  const dateKey =
    typeof body.dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.dateKey)
      ? body.dateKey
      : getPublicAutoSchedule().todayDateKey;
  await prepareAutoExamForDate(dateKey, { forceRegenerate: true });
  return res.json({ ok: true, ...getAdminAutoOverview(Date.now()) });
});

// Super Admin: publish auto exam results immediately
app.post('/api/exam/auto-admin/publish-now', verifyCsrfOrigin, async (req, res) => {
  const admin = await requireSuperAdminCaller(req);
  if (!admin) {
    return res.status(403).json({ ok: false, error: 'শুধুমাত্র সুপার এডমিন ফলাফল প্রকাশ করতে পারবেন।' });
  }
  const body = (req.body || {}) as { dateKey?: unknown };
  const dateKey =
    typeof body.dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.dateKey)
      ? body.dateKey
      : getPublicAutoSchedule().todayDateKey;
  const overview = publishAutoExamResultNow(dateKey, admin.email || 'admin');
  if (!overview) {
    return res.status(404).json({ ok: false, error: 'নির্ধারিত তারিখের পরীক্ষা পাওয়া যায়নি।' });
  }
  return res.json({ ok: true, ...overview });
});

// Super Admin: view full submissions including mobile numbers
app.get('/api/exam/auto-admin/submissions', async (req, res) => {
  const admin = await requireSuperAdminCaller(req);
  if (!admin) {
    return res.status(403).json({ ok: false, error: 'শুধুমাত্র সুপার এডমিন অংশগ্রহণকারীদের তালিকা দেখতে পারবেন।' });
  }
  const examId = cleanText(req.query.examId, '', 80);
  if (!examId) {
    return res.status(400).json({ ok: false, error: 'examId প্রয়োজন।' });
  }
  return res.json({
    ok: true,
    submissions: getAutoExamAdminSubmissions(examId),
  });
});

// Public safe security status summary (never leaks secrets or env values)
app.get('/api/security/status', (_req, res) => {
  const sessionSecretConfigured = Boolean(process.env.SESSION_SECRET?.trim());
  res.json({
    headersHardened: true,
    cspEnabled: true,
    rateLimitingActive: true,
    bruteForceProtection: true,
    httpOnlySessionCookie: true,
    turnstileEnforced: false,
    sessionSecretConfigured,
    totpEngine: 'RFC-6238 (SHA-1, 6-digit, 30s, replay-protected)',
    recoveryCodeHash: 'scrypt',
    secretEncryption: 'aes-256-gcm',
    limits: {
      generalPerMinute: 120,
      authPer15Min: 15,
      twoFactorPer15Min: 5,
      otpPer10Min: 3,
      questionGenPerMinute: 10,
      questionGenPerHour: 60,
    },
  });
});

// Turnstile verification endpoint retained as pass-through for backwards compatibility
app.post('/api/security/verify-turnstile', turnstileCheckLimiter, verifyCsrfOrigin, (_req, res) => {
  return res.json({
    ok: true,
    enforced: false,
    status: 'disabled',
  });
});

// Exchange a verified Firebase ID token for a hardened HttpOnly; Secure; SameSite=None; Partitioned session cookie
app.post('/api/auth/session', authBruteForceLimiter, verifyCsrfOrigin, async (req, res) => {
  try {
    const authHeader = req.headers.authorization;

    if (typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'লগইন টোকেন পাওয়া যায়নি।' });
    }
    const idToken = authHeader.slice(7).trim();
    const fbUser = await verifyFirebaseIdToken(idToken, defaultFirebaseProjectId);
    if (!fbUser || !fbUser.emailVerified) {
      return res.status(401).json({ error: 'অবৈধ বা ভেরিফাই না হওয়া লগইন টোকেন।' });
    }

    const rec = getTwoFactorRecord(fbUser.uid);
    const token = signSessionToken({
      uid: fbUser.uid,
      email: fbUser.email,
      name: fbUser.name,
      twoFactorVerified: !rec?.enabled,
    });
    emitSecureSessionCookie(res, token);

    return res.json({
      authenticated: true,
      user: { uid: fbUser.uid, email: fbUser.email, name: fbUser.name },
      twoFactorEnabled: Boolean(rec?.enabled),
      twoFactorRequired: Boolean(rec?.enabled),
      recoveryCodesRemaining: rec?.recoveryHashes.length ?? 0,
    });
  } catch {
    return res.status(500).json({ error: 'সেশন তৈরি করা যায়নি।' });
  }
});

app.get('/api/auth/me', (req, res) => {
  const cookies = parseCookies(req.headers.cookie);
  const sess = verifySessionToken(cookies[SESSION_COOKIE_NAME]);
  if (!sess) {
    return res.json({ authenticated: false, twoFactorEnabled: false, twoFactorVerified: false });
  }
  const rec = getTwoFactorRecord(sess.uid);
  return res.json({
    authenticated: true,
    user: { uid: sess.uid, email: sess.email, name: sess.name },
    twoFactorEnabled: Boolean(rec?.enabled),
    twoFactorVerified: sess.twoFactorVerified,
    recoveryCodesRemaining: rec?.recoveryHashes.length ?? 0,
  });
});

app.post('/api/auth/logout', verifyCsrfOrigin, (_req, res) => {
  clearSecureSessionCookie(res);
  return res.json({ ok: true });
});

// Rate-limited OTP request guard (strict 429 on spam; honestly notes SMS provider/Blaze needed)
app.post('/api/otp/request', otpRequestLimiter, verifyCsrfOrigin, async (_req, res) => {
  return res.status(503).json({
    error: 'SMS OTP গেটওয়ে এখনো সংযুক্ত নয়। সম্পূর্ণ ফ্রিতে Google Authenticator (TOTP) ২FA চালু করতে পারেন।',
  });
});

// Google Authenticator (RFC 6238 TOTP) 2FA Enrollment
app.post('/api/2fa/enroll', authBruteForceLimiter, verifyCsrfOrigin, async (req, res) => {
  const caller = await resolveAuthenticatedUser(req);
  if (!caller) {
    return res.status(401).json({ error: '২FA চালু করতে আগে লগইন করুন।' });
  }

  const secret = generateTotpSecret();
  const label = caller.email || caller.uid;
  setTwoFactorPending(caller.uid, caller.email, secret);
  const otpauthUri = buildOtpAuthUri(label, secret, 'RajshahiEduHub');

  return res.json({
    otpauthUri,
    manualKey: secret,
    accountLabel: label,
    issuer: 'RajshahiEduHub',
  });
});

// Confirm 2FA Enrollment with first 6-digit code & generate 8 single-use scrypt-hashed recovery codes
app.post('/api/2fa/confirm', twoFactorBruteForceLimiter, verifyCsrfOrigin, async (req, res) => {
  const caller = await resolveAuthenticatedUser(req);
  if (!caller) {
    return res.status(401).json({ error: 'অননুমোদিত অনুরোধ।' });
  }
  const rec = getTwoFactorRecord(caller.uid);
  if (!rec?.pendingSecretEnc) {
    return res.status(400).json({ error: 'প্রথমে QR কোড জেনারেট করুন।' });
  }
  const code = String((req.body as { code?: unknown } | undefined)?.code || '');
  let secret: string;
  try {
    secret = decryptSecret(rec.pendingSecretEnc);
  } catch {
    return res.status(500).json({ error: 'নিরাপত্তা কী ডিক্রিপ্ট করা যায়নি। পুনরায় শুরু করুন।' });
  }

  const verification = verifyTotpCode(secret, code, rec.lastAcceptedCounter, 1);
  if (!verification.valid) {
    return res.status(401).json({ error: '৬ ডিজিটের Google Authenticator কোডটি সঠিক নয়।' });
  }

  const recoveryCodes = generateRecoveryCodes(8);
  activateTwoFactor(caller.uid, secret, verification.matchedCounter, recoveryCodes);

  const sessionToken = signSessionToken({
    uid: caller.uid,
    email: caller.email,
    name: caller.name,
    twoFactorVerified: true,
  });
  emitSecureSessionCookie(res, sessionToken);

  return res.json({
    enabled: true,
    recoveryCodes,
    message: 'Google Authenticator (2FA) সফলভাবে চালু হয়েছে!',
  });
});

// Verify 6-digit TOTP code OR single-use recovery code during login (strict 401 on wrong code, 429 on brute force)
app.post('/api/2fa/verify', twoFactorBruteForceLimiter, verifyCsrfOrigin, async (req, res) => {
  const caller = await resolveAuthenticatedUser(req);
  if (!caller) {
    return res.status(401).json({ error: 'অননুমোদিত অনুরোধ।' });
  }
  const rec = getTwoFactorRecord(caller.uid);
  if (!rec || !rec.enabled || !rec.secretEnc) {
    return res.status(400).json({ error: 'এই অ্যাকাউন্টে ২FA চালু করা নেই।' });
  }
  const submitted = String((req.body as { code?: unknown } | undefined)?.code || '').trim();
  const isSixDigits = /^\d{6}$/.test(submitted.replace(/\s+/g, ''));

  let ok = false;
  let usedRecovery = false;

  if (isSixDigits) {
    const secret = decryptSecret(rec.secretEnc);
    const v = verifyTotpCode(secret, submitted, rec.lastAcceptedCounter, 1);
    if (v.valid) {
      updateTwoFactorCounter(caller.uid, v.matchedCounter);
      ok = true;
    }
  } else {
    ok = consumeRecoveryCode(caller.uid, submitted);
    usedRecovery = ok;
  }

  if (!ok) {
    return res.status(401).json({ error: 'ভুল কোড! সঠিক ৬ ডিজিটের Authenticator কোড বা রিকভারি কোড দিন।' });
  }

  const sessionToken = signSessionToken({
    uid: caller.uid,
    email: caller.email,
    name: caller.name,
    twoFactorVerified: true,
  });
  emitSecureSessionCookie(res, sessionToken);

  return res.json({
    verified: true,
    usedRecoveryCode: usedRecovery,
    recoveryCodesRemaining: getTwoFactorRecord(caller.uid)?.recoveryHashes.length ?? 0,
  });
});

// Disable 2FA (requires valid current TOTP or recovery code)
app.post('/api/2fa/disable', twoFactorBruteForceLimiter, verifyCsrfOrigin, async (req, res) => {
  const caller = await resolveAuthenticatedUser(req);
  if (!caller) {
    return res.status(401).json({ error: 'অননুমোদিত অনুরোধ।' });
  }
  const rec = getTwoFactorRecord(caller.uid);
  if (!rec || !rec.enabled) {
    return res.json({ disabled: true });
  }
  const submitted = String((req.body as { code?: unknown } | undefined)?.code || '').trim();
  const isSixDigits = /^\d{6}$/.test(submitted.replace(/\s+/g, ''));
  let ok = false;
  if (isSixDigits) {
    const secret = decryptSecret(rec.secretEnc);
    const v = verifyTotpCode(secret, submitted, rec.lastAcceptedCounter, 1);
    ok = v.valid;
  } else {
    ok = consumeRecoveryCode(caller.uid, submitted);
  }
  if (!ok) {
    return res.status(401).json({ error: '২FA বন্ধ করতে সঠিক কোড বা রিকভারি কোড দিন।' });
  }
  disableTwoFactor(caller.uid);
  return res.json({ disabled: true });
});

async function startServer() {
  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('manifest.webmanifest') || filePath.endsWith('manifest.json')) {
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
          } else if (filePath.endsWith('sw.js') || filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
            if (filePath.endsWith('sw.js')) {
              res.setHeader('Service-Worker-Allowed', '/');
            }
          }
        },
      })
    );
    // Never return index.html for missing hashed JS/CSS chunks (prevents white-screen MIME errors)
    app.use(['/assets', '/src'], (_req, res) => {
      res.status(404).end();
    });
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const enableHmr = process.env.ENABLE_HMR === 'true';

    // Always bypass browser HTTP cache for HTML entry points in dev/preview
    app.use((req, res, next) => {
      if (req.method === 'GET' && (req.path === '/' || req.path.endsWith('.html'))) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      }
      next();
    });

    // Heal browsers that previously registered sw.js or dev-sw.js during dev/preview
    app.get(['/sw.js', '/dev-sw.js'], (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.setHeader('Service-Worker-Allowed', '/');
      return res.send(
        [
          "self.addEventListener('install', () => self.skipWaiting());",
          "self.addEventListener('activate', (event) => {",
          '  event.waitUntil((async () => {',
          '    try {',
          '      const keys = await caches.keys();',
          '      await Promise.all(keys.map((k) => caches.delete(k)));',
          '    } catch {}',
          '    try { await self.registration.unregister(); } catch {}',
          '  })());',
          '});',
        ].join('\n')
      );
    });

    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: enableHmr,
        ws: enableHmr ? undefined : false,
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });
    if (!enableHmr) {
      app.get('/@vite/client', async (_req, res, next) => {
        try {
          const result = await vite.transformRequest('/@vite/client');
          if (!result?.code) return next();
          const patched = result.code
            .replace(
              'transport.connect(createHMRHandler(handleMessage));',
              '/* HMR WebSocket disabled in preview */'
            )
            .replace(
              'else throw new SendBeforeConnectError("send was called before connect");',
              'else return;'
            )
            .replace(
              'else throw new SendBeforeConnectError("invoke was called before connect");',
              'else return Promise.resolve(undefined);'
            );
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          return res.send(patched);
        } catch (err) {
          return next(err);
        }
      });
    }
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
    startAutoExamScheduler(generateAutoExamQuestionsOnline);
  });
}

startServer();
