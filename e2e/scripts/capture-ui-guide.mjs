/**
 * Full-screen capture tour → docs/ui-guide/index.html (คู่มือ UI)
 *
 * Usage (Compose up):
 *   cd e2e
 *   $env:BASE_URL='http://localhost:18080'
 *   node scripts/capture-ui-guide.mjs
 */
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const OUT = path.join(ROOT, 'docs', 'ui-guide');
const SHOTS = path.join(OUT, 'screenshots');
const BASE = process.env.BASE_URL || 'http://localhost:18080';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@example.com';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'change-me';

/** @type {{ id: string, section: string, title: string, url: string, blurb: string, status: string, notes: string, file?: string }[]} */
const entries = [];

const SLUGS = [
  { slug: 'enterprise-hr-dashboard', title: 'Case — myHRPLUS / HR Dashboard' },
  { slug: 'ai-vision-detection-pipelines', title: 'Case — IVAP' },
  { slug: 'graph-rag-portfolio-platform', title: 'Case — GraphRAG Portfolio' },
  { slug: 'dgf-enterprise-ynex', title: 'Case — DGF / YNEX' },
  { slug: 'planetarium-eticket-booking', title: 'Case — eTicket Planetarium' },
  { slug: 'testing-cicd-automation', title: 'Case — CI/CD Automation' },
  { slug: 'myskill-x-hrd', title: 'Case — mySkill-X HRD' },
  { slug: 'zeeme-plus-mobile-ess', title: 'Case — ZeemePlus Mobile ESS' },
];

function ensureDirs() {
  fs.mkdirSync(SHOTS, { recursive: true });
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** content-visibility + contain-intrinsic-size inflate fullPage scrollHeight with empty bands */
async function neutralizeLayoutHints(page) {
  await page.addStyleTag({
    content: `
      *, *::before, *::after {
        content-visibility: visible !important;
        contain-intrinsic-size: none !important;
      }
      /* IntersectionObserver may not mark all nodes before fullPage shot */
      .reveal {
        opacity: 1 !important;
        transform: none !important;
        transition: none !important;
      }
      .sda-rise, .sda-grow {
        animation: none !important;
        opacity: 1 !important;
        transform: none !important;
      }
      .animate-rise, .animate-rise-delay, .animate-rise-late, .page-enter, .page-enter-fast {
        animation: none !important;
        opacity: 1 !important;
        transform: none !important;
      }
    `,
  });
  await page.evaluate(() => {
    document.querySelectorAll('.reveal').forEach((el) => el.classList.add('is-revealed'));
  });
}

/** Scroll once so lazy/offscreen sections paint real heights after neutralizing CV */
async function settleDocumentHeight(page) {
  await page.evaluate(async () => {
    const step = Math.max(window.innerHeight, 480);
    const maxY = document.documentElement.scrollHeight;
    for (let y = 0; y < maxY; y += step) {
      window.scrollTo(0, y);
      await new Promise((r) => requestAnimationFrame(r));
    }
    window.scrollTo(0, 0);
    await new Promise((r) => requestAnimationFrame(r));
  });
  await page.waitForTimeout(120);
}

/**
 * @param {import('@playwright/test').Page} page
 * @param {string} id
 * @param {{ fullPage?: boolean }} [opts]
 */
async function shot(page, id, opts = {}) {
  const fullPage = opts.fullPage !== false;
  await neutralizeLayoutHints(page);
  if (fullPage) await settleDocumentHeight(page);
  const file = `${id}.png`;
  await page.screenshot({ path: path.join(SHOTS, file), fullPage, animations: 'disabled' });
  return file;
}

async function record(page, meta, fn) {
  const item = {
    id: meta.id,
    section: meta.section,
    title: meta.title,
    url: meta.url,
    blurb: meta.blurb || '',
    status: 'pass',
    notes: '',
    file: undefined,
  };
  const shotOpts = { fullPage: meta.fullPage !== false };
  try {
    await fn(item);
    item.file = await shot(page, meta.id, shotOpts);
  } catch (err) {
    item.status = 'fail';
    item.notes = err instanceof Error ? err.message : String(err);
    try {
      item.file = await shot(page, meta.id, shotOpts);
    } catch {
      /* ignore */
    }
  }
  entries.push(item);
  console.log(`${item.status.toUpperCase().padEnd(7)} ${item.id} — ${item.title}`);
}

async function adminLogin(page) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    await page.goto('/admin/login', { waitUntil: 'domcontentloaded' });
    await page.getByLabel('Email').fill(ADMIN_EMAIL);
    await page.getByLabel('Password').fill(ADMIN_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    try {
      await page.getByRole('heading', { name: /CMS Hub/i }).waitFor({ timeout: 12_000 });
      return;
    } catch {
      if (attempt === 4) throw new Error('Admin login failed');
      await page.waitForTimeout(15_000);
    }
  }
}

