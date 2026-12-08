import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  ImageRun,
  NumberFormat,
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
import { parseHtmlToBlocks } from './docBlocks.js';
import { renderMermaidDiagramsToAssets } from './mermaidRenderer.js';

// Twips helpers (1 inch = 1440 twips; A4 = 210mm x 297mm = 11906 x 16838 twips)
const A4_WIDTH_TWIPS = 11906;
const A4_HEIGHT_TWIPS = 16838;
const MARGIN_1_INCH = 1440;
const MARGIN_1_5_INCH = 2160;
const LINE_1_5 = 360; // 240 * 1.5
const LINE_1_0 = 240; // 240 * 1.0

// Half-points helpers (pt * 2)
const PT_16 = 32;
const PT_14 = 28;
const PT_12 = 24;
const PT_10_5 = 21;

function makePageFooter(fontName) {
  return new Footer({
    children: [
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [
          new TextRun({
            children: [PageNumber.CURRENT],
            font: fontName,
            size: PT_10_5,
          }),
        ],
      }),
    ],
  });
}

function buildFrontMatterChildren(doc, fontName) {
  const fm = doc.frontMatter || {};
  const children = [];

  // Page i: Title / Cover Page
  children.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 720, after: 240, line: LINE_1_5 },
      children: [
        new TextRun({
          text: (fm.institution || 'ACADEMIC INSTITUTION').toUpperCase(),
          font: fontName,
          size: PT_14,
          bold: true,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 600, line: LINE_1_5 },
      children: [
        new TextRun({
          text: fm.department || 'Department of Computer Science & Engineering',
          font: fontName,
          size: PT_12,
          bold: true,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 480, after: 240, line: LINE_1_5 },
      children: [
        new TextRun({
          text: (fm.documentTitle || doc.title || 'PROJECT REPORT').toUpperCase(),
          font: fontName,
          size: PT_16,
          bold: true,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 360, line: LINE_1_5 },
      children: [
        new TextRun({
          text: `ON\n"${(fm.projectName || doc.title || '').toUpperCase()}"`,
          font: fontName,
          size: PT_14,
          bold: true,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 600, line: LINE_1_5 },
      children: [
        new TextRun({
          text: fm.subtitle || 'Submitted in partial fulfillment of academic requirements',
          font: fontName,
          size: PT_12,
          italics: true,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 480, after: 120, line: LINE_1_5 },
      children: [
        new TextRun({
          text: `Submitted by: ${fm.authorName || 'Student Name'} (${fm.rollNumber || 'Roll No'})`,
          font: fontName,
          size: PT_12,
          bold: true,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 480, line: LINE_1_5 },
      children: [
        new TextRun({
          text: `Under the Guidance of: ${fm.guideName || 'Faculty Guide'}`,
          font: fontName,
          size: PT_12,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 480, line: LINE_1_5 },
      children: [
        new TextRun({
          text: `Academic Year: ${fm.academicYear || '2026-2027'}`,
          font: fontName,
          size: PT_12,
          bold: true,
        }),
      ],
    })
  );

  // Page ii: Abstract & Front Lists
  children.push(
    new Paragraph({
      pageBreakBefore: true,
      alignment: AlignmentType.CENTER,
      spacing: { after: 240, line: LINE_1_5 },
      children: [
        new TextRun({
          text: 'ABSTRACT',
          font: fontName,
          size: PT_16,
          bold: true,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.JUSTIFIED,
      spacing: { after: 360, line: LINE_1_5 },
      children: [
        new TextRun({
          text: fm.abstract || 'TODO: student to confirm abstract.',
          font: fontName,
          size: PT_12,
        }),
      ],
    })
  );

  // Page iii: Table of Contents / List of Figures
  children.push(
    new Paragraph({
      pageBreakBefore: true,
      alignment: AlignmentType.CENTER,
      spacing: { after: 240, line: LINE_1_5 },
      children: [
        new TextRun({
          text: 'TABLE OF CONTENTS',
          font: fontName,
          size: PT_16,
          bold: true,
        }),
      ],
    })
  );

  return children;
}

function buildMainContentChildren(blocks, fontName, diagramAssets) {
  const children = [];
  let isFirstChapter = true;

  for (const block of blocks) {
    if (block.type === 'chapter') {
      children.push(
        new Paragraph({
          pageBreakBefore: !isFirstChapter,
          alignment: AlignmentType.CENTER,
          spacing: { before: 120, after: 240, line: LINE_1_5 },
          children: [
            new TextRun({
              text: block.text.toUpperCase(),
              font: fontName,
              size: PT_16,
              bold: true,
            }),
          ],
        })
      );
      isFirstChapter = false;
    } else if (block.type === 'section') {
      children.push(
        new Paragraph({
          alignment: AlignmentType.LEFT,
          spacing: { before: 220, after: 120, line: LINE_1_5 },
          children: [
            new TextRun({
              text: block.text,
              font: fontName,
              size: PT_14,
              bold: true,
            }),
          ],
        })
      );
    } else if (block.type === 'subsection') {
      children.push(
        new Paragraph({
          alignment: AlignmentType.LEFT,
          spacing: { before: 160, after: 100, line: LINE_1_5 },
          children: [
            new TextRun({
              text: block.text,
              font: fontName,
              size: PT_12,
              bold: true,
            }),
          ],
        })
      );
    } else if (block.type === 'paragraph') {
      children.push(
        new Paragraph({
          alignment: AlignmentType.JUSTIFIED,
          spacing: { after: 140, line: LINE_1_5 },
          children: [
            new TextRun({
              text: block.text,
              font: fontName,
              size: PT_12,
            }),
          ],
        })
      );
    } else if (block.type === 'caption') {
      children.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 80, after: 200, line: LINE_1_0 },
          children: [
            new TextRun({
              text: block.text,
              font: fontName,
              size: PT_10_5,
            }),
          ],
        })
      );
    } else if (block.type === 'bullets') {
      (block.items || []).forEach((item, idx) => {
        children.push(
          new Paragraph({
            alignment: AlignmentType.JUSTIFIED,
            indent: { left: 480, hanging: 240 },
            spacing: { after: 80, line: LINE_1_5 },
            children: [
              new TextRun({
                text: `${block.ordered ? `${idx + 1}.` : '•'} ${item}`,
                font: fontName,
                size: PT_12,
              }),
            ],
          })
        );
      });
    } else if (block.type === 'code') {
      const codeLines = String(block.code || '').split('\n');
      children.push(
        new Paragraph({
          alignment: AlignmentType.LEFT,
          spacing: { before: 100, after: 120, line: LINE_1_0 },
          shading: { type: ShadingType.CLEAR, fill: 'F4F6FA' },
          border: {
            top: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
            bottom: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
            left: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
            right: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
          },
          children: codeLines.flatMap((line, idx) => [
            new TextRun({
              text: line || ' ',
              font: 'Courier New',
              size: PT_10_5,
            }),
            ...(idx < codeLines.length - 1 ? [new TextRun({ break: 1 })] : []),
          ]),
        })
      );
    } else if (block.type === 'figure') {
      const asset = block._renderKey ? diagramAssets.get(block._renderKey) : null;
      if (asset?.pngBuffer) {
        const maxWidthPx = 520;
        const scale = Math.min(1, maxWidthPx / Math.max(asset.width || 520, 1));
        const targetW = Math.round((asset.width || 520) * scale);
        const targetH = Math.round((asset.height || 300) * scale);
        children.push(
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 140, after: 80 },
            children: [
              new ImageRun({
                data: asset.pngBuffer,
                transformation: { width: targetW, height: targetH },
                type: 'png',
              }),
            ],
          })
        );
      } else {
        const lines = String(block.mermaid || '').split('\n');
        children.push(
          new Paragraph({
            alignment: AlignmentType.LEFT,
            spacing: { before: 100, after: 100, line: LINE_1_0 },
            shading: { type: ShadingType.CLEAR, fill: 'F8FAFC' },
            children: [
              new TextRun({
                text: `[${block.title || 'Mermaid Diagram'}]\n`,
                font: fontName,
                size: PT_10_5,
                bold: true,
              }),
              ...lines.flatMap((l, idx) => [
                new TextRun({ text: l, font: 'Courier New', size: PT_10_5 }),
                ...(idx < lines.length - 1 ? [new TextRun({ break: 1 })] : []),
              ]),
            ],
          })
        );
      }
    } else if (block.type === 'table') {
      const headers = block.headers || [];
      const rows = block.rows || [];
      const tableRows = [];

      if (headers.length > 0) {
        tableRows.push(
          new TableRow({
            tableHeader: true,
            children: headers.map(
              (h) =>
                new TableCell({
                  shading: { type: ShadingType.CLEAR, fill: 'EEF2FF' },
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.LEFT,
                      spacing: { line: LINE_1_0, before: 60, after: 60 },
                      children: [
                        new TextRun({
                          text: String(h),
                          font: fontName,
                          size: PT_10_5,
                          bold: true,
                        }),
                      ],
                    }),
                  ],
                })
            ),
          })
        );
      }

      for (const row of rows) {
        tableRows.push(
          new TableRow({
            children: row.map(
              (cell) =>
                new TableCell({
                  children: [
                    new Paragraph({
                      alignment: AlignmentType.LEFT,
                      spacing: { line: LINE_1_0, before: 50, after: 50 },
                      children: [
                        new TextRun({
                          text: String(cell ?? ''),
                          font: fontName,
                          size: PT_10_5,
                        }),
                      ],
                    }),
                  ],
                })
            ),
          })
        );
      }

      if (tableRows.length > 0) {
        children.push(
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: tableRows,
          })
        );
        children.push(new Paragraph({ spacing: { after: 60 }, children: [] }));
      }
    }
  }

  return children;
}

export async function exportDocumentToDocx(docRecord) {
  const fontName = docRecord.fontFamily === 'Arial' ? 'Arial' : 'Times New Roman';
  const blocks = parseHtmlToBlocks(docRecord.htmlContent || '', docRecord.diagrams || {});
  const diagramAssets = await renderMermaidDiagramsToAssets(blocks);

  const chapterHeadings = blocks.filter((b) => b.type === 'chapter').map((b) => b.text);
  const frontChildren = buildFrontMatterChildren(docRecord, fontName);
  for (const ch of chapterHeadings) {
    frontChildren.push(
      new Paragraph({
        alignment: AlignmentType.LEFT,
        spacing: { after: 100, line: LINE_1_5 },
        children: [new TextRun({ text: `• ${ch}`, font: fontName, size: PT_12 })],
      })
    );
  }
  if ((docRecord.frontMatter?.listOfFigures || []).length > 0) {
    frontChildren.push(
      new Paragraph({
        alignment: AlignmentType.LEFT,
        spacing: { before: 240, after: 120, line: LINE_1_5 },
        children: [
          new TextRun({ text: 'LIST OF FIGURES', font: fontName, size: PT_14, bold: true }),
        ],
      })
    );
    for (const fig of docRecord.frontMatter.listOfFigures) {
      frontChildren.push(
        new Paragraph({
          alignment: AlignmentType.LEFT,
          spacing: { after: 80, line: LINE_1_5 },
          children: [new TextRun({ text: fig, font: fontName, size: PT_12 })],
        })
      );
    }
  }

  const mainChildren = buildMainContentChildren(blocks, fontName, diagramAssets);
  if (mainChildren.length === 0) {
    mainChildren.push(
      new Paragraph({
        children: [new TextRun({ text: 'Empty document draft.', font: fontName, size: PT_12 })],
      })
    );
  }

  const pagePropsBase = {
    page: {
      size: { width: A4_WIDTH_TWIPS, height: A4_HEIGHT_TWIPS },
      margin: {
        top: MARGIN_1_INCH,
        bottom: MARGIN_1_INCH,
        right: MARGIN_1_INCH,
        left: MARGIN_1_5_INCH,
      },
    },
  };

  const wordDoc = new Document({
    sections: [
      {
        properties: {
          ...pagePropsBase,
          page: {
            ...pagePropsBase.page,
            pageNumbers: { start: 1, formatType: NumberFormat.LOWER_ROMAN },
          },
        },
        footers: {
          default: makePageFooter(fontName),
        },
        children: frontChildren,
      },
      {
        properties: {
          type: SectionType.NEXT_PAGE,
          ...pagePropsBase,
          page: {
            ...pagePropsBase.page,
            pageNumbers: { start: 1, formatType: NumberFormat.DECIMAL },
          },
        },
        footers: {
          default: makePageFooter(fontName),
        },
        children: mainChildren,
      },
    ],
  });

  return Packer.toBuffer(wordDoc);
}
