import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { env, resolveBrowserExecutable } from '../config/env.js';

const MERMAID_MIN_PATH = path.resolve(
  env.serverRoot,
  '../client/node_modules/mermaid/dist/mermaid.min.js'
);

let cachedMermaidScript = null;
function getMermaidScript() {
  if (cachedMermaidScript) return cachedMermaidScript;
  if (fs.existsSync(MERMAID_MIN_PATH)) {
    cachedMermaidScript = fs.readFileSync(MERMAID_MIN_PATH, 'utf8');
  }
  return cachedMermaidScript;
}

export async function launchHeadlessBrowser() {
  const executablePath = resolveBrowserExecutable();
  if (!executablePath) {
    return null;
  }
  return puppeteer.launch({
    executablePath,
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu'],
  });
}

export async function renderMermaidDiagramsToAssets(blocks = []) {
  const diagramBlocks = blocks.filter((b) => b.type === 'figure' && b.mermaid);
  const assets = new Map();
  if (diagramBlocks.length === 0) return assets;

  const mermaidScript = getMermaidScript();
  if (!mermaidScript) return assets;

  let browser = null;
  try {
    browser = await launchHeadlessBrowser();
    if (!browser) return assets;

    const page = await browser.newPage();
    await page.setViewport({ width: 1100, height: 800, deviceScaleFactor: 2 });

    await page.setContent(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    body { margin: 0; padding: 16px; background: #ffffff; font-family: Arial, sans-serif; }
    #stage { display: inline-block; background: #ffffff; padding: 12px; }
    svg { max-width: 960px; height: auto; }
  </style>
</head>
<body>
  <div id="stage"></div>
  <script>${mermaidScript}</script>
  <script>
    mermaid.initialize({ startOnLoad: false, theme: 'default', securityLevel: 'loose' });
    window.renderDiagram = async function(id, code) {
      const stage = document.getElementById('stage');
      stage.innerHTML = '';
      const { svg } = await mermaid.render(id, code);
      stage.innerHTML = svg;
      return svg;
    };
  </script>
</body>
</html>`, { waitUntil: 'domcontentloaded' });

    for (let i = 0; i < diagramBlocks.length; i++) {
      const block = diagramBlocks[i];
      const key = `${block.diagramKey || 'fig'}_${i}`;
      block._renderKey = key;
      try {
        const svg = await page.evaluate(
          (renderId, code) => window.renderDiagram(renderId, code),
          `mmd_${i}_${Date.now()}`,
          block.mermaid
        );
        const stageHandle = await page.$('#stage');
        const box = await stageHandle.boundingBox();
        const pngBuffer = await stageHandle.screenshot({ type: 'png' });
        assets.set(key, {
          svg,
          pngBuffer,
          width: Math.round(box?.width || 640),
          height: Math.round(box?.height || 360),
        });
      } catch {
        // Skip failed diagram render; exporter will fall back cleanly
      }
    }
  } catch {
    // Headless browser unavailable in sandbox or environment; fallback gracefully
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
  }

  return assets;
}
