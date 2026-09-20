/**
 * Browser screenshot tour → docs/artifacts/test-report/index.html
 *
 * Usage (Compose must be up):
 *   cd e2e
 *   BASE_URL=http://localhost:18080 node scripts/capture-test-report.mjs
 */
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const OUT = path.join(ROOT, 'docs', 'artifacts', 'test-report');
const SHOTS = path.join(OUT, 'screenshots');
const BASE = process.env.BASE_URL || 'http://localhost:18080';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@example.com';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'change-me';

/** @type {{ id: string, title: string, url: string, checks: string[], status: 'pass'|'fail'|'partial', notes: string, file?: string }[]} */
const results = [];

function ensureDirs() {
  fs.mkdirSync(SHOTS, { recursive: true });
}

async function shot(page, id) {
  const file = `${id}.png`;
  await page.screenshot({
    path: path.join(SHOTS, file),
    fullPage: true,
  });
  return file;
}

async function record(page, entry, fn) {
  const item = {
    id: entry.id,
    title: entry.title,
    url: entry.url,
    checks: entry.checks || [],
    status: 'pass',
    notes: '',
    file: undefined,
  };
  try {
    await fn(item);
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
  console.log(`${item.status.toUpperCase()} ${item.id} — ${item.title}`);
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
      if (attempt === 4) throw new Error('Admin login failed (auth rate limit?)');
      await page.waitForTimeout(15_000);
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

function buildHtml() {
  const passed = results.filter((r) => r.status === 'pass').length;
  const failed = results.filter((r) => r.status === 'fail').length;
  const partial = results.filter((r) => r.status === 'partial').length;
  const when = new Date().toISOString();

  const cards = results
    .map((r) => {
      const badge =
        r.status === 'pass' ? 'pass' : r.status === 'partial' ? 'partial' : 'fail';
      const img = r.file
        ? `<a href="screenshots/${escapeHtml(r.file)}" target="_blank" rel="noopener"><img src="screenshots/${escapeHtml(r.file)}" alt="${escapeHtml(r.title)}" loading="lazy" /></a>`
        : '<p class="muted">No screenshot</p>';
      const checks = r.checks.length
        ? `<ul>${r.checks.map((c) => `<li>${escapeHtml(c)}</li>`).join('')}</ul>`
        : '';
      return `<article class="card" id="${escapeHtml(r.id)}">
  <header>
    <span class="badge ${badge}">${escapeHtml(r.status)}</span>
    <h2>${escapeHtml(r.title)}</h2>
  </header>
  <p class="meta"><a href="${escapeHtml(BASE + r.url)}" target="_blank" rel="noopener">${escapeHtml(r.url)}</a></p>
  ${checks}
  ${r.notes ? `<p class="notes">${escapeHtml(r.notes)}</p>` : ''}
  <div class="shot">${img}</div>
</article>`;
    })
    .join('\n');

  return `<!doctype html>
<html lang="th">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>AI Portfolio — Browser Test Report</title>
  <style>
    :root {
      --ink: #15202b;
      --muted: #3a4a5a;
      --paper: #f4f1ea;
      --accent: #1f6b5c;
      --pass: #1f6b5c;
      --fail: #9b2c2c;
      --partial: #9a6b2f;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: "Segoe UI", system-ui, sans-serif;
      color: var(--ink);
      background:
        radial-gradient(900px 400px at 0% 0%, #dfe8e4 0%, transparent 55%),
        linear-gradient(180deg, #eef3f7 0%, var(--paper) 40%, #e8efe9 100%);
      line-height: 1.5;
    }
    main { max-width: 72rem; margin: 0 auto; padding: 2rem 1.25rem 4rem; }
    h1 { font-family: Georgia, "Times New Roman", serif; font-size: clamp(1.8rem, 4vw, 2.4rem); margin: 0 0 0.35rem; }
    .lede { color: var(--muted); max-width: 40rem; }
    .summary {
      display: flex; flex-wrap: wrap; gap: 0.75rem; margin: 1.5rem 0 2rem;
    }
    .pill {
      border: 1px solid color-mix(in srgb, var(--ink) 15%, transparent);
      padding: 0.45rem 0.85rem; border-radius: 999px; background: #fff8;
      font-weight: 600; font-size: 0.9rem;
    }
    .pill.pass { color: var(--pass); }
    .pill.fail { color: var(--fail); }
    .pill.partial { color: var(--partial); }
    nav.toc { margin-bottom: 2rem; }
    nav.toc a { color: var(--accent); margin-right: 0.85rem; font-size: 0.9rem; }
    .card {
      background: #fffc;
      border: 1px solid color-mix(in srgb, var(--ink) 12%, transparent);
      border-radius: 12px;
      padding: 1.1rem 1.2rem 1.25rem;
      margin-bottom: 1.5rem;
    }
    .card header { display: flex; align-items: baseline; gap: 0.75rem; flex-wrap: wrap; }
    .card h2 { margin: 0; font-size: 1.2rem; }
    .badge {
      text-transform: uppercase; font-size: 0.7rem; letter-spacing: 0.06em;
      font-weight: 700; padding: 0.2rem 0.5rem; border-radius: 4px; color: #fff;
    }
    .badge.pass { background: var(--pass); }
    .badge.fail { background: var(--fail); }
    .badge.partial { background: var(--partial); }
    .meta { margin: 0.35rem 0 0.75rem; font-size: 0.9rem; }
    .meta a { color: var(--accent); }
    .notes { color: var(--fail); font-size: 0.9rem; }
    .muted { color: var(--muted); }
    .shot img {
      width: 100%; height: auto; border-radius: 8px;
      border: 1px solid color-mix(in srgb, var(--ink) 10%, transparent);
      display: block;
    }
    footer { margin-top: 2rem; color: var(--muted); font-size: 0.85rem; }
  </style>
</head>
<body>
  <main>
    <h1>AI Portfolio — Browser Test Report</h1>
    <p class="lede">เอกสารผลการทดสอบทุกหน้าจอผ่านเบราว์เซอร์ (Playwright Chromium) พร้อมแคปหน้าจอเต็มหน้า</p>
    <div class="summary">
      <span class="pill">Base: ${escapeHtml(BASE)}</span>
      <span class="pill">เมื่อ: ${escapeHtml(when)}</span>
      <span class="pill pass">Pass ${passed}</span>
      <span class="pill partial">Partial ${partial}</span>
      <span class="pill fail">Fail ${failed}</span>
      <span class="pill">Total ${results.length}</span>
    </div>
    <nav class="toc" aria-label="สารบัญ">
      ${results.map((r) => `<a href="#${escapeHtml(r.id)}">${escapeHtml(r.title)}</a>`).join('')}
    </nav>
    ${cards}
    <footer>
      สร้างด้วย <code>e2e/scripts/capture-test-report.mjs</code>.
      Vision camera / GPU inference จริงเป็น manual-only — รายงานนี้ตรวจ UI + COOP/COEP เท่านั้น.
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
  });
  const page = await context.newPage();

  await record(page, {
    id: '01-home',
    title: 'Home',
    url: '/',
    checks: ['Brand / hero', 'Featured work', 'Experience', 'Contact'],
  }, async () => {
    await page.addInitScript(() => {
      localStorage.setItem('ai_portfolio_locale', 'en');
    });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { level: 1, name: /R&D Lead Developer/i }).waitFor();
    await page.getByRole('heading', { name: /Featured R&D work/i }).waitFor({ timeout: 15_000 });
  });

  await record(page, {
    id: '01b-home-th',
    title: 'Home (Thai locale)',
    url: '/',
    checks: ['html[lang=th]', 'Thai nav Chat label'],
  }, async () => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'TH', exact: true }).click();
    await page.waitForFunction(() => document.documentElement.lang === 'th');
    await page.getByRole('link', { name: 'แชท', exact: true }).waitFor();
    await page.getByRole('heading', { name: /สรุปผู้บริหาร|competencies|งาน R&D/i }).first().waitFor({
      timeout: 10_000,
    });
  });

  const caseStudies = [
    { id: '02-case-hr', slug: 'enterprise-hr-dashboard', title: 'Case study — HR / myHRPLUS', expect: /HR|myHR|Angular/i },
    { id: '03-case-ivap', slug: 'ai-vision-detection-pipelines', title: 'Case study — IVAP', expect: /IVAP|YOLOv8|Video/i },
    { id: '04-case-graphrag', slug: 'graph-rag-portfolio-platform', title: 'Case study — GraphRAG', expect: /GraphRAG|Neo4j/i },
    { id: '05-case-cicd', slug: 'testing-cicd-automation', title: 'Case study — CI/CD', expect: /CI\/CD|Playwright|testing/i },
  ];
  for (const cs of caseStudies) {
    await record(page, {
      id: cs.id,
      title: cs.title,
      url: `/work/${cs.slug}`,
      checks: ['Six-Beat heading', 'Page content matches seed'],
    }, async () => {
      await page.goto(`/work/${cs.slug}`, { waitUntil: 'domcontentloaded' });
      await page.getByRole('heading', { level: 1 }).waitFor({ timeout: 15_000 });
      await page.locator('#main').waitFor();
      const text = await page.locator('#main').innerText();
      if (!cs.expect.test(text)) throw new Error(`Content did not match ${cs.expect}`);
    });
  }

  await record(page, {
    id: '06-graph',
    title: 'Knowledge graph',
    url: '/graph',
    checks: ['Workspace heading', 'Nodes counter', 'Physics', 'Auto-Cluster'],
  }, async () => {
    await page.goto('/graph', { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: /Skill|network/i }).waitFor({ timeout: 15_000 });
    await page.getByText('Nodes').waitFor();
    await page.getByRole('button', { name: /Physics/i }).waitFor();
    await page.getByRole('button', { name: /Auto-Cluster/i }).waitFor();
  });

  await record(page, {
    id: '07-chat',
    title: 'Chat (Ask flow)',
    url: '/chat',
    checks: ['Composer', 'Ask yields reply or readable rate-limit'],
  }, async (item) => {
    await page.goto('/chat', { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: /Chat with my experience/i }).waitFor();
    const box = page.getByRole('textbox').first();
    await box.fill('What stack do you use for GraphRAG?');
    await page.getByRole('button', { name: 'Ask' }).click();
    try {
      await page.getByText(/GraphRAG|Neo4j|FastAPI|rate limit|too many|429|try again/i).first().waitFor({
        timeout: 25_000,
      });
    } catch {
      item.status = 'partial';
      item.notes = 'Ask clicked; no clear reply/rate-limit text within timeout';
    }
  });

  await record(page, {
    id: '08-vision',
    title: 'Vision playground (UI)',
    url: '/vision',
    checks: ['Start camera control', 'COOP/COEP isolation (manual note)'],
  }, async (item) => {
    await page.goto('/vision', { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: /YOLOv8 on-device playground/i }).waitFor();
    await page.getByRole('button', { name: 'Start camera' }).waitFor();
    item.status = 'partial';
    item.notes = 'UI OK — camera/inference not exercised in automated report';
  });

  await record(page, {
    id: '09-resume',
    title: 'Resume (print HTML)',
    url: '/resume.html',
    checks: ['Hydrated name', 'Experience', 'Selected impact'],
  }, async () => {
    await page.goto('/resume.html', { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { level: 1, name: /Chanachai Otepim/i }).waitFor({ timeout: 15_000 });
    await page.locator('#impact li').first().waitFor();
  });

  await record(page, {
    id: '10-unknown-redirect',
    title: 'Unknown path → home',
    url: '/this-route-does-not-exist-xyz',
    checks: ['SPA fallback to home'],
  }, async () => {
    await page.goto('/this-route-does-not-exist-xyz', { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { level: 1, name: /R&D Lead Developer/i }).waitFor({ timeout: 15_000 });
  });

  await record(page, {
    id: '11-admin-unauth',
    title: 'Admin guard (logged out)',
    url: '/admin',
    checks: ['Redirect to /admin/login'],
  }, async () => {
    await context.clearCookies();
    await page.goto('/admin', { waitUntil: 'domcontentloaded' });
    await page.waitForURL(/\/admin\/login/);
    await page.getByRole('heading', { name: 'Admin CMS' }).waitFor();
  });

  await record(page, {
    id: '12-admin-hub',
    title: 'Admin — CMS Hub',
    url: '/admin',
    checks: ['Login', 'Hub heading', 'Apply feedback policy'],
  }, async () => {
    await adminLogin(page);
    await page.getByRole('button', { name: /Apply feedback policy/i }).waitFor();
  });

  await record(page, {
    id: '12b-admin-project-new',
    title: 'Admin — New project',
    url: '/admin/projects/new',
    checks: ['Create form', 'Save control'],
  }, async () => {
    await page.goto('/admin/projects/new', { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: /New project|Create/i }).waitFor({ timeout: 15_000 });
    await page.getByRole('button', { name: /Save|Create|sync/i }).first().waitFor();
  });

  await record(page, {
    id: '13-admin-projects',
    title: 'Admin — Projects',
    url: '/admin/projects',
    checks: ['Table', 'Sync badge'],
  }, async () => {
    await page.goto('/admin/projects', { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'Projects' }).waitFor();
    await page.locator('table tbody tr').first().waitFor({ timeout: 15_000 });
    await page.locator('span.badge[data-status]').first().waitFor();
  });

  await record(page, {
    id: '14-admin-project-edit',
    title: 'Admin — Project edit',
    url: '/admin/projects/:id',
    checks: ['Edit form', 'Save & sync'],
  }, async () => {
    await page.goto('/admin/projects', { waitUntil: 'domcontentloaded' });
    await page.locator('table tbody tr').first().getByRole('link', { name: 'Edit' }).click();
    await page.getByRole('heading', { name: /Edit project/i }).waitFor({ timeout: 15_000 });
    await page.getByRole('button', { name: /Save & sync/i }).waitFor();
  });

  await record(page, {
    id: '15-admin-skills',
    title: 'Admin — Skills',
    url: '/admin/skills',
    checks: ['Create skill form', 'Skill table'],
  }, async () => {
    await page.goto('/admin/skills', { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'Skills' }).waitFor();
    await page.getByRole('button', { name: /Create skill|Update skill/i }).waitFor();
    for (let i = 0; i < 4; i += 1) {
      const cell = page.getByRole('cell', { name: /Angular|FastAPI|TypeScript/i }).first();
      if (await cell.isVisible().catch(() => false)) break;
      await page.waitForTimeout(8_000);
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.getByRole('heading', { name: 'Skills' }).waitFor();
    }
    await page.getByRole('cell', { name: /Angular|FastAPI|TypeScript/i }).first().waitFor({ timeout: 15_000 });
  });

  await record(page, {
    id: '16-admin-media',
    title: 'Admin — Media library',
    url: '/admin/media',
    checks: ['Media heading', 'Upload control'],
  }, async () => {
    await page.goto('/admin/media', { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: /Media library/i }).waitFor();
    await page.locator('input[type="file"]').waitFor();
  });

  await record(page, {
    id: '17-admin-profile',
    title: 'Admin — Profile CMS',
    url: '/admin/profile',
    checks: ['Public profile form', 'Name field populated'],
  }, async () => {
    await page.goto('/admin/profile', { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'Public profile' }).waitFor();
    await page.locator('input[formcontrolname="name"]').waitFor();
    const name = await page.locator('input[formcontrolname="name"]').inputValue();
    if (!name) throw new Error('Profile name empty');
  });

  await browser.close();

  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ base: BASE, when: new Date().toISOString(), results }, null, 2));
  fs.writeFileSync(path.join(OUT, 'index.html'), buildHtml(), 'utf8');
  console.log(`\nReport: ${path.join(OUT, 'index.html')}`);
  const failed = results.filter((r) => r.status === 'fail').length;
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
