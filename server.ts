import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.disable('x-powered-by');
app.set('trust proxy', 1);

// Safe HTTP security headers (iframe-compatible: intentionally omits X-Frame-Options)
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.setHeader(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=(), payment=(), usb=()'
  );
  if (process.env.NODE_ENV === 'production' && (req.secure || req.headers['x-forwarded-proto'] === 'https')) {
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
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  }
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  next();
});

// Zero-dependency in-memory sliding-window rate limiter to protect API quota and deter spam
function createRateLimiter(options: { windowMs: number; max: number; message: string }) {
  const hits = new Map<string, number[]>();
  let lastSweep = Date.now();

  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const now = Date.now();
    // Periodically purge stale entries so memory stays bounded
    if (now - lastSweep > options.windowMs * 2) {
      lastSweep = now;
      for (const [k, list] of hits.entries()) {
        const active = list.filter((t) => now - t < options.windowMs);
        if (active.length === 0) hits.delete(k);
        else hits.set(k, active);
      }
    }

    const clientIp =
      (typeof req.ip === 'string' && req.ip) ||
      (typeof req.socket?.remoteAddress === 'string' && req.socket.remoteAddress) ||
      'unknown';
    const key = clientIp.slice(0, 64);
    const windowStart = now - options.windowMs;
    const recent = (hits.get(key) || []).filter((t) => t > windowStart);

    if (recent.length >= options.max) {
      const retryAfterSec = Math.max(1, Math.ceil((recent[0] + options.windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({ error: options.message });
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
  diagramCount?: number;
  includeAnswerKey?: boolean;
  difficulty?: string;
  institutionHeader?: string;
  boardName?: string;
  examName?: string;
  examYear?: string;
  sectionOrder?: string[];
  duration?: string;
  totalMarks?: number;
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
            enum: ['mcq', 'short', 'creative', 'diagram'],
          },
          mcqSubType: {
            type: 'string',
            enum: ['simple', 'multi', 'context'],
          },
          groupId: { type: 'string' },
          marks: { type: 'integer' },
          question: { type: 'string' },
          stem: { type: 'string' },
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

app.post('/api/generate-questions', questionGenMinuteLimiter, questionGenHourLimiter, async (req, res) => {
  try {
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
    const includeAnswerKey = body.includeAnswerKey !== false;
    const sectionOrder = Array.isArray(body.sectionOrder) && body.sectionOrder.length > 0
      ? body.sectionOrder.filter((s) => ['creative', 'short', 'diagram', 'mcq'].includes(s))
      : ['creative', 'short', 'diagram', 'mcq'];

    const hasGranular =
      body.simpleMcqCount !== undefined ||
      body.multiMcqCount !== undefined ||
      body.contextMcqCount !== undefined ||
      body.shortCount !== undefined ||
      body.cqCount !== undefined ||
      body.diagramCount !== undefined;

    let typeInstruction = '';
    let computedPaperType = paperType;

    if (hasGranular) {
      const simpleMcq = Math.max(0, Math.min(Number(body.simpleMcqCount) || 0, 35));
      const multiMcq = Math.max(0, Math.min(Number(body.multiMcqCount) || 0, 15));
      const contextMcq = Math.max(0, Math.min(Number(body.contextMcqCount) || 0, 12));
      const shortQ = Math.max(0, Math.min(Number(body.shortCount) || 0, 20));
      const cqQ = Math.max(0, Math.min(Number(body.cqCount) || 0, 8));
      const diagramQ = Math.max(0, Math.min(Number(body.diagramCount) || 0, 8));
      const totalMcq = simpleMcq + multiMcq + contextMcq;

      if (totalMcq + shortQ + cqQ + diagramQ === 0) {
        return res.status(400).json({ error: 'কমপক্ষে ১টি প্রশ্ন সংখ্যা নির্ধারণ করুন।' });
      }
      if (totalMcq + shortQ + cqQ + diagramQ > 55) {
        return res.status(400).json({ error: 'একটি প্রশ্নপত্রে সর্বোচ্চ ৫৫টি প্রশ্ন তৈরি করা যায়।' });
      }

      const activeKinds = [cqQ > 0, shortQ > 0, diagramQ > 0, totalMcq > 0].filter(Boolean).length;
      computedPaperType =
        activeKinds > 1 ? 'mixed' : cqQ > 0 ? 'creative' : diagramQ > 0 ? 'diagram' : shortQ > 0 ? 'short' : 'mcq';

      const parts: string[] = [];
      for (const sec of sectionOrder) {
        if (sec === 'creative' && cqQ > 0) {
          parts.push(
            `সৃজনশীল বিভাগ: ঠিক ${cqQ}টি সৃজনশীল প্রশ্ন (type: "creative", marks: 10, sectionNumber: ১ থেকে শুরু করে ${cqQ} পর্যন্ত)। প্রতিটি প্রশ্নে একটি সংক্ষিপ্ত ও বাস্তবভিত্তিক উদ্দীপক (stem), ৪টি subQuestions (ক. জ্ঞানমূলক [১], খ. অনুধাবনমূলক [২], গ. প্রয়োগমূলক [৩], ঘ. উচ্চতর দক্ষতামূলক [৪]) এবং answer-এ মূল উত্তর সংকেত দিন।`
          );
        }
        if (sec === 'short' && shortQ > 0) {
          parts.push(
            `সংক্ষিপ্ত বিভাগ: ঠিক ${shortQ}টি সংক্ষিপ্ত প্রশ্ন (type: "short", marks: 2, sectionNumber: ১ থেকে শুরু করে ${shortQ} পর্যন্ত, answer-এ স্পষ্ট সংক্ষিপ্ত উত্তর)।`
          );
        }
        if (sec === 'diagram' && diagramQ > 0) {
          parts.push(
            `চিত্রভিত্তিক বিভাগ: ঠিক ${diagramQ}টি চিত্রভিত্তিক প্রশ্ন (type: "diagram", marks: 5, sectionNumber: ১ থেকে শুরু করে ${diagramQ} পর্যন্ত)। বিষয়ের সাথে মানানসই একটি diagramTemplate বেছে নিন (right_triangle, circle_chord, electric_circuit, rectangle_diagonal, bar_chart, ray_diagram, plant_cell, equilateral_triangle, coordinate_graph), একটি স্পষ্ট diagramCaption (যেমন: "চিত্র-১: ..."), ২টি subQuestions (ক. [১/২], খ. [৩/৪]) ও answer দিন।`
          );
        }
        if (sec === 'mcq' && totalMcq > 0) {
          const mcqDetails: string[] = [];
          if (simpleMcq > 0) {
            mcqDetails.push(
              `${simpleMcq}টি সাধারণ MCQ (mcqSubType: "simple", marks: 1, ৪টি options ক/খ/গ/ঘ ছাড়া শুধু উত্তর)`
            );
          }
          if (multiMcq > 0) {
            mcqDetails.push(
              `${multiMcq}টি বহুপদী সমাপ্তিসূচক MCQ (mcqSubType: "multi", marks: 1; নতুন লাইনে i. ..., ii. ..., iii. ... ও শেষ লাইনে "নিচের কোনটি সঠিক?"; options: ["i ও ii", "ii ও iii", "i ও iii", "i, ii ও iii"])`
            );
          }
          if (contextMcq > 0) {
            mcqDetails.push(
              `${contextMcq}টি অভিন্ন তথ্যভিত্তিক MCQ (mcqSubType: "context", marks: 1; ২টি করে groupId যেমন "ctx-1" দিন, প্রথমটির stem-এ "নিচের উদ্দীপকটি পড়ে X ও Y নং প্রশ্নের উত্তর দাও:\\n<উদ্দীপক>" যেখানে X ও Y হবে MCQ বিভাগের নিজস্ব sectionNumber!)`
            );
          }
          parts.push(
            `বহুনির্বাচনী বিভাগ (sectionNumber আলাদাভাবে ১ থেকে ${totalMcq} পর্যন্ত শুরু হবে): ${mcqDetails.join('; ')}।`
          );
        }
      }
      typeInstruction = `অত্যন্ত গুরুত্বপূর্ণ: প্রতিটি বিভাগের প্রশ্নের sectionNumber আলাদাভাবে ১ থেকে শুরু করতে হবে (যেমন সৃজনশীল ১,২... তারপর MCQ আবার ১,২,৩...)। ক্রম অনুসারে তৈরি করুন:\n- ${parts.join('\n- ')}\nপ্রতিটি MCQ-এর answer-এ অবশ্যই সঠিক option-টির হুবহু টেক্সট থাকবে।`;
    } else {
      const count = Math.min(Math.max(Number(body.questionCount) || 10, 3), 40);
      typeInstruction =
        paperType === 'mcq'
          ? `ঠিক ${count}টি বহুনির্বাচনী প্রশ্ন (type: "mcq", mcqSubType: "simple") তৈরি করুন। প্রতিটি প্রশ্নে ৪টি options (ক, খ, গ, ঘ ছাড়াই) থাকবে এবং answer-এ সঠিক option-টির হুবহু টেক্সট থাকবে। প্রতিটি প্রশ্নের নম্বর 1।`
          : paperType === 'short'
          ? `ঠিক ${count}টি সংক্ষিপ্ত প্রশ্ন (type: "short") তৈরি করুন। প্রতিটি প্রশ্নের নম্বর 2 এবং answer-এ স্পষ্ট সংক্ষিপ্ত উত্তর দিন।`
          : paperType === 'creative'
          ? `ঠিক ${Math.min(count, 8)}টি সৃজনশীল প্রশ্ন (type: "creative") তৈরি করুন। প্রতিটি প্রশ্নে বাস্তবভিত্তিক উদ্দীপক (stem), ৪টি subQuestions, মোট নম্বর 10 এবং answer দিন।`
          : `একটি মিশ্র প্রশ্নপত্র তৈরি করুন যেখানে প্রতিটি বিভাগের sectionNumber আলাদাভাবে ১ থেকে শুরু হবে: ২টি সৃজনশীল প্রশ্ন (creative, 10), ৫টি সংক্ষিপ্ত প্রশ্ন (short, 2), ১টি চিত্রভিত্তিক প্রশ্ন (diagram, 5) এবং ১৫টি MCQ (mcq, 1)।`;
    }

    const prompt = `বাংলাদেশের জাতীয় শিক্ষাক্রম ও পাঠ্যপুস্তক বোর্ড (NCTB) এবং "${boardName}"-এর বিগত বোর্ড পরীক্ষার প্রশ্নপত্রের আদলে সম্পূর্ণ শুদ্ধ বাংলা ভাষায় একটি মানসম্মত, ছাপার উপযোগী (A4 পেপারে সুসজ্জিত) পরীক্ষার প্রশ্নপত্র তৈরি করুন।

বোর্ড মান: ${boardName}
${examName ? `পরীক্ষার নাম: ${examName}` : ''}
${examYear ? `সাল: ${examYear}` : ''}
শ্রেণি: ${classLevel}
বিষয়: ${subject}${subjectCode ? ` (কোড: ${subjectCode})` : ''}
অধ্যায় / টপিক: ${topic}
কাঠিন্যের মাত্রা: ${difficulty}
${institutionHeader ? `প্রতিষ্ঠানের নাম: ${institutionHeader}` : ''}
নির্দেশনা: ${typeInstruction}

শর্তাবলী:
- প্রশ্নপত্রের ভাষা হবে বোর্ড পরীক্ষার মতো প্রাঞ্জল, সংক্ষিপ্ত ও নির্ভুল, যাতে ৫০ মার্কের একটি প্রশ্নপত্র একটি A4 কাগজের দুই পৃষ্ঠায় (সামনে-পেছনে) সুন্দরভাবে সংকুলান হয়।
- গণিত/বিজ্ঞানের ক্ষেত্রে পরিষ্কার ইউনিকোড চিহ্ন ব্যবহার করুন (যেমন: x², H₂O, θ, √, ±, °, →, ⊥, Δ, ∠)।
- answer এবং explanation অবশ্যই স্পষ্ট ও সংক্ষিপ্ত বাংলায় দিন।
- সব লেখা বাংলায় রাখুন (শুধু ইংরেজি বিষয়ের ক্ষেত্রে প্রয়োজনীয় ইংরেজি বাক্য ব্যবহার করুন)।`;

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

    const totalMarks = normalizedQuestions.reduce(
      (acc: number, q: { marks?: unknown }) => acc + (Number(q.marks) || 1),
      0
    );

    return res.json({
      ...parsed,
      questions: normalizedQuestions,
      classLevel,
      subject,
      subjectCode,
      topic,
      paperType: computedPaperType,
      difficulty,
      institutionHeader,
      boardName,
      examName: examName || parsed.title,
      examYear,
      sectionOrder,
      includeAnswerKey,
      duration: String(
        body.duration ||
          (totalMarks >= 50
            ? '১ ঘণ্টা ৩০ মিনিট'
            : computedPaperType === 'creative'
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

async function startServer() {
  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('manifest.webmanifest') || filePath.endsWith('manifest.json')) {
            res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
          } else if (filePath.endsWith('sw.js')) {
            res.setHeader('Cache-Control', 'no-cache');
            res.setHeader('Service-Worker-Allowed', '/');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const enableHmr = process.env.ENABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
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
  });
}

startServer();
