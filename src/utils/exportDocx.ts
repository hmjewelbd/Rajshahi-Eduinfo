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
  type PaperLayoutMode,
  type QuestionPaper,
  type QuestionSectionType,
} from '../types';
import { renderDiagramToPngBytes } from '../components/DiagramArtwork';
import { saveBlobFile } from './fileExport';
import {
  extractTrailingMark,
  formatCleanMark,
  formatSectionMarksExpression,
  splitSubjectCodeDigits,
} from './questionFormat';

export interface DocxExportOptions {
  paper: QuestionPaper;
  layoutMode?: PaperLayoutMode;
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
const DEFAULT_ORDER: QuestionSectionType[] = ['creative', 'short', 'descriptive', 'diagram', 'mcq'];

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

const THIN_CELL_BORDER = {
  top: { style: BorderStyle.SINGLE, size: 4, color: '111111' },
  bottom: { style: BorderStyle.SINGLE, size: 4, color: '111111' },
  left: { style: BorderStyle.SINGLE, size: 4, color: '111111' },
  right: { style: BorderStyle.SINGLE, size: 4, color: '111111' },
};

// Standard exam line gap (0, 0, 1): before=0, after=0, single spacing
function singleLineGap(halfPt: number) {
  return {
    before: 0,
    after: 0,
    line: Math.round(halfPt * 12),
  };
}

function defaultSectionCols(sec: QuestionSectionType, fallback: 1 | 2): 1 | 2 {
  if (sec === 'mcq') return 2;
  if (sec === 'creative' || sec === 'descriptive' || sec === 'diagram') return 1;
  return fallback;
}

function defaultSectionInstruction(
  sec: QuestionSectionType,
  count: number,
  answerCount?: number
): string {
  if (typeof answerCount === 'number' && answerCount > 0 && answerCount < count) {
    return `মোট ${toBengaliDigits(count)}টি প্রশ্ন থেকে যেকোনো ${toBengaliDigits(answerCount)}টির উত্তর দাও।`;
  }
  if (sec === 'creative') return `সকল প্রশ্নের উত্তর দাও (মোট ${toBengaliDigits(count)}টি প্রশ্ন)।`;
  if (sec === 'short') return 'প্রতিটি প্রশ্নের উত্তর সংক্ষেপে লেখো।';
  if (sec === 'descriptive') return 'নির্দেশনা অনুযায়ী যথাযথভাবে উত্তর দাও।';
  if (sec === 'diagram') return 'চিত্রটি পর্যবেক্ষণ করে প্রশ্নগুলোর উত্তর দাও।';
  return 'সঠিক উত্তরটি নির্বাচন করো।';
}

/**
 * Renders a plain, borderless 2-cell row with right-aligned bracketless mark
 * and optional hanging indent so wrapped text aligns neatly under the first word.
 */
function buildRightMarkRow(
  leftChildren: TextRun[],
  markText: string,
  font: ReturnType<typeof runFont>,
  halfPt: number,
  indentLeftTwip = 0,
  keepNext = false,
  hangingTwip = 0
): Table {
  const cleanMark = formatCleanMark(markText);
  const paraIndent =
    hangingTwip > 0
      ? { left: indentLeftTwip + hangingTwip, hanging: hangingTwip }
      : indentLeftTwip > 0
      ? { left: indentLeftTwip }
      : undefined;
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: NO_BORDER,
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: cleanMark ? 90 : 100, type: WidthType.PERCENTAGE },
            borders: NO_BORDER,
            margins: { top: 0, bottom: 0, left: 0, right: 60 },
            children: [
              new Paragraph({
                keepNext,
                indent: paraIndent,
                spacing: singleLineGap(halfPt),
                children: leftChildren,
              }),
            ],
          }),
          ...(cleanMark
            ? [
                new TableCell({
                  width: { size: 10, type: WidthType.PERCENTAGE },
                  borders: NO_BORDER,
                  margins: { top: 0, bottom: 0, left: 0, right: 0 },
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.RIGHT,
                      keepNext,
                      spacing: singleLineGap(halfPt),
                      children: [
                        new TextRun({
                          text: cleanMark,
                          bold: true,
                          font,
                          size: halfPt,
                        }),
                      ],
                    }),
                  ],
                }),
              ]
            : []),
        ],
      }),
    ],
  });
}

