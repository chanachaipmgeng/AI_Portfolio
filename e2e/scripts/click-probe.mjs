/**
 * Click-probe: exercise visible controls on public + admin pages and report
 * whether each action completes without crash / unexpected navigation.
 *
 * Safety: skips destructive / permission-heavy controls (camera, delete, save,
 * mic, print). Chat Ask is limited to one probe.
 *
 * Usage (Compose up):
 *   cd e2e
 *   $env:BASE_URL='http://localhost:18080'
 *   npm run test:click-probe
 *
 * Report: docs/artifacts/click-probe/index.html
 */
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const OUT = path.join(ROOT, 'docs', 'artifacts', 'click-probe');
const BASE = process.env.BASE_URL || 'http://localhost:18080';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@example.com';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'change-me';

/** @type {{ pageId: string, pageTitle: string, url: string, actions: object[], status: string, notes: string }[]} */
const pages = [];
/** @type {string[]} */
const consoleErrors = [];

const SKIP_NAME =
  /start camera|stop$|enroll|clear gallery|clear face|remove|delete|trash|sign out|log out|save & sync|save$|create skill|create project|update skill|upload|print|voice|mic|speak|snapshot|video file|retry transcription|edit instead|send now|download/i;

const PAGES = [
  { id: 'home', title: 'Home', url: '/', setup: 'public' },
  { id: 'work', title: 'Work index', url: '/work', setup: 'public' },
  { id: 'case', title: 'Case study (GraphRAG)', url: '/work/graph-rag-portfolio-platform', setup: 'public' },
  { id: 'profile', title: 'Profile', url: '/profile', setup: 'public' },
  { id: 'graph', title: 'Knowledge graph', url: '/graph', setup: 'public' },
  { id: 'chat', title: 'Chat', url: '/chat', setup: 'public' },
  { id: 'vision', title: 'Vision', url: '/vision', setup: 'public' },
  { id: 'admin-hub', title: 'Admin · CMS Hub', url: '/admin', setup: 'admin' },
  { id: 'admin-projects', title: 'Admin · Projects', url: '/admin/projects', setup: 'admin' },
  { id: 'admin-skills', title: 'Admin · Skills', url: '/admin/skills', setup: 'admin' },
  { id: 'admin-media', title: 'Admin · Media', url: '/admin/media', setup: 'admin' },
  { id: 'admin-profile', title: 'Admin · Profile', url: '/admin/profile', setup: 'admin' },
  { id: 'admin-settings', title: 'Admin · Settings', url: '/admin/settings', setup: 'admin' },
];

function ensureOut() {
  fs.mkdirSync(OUT, { recursive: true });
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function shouldSkip(name, role) {
  const label = `${name || ''}`.trim();
  if (!label) return true;
  if (SKIP_NAME.test(label)) return true;
  // File inputs masquerading as buttons
  if (/file|browse/i.test(label) && role === 'button') return false;
  return false;
}

async function dismissOverlays(page) {
  await page.keyboard.press('Escape').catch(() => undefined);
  await page.waitForTimeout(120);
  const skip = page.getByRole('button', { name: /Skip Intro/i });
  if (await skip.isVisible().catch(() => false)) {
    await skip.click().catch(() => undefined);
  }
}

async function adminLogin(page) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    await page.goto('/admin/login', { waitUntil: 'domcontentloaded' });
    await page.getByLabel(/Email/i).fill(ADMIN_EMAIL);
    await page.getByLabel(/Password/i).fill(ADMIN_PASSWORD);
    await page.getByRole('button', { name: /Sign in/i }).click();
    try {
      await page.getByRole('heading', { name: /CMS Hub/i }).waitFor({ timeout: 12_000 });
      return;
    } catch {
      if (attempt === 4) throw new Error('Admin login failed');
      await page.waitForTimeout(15_000);
    }
  }
}

/**
 * Collect visible button-like controls in the main content + header (not footer junk).
 * @param {import('@playwright/test').Page} page
 */
