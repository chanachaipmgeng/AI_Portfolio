/**
 * Capture all public + admin screens in Appearance style modern + dark theme.
 * Output: docs/artifacts/dark-modern/index.html + screenshots/
 *
 * Usage (Compose up):
 *   cd e2e
 *   $env:BASE_URL='http://localhost:18080'
 *   $env:ADMIN_EMAIL='admin@example.com'
 *   $env:ADMIN_PASSWORD='change-me'
 *   npm run test:dark-modern
 */
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const OUT = path.join(ROOT, 'docs', 'artifacts', 'dark-modern');
const SHOTS = path.join(OUT, 'screenshots');
const BASE = process.env.BASE_URL || 'http://localhost:18080';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@example.com';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'change-me';

/** @type {{ id: string, section: string, title: string, url: string, status: 'pass'|'fail'|'partial', notes: string, file?: string }[]} */
const results = [];

const CASE_STUDIES = [
  { slug: 'enterprise-hr-dashboard', title: 'Case — HR / myHRPLUS', expect: /HR|myHR|Angular/i },
  { slug: 'ai-vision-detection-pipelines', title: 'Case — IVAP', expect: /IVAP|YOLOv8|Video|vision/i },
  { slug: 'graph-rag-portfolio-platform', title: 'Case — GraphRAG Portfolio', expect: /GraphRAG|Neo4j/i },
  { slug: 'testing-cicd-automation', title: 'Case — CI/CD Automation', expect: /CI\/CD|Playwright|testing/i },
  { slug: 'dgf-enterprise-ynex', title: 'Case — DGF / YNEX', expect: /DGF|YNEX|Angular/i },
  { slug: 'planetarium-eticket-booking', title: 'Case — eTicket Planetarium', expect: /eTicket|Planetarium|ticket/i },
  { slug: 'myskill-x-hrd', title: 'Case — mySkill-X HRD', expect: /mySkill|HRD|Skill/i },
  { slug: 'zeeme-plus-mobile-ess', title: 'Case — ZeemePlus Mobile ESS', expect: /Zeeme|ESS|mobile|Ionic/i },
];

function ensureDirs() {
  fs.mkdirSync(SHOTS, { recursive: true });
  for (const name of fs.readdirSync(SHOTS)) {
    if (name.endsWith('.png')) {
      try {
        fs.unlinkSync(path.join(SHOTS, name));
      } catch {
        /* ignore */
      }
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

async function forceDarkModern(context) {
  await context.addInitScript(() => {
    localStorage.setItem('ai_portfolio_locale', 'en');
    localStorage.setItem('ai-portfolio-theme', 'dark');
    localStorage.setItem('ai-portfolio-style', 'modern');
    localStorage.setItem('ai-portfolio-intro-seen', '1');
    localStorage.removeItem('ai-portfolio-accent');
  });
}

async function assertDarkModern(page) {
  await page.waitForFunction(() => {
    const root = document.documentElement;
    return root.getAttribute('data-theme') === 'dark' && root.getAttribute('data-style') === 'modern';
  }, { timeout: 8_000 });
}

async function neutralizeLayoutHints(page) {
  await page.addStyleTag({
    content: `
      *, *::before, *::after {
        content-visibility: visible !important;
        contain-intrinsic-size: none !important;
      }
      .reveal { opacity: 1 !important; transform: none !important; transition: none !important; }
      .sda-rise, .sda-grow, .animate-rise, .animate-rise-delay, .animate-rise-late, .page-enter, .page-enter-fast {
        animation: none !important; opacity: 1 !important; transform: none !important;
      }
    `,
  });
  await page.evaluate(() => {
    document.querySelectorAll('.reveal').forEach((el) => el.classList.add('is-revealed'));
  });
}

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
  await page.waitForTimeout(100);
}

async function shot(page, id) {
  await neutralizeLayoutHints(page);
  await settleDocumentHeight(page);
  const file = `${id}.png`;
  const dest = path.join(SHOTS, file);
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      await page.screenshot({ path: dest, fullPage: true });
      return file;
    } catch (err) {
      if (attempt === 3) throw err;
      await page.waitForTimeout(400);
    }
  }
  return file;
}

