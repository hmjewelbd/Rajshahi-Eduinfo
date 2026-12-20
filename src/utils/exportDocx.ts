import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  ImageRun,
  Packer,
  PageBreak,
  PageNumber,
  Paragraph,
  SectionType,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import {
  SECTION_DEFAULT_TITLES,
  SECTION_DEPT_LETTERS,
  toBengaliDigits,
  type GeneratedQuestion,
  type QuestionPaper,
  type QuestionSectionType,
} from '../types';
import { renderDiagramToPngBytes } from '../components/DiagramArtwork';
import { saveBlobFile } from './fileExport';

export interface DocxExportOptions {
  paper: QuestionPaper;
  columnLayout: 1 | 2;
  fontFamily: string;
  fontSizePt: number;
  marginMm: number;
  setCode?: string;
  subjectCode?: string;
  showStudentLine: boolean;
  includeAnswerKey: boolean;
  answerKeyNewPage: boolean;
  footerNote?: string;
}

const BANG_OPT = ['ক', 'খ', 'গ', 'ঘ'];
const DEFAULT_ORDER: QuestionSectionType[] = ['creative', 'short', 'diagram', 'mcq'];

function mmToTwip(mm: number): number {
  return Math.round(mm * 56.6929);
}

function getCorrectOptLabel(q: GeneratedQuestion): string {
  if (!Array.isArray(q.options) || q.options.length === 0) return q.answer;
  const idx = q.options.findIndex((o) => o.trim() === q.answer.trim());
  if (idx >= 0) return BANG_OPT[idx] || String(idx + 1);
  return q.answer;
}

function runFont(family: string) {
  return {
    ascii: family,
    hAnsi: family,
    cs: family,
    eastAsia: family,
  };
}

const NO_BORDER = {
  top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
};

const THIN_DARK_BORDER = {
  top: { style: BorderStyle.SINGLE, size: 4, color: '222222' },
  bottom: { style: BorderStyle.SINGLE, size: 4, color: '222222' },
  left: { style: BorderStyle.SINGLE, size: 4, color: '222222' },
  right: { style: BorderStyle.SINGLE, size: 4, color: '222222' },
};

function defaultSectionCols(sec: QuestionSectionType, fallback: 1 | 2): 1 | 2 {
  if (sec === 'mcq') return 2;
  if (sec === 'creative' || sec === 'diagram') return 1;
  return fallback;
}

function defaultSectionInstruction(sec: QuestionSectionType, count: number): string {
  if (sec === 'creative') return `সকল প্রশ্নের উত্তর দাও (মোট ${toBengaliDigits(count)}টি প্রশ্ন)।`;
  if (sec === 'short') return `সংক্ষেপে উত্তর দাও।`;
  if (sec === 'diagram') return `চিত্রটি পর্যবেক্ষণ করে প্রশ্নগুলোর উত্তর দাও।`;
  return `সঠিক উত্তরটি নির্বাচন করো (প্রতিটি প্রশ্নের মান ১)।`;
}

function buildSectionBanner(
  deptLabel: string,
  title: string,
  instruction: string,
  totalMarks: number,
  font: ReturnType<typeof runFont>,
  halfPt: number
): (Paragraph | Table)[] {
  return [
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: [
            new TableCell({
              borders: {
                top: { style: BorderStyle.SINGLE, size: 8, color: '111111' },
                bottom: { style: BorderStyle.SINGLE, size: 8, color: '111111' },
                left: { style: BorderStyle.SINGLE, size: 18, color: '111111' },
                right: { style: BorderStyle.SINGLE, size: 4, color: '111111' },
              },
              shading: { fill: 'F1F5F9', type: ShadingType.CLEAR },
              margins: { top: 45, bottom: 45, left: 100, right: 100 },
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  keepNext: true,
                  spacing: { before: 0, after: 10 },
                  children: [
                    new TextRun({
                      text: `${deptLabel}: ${title}`,
                      bold: true,
                      font,
                      size: halfPt + 1,
                    }),
                    new TextRun({
                      text: `   [মান: ${toBengaliDigits(totalMarks)}]`,
                      bold: true,
                      font,
                      size: Math.max(halfPt - 1, 14),
                    }),
                  ],
                }),
                ...(instruction.trim()
                  ? [
                      new Paragraph({
                        alignment: AlignmentType.CENTER,
                        keepNext: true,
                        spacing: { before: 0, after: 0 },
                        children: [
                          new TextRun({
                            text: instruction.trim(),
                            italics: true,
                            font,
                            size: Math.max(halfPt - 2, 13),
                            color: '333333',
                          }),
                        ],
                      }),
                    ]
                  : []),
              ],
            }),
          ],
        }),
      ],
    }),
    new Paragraph({ spacing: { before: 0, after: 40 }, children: [] }),
  ];
}

