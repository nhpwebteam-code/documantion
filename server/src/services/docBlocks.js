export const ACADEMIC_FORMAT_SPEC = {
  paperSize: 'A4',
  margins: {
    top: '1in',
    bottom: '1in',
    right: '1in',
    left: '1.5in',
  },
  fonts: ['Times New Roman', 'Arial'],
  defaultFont: 'Times New Roman',
  lineSpacing: {
    body: 1.5,
    table: 1.0,
    code: 1.0,
  },
  elements: [
    { element: 'Chapter heading (e.g., "1. INTRODUCTION")', fontSizePt: 16, style: 'Bold, uppercase', alignment: 'Centered', pageBreakBefore: true },
    { element: 'Section heading (e.g., "1.1 Overview")', fontSizePt: 14, style: 'Bold', alignment: 'Left' },
    { element: 'Sub-section heading (e.g., "1.1.1 Scope")', fontSizePt: 12, style: 'Bold', alignment: 'Left' },
    { element: 'Body text', fontSizePt: 12, style: 'Regular', alignment: 'Justified' },
    { element: 'Code snippets', fontSizePt: 10.5, style: 'Monospace (Courier New)', alignment: 'Left' },
    { element: 'Figure and table captions', fontSizePt: 10.5, style: 'Regular', alignment: 'Centered' },
  ],
  pageNumbering: {
    position: 'Bottom center',
    frontPages: 'Roman numerals (i, ii, iii)',
    mainContent: 'Arabic numerals (1, 2, 3)',
  },
};