/**
 * Plain, clean, unboxed section heading (no shaded background, no surrounding box, no brackets).
 */
function buildSectionHeading(
  deptLabel: string,
  title: string,
  instruction: string,
  marksList: number[],
  font: ReturnType<typeof runFont>,
  halfPt: number,
  answerCount?: number,
  sectionMarks?: number
): Paragraph[] {
  const marksExpr = formatSectionMarksExpression(marksList, answerCount, sectionMarks);
  const out: Paragraph[] = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      keepNext: true,
      spacing: { before: 80, after: 0, line: Math.round(halfPt * 12) },
      children: [
        new TextRun({
          text: `${deptLabel} : ${title}`,
          bold: true,
          underline: {},
          font,
          size: halfPt + 1,
        }),
        ...(marksExpr
          ? [
              new TextRun({
                text: `   মান: ${marksExpr}`,
                bold: true,
                font,
                size: halfPt,
              }),
            ]
          : []),
      ],
    }),
  ];
  if (instruction.trim()) {
    out.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        keepNext: true,
        spacing: singleLineGap(Math.max(halfPt - 2, 13)),
        children: [
          new TextRun({
            text: instruction.trim(),
            italics: true,
            font,
            size: Math.max(halfPt - 2, 13),
            color: '222222',
          }),
        ],
      })
    );
  }
  return out;
}

/** Optional word box ONLY when actually part of a question (e.g. fill in the blanks with clues) */
function buildWordBoxTable(
  words: string[],
  font: ReturnType<typeof runFont>,
  halfPt: number
): Table {
  const perRow = Math.min(5, Math.max(3, Math.ceil(words.length / 2)));
  const rows: TableRow[] = [];
  for (let i = 0; i < words.length; i += perRow) {
    const slice = words.slice(i, i + perRow);
    const cells = slice.map(
      (w) =>
        new TableCell({
          width: { size: 100 / perRow, type: WidthType.PERCENTAGE },
          borders: THIN_CELL_BORDER,
          margins: { top: 20, bottom: 20, left: 40, right: 40 },
          children: [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: singleLineGap(halfPt),
              children: [new TextRun({ text: w, font, size: Math.max(halfPt - 1, 14) })],
            }),
          ],
        })
    );
    while (cells.length < perRow) {
      cells.push(
        new TableCell({
          width: { size: 100 / perRow, type: WidthType.PERCENTAGE },
          borders: THIN_CELL_BORDER,
          children: [new Paragraph({ children: [] })],
        })
      );
    }
    rows.push(new TableRow({ children: cells }));
  }
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows,
  });
}

