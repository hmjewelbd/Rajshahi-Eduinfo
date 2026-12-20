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

app.use(express.json({ limit: '1mb' }));

// Allow cross-origin API requests from Capacitor Android APK and GitHub Pages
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
  includeAnswerKey?: boolean;
  difficulty?: string;
  institutionHeader?: string;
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
          type: {
            type: 'string',
            enum: ['mcq', 'short', 'creative'],
          },
          mcqSubType: {
            type: 'string',
            enum: ['simple', 'multi', 'context'],
          },
          groupId: { type: 'string' },
          marks: { type: 'integer' },
          question: { type: 'string' },
          stem: { type: 'string' },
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

app.post('/api/generate-questions', async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return res.status(500).json({
        error: 'সার্ভারে GEMINI_API_KEY সেট করা নেই। অনুগ্রহ করে Settings > Secrets থেকে API Key যুক্ত করুন।',
      });
    }

    const body = (req.body ?? {}) as GenerateQuestionRequest;
    const classLevel = String(body.classLevel || '৯ম-১০ম (SSC)').slice(0, 80);
    const subject = String(body.subject || 'গণিত').slice(0, 100);
    const subjectCode = String(body.subjectCode || '').slice(0, 20);
    const topic = String(body.topic || 'সম্পূর্ণ সিলেবাস').slice(0, 160);
    const paperType = String(body.paperType || 'mcq').slice(0, 40);
    const difficulty = String(body.difficulty || 'মাঝারি').slice(0, 40);
    const institutionHeader = String(body.institutionHeader || '').slice(0, 160);
    const includeAnswerKey = body.includeAnswerKey !== false;

    const hasGranular =
      body.simpleMcqCount !== undefined ||
      body.multiMcqCount !== undefined ||
      body.contextMcqCount !== undefined ||
      body.shortCount !== undefined ||
      body.cqCount !== undefined;

    let typeInstruction = '';
    let computedPaperType = paperType;

    if (hasGranular) {
      const simpleMcq = Math.max(0, Math.min(Number(body.simpleMcqCount) || 0, 35));
      const multiMcq = Math.max(0, Math.min(Number(body.multiMcqCount) || 0, 15));
      const contextMcq = Math.max(0, Math.min(Number(body.contextMcqCount) || 0, 12));
      const shortQ = Math.max(0, Math.min(Number(body.shortCount) || 0, 20));
      const cqQ = Math.max(0, Math.min(Number(body.cqCount) || 0, 8));
      const totalMcq = simpleMcq + multiMcq + contextMcq;

      if (totalMcq + shortQ + cqQ === 0) {
        return res.status(400).json({ error: 'কমপক্ষে ১টি প্রশ্ন সংখ্যা নির্ধারণ করুন।' });
      }
      if (totalMcq + shortQ + cqQ > 55) {
        return res.status(400).json({ error: 'একটি প্রশ্নপত্রে সর্বোচ্চ ৫৫টি প্রশ্ন তৈরি করা যায়।' });
      }

      const activeKinds = [totalMcq > 0, shortQ > 0, cqQ > 0].filter(Boolean).length;
      computedPaperType =
        activeKinds > 1 ? 'mixed' : cqQ > 0 ? 'creative' : shortQ > 0 ? 'short' : 'mcq';

      const parts: string[] = [];
      if (simpleMcq > 0) {
        parts.push(
          `ঠিক ${simpleMcq}টি সাধারণ বহুনির্বাচনী প্রশ্ন (type: "mcq", mcqSubType: "simple", marks: 1, ৪টি options যা ক/খ/গ/ঘ ছাড়া শুধু উত্তর লেখা হবে)`
        );
      }
      if (multiMcq > 0) {
        parts.push(
          `ঠিক ${multiMcq}টি বহুপদী সমাপ্তিসূচক বহুনির্বাচনী প্রশ্ন (type: "mcq", mcqSubType: "multi", marks: 1)। প্রশ্নটি ঠিক বোর্ড পরীক্ষার মতো নতুন লাইনে সাজিয়ে দিন: প্রথম লাইনে মূল বাক্য, তারপর আলাদা লাইনে i. ..., ii. ..., iii. ... এবং শেষ লাইনে "নিচের কোনটি সঠিক?"। options-এ থাকবে ["i ও ii", "ii ও iii", "i ও iii", "i, ii ও iii"] ধরনের ৪টি বিকল্প।`
        );
      }
      if (contextMcq > 0) {
        parts.push(
          `ঠিক ${contextMcq}টি অভিন্ন তথ্যভিত্তিক বহুনির্বাচনী প্রশ্ন (type: "mcq", mcqSubType: "context", marks: 1)। এগুলো ২টি করে (বা শেষটি ১/৩টি করে) একই উদ্দীপকের সাথে যুক্ত করুন: প্রতিটি গ্রুপে একটি ইউনিক groupId (যেমন "ctx-1", "ctx-2") দিন এবং গ্রুপের কেবল প্রথম প্রশ্নের stem ফিল্ডে লিখুন "নিচের উদ্দীপকটি পড়ে X ও Y নং প্রশ্নের উত্তর দাও:\\n<বাস্তবভিত্তিক উদ্দীপক>"। পরের প্রশ্নগুলোর stem খালি রাখুন।`
        );
      }
      if (shortQ > 0) {
        parts.push(
          `ঠিক ${shortQ}টি সংক্ষিপ্ত প্রশ্ন (type: "short", marks: 2, answer-এ স্পষ্ট সংক্ষিপ্ত উত্তর)`
        );
      }
      if (cqQ > 0) {
        parts.push(
          `ঠিক ${cqQ}টি সৃজনশীল প্রশ্ন (type: "creative", marks: 10)। প্রতিটি প্রশ্নে একটি বাস্তবভিত্তিক উদ্দীপক (stem), ৪টি subQuestions (ক. জ্ঞানমূলক (১), খ. অনুধাবনমূলক (২), গ. প্রয়োগমূলক (৩), ঘ. উচ্চতর দক্ষতামূলক (৪)) এবং answer-এ মূল উত্তর সংকেত দিন।`
        );
      }
      typeInstruction = `প্রশ্নগুলো ধারাবাহিকভাবে ১, ২, ৩... ক্রমিক নম্বর দিয়ে ঠিক নিচের বিন্যাসে তৈরি করুন:\n- ${parts.join('\n- ')}\nপ্রতিটি MCQ-এর answer-এ অবশ্যই সঠিক option-টির হুবহু টেক্সট থাকবে।`;
    } else {
      const count = Math.min(Math.max(Number(body.questionCount) || 10, 3), 40);
      typeInstruction =
        paperType === 'mcq'
          ? `ঠিক ${count}টি বহুনির্বাচনী প্রশ্ন (type: "mcq", mcqSubType: "simple") তৈরি করুন। প্রতিটি প্রশ্নে অবশ্যই ৪টি options (ক, খ, গ, ঘ ছাড়াই শুধু উত্তর লেখা) থাকবে এবং answer-এ সঠিক option-টির হুবহু টেক্সট থাকবে। প্রতিটি প্রশ্নের নম্বর 1।`
          : paperType === 'short'
          ? `ঠিক ${count}টি সংক্ষিপ্ত প্রশ্ন (type: "short") তৈরি করুন। প্রতিটি প্রশ্নের নম্বর 2 এবং answer-এ স্পষ্ট সংক্ষিপ্ত উত্তর দিন।`
          : paperType === 'creative'
          ? `ঠিক ${Math.min(count, 8)}টি সৃজনশীল প্রশ্ন (type: "creative") তৈরি করুন। প্রতিটি প্রশ্নে বাংলাদেশের শিক্ষাবোর্ডের নিয়ম অনুযায়ী একটি বাস্তবভিত্তিক উদ্দীপক (stem), ৪টি উপ-প্রশ্ন subQuestions (ক. জ্ঞানমূলক, খ. অনুধাবনমূলক, গ. প্রয়োগমূলক, ঘ. উচ্চতর দক্ষতামূলক), মোট নম্বর 10, এবং answer-এ মূল উত্তর সংকেত দিন।`
          : `একটি মিশ্র প্রশ্নপত্র তৈরি করুন যেখানে ${Math.max(3, Math.floor(count * 0.6))}টি MCQ (type: "mcq", ৪টি options সহ, নম্বর 1), ${Math.max(2, Math.floor(count * 0.3))}টি সংক্ষিপ্ত প্রশ্ন (type: "short", নম্বর 2) এবং ১টি সৃজনশীল প্রশ্ন (type: "creative", stem ও ৪টি subQuestions সহ, নম্বর 10) থাকবে।`;
    }

    const prompt = `বাংলাদেশের জাতীয় শিক্ষাক্রম ও পাঠ্যপুস্তক বোর্ড (NCTB) এবং রাজশাহী শিক্ষাবোর্ডের মান অনুসারে সম্পূর্ণ শুদ্ধ বাংলা ভাষায় একটি মানসম্মত, ছাপার উপযোগী পরীক্ষার প্রশ্নপত্র তৈরি করুন।

শ্রেণি: ${classLevel}
বিষয়: ${subject}${subjectCode ? ` (কোড: ${subjectCode})` : ''}
অধ্যায় / টপিক: ${topic}
কাঠিন্যের মাত্রা: ${difficulty}
${institutionHeader ? `প্রতিষ্ঠানের নাম: ${institutionHeader}` : ''}
নির্দেশনা: ${typeInstruction}

শর্তাবলী:
- প্রতিটি প্রশ্ন নির্ভুল, পাঠ্যবই-সম্মত এবং বোর্ড পরীক্ষার আদলে সংক্ষিপ্ত ও সুস্পষ্ট হতে হবে।
- গণিত/বিজ্ঞানের ক্ষেত্রে পরিষ্কার ইউনিকোড চিহ্ন ব্যবহার করুন (যেমন: x², H₂O, θ, √, ±, °, →)।
- answer এবং explanation অবশ্যই স্পষ্ট ও সংক্ষিপ্ত বাংলায় দিন।
- সব লেখা বাংলায় রাখুন (শুধু ইংরেজি বিষয়ের ক্ষেত্রে প্রয়োজনীয় ইংরেজি বাক্য ব্যবহার করুন)।`;

    let interaction;
    try {
      // Ultra-fast free-tier generation using gemini-helium with minimal thinking latency
      interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        system_instruction:
          'আপনি বাংলাদেশের একজন অভিজ্ঞ প্রধান শিক্ষক ও বোর্ড প্রশ্নপত্র প্রণেতা। দ্রুত, নির্ভুল, পরিষ্কার ও প্রিন্ট-উপযোগী JSON প্রশ্নপত্র তৈরি করুন।',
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
      // Fallback to ultra-fast free-tier flash-lite model if primary hits rate limit or transient delay
      interaction = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: prompt,
        system_instruction:
          'আপনি বাংলাদেশের একজন অভিজ্ঞ প্রধান শিক্ষক ও বোর্ড প্রশ্নপত্র প্রণেতা। দ্রুত, নির্ভুল, পরিষ্কার ও প্রিন্ট-উপযোগী JSON প্রশ্নপত্র তৈরি করুন।',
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
    const totalMarks = Array.isArray(parsed.questions)
      ? parsed.questions.reduce((acc: number, q: { marks?: number }) => acc + (Number(q.marks) || 1), 0)
      : Number(body.totalMarks) || 10;

    return res.json({
      ...parsed,
      classLevel,
      subject,
      subjectCode,
      topic,
      paperType: computedPaperType,
      difficulty,
      institutionHeader,
      includeAnswerKey,
      duration: String(
        body.duration ||
          (computedPaperType === 'creative'
            ? '২ ঘণ্টা ৩০ মিনিট'
            : computedPaperType === 'mixed'
            ? '১ ঘণ্টা ৩০ মিনিট'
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