export function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function decodeHtml(str = '') {
  return String(str)
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

export function stripTags(html = '') {
  return decodeHtml(String(html).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());
}

export function chaptersToHtml(chapters = []) {
  const chunks = [];
  for (const ch of chapters) {
    chunks.push(`<h1>${escapeHtml(ch.heading.toUpperCase())}</h1>`);
    for (const block of ch.blocks || []) {
      if (block.type === 'section') {
        chunks.push(`<h2>${escapeHtml(block.text)}</h2>`);
      } else if (block.type === 'subsection') {
        chunks.push(`<h3>${escapeHtml(block.text)}</h3>`);
      } else if (block.type === 'paragraph') {
        chunks.push(`<p>${escapeHtml(block.text)}</p>`);
      } else if (block.type === 'bullets') {
        chunks.push('<ul>');
        for (const item of block.items || []) {
          chunks.push(`<li><p>${escapeHtml(item)}</p></li>`);
        }
        chunks.push('</ul>');
      } else if (block.type === 'code') {
        chunks.push(`<pre><code>${escapeHtml(block.code || '')}</code></pre>`);
        if (block.caption) {
          chunks.push(`<p data-caption="true">${escapeHtml(block.caption)}</p>`);
        }
      } else if (block.type === 'table') {
        chunks.push('<table><thead><tr>');
        for (const h of block.headers || []) {
          chunks.push(`<th><p>${escapeHtml(h)}</p></th>`);
        }
        chunks.push('</tr></thead><tbody>');
        for (const row of block.rows || []) {
          chunks.push('<tr>');
          for (const cell of row) {
            chunks.push(`<td><p>${escapeHtml(cell)}</p></td>`);
          }
          chunks.push('</tr>');
        }
        chunks.push('</tbody></table>');
        if (block.caption) {
          chunks.push(`<p data-caption="true">${escapeHtml(block.caption)}</p>`);
        }
      } else if (block.type === 'figure') {
        chunks.push(
          `<blockquote data-diagram-key="${escapeHtml(block.diagramKey || 'architecture')}"><p><strong>[${escapeHtml(
            block.title || 'Diagram'
          )}]</strong></p><pre><code>${escapeHtml(block.mermaid || '')}</code></pre></blockquote>`
        );
        if (block.caption) {
          chunks.push(`<p data-caption="true">${escapeHtml(block.caption)}</p>`);
        }
      }
    }
  }
  return chunks.join('\n');
}

/**
 * Parses TipTap HTML back into structured academic document blocks so edits
 * made in the TipTap editor are faithfully exported to .docx and .pdf.
 */
export function parseHtmlToBlocks(html = '', diagrams = {}) {
  const blocks = [];
  const tokenRegex =
    /<(h1|h2|h3|ul|ol|table|pre|blockquote|p)([^>]*)>([\s\S]*?)<\/\1>/gi;

  let match;
  while ((match = tokenRegex.exec(html)) !== null) {
    const tag = match[1].toLowerCase();
    const attrs = match[2] || '';
    const inner = match[3] || '';

    if (tag === 'h1') {
      const text = stripTags(inner).toUpperCase();
      if (text) blocks.push({ type: 'chapter', text });
    } else if (tag === 'h2') {
      const text = stripTags(inner);
      if (text) blocks.push({ type: 'section', text });
    } else if (tag === 'h3') {
      const text = stripTags(inner);
      if (text) blocks.push({ type: 'subsection', text });
    } else if (tag === 'p') {
      const text = stripTags(inner);
      if (!text) continue;
      const isCaption =
        /data-caption\s*=\s*["']true["']/i.test(attrs) ||
        /^(Figure|Table|Listing)\s+\d+/i.test(text);
      blocks.push({ type: isCaption ? 'caption' : 'paragraph', text });
    } else if (tag === 'ul' || tag === 'ol') {
      const items = [];
      const liRegex = /<li[^>]*>([\s\S]*?)<\/li>/gi;
      let li;
      while ((li = liRegex.exec(inner)) !== null) {
        const txt = stripTags(li[1]);
        if (txt) items.push(txt);
      }
      if (items.length > 0) {
        blocks.push({ type: 'bullets', ordered: tag === 'ol', items });
      }
    } else if (tag === 'pre') {
      const code = decodeHtml(inner.replace(/<\/?code[^>]*>/gi, '')).trim();
      if (code) blocks.push({ type: 'code', code });
    } else if (tag === 'blockquote') {
      const keyMatch = /data-diagram-key\s*=\s*["']([^"']+)["']/i.exec(attrs);
      const diagramKey = keyMatch ? keyMatch[1] : null;
      const codeMatch = /<code[^>]*>([\s\S]*?)<\/code>/i.exec(inner);
      const mermaidCode = codeMatch
        ? decodeHtml(codeMatch[1]).trim()
        : diagramKey && diagrams[diagramKey]?.code
        ? diagrams[diagramKey].code
        : '';
      if (mermaidCode) {
        blocks.push({
          type: 'figure',
          diagramKey: diagramKey || 'diagram',
          title: (diagramKey && diagrams[diagramKey]?.title) || 'System Diagram',
          mermaid: mermaidCode,
        });
      } else {
        const text = stripTags(inner);
        if (text) blocks.push({ type: 'paragraph', text });
      }
    } else if (tag === 'table') {
      const rows = [];
      const trRegex = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
      let tr;
      while ((tr = trRegex.exec(inner)) !== null) {
        const cells = [];
        const cellRegex = /<(th|td)[^>]*>([\s\S]*?)<\/\1>/gi;
        let c;
        while ((c = cellRegex.exec(tr[1])) !== null) {
          cells.push(stripTags(c[2]));
        }
        if (cells.length > 0) rows.push(cells);
      }
      if (rows.length > 0) {
        blocks.push({
          type: 'table',
          headers: rows[0],
          rows: rows.slice(1),
        });
      }
    }
  }

  return blocks;
}

export function extractTodoMarkers(htmlOrText = '') {
  const plain = stripTags(htmlOrText);
  const lines = htmlOrText
    .replace(/<[^>]+>/g, '\n')
    .split('\n')
    .map((l) => decodeHtml(l).trim())
    .filter(Boolean);
  const todos = [];
  for (const line of lines) {
    if (/TODO:\s*student to confirm/i.test(line)) {
      todos.push(line);
    }
  }
  if (todos.length === 0 && /TODO:\s*student to confirm/i.test(plain)) {
    todos.push('TODO: student to confirm');
  }
  return Array.from(new Set(todos));
}