async function record(page, entry, fn) {
  const item = {
    id: entry.id,
    section: entry.section,
    title: entry.title,
    url: entry.url,
    status: 'pass',
    notes: '',
    file: undefined,
  };
  try {
    await fn(item);
    await assertDarkModern(page).catch(() => {
      item.status = 'partial';
      item.notes = (item.notes ? item.notes + '; ' : '') + 'data-theme/style not dark+modern';
    });
    item.file = await shot(page, entry.id);
  } catch (err) {
    item.status = 'fail';
    item.notes = err instanceof Error ? err.message : String(err);
    try {
      item.file = await shot(page, entry.id);
    } catch {
      /* ignore */
    }
  }
  results.push(item);
  console.log(`${item.status.toUpperCase().padEnd(7)} ${item.id} — ${item.title}`);
}

async function adminLogin(page) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    await page.goto('/admin/login', { waitUntil: 'domcontentloaded' });
    await assertDarkModern(page).catch(() => undefined);
    await page.getByLabel(/Email/i).fill(ADMIN_EMAIL);
    await page.getByLabel(/Password/i).fill(ADMIN_PASSWORD);
    await page.getByRole('button', { name: /Sign in/i }).click();
    try {
      await page.getByRole('heading', { name: /CMS Hub/i }).waitFor({ timeout: 12_000 });
      return;
    } catch {
      if (attempt === 4) throw new Error('Admin login failed (auth rate limit?)');
      await page.waitForTimeout(15_000);
    }
  }
}

function buildHtml() {
  const when = new Date().toISOString();
  const passed = results.filter((r) => r.status === 'pass').length;
  const failed = results.filter((r) => r.status === 'fail').length;
  const partial = results.filter((r) => r.status === 'partial').length;
  const sections = [...new Set(results.map((r) => r.section))];

  const nav = sections
    .map((s) => `<a href="#sec-${escapeHtml(s.replace(/\s+/g, '-'))}">${escapeHtml(s)}</a>`)
    .join('');

  const blocks = sections
    .map((section) => {
      const cards = results
        .filter((r) => r.section === section)
        .map((r) => {
          const img = r.file
            ? `<a href="screenshots/${escapeHtml(r.file)}" target="_blank" rel="noopener"><img src="screenshots/${escapeHtml(r.file)}" alt="${escapeHtml(r.title)}" loading="lazy" /></a>`
            : '<p class="muted">No screenshot</p>';
          return `<article class="card" id="${escapeHtml(r.id)}">
  <header>
    <h3>${escapeHtml(r.title)}</h3>
    <span class="badge badge--${escapeHtml(r.status)}">${escapeHtml(r.status)}</span>
  </header>
  <p class="meta"><a href="${escapeHtml(BASE + r.url)}" target="_blank" rel="noopener">${escapeHtml(r.url)}</a></p>
  ${r.notes ? `<p class="notes">${escapeHtml(r.notes)}</p>` : ''}
  ${img}
</article>`;
        })
        .join('\n');
      return `<section id="sec-${escapeHtml(section.replace(/\s+/g, '-'))}">
  <h2>${escapeHtml(section)}</h2>
  <div class="grid">${cards}</div>
</section>`;
    })
    .join('\n');

  return `<!doctype html>
<html lang="en" data-theme="dark" data-style="modern">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Dark · Modern screen tour — AI Portfolio</title>
  <style>
    :root {
      --bg: #030a24; --panel: #0a1a4a; --ink: #eaf2ff; --muted: #b8c8f0;
      --accent: #5b8cff; --line: rgba(168, 216, 255, 0.16); --pass: #3dd68c; --fail: #ff6b7a; --partial: #f0c14a;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0; font-family: Sora, system-ui, sans-serif; color: var(--ink);
      background: radial-gradient(900px 480px at 20% -10%, rgba(91,140,255,.22), transparent 55%), var(--bg);
      line-height: 1.5;
    }
    main { max-width: 72rem; margin: 0 auto; padding: 2rem 1.25rem 4rem; }
    h1 { font-family: Fraunces, Georgia, serif; letter-spacing: -0.03em; margin: 0 0 .4rem; font-size: clamp(1.8rem, 4vw, 2.4rem); }
    .lede { color: var(--muted); max-width: 42rem; margin: 0 0 1.25rem; }
    .stats { display: flex; flex-wrap: wrap; gap: .75rem 1.25rem; margin: 0 0 1.5rem; color: var(--muted); font-size: .9rem; }
    .stats strong { color: var(--ink); }
    nav { display: flex; flex-wrap: wrap; gap: .5rem; margin-bottom: 2rem; }
    nav a {
      color: var(--accent); text-decoration: none; font-size: .82rem; font-weight: 600;
      padding: .35rem .65rem; border: 1px solid var(--line); border-radius: 999px; background: color-mix(in srgb, var(--panel) 80%, transparent);
    }
    section { margin-bottom: 2.5rem; }
    h2 { font-size: 1.15rem; letter-spacing: .04em; text-transform: uppercase; color: var(--accent); border-bottom: 1px solid var(--line); padding-bottom: .4rem; }
    .grid { display: grid; gap: 1.25rem; grid-template-columns: 1fr; }
    @media (min-width: 900px) { .grid { grid-template-columns: 1fr 1fr; } }
    .card {
      background: color-mix(in srgb, var(--panel) 88%, transparent); border: 1px solid var(--line);
      border-radius: 14px; padding: .9rem; overflow: hidden;
    }
    .card header { display: flex; justify-content: space-between; gap: .75rem; align-items: start; margin-bottom: .35rem; }
    .card h3 { margin: 0; font-size: 1rem; }
    .meta { margin: 0 0 .5rem; font-size: .8rem; }
    .meta a { color: var(--accent); }
    .notes { margin: 0 0 .65rem; font-size: .82rem; color: var(--partial); }
    .badge { font-size: .72rem; font-weight: 700; text-transform: uppercase; letter-spacing: .06em; padding: .2rem .45rem; border-radius: 6px; }
    .badge--pass { background: color-mix(in srgb, var(--pass) 22%, transparent); color: var(--pass); }
    .badge--fail { background: color-mix(in srgb, var(--fail) 22%, transparent); color: var(--fail); }
    .badge--partial { background: color-mix(in srgb, var(--partial) 22%, transparent); color: var(--partial); }
    img { display: block; width: 100%; height: auto; border-radius: 10px; border: 1px solid var(--line); background: #000; }
    .muted { color: var(--muted); }
    footer { margin-top: 2rem; color: var(--muted); font-size: .82rem; }
    code { color: var(--accent); }
  </style>
</head>
<body>
  <main>
    <h1>Dark · Modern screen tour</h1>
    <p class="lede">Full public + admin capture with <code>data-theme=dark</code> and <code>data-style=modern</code> only. Generated ${escapeHtml(when)} against <code>${escapeHtml(BASE)}</code>.</p>
    <p class="stats">
      <span><strong>${results.length}</strong> screens</span>
      <span><strong>${passed}</strong> pass</span>
      <span><strong>${partial}</strong> partial</span>
      <span><strong>${failed}</strong> fail</span>
    </p>
    <nav aria-label="Sections">${nav}</nav>
    ${blocks}
    <footer>
      Created by <code>e2e/scripts/capture-dark-modern.mjs</code> ·
      Vision camera inference and live mic are not exercised.
    </footer>
  </main>
</body>
</html>`;
}

