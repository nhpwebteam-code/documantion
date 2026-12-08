import PptxGenJS from 'pptxgenjs';
import { parseHtmlToBlocks } from './docBlocks.js';
import { renderMermaidDiagramsToAssets } from './mermaidRenderer.js';

export async function exportDocumentToPptx(docRecord) {
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';
  pptx.title = docRecord.title || 'Project Presentation';

  const fm = docRecord.frontMatter || {};
  const blocks = parseHtmlToBlocks(docRecord.htmlContent || '', docRecord.diagrams || {});
  const diagramAssets = await renderMermaidDiagramsToAssets(blocks);

  // Slide 1: Cover Slide (Obsidian & Orange theme)
  const cover = pptx.addSlide();
  cover.background = { color: '0B0B0F' };
  cover.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 0.22, h: 7.5, fill: { color: 'F97316' } });
  cover.addText((fm.institution || 'ACADEMIC PROJECT PRESENTATION').toUpperCase(), {
    x: 0.7,
    y: 0.7,
    w: 11.5,
    fontSize: 13,
    bold: true,
    color: 'FB923C',
  });
  cover.addText(fm.projectName || docRecord.title || 'Project Presentation', {
    x: 0.7,
    y: 1.9,
    w: 11.5,
    fontSize: 34,
    bold: true,
    color: 'FFFFFF',
  });
  cover.addText(fm.abstract ? fm.abstract.slice(0, 260) + (fm.abstract.length > 260 ? '...' : '') : '', {
    x: 0.7,
    y: 3.3,
    w: 11.5,
    fontSize: 14,
    color: 'D4D4D8',
  });
  cover.addText(
    `Submitted by: ${fm.authorName || 'Student'} (${fm.rollNumber || ''})  |  Guide: ${fm.guideName || 'Faculty'}  |  ${fm.academicYear || '2026-2027'}`,
    {
      x: 0.7,
      y: 6.4,
      w: 11.5,
      fontSize: 12,
      color: 'A1A1AA',
    }
  );

  // Group blocks by section (or chapter) into clean slides
  const slides = [];
  let current = null;

  for (const b of blocks) {
    if (b.type === 'section' || b.type === 'chapter' || b.type === 'subsection') {
      if (current && (current.texts.length > 0 || current.figure || current.table)) {
        slides.push(current);
      }
      current = { title: b.text, texts: [], figure: null, table: null };
    } else if (current) {
      if (b.type === 'paragraph') {
        current.texts.push(b.text);
      } else if (b.type === 'bullets') {
        current.texts.push(...(b.items || []).slice(0, 5));
      } else if (b.type === 'figure' && !current.figure) {
        current.figure = b;
      } else if (b.type === 'table' && !current.table) {
        current.table = b;
      }
    }
  }
  if (current && (current.texts.length > 0 || current.figure || current.table)) {
    slides.push(current);
  }

  for (const s of slides.slice(0, 14)) {
    const slide = pptx.addSlide();
    slide.background = { color: 'FFFFFF' };
    slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 13.33, h: 0.85, fill: { color: '0B0B0F' } });
    slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0.85, w: 13.33, h: 0.06, fill: { color: 'F97316' } });
    slide.addText(s.title, {
      x: 0.6,
      y: 0.16,
      w: 12.1,
      h: 0.55,
      fontSize: 20,
      bold: true,
      color: 'FFFFFF',
    });

    if (s.figure) {
      const asset = s.figure._renderKey ? diagramAssets.get(s.figure._renderKey) : null;
      const bodyText = s.texts.join('\n\n').slice(0, 500);
      if (bodyText) {
        slide.addText(bodyText, {
          x: 0.6,
          y: 1.2,
          w: 4.5,
          h: 5.5,
          fontSize: 13,
          color: '27272A',
          valign: 'top',
        });
      }
      if (asset?.pngBuffer) {
        const b64 = `data:image/png;base64,${asset.pngBuffer.toString('base64')}`;
        slide.addImage({
          data: b64,
          x: bodyText ? 5.3 : 1.5,
          y: 1.2,
          w: bodyText ? 7.4 : 10.3,
          h: 5.5,
          sizing: { type: 'contain', w: bodyText ? 7.4 : 10.3, h: 5.5 },
        });
      }
    } else if (s.table) {
      const rows = [
        (s.table.headers || []).map((h) => ({ text: String(h), options: { bold: true, fill: 'FFF7ED', color: '9A3412' } })),
        ...(s.table.rows || []).slice(0, 8).map((r) => r.map((c) => ({ text: String(c ?? '') }))),
      ];
      slide.addTable(rows, {
        x: 0.6,
        y: 1.3,
        w: 12.1,
        fontSize: 11,
        border: { pt: 1, color: 'CBD5E1' },
      });
    } else {
      const textItems = s.texts.slice(0, 6).map((t) => ({
        text: t,
        options: { bullet: s.texts.length > 1, breakLine: true, paraSpaceAfter: 10 },
      }));
      slide.addText(textItems, {
        x: 0.7,
        y: 1.3,
        w: 11.9,
        h: 5.6,
        fontSize: 15,
        color: '18181B',
        valign: 'top',
      });
    }
  }

  return pptx.write({ outputType: 'nodebuffer' });
}