async function listControls(page) {
  return page.evaluate(() => {
    const root = document.querySelector('header, app-root, main, #main, .admin, body') || document.body;
    const nodes = Array.from(
      root.querySelectorAll('button, [role="button"], input[type="button"], input[type="submit"]'),
    );
    const seen = new Set();
    const out = [];
    for (const el of nodes) {
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') continue;
      const rect = el.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) continue;
      if (el.disabled || el.getAttribute('aria-disabled') === 'true') continue;
      const name =
        (el.getAttribute('aria-label') ||
          el.getAttribute('title') ||
          (el instanceof HTMLInputElement ? el.value : '') ||
          el.textContent ||
          '')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 80);
      if (!name) continue;
      const key = `${name}|${el.tagName}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        name,
        tag: el.tagName.toLowerCase(),
        role: el.getAttribute('role') || (el.tagName === 'BUTTON' ? 'button' : ''),
        pressed: el.getAttribute('aria-pressed'),
      });
    }
    return out;
  });
}

/**
 * @param {import('@playwright/test').Page} page
 * @param {{ name: string }} control
 * @param {string} pageUrl
 */
async function clickControl(page, control, pageUrl) {
  const before = page.url();
  const errorsBefore = consoleErrors.length;
  const locator = page
    .getByRole('button', { name: control.name, exact: true })
    .or(page.getByRole('button', { name: new RegExp(`^${escapeRegExp(control.name)}$`, 'i') }))
    .first();

  const visible = await locator.isVisible().catch(() => false);
  if (!visible) {
    // Fallback: text match on button
    const alt = page.locator('button, [role="button"]').filter({ hasText: control.name }).first();
    if (!(await alt.isVisible().catch(() => false))) {
      return { status: 'skip', detail: 'not visible at click time' };
    }
    await alt.click({ timeout: 5_000 });
  } else {
    await locator.click({ timeout: 5_000 });
  }

  await page.waitForTimeout(350);
  await dismissOverlays(page);

  const after = page.url();
  const newErrors = consoleErrors.slice(errorsBefore);
  if (newErrors.length) {
    return { status: 'fail', detail: `pageerror: ${newErrors[0]}` };
  }

  // Navigated away from app origin?
  if (!after.startsWith(BASE) && !after.startsWith('about:')) {
    await page.goto(pageUrl, { waitUntil: 'domcontentloaded' });
    return { status: 'fail', detail: `left site → ${after}` };
  }

  // Soft navigation within app — return for more probes
  if (new URL(after).pathname !== new URL(before).pathname) {
    await page.goto(pageUrl, { waitUntil: 'domcontentloaded' });
    await dismissOverlays(page);
    return { status: 'pass', detail: `navigated to ${new URL(after).pathname} (restored)` };
  }

  return { status: 'pass', detail: 'ok' };
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Page-specific functional checks beyond blind clicks. */
async function scenarioProbes(page, pageId) {
  /** @type {{ name: string, status: string, detail: string }[]} */
  const actions = [];

  const push = (name, status, detail = '') => actions.push({ name, status, detail });

  try {
    if (pageId === 'home') {
      const th = page.getByRole('button', { name: 'TH', exact: true });
      await th.click();
      await page.waitForFunction(() => document.documentElement.lang === 'th', { timeout: 5_000 });
      push('Locale → TH', 'pass', 'html[lang=th]');
      await page.getByRole('button', { name: 'EN', exact: true }).click();
      await page.waitForFunction(() => document.documentElement.lang === 'en', { timeout: 5_000 });
      push('Locale → EN', 'pass');

      const look = page.getByRole('button', { name: /Appearance|Look|หน้าตา/i });
      if (await look.isVisible().catch(() => false)) {
        await look.click();
        const panel = page.getByRole('dialog', { name: /Appearance|หน้าตา/i });
        await panel.waitFor({ timeout: 5_000 });
        push('Open Appearance', 'pass');
        await page.keyboard.press('Escape');
      }

      const askFab = page.getByRole('button', { name: /Ask AI about my experience/i });
      if (await askFab.isVisible().catch(() => false)) {
        await askFab.click();
        await page.getByRole('textbox').first().waitFor({ timeout: 5_000 });
        push('Open Ask dock', 'pass');
        await page.keyboard.press('Escape');
      }
    }

    if (pageId === 'work') {
      const list = page.getByRole('button', { name: /^List$/i });
      if (await list.isVisible().catch(() => false)) {
        await list.click();
        push('Work layout → List', 'pass');
      }
      const grid = page.getByRole('button', { name: /^Grid$/i });
      if (await grid.isVisible().catch(() => false)) {
        await grid.click();
        push('Work layout → Grid', 'pass');
      }
      const clear = page.getByRole('button', { name: /Clear filters/i });
      if (await clear.isVisible().catch(() => false)) {
        await clear.click();
        push('Clear filters', 'pass');
      }
    }

    if (pageId === 'case') {
      const copy = page.getByRole('button', { name: /Copy link/i });
      if (await copy.isVisible().catch(() => false)) {
        await copy.click();
        push('Copy link', 'pass');
      }
    }

    if (pageId === 'graph') {
      for (const name of ['Core', 'All', 'Top 20', 'Lengthen edges', 'Labels', 'Physics']) {
        const btn = page.getByRole('button', { name: new RegExp(`^${name}$`, 'i') }).first();
        if (await btn.isVisible().catch(() => false)) {
          await btn.click();
          await page.waitForTimeout(200);
          push(`Graph · ${name}`, 'pass');
        }
      }
      const list = page.getByRole('button', { name: /^List$/i });
      if (await list.isVisible().catch(() => false)) {
        await list.click();
        push('Graph · List view', 'pass');
        const graph = page.getByRole('button', { name: /^Graph$/i });
        if (await graph.isVisible().catch(() => false)) await graph.click();
      }
    }

    if (pageId === 'chat') {
      const box = page.getByRole('textbox').first();
      await box.fill('Name one GraphRAG dependency in this portfolio.');
      const [req] = await Promise.all([
        page.waitForRequest((r) => r.url().includes('/chat/stream') && r.method() === 'POST', {
          timeout: 8_000,
        }).catch(() => null),
        page.getByRole('button', { name: 'Ask', exact: true }).click(),
      ]);
      if (!req) {
        push('Ask', 'partial', 'no /chat/stream request (rate limit or UI block)');
      } else {
        await page.waitForTimeout(2_500);
        const err = await page.locator('[role="alert"], .error, p.error').first().isVisible().catch(() => false);
        const bubble = await page.locator('article.bubble, [data-role="assistant"]').first().isVisible().catch(() => false);
        if (bubble) push('Ask → assistant bubble', 'pass');
        else if (err) push('Ask → error/rate-limit UI', 'partial', 'readable error shown');
        else push('Ask', 'partial', 'stream started; no bubble yet');
      }
      const stop = page.getByRole('button', { name: /Stop/i }).first();
      if (await stop.isVisible().catch(() => false)) {
        await stop.click();
        push('Stop stream', 'pass');
      }
    }

    if (pageId === 'vision') {
      for (const name of ['Bounding boxes', 'Skeleton', 'Boxes + skeleton', 'Face', 'Hands']) {
        const btn = page.getByRole('button', { name: new RegExp(name, 'i') }).first();
        if (await btn.isVisible().catch(() => false)) {
          await btn.click();
          await page.waitForTimeout(150);
          const pressed = await btn.getAttribute('aria-pressed');
          push(`Overlay · ${name}`, pressed === 'true' || pressed === null ? 'pass' : 'partial', `aria-pressed=${pressed}`);
        }
      }
      const details = page.locator('details.vision__panel').first();
      if (await details.count()) {
        const toggled = await details.evaluate((el) => {
          if (!(el instanceof HTMLDetailsElement)) return false;
          const before = el.open;
          el.open = !before;
          return el.open !== before;
        });
        push('Toggle Details', toggled ? 'pass' : 'partial', toggled ? 'open flipped' : 'could not flip');
      }
    }

    if (pageId === 'admin-hub') {
      const apply = page.getByRole('button', { name: /Apply feedback policy/i });
      if (await apply.isVisible().catch(() => false)) {
        await apply.click();
        await page.waitForTimeout(800);
        push('Apply feedback policy', 'pass');
      }
    }
  } catch (err) {
    push('scenario', 'fail', err instanceof Error ? err.message : String(err));
  }

  return actions;
}

async function probePage(page, def) {
  const entry = {
    pageId: def.id,
    pageTitle: def.title,
    url: def.url,
    actions: /** @type {object[]} */ ([]),
    status: 'pass',
    notes: '',
  };

  try {
    await page.goto(def.url, { waitUntil: 'domcontentloaded' });
    await dismissOverlays(page);
    await page.waitForTimeout(400);

    // Scenario probes first (known-good paths)
    const scenarios = await scenarioProbes(page, def.id);
    entry.actions.push(...scenarios.map((a) => ({ ...a, kind: 'scenario' })));

    // Re-enter page after scenarios that may have navigated
    if (page.url().replace(/\/$/, '') !== (BASE + def.url).replace(/\/$/, '')) {
      await page.goto(def.url, { waitUntil: 'domcontentloaded' });
      await dismissOverlays(page);
    }

    const controls = await listControls(page);
    let clicked = 0;
    for (const control of controls) {
      if (shouldSkip(control.name, control.role)) {
        entry.actions.push({
          name: control.name,
          kind: 'button',
          status: 'skip',
          detail: 'denylist (destructive / permission / write)',
        });
        continue;
      }
      // Cap blind clicks per page to keep runtime sane
      if (clicked >= 25) {
        entry.actions.push({
          name: `(remaining ${controls.length - clicked} buttons)`,
          kind: 'button',
          status: 'skip',
          detail: 'per-page click cap 25',
        });
        break;
      }
      try {
        const result = await clickControl(page, control, def.url);
        entry.actions.push({ name: control.name, kind: 'button', ...result });
        clicked += 1;
      } catch (err) {
        entry.actions.push({
          name: control.name,
          kind: 'button',
          status: 'fail',
          detail: err instanceof Error ? err.message : String(err),
        });
        clicked += 1;
        // recover
        await page.goto(def.url, { waitUntil: 'domcontentloaded' }).catch(() => undefined);
        await dismissOverlays(page);
      }
    }

    const fails = entry.actions.filter((a) => a.status === 'fail').length;
    const partials = entry.actions.filter((a) => a.status === 'partial').length;
    if (fails) entry.status = 'fail';
    else if (partials) entry.status = 'partial';
    else entry.status = 'pass';
  } catch (err) {
    entry.status = 'fail';
    entry.notes = err instanceof Error ? err.message : String(err);
  }

  pages.push(entry);
  const ok = entry.actions.filter((a) => a.status === 'pass').length;
  const skip = entry.actions.filter((a) => a.status === 'skip').length;
  const fail = entry.actions.filter((a) => a.status === 'fail').length;
  console.log(
    `${entry.status.toUpperCase().padEnd(7)} ${def.id} — ${ok} pass / ${skip} skip / ${fail} fail (${entry.actions.length} actions)`,
  );
}

function buildHtml() {
  const when = new Date().toISOString();
  const pass = pages.filter((p) => p.status === 'pass').length;
  const fail = pages.filter((p) => p.status === 'fail').length;
  const partial = pages.filter((p) => p.status === 'partial').length;
  const actionPass = pages.reduce((n, p) => n + p.actions.filter((a) => a.status === 'pass').length, 0);
  const actionFail = pages.reduce((n, p) => n + p.actions.filter((a) => a.status === 'fail').length, 0);
  const actionSkip = pages.reduce((n, p) => n + p.actions.filter((a) => a.status === 'skip').length, 0);

  const sections = pages
    .map((p) => {
      const rows = p.actions
        .map(
          (a) => `<tr>
  <td><code>${escapeHtml(a.kind || '')}</code></td>
  <td>${escapeHtml(a.name)}</td>
  <td><span class="badge badge--${escapeHtml(a.status)}">${escapeHtml(a.status)}</span></td>
  <td class="muted">${escapeHtml(a.detail || '')}</td>
</tr>`,
        )
        .join('\n');
      return `<section id="${escapeHtml(p.pageId)}">
  <h2>${escapeHtml(p.pageTitle)} <span class="badge badge--${escapeHtml(p.status)}">${escapeHtml(p.status)}</span></h2>
  <p class="meta"><a href="${escapeHtml(BASE + p.url)}" target="_blank" rel="noopener">${escapeHtml(p.url)}</a>
  ${p.notes ? ` · ${escapeHtml(p.notes)}` : ''}</p>
  <table>
    <thead><tr><th>Kind</th><th>Control</th><th>Result</th><th>Detail</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="4" class="muted">No actions</td></tr>'}</tbody>
  </table>
</section>`;
    })
    .join('\n');

  return `<!doctype html>
<html lang="en" data-theme="dark">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Click probe — AI Portfolio</title>
  <style>
    :root { --bg:#030a24; --panel:#0a1a4a; --ink:#eaf2ff; --muted:#b8c8f0; --accent:#5b8cff; --line:rgba(168,216,255,.16); --pass:#3dd68c; --fail:#ff6b7a; --partial:#f0c14a; --skip:#8aa0c8; }
    * { box-sizing: border-box; }
    body { margin:0; font-family: Sora, system-ui, sans-serif; color:var(--ink); background:var(--bg); line-height:1.45; }
    main { max-width: 56rem; margin: 0 auto; padding: 2rem 1.25rem 4rem; }
    h1 { font-family: Fraunces, Georgia, serif; margin: 0 0 .4rem; }
    .lede { color: var(--muted); max-width: 40rem; }
    .stats { display:flex; flex-wrap:wrap; gap:.75rem 1.25rem; margin: 1rem 0 1.5rem; color:var(--muted); font-size:.9rem; }
    .stats strong { color: var(--ink); }
    nav { display:flex; flex-wrap:wrap; gap:.4rem; margin-bottom:1.5rem; }
    nav a { color:var(--accent); text-decoration:none; font-size:.8rem; padding:.25rem .55rem; border:1px solid var(--line); border-radius:999px; }
    section { margin-bottom: 2rem; padding: 1rem; background: color-mix(in srgb, var(--panel) 85%, transparent); border:1px solid var(--line); border-radius:12px; }
    h2 { margin: 0 0 .5rem; font-size:1.05rem; display:flex; gap:.5rem; align-items:center; flex-wrap:wrap; }
    .meta { margin: 0 0 .75rem; font-size:.82rem; color:var(--muted); }
    .meta a { color: var(--accent); }
    table { width:100%; border-collapse: collapse; font-size:.82rem; }
    th, td { text-align:left; padding:.35rem .4rem; border-bottom:1px solid var(--line); vertical-align:top; }
    th { color:var(--muted); font-weight:600; }
    .badge { font-size:.68rem; font-weight:700; text-transform:uppercase; letter-spacing:.05em; padding:.15rem .4rem; border-radius:5px; }
    .badge--pass { background:color-mix(in srgb,var(--pass) 22%,transparent); color:var(--pass); }
    .badge--fail { background:color-mix(in srgb,var(--fail) 22%,transparent); color:var(--fail); }
    .badge--partial { background:color-mix(in srgb,var(--partial) 22%,transparent); color:var(--partial); }
    .badge--skip { background:color-mix(in srgb,var(--skip) 22%,transparent); color:var(--skip); }
    .muted { color: var(--muted); }
    footer { margin-top: 1.5rem; color:var(--muted); font-size:.8rem; }
    code { color: var(--accent); }
  </style>
</head>
<body>
<main>
  <h1>Click probe</h1>
  <p class="lede">Exercises visible buttons + page scenarios. Skips camera, mic, delete/save/upload, and print. Generated ${escapeHtml(when)} · <code>${escapeHtml(BASE)}</code></p>
  <p class="stats">
    <span><strong>${pages.length}</strong> pages</span>
    <span><strong>${pass}</strong> page pass</span>
    <span><strong>${partial}</strong> page partial</span>
    <span><strong>${fail}</strong> page fail</span>
    <span><strong>${actionPass}</strong> actions pass</span>
    <span><strong>${actionSkip}</strong> skipped</span>
    <span><strong>${actionFail}</strong> actions fail</span>
  </p>
  <nav>${pages.map((p) => `<a href="#${escapeHtml(p.pageId)}">${escapeHtml(p.pageTitle)}</a>`).join('')}</nav>
  ${sections}
  <footer>
    <code>e2e/scripts/click-probe.mjs</code> · denylist avoids destructive CMS writes and webcam/mic.
    ${consoleErrors.length ? `<p class="muted">Captured ${consoleErrors.length} pageerror(s) overall.</p>` : ''}
  </footer>
</main>
</body>
</html>`;
}

async function main() {
  ensureOut();
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    baseURL: BASE,
    viewport: { width: 1440, height: 900 },
    colorScheme: 'dark',
  });
  await context.addInitScript(() => {
    localStorage.setItem('ai_portfolio_locale', 'en');
    localStorage.setItem('ai-portfolio-theme', 'dark');
    localStorage.setItem('ai-portfolio-style', 'modern');
    localStorage.setItem('ai-portfolio-intro-seen', '1');
  });

  const page = await context.newPage();
  page.on('pageerror', (err) => {
    consoleErrors.push(err.message);
  });

  let adminReady = false;
  for (const def of PAGES) {
    if (def.setup === 'admin' && !adminReady) {
      await adminLogin(page);
      adminReady = true;
    }
    await probePage(page, def);
  }

  await browser.close();

  fs.writeFileSync(
    path.join(OUT, 'results.json'),
    JSON.stringify({ base: BASE, when: new Date().toISOString(), pages, consoleErrors }, null, 2),
  );
  fs.writeFileSync(path.join(OUT, 'index.html'), buildHtml(), 'utf8');
  console.log(`\nReport: ${path.join(OUT, 'index.html')}`);
  const failed = pages.filter((p) => p.status === 'fail').length;
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
