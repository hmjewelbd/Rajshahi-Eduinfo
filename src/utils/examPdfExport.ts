import {
  APP_BRAND_NAME,
  EXAM_DIFFICULTY_LABELS,
  EXAM_MEDIUM_LABELS,
  toBengaliDigits,
  type LiveExamConfig,
  type LiveExamPublicResult,
} from '../types';
import { saveBlobFile } from './fileExport';

interface PdfExamSummary {
  studentName: string;
  score: number;
  totalMarks: number;
  durationSec: number;
}

const A4_PX_W = 1240;
const A4_PX_H = 1754;
const PDF_PT_W = 595.28;
const PDF_PT_H = 841.89;

function truncateToWidth(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  const clean = String(text || '').trim();
  if (ctx.measureText(clean).width <= maxWidth) return clean;
  let cut = clean;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) {
    cut = cut.slice(0, -1);
  }
  return `${cut}…`;
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i++) {
    const next = `${current} ${words[i]}`;
    if (ctx.measureText(next).width <= maxWidth) {
      current = next;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] || '';
  const bin = atob(base64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function buildMultiPageJpegPdf(pages: Array<{ jpeg: Uint8Array; width: number; height: number }>): Uint8Array {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let byteLength = 0;

  const pushBytes = (bytes: Uint8Array) => {
    chunks.push(bytes);
    byteLength += bytes.length;
  };
  const pushStr = (s: string) => pushBytes(encoder.encode(s));

  pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');

  const pageCount = pages.length;
  const pageObjNums: number[] = [];
  for (let i = 0; i < pageCount; i++) {
    pageObjNums.push(3 + i * 3);
  }

  offsets[1] = byteLength;
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  offsets[2] = byteLength;
  pushStr(
    `2 0 obj\n<< /Type /Pages /Count ${pageCount} /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(' ')}] >>\nendobj\n`
  );

  for (let i = 0; i < pageCount; i++) {
    const p = pages[i];
    const pageObj = 3 + i * 3;
    const contentObj = 4 + i * 3;
    const imgObj = 5 + i * 3;

    offsets[pageObj] = byteLength;
    pushStr(
      `${pageObj} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PDF_PT_W.toFixed(2)} ${PDF_PT_H.toFixed(
        2
      )}] /Resources << /XObject << /Im0 ${imgObj} 0 R >> >> /Contents ${contentObj} 0 R >>\nendobj\n`
    );

    const streamCmd = `q\n${PDF_PT_W.toFixed(2)} 0 0 ${PDF_PT_H.toFixed(2)} 0 0 cm\n/Im0 Do\nQ\n`;
    const streamBytes = encoder.encode(streamCmd);
    offsets[contentObj] = byteLength;
    pushStr(`${contentObj} 0 obj\n<< /Length ${streamBytes.length} >>\nstream\n`);
    pushBytes(streamBytes);
    pushStr('endstream\nendobj\n');

    offsets[imgObj] = byteLength;
    pushStr(
      `${imgObj} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`
    );
    pushBytes(p.jpeg);
    pushStr('\nendstream\nendobj\n');
  }

  const totalObjs = 2 + pageCount * 3;
  const xrefOffset = byteLength;
  pushStr(`xref\n0 ${totalObjs + 1}\n`);
  pushStr('0000000000 65535 f \n');
  for (let objId = 1; objId <= totalObjs; objId++) {
    pushStr(`${String(offsets[objId]).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);

  const merged = new Uint8Array(byteLength);
  let pos = 0;
  for (const c of chunks) {
    merged.set(c, pos);
    pos += c.length;
  }
  return merged;
}

export async function downloadExamResultsPdf(params: {
  exam: LiveExamConfig;
  results: LiveExamPublicResult[];
  dateLabelBn: string;
  myReceipt?: PdfExamSummary | null;
}): Promise<'shared' | 'downloaded'> {
  const { exam, results, dateLabelBn, myReceipt } = params;

  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await (document as Document & { fonts: FontFaceSet }).fonts.ready;
    } catch {
      // ignore
    }
  }

  // Preload app transparent logo image for watermark
  const watermarkImg = new Image();
  watermarkImg.crossOrigin = 'anonymous';
  await new Promise<void>((resolve) => {
    watermarkImg.onload = () => resolve();
    watermarkImg.onerror = () => resolve();
    watermarkImg.src = '/logo-transparent.png';
  });

  const fontStack = '"Noto Sans Bengali", "Hind Siliguri", "SolaimanLipi", Arial, sans-serif';
  const diffLabel = EXAM_DIFFICULTY_LABELS[exam.difficulty || 'very_hard'] || 'খুব কঠিন';
  const mediumLabel = EXAM_MEDIUM_LABELS[exam.medium || 'bn'] || 'বাংলা মাধ্যম';
  const totalPagesEstimate = Math.max(1, Math.ceil(Math.max(results.length, 1) / 22));

  const pages: Array<{ jpeg: Uint8Array; width: number; height: number }> = [];

  const createCanvasPage = (pageNum: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; y: number } => {
    const canvas = document.createElement('canvas');
    canvas.width = A4_PX_W;
    canvas.height = A4_PX_H;
    const ctx = canvas.getContext('2d')!;

    // ZERO FILL COLORS: Clean white background
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, A4_PX_W, A4_PX_H);

    // Draw app transparent logo image watermark in center
    if (watermarkImg.complete && watermarkImg.naturalWidth > 0) {
      ctx.save();
      ctx.globalAlpha = 0.055;
      const wmSize = 580;
      ctx.drawImage(watermarkImg, (A4_PX_W - wmSize) / 2, (A4_PX_H - wmSize) / 2, wmSize, wmSize);
      ctx.restore();
    }

    // Outer professional border
    ctx.strokeStyle = '#0F766E';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(40, 40, A4_PX_W - 80, A4_PX_H - 80);

    // Top Header (Zero background fill, clean typography and bottom border line)
    ctx.fillStyle = '#0F766E';
    ctx.font = `700 20px ${fontStack}`;
    ctx.textBaseline = 'top';
    ctx.fillText(`${APP_BRAND_NAME} · অফিশিয়াল মেধা তালিকা ও ফলাফল রিপোর্ট`, 72, 64);

    ctx.fillStyle = '#0F172A';
    ctx.font = `800 32px ${fontStack}`;
    const titleLines = wrapLines(ctx, exam.title, A4_PX_W - 144).slice(0, 2);
    titleLines.forEach((line, idx) => {
      ctx.fillText(line, 72, 98 + idx * 40);
    });

    let headerBottomY = 150 + titleLines.length * 40;

    if (pageNum === 1) {
      ctx.fillStyle = '#334155';
      ctx.font = `600 17px ${fontStack}`;
      const metaText = `শ্রেণি: ${exam.classLevel}  |  বিষয়: ${exam.subject}  |  মাধ্যম: ${mediumLabel}  |  মান: ${diffLabel}  |  তারিখ: ${dateLabelBn}  |  মোট নম্বর: ${toBengaliDigits(
        exam.totalMarks
      )}`;
      ctx.fillText(truncateToWidth(ctx, metaText, A4_PX_W - 144), 72, headerBottomY);
      headerBottomY += 32;
    }

    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(72, headerBottomY);
    ctx.lineTo(A4_PX_W - 72, headerBottomY);
    ctx.stroke();

    let y = headerBottomY + 24;

    if (pageNum === 1 && myReceipt) {
      ctx.strokeStyle = '#0F766E';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(72, y, A4_PX_W - 144, 56);

      ctx.fillStyle = '#0F766E';
      ctx.font = `700 19px ${fontStack}`;
      ctx.fillText(
        truncateToWidth(
          ctx,
          `আপনার স্কোর (${myReceipt.studentName}): ${toBengaliDigits(myReceipt.score)} / ${toBengaliDigits(
            myReceipt.totalMarks
          )}  ·  ব্যয়িত সময়: ${toBengaliDigits(myReceipt.durationSec)} সেকেন্ড`,
          A4_PX_W - 160
        ),
        88,
        y + 16
      );
      y += 72;
    }

    // Table Header (Zero fill color, clean crisp border and bold text)
    ctx.strokeStyle = '#0F766E';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(72, y, A4_PX_W - 144, 46);

    ctx.fillStyle = '#0F172A';
    ctx.font = `700 18px ${fontStack}`;
    ctx.fillText('মেধাক্রম', 90, y + 13);
    ctx.fillText('শিক্ষার্থীর নাম', 220, y + 13);
    ctx.fillText('শ্রেণি', 660, y + 13);
    ctx.fillText('প্রাপ্ত নম্বর', 880, y + 13);
    ctx.fillText('সময়', 1040, y + 13);
    ctx.fillText('হার', 1140, y + 13);

    return { canvas, ctx, y: y + 46 };
  };

  let pageNum = 1;
  let pageState = createCanvasPage(pageNum);

  const finalizePage = () => {
    const { canvas, ctx } = pageState;
    ctx.fillStyle = '#64748B';
    ctx.font = `500 15px ${fontStack}`;
    ctx.fillText(
      `${APP_BRAND_NAME} · অফিশিয়াল রেজাল্ট শিট  |  পৃষ্ঠা ${toBengaliDigits(pageNum)} / ${toBengaliDigits(
        totalPagesEstimate
      )}`,
      72,
      A4_PX_H - 64
    );
    const jpeg = dataUrlToUint8Array(canvas.toDataURL('image/jpeg', 0.94));
    pages.push({ jpeg, width: A4_PX_W, height: A4_PX_H });
  };

  if (results.length === 0) {
    const { ctx, y } = pageState;
    ctx.fillStyle = '#475569';
    ctx.font = `600 20px ${fontStack}`;
    ctx.fillText('এখনো কোনো শিক্ষার্থীর ফলাফল প্রকাশিত হয়নি।', 90, y + 36);
    finalizePage();
  } else {
    results.forEach((row, idx) => {
      if (pageState.y + 48 > A4_PX_H - 90) {
        finalizePage();
        pageNum += 1;
        pageState = createCanvasPage(pageNum);
      }
      const { ctx, y } = pageState;
      const rowH = 46;
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1;
      ctx.strokeRect(72, y, A4_PX_W - 144, rowH);

      const rankText =
        idx === 0 ? '১ম স্থান' : idx === 1 ? '২য় স্থান' : idx === 2 ? '৩য় স্থান' : `${toBengaliDigits(idx + 1)}`;
      const pct = Math.round((row.score / Math.max(1, row.totalMarks)) * 100);

      ctx.fillStyle = idx < 3 ? '#0F766E' : '#0F172A';
      ctx.font = `700 17px ${fontStack}`;
      ctx.fillText(rankText, 90, y + 13);

      ctx.fillStyle = '#0F172A';
      ctx.font = `${idx < 3 ? '700' : '600'} 17px ${fontStack}`;
      ctx.fillText(truncateToWidth(ctx, row.studentName, 400), 220, y + 13);

      ctx.fillStyle = '#334155';
      ctx.font = `500 16px ${fontStack}`;
      ctx.fillText(truncateToWidth(ctx, row.studentClass, 180), 660, y + 13);

      ctx.fillStyle = '#0F766E';
      ctx.font = `800 17px ${fontStack}`;
      ctx.fillText(`${toBengaliDigits(row.score)} / ${toBengaliDigits(row.totalMarks)}`, 880, y + 13);

      ctx.fillStyle = '#475569';
      ctx.font = `500 16px ${fontStack}`;
      ctx.fillText(`${toBengaliDigits(row.durationSec)} সে.`, 1040, y + 13);
      ctx.fillText(`${toBengaliDigits(pct)}%`, 1140, y + 13);

      pageState.y += rowH;
    });
    finalizePage();
  }

  const pdfBytes = buildMultiPageJpegPdf(pages);
  const safeArrayBuffer = new ArrayBuffer(pdfBytes.byteLength);
  new Uint8Array(safeArrayBuffer).set(pdfBytes);
  const blob = new Blob([safeArrayBuffer], { type: 'application/pdf' });
  const dateSlug = (exam.examDate || 'exam').replace(/[^a-zA-Z0-9_-]/g, '');
  return saveBlobFile(blob, `exam-result-${dateSlug}.pdf`, `${exam.title} ফলাফল (PDF)`);
}
