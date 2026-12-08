import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { escapeHtml, parseHtmlToBlocks } from './docBlocks.js';
import { launchHeadlessBrowser, renderMermaidDiagramsToAssets } from './mermaidRenderer.js';

function toRoman(num) {
  const map = [
    [1000, 'm'],
    [900, 'cm'],
    [500, 'd'],
    [400, 'cd'],
    [100, 'c'],
    [90, 'xc'],
    [50, 'l'],
    [40, 'xl'],
    [10, 'x'],
    [9, 'ix'],
    [5, 'v'],
    [4, 'iv'],
    [1, 'i'],
  ];
  let n = Math.max(1, num);
  let out = '';
  for (const [val, sym] of map) {
    while (n >= val) {
      out += sym;
      n -= val;
    }
  }
  return out;
}

function buildAcademicCss(fontFamily) {
  const safeFont = fontFamily === 'Arial' ? 'Arial, Helvetica, sans-serif' : '"Times New Roman", Times, serif';
  return `
    @page {
      size: A4;
      margin: 1in 1in 1in 1.5in;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0;
      font-family: ${safeFont};
      font-size: 12pt;
      line-height: 1.5;
      color: #111827;
    }
    .front-page {
      page-break-after: always;
    }
    .front-page:last-child {
      page-break-after: auto;
    }
    .cover {
      text-align: center;
      padding-top: 36pt;
    }
    .chapter-heading {
      font-size: 16pt;
      font-weight: bold;
      text-transform: uppercase;
      text-align: center;
      line-height: 1.5;
      margin: 0 0 18pt 0;
      page-break-before: always;
      break-before: page;
    }
    .chapter-heading.first-chapter {
      page-break-before: auto;
      break-before: auto;
    }
    .section-heading {
      font-size: 14pt;
      font-weight: bold;
      text-align: left;
      line-height: 1.5;
      margin: 16pt 0 8pt 0;
    }
    .subsection-heading {
      font-size: 12pt;
      font-weight: bold;
      text-align: left;
      line-height: 1.5;
      margin: 12pt 0 6pt 0;
    }
    .body-text {
      font-size: 12pt;
      font-weight: normal;
      text-align: justify;
      line-height: 1.5;
      margin: 0 0 10pt 0;
    }
    ul, ol {
      font-size: 12pt;
      line-height: 1.5;
      text-align: justify;
      margin: 6pt 0 12pt 0;
      padding-left: 20pt;
    }
    li { margin-bottom: 4pt; }
    .code-snippet {
      font-family: "Courier New", Courier, monospace;
      font-size: 10.5pt;
      line-height: 1.0;
      text-align: left;
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 3pt;
      padding: 8pt 10pt;
      white-space: pre-wrap;
      word-break: break-word;
      margin: 8pt 0 6pt 0;
      page-break-inside: avoid;
    }
    .caption {
      font-size: 10.5pt;
      font-weight: normal;
      text-align: center;
      line-height: 1.2;
      margin: 4pt 0 14pt 0;
      color: #374151;
    }
    .figure-box {
      text-align: center;
      margin: 10pt 0 4pt 0;
      page-break-inside: avoid;
    }
    .figure-box svg {
      max-width: 100%;
      max-height: 360pt;
      height: auto;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 8pt 0 6pt 0;
      font-size: 10.5pt;
      line-height: 1.0;
    }
    th, td {
      border: 1px solid #94a3b8;
      padding: 5pt 6pt;
      text-align: left;
      vertical-align: top;
      line-height: 1.0;
    }
    th {
      background: #eef2ff;
      font-weight: bold;
    }
  `;
}

