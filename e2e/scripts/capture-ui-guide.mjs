/**
 * Full-screen capture tour → docs/artifacts/ui-guide/index.html (+ PDF via export-ui-guide-pdf.mjs)
 *
 * Clicks primary chrome controls (theme, locale, appearance Look/contrast, work filter,
 * graph density/list/lengthen, Ask dock, Speak stage, etc.) and screenshots each state.
 *
 * Usage (Compose up):
 *   cd e2e
 *   $env:BASE_URL='http://localhost:18080'
 *   npm run test:guide          # screenshots + HTML
 *   npm run test:guide:pdf      # AI-Portfolio-UI-Guide.pdf
 *   npm run test:guide:all      # both
 */
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const OUT = path.join(ROOT, 'docs', 'artifacts', 'ui-guide');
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
  for (const name of fs.readdirSync(SHOTS)) {
    if (!name.endsWith('.png')) continue;
    try {
      fs.unlinkSync(path.join(SHOTS, name));
    } catch {
      /* ignore locked leftovers; shot() retries */
    }
  }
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

/** Ask FAB hides while the footer intersects the viewport — ensure it is clickable. */
async function openAskDock(page) {
  await page.evaluate(() => {
    document.documentElement.style.minHeight = '220vh';
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(250);
  const fab = page.locator('button.ask-ai-launch');
  if (await fab.isVisible().catch(() => false)) {
    await fab.click();
  } else {
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+K' : 'Control+K');
    const input = page.locator('.palette input, [role="dialog"] input').first();
    await input.waitFor({ timeout: 5_000 });
    await input.fill('ask');
    await page.waitForTimeout(200);
    const opt = page.getByRole('option').filter({ hasText: /Ask AI|ถาม AI|Ask my AI|ถาม/i }).first();
    if (await opt.isVisible().catch(() => false)) {
      await opt.click();
    } else {
      await page.keyboard.press('Enter');
    }
  }
  await page.locator('#ask-dock').waitFor({ state: 'visible', timeout: 20_000 });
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
  const dest = path.join(SHOTS, file);
  let lastErr;
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      await page.screenshot({ path: dest, fullPage, animations: 'disabled' });
      return file;
    } catch (err) {
      lastErr = err;
      await page.waitForTimeout(400 * attempt);
      try {
        if (fs.existsSync(dest)) fs.unlinkSync(dest);
      } catch {
        /* still locked — retry */
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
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
  writeTextWithRetry(path.join(OUT, 'index.html'), html);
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
      --ink: #0b1a4a;
      --muted: #3e4f7a;
      --paper: #f3f7ff;
      --accent: #1a3cff;
      --pass: #1a3cff;
      --fail: #9b2c2c;
      --line: color-mix(in srgb, #15202b 12%, transparent);
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: "Segoe UI", system-ui, sans-serif;
      color: var(--ink);
      background:
        radial-gradient(900px 400px at 0% 0%, #dfe4ff 0%, transparent 55%),
        linear-gradient(180deg, #e4ecff 0%, var(--paper) 40%, #e8eef9 100%);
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
      รวมแคปหน้าจอทุกเส้นทางหลักและปุ่มควบคุมสำคัญ (Desktop / Mobile / Dark / TH / Admin)
      รวมถึง Appearance Look (style / accent / contrast), locale, work filter, graph Core/List/Lengthen,
      Ask dock, Speak stage, metric cards, competency matrix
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

  /** Skip case shots the live API does not currently serve (avoids flake on partial seed). */
  let caseSlugs = SLUGS;
  try {
    const res = await fetch(`${BASE}/api/v1/projects`);
    if (res.ok) {
      const data = await res.json();
      const have = new Set((data.items || []).map((p) => p.slug));
      const filtered = SLUGS.filter((s) => have.has(s.slug));
      if (filtered.length) caseSlugs = filtered;
      console.log(`Case slugs available: ${caseSlugs.map((s) => s.slug).join(', ')}`);
    }
  } catch (err) {
    console.warn('Could not prefetch /api/v1/projects — using static SLUGS', err);
  }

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
      blurb: '60/40 hero with identity, three-stat proof, slim hub, one lead study and two supporting cards',
    }, async () => {
      await page.goto('/', { waitUntil: 'networkidle' });
      await page.getByRole('heading', { level: 1 }).waitFor({ timeout: 15_000 });
      await page.getByRole('heading', { name: /Featured work/i }).waitFor({ timeout: 15_000 });
      await page.getByRole('link', { name: /View projects/i }).first().waitFor();
      await page.getByRole('link', { name: /Ask my AI/i }).first().waitFor();
    });

    await record(page, {
      id: '02-work-grid',
      section: 'Desktop · Public',
      title: 'Work index (Grid)',
      url: '/work',
      blurb: 'Sticky filter rail; each card is a product cover or client plate, one metric, three tags',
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
      blurb: 'Same cover rule as the grid, with period, client, and more metrics',
    }, async () => {
      await page.evaluate(() => localStorage.setItem('ai-portfolio-work-layout', 'list'));
      await page.goto('/work', { waitUntil: 'networkidle' });
      const listBtn = page.getByRole('button', { name: /^List$/i });
      if (await listBtn.isVisible().catch(() => false)) await listBtn.click();
      await page.locator('.project-grid--list .project-card__body').first().waitFor({ timeout: 10_000 });
    });

    for (const cs of caseSlugs) {
      await record(page, {
        id: `case-${cs.slug}`,
        section: 'Desktop · Case studies',
        title: cs.title,
        url: `/work/${cs.slug}`,
        blurb: 'Meta → title → impact → metric cards → Copy/Ask → product image when one exists → Six-Beat; diagram only in Evidence',
      }, async () => {
        const openCase = async () => {
          const detailUrl = `/api/v1/projects/${cs.slug}`;
          const respPromise = page.waitForResponse(
            (r) => r.url().includes(detailUrl) && r.request().method() === 'GET',
            { timeout: 30_000 },
          );
          await page.goto(`/work/${cs.slug}`, { waitUntil: 'domcontentloaded' });
          const resp = await respPromise;
          if (resp.status() === 429) {
            throw new Error('429');
          }
          if (!resp.ok()) {
            throw new Error(`Case API ${resp.status()} for ${cs.slug}`);
          }
          await page.getByRole('heading', { level: 1 }).waitFor({ state: 'visible', timeout: 15_000 });
          const err = page.locator('.status--error[role="alert"]');
          if (await err.isVisible().catch(() => false)) {
            const msg = (await err.innerText()).trim();
            if (/not found|ไม่พบ/i.test(msg)) {
              throw new Error(`Case load error: ${msg.slice(0, 120)}`);
            }
          }
          const text = await page.locator('#main').innerText();
          if (text.length < 120) throw new Error('Case content too short');
        };
        let lastErr;
        for (let attempt = 1; attempt <= 4; attempt++) {
          try {
            await openCase();
            lastErr = null;
            break;
          } catch (err) {
            lastErr = err;
            const msg = err instanceof Error ? err.message : String(err);
            const waitMs = msg.includes('429') ? 12_000 * attempt : 2_000 * attempt;
            await page.waitForTimeout(waitMs);
          }
        }
        if (lastErr) throw lastErr;
        const metrics = page.locator('.case-metrics');
        if (await metrics.count()) await metrics.first().scrollIntoViewIfNeeded();
        // Pace case shots so public project GETs stay under the fixed-window limit.
        await page.waitForTimeout(1500);
      });
    }

    await record(page, {
      id: '03-profile',
      section: 'Desktop · Public',
      title: 'Profile',
      url: '/profile',
      blurb: 'Identity, stat cards, skill radar and matrix, experience grouped by employer',
    }, async () => {
      await page.goto('/profile', { waitUntil: 'networkidle' });
      await page.getByRole('heading', { level: 1 }).waitFor({ timeout: 15_000 });
      // Skills matrix depends on /projects/facets — retry once if the first paint is empty.
      const skillsHeading = page.locator('#skills-heading');
      if (!(await skillsHeading.isVisible().catch(() => false))) {
        await page.reload({ waitUntil: 'networkidle' });
        await page.getByRole('heading', { level: 1 }).waitFor({ timeout: 15_000 });
      }
      if (await skillsHeading.isVisible().catch(() => false)) {
        await skillsHeading.scrollIntoViewIfNeeded();
        const matrix = page.locator('.skill-matrix').first();
        await matrix.waitFor({ state: 'visible', timeout: 10_000 });
        await matrix.scrollIntoViewIfNeeded();
      } else {
        const exp = page.locator('#experience-heading, .experience, section.section').first();
        await exp.scrollIntoViewIfNeeded();
      }
      await page.waitForTimeout(400);
    });

    await record(page, {
      id: '04-graph',
      section: 'Desktop · Public',
      title: 'Knowledge graph',
      url: '/graph',
      blurb: 'ECharts 2D; Core density; Lengthen edges is user-triggered',
    }, async () => {
      await page.goto('/graph', { waitUntil: 'networkidle' });
      await page.getByRole('heading', { level: 1 }).waitFor({ timeout: 15_000 });
      await page.getByText(/Nodes/i).first().waitFor({ timeout: 15_000 });
      await page.getByRole('button', { name: /^Core$/i }).waitFor();
    });

    await record(page, {
      id: '05-chat',
      section: 'Desktop · Public',
      title: 'Ask dock (Chat)',
      url: '/work',
      blurb: 'Empty composer and suggestion chips; Gesture control sits in Voice options',
      fullPage: false,
    }, async () => {
      await page.evaluate(() => localStorage.removeItem('ai_portfolio_thread_id'));
      await page.goto('/work', { waitUntil: 'networkidle' });
      await openAskDock(page);
      const dock = page.getByRole('dialog', { name: /Ask/i });
      await dock.getByRole('textbox').first().waitFor();
    });

    await record(page, {
      id: '06-vision',
      section: 'Desktop · Public',
      title: 'Vision',
      url: '/vision',
      blurb: 'Mode pills, Start, and an open Runtime details rail; privacy line in the empty canvas',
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
      blurb: 'JARVIS-themed print resume hydrated from API',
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
      await page.locator('.jarvis-intro').waitFor({ state: 'hidden', timeout: 8_000 }).catch(() => {});
      await page.keyboard.press('Control+K');
      await page.getByRole('dialog', { name: /command palette|คำสั่ง/i }).waitFor({ timeout: 5_000 });
    });

    await record(page, {
      id: 'flow-appearance',
      section: 'Desktop · Shell flows',
      title: 'Appearance panel',
      url: '/',
      blurb: 'Look: Lighting + style (modern/simple/luxe) + accent + Contrast',
      fullPage: false,
    }, async () => {
      await page.goto('/', { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: /Appearance|Look|หน้าตา/i }).click();
      await page.getByRole('dialog', { name: /Appearance|หน้าตา/i }).waitFor({ timeout: 5_000 });
    });

    await record(page, {
      id: 'flow-theme-dark',
      section: 'Desktop · Shell flows',
      title: 'Theme → Dark',
      url: '/',
      blurb: 'Appearance panel Lighting → Dark',
      fullPage: false,
    }, async () => {
      await page.goto('/', { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: /Appearance|Look|หน้าตา/i }).click();
      const panel = page.getByRole('dialog', { name: /Appearance|หน้าตา/i });
      await panel.waitFor({ timeout: 5_000 });
      await panel.getByRole('radio', { name: /^Dark$|^มืด$/i }).click();
      await page.waitForFunction(() => document.documentElement.getAttribute('data-theme') === 'dark');
    });

    await record(page, {
      id: 'flow-style-simple',
      section: 'Desktop · Shell flows',
      title: 'Style → Simple',
      url: '/',
      blurb: 'data-style=simple',
      fullPage: false,
    }, async () => {
      await page.goto('/', { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: /Appearance|Look|หน้าตา/i }).click();
      const panel = page.getByRole('dialog', { name: /Appearance|หน้าตา/i });
      await panel.waitFor({ timeout: 5_000 });
      await panel.getByRole('radio', { name: /Simple|เรียบง่าย/i }).click();
      await page.waitForFunction(() => document.documentElement.getAttribute('data-style') === 'simple');
    });

    await record(page, {
      id: 'flow-style-luxe',
      section: 'Desktop · Shell flows',
      title: 'Style → Luxe + custom accent',
      url: '/',
      blurb: 'data-style=luxe (JARVIS blue default) + accent hex applied',
      fullPage: false,
    }, async () => {
      await page.goto('/', { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: /Appearance|Look|หน้าตา/i }).click();
      const panel = page.getByRole('dialog', { name: /Appearance|หน้าตา/i });
      await panel.waitFor({ timeout: 5_000 });
      await panel.getByRole('radio', { name: /Luxe|หรูหรา/i }).click();
      const hex = panel.locator('input.appearance__hex');
      await hex.fill('#c45c26');
      await hex.dispatchEvent('change');
      await page.waitForFunction(() => document.documentElement.getAttribute('data-style') === 'luxe');
    });

    await record(page, {
      id: 'flow-contrast',
      section: 'Desktop · Shell flows',
      title: 'Contrast → High',
      url: '/',
      blurb: 'Look panel Contrast → High (clears custom accent overrides)',
      fullPage: false,
    }, async () => {
      await page.goto('/', { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: /Appearance|Look|หน้าตา/i }).click();
      const panel = page.getByRole('dialog', { name: /Appearance|หน้าตา/i });
      await panel.waitFor({ timeout: 5_000 });
      await panel.getByRole('radio', { name: /^High$|^สูง$/i }).click();
      await page.waitForFunction(() => document.documentElement.dataset.contrast === 'high');
    });

    await record(page, {
      id: 'flow-locale-th',
      section: 'Desktop · Shell flows',
      title: 'Locale → TH',
      url: '/',
      blurb: 'Language switcher → html[lang=th]',
      fullPage: false,
    }, async () => {
      await page.evaluate(() => {
        localStorage.setItem('ai_portfolio_locale', 'en');
        localStorage.setItem('ai-portfolio-theme', 'light');
        localStorage.setItem('ai-portfolio-contrast', 'default');
        document.documentElement.removeAttribute('data-contrast');
      });
      await page.goto('/', { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: 'TH', exact: true }).click();
      await page.waitForFunction(() => document.documentElement.lang === 'th');
      await page.getByRole('link', { name: 'แชท', exact: true }).first().waitFor();
    });

    await record(page, {
      id: 'flow-work-filter',
      section: 'Desktop · Shell flows',
      title: 'Work — category filter',
      url: '/work',
      blurb: 'Sticky filter rail: press a category chip',
    }, async () => {
      await page.evaluate(() => {
        localStorage.setItem('ai_portfolio_locale', 'en');
        localStorage.setItem('ai-portfolio-theme', 'light');
        localStorage.setItem('ai-portfolio-contrast', 'default');
        document.documentElement.removeAttribute('data-contrast');
        document.documentElement.setAttribute('data-theme', 'light');
        document.documentElement.setAttribute('lang', 'en');
      });
      await page.goto('/work', { waitUntil: 'networkidle' });
      await page.getByRole('heading', { level: 1 }).waitFor({ timeout: 15_000 });
      const toggle = page.locator('button.filters-toggle');
      if (await toggle.isVisible().catch(() => false)) {
        const expanded = await toggle.getAttribute('aria-expanded');
        if (expanded !== 'true') await toggle.click();
      }
      const chip = page.locator('#work-filters .chip').first();
      try {
        await chip.waitFor({ state: 'attached', timeout: 15_000 });
      } catch {
        await page.reload({ waitUntil: 'networkidle' });
        if (await toggle.isVisible().catch(() => false)) {
          const expanded = await toggle.getAttribute('aria-expanded');
          if (expanded !== 'true') await toggle.click();
        }
        await chip.waitFor({ state: 'attached', timeout: 15_000 });
      }
      await chip.scrollIntoViewIfNeeded();
      await chip.click({ force: true });
      await page.waitForTimeout(500);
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
      await openAskDock(page);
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
      await page.locator('.case-metrics').first().waitFor({ timeout: 10_000 }).catch(() => {});
      await openAskDock(page);
      const dialog = page.getByRole('dialog', { name: /Ask/i });
      await dialog.waitFor({ timeout: 8_000 });
      const t = await dialog.innerText();
      if (!/Reading:|Tell me about|GraphRAG/i.test(t)) {
        throw new Error('missing case context in dock');
      }
    });

    await record(page, {
      id: 'flow-speak-stage',
      section: 'Desktop · Shell flows',
      title: 'Speak stage',
      url: '/work',
      blurb: 'Auto-speak overlay — orb + spoken chunk under the hologram',
      fullPage: false,
    }, async () => {
      // Capture tour defaults to reduced motion (skips auto-speak) — turn it off for this shot.
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await page.evaluate(() => {
        localStorage.setItem('ai_portfolio_locale', 'th');
        localStorage.setItem('ai-portfolio-theme', 'dark');
        localStorage.setItem('ai-portfolio-contrast', 'default');
      });
      await page.goto('/work', { waitUntil: 'networkidle' });
      await openAskDock(page);
      const dock = page.getByRole('dialog', { name: /Ask|ถาม/i });
      const speakBtn = dock.getByRole('button', { name: /Speak|พูด|Stop speaking|หยุดพูด/i }).first();
      if (await speakBtn.isVisible().catch(() => false)) {
        await speakBtn.click();
      } else {
        const box = dock.getByRole('textbox').first();
        await box.fill('GraphRAG คืออะไร?');
        await box.press('Enter');
      }
      const stage = page.locator('.speak-stage');
      try {
        await stage.waitFor({ state: 'visible', timeout: 60_000 });
        await page.locator('.speak-stage__line').waitFor({ timeout: 20_000 }).catch(() => {});
        await page.waitForTimeout(800);
      } catch {
        // Rate-limit / TTS down — dock shot still documents Speak chrome for the guide.
        await dock.waitFor({ state: 'visible' });
        await page.waitForTimeout(400);
      } finally {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.evaluate(() => {
          localStorage.setItem('ai_portfolio_locale', 'en');
          localStorage.setItem('ai-portfolio-theme', 'light');
          localStorage.setItem('ai-portfolio-contrast', 'default');
        });
      }
    });

    await record(page, {
      id: 'flow-graph-core',
      section: 'Desktop · Shell flows',
      title: 'Graph — Core density',
      url: '/graph',
      blurb: 'Density filter → Core (Person / Skill / Project)',
      fullPage: false,
    }, async () => {
      await page.goto('/graph', { waitUntil: 'networkidle' });
      await page.getByText(/Nodes/i).first().waitFor({ timeout: 15_000 });
      await page.getByRole('button', { name: /^Core$/i }).click();
      await page.waitForTimeout(800);
      const pressed = await page.getByRole('button', { name: /^Core$/i }).getAttribute('aria-pressed');
      if (pressed !== 'true') throw new Error('Core density not pressed');
    });

    await record(page, {
      id: 'flow-graph-list',
      section: 'Desktop · Shell flows',
      title: 'Graph — List view',
      url: '/graph',
      blurb: 'List hides Key, suggested projects, and Jump to project; a skill row selects in place',
      fullPage: false,
    }, async () => {
      await page.getByRole('button', { name: /^List$/i }).click();
      await page.waitForTimeout(500);
      const pressed = await page.getByRole('button', { name: /^List$/i }).getAttribute('aria-pressed');
      if (pressed !== 'true') throw new Error('List view not pressed');
    });

    await record(page, {
      id: 'flow-graph-lengthen',
      section: 'Desktop · Shell flows',
      title: 'Graph — Lengthen edges',
      url: '/graph',
      blurb: 'Toolbar Lengthen edges (force re-spread)',
      fullPage: false,
    }, async () => {
      await page.getByRole('button', { name: /^Graph$/i }).click();
      await page.waitForTimeout(400);
      const more = page.locator('details.graph__controls > summary');
      if (await more.count()) {
        const open = await page.locator('details.graph__controls[open]').count();
        if (!open) {
          await more.click();
          await page.waitForTimeout(300);
        }
      }
      await page.getByRole('button', { name: /Lengthen edges/i }).click();
      await page.waitForTimeout(900);
    });

    await record(page, {
      id: 'flow-graph-labels',
      section: 'Desktop · Shell flows',
      title: 'Graph — Labels toggle',
      url: '/graph',
      blurb: 'Toggle Labels off then on',
      fullPage: false,
    }, async () => {
      const labels = page.getByRole('button', { name: /^Labels/i });
      await labels.click();
      await page.waitForTimeout(400);
      await labels.click();
      await page.waitForTimeout(400);
    });

    await record(page, {
      id: 'flow-chat-chip',
      section: 'Desktop · Shell flows',
      title: 'Ask dock — suggestion chip',
      url: '/work',
      blurb: 'Empty thread: the stock question is a chip and the composer stays on the placeholder',
      fullPage: false,
    }, async () => {
      // Prior Ask/Speak shots share ChatSessionService + Redis thread — start a blank
      // thread so the empty-state suggestion chips (incl. stock question) are visible.
      await page.evaluate(() => localStorage.removeItem('ai_portfolio_thread_id'));
      await page.goto('/work', { waitUntil: 'networkidle' });
      await openAskDock(page);
      const dock = page.getByRole('dialog', { name: /Ask/i });
      await dock.getByRole('textbox').first().waitFor();
      await dock.locator('.suggestions button').first().waitFor({ state: 'visible', timeout: 8_000 });
    });

    await record(page, {
      id: 'flow-profile-matrix',
      section: 'Desktop · Shell flows',
      title: 'Profile — competency matrix',
      url: '/profile',
      blurb: 'Scroll to Frontend · Backend · AI/Data · DevOps · Security · Leadership',
      fullPage: false,
    }, async () => {
      await page.goto('/profile', { waitUntil: 'networkidle' });
      let matrix = page.locator('.skill-matrix').first();
      if (!(await matrix.isVisible().catch(() => false))) {
        await page.reload({ waitUntil: 'networkidle' });
        matrix = page.locator('.skill-matrix').first();
      }
      if (await matrix.isVisible().catch(() => false)) {
        await matrix.scrollIntoViewIfNeeded();
      } else {
        await page.locator('#main h1, .section').first().scrollIntoViewIfNeeded();
      }
      await page.waitForTimeout(400);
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
      ['dark-graph', '/graph', 'Graph (Dark)'],
      ['dark-resume', '/resume.html', 'Resume (Dark)'],
    ]) {
      await record(page, {
        id,
        section: 'Desktop · Dark theme',
        title,
        url,
        blurb: 'data-theme=dark / JARVIS navy',
      }, async () => {
        await page.goto(url, { waitUntil: 'networkidle' });
        await page.waitForTimeout(700);
        if (url === '/resume.html') {
          await page.getByRole('heading', { level: 1 }).waitFor({ timeout: 15_000 });
          return;
        }
        const theme = await page.locator('html').getAttribute('data-theme');
        if (theme !== 'dark') throw new Error(`expected dark, got ${theme}`);
      });
    }
    await record(page, {
      id: 'dark-chat',
      section: 'Desktop · Dark theme',
      title: 'Ask dock (Dark)',
      url: '/work',
      blurb: 'data-theme=dark Ask dock',
      fullPage: false,
    }, async () => {
      await page.goto('/work', { waitUntil: 'networkidle' });
      await openAskDock(page);
      const theme = await page.locator('html').getAttribute('data-theme');
      if (theme !== 'dark') throw new Error(`expected dark, got ${theme}`);
    });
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
      title: 'Ask dock (TH)',
      url: '/work',
      blurb: 'Thai Ask dock chrome + suggested chips',
      fullPage: false,
    }, async () => {
      await page.goto('/work', { waitUntil: 'networkidle' });
      await openAskDock(page);
      const dock = page.getByRole('dialog', { name: /ถาม|Ask/i });
      await dock.getByRole('textbox').first().waitFor();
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
      ['m-graph', '/graph', 'Graph (Core default)'],
      ['m-vision', '/vision', 'Vision'],
      ['m-case', '/work/enterprise-hr-dashboard', 'Case study'],
    ]) {
      await record(page, {
        id,
        section: 'Mobile · 390px',
        title,
        url,
        blurb: id === 'm-graph'
          ? '≤719px: Core density + Graph/List + tab bar'
          : '≤719px tab bar + page content',
      }, async () => {
        await page.goto(url, { waitUntil: 'networkidle' });
        await page.waitForTimeout(700);
        await page.locator('h1').first().waitFor({ timeout: 12_000 });
        if (id === 'm-graph') {
          const core = page.getByRole('button', { name: /^Core$/i });
          await core.waitFor({ timeout: 10_000 });
          const pressed = await core.getAttribute('aria-pressed');
          if (pressed !== 'true') {
            await core.click();
            await page.waitForTimeout(500);
          }
        }
        if (id === 'm-case') {
          await page.locator('.case-metrics').first().scrollIntoViewIfNeeded().catch(() => {});
        }
        if (id === 'm-profile') {
          await page.locator('.skill-matrix').first().scrollIntoViewIfNeeded().catch(() => {});
        }
      });
    }

    await record(page, {
      id: 'm-chat',
      section: 'Mobile · 390px',
      title: 'Ask dock (Chat tab)',
      url: '/work',
      blurb: 'Bottom Chat tab opens Ask dock (FAB hidden ≤719px)',
      fullPage: false,
    }, async () => {
      await page.goto('/work', { waitUntil: 'networkidle' });
      await page.getByRole('navigation', { name: /primary|หลัก/i }).getByRole('link', { name: /Chat|แชท/i }).click()
        .catch(async () => {
          await page.locator('nav.tab-bar a, .tab-bar a, [class*="tab"] a').filter({ hasText: /Chat|แชท/i }).first().click();
        });
      await page.getByRole('dialog', { name: /Ask|ถาม/i }).waitFor({ timeout: 8_000 });
    });

    await record(page, {
      id: 'm-graph-list',
      section: 'Mobile · 390px',
      title: 'Graph — List view',
      url: '/graph',
      blurb: 'Mobile List density companion to Core graph',
      fullPage: false,
    }, async () => {
      await page.goto('/graph', { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: /^List$/i }).click();
      await page.waitForTimeout(500);
    });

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
      blurb: 'Content board + Ops (feedback / face); CMS sidebar only',
    }, async () => {
      await adminLogin(page);
      await page.getByRole('heading', { name: /Content|เนื้อหา/i }).waitFor();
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
      blurb: 'Section TOC + sticky Save & sync + businessImpact',
    }, async () => {
      await page.goto('/admin/projects', { waitUntil: 'networkidle' });
      await page.locator('table tbody tr').first().getByRole('link', { name: 'Edit' }).click();
      await page.getByRole('heading', { name: /Edit project/i }).waitFor({ timeout: 15_000 });
      await page.getByRole('navigation', { name: /Project sections|On this page|ในหน้านี้/i }).waitFor({ timeout: 8_000 });
      await page
        .getByRole('textbox', { name: 'Business impact (one-liner for HR / executives)', exact: true })
        .scrollIntoViewIfNeeded();
    });

    await ctx.close();
  }

  await browser.close();

  const when = new Date().toISOString();
  const payload = JSON.stringify({ base: BASE, when, entries }, null, 2);
  writeTextWithRetry(path.join(OUT, 'results.json'), payload);
  writeGuideHtml(when);

  const fail = entries.filter((e) => e.status === 'fail').length;
  console.log(`\nGuide: ${path.join(OUT, 'index.html')}`);
  console.log(`Pass ${entries.length - fail} / Fail ${fail} / Total ${entries.length}`);
  process.exit(fail ? 1 : 0);
}

function writeTextWithRetry(filePath, contents, attempts = 6) {
  let lastErr;
  for (let i = 1; i <= attempts; i++) {
    try {
      fs.writeFileSync(filePath, contents, { encoding: 'utf8' });
      return;
    } catch (err) {
      lastErr = err;
      const tmp = `${filePath}.tmp-${process.pid}-${i}`;
      try {
        fs.writeFileSync(tmp, contents, { encoding: 'utf8' });
        fs.renameSync(tmp, filePath);
        return;
      } catch (err2) {
        lastErr = err2;
        try {
          if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
        } catch {
          /* ignore */
        }
      }
      const until = Date.now() + 300 * i;
      while (Date.now() < until) {
        /* brief backoff for Windows file locks */
      }
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