async function buildQuestionParagraphs(
  q: GeneratedQuestion,
  displayNumber: number,
  font: ReturnType<typeof runFont>,
  halfPt: number,
  columnLayout: 1 | 2,
  showAnswersInline: boolean
): Promise<(Paragraph | Table)[]> {
  const nodes: (Paragraph | Table)[] = [];
  const isMcq = q.type === 'mcq' && Array.isArray(q.options) && q.options.length > 0;
  const lineSpacing = Math.round(halfPt * 12.6);

  // Ornate boxed উদ্দীপক (stem)
  if (q.stem && q.stem.trim()) {
    nodes.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: [
              new TableCell({
                borders: {
                  top: { style: BorderStyle.SINGLE, size: 4, color: '444444' },
                  bottom: { style: BorderStyle.SINGLE, size: 4, color: '444444' },
                  left: { style: BorderStyle.SINGLE, size: 12, color: '222222' },
                  right: { style: BorderStyle.SINGLE, size: 4, color: '444444' },
                },
                shading: { fill: 'F8FAFC', type: ShadingType.CLEAR },
                margins: { top: 38, bottom: 38, left: 85, right: 85 },
                children: q.stem
                  .trim()
                  .split('\n')
                  .map(
                    (line) =>
                      new Paragraph({
                        keepNext: true,
                        spacing: { before: 0, after: 10, line: lineSpacing },
                        children: [
                          new TextRun({
                            text: line,
                            font,
                            size: Math.max(halfPt - 1, 14),
                          }),
                        ],
                      })
                  ),
              }),
            ],
          }),
        ],
      })
    );
  }

  // Diagram image (vector SVG rasterized cleanly to high-DPI PNG or uploaded custom photo)
  if (q.type === 'diagram' && (q.diagramDataUrl || (q.diagramTemplate && q.diagramTemplate !== 'custom'))) {
    const png = await renderDiagramToPngBytes(q.diagramTemplate, q.diagramDataUrl);
    if (png) {
      nodes.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          keepNext: true,
          spacing: { before: 45, after: 15 },
          children: [
            new ImageRun({
              type: 'png',
              data: png.data,
              transformation: {
                width: Math.min(png.width, columnLayout === 2 ? 200 : 280),
                height: Math.round(
                  (Math.min(png.width, columnLayout === 2 ? 200 : 280) / png.width) * png.height
                ),
              },
            }),
          ],
        })
      );
      if (q.diagramCaption?.trim()) {
        nodes.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            keepNext: true,
            spacing: { before: 0, after: 25 },
            children: [
              new TextRun({
                text: q.diagramCaption.trim(),
                bold: true,
                italics: true,
                font,
                size: Math.max(halfPt - 2, 13),
                color: '333333',
              }),
            ],
          })
        );
      }
    }
  }

  // Main question line using section-local displayNumber
  const qLines = q.question.split('\n').map((l) => l.trim()).filter(Boolean);
  const firstLine = qLines[0] || q.question;
  nodes.push(
    new Paragraph({
      keepNext: true,
      spacing: { before: isMcq ? 45 : 60, after: 18, line: lineSpacing },
      children: [
        new TextRun({
          text: `${toBengaliDigits(displayNumber)}। `,
          bold: true,
          font,
          size: halfPt,
        }),
        new TextRun({
          text: firstLine,
          bold: !isMcq,
          font,
          size: halfPt,
        }),
        ...(!isMcq
          ? [
              new TextRun({
                text: `   [${toBengaliDigits(q.marks)}]`,
                bold: true,
                font,
                size: Math.max(halfPt - 2, 14),
              }),
            ]
          : []),
      ],
    })
  );

  for (let i = 1; i < qLines.length; i++) {
    nodes.push(
      new Paragraph({
        keepNext: true,
        indent: { left: 240 },
        spacing: { before: 0, after: 12, line: lineSpacing },
        children: [
          new TextRun({
            text: qLines[i],
            font,
            size: Math.max(halfPt - 1, 14),
          }),
        ],
      })
    );
  }

  // Smart MCQ option table (4-in-1 / 2x2 / stacked)
  if (isMcq && q.options) {
    const maxLen = Math.max(...q.options.map((o) => o.trim().length), 0);
    const use4Col = (columnLayout === 1 && maxLen <= 14) || (columnLayout === 2 && maxLen <= 7);
    const use2Col =
      !use4Col && ((columnLayout === 1 && maxLen <= 32) || (columnLayout === 2 && maxLen <= 22));
    const optSize = Math.max(halfPt - 1, 14);

    const makeCell = (opt: string, idx: number, widthPct: number) => {
      const isRight = showAnswersInline && opt.trim() === q.answer.trim();
      return new TableCell({
        width: { size: widthPct, type: WidthType.PERCENTAGE },
        borders: NO_BORDER,
        margins: { top: 8, bottom: 8, left: 25, right: 25 },
        children: [
          new Paragraph({
            spacing: { before: 0, after: 0, line: Math.round(optSize * 12.2) },
            children: [
              new TextRun({
                text: `(${BANG_OPT[idx] || idx + 1}) `,
                bold: true,
                font,
                size: optSize,
              }),
              new TextRun({
                text: `${opt}${isRight ? ' ✓' : ''}`,
                bold: isRight,
                underline: isRight ? {} : undefined,
                font,
                size: optSize,
              }),
            ],
          }),
        ],
      });
    };

    if (use4Col) {
      nodes.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: NO_BORDER,
          rows: [
            new TableRow({
              children: q.options.slice(0, 4).map((opt, idx) => makeCell(opt, idx, 25)),
            }),
          ],
        })
      );
    } else if (use2Col) {
      const rows: TableRow[] = [];
      for (let i = 0; i < q.options.length; i += 2) {
        const pair = [makeCell(q.options[i], i, 50)];
        if (q.options[i + 1] !== undefined) {
          pair.push(makeCell(q.options[i + 1], i + 1, 50));
        } else {
          pair.push(
            new TableCell({
              width: { size: 50, type: WidthType.PERCENTAGE },
              borders: NO_BORDER,
              children: [new Paragraph({ children: [] })],
            })
          );
        }
        rows.push(new TableRow({ children: pair }));
      }
      nodes.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: NO_BORDER,
          rows,
        })
      );
    } else {
      q.options.forEach((opt, idx) => {
        const isRight = showAnswersInline && opt.trim() === q.answer.trim();
        nodes.push(
          new Paragraph({
            indent: { left: 240 },
            spacing: { before: 0, after: 8, line: lineSpacing },
            children: [
              new TextRun({
                text: `(${BANG_OPT[idx] || idx + 1}) `,
                bold: true,
                font,
                size: optSize,
              }),
              new TextRun({
                text: `${opt}${isRight ? ' ✓' : ''}`,
                bold: isRight,
                font,
                size: optSize,
              }),
            ],
          })
        );
      });
    }
  }

  // Creative / Diagram sub-questions
  if (Array.isArray(q.subQuestions) && q.subQuestions.length > 0) {
    q.subQuestions.forEach((sq) => {
      nodes.push(
        new Paragraph({
          indent: { left: 250 },
          spacing: { before: 10, after: 12, line: lineSpacing },
          children: [
            new TextRun({
              text: sq,
              font,
              size: Math.max(halfPt - 1, 14),
            }),
          ],
        })
      );
    });
  }

  if (showAnswersInline && !isMcq && q.answer) {
    nodes.push(
      new Paragraph({
        indent: { left: 250 },
        spacing: { before: 10, after: 30, line: lineSpacing },
        children: [
          new TextRun({
            text: 'উত্তর সংকেত: ',
            bold: true,
            italics: true,
            font,
            size: Math.max(halfPt - 2, 13),
          }),
          new TextRun({
            text: q.answer,
            italics: true,
            font,
            size: Math.max(halfPt - 2, 13),
          }),
        ],
      })
    );
  }

  return nodes;
}

