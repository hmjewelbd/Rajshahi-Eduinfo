import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Packer,
  PageBreak,
  Paragraph,
  SectionType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { toBengaliDigits, type GeneratedQuestion, type QuestionPaper } from '../types';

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

const THIN_BLACK_BORDER = {
  top: { style: BorderStyle.SINGLE, size: 4, color: '333333' },
  bottom: { style: BorderStyle.SINGLE, size: 4, color: '333333' },
  left: { style: BorderStyle.SINGLE, size: 4, color: '333333' },
  right: { style: BorderStyle.SINGLE, size: 4, color: '333333' },
};

function buildQuestionParagraphs(
  q: GeneratedQuestion,
  font: ReturnType<typeof runFont>,
  halfPt: number,
  columnLayout: 1 | 2,
  showAnswersInline: boolean
): (Paragraph | Table)[] {
  const nodes: (Paragraph | Table)[] = [];
  const isMcq = q.type === 'mcq' && Array.isArray(q.options) && q.options.length > 0;
  const lineSpacing = Math.round(halfPt * 13.5);

  // Shared-stem notice or উদ্দীপক box before question
  if (q.stem && q.stem.trim()) {
    nodes.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: [
              new TableCell({
                borders: THIN_BLACK_BORDER,
                margins: { top: 45, bottom: 45, left: 90, right: 90 },
                children: [
                  new Paragraph({
                    spacing: { before: 0, after: 0, line: lineSpacing },
                    children: [
                      new TextRun({
                        text: q.stem.trim(),
                        font,
                        size: Math.max(halfPt - 1, 14),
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
  }

  // Question line (handles multi-line i, ii, iii statements nicely!)
  const qLines = q.question.split('\n').map((l) => l.trim()).filter(Boolean);
  const firstLine = qLines[0] || q.question;
  nodes.push(
    new Paragraph({
      keepNext: true,
      spacing: { before: 65, after: 20, line: lineSpacing },
      children: [
        new TextRun({
          text: `${toBengaliDigits(q.number)}। `,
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
        indent: { left: 260 },
        spacing: { before: 0, after: 15, line: lineSpacing },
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

  // Smart MCQ option table (4-in-1-row or 2x2 or stacked)
  if (isMcq && q.options) {
    const maxLen = Math.max(...q.options.map((o) => o.trim().length), 0);
    const use4Col =
      (columnLayout === 1 && maxLen <= 14) || (columnLayout === 2 && maxLen <= 7);
    const use2Col = !use4Col && ((columnLayout === 1 && maxLen <= 32) || (columnLayout === 2 && maxLen <= 22));

    const optSize = Math.max(halfPt - 1, 14);
    const makeCell = (opt: string, idx: number, widthPct: number) => {
      const isRight = showAnswersInline && opt.trim() === q.answer.trim();
      return new TableCell({
        width: { size: widthPct, type: WidthType.PERCENTAGE },
        borders: NO_BORDER,
        margins: { top: 10, bottom: 10, left: 30, right: 30 },
        children: [
          new Paragraph({
            spacing: { before: 0, after: 0, line: Math.round(optSize * 13) },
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
            indent: { left: 260 },
            spacing: { before: 0, after: 10, line: lineSpacing },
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

  // Creative CQ sub-questions
  if (Array.isArray(q.subQuestions) && q.subQuestions.length > 0) {
    q.subQuestions.forEach((sq) => {
      nodes.push(
        new Paragraph({
          indent: { left: 260 },
          spacing: { before: 15, after: 15, line: lineSpacing },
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
        indent: { left: 260 },
        spacing: { before: 15, after: 40, line: lineSpacing },
        children: [
          new TextRun({
            text: 'উত্তর: ',
            bold: true,
            italics: true,
            font,
            size: Math.max(halfPt - 2, 14),
          }),
          new TextRun({
            text: q.answer,
            italics: true,
            font,
            size: Math.max(halfPt - 2, 14),
          }),
        ],
      })
    );
  }

  return nodes;
}

function buildSectionHeading(
  text: string,
  font: ReturnType<typeof runFont>,
  halfPt: number
): Paragraph {
  return new Paragraph({
    alignment: AlignmentType.CENTER,
    keepNext: true,
    spacing: { before: 120, after: 60 },
    border: {
      top: { style: BorderStyle.SINGLE, size: 6, color: '111111', space: 2 },
      bottom: { style: BorderStyle.SINGLE, size: 6, color: '111111', space: 2 },
    },
    children: [
      new TextRun({
        text,
        bold: true,
        font,
        size: halfPt,
      }),
    ],
  });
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
      spacing: { before: answerKeyNewPage ? 0 : 140, after: 60 },
      border: {
        top: { style: BorderStyle.SINGLE, size: 8, color: '111111', space: 4 },
      },
      children: [
        new TextRun({
          text: `উত্তরমালা ${setCode ? `(সেট: ${setCode})` : ''}`,
          bold: true,
          font,
          size: halfPt + 1,
        }),
      ],
    })
  );

  const colsPerRow = 10;
  const rows: TableRow[] = [];
  for (let i = 0; i < mcqs.length; i += colsPerRow) {
    const slice = mcqs.slice(i, i + colsPerRow);
    const cells = slice.map(
      (q) =>
        new TableCell({
          width: { size: 100 / colsPerRow, type: WidthType.PERCENTAGE },
          borders: THIN_BLACK_BORDER,
          margins: { top: 30, bottom: 30, left: 25, right: 25 },
          children: [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { before: 0, after: 0 },
              children: [
                new TextRun({
                  text: `${toBengaliDigits(q.number)}. ${getCorrectOptLabel(q)}`,
                  bold: true,
                  font,
                  size: Math.max(halfPt - 2, 14),
                }),
              ],
            }),
          ],
        })
    );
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
    width: 11906, // A4 width in twips
    height: 16838, // A4 height in twips
  };

  const baseFooter = footerNote?.trim()
    ? {
        default: new Footer({
          children: [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              border: {
                top: { style: BorderStyle.SINGLE, size: 4, color: '666666', space: 2 },
              },
              children: [
                new TextRun({
                  text: footerNote.trim(),
                  font,
                  size: 14,
                  color: '444444',
                }),
              ],
            }),
          ],
        }),
      }
    : undefined;

  // Header section (always full 1-column width)
  const headerChildren: (Paragraph | Table)[] = [];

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
                  alignment: AlignmentType.LEFT,
                  spacing: { before: 0, after: 0 },
                  children: subjectCode?.trim()
                    ? [
                        new TextRun({
                          text: `বিষয় কোড: ${subjectCode.trim()}`,
                          bold: true,
                          font,
                          size: Math.max(halfPt - 2, 15),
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
                  spacing: { before: 0, after: 15 },
                  children: paper.institutionHeader
                    ? [
                        new TextRun({
                          text: paper.institutionHeader,
                          bold: true,
                          font,
                          size: halfPt + 4,
                        }),
                      ]
                    : [],
                }),
              ],
            }),
            new TableCell({
              width: { size: 22, type: WidthType.PERCENTAGE },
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
                          border: { style: BorderStyle.SINGLE, size: 6, color: '111111', space: 2 },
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
      spacing: { before: 15, after: 20 },
      children: [
        new TextRun({
          text: paper.title,
          bold: true,
          font,
          size: halfPt + 6,
        }),
      ],
    })
  );

  headerChildren.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 30 },
      children: [
        new TextRun({
          text: `শ্রেণি: ${paper.classLevel}  |  বিষয়: ${paper.subject}${
            paper.topic ? `  |  অধ্যায়: ${paper.topic}` : ''
          }`,
          font,
          size: Math.max(halfPt - 1, 16),
        }),
      ],
    })
  );

  headerChildren.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: {
        top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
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
              margins: { bottom: 40 },
              children: [
                new Paragraph({
                  alignment: AlignmentType.LEFT,
                  spacing: { before: 0, after: 0 },
                  children: [
                    new TextRun({
                      text: `সময়: ${paper.duration || '৩০ মিনিট'}`,
                      bold: true,
                      font,
                      size: Math.max(halfPt - 1, 16),
                    }),
                  ],
                }),
              ],
            }),
            new TableCell({
              width: { size: 50, type: WidthType.PERCENTAGE },
              borders: NO_BORDER,
              margins: { bottom: 40 },
              children: [
                new Paragraph({
                  alignment: AlignmentType.RIGHT,
                  spacing: { before: 0, after: 0 },
                  children: [
                    new TextRun({
                      text: `পূর্ণমান: ${toBengaliDigits(paper.totalMarks || paper.questions.length)}`,
                      bold: true,
                      font,
                      size: Math.max(halfPt - 1, 16),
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
        spacing: { before: 45, after: 40 },
        border: {
          bottom: { style: BorderStyle.DASHED, size: 4, color: '555555', space: 3 },
        },
        children: [
          new TextRun({
            text: 'নাম: ___________________________    রোল: _________    শাখা: _______    তারিখ: ___________',
            font,
            size: Math.max(halfPt - 2, 14),
          }),
        ],
      })
    );
  }

  headerChildren.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 35, after: 65 },
      children: [
        new TextRun({
          text: `[বিশেষ দ্রষ্টব্য: ডান পাশের সংখ্যা প্রশ্নের পূর্ণমান জ্ঞাপক। ${
            paper.instructions || 'সকল প্রশ্নের উত্তর দিতে হবে।'
          }]`,
          italics: true,
          font,
          size: Math.max(halfPt - 2, 14),
        }),
      ],
    })
  );

  const mcqQuestions = paper.questions.filter(
    (q) => q.type === 'mcq' && Array.isArray(q.options) && q.options.length > 0
  );
  const shortQuestions = paper.questions.filter((q) => q.type === 'short');
  const creativeQuestions = paper.questions.filter((q) => q.type === 'creative');

  const isMixed =
    [mcqQuestions.length > 0, shortQuestions.length > 0, creativeQuestions.length > 0].filter(
      Boolean
    ).length > 1;

  const questionChildren: (Paragraph | Table)[] = [];

  if (isMixed) {
    if (mcqQuestions.length > 0) {
      questionChildren.push(
        buildSectionHeading('ক বিভাগ: বহুনির্বাচনী প্রশ্ন (প্রতিটি প্রশ্নের মান ১)', font, halfPt)
      );
      mcqQuestions.forEach((q) =>
        questionChildren.push(...buildQuestionParagraphs(q, font, halfPt, columnLayout, false))
      );
    }
    if (shortQuestions.length > 0) {
      questionChildren.push(buildSectionHeading('খ বিভাগ: সংক্ষিপ্ত প্রশ্ন', font, halfPt));
      shortQuestions.forEach((q) =>
        questionChildren.push(
          ...buildQuestionParagraphs(q, font, halfPt, columnLayout, includeAnswerKey)
        )
      );
    }
    if (creativeQuestions.length > 0) {
      questionChildren.push(buildSectionHeading('গ বিভাগ: সৃজনশীল প্রশ্ন', font, halfPt));
      creativeQuestions.forEach((q) =>
        questionChildren.push(
          ...buildQuestionParagraphs(q, font, halfPt, columnLayout, includeAnswerKey)
        )
      );
    }
  } else {
    paper.questions.forEach((q) =>
      questionChildren.push(
        ...buildQuestionParagraphs(q, font, halfPt, columnLayout, includeAnswerKey && q.type !== 'mcq')
      )
    );
  }

  const sections: {
    properties: Record<string, unknown>;
    footers?: { default: Footer };
    children: (Paragraph | Table)[];
  }[] = [
    {
      properties: {
        page: {
          size: pageSize,
          margin: {
            top: marginTwip,
            right: marginTwip,
            bottom: marginTwip,
            left: marginTwip,
          },
        },
      },
      footers: baseFooter,
      children: headerChildren,
    },
    {
      properties: {
        type: SectionType.CONTINUOUS,
        page: {
          size: pageSize,
          margin: {
            top: marginTwip,
            right: marginTwip,
            bottom: marginTwip,
            left: marginTwip,
          },
        },
        ...(columnLayout === 2
          ? {
              column: {
                count: 2,
                space: 340,
                equalWidth: true,
                separate: true,
              },
            }
          : {}),
      },
      footers: baseFooter,
      children: questionChildren,
    },
  ];

  if (includeAnswerKey && mcqQuestions.length > 0) {
    sections.push({
      properties: {
        type: answerKeyNewPage ? SectionType.NEXT_PAGE : SectionType.CONTINUOUS,
        page: {
          size: pageSize,
          margin: {
            top: marginTwip,
            right: marginTwip,
            bottom: marginTwip,
            left: marginTwip,
          },
        },
      },
      footers: baseFooter,
      children: buildAnswerKeyNodes(mcqQuestions, setCode, font, halfPt, false),
    });
  }

  const doc = new Document({
    creator: 'রাজশাহী শিক্ষা প্রশ্নপত্র জেনারেটর',
    title: paper.title,
    sections: sections as ConstructorParameters<typeof Document>[0]['sections'],
  });

  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const safeName = `${paper.subject}_${paper.classLevel}${setCode ? `_Set-${setCode}` : ''}`
    .replace(/[\\/:*?"<>|\s]+/g, '_')
    .slice(0, 60);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${safeName}.docx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2500);
}
