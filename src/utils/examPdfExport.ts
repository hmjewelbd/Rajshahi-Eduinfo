import {
  APP_BRAND_NAME,
  EXAM_DIFFICULTY_LABELS,
  EXAM_MEDIUM_LABELS,
  normalizeExamTitle,
  toBengaliDigits,
  type LiveExamConfig,
  type LiveExamPublicResult,
} from '../types';
import { isNativeCapacitor, saveBlobFile } from './fileExport';

export interface PdfExamSummary {
  studentName: string;
  score: number;
  totalMarks: number;
  durationSec: number;
}

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function rankLabelBn(index: number): string {
  if (index === 0) return '১ম';
  if (index === 1) return '২য়';
  if (index === 2) return '৩য়';
  return `${toBengaliDigits(index + 1)}`;
}

async function resolveLogoUrl(): Promise<string> {
  if (typeof window === 'undefined') return '/logo-transparent.png';
  const absoluteUrl = `${window.location.origin}/logo-transparent.png`;
  try {
    const resp = await fetch(absoluteUrl, { cache: 'force-cache' });
    if (!resp.ok) return absoluteUrl;
    const blob = await resp.blob();
    return await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () =>
        resolve(typeof reader.result === 'string' ? reader.result : absoluteUrl);
      reader.onerror = () => resolve(absoluteUrl);
      reader.readAsDataURL(blob);
    });
  } catch {
    return absoluteUrl;
  }
}