function buildAnswerKeyNodes(
  mcqs: GeneratedQuestion[],
  setCode: string | undefined,
  font: ReturnType<typeof runFont>,
  halfPt: number,
  answerKeyNewPage: boolean
): (Paragraph | Table)[] {
  if (mcqs.length === 0) return [];
  const nodes: (Paragraph | Table)[] = [];

  if (answerKeyNewPage) {
    nodes.push(new Paragraph({ children: [new PageBreak()] }));
  }

  nodes.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: answerKeyNewPage ? 0 : 120, after: 50 },
      border: {
        top: { style: BorderStyle.DOUBLE, size: 8, color: '111111', space: 4 },
      },
      children: [
        new TextRun({
          text: `বহুনির্বাচনী উত্তরমালা ${setCode ? `(সেট: ${setCode})` : ''}`,
          bold: true,
          font,
          size: halfPt + 1,
        }),
      ],
    })
  );

  const colsPerRow = Math.min(10, Math.max(5, mcqs.length));
  const rows: TableRow[] = [];
  for (let i = 0; i < mcqs.length; i += colsPerRow) {
    const slice = mcqs.slice(i, i + colsPerRow);
    const cells = slice.map((q, j) => {
      const localNum = q.sectionNumber || i + j + 1;
      return new TableCell({
        width: { size: 100 / colsPerRow, type: WidthType.PERCENTAGE },
        borders: THIN_DARK_BORDER,
        margins: { top: 28, bottom: 28, left: 20, right: 20 },
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 0 },
            children: [
              new TextRun({
                text: `${toBengaliDigits(localNum)}. ${getCorrectOptLabel(q)}`,
                bold: true,
                font,
                size: Math.max(halfPt - 2, 13),
              }),
            ],
          }),
        ],
      });
    });
    while (cells.length < colsPerRow) {
      cells.push(
        new TableCell({
          width: { size: 100 / colsPerRow, type: WidthType.PERCENTAGE },
          borders: NO_BORDER,
          children: [new Paragraph({ children: [] })],
        })
      );
    }
    rows.push(new TableRow({ children: cells }));
  }

  nodes.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows,
    })
  );

  return nodes;
}