function buildFrontMatterHtml(docRecord, blocks) {
  const fm = docRecord.frontMatter || {};
  const css = buildAcademicCss(docRecord.fontFamily);
  const tocEntries = blocks.filter(
    (b) => b.type === 'chapter' || b.type === 'section' || b.type === 'subsection'
  );
  const tocItems = tocEntries
    .map((entry) => {
      if (entry.type === 'chapter') {
        return `<li style="font-weight:bold;margin-top:6pt;list-style:none;">${escapeHtml(entry.text)}</li>`;
      }
      if (entry.type === 'section') {
        return `<li style="margin-left:16pt;list-style:none;">${escapeHtml(entry.text)}</li>`;
      }
      return `<li style="margin-left:32pt;list-style:none;font-size:11pt;">${escapeHtml(entry.text)}</li>`;
    })
    .join('');
  const figItems = (fm.listOfFigures || []).map((f) => `<li>${escapeHtml(f)}</li>`).join('');

  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8" /><style>${css}</style></head>
<body>
  <div class="front-page cover">
    <p style="font-size:14pt;font-weight:bold;margin:20pt 0 6pt 0;">${escapeHtml((fm.institution || 'ACADEMIC INSTITUTION').toUpperCase())}</p>
    <p style="font-size:12pt;font-weight:bold;margin:0 0 48pt 0;">${escapeHtml(fm.department || 'Department of Computer Science & Engineering')}</p>
    <p style="font-size:16pt;font-weight:bold;margin:36pt 0 12pt 0;">${escapeHtml((fm.documentTitle || docRecord.title || 'PROJECT REPORT').toUpperCase())}</p>
    <p style="font-size:14pt;font-weight:bold;margin:0 0 24pt 0;">ON<br/>"${escapeHtml((fm.projectName || docRecord.title || '').toUpperCase())}"</p>
    <p style="font-size:12pt;font-style:italic;margin:0 0 48pt 0;">${escapeHtml(fm.subtitle || '')}</p>
    <p style="font-size:12pt;font-weight:bold;margin:24pt 0 8pt 0;">Submitted by: ${escapeHtml(fm.authorName || 'Student')} (${escapeHtml(fm.rollNumber || '')})</p>
    <p style="font-size:12pt;margin:0 0 36pt 0;">Under the Guidance of: ${escapeHtml(fm.guideName || '')}</p>
    <p style="font-size:12pt;font-weight:bold;margin:24pt 0 0 0;">Academic Year: ${escapeHtml(fm.academicYear || '2026-2027')}</p>
  </div>
  <div class="front-page">
    <h1 class="chapter-heading first-chapter">ABSTRACT</h1>
    <p class="body-text">${escapeHtml(fm.abstract || 'TODO: student to confirm abstract.')}</p>
  </div>
  <div class="front-page">
    <h1 class="chapter-heading first-chapter">TABLE OF CONTENTS</h1>
    <ul>${tocItems || '<li>1. INTRODUCTION</li>'}</ul>
    ${
      figItems
        ? `<h2 class="section-heading" style="margin-top:24pt;">LIST OF FIGURES</h2><ul>${figItems}</ul>`
        : ''
    }
  </div>
</body>
</html>`;
}

function buildMainContentHtml(docRecord, blocks, diagramAssets) {
  const css = buildAcademicCss(docRecord.fontFamily);
  let firstChapter = true;
  const bodyParts = [];

  for (const block of blocks) {
    if (block.type === 'chapter') {
      const cls = firstChapter ? 'chapter-heading first-chapter' : 'chapter-heading';
      firstChapter = false;
      bodyParts.push(`<h1 class="${cls}">${escapeHtml(block.text.toUpperCase())}</h1>`);
    } else if (block.type === 'section') {
      bodyParts.push(`<h2 class="section-heading">${escapeHtml(block.text)}</h2>`);
    } else if (block.type === 'subsection') {
      bodyParts.push(`<h3 class="subsection-heading">${escapeHtml(block.text)}</h3>`);
    } else if (block.type === 'paragraph') {
      bodyParts.push(`<p class="body-text">${escapeHtml(block.text)}</p>`);
    } else if (block.type === 'caption') {
      bodyParts.push(`<p class="caption">${escapeHtml(block.text)}</p>`);
    } else if (block.type === 'bullets') {
      const tag = block.ordered ? 'ol' : 'ul';
      bodyParts.push(
        `<${tag}>${(block.items || []).map((it) => `<li>${escapeHtml(it)}</li>`).join('')}</${tag}>`
      );
    } else if (block.type === 'code') {
      bodyParts.push(`<pre class="code-snippet">${escapeHtml(block.code || '')}</pre>`);
    } else if (block.type === 'figure') {
      const asset = block._renderKey ? diagramAssets.get(block._renderKey) : null;
      if (asset?.svg) {
        bodyParts.push(`<div class="figure-box">${asset.svg}</div>`);
      } else {
        bodyParts.push(
          `<pre class="code-snippet">[${escapeHtml(block.title || 'Diagram')}]\n${escapeHtml(
            block.mermaid || ''
          )}</pre>`
        );
      }
    } else if (block.type === 'table') {
      const ths = (block.headers || []).map((h) => `<th>${escapeHtml(h)}</th>`).join('');
      const trs = (block.rows || [])
        .map((r) => `<tr>${r.map((c) => `<td>${escapeHtml(c)}</td>`).join('')}</tr>`)
        .join('');
      bodyParts.push(`<table><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table>`);
    }
  }

  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8" /><style>${css}</style></head>
<body>
${bodyParts.join('\n')}
</body>
</html>`;
}