async function main() {
  ensureDirs();
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    baseURL: BASE,
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    colorScheme: 'dark',
  });
  await forceDarkModern(context);
  const page = await context.newPage();

  // ── Public ──
  await record(page, { id: '01-home', section: 'Public', title: 'Home', url: '/' }, async () => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { level: 1 }).first().waitFor({ timeout: 15_000 });
    await page.getByRole('heading', { name: /Featured work/i }).waitFor({ timeout: 15_000 });
  });

  await record(page, { id: '02-work', section: 'Public', title: 'Work index', url: '/work' }, async () => {
    await page.goto('/work', { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: /All work/i }).waitFor({ timeout: 15_000 });
  });

  for (const [i, cs] of CASE_STUDIES.entries()) {
    const n = String(i + 3).padStart(2, '0');
    await record(
      page,
      { id: `${n}-case-${cs.slug}`, section: 'Case studies', title: cs.title, url: `/work/${cs.slug}` },
      async () => {
        await page.goto(`/work/${cs.slug}`, { waitUntil: 'domcontentloaded' });
        await page.getByRole('heading', { level: 1 }).waitFor({ timeout: 15_000 });
        const text = await page.locator('#main, main, body').first().innerText();
        if (!cs.expect.test(text)) throw new Error(`Content did not match ${cs.expect}`);
      },
    );
  }

  await record(page, { id: '11-profile', section: 'Public', title: 'Profile', url: '/profile' }, async () => {
    await page.goto('/profile', { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { level: 1 }).first().waitFor({ timeout: 15_000 });
  });

  await record(page, { id: '12-graph', section: 'Public', title: 'Knowledge graph', url: '/graph' }, async () => {
    await page.goto('/graph', { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: /Skill|network/i }).waitFor({ timeout: 15_000 });
  });

  await record(page, { id: '13-chat', section: 'Public', title: 'Chat', url: '/chat' }, async (item) => {
    await page.goto('/chat', { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: /Chat with my experience/i }).waitFor();
    await page.getByRole('button', { name: 'Ask', exact: true }).waitFor();
    item.notes = 'Composer only — Ask not fired (rate-limit safe)';
  });

  await record(page, { id: '14-vision', section: 'Public', title: 'Vision', url: '/vision' }, async (item) => {
    await page.goto('/vision', { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: /Real-time vision/i }).waitFor({ timeout: 15_000 });
    await page.getByRole('button', { name: /Start camera/i }).waitFor();
    await page.getByRole('button', { name: /^Hands$/i }).waitFor();
    item.status = 'partial';
    item.notes = 'UI OK — camera not started';
  });

  await record(page, { id: '15-resume', section: 'Public', title: 'Resume HTML', url: '/resume.html' }, async () => {
    await page.goto('/resume.html', { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { level: 1, name: /Chanachai/i }).waitFor({ timeout: 15_000 });
  });

  // ── Admin ──
  await record(page, { id: '20-admin-login', section: 'Admin', title: 'Admin login', url: '/admin/login' }, async () => {
    await context.clearCookies();
    await page.goto('/admin/login', { waitUntil: 'domcontentloaded' });
    await page.getByLabel(/Email/i).waitFor();
    await page.getByRole('button', { name: /Sign in/i }).waitFor();
  });

  await record(page, { id: '21-admin-hub', section: 'Admin', title: 'CMS Hub', url: '/admin' }, async () => {
    await adminLogin(page);
    await page.getByRole('button', { name: /Apply feedback policy/i }).waitFor();
  });

  await record(page, { id: '22-admin-projects', section: 'Admin', title: 'Projects', url: '/admin/projects' }, async () => {
    await page.goto('/admin/projects', { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: /Projects/i }).waitFor();
    await page.locator('table tbody tr, a:has-text("Edit"), [href*="/admin/projects/"]').first().waitFor({ timeout: 15_000 });
  });

  await record(page, { id: '23-admin-project-new', section: 'Admin', title: 'New project', url: '/admin/projects/new' }, async () => {
    await page.goto('/admin/projects/new', { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: /New project|Create/i }).waitFor({ timeout: 15_000 });
  });

  await record(page, { id: '24-admin-project-edit', section: 'Admin', title: 'Edit project', url: '/admin/projects/:id' }, async () => {
    await page.goto('/admin/projects', { waitUntil: 'domcontentloaded' });
    const edit = page.getByRole('link', { name: /^Edit$/i }).first();
    await edit.waitFor({ timeout: 15_000 });
    await edit.click();
    await page.getByRole('heading', { name: /Edit project/i }).waitFor({ timeout: 15_000 });
  });

  await record(page, { id: '25-admin-skills', section: 'Admin', title: 'Skills', url: '/admin/skills' }, async () => {
    await page.goto('/admin/skills', { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: /Skills/i }).waitFor();
  });

  await record(page, { id: '26-admin-media', section: 'Admin', title: 'Media library', url: '/admin/media' }, async () => {
    await page.goto('/admin/media', { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: /Media/i }).waitFor();
  });

  await record(page, { id: '27-admin-profile', section: 'Admin', title: 'Public profile CMS', url: '/admin/profile' }, async () => {
    await page.goto('/admin/profile', { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: /Public profile|Profile/i }).waitFor({ timeout: 15_000 });
  });

  await record(page, { id: '28-admin-settings', section: 'Admin', title: 'Settings', url: '/admin/settings' }, async () => {
    await page.goto('/admin/settings', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(500);
    const heading = page.getByRole('heading').first();
    await heading.waitFor({ timeout: 10_000 });
  });

  await browser.close();

  fs.writeFileSync(
    path.join(OUT, 'results.json'),
    JSON.stringify(
      {
        base: BASE,
        when: new Date().toISOString(),
        appearance: { theme: 'dark', style: 'modern' },
        results,
      },
      null,
      2,
    ),
  );
  fs.writeFileSync(path.join(OUT, 'index.html'), buildHtml(), 'utf8');
  console.log(`\nReport: ${path.join(OUT, 'index.html')}`);
  const failed = results.filter((r) => r.status === 'fail').length;
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