export function buildPrintableExamResultHtml(params: {
  exam: LiveExamConfig;
  results: LiveExamPublicResult[];
  dateLabelBn: string;
  logoSrc?: string;
  myReceipt?: PdfExamSummary | null;
}): string {
  const { exam, results, dateLabelBn, logoSrc = '/logo-transparent.png', myReceipt } = params;
  const diffLabel = EXAM_DIFFICULTY_LABELS[exam.difficulty || 'very_hard'] || 'খুব কঠিন';
  const mediumLabel = EXAM_MEDIUM_LABELS[exam.medium || 'bn'] || 'বাংলা মাধ্যম';
  const totalParticipants = results.length;
  const avgScore =
    totalParticipants > 0
      ? results.reduce((sum, r) => sum + (Number(r.score) || 0), 0) / totalParticipants
      : 0;
  const topScore =
    totalParticipants > 0 ? Math.max(...results.map((r) => Number(r.score) || 0)) : 0;

  const normalizedTitle = normalizeExamTitle(exam.title);
  const docTitle = `${normalizedTitle} - ${exam.examDate || 'result'} - ফলাফল`;

  const rowsHtml =
    results.length === 0
      ? `<tr><td colspan="6" class="empty-cell">এখনো কোনো শিক্ষার্থীর ফলাফল প্রকাশিত হয়নি।</td></tr>`
      : results
          .map((row, idx) => {
            const pct = Math.round((row.score / Math.max(1, row.totalMarks)) * 100);
            const medalPrefix = idx === 0 ? '১ম' : idx === 1 ? '২য়' : idx === 2 ? '৩য়' : rankLabelBn(idx);
            const rowClass = idx < 3 ? 'top-rank' : '';
            return `<tr class="${rowClass}">
              <td class="col-rank">${medalPrefix}</td>
              <td class="col-name">${escapeHtml(row.studentName)}</td>
              <td class="col-class">${escapeHtml(row.studentClass)}</td>
              <td class="col-score">${toBengaliDigits(row.score)} / ${toBengaliDigits(row.totalMarks)}</td>
              <td class="col-time">${toBengaliDigits(row.durationSec)} সে.</td>
              <td class="col-pct">${toBengaliDigits(pct)}%</td>
            </tr>`;
          })
          .join('');

  const myReceiptHtml = myReceipt
    ? `<div class="receipt-box">
        <span><strong>আপনার স্কোর (${escapeHtml(myReceipt.studentName)}):</strong> ${toBengaliDigits(myReceipt.score)} / ${toBengaliDigits(myReceipt.totalMarks)}</span>
        <span>ব্যয়িত সময়: ${toBengaliDigits(myReceipt.durationSec)} সেকেন্ড</span>
      </div>`
    : '';

  const statsHtml =
    totalParticipants > 0
      ? `<div class="stats-row">
          <span>মোট পরীক্ষার্থী: <strong>${toBengaliDigits(totalParticipants)} জন</strong></span>
          <span>·</span>
          <span>সর্বোচ্চ নম্বর: <strong>${toBengaliDigits(topScore)} / ${toBengaliDigits(exam.totalMarks)}</strong></span>
          <span>·</span>
          <span>গড় নম্বর: <strong>${toBengaliDigits(avgScore.toFixed(1))}</strong></span>
        </div>`
      : '';

  return `<!DOCTYPE html>
<html lang="bn">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(docTitle)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@500;600;700&family=Noto+Sans+Bengali:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>
    @page {
      size: A4 portrait;
      margin: 1in;
    }

    * {
      box-sizing: border-box;
      background: transparent !important;
      background-color: transparent !important;
      box-shadow: none !important;
    }

    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff !important;
      background-color: #ffffff !important;
      color: #0f172a;
      font-family: "Noto Sans Bengali", "Hind Siliguri", "SolaimanLipi", Arial, sans-serif;
      font-size: 11pt;
      line-height: 1.45;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }

    .watermark {
      position: fixed;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      width: 340px;
      height: auto;
      opacity: 0.08;
      pointer-events: none;
      z-index: 0;
    }

    .page-content {
      position: relative;
      z-index: 1;
      width: 100%;
    }

    /* Center-aligned official header matching reference layout, ZERO fill colors */
    .report-header {
      text-align: center;
      padding-bottom: 14pt;
      margin-bottom: 16pt;
      border-bottom: 1pt solid #cbd5e1;
    }

    .brand-kicker {
      margin: 0 0 4pt 0;
      font-size: 10pt;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: #0f766e;
    }

    .exam-title {
      margin: 0 0 6pt 0;
      font-family: "Hind Siliguri", "Noto Sans Bengali", sans-serif;
      font-size: 19pt;
      font-weight: 700;
      line-height: 1.25;
      color: #0f172a;
    }

    .exam-meta {
      margin: 0;
      font-size: 9.5pt;
      font-weight: 500;
      color: #334155;
    }

    .stats-row {
      text-align: center;
      margin: 8pt 0 0 0;
      font-size: 9pt;
      color: #475569;
    }

    .stats-row span {
      margin: 0 4pt;
    }

    .receipt-box {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 8pt;
      border: 1pt solid #0f766e;
      border-radius: 4pt;
      padding: 8pt 12pt;
      margin-bottom: 14pt;
      font-size: 10pt;
      color: #0f172a;
    }

    table.merit-table {
      width: 100%;
      border-collapse: collapse;
      border-top: 1.2pt solid #0f172a;
      border-bottom: 1.2pt solid #0f172a;
      font-size: 10pt;
    }

    table.merit-table thead {
      display: table-header-group;
    }

    table.merit-table tr {
      break-inside: avoid;
      page-break-inside: avoid;
    }

    table.merit-table th {
      text-align: left;
      padding: 8pt 7pt;
      font-weight: 700;
      color: #0f172a;
      border-bottom: 1pt solid #64748b;
      white-space: nowrap;
    }

    table.merit-table td {
      padding: 7.5pt 7pt;
      border-bottom: 0.6pt solid #cbd5e1;
      color: #0f172a;
      vertical-align: middle;
    }

    table.merit-table tbody tr:last-child td {
      border-bottom: none;
    }

    table.merit-table tr.top-rank td {
      font-weight: 700;
    }

    .col-rank { width: 13%; white-space: nowrap; }
    .col-name { width: 34%; }
    .col-class { width: 19%; }
    .col-score { width: 14%; text-align: right !important; color: #0f766e !important; font-weight: 700; white-space: nowrap; }
    .col-time { width: 11%; text-align: right !important; color: #475569 !important; white-space: nowrap; }
    .col-pct { width: 9%; text-align: right !important; color: #475569 !important; white-space: nowrap; }

    .empty-cell {
      text-align: center;
      padding: 24pt 10pt;
      color: #475569;
    }

    .report-footer {
      margin-top: 18pt;
      padding-top: 10pt;
      border-top: 0.6pt solid #cbd5e1;
      text-align: center;
      font-size: 8.5pt;
      color: #64748b;
    }

    /* Screen preview padding when opened directly as downloaded HTML */
    @media screen {
      html, body {
        padding: 18px;
      }
      .page-content {
        max-width: 210mm;
        margin: 0 auto;
        padding: 1in;
        border: 1px solid #e2e8f0;
      }
      .print-toolbar {
        max-width: 210mm;
        margin: 0 auto 14px;
        display: flex;
        justify-content: flex-end;
        gap: 8px;
      }
      .print-btn {
        border: 1px solid #0f766e;
        color: #0f766e;
        padding: 7px 14px;
        border-radius: 8px;
        font-family: inherit;
        font-size: 13px;
        font-weight: 700;
        cursor: pointer;
      }
    }

    @media print {
      .print-toolbar {
        display: none !important;
      }
      .page-content {
        padding: 0;
        border: none;
        max-width: none;
      }
    }
  </style>
</head>
<body>
  <div class="print-toolbar">
    <button type="button" class="print-btn" onclick="window.print()">A4 PDF সেভ / প্রিন্ট করুন</button>
  </div>

  <img class="watermark" src="${escapeHtml(logoSrc)}" alt="" aria-hidden="true" />

  <div class="page-content">
    <header class="report-header">
      <p class="brand-kicker">${escapeHtml(APP_BRAND_NAME)} · চূড়ান্ত ফলাফল ও মেধা তালিকা</p>
      <h1 class="exam-title">${escapeHtml(normalizedTitle)}</h1>
      <p class="exam-meta">
        শ্রেণি: ${escapeHtml(exam.classLevel)} · বিষয়: ${escapeHtml(exam.subject)} · মাধ্যম: ${escapeHtml(mediumLabel)} · মান: ${escapeHtml(diffLabel)} · তারিখ: ${escapeHtml(dateLabelBn)} · মোট মার্ক: ${toBengaliDigits(exam.totalMarks)}
      </p>
      ${statsHtml}
    </header>

    ${myReceiptHtml}

    <table class="merit-table">
      <thead>
        <tr>
          <th class="col-rank">মেধাক্রম</th>
          <th class="col-name">শিক্ষার্থীর নাম</th>
          <th class="col-class">শ্রেণি</th>
          <th class="col-score">নম্বর</th>
          <th class="col-time">সময়</th>
          <th class="col-pct">হার</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>

    <footer class="report-footer">
      ${escapeHtml(APP_BRAND_NAME)} · অফিশিয়াল টেক্সট-বেইজড মেধা তালিকা · সময়সীমা: ${toBengaliDigits(Math.round((exam.durationSec || 300) / 60))} মিনিট
    </footer>
  </div>
</body>
</html>`;
}

