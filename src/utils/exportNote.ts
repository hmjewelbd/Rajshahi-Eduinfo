import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import {
  APP_BRAND_NAME,
  MATERIAL_LABELS,
  type StudyNote,
} from '../types';
import { saveBlobFile } from './fileExport';

const BENGALI_FONT = {
  ascii: 'Noto Sans Bengali',
  hAnsi: 'Noto Sans Bengali',
  cs: 'Noto Sans Bengali',
  eastAsia: 'Noto Sans Bengali',
};

function sanitizeFilename(title: string): string {
  const cleaned = title
    .trim()
    .slice(0, 60)
    .replace(/[\\/:*?"<>|]+/g, '')
    .replace(/\s+/g, '_');
  return cleaned || 'rajshahi_edu_hub_note';
}

export async function exportNoteToDocx(note: StudyNote): Promise<'shared' | 'downloaded'> {
  const metaParts = [
    MATERIAL_LABELS[note.materialType],
    note.classLevel,
    note.subject,
    note.authorName ? `লেখক: ${note.authorName}` : '',
  ].filter(Boolean);

  const children: (Paragraph | Table)[] = [
    // Brand Header Strip
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 80 },
      children: [
        new TextRun({
          text: `${APP_BRAND_NAME} — স্টাডি নোটস ও লেকচার শীট`,
          font: BENGALI_FONT,
          bold: true,
          size: 20,
          color: '0F766E',
        }),
      ],
    }),
    // Note Title
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 40, after: 100 },
      border: {
        bottom: {
          style: BorderStyle.SINGLE,
          size: 8,
          color: '0F766E',
          space: 6,
        },
      },
      children: [
        new TextRun({
          text: note.title,
          font: BENGALI_FONT,
          bold: true,
          size: 32,
          color: '0F172A',
        }),
      ],
    }),
    // Meta Info Line
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 100, after: 160 },
      children: [
        new TextRun({
          text: metaParts.join('  |  '),
          font: BENGALI_FONT,
          size: 20,
          color: '475569',
        }),
      ],
    }),
  ];

  // Summary Box
  if (note.summary && note.summary.trim()) {
    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: [
              new TableCell({
                shading: {
                  type: ShadingType.CLEAR,
                  color: 'auto',
                  fill: 'F0FDFA',
                },
                borders: {
                  top: { style: BorderStyle.SINGLE, size: 4, color: '99F6E4' },
                  bottom: { style: BorderStyle.SINGLE, size: 4, color: '99F6E4' },
                  left: { style: BorderStyle.SINGLE, size: 16, color: '0F766E' },
                  right: { style: BorderStyle.SINGLE, size: 4, color: '99F6E4' },
                },
                margins: { top: 100, bottom: 100, left: 160, right: 160 },
                children: [
                  new Paragraph({
                    spacing: { before: 0, after: 40 },
                    children: [
                      new TextRun({
                        text: 'সংক্ষিপ্ত সারসংক্ষেপ:',
                        font: BENGALI_FONT,
                        bold: true,
                        size: 21,
                        color: '115E59',
                      }),
                    ],
                  }),
                  new Paragraph({
                    spacing: { before: 0, after: 0, line: 300 },
                    children: [
                      new TextRun({
                        text: note.summary.trim(),
                        font: BENGALI_FONT,
                        size: 21,
                        color: '1E293B',
                      }),
                    ],
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
      new Paragraph({ spacing: { before: 120, after: 60 }, children: [] })
    );
  }

  // Main Note Body Content
  if (note.contentText && note.contentText.trim()) {
    const lines = note.contentText.split(/\r?\n/);
    for (const rawLine of lines) {
      const line = rawLine.trimEnd();
      if (!line.trim()) {
        children.push(
          new Paragraph({
            spacing: { before: 40, after: 40 },
            children: [],
          })
        );
        continue;
      }

      const isSectionHeading =
        /^[০-৯0-9]+[.)]\s/.test(line.trim()) && line.trim().endsWith(':') ||
        (line.trim().endsWith(':') && line.trim().length <= 65);

      children.push(
        new Paragraph({
          spacing: { before: isSectionHeading ? 120 : 20, after: 40, line: 320 },
          children: [
            new TextRun({
              text: line,
              font: BENGALI_FONT,
              bold: isSectionHeading,
              size: isSectionHeading ? 24 : 22,
              color: isSectionHeading ? '0F766E' : '1E293B',
            }),
          ],
        })
      );
    }
  }

  // External Resource Link (if attached)
  if (note.resourceUrl && /^https?:\/\//i.test(note.resourceUrl)) {
    children.push(
      new Paragraph({
        spacing: { before: 200, after: 40 },
        border: {
          top: {
            style: BorderStyle.SINGLE,
            size: 4,
            color: 'CBD5E1',
            space: 6,
          },
        },
        children: [
          new TextRun({
            text: 'সংযুক্ত রিসোর্স / ড্রাইভ লিংক: ',
            font: BENGALI_FONT,
            bold: true,
            size: 20,
            color: '334155',
          }),
          new TextRun({
            text: note.resourceUrl,
            font: BENGALI_FONT,
            size: 19,
            color: '0369A1',
          }),
        ],
      })
    );
  }

  const doc = new Document({
    creator: APP_BRAND_NAME,
    title: note.title,
    description: note.summary || `${note.classLevel} - ${note.subject}`,
    sections: [
      {
        properties: {
          page: {
            size: {
              width: 11906, // A4 width in twips
              height: 16838, // A4 height in twips
            },
            margin: {
              top: 900,
              bottom: 900,
              left: 1000,
              right: 1000,
            },
          },
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                border: {
                  top: { style: BorderStyle.SINGLE, size: 2, color: 'CBD5E1', space: 4 },
                },
                children: [
                  new TextRun({
                    text: `${APP_BRAND_NAME} · রাজশাহী, বাংলাদেশ`,
                    font: BENGALI_FONT,
                    size: 16,
                    color: '64748B',
                  }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  const filename = `${sanitizeFilename(note.title)}.docx`;
  return saveBlobFile(blob, filename, note.title);
}

// =========================================================================
// Direct Binary PDF Export (No print dialog! Crisp Bengali shaping via Canvas)
// =========================================================================

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const trimmed = text.trimEnd();
  if (!trimmed) return [''];
  const words = trimmed.split(/(\s+)/);
  const lines: string[] = [];
  let current = '';

  for (const token of words) {
    const test = current + token;
    if (ctx.measureText(test).width > maxWidth && current.trim()) {
      lines.push(current.trimEnd());
      current = token.trimStart();
    } else {
      current = test;
    }
  }
  if (current.trim() || lines.length === 0) {
    lines.push(current.trimEnd());
  }
  return lines;
}

function buildPdfFromJpegPages(
  pages: { bytes: Uint8Array; width: number; height: number }[]
): Blob {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0];
  let bytePos = 0;

  const pushStr = (s: string) => {
    const b = encoder.encode(s);
    chunks.push(b);
    bytePos += b.length;
  };
  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    bytePos += b.length;
  };

  // A4 dimensions in PDF points (72 dpi)
  const PAGE_W = 595.28;
  const PAGE_H = 841.89;

  pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

  // Object 1: Catalog, Object 2: Pages
  const pageCount = pages.length;
  // Per page: 3 objects => Page, Content stream, Image XObject
  const pageObjIds: number[] = [];
  for (let i = 0; i < pageCount; i++) {
    pageObjIds.push(3 + i * 3);
  }

  offsets.push(bytePos);
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  offsets.push(bytePos);
  pushStr(
    `2 0 obj\n<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageCount} >>\nendobj\n`
  );

  for (let i = 0; i < pageCount; i++) {
    const page = pages[i];
    const pageId = 3 + i * 3;
    const contentId = pageId + 1;
    const imgId = pageId + 2;

    const contentStream = `q\n${PAGE_W.toFixed(2)} 0 0 ${PAGE_H.toFixed(2)} 0 0 cm\n/Im${i} Do\nQ\n`;
    const contentBytes = encoder.encode(contentStream);

    offsets.push(bytePos);
    pushStr(
      `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W.toFixed(2)} ${PAGE_H.toFixed(2)}] /Resources << /XObject << /Im${i} ${imgId} 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`
    );

    offsets.push(bytePos);
    pushStr(
      `${contentId} 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n`
    );
    pushBytes(contentBytes);
    pushStr('\nendstream\nendobj\n');

    offsets.push(bytePos);
    pushStr(
      `${imgId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.bytes.length} >>\nstream\n`
    );
    pushBytes(page.bytes);
    pushStr('\nendstream\nendobj\n');
  }

  const xrefPos = bytePos;
  const totalObjects = offsets.length;
  pushStr(`xref\n0 ${totalObjects}\n`);
  pushStr('0000000000 65535 f \n');
  for (let i = 1; i < totalObjects; i++) {
    pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }

  pushStr(
    `trailer\n<< /Size ${totalObjects} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`
  );

  return new Blob(chunks as BlobPart[], { type: 'application/pdf' });
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] || '';
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

export async function exportNoteToPdf(note: StudyNote): Promise<'shared' | 'downloaded'> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore font loading timeout
    }
  }

  // A4 at ~150 DPI for fast mobile generation & super crisp Bengali glyphs
  const W = 1240;
  const H = 1754;
  const PAD_X = 92;
  const PAD_TOP = 88;
  const PAD_BOTTOM = 100;
  const CONTENT_W = W - PAD_X * 2;
  const MAX_Y = H - PAD_BOTTOM;
  const FONT_FAMILY = '"Noto Sans Bengali", "Hind Siliguri", system-ui, sans-serif';

  const pages: { bytes: Uint8Array; width: number; height: number }[] = [];
  let canvas = document.createElement('canvas');
  let ctx = canvas.getContext('2d')!;

  const startPage = (pageNum: number) => {
    canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, W, H);

    // Subtle top accent bar
    ctx.fillStyle = '#0F766E';
    ctx.fillRect(0, 0, W, 12);

    // Footer
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(PAD_X, H - 64);
    ctx.lineTo(W - PAD_X, H - 64);
    ctx.stroke();

    ctx.font = `500 20px ${FONT_FAMILY}`;
    ctx.fillStyle = '#64748B';
    ctx.textAlign = 'left';
    ctx.fillText(`${APP_BRAND_NAME} · রাজশাহী, বাংলাদেশ`, PAD_X, H - 34);
    ctx.textAlign = 'right';
    ctx.fillText(`পৃষ্ঠা ${pageNum}`, W - PAD_X, H - 34);
    ctx.textAlign = 'left';
  };

  const commitPage = () => {
    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    pages.push({
      bytes: dataUrlToBytes(dataUrl),
      width: W,
      height: H,
    });
  };

  let pageNumber = 1;
  startPage(pageNumber);
  let y = PAD_TOP;

  // Brand line
  ctx.font = `700 24px ${FONT_FAMILY}`;
  ctx.fillStyle = '#0F766E';
  ctx.textAlign = 'center';
  ctx.fillText(`${APP_BRAND_NAME} — স্টাডি নোটস ও লেকচার শীট`, W / 2, y);
  y += 44;

  // Title
  ctx.font = `700 40px ${FONT_FAMILY}`;
  ctx.fillStyle = '#0F172A';
  const titleLines = wrapCanvasText(ctx, note.title, CONTENT_W);
  for (const tl of titleLines) {
    ctx.fillText(tl, W / 2, y);
    y += 54;
  }

  // Divider line
  y += 4;
  ctx.strokeStyle = '#0F766E';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(PAD_X, y);
  ctx.lineTo(W - PAD_X, y);
  ctx.stroke();
  y += 34;

  // Meta line
  const metaParts = [
    MATERIAL_LABELS[note.materialType],
    note.classLevel,
    note.subject,
    note.authorName ? `লেখক: ${note.authorName}` : '',
  ].filter(Boolean);
  ctx.font = `500 22px ${FONT_FAMILY}`;
  ctx.fillStyle = '#475569';
  const metaLines = wrapCanvasText(ctx, metaParts.join('  |  '), CONTENT_W);
  for (const ml of metaLines) {
    ctx.fillText(ml, W / 2, y);
    y += 32;
  }
  ctx.textAlign = 'left';
  y += 18;

  // Summary box
  if (note.summary && note.summary.trim()) {
    ctx.font = `400 24px ${FONT_FAMILY}`;
    const sumLines = wrapCanvasText(ctx, note.summary.trim(), CONTENT_W - 56);
    const boxH = 54 + sumLines.length * 36 + 18;
    ctx.fillStyle = '#F0FDFA';
    ctx.fillRect(PAD_X, y, CONTENT_W, boxH);
    ctx.fillStyle = '#0F766E';
    ctx.fillRect(PAD_X, y, 8, boxH);
    ctx.strokeStyle = '#99F6E4';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(PAD_X, y, CONTENT_W, boxH);

    ctx.font = `700 24px ${FONT_FAMILY}`;
    ctx.fillStyle = '#115E59';
    ctx.fillText('সংক্ষিপ্ত সারসংক্ষেপ:', PAD_X + 26, y + 36);

    ctx.font = `400 24px ${FONT_FAMILY}`;
    ctx.fillStyle = '#1E293B';
    let sy = y + 74;
    for (const sl of sumLines) {
      ctx.fillText(sl, PAD_X + 26, sy);
      sy += 36;
    }
    y += boxH + 34;
  }

  // Body lines with automatic multi-page flow
  const bodyLines = (note.contentText || '').split(/\r?\n/);
  for (const raw of bodyLines) {
    const line = raw.trimEnd();
    if (!line.trim()) {
      y += 20;
      if (y > MAX_Y) {
        commitPage();
        pageNumber += 1;
        startPage(pageNumber);
        y = PAD_TOP;
      }
      continue;
    }

    const isHeading =
      (/^[০-৯0-9]+[.)]\s/.test(line.trim()) && line.trim().endsWith(':')) ||
      (line.trim().endsWith(':') && line.trim().length <= 65);

    ctx.font = isHeading ? `700 27px ${FONT_FAMILY}` : `400 24px ${FONT_FAMILY}`;
    ctx.fillStyle = isHeading ? '#0F766E' : '#1E293B';
    const lineHeight = isHeading ? 42 : 38;
    const wrapped = wrapCanvasText(ctx, line, CONTENT_W);

    if (isHeading) y += 10;

    for (const wl of wrapped) {
      if (y + lineHeight > MAX_Y) {
        commitPage();
        pageNumber += 1;
        startPage(pageNumber);
        y = PAD_TOP;
        ctx.font = isHeading ? `700 27px ${FONT_FAMILY}` : `400 24px ${FONT_FAMILY}`;
        ctx.fillStyle = isHeading ? '#0F766E' : '#1E293B';
      }
      ctx.fillText(wl, PAD_X, y);
      y += lineHeight;
    }
  }

  // Resource URL line at bottom
  if (note.resourceUrl && /^https?:\/\//i.test(note.resourceUrl)) {
    y += 24;
    if (y + 60 > MAX_Y) {
      commitPage();
      pageNumber += 1;
      startPage(pageNumber);
      y = PAD_TOP;
    }
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(PAD_X, y);
    ctx.lineTo(W - PAD_X, y);
    ctx.stroke();
    y += 32;
    ctx.font = `700 22px ${FONT_FAMILY}`;
    ctx.fillStyle = '#334155';
    ctx.fillText('সংযুক্ত রিসোর্স / ড্রাইভ লিংক:', PAD_X, y);
    y += 30;
    ctx.font = `400 20px ${FONT_FAMILY}`;
    ctx.fillStyle = '#0369A1';
    const urlLines = wrapCanvasText(ctx, note.resourceUrl, CONTENT_W);
    for (const ul of urlLines) {
      if (y > MAX_Y) break;
      ctx.fillText(ul, PAD_X, y);
      y += 28;
    }
  }

  commitPage();

  const pdfBlob = buildPdfFromJpegPages(pages);
  const filename = `${sanitizeFilename(note.title)}.pdf`;
  return saveBlobFile(pdfBlob, filename, note.title);
}