function writeGuideHtml(when = new Date().toISOString()) {
  // Force UTF-8 without BOM (PowerShell Set-Content -Encoding utf8 corrupts Thai)
  const html = buildHtml(when);
  fs.writeFileSync(path.join(OUT, 'index.html'), html, { encoding: 'utf8' });
}

function buildHtml(when = new Date().toISOString()) {
  const pass = entries.filter((e) => e.status === 'pass').length;
  const fail = entries.filter((e) => e.status === 'fail').length;
  const sections = [...new Set(entries.map((e) => e.section))];

  const toc = sections
    .map((s) => {
      const id = s.replace(/\s+/g, '-').toLowerCase();
      return `<a href="#sec-${escapeHtml(id)}">${escapeHtml(s)}</a>`;
    })
    .join('');

  const body = sections
    .map((section) => {
      const id = section.replace(/\s+/g, '-').toLowerCase();
      const cards = entries
        .filter((e) => e.section === section)
        .map((e) => {
          const img = e.file
            ? `<a href="screenshots/${escapeHtml(e.file)}" target="_blank" rel="noopener"><img src="screenshots/${escapeHtml(e.file)}" alt="${escapeHtml(e.title)}" loading="lazy" /></a>`
            : '<p class="muted">ไม่มีภาพ</p>';
          return `<article class="card" id="${escapeHtml(e.id)}">
  <header>
    <span class="badge ${e.status}">${escapeHtml(e.status)}</span>
    <h3>${escapeHtml(e.title)}</h3>
  </header>
  <p class="meta"><a href="${escapeHtml(BASE + e.url)}" target="_blank" rel="noopener">${escapeHtml(e.url)}</a></p>
  ${e.blurb ? `<p class="blurb">${escapeHtml(e.blurb)}</p>` : ''}
  ${e.notes ? `<p class="notes">${escapeHtml(e.notes)}</p>` : ''}
  <div class="shot">${img}</div>
</article>`;
        })
        .join('\n');
      return `<section class="section" id="sec-${escapeHtml(id)}">
  <h2>${escapeHtml(section)}</h2>
  ${cards}
</section>`;
    })
    .join('\n');

  return `<!doctype html>
<html lang="th">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>AI Portfolio — คู่มือหน้าจอ (UI Guide)</title>
  <style>
    :root {
      --ink: #15202b;
      --muted: #3a4a5a;
      --paper: #f7f4ef;
      --accent: #1f6b5c;
      --pass: #1f6b5c;
      --fail: #9b2c2c;
      --line: color-mix(in srgb, #15202b 12%, transparent);
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: "Segoe UI", system-ui, sans-serif;
      color: var(--ink);
      background:
        radial-gradient(900px 400px at 0% 0%, #dfe8e4 0%, transparent 55%),
        linear-gradient(180deg, #eef3f7 0%, var(--paper) 40%, #e8efe9 100%);
      line-height: 1.55;
    }
    main { max-width: 72rem; margin: 0 auto; padding: 2rem 1.25rem 4rem; }
    h1 {
      font-family: Georgia, "Times New Roman", serif;
      font-size: clamp(1.8rem, 4vw, 2.5rem);
      margin: 0 0 0.35rem;
    }
    h2 {
      font-family: Georgia, "Times New Roman", serif;
      font-size: 1.45rem;
      margin: 2.5rem 0 1rem;
      padding-bottom: 0.4rem;
      border-bottom: 2px solid var(--accent);
    }
    h3 { margin: 0; font-size: 1.1rem; }
    .lede { color: var(--muted); max-width: 42rem; }
    .summary {
      display: flex; flex-wrap: wrap; gap: 0.65rem; margin: 1.25rem 0 1.5rem;
    }
    .pill {
      border: 1px solid var(--line);
      padding: 0.4rem 0.8rem; border-radius: 999px; background: #fff8;
      font-weight: 600; font-size: 0.88rem;
    }
    .pill.pass { color: var(--pass); }
    .pill.fail { color: var(--fail); }
    nav.toc {
      display: flex; flex-wrap: wrap; gap: 0.5rem 1rem;
      margin-bottom: 1.5rem; padding: 0.85rem 1rem;
      background: #fffc; border: 1px solid var(--line); border-radius: 10px;
    }
    nav.toc a { color: var(--accent); font-size: 0.9rem; font-weight: 600; }
    .card {
      background: #fffc;
      border: 1px solid var(--line);
      border-radius: 12px;
      padding: 1.1rem 1.2rem 1.25rem;
      margin-bottom: 1.35rem;
    }
    .card header { display: flex; align-items: baseline; gap: 0.7rem; flex-wrap: wrap; }
    .badge {
      text-transform: uppercase; font-size: 0.68rem; letter-spacing: 0.06em;
      font-weight: 700; padding: 0.18rem 0.45rem; border-radius: 4px; color: #fff;
    }
    .badge.pass { background: var(--pass); }
    .badge.fail { background: var(--fail); }
    .meta { margin: 0.3rem 0 0.5rem; font-size: 0.88rem; }
    .meta a { color: var(--accent); }
    .blurb { margin: 0 0 0.75rem; color: var(--muted); font-size: 0.92rem; }
    .notes { color: var(--fail); font-size: 0.88rem; }
    .muted { color: var(--muted); }
    .shot {
      max-height: min(70vh, 52rem);
      overflow: auto;
      border-radius: 8px;
      border: 1px solid var(--line);
      background: #fff;
    }
    .shot img {
      width: 100%; height: auto;
      border-radius: 0; border: 0; display: block;
    }
    footer { margin-top: 2.5rem; color: var(--muted); font-size: 0.85rem; }
    code { font-size: 0.85em; }
  </style>
</head>
<body>
  <main>
    <h1>AI Portfolio — คู่มือหน้าจอ</h1>
    <p class="lede">
      รวมแคปหน้าจอทุกเส้นทางหลัก (Desktop / Mobile / Dark / TH / Admin) สำหรับตรวจ layout และเนื้อหา
      หลังปรับจังหวะช่องไฟ public pages
    </p>
    <div class="summary">
      <span class="pill">Base: ${escapeHtml(BASE)}</span>
      <span class="pill">เมื่อ: ${escapeHtml(when)}</span>
      <span class="pill pass">Pass ${pass}</span>
      <span class="pill fail">Fail ${fail}</span>
      <span class="pill">Total ${entries.length}</span>
    </div>
    <nav class="toc" aria-label="สารบัญ">${toc}</nav>
    ${body}
    <footer>
      สร้างด้วย <code>e2e/scripts/capture-ui-guide.mjs</code> ·
      เปิดไฟล์นี้ในเบราว์เซอร์ หรือผ่าน Compose ที่ <code>/docs</code> ถ้าถูก serve
    </footer>
  </main>
</body>
</html>`;
}

