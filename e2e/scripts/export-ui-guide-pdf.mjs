/**
 * Build docs/artifacts/ui-guide/AI-Portfolio-UI-Guide.pdf from index.html + screenshots.
 *
 * Full-page Playwright print hangs on tall screenshots — assemble with pdf-lib instead.
 *
 * Usage (after npm run test:guide):
 *   cd e2e
 *   npm run test:guide:pdf
 */
import { PDFDocument, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import os from 'node:os';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const GUIDE = path.join(ROOT, 'docs', 'artifacts', 'ui-guide');
const OUT = path.join(GUIDE, 'AI-Portfolio-UI-Guide.pdf');

const PAGE_W = 841.89; // A4 landscape
const PAGE_H = 595.28;
const M = 32;

const ink = rgb(0.043, 0.102, 0.29); // JARVIS navy
const muted = rgb(0.24, 0.31, 0.48);
const accent = rgb(0.102, 0.235, 1);

function decode(s) {
  return String(s)
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

function wrap(text, font, size, maxWidth) {
  const lines = [];
  let line = '';
  for (const ch of text) {
    const trial = line + ch;
    if (font.widthOfTextAtSize(trial, size) > maxWidth && line) {
      lines.push(line.trimEnd());
      line = ch === ' ' ? '' : ch;
    } else {
      line = trial;
    }
  }
  if (line.trim()) lines.push(line.trimEnd());
  return lines.length ? lines : [''];
}

function resolveThaiFonts() {
  const candidates = [];
  if (process.platform === 'win32') {
    const win = process.env.WINDIR || 'C:/Windows';
    candidates.push(
      [path.join(win, 'Fonts', 'LeelawUI.ttf'), path.join(win, 'Fonts', 'LeelaUIb.ttf')],
      [path.join(win, 'Fonts', 'segoeui.ttf'), path.join(win, 'Fonts', 'segoeuib.ttf')],
    );
  } else if (process.platform === 'darwin') {
    candidates.push(
      ['/System/Library/Fonts/Supplemental/Arial Unicode.ttf', '/System/Library/Fonts/Supplemental/Arial Unicode.ttf'],
    );
  } else {
    candidates.push(
      ['/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'],
      ['/usr/share/fonts/truetype/noto/NotoSansThai-Regular.ttf', '/usr/share/fonts/truetype/noto/NotoSansThai-Bold.ttf'],
    );
  }
  for (const [reg, bold] of candidates) {
    if (fs.existsSync(reg) && fs.existsSync(bold)) return { reg, bold };
  }
  throw new Error('No usable TTF found for PDF Thai/Latin text');
}

async function main() {
  const htmlPath = path.join(GUIDE, 'index.html');
  if (!fs.existsSync(htmlPath)) {
    throw new Error(`Missing ${htmlPath} — run npm run test:guide first`);
  }
  const html = fs.readFileSync(htmlPath, 'utf8');
  const { reg, bold } = resolveThaiFonts();

  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(fs.readFileSync(reg), { subset: true });
  const fontBold = await doc.embedFont(fs.readFileSync(bold), { subset: true });

  let page = doc.addPage([PAGE_W, PAGE_H]);
  let cursor = PAGE_H - M;

  function newPage() {
    page = doc.addPage([PAGE_W, PAGE_H]);
    cursor = PAGE_H - M;
  }

  function ensure(height) {
    if (cursor - height < M) newPage();
  }

  function drawLines(text, usedFont, size, color, gapAfter = 6) {
    const lines = wrap(text, usedFont, size, PAGE_W - M * 2);
    const lh = size * 1.4;
    for (const line of lines) {
      ensure(lh);
      page.drawText(line, { x: M, y: cursor - size, size, font: usedFont, color });
      cursor -= lh;
    }
    cursor -= gapAfter;
  }

  function maskMargins() {
    const white = rgb(1, 1, 1);
    page.drawRectangle({ x: 0, y: 0, width: PAGE_W, height: M, color: white });
    page.drawRectangle({ x: 0, y: PAGE_H - M, width: PAGE_W, height: M, color: white });
    page.drawRectangle({ x: 0, y: 0, width: M, height: PAGE_H, color: white });
    page.drawRectangle({ x: PAGE_W - M, y: 0, width: M, height: PAGE_H, color: white });
  }

  function drawImage(png) {
    const drawW = PAGE_W - M * 2;
    const scale = drawW / png.width;
    const drawH = png.height * scale;
    let consumed = 0;
    while (consumed < drawH - 0.5) {
      let available = cursor - M;
      if (available < 24) {
        newPage();
        available = cursor - M;
      }
      page.drawImage(png, {
        x: M,
        y: cursor + consumed - drawH,
        width: drawW,
        height: drawH,
      });
      const slice = Math.min(available, drawH - consumed);
      consumed += slice;
      cursor -= slice;
      maskMargins();
    }
  }

  const h1 = decode((html.match(/<h1>([^<]+)<\/h1>/) || [, 'AI Portfolio UI Guide'])[1]);
  const lede = decode((html.match(/<p class="lede">([\s\S]*?)<\/p>/) || [, ''])[1]);
  const pills = [...html.matchAll(/<span class="pill[^"]*">([^<]+)<\/span>/g)].map((m) => decode(m[1]));

  drawLines(h1, fontBold, 22, ink, 8);
  if (lede) drawLines(lede, font, 11, muted, 10);
  if (pills.length) drawLines(pills.join('   ·   '), font, 10, accent, 16);

  const tokenRe = /<h2>([^<]+)<\/h2>|<article class="card" id="([^"]+)">([\s\S]*?)<\/article>/g;
  for (const match of html.matchAll(tokenRe)) {
    if (match[1]) {
      cursor -= 8;
      drawLines(decode(match[1]), fontBold, 16, accent, 10);
      continue;
    }
    const body = match[3];
    const title = decode((body.match(/<h3>([^<]+)<\/h3>/) || [, 'Untitled'])[1]);
    const url = decode((body.match(/<p class="meta">[\s\S]*?>([^<]+)<\/a>/) || [, ''])[1]);
    const blurb = decode((body.match(/<p class="blurb">([^<]*)<\/p>/) || [, ''])[1]);
    const file = (body.match(/src="screenshots\/([^"]+)"/) || [])[1];

    cursor -= 4;
    drawLines(title, fontBold, 13, ink, 2);
    if (url) drawLines(url, font, 9, accent, 2);
    if (blurb) drawLines(blurb, font, 10, muted, 8);
    if (!file) continue;
    const shotPath = path.join(GUIDE, 'screenshots', file);
    if (!fs.existsSync(shotPath)) {
      drawLines(`[missing screenshot: ${file}]`, font, 10, rgb(0.6, 0.17, 0.17), 10);
      continue;
    }
    const png = await doc.embedPng(fs.readFileSync(shotPath));
    drawImage(png);
    cursor -= 14;
  }

  const pages = doc.getPages();
  pages.forEach((p, i) => {
    const label = `${i + 1} / ${pages.length}`;
    const w = font.widthOfTextAtSize(label, 8);
    p.drawText(label, { x: (PAGE_W - w) / 2, y: 12, size: 8, font, color: muted });
  });

  fs.writeFileSync(OUT, await doc.save());
  console.log(`${OUT}`);
  console.log(`pages=${pages.length}  mb=${(fs.statSync(OUT).size / 1048576).toFixed(1)}  host=${os.hostname()}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
