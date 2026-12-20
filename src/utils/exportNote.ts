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