/**
 * Generates a TRUE text-based (selectable/searchable Bengali) A4 PDF with 1-inch margins,
 * zero background fill colors, center-aligned header, and centered transparent logo watermark
 * using an isolated HTML -> PDF print iframe (zero window.open).
 * On native Android WebView (Capacitor), falls back to saving the printable A4 HTML file directly.
 */
export async function downloadExamResultsPdf(params: {
  exam: LiveExamConfig;
  results: LiveExamPublicResult[];
  dateLabelBn: string;
  myReceipt?: PdfExamSummary | null;
}): Promise<'printed' | 'downloaded' | 'shared'> {
  const normalizedExam: LiveExamConfig = {
    ...params.exam,
    title: normalizeExamTitle(params.exam.title),
  };
  const { results, dateLabelBn, myReceipt } = params;
  const exam = normalizedExam;
  const logoSrc = await resolveLogoUrl();
  const html = buildPrintableExamResultHtml({
    exam,
    results,
    dateLabelBn,
    logoSrc,
    myReceipt,
  });

  if (isNativeCapacitor()) {
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const dateSlug = (exam.examDate || 'exam').replace(/[^a-zA-Z0-9_-]/g, '');
    const idSlug = (exam.id || 'result').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24);
    return saveBlobFile(blob, `result-A4-${dateSlug}-${idSlug}.html`, `${exam.title} ফলাফল (A4 PDF প্রিন্ট)`);
  }

  return await new Promise<'printed' | 'downloaded'>((resolve) => {
    const existing = document.getElementById('reh-exam-pdf-print-frame');
    if (existing) existing.remove();

    const iframe = document.createElement('iframe');
    iframe.id = 'reh-exam-pdf-print-frame';
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.visibility = 'hidden';
    document.body.appendChild(iframe);

    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc || !iframe.contentWindow) {
      iframe.remove();
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const dateSlug = (exam.examDate || 'exam').replace(/[^a-zA-Z0-9_-]/g, '');
      void saveBlobFile(blob, `result-A4-${dateSlug}.html`, `${exam.title} ফলাফল`);
      resolve('downloaded');
      return;
    }

    doc.open();
    doc.write(html);
    doc.close();

    const triggerPrint = async () => {
      try {
        if (doc.fonts && doc.fonts.ready) {
          await Promise.race([
            doc.fonts.ready,
            new Promise((r) => window.setTimeout(r, 1500)),
          ]);
        }
      } catch {
        // proceed even if font readiness throws
      }

      const prevTitle = document.title;
      const safeTitle = `${exam.title} - ${exam.examDate || 'result'}`;
      try {
        document.title = safeTitle;
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } finally {
        window.setTimeout(() => {
          document.title = prevTitle;
          iframe.remove();
        }, 1200);
      }
      resolve('printed');
    };

    window.setTimeout(() => void triggerPrint(), 350);
  });
}

export async function downloadExamResultsHtml(params: {
  exam: LiveExamConfig;
  results: LiveExamPublicResult[];
  dateLabelBn: string;
  myReceipt?: PdfExamSummary | null;
}): Promise<'shared' | 'downloaded'> {
  const normalizedExam: LiveExamConfig = {
    ...params.exam,
    title: normalizeExamTitle(params.exam.title),
  };
  const logoSrc = await resolveLogoUrl();
  const html = buildPrintableExamResultHtml({ ...params, exam: normalizedExam, logoSrc });
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const dateSlug = (normalizedExam.examDate || 'exam').replace(/[^a-zA-Z0-9_-]/g, '');
  const idSlug = (normalizedExam.id || 'result').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24);
  return saveBlobFile(blob, `result-${dateSlug}-${idSlug}.html`, `${normalizedExam.title} ফলাফল`);
}