function regenHtmlFromResults() {
  ensureDirs();
  const data = JSON.parse(fs.readFileSync(path.join(OUT, 'results.json'), 'utf8'));
  entries.length = 0;
  entries.push(...data.entries);
  writeGuideHtml(data.when || new Date().toISOString());
  const pass = entries.filter((e) => e.status === 'pass').length;
  console.log(`Regenerated UTF-8 HTML: ${path.join(OUT, 'index.html')} (${entries.length} entries, pass ${pass})`);
}

async function main() {
  if (process.argv.includes('--html-only')) {
    regenHtmlFromResults();
    return;
  }

  ensureDirs();
  const browser = await chromium.launch({ headless: true });
  /** Prefer reduced-motion so .reveal / SDA paint fully in fullPage shots */
  const captureOpts = { reducedMotion: /** @type {const} */ ('reduce') };

  // ── Desktop Light EN ────────────────────────────────────────────
  {
    const ctx = await browser.newContext({
      baseURL: BASE,
      viewport: { width: 1440, height: 900 },
      ...captureOpts,
    });
    await ctx.addInitScript(() => {
      localStorage.setItem('ai_portfolio_locale', 'en');
      localStorage.setItem('ai-portfolio-theme', 'light');
    });
    const page = await ctx.newPage();

    await record(page, {
      id: '01-home',
      section: 'Desktop · Public',
      title: 'Home',
      url: '/',
      blurb: 'Hero, hub bento, competencies, featured work, contact',
    }, async () => {
      await page.goto('/', { waitUntil: 'networkidle' });
      await page.getByRole('heading', { level: 1 }).waitFor({ timeout: 15_000 });
      await page.getByRole('heading', { name: /Featured|R&D work/i }).waitFor({ timeout: 15_000 });
    });

    await record(page, {
      id: '02-work-grid',
      section: 'Desktop · Public',
      title: 'Work index (Grid)',
      url: '/work',
      blurb: 'Filter rail + project cards with body padding',
    }, async () => {
      await page.addInitScript(() => localStorage.setItem('ai-portfolio-work-layout', 'grid'));
      await page.goto('/work', { waitUntil: 'networkidle' });
      await page.getByRole('heading', { level: 1 }).waitFor();
      await page.locator('.project-card, a[href*="/work/"]').first().waitFor({ timeout: 15_000 });
    });

    await record(page, {
      id: '02b-work-list',
      section: 'Desktop · Public',
      title: 'Work index (List)',
      url: '/work',
      blurb: 'List layout — card body inset from cover image',
    }, async () => {
      await page.evaluate(() => localStorage.setItem('ai-portfolio-work-layout', 'list'));
      await page.goto('/work', { waitUntil: 'networkidle' });
      const listBtn = page.getByRole('button', { name: /^List$/i });
      if (await listBtn.isVisible().catch(() => false)) await listBtn.click();
      await page.locator('.project-grid--list .project-card__body').first().waitFor({ timeout: 10_000 });
    });

    for (const cs of SLUGS) {
      await record(page, {
        id: `case-${cs.slug}`,
        section: 'Desktop · Case studies',
        title: cs.title,
        url: `/work/${cs.slug}`,
        blurb: 'Gallery hero + Six-Beat + TOC',
      }, async () => {
        await page.goto(`/work/${cs.slug}`, { waitUntil: 'networkidle' });
        await page.getByRole('heading', { level: 1 }).waitFor({ timeout: 15_000 });
        const text = await page.locator('#main').innerText();
        if (text.length < 200) throw new Error('Case content too short');
      });
    }

    await record(page, {
      id: '03-profile',
      section: 'Desktop · Public',
      title: 'Profile',
      url: '/profile',
      blurb: 'Hero, skill radar, experience timeline',
    }, async () => {
      await page.goto('/profile', { waitUntil: 'networkidle' });
      await page.getByRole('heading', { level: 1 }).waitFor({ timeout: 15_000 });
      const radar = page.getByRole('heading', { name: /Skill|radar|competenc/i }).first();
      await radar.scrollIntoViewIfNeeded().catch(() => {});
      await page.waitForTimeout(400);
    });

    await record(page, {
      id: '04-graph',
      section: 'Desktop · Public',
      title: 'Knowledge graph',
      url: '/graph',
      blurb: 'ECharts 2D workspace — Lengthen edges / Labels',
    }, async () => {
      await page.goto('/graph', { waitUntil: 'networkidle' });
      await page.getByRole('heading', { level: 1 }).waitFor({ timeout: 15_000 });
      await page.getByText(/Nodes/i).first().waitFor({ timeout: 15_000 });
    });

    await record(page, {
      id: '05-chat',
      section: 'Desktop · Public',
      title: 'Chat',
      url: '/chat',
      blurb: 'GraphRAG composer + voice chrome',
    }, async () => {
      await page.goto('/chat', { waitUntil: 'networkidle' });
      await page.getByRole('heading', { level: 1 }).waitFor({ timeout: 15_000 });
      await page.getByRole('textbox').first().waitFor();
    });

    await record(page, {
      id: '06-vision',
      section: 'Desktop · Public',
      title: 'Vision',
      url: '/vision',
      blurb: 'On-device YOLO UI + meters (camera not started)',
    }, async () => {
      await page.goto('/vision', { waitUntil: 'networkidle' });
      await page.getByRole('heading', { level: 1 }).waitFor({ timeout: 15_000 });
      await page.getByRole('button', { name: /Start camera/i }).waitFor();
    });

    await record(page, {
      id: '07-resume',
      section: 'Desktop · Public',
      title: 'Resume (print HTML)',
      url: '/resume.html',
      blurb: 'Static print resume hydrated from API',
    }, async () => {
      await page.goto('/resume.html', { waitUntil: 'networkidle' });
      await page.getByRole('heading', { level: 1 }).waitFor({ timeout: 15_000 });
    });

    await record(page, {
      id: 'flow-palette',
      section: 'Desktop · Shell flows',
      title: 'Command palette (Ctrl+K)',
      url: '/',
      blurb: 'Pages, case studies, theme / locale actions',
      fullPage: false,
    }, async () => {
      await page.goto('/', { waitUntil: 'domcontentloaded' });
      await page.keyboard.press('Control+K');
      await page.getByRole('dialog').waitFor({ timeout: 5_000 });
    });

    await record(page, {
      id: 'flow-ask-dock',
      section: 'Desktop · Shell flows',
      title: 'Ask dock',
      url: '/work',
      blurb: 'FAB opens shared chat drawer',
      fullPage: false,
    }, async () => {
      await page.goto('/work', { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: /Ask AI/i }).click();
      await page.getByRole('dialog', { name: /Ask/i }).waitFor({ timeout: 8_000 });
    });

    await record(page, {
      id: 'flow-ask-dock-case',
      section: 'Desktop · Shell flows',
      title: 'Ask dock — case context',
      url: '/work/graph-rag-portfolio-platform',
      blurb: 'Reading: {title} chip on case study',
      fullPage: false,
    }, async () => {
      await page.goto('/work/graph-rag-portfolio-platform', { waitUntil: 'networkidle' });
      await page.getByRole('heading', { level: 1 }).waitFor();
      await page.getByRole('button', { name: /Ask AI/i }).click();
      const dialog = page.getByRole('dialog', { name: /Ask/i });
      await dialog.waitFor({ timeout: 8_000 });
      const t = await dialog.innerText();
      if (!/Reading:|Tell me about|GraphRAG/i.test(t)) {
        throw new Error('missing case context in dock');
      }
    });

    await ctx.close();
  }

  // ── Dark ────────────────────────────────────────────────────────
  {
    const ctx = await browser.newContext({
      baseURL: BASE,
      viewport: { width: 1440, height: 900 },
      ...captureOpts,
    });
    await ctx.addInitScript(() => {
      localStorage.setItem('ai_portfolio_locale', 'en');
      localStorage.setItem('ai-portfolio-theme', 'dark');
    });
    const page = await ctx.newPage();
    for (const [id, url, title] of [
      ['dark-home', '/', 'Home (Dark)'],
      ['dark-work', '/work', 'Work (Dark)'],
      ['dark-case', '/work/graph-rag-portfolio-platform', 'Case study (Dark)'],
      ['dark-chat', '/chat', 'Chat (Dark)'],
      ['dark-graph', '/graph', 'Graph (Dark)'],
    ]) {
      await record(page, {
        id,
        section: 'Desktop · Dark theme',
        title,
        url,
        blurb: 'data-theme=dark',
      }, async () => {
        await page.goto(url, { waitUntil: 'networkidle' });
        await page.waitForTimeout(700);
        const theme = await page.locator('html').getAttribute('data-theme');
        if (theme !== 'dark') throw new Error(`expected dark, got ${theme}`);
      });
    }
    await ctx.close();
  }

  // ── Thai ────────────────────────────────────────────────────────
  {
    const ctx = await browser.newContext({
      baseURL: BASE,
      viewport: { width: 1440, height: 900 },
      ...captureOpts,
    });
    await ctx.addInitScript(() => {
      localStorage.setItem('ai_portfolio_locale', 'th');
      localStorage.setItem('ai-portfolio-theme', 'light');
    });
    const page = await ctx.newPage();
    await record(page, {
      id: 'th-home',
      section: 'Desktop · Thai locale',
      title: 'Home (TH)',
      url: '/',
      blurb: 'html[lang=th], nav แชท / ผลงาน',
    }, async () => {
      await page.goto('/', { waitUntil: 'networkidle' });
      await page.waitForFunction(() => document.documentElement.lang === 'th');
      await page.getByRole('link', { name: 'แชท', exact: true }).first().waitFor();
    });
    await record(page, {
      id: 'th-chat',
      section: 'Desktop · Thai locale',
      title: 'Chat (TH)',
      url: '/chat',
      blurb: 'Thai chrome + suggested chips',
    }, async () => {
      await page.goto('/chat', { waitUntil: 'networkidle' });
      await page.getByRole('textbox').first().waitFor();
    });
    await record(page, {
      id: 'th-work',
      section: 'Desktop · Thai locale',
      title: 'Work (TH)',
      url: '/work',
      blurb: 'List/grid with Thai chrome',
    }, async () => {
      await page.goto('/work', { waitUntil: 'networkidle' });
      await page.getByRole('heading', { level: 1 }).waitFor();
    });
    await ctx.close();
  }

  // ── Mobile 390 ──────────────────────────────────────────────────
  {
    const ctx = await browser.newContext({
      baseURL: BASE,
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      ...captureOpts,
    });
    await ctx.addInitScript(() => {
      localStorage.setItem('ai_portfolio_locale', 'en');
      localStorage.setItem('ai-portfolio-theme', 'light');
    });
    const page = await ctx.newPage();

    await record(page, {
      id: 'm-home',
      section: 'Mobile · 390px',
      title: 'Home + tab bar',
      url: '/',
      blurb: 'Bottom tabs; Ask FAB hidden',
    }, async () => {
      await page.goto('/', { waitUntil: 'networkidle' });
      await page.getByRole('heading', { level: 1 }).waitFor({ timeout: 15_000 });
      const fab = page.getByRole('button', { name: /Ask AI/i });
      if (await fab.isVisible()) throw new Error('Ask FAB visible at 390');
    });

    await record(page, {
      id: 'm-home-drawer',
      section: 'Mobile · 390px',
      title: 'Home — hamburger drawer',
      url: '/',
      blurb: 'Overlay nav drawer',
      fullPage: false,
    }, async () => {
      await page.goto('/', { waitUntil: 'networkidle' });
      const menu = page.locator('button[aria-label*="menu" i], button[aria-label*="Menu" i], button[aria-label*="navigation" i]').first();
      await menu.click();
      await page.waitForTimeout(400);
    });

    for (const [id, url, title] of [
      ['m-work', '/work', 'Work'],
      ['m-profile', '/profile', 'Profile'],
      ['m-chat', '/chat', 'Chat'],
      ['m-graph', '/graph', 'Graph'],
      ['m-vision', '/vision', 'Vision'],
      ['m-case', '/work/enterprise-hr-dashboard', 'Case study'],
    ]) {
      await record(page, {
        id,
        section: 'Mobile · 390px',
        title,
        url,
        blurb: '≤719px tab bar + page content',
      }, async () => {
        await page.goto(url, { waitUntil: 'networkidle' });
        await page.waitForTimeout(700);
        await page.locator('h1').first().waitFor({ timeout: 12_000 });
      });
    }

    await ctx.close();
  }

  // ── Admin ───────────────────────────────────────────────────────
  {
    const ctx = await browser.newContext({
      baseURL: BASE,
      viewport: { width: 1440, height: 900 },
      ...captureOpts,
    });
    await ctx.addInitScript(() => {
      localStorage.setItem('ai_portfolio_locale', 'en');
      localStorage.setItem('ai-portfolio-theme', 'light');
    });
    const page = await ctx.newPage();

    await record(page, {
      id: 'admin-login',
      section: 'Admin CMS',
      title: 'Login',
      url: '/admin/login',
      blurb: 'No public header/footer',
    }, async () => {
      await page.goto('/admin/login', { waitUntil: 'networkidle' });
      await page.getByRole('heading', { name: /Admin/i }).waitFor();
    });

    await record(page, {
      id: 'admin-hub',
      section: 'Admin CMS',
      title: 'CMS Hub',
      url: '/admin',
      blurb: 'Counts, feedback policy, face enroll',
    }, async () => {
      await adminLogin(page);
      await page.getByRole('navigation', { name: 'CMS' }).waitFor();
    });

    for (const [id, url, title, wait] of [
      ['admin-projects', '/admin/projects', 'Projects', 'Projects'],
      ['admin-projects-new', '/admin/projects/new', 'New project', /New project|Create/i],
      ['admin-skills', '/admin/skills', 'Skills', 'Skills'],
      ['admin-media', '/admin/media', 'Media library', /Media/i],
      ['admin-profile', '/admin/profile', 'Public profile', /Public profile|Profile/i],
    ]) {
      await record(page, {
        id,
        section: 'Admin CMS',
        title,
        url,
        blurb: 'CMS sidebar only',
      }, async () => {
        await page.goto(url, { waitUntil: 'networkidle' });
        await page.getByRole('heading', { name: wait }).first().waitFor({ timeout: 15_000 });
      });
    }

    await record(page, {
      id: 'admin-project-edit',
      section: 'Admin CMS',
      title: 'Project edit',
      url: '/admin/projects/:id',
      blurb: 'Six-Beat form + Save & sync',
    }, async () => {
      await page.goto('/admin/projects', { waitUntil: 'networkidle' });
      await page.locator('table tbody tr').first().getByRole('link', { name: 'Edit' }).click();
      await page.getByRole('heading', { name: /Edit project/i }).waitFor({ timeout: 15_000 });
    });

    await ctx.close();
  }

  await browser.close();

  fs.writeFileSync(
    path.join(OUT, 'results.json'),
    JSON.stringify({ base: BASE, when: new Date().toISOString(), entries }, null, 2),
  );
  writeGuideHtml();

  const fail = entries.filter((e) => e.status === 'fail').length;
  console.log(`\nGuide: ${path.join(OUT, 'index.html')}`);
  console.log(`Pass ${entries.length - fail} / Fail ${fail} / Total ${entries.length}`);
  process.exit(fail ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