export async function exportDocumentToPdf(docRecord) {
  const blocks = parseHtmlToBlocks(docRecord.htmlContent || '', docRecord.diagrams || {});
  const diagramAssets = await renderMermaidDiagramsToAssets(blocks);

  const browser = await launchHeadlessBrowser();
  if (!browser) {
    throw new Error(
      'Headless browser (Edge/Chrome) not found. Set PUPPETEER_EXECUTABLE_PATH in server/.env to enable PDF export.'
    );
  }

  try {
    const page = await browser.newPage();

    // 1. Render Front Matter PDF
    await page.setContent(buildFrontMatterHtml(docRecord, blocks), { waitUntil: 'domcontentloaded' });
    const frontPdfBytes = await page.pdf({
      format: 'A4',
      printBackground: true,
      preferCSSPageSize: true,
    });

    // 2. Render Main Content PDF
    await page.setContent(buildMainContentHtml(docRecord, blocks, diagramAssets), {
      waitUntil: 'domcontentloaded',
    });
    const mainPdfBytes = await page.pdf({
      format: 'A4',
      printBackground: true,
      preferCSSPageSize: true,
    });

    // 3. Merge and stamp bottom-center Roman (i, ii, iii) & Arabic (1, 2, 3) page numbers
    const mergedPdf = await PDFDocument.create();
    const frontDoc = await PDFDocument.load(frontPdfBytes);
    const mainDoc = await PDFDocument.load(mainPdfBytes);
    const font = await mergedPdf.embedFont(
      docRecord.fontFamily === 'Arial' ? StandardFonts.Helvetica : StandardFonts.TimesRoman
    );

    const frontPages = await mergedPdf.copyPages(frontDoc, frontDoc.getPageIndices());
    frontPages.forEach((p, idx) => {
      const label = toRoman(idx + 1);
      const { width } = p.getSize();
      const textWidth = font.widthOfTextAtSize(label, 10.5);
      // Left margin is 1.5in (108pt), right margin is 1in (72pt) -> content center = 108 + (width - 180)/2
      const contentCenterX = 108 + (width - 180) / 2 - textWidth / 2;
      p.drawText(label, {
        x: contentCenterX,
        y: 34,
        size: 10.5,
        font,
        color: rgb(0.2, 0.23, 0.28),
      });
      mergedPdf.addPage(p);
    });

    const mainPages = await mergedPdf.copyPages(mainDoc, mainDoc.getPageIndices());
    mainPages.forEach((p, idx) => {
      const label = String(idx + 1);
      const { width } = p.getSize();
      const textWidth = font.widthOfTextAtSize(label, 10.5);
      const contentCenterX = 108 + (width - 180) / 2 - textWidth / 2;
      p.drawText(label, {
        x: contentCenterX,
        y: 34,
        size: 10.5,
        font,
        color: rgb(0.2, 0.23, 0.28),
      });
      mergedPdf.addPage(p);
    });

    const mergedBytes = await mergedPdf.save();
    return Buffer.from(mergedBytes);
  } finally {
    await browser.close().catch(() => {});
  }
}
