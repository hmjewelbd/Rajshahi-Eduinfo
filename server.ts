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

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

interface GenerateQuestionRequest {
  classLevel?: string;
  subject?: string;
  topic?: string;
  paperType?: string;
  questionCount?: number;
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
    const topic = String(body.topic || 'সম্পূর্ণ সিলেবাস').slice(0, 160);
    const paperType = String(body.paperType || 'mcq').slice(0, 40);
    const difficulty = String(body.difficulty || 'মাঝারি').slice(0, 40);
    const count = Math.min(Math.max(Number(body.questionCount) || 10, 3), 25);
    const institutionHeader = String(body.institutionHeader || '').slice(0, 160);

    const typeInstruction =
      paperType === 'mcq'
        ? `ঠিক ${count}টি বহুনির্বাচনী প্রশ্ন (type: "mcq") তৈরি করুন। প্রতিটি প্রশ্নে অবশ্যই ৪টি options (ক, খ, গ, ঘ ছাড়াই শুধু উত্তর লেখা) থাকবে এবং answer-এ সঠিক option-টির হুবহু টেক্সট থাকবে। প্রতিটি প্রশ্নের নম্বর 1।`
        : paperType === 'short'
        ? `ঠিক ${count}টি সংক্ষিপ্ত প্রশ্ন (type: "short") তৈরি করুন। প্রতিটি প্রশ্নের নম্বর 2 এবং answer-এ স্পষ্ট সংক্ষিপ্ত উত্তর দিন।`
        : paperType === 'creative'
        ? `ঠিক ${Math.min(count, 6)}টি সৃজনশীল প্রশ্ন (type: "creative") তৈরি করুন। প্রতিটি প্রশ্নে বাংলাদেশের শিক্ষাবোর্ডের নিয়ম অনুযায়ী একটি বাস্তবভিত্তিক উদ্দীপক (stem), ৪টি উপ-প্রশ্ন subQuestions (ক. জ্ঞানমূলক, খ. অনুধাবনমূলক, গ. প্রয়োগমূলক, ঘ. উচ্চতর দক্ষতামূলক), মোট নম্বর 10, এবং answer-এ মূল উত্তর সংকেত দিন।`
        : `একটি মিশ্র প্রশ্নপত্র তৈরি করুন যেখানে ${Math.max(3, Math.floor(count * 0.6))}টি MCQ (type: "mcq", ৪টি options সহ, নম্বর 1), ${Math.max(2, Math.floor(count * 0.3))}টি সংক্ষিপ্ত প্রশ্ন (type: "short", নম্বর 2) এবং ১টি সৃজনশীল প্রশ্ন (type: "creative", stem ও ৪টি subQuestions সহ, নম্বর 10) থাকবে।`;

    const prompt = `বাংলাদেশের জাতীয় শিক্ষাক্রম ও পাঠ্যপুস্তক বোর্ড (NCTB) এবং রাজশাহী শিক্ষাবোর্ডের মান অনুসারে সম্পূর্ণ শুদ্ধ বাংলা ভাষায় একটি মানসম্মত পরীক্ষার প্রশ্নপত্র তৈরি করুন।

শ্রেণি: ${classLevel}
বিষয়: ${subject}
অধ্যায় / টপিক: ${topic}
কাঠিন্যের মাত্রা: ${difficulty}
${institutionHeader ? `প্রতিষ্ঠানের নাম: ${institutionHeader}` : ''}
নির্দেশনা: ${typeInstruction}

শর্তাবলী:
- প্রতিটি প্রশ্ন নির্ভুল, পাঠ্যবই-সম্মত এবং শিক্ষার্থীদের পরীক্ষার উপযোগী হতে হবে।
- গণিত/বিজ্ঞানের ক্ষেত্রে পরিষ্কার ইউনিকোড চিহ্ন ব্যবহার করুন।
- answer এবং explanation অবশ্যই স্পষ্ট ও সংক্ষিপ্ত বাংলায় দিন।
- সব লেখা বাংলায় রাখুন (শুধু ইংরেজি বিষয়ের ক্ষেত্রে প্রয়োজনীয় ইংরেজি বাক্য ব্যবহার করুন)।`;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      system_instruction:
        'আপনি বাংলাদেশের একজন অভিজ্ঞ প্রধান শিক্ষক ও প্রশ্নপত্র প্রণেতা। নির্ভুল, পরিষ্কার ও পরীক্ষা-উপযোগী JSON প্রশ্নপত্র তৈরি করুন।',
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: QUESTION_PAPER_SCHEMA,
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      return res.status(502).json({
        error: 'প্রশ্নপত্র তৈরি করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।',
      });
    }

    const parsed = JSON.parse(rawText);
    const totalMarks = Array.isArray(parsed.questions)
      ? parsed.questions.reduce((acc: number, q: { marks?: number }) => acc + (Number(q.marks) || 1), 0)
      : Number(body.totalMarks) || count;

    return res.json({
      ...parsed,
      classLevel,
      subject,
      topic,
      paperType,
      difficulty,
      institutionHeader,
      duration: String(body.duration || (paperType === 'creative' ? '২ ঘণ্টা ৩০ মিনিট' : paperType === 'mixed' ? '১ ঘণ্টা ৩০ মিনিট' : '৩০ মিনিট')),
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
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer();