async function buildQuestionNodes(
  q: GeneratedQuestion,
  displayNumber: number,
  font: ReturnType<typeof runFont>,
  halfPt: number,
  columnLayout: 1 | 2,
  showAnswersInline: boolean
): Promise<(Paragraph | Table)[]> {
  const nodes: (Paragraph | Table)[] = [];
  const isMcq = q.type === 'mcq' && Array.isArray(q.options) && q.options.length > 0;
  const hasSubs = Array.isArray(q.subQuestions) && q.subQuestions.length > 0;
  const lineGap = singleLineGap(halfPt);

  // Plain borderless stem (উদ্দীপক) — hanging indent keeps serial clearly separated
  if (q.stem && q.stem.trim()) {
    q.stem
      .trim()
      .split('\n')
      .filter(Boolean)
      .forEach((line, idx) => {
        const stemHasSerial = idx === 0 && q.type !== 'mcq';
        nodes.push(
          new Paragraph({
            keepNext: true,
            indent: stemHasSerial
              ? { left: 320, hanging: 320 }
              : q.type !== 'mcq'
              ? { left: 320 }
              : undefined,
            spacing: lineGap,
            children: [
              ...(stemHasSerial
                ? [
                    new TextRun({
                      text: `${toBengaliDigits(displayNumber)}। `,
                      bold: true,
                      font,
                      size: halfPt,
                    }),
                  ]
                : []),
              new TextRun({
                text: line,
                bold: isMcq && idx === 0 && line.includes('প্রশ্নের উত্তর দাও'),
                font,
                size: halfPt,
              }),
            ],
          })
        );
      });
  }

  // Diagram image (if diagram question)
  if (q.type === 'diagram' && (q.diagramDataUrl || (q.diagramTemplate && q.diagramTemplate !== 'custom'))) {
    const png = await renderDiagramToPngBytes(q.diagramTemplate, q.diagramDataUrl);
    if (png) {
      nodes.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          keepNext: true,
          spacing: { before: 20, after: 0 },
          children: [
            new ImageRun({
              type: 'png',
              data: png.data,
              transformation: {
                width: Math.min(png.width, columnLayout === 2 ? 190 : 270),
                height: Math.round(
                  (Math.min(png.width, columnLayout === 2 ? 190 : 270) / png.width) * png.height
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
            spacing: lineGap,
            children: [
              new TextRun({
                text: q.diagramCaption.trim(),
                bold: true,
                italics: true,
                font,
                size: Math.max(halfPt - 2, 13),
              }),
            ],
          })
        );
      }
    }
  }

  // Main question line (if stem already printed serial for CQ, don't duplicate serial)
  const qLines = q.question.split('\n').map((l) => l.trim()).filter(Boolean);
  const firstLine = qLines[0] || q.question;
  const serialOnStem = Boolean(q.stem?.trim()) && q.type !== 'mcq';
  const showMainRightMark = !isMcq && !(q.type === 'creative' && hasSubs);

  if (!serialOnStem || qLines.length > 0) {
    const leftRuns: TextRun[] = [
      ...(!serialOnStem
        ? [
            new TextRun({
              text: `${toBengaliDigits(displayNumber)}। `,
              bold: true,
              font,
              size: halfPt,
            }),
          ]
        : []),
      new TextRun({
        text: firstLine,
        bold: isMcq,
        font,
        size: halfPt,
      }),
    ];

    if (showMainRightMark) {
      nodes.push(
        buildRightMarkRow(
          leftRuns,
          String(q.marks),
          font,
          halfPt,
          serialOnStem ? 320 : 0,
          hasSubs,
          serialOnStem ? 0 : 320
        )
      );
    } else {
      nodes.push(
        new Paragraph({
          keepNext: isMcq || hasSubs,
          indent: serialOnStem ? { left: 320 } : { left: 320, hanging: 320 },
          spacing: lineGap,
          children: leftRuns,
        })
      );
    }
  }

  for (let i = 1; i < qLines.length; i++) {
    nodes.push(
      new Paragraph({
        keepNext: isMcq,
        indent: { left: 320 },
        spacing: lineGap,
        children: [
          new TextRun({
            text: qLines[i],
            font,
            size: halfPt,
          }),
        ],
      })
    );
  }

  // Word box table ONLY when explicitly part of the question
  if (Array.isArray(q.wordBox) && q.wordBox.length > 0) {
    nodes.push(buildWordBoxTable(q.wordBox, font, halfPt));
  }

  // Compact borderless MCQ option grid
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
        margins: { top: 0, bottom: 0, left: 20, right: 20 },
        children: [
          new Paragraph({
            spacing: singleLineGap(optSize),
            children: [
              new TextRun({
                text: `${BANG_OPT[idx] || idx + 1}. `,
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
              children: [new Paragraph({ spacing: singleLineGap(optSize), children: [] })],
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
            indent: { left: 220 },
            spacing: singleLineGap(optSize),
            children: [
              new TextRun({
                text: `${BANG_OPT[idx] || idx + 1}. `,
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

  // Creative / Descriptive / Diagram sub-questions with clean hanging indent & right-aligned bracketless marks
  if (hasSubs && q.subQuestions) {
    q.subQuestions.forEach((rawSq) => {
      const { text, mark } = extractTrailingMark(rawSq);
      nodes.push(
        buildRightMarkRow(
          [
            new TextRun({
              text,
              font,
              size: halfPt,
            }),
          ],
          mark,
          font,
          halfPt,
          320,
          false,
          240
        )
      );
    });
  }

  if (showAnswersInline && !isMcq && q.answer) {
    nodes.push(
      new Paragraph({
        indent: { left: 180 },
        spacing: singleLineGap(Math.max(halfPt - 2, 13)),
        children: [
          new TextRun({
            text: 'উত্তর: ',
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

/**
 * Compact plain inline answer key matching authentic Bangladeshi exam sheets:
 * "উত্তর: ১. ক, ২. গ, ৩. খ, ..."
 */
function buildAnswerKeyNodes(
  mcqs: GeneratedQuestion[],
  setCode: string | undefined,
  font: ReturnType<typeof runFont>,
  halfPt: number,
  answerKeyNewPage: boolean
): Paragraph[] {
  if (mcqs.length === 0) return [];
  const nodes: Paragraph[] = [];

  if (answerKeyNewPage) {
    nodes.push(new Paragraph({ children: [new PageBreak()] }));
  }

  const keyItems = mcqs
    .map((q, idx) => `${toBengaliDigits(idx + 1)}. ${getCorrectOptLabel(q)}`)
    .join(',  ');

  nodes.push(
    new Paragraph({
      spacing: { before: answerKeyNewPage ? 0 : 120, after: 0, line: Math.round(halfPt * 12) },
      children: [
        new TextRun({
          text: `উত্তর${setCode ? ` (সেট: ${setCode})` : ''}: `,
          bold: true,
          font,
          size: halfPt,
        }),
        new TextRun({
          text: keyItems,
          font,
          size: halfPt,
        }),
      ],
    })
  );

  return nodes;
}

export async function exportQuestionPaperDocx(opts: DocxExportOptions): Promise<void> {
  const {
    paper,
    layoutMode,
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

  const effectiveLayout: PaperLayoutMode = layoutMode || paper.layoutMode || (columnLayout === 2 ? 'a4_2p_2col' : 'a4_2p_1col');
  const isA3Booklet = effectiveLayout === 'a3_booklet';
  const defaultCols: 1 | 2 =
    effectiveLayout === 'a4_1p_2col' || effectiveLayout === 'a4_2p_2col' || isA3Booklet ? 2 : 1;

  const font = runFont(fontFamily || 'Bornomala');
  const halfPt = Math.round(fontSizePt * 2);
  const marginTwip = mmToTwip(isA3Booklet ? Math.min(marginMm, 10) : marginMm);
  const pageSize = isA3Booklet
    ? { width: 23811, height: 16838 } // A3 landscape: 420mm × 297mm
    : { width: 11906, height: 16838 }; // A4 portrait: 210mm × 297mm

  const baseFooter = {
    default: new Footer({
      children: [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 0, after: 0 },
          children: [
            ...(footerNote?.trim()
              ? [
                  new TextRun({
                    text: `${footerNote.trim()}   |   `,
                    font,
                    size: 13,
                    color: '444444',
                  }),
                ]
              : []),
            new TextRun({
              children: [PageNumber.CURRENT],
              font,
              size: 13,
              color: '444444',
            }),
            new TextRun({
              text: ' / ',
              font,
              size: 13,
              color: '444444',
            }),
            new TextRun({
              children: [PageNumber.TOTAL_PAGES],
              font,
              size: 13,
              color: '444444',
            }),
          ],
        }),
      ],
    }),
  };

  // Minimal Authentic Exam Masthead (NO decorative double-border boxes)
  const headerChildren: (Paragraph | Table)[] = [];
  const totalPaperMarks =
    paper.fullMarksOverride ||
    paper.totalMarks ||
    paper.questions.reduce((sum, q) => sum + (q.marks || 1), 0);
  const codeDigits = splitSubjectCodeDigits(subjectCode);

  if (paper.institutionHeader?.trim()) {
    headerChildren.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: singleLineGap(halfPt + 8),
        children: [
          new TextRun({
            text: paper.institutionHeader.trim(),
            bold: true,
            font,
            size: halfPt + 10,
          }),
        ],
      })
    );
  }

  // Title + Optional Subject Code mini digit boxes on right
  if (codeDigits.length > 0 || setCode) {
    headerChildren.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: NO_BORDER,
        rows: [
          new TableRow({
            children: [
              new TableCell({
                width: { size: 22, type: WidthType.PERCENTAGE },
                borders: NO_BORDER,
                children: [
                  new Paragraph({
                    spacing: singleLineGap(halfPt),
                    children: setCode
                      ? [
                          new TextRun({
                            text: `সেট: ${setCode}`,
                            bold: true,
                            font,
                            size: halfPt,
                          }),
                        ]
                      : [],
                  }),
                ],
              }),
              new TableCell({
                width: { size: 56, type: WidthType.PERCENTAGE },
                borders: NO_BORDER,
                children: [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: singleLineGap(halfPt + 2),
                    children: [
                      new TextRun({
                        text: `${paper.title}${paper.examYear?.trim() ? ` — ${paper.examYear.trim()}` : ''}`,
                        bold: true,
                        font,
                        size: halfPt + 2,
                      }),
                    ],
                  }),
                ],
              }),
              new TableCell({
                width: { size: 22, type: WidthType.PERCENTAGE },
                borders: NO_BORDER,
                children: [
                  new Paragraph({
                    alignment: AlignmentType.RIGHT,
                    spacing: singleLineGap(halfPt),
                    children: codeDigits.length
                      ? [
                          new TextRun({
                            text: `কোড: ${codeDigits.join('')}`,
                            bold: true,
                            font,
                            size: Math.max(halfPt - 1, 14),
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
  } else {
    headerChildren.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: singleLineGap(halfPt + 2),
        children: [
          new TextRun({
            text: `${paper.title}${paper.examYear?.trim() ? ` — ${paper.examYear.trim()}` : ''}`,
            bold: true,
            font,
            size: halfPt + 2,
          }),
        ],
      })
    );
  }

  // Time | Class & Subject | Full Marks row (plain bottom rule only, no box)
  headerChildren.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: {
        top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
        bottom: { style: BorderStyle.SINGLE, size: 6, color: '111111' },
      },
      rows: [
        new TableRow({
          children: [
            new TableCell({
              width: { size: 28, type: WidthType.PERCENTAGE },
              borders: NO_BORDER,
              margins: { top: 0, bottom: 25, left: 0, right: 0 },
              children: [
                new Paragraph({
                  alignment: AlignmentType.LEFT,
                  spacing: singleLineGap(halfPt),
                  children: [
                    new TextRun({
                      text: `সময়: ${paper.duration || '১ ঘণ্টা ৩০ মিনিট'}`,
                      bold: true,
                      font,
                      size: halfPt,
                    }),
                  ],
                }),
              ],
            }),
            new TableCell({
              width: { size: 44, type: WidthType.PERCENTAGE },
              borders: NO_BORDER,
              margins: { top: 0, bottom: 25, left: 0, right: 0 },
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: singleLineGap(halfPt),
                  children: [
                    new TextRun({
                      text: `${paper.classLevel}  |  ${paper.subject}`,
                      bold: true,
                      font,
                      size: halfPt,
                    }),
                  ],
                }),
              ],
            }),
            new TableCell({
              width: { size: 28, type: WidthType.PERCENTAGE },
              borders: NO_BORDER,
              margins: { top: 0, bottom: 25, left: 0, right: 0 },
              children: [
                new Paragraph({
                  alignment: AlignmentType.RIGHT,
                  spacing: singleLineGap(halfPt),
                  children: [
                    new TextRun({
                      text: `পূর্ণমান: ${toBengaliDigits(totalPaperMarks)}`,
                      bold: true,
                      font,
                      size: halfPt,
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
        spacing: { before: 20, after: 0, line: Math.round(halfPt * 12) },
        children: [
          new TextRun({
            text: 'নাম: ___________________________    রোল: ________    শাখা: ______    তারিখ: __________',
            font,
            size: Math.max(halfPt - 2, 13),
          }),
        ],
      })
    );
  }

  if (paper.instructions?.trim()) {
    headerChildren.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 15, after: 20, line: Math.round(halfPt * 12) },
        children: [
          new TextRun({
            text: `দ্রষ্টব্য: ${paper.instructions.trim()}`,
            italics: true,
            font,
            size: Math.max(halfPt - 2, 13),
          }),
        ],
      })
    );
  }

  // Ordered sections
  const order = (paper.sectionOrder?.length ? paper.sectionOrder : DEFAULT_ORDER).filter(
    (s, i, arr) => arr.indexOf(s) === i
  );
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
  }[] = [];

  if (isA3Booklet) {
    // A3 Booklet: single 2-column A3 landscape flow separated by a subtle center fold divider
    const allBookletChildren: (Paragraph | Table)[] = [...headerChildren];
    for (let sIdx = 0; sIdx < activeSections.length; sIdx++) {
      const sec = activeSections[sIdx];
      const meta = paper.sectionMeta?.[sec.type];
      const secTitle = meta?.title || SECTION_DEFAULT_TITLES[sec.type];
      const secInst =
        meta?.instruction ??
        defaultSectionInstruction(sec.type, sec.questions.length, meta?.answerCount);
      const deptLabel = SECTION_DEPT_LETTERS[sIdx] || `${toBengaliDigits(sIdx + 1)}-বিভাগ`;
      if (isMultiSection) {
        allBookletChildren.push(
          ...buildSectionHeading(
            deptLabel,
            secTitle,
            secInst,
            sec.questions.map((q) => q.marks || 1),
            font,
            halfPt,
            meta?.answerCount,
            meta?.sectionMarks
          )
        );
      }
      for (let i = 0; i < sec.questions.length; i++) {
        const qNodes = await buildQuestionNodes(
          sec.questions[i],
          i + 1,
          font,
          halfPt,
          2,
          includeAnswerKey && sec.questions[i].type !== 'mcq'
        );
        allBookletChildren.push(...qNodes);
      }
    }
    const mcqs = paper.questions.filter(
      (q) => q.type === 'mcq' && Array.isArray(q.options) && q.options.length > 0
    );
    if (includeAnswerKey && mcqs.length > 0) {
      allBookletChildren.push(...buildAnswerKeyNodes(mcqs, setCode, font, halfPt, false));
    }

    docxSections.push({
      properties: {
        page: {
          size: pageSize,
          margin: { top: marginTwip, right: marginTwip, bottom: marginTwip, left: marginTwip },
        },
        column: {
          count: 2,
          space: 720,
          equalWidth: true,
          separate: true,
        },
      },
      footers: baseFooter,
      children: allBookletChildren,
    });
  } else {
    // Standard A4 Portrait (1 or 2 page, 1 or 2 column)
    docxSections.push({
      properties: {
        page: {
          size: pageSize,
          margin: { top: marginTwip, right: marginTwip, bottom: marginTwip, left: marginTwip },
        },
      },
      footers: baseFooter,
      children: headerChildren,
    });

    for (let sIdx = 0; sIdx < activeSections.length; sIdx++) {
      const sec = activeSections[sIdx];
      const meta = paper.sectionMeta?.[sec.type];
      const secCols: 1 | 2 = meta?.columns || defaultSectionCols(sec.type, defaultCols);
      const secTitle = meta?.title || SECTION_DEFAULT_TITLES[sec.type];
      const secInst =
        meta?.instruction ??
        defaultSectionInstruction(sec.type, sec.questions.length, meta?.answerCount);
      const deptLabel = SECTION_DEPT_LETTERS[sIdx] || `${toBengaliDigits(sIdx + 1)}-বিভাগ`;
      const shouldPageBreak =
        effectiveLayout.includes('2p') &&
        sIdx > 0 &&
        paper.pageBreakBeforeSection &&
        paper.pageBreakBeforeSection === sec.type;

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
          children: buildSectionHeading(
            deptLabel,
            secTitle,
            secInst,
            sec.questions.map((q) => q.marks || 1),
            font,
            halfPt,
            meta?.answerCount,
            meta?.sectionMarks
          ),
        });
      }

      const qChildren: (Paragraph | Table)[] = [];
      for (let i = 0; i < sec.questions.length; i++) {
        const q = sec.questions[i];
        const qNodes = await buildQuestionNodes(
          q,
          i + 1,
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
          type: answerKeyNewPage && !effectiveLayout.includes('1p') ? SectionType.NEXT_PAGE : SectionType.CONTINUOUS,
          page: {
            size: pageSize,
            margin: { top: marginTwip, right: marginTwip, bottom: marginTwip, left: marginTwip },
          },
        },
        footers: baseFooter,
        children: buildAnswerKeyNodes(mcqs, setCode, font, halfPt, false),
      });
    }
  }

  const doc = new Document({
    creator: 'Rajshahi Edu Hub — প্রশ্নপত্র জেনারেটর',
    title: paper.title,
    sections: docxSections as ConstructorParameters<typeof Document>[0]['sections'],
  });

  const blob = await Packer.toBlob(doc);
  const tag = isA3Booklet ? 'A3_Booklet' : effectiveLayout.toUpperCase();
  const safeName = `${paper.subject}_${paper.classLevel}_${tag}${setCode ? `_Set-${setCode}` : ''}`
    .replace(/[\\/:*?"<>|\s]+/g, '_')
    .slice(0, 64);
  await saveBlobFile(blob, `${safeName}.docx`, paper.title);
}