export async function exportQuestionPaperDocx(opts: DocxExportOptions): Promise<void> {
  const {
    paper,
    columnLayout,
    fontFamily,
    fontSizePt,
    marginMm,
    setCode,
    subjectCode,
    showStudentLine,
    includeAnswerKey,
    answerKeyNewPage,
    footerNote,
  } = opts;

  const font = runFont(fontFamily || 'Bornomala');
  const halfPt = Math.round(fontSizePt * 2);
  const marginTwip = mmToTwip(marginMm);
  const pageSize = {
    width: 11906, // A4 portrait width (210mm)
    height: 16838, // A4 portrait height (297mm)
  };

  const baseFooter = {
    default: new Footer({
      children: [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          border: {
            top: { style: BorderStyle.SINGLE, size: 4, color: '888888', space: 2 },
          },
          children: [
            ...(footerNote?.trim()
              ? [
                  new TextRun({
                    text: `${footerNote.trim()}   |   `,
                    font,
                    size: 13,
                    color: '555555',
                  }),
                ]
              : []),
            new TextRun({
              text: 'পৃষ্ঠা ',
              font,
              size: 13,
              color: '555555',
            }),
            new TextRun({
              children: [PageNumber.CURRENT],
              font,
              size: 13,
              color: '555555',
            }),
            new TextRun({
              text: ' / ',
              font,
              size: 13,
              color: '555555',
            }),
            new TextRun({
              children: [PageNumber.TOTAL_PAGES],
              font,
              size: 13,
              color: '555555',
            }),
          ],
        }),
      ],
    }),
  };

  // Ornate Bangladesh Board Exam Masthead (1-column full width)
  const headerChildren: (Paragraph | Table)[] = [];
  const totalPaperMarks =
    paper.totalMarks || paper.questions.reduce((sum, q) => sum + (q.marks || 1), 0);

  headerChildren.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: NO_BORDER,
      rows: [
        new TableRow({
          children: [
            new TableCell({
              width: { size: 23, type: WidthType.PERCENTAGE },
              borders: NO_BORDER,
              children: [
                new Paragraph({
                  alignment: AlignmentType.LEFT,
                  spacing: { before: 0, after: 0 },
                  children: subjectCode?.trim()
                    ? [
                        new TextRun({
                          text: ` বিষয় কোড: ${subjectCode.trim()} `,
                          bold: true,
                          font,
                          size: Math.max(halfPt - 2, 14),
                          border: { style: BorderStyle.SINGLE, size: 4, color: '111111', space: 2 },
                        }),
                      ]
                    : [],
                }),
              ],
            }),
            new TableCell({
              width: { size: 54, type: WidthType.PERCENTAGE },
              borders: NO_BORDER,
              children: [
                ...(paper.boardName?.trim()
                  ? [
                      new Paragraph({
                        alignment: AlignmentType.CENTER,
                        spacing: { before: 0, after: 10 },
                        children: [
                          new TextRun({
                            text: `✦ ${paper.boardName.trim()} ✦`,
                            bold: true,
                            font,
                            size: Math.max(halfPt - 1, 15),
                            color: '222222',
                          }),
                        ],
                      }),
                    ]
                  : []),
                ...(paper.institutionHeader?.trim()
                  ? [
                      new Paragraph({
                        alignment: AlignmentType.CENTER,
                        spacing: { before: 0, after: 10 },
                        children: [
                          new TextRun({
                            text: paper.institutionHeader.trim(),
                            bold: true,
                            font,
                            size: halfPt + 4,
                          }),
                        ],
                      }),
                    ]
                  : []),
              ],
            }),
            new TableCell({
              width: { size: 23, type: WidthType.PERCENTAGE },
              borders: NO_BORDER,
              children: [
                new Paragraph({
                  alignment: AlignmentType.RIGHT,
                  spacing: { before: 0, after: 0 },
                  children: setCode
                    ? [
                        new TextRun({
                          text: ` সেট: ${setCode} `,
                          bold: true,
                          font,
                          size: Math.max(halfPt - 1, 16),
                          border: { style: BorderStyle.SINGLE, size: 8, color: '111111', space: 2 },
                        }),
                      ]
                    : [],
                }),
              ],
            }),
          ],
        }),
      ],
    })
  );

  headerChildren.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 15, after: 15 },
      children: [
        new TextRun({
          text: `${paper.title}${paper.examYear?.trim() ? ` — ${paper.examYear.trim()}` : ''}`,
          bold: true,
          font,
          size: halfPt + 5,
        }),
      ],
    })
  );

  headerChildren.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 20 },
      children: [
        new TextRun({
          text: `শ্রেণি: ${paper.classLevel}  |  বিষয়: ${paper.subject}${
            paper.topic ? `  |  অধ্যায়: ${paper.topic}` : ''
          }`,
          font,
          size: Math.max(halfPt - 1, 15),
        }),
      ],
    })
  );

  headerChildren.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: {
        top: { style: BorderStyle.SINGLE, size: 4, color: '555555' },
        left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        bottom: { style: BorderStyle.DOUBLE, size: 8, color: '000000' },
      },
      rows: [
        new TableRow({
          children: [
            new TableCell({
              width: { size: 50, type: WidthType.PERCENTAGE },
              borders: NO_BORDER,
              margins: { top: 25, bottom: 30 },
              children: [
                new Paragraph({
                  alignment: AlignmentType.LEFT,
                  spacing: { before: 0, after: 0 },
                  children: [
                    new TextRun({
                      text: `সময়: ${paper.duration || '১ ঘণ্টা ৩০ মিনিট'}`,
                      bold: true,
                      font,
                      size: Math.max(halfPt - 1, 15),
                    }),
                  ],
                }),
              ],
            }),
            new TableCell({
              width: { size: 50, type: WidthType.PERCENTAGE },
              borders: NO_BORDER,
              margins: { top: 25, bottom: 30 },
              children: [
                new Paragraph({
                  alignment: AlignmentType.RIGHT,
                  spacing: { before: 0, after: 0 },
                  children: [
                    new TextRun({
                      text: `পূর্ণমান: ${toBengaliDigits(totalPaperMarks)}`,
                      bold: true,
                      font,
                      size: Math.max(halfPt - 1, 15),
                    }),
                  ],
                }),
              ],
            }),
          ],
        }),
      ],
    })
  );

  if (showStudentLine) {
    headerChildren.push(
      new Paragraph({
        spacing: { before: 35, after: 30 },
        border: {
          bottom: { style: BorderStyle.DASHED, size: 4, color: '666666', space: 3 },
        },
        children: [
          new TextRun({
            text: 'নাম: ___________________________    রোল: _________    শাখা: _______    তারিখ: ___________',
            font,
            size: Math.max(halfPt - 2, 13),
          }),
        ],
      })
    );
  }

  headerChildren.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 28, after: 55 },
      children: [
        new TextRun({
          text: `[বিশেষ দ্রষ্টব্য: ${paper.instructions || 'ডান পাশের সংখ্যা প্রশ্নের পূর্ণমান জ্ঞাপক। প্রতিটি বিভাগের ক্রমিক নম্বর স্বতন্ত্র।'}]`,
          italics: true,
          font,
          size: Math.max(halfPt - 2, 13),
          color: '222222',
        }),
      ],
    })
  );

  // Build ordered active sections (each section restarts numbering at ১!)
  const order = (paper.sectionOrder?.length ? paper.sectionOrder : DEFAULT_ORDER).filter(
    (s, i, arr) => arr.indexOf(s) === i
  );
  // Ensure any question type present in paper is included even if omitted from sectionOrder
  for (const q of paper.questions) {
    if (!order.includes(q.type)) order.push(q.type);
  }

  const activeSections = order
    .map((type) => ({
      type,
      questions: paper.questions.filter((q) => q.type === type),
    }))
    .filter((s) => s.questions.length > 0);

  const isMultiSection = activeSections.length > 1;
  const docxSections: {
    properties: Record<string, unknown>;
    footers: { default: Footer };
    children: (Paragraph | Table)[];
  }[] = [
    {
      properties: {
        page: {
          size: pageSize,
          margin: { top: marginTwip, right: marginTwip, bottom: marginTwip, left: marginTwip },
        },
      },
      footers: baseFooter,
      children: headerChildren,
    },
  ];

  for (let sIdx = 0; sIdx < activeSections.length; sIdx++) {
    const sec = activeSections[sIdx];
    const meta = paper.sectionMeta?.[sec.type];
    const secCols: 1 | 2 = meta?.columns || defaultSectionCols(sec.type, columnLayout);
    const secTitle = meta?.title || SECTION_DEFAULT_TITLES[sec.type];
    const secInst = meta?.instruction ?? defaultSectionInstruction(sec.type, sec.questions.length);
    const secMarks = sec.questions.reduce((sum, q) => sum + (q.marks || 1), 0);
    const deptLabel = SECTION_DEPT_LETTERS[sIdx] || `${toBengaliDigits(sIdx + 1)} বিভাগ`;
    const shouldPageBreak =
      sIdx > 0 && paper.pageBreakBeforeSection && paper.pageBreakBeforeSection === sec.type;

    // 1-column full-width banner before each section (so 2-column MCQ banner spans cleanly!)
    if (isMultiSection || shouldPageBreak) {
      docxSections.push({
        properties: {
          type: shouldPageBreak ? SectionType.NEXT_PAGE : SectionType.CONTINUOUS,
          page: {
            size: pageSize,
            margin: { top: marginTwip, right: marginTwip, bottom: marginTwip, left: marginTwip },
          },
        },
        footers: baseFooter,
        children: buildSectionBanner(deptLabel, secTitle, secInst, secMarks, font, halfPt),
      });
    }

    const qChildren: (Paragraph | Table)[] = [];
    for (let i = 0; i < sec.questions.length; i++) {
      const q = sec.questions[i];
      const displayNum = i + 1; // Always clean per-section serial 1, 2, 3...
      const qNodes = await buildQuestionParagraphs(
        q,
        displayNum,
        font,
        halfPt,
        secCols,
        includeAnswerKey && q.type !== 'mcq'
      );
      qChildren.push(...qNodes);
    }

    docxSections.push({
      properties: {
        type: SectionType.CONTINUOUS,
        page: {
          size: pageSize,
          margin: { top: marginTwip, right: marginTwip, bottom: marginTwip, left: marginTwip },
        },
        ...(secCols === 2
          ? {
              column: {
                count: 2,
                space: 320,
                equalWidth: true,
                separate: true,
              },
            }
          : {}),
      },
      footers: baseFooter,
      children: qChildren,
    });
  }

  const mcqs = paper.questions.filter(
    (q) => q.type === 'mcq' && Array.isArray(q.options) && q.options.length > 0
  );

  if (includeAnswerKey && mcqs.length > 0) {
    docxSections.push({
      properties: {
        type: answerKeyNewPage ? SectionType.NEXT_PAGE : SectionType.CONTINUOUS,
        page: {
          size: pageSize,
          margin: { top: marginTwip, right: marginTwip, bottom: marginTwip, left: marginTwip },
        },
      },
      footers: baseFooter,
      children: buildAnswerKeyNodes(mcqs, setCode, font, halfPt, false),
    });
  }

  const doc = new Document({
    creator: 'Rajshahi Edu Hub — প্রশ্নপত্র স্টুডিও',
    title: paper.title,
    sections: docxSections as ConstructorParameters<typeof Document>[0]['sections'],
  });

  const blob = await Packer.toBlob(doc);
  const safeName = `${paper.subject}_${paper.classLevel}${setCode ? `_Set-${setCode}` : ''}`
    .replace(/[\\/:*?"<>|\s]+/g, '_')
    .slice(0, 60);
  await saveBlobFile(blob, `${safeName}.docx`, paper.title);
}
