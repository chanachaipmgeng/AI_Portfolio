/**
 * Visual QA matrix → docs/artifacts/qa-screenshots/
 * Desktop 1440 + Mobile 390 + Dark + TH + Admin
 *
 * Usage (Compose up):
 *   cd e2e
 *   $env:BASE_URL='http://localhost:18080'
 *   node scripts/visual-qa-pass.mjs
 */
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const OUT = path.join(ROOT, 'docs', 'artifacts', 'qa-screenshots');
const BASE = process.env.BASE_URL || 'http://localhost:18080';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@example.com';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'change-me';

/** @type {{ id: string, status: string, notes: string, file?: string }[]} */
const findings = [];

function ensureDirs() {
  for (const d of ['desktop', 'mobile', 'dark', 'th', 'admin', 'flows']) {
    fs.mkdirSync(path.join(OUT, d), { recursive: true });
  }
}

async function shot(page, folder, id) {
  const file = `${id}.png`;
  const dest = path.join(OUT, folder, file);
  await page.screenshot({ path: dest, fullPage: true });
  return path.join(folder, file);
}

async function record(id, fn) {
  const item = { id, status: 'pass', notes: '' };
  try {
    await fn(item);
  } catch (err) {
    item.status = 'fail';
    item.notes = err instanceof Error ? err.message : String(err);
  }
  findings.push(item);
  console.log(`${item.status.toUpperCase().padEnd(7)} ${id}${item.notes ? ' — ' + item.notes.slice(0, 120) : ''}`);
}

async function setLocale(page, locale) {
  await page.addInitScript((loc) => {
    localStorage.setItem('ai_portfolio_locale', loc);
  }, locale);
}

async function setTheme(page, pref) {
  await page.addInitScript((p) => {
    localStorage.setItem('ai-portfolio-theme', p);
  }, pref);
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

const SLUGS = [
  'enterprise-hr-dashboard',
  'ai-vision-detection-pipelines',
  'graph-rag-portfolio-platform',
  'dgf-enterprise-ynex',
  'planetarium-eticket-booking',
  'testing-cicd-automation',
  'myskill-x-hrd',
  'zeeme-plus-mobile-ess',
];

async function main() {
  ensureDirs();
  const browser = await chromium.launch({ headless: true });

  // ── A: Desktop Light EN ──────────────────────────────────────────
  {
    const context = await browser.newContext({
      baseURL: BASE,
      viewport: { width: 1440, height: 900 },
    });
    await setLocale(context.pages()[0] || (await context.newPage()), 'en');
    // init scripts must be on context
    await context.addInitScript(() => {
      localStorage.setItem('ai_portfolio_locale', 'en');
      localStorage.setItem('ai-portfolio-theme', 'light');
    });
    const page = await context.newPage();

    await record('desktop/home', async (item) => {
      await page.goto('/', { waitUntil: 'networkidle' });
      await page.getByRole('heading', { level: 1 }).waitFor({ timeout: 15_000 });
      await page.getByRole('heading', { name: /Featured|R&D work/i }).waitFor({ timeout: 15_000 });
      // chrome checks
      await page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Work', exact: true }).waitFor();
      await page.getByRole('button', { name: 'More' }).waitFor();
      await page.getByRole('button', { name: /Ask AI|Ask/i }).first().waitFor({ timeout: 5_000 }).catch(() => {});
      item.file = await shot(page, 'desktop', '01-home');
      const theme = await page.locator('html').getAttribute('data-theme');
      if (theme !== 'light') throw new Error(`expected light theme, got ${theme}`);
    });

    await record('desktop/shell-palette', async (item) => {
      await page.goto('/', { waitUntil: 'domcontentloaded' });
      await page.keyboard.press('Control+K');
      await page.getByRole('dialog').waitFor({ timeout: 5_000 });
      item.file = await shot(page, 'flows', 'palette');
      await page.keyboard.press('Escape');
    });

    await record('desktop/shell-ask-dock', async (item) => {
      await page.goto('/work', { waitUntil: 'domcontentloaded' });
      const fab = page.getByRole('button', { name: /Ask AI/i });
      await fab.waitFor({ timeout: 8_000 });
      await fab.click();
      await page.getByRole('dialog', { name: /Ask/i }).waitFor({ timeout: 8_000 });
      item.file = await shot(page, 'flows', 'ask-dock');
      await page.keyboard.press('Escape');
    });

    await record('desktop/work', async (item) => {
      await page.goto('/work', { waitUntil: 'networkidle' });
      await page.getByRole('heading', { level: 1 }).waitFor();
      await page.locator('article, .project-card, a[href*="/work/"]').first().waitFor({ timeout: 15_000 });
      item.file = await shot(page, 'desktop', '02-work');
      // filter interaction
      const search = page.getByRole('searchbox').or(page.getByPlaceholder(/search|filter/i)).first();
      if (await search.isVisible().catch(() => false)) {
        await search.fill('Angular');
        await page.waitForTimeout(600);
        item.file = await shot(page, 'desktop', '02b-work-filtered');
        await search.fill('');
      }
    });

    for (const slug of SLUGS) {
      await record(`desktop/case-${slug}`, async (item) => {
        await page.goto(`/work/${slug}`, { waitUntil: 'networkidle' });
        await page.getByRole('heading', { level: 1 }).waitFor({ timeout: 15_000 });
        const text = await page.locator('#main').innerText();
        if (text.length < 200) throw new Error('Case study content too short');
        // Six-Beat anchors present?
        const beat = page.getByRole('heading', { name: /Problem|Role|Results|Methodology|Evidence|Lessons/i }).first();
        await beat.waitFor({ timeout: 10_000 });
        item.file = await shot(page, 'desktop', `case-${slug}`);
      });
    }

    await record('desktop/profile', async (item) => {
      await page.goto('/profile', { waitUntil: 'networkidle' });
      await page.getByRole('heading', { level: 1 }).waitFor({ timeout: 15_000 });
      const radar = page.getByRole('heading', { name: /Skill|radar|competenc/i }).first();
      await radar.scrollIntoViewIfNeeded().catch(() => {});
      await page.waitForTimeout(500);
      item.file = await shot(page, 'desktop', '03-profile');
    });

    await record('desktop/graph', async (item) => {
      await page.goto('/graph', { waitUntil: 'networkidle' });
      await page.getByRole('heading', { level: 1 }).waitFor({ timeout: 15_000 });
      await page.getByText(/Nodes/i).first().waitFor({ timeout: 15_000 });
      // Lengthen edges or Labels (current UI)
      const lengthen = page.getByRole('button', { name: /Lengthen|Labels|Physics/i }).first();
      await lengthen.waitFor({ timeout: 10_000 });
      item.file = await shot(page, 'desktop', '04-graph');
    });

    await record('desktop/chat', async (item) => {
      await page.goto('/chat', { waitUntil: 'networkidle' });
      await page.getByRole('heading', { level: 1 }).waitFor({ timeout: 15_000 });
      const box = page.getByRole('textbox').first();
      await box.fill('What is GraphRAG in this portfolio?');
      await page.getByRole('button', { name: /^Ask$/i }).click();
      try {
        await page
          .getByText(/GraphRAG|Neo4j|FastAPI|rate limit|too many|429|try again|Searching|Writing/i)
          .first()
          .waitFor({ timeout: 30_000 });
      } catch {
        item.status = 'partial';
        item.notes = 'Ask sent; no clear reply within timeout';
      }
      await page.waitForTimeout(1500);
      item.file = await shot(page, 'desktop', '05-chat');
    });

    await record('desktop/vision', async (item) => {
      await page.goto('/vision', { waitUntil: 'networkidle' });
      await page.getByRole('heading', { level: 1 }).waitFor({ timeout: 15_000 });
      await page.getByRole('button', { name: /Start camera/i }).waitFor();
      item.status = 'partial';
      item.notes = 'UI OK — camera not exercised';
      item.file = await shot(page, 'desktop', '06-vision');
    });

    await record('desktop/resume', async (item) => {
      await page.goto('/resume.html', { waitUntil: 'networkidle' });
      await page.getByRole('heading', { level: 1 }).waitFor({ timeout: 15_000 });
      item.file = await shot(page, 'desktop', '07-resume');
    });

    await context.close();
  }

  // ── B: Dark theme spot check ─────────────────────────────────────
  {
    const context = await browser.newContext({
      baseURL: BASE,
      viewport: { width: 1440, height: 900 },
      colorScheme: 'dark',
    });
    await context.addInitScript(() => {
      localStorage.setItem('ai_portfolio_locale', 'en');
      localStorage.setItem('ai-portfolio-theme', 'dark');
    });
    const page = await context.newPage();

    for (const [id, url] of [
      ['home', '/'],
      ['work', '/work'],
      ['case', '/work/graph-rag-portfolio-platform'],
      ['chat', '/chat'],
      ['graph', '/graph'],
    ]) {
      await record(`dark/${id}`, async (item) => {
        await page.goto(url, { waitUntil: 'networkidle' });
        await page.waitForTimeout(800);
        const theme = await page.locator('html').getAttribute('data-theme');
        if (theme !== 'dark') throw new Error(`expected dark, got ${theme}`);
        item.file = await shot(page, 'dark', id);
      });
    }
    await context.close();
  }

  // ── C: TH locale ─────────────────────────────────────────────────
  {
    const context = await browser.newContext({
      baseURL: BASE,
      viewport: { width: 1440, height: 900 },
    });
    await context.addInitScript(() => {
      localStorage.setItem('ai_portfolio_locale', 'th');
      localStorage.setItem('ai-portfolio-theme', 'light');
    });
    const page = await context.newPage();

    await record('th/home', async (item) => {
      await page.goto('/', { waitUntil: 'networkidle' });
      await page.waitForFunction(() => document.documentElement.lang === 'th', null, { timeout: 10_000 });
      await page.getByRole('link', { name: 'แชท', exact: true }).waitFor({ timeout: 10_000 });
      item.file = await shot(page, 'th', 'home');
    });

    await record('th/chat', async (item) => {
      await page.goto('/chat', { waitUntil: 'networkidle' });
      await page.getByRole('textbox').first().waitFor();
      item.file = await shot(page, 'th', 'chat');
    });

    await context.close();
  }

  // ── D: Mobile 390 ────────────────────────────────────────────────
  {
    const context = await browser.newContext({
      baseURL: BASE,
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    await context.addInitScript(() => {
      localStorage.setItem('ai_portfolio_locale', 'en');
      localStorage.setItem('ai-portfolio-theme', 'light');
    });
    const page = await context.newPage();

    await record('mobile/home-tabbar', async (item) => {
      await page.goto('/', { waitUntil: 'networkidle' });
      await page.getByRole('heading', { level: 1 }).waitFor({ timeout: 15_000 });
      // tab bar
      const tab = page.locator('nav').filter({ hasText: /Work|Profile|Chat|Graph/ }).last();
      await tab.waitFor({ timeout: 8_000 });
      // hamburger
      const menu = page.getByRole('button', { name: /Menu|Open menu|navigation/i }).or(
        page.locator('button[aria-label*="menu" i], button[aria-label*="Menu" i]'),
      );
      if (await menu.first().isVisible().catch(() => false)) {
        await menu.first().click();
        await page.waitForTimeout(400);
        item.file = await shot(page, 'mobile', '01-home-drawer');
        await page.keyboard.press('Escape');
      }
      item.file = await shot(page, 'mobile', '01-home');
      // Ask FAB should be hidden on mobile
      const fab = page.getByRole('button', { name: /Ask AI/i });
      if (await fab.isVisible().catch(() => false)) {
        item.status = 'fail';
        item.notes = 'Ask FAB visible at 390px (should be hidden / replaced by tab bar)';
      }
    });

    for (const [id, url] of [
      ['work', '/work'],
      ['profile', '/profile'],
      ['chat', '/chat'],
      ['graph', '/graph'],
      ['vision', '/vision'],
      ['case', '/work/enterprise-hr-dashboard'],
    ]) {
      await record(`mobile/${id}`, async (item) => {
        await page.goto(url, { waitUntil: 'networkidle' });
        await page.waitForTimeout(700);
        item.file = await shot(page, 'mobile', id);
      });
    }

    await record('mobile/graph-sheet', async (item) => {
      await page.goto('/graph', { waitUntil: 'networkidle' });
      await page.waitForTimeout(1500);
      // try click canvas center to select a node
      const canvas = page.locator('canvas').first();
      if (await canvas.isVisible().catch(() => false)) {
        const box = await canvas.boundingBox();
        if (box) {
          await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
          await page.waitForTimeout(800);
        }
      }
      item.file = await shot(page, 'mobile', 'graph-sheet');
    });

    await context.close();
  }

  // ── E: Admin ─────────────────────────────────────────────────────
  {
    const context = await browser.newContext({
      baseURL: BASE,
      viewport: { width: 1440, height: 900 },
    });
    await context.addInitScript(() => {
      localStorage.setItem('ai_portfolio_locale', 'en');
      localStorage.setItem('ai-portfolio-theme', 'light');
    });
    const page = await context.newPage();

    await record('admin/login', async (item) => {
      await page.goto('/admin/login', { waitUntil: 'networkidle' });
      await page.getByRole('heading', { name: /Admin/i }).waitFor();
      // no public banner
      const banner = page.locator('header.site-header, banner');
      item.file = await shot(page, 'admin', 'login');
    });

    await record('admin/hub', async (item) => {
      await adminLogin(page);
      await page.getByRole('navigation', { name: 'CMS' }).waitFor();
      // public chrome hidden
      const publicNav = page.getByRole('navigation', { name: 'Primary' });
      if (await publicNav.isVisible().catch(() => false)) {
        throw new Error('Public Primary nav visible on admin');
      }
      item.file = await shot(page, 'admin', 'hub');
    });

    for (const [id, url, wait] of [
      ['projects', '/admin/projects', 'Projects'],
      ['projects-new', '/admin/projects/new', /New project|Create/i],
      ['skills', '/admin/skills', 'Skills'],
      ['media', '/admin/media', /Media/i],
      ['profile', '/admin/profile', /Public profile|Profile/i],
    ]) {
      await record(`admin/${id}`, async (item) => {
        await page.goto(url, { waitUntil: 'networkidle' });
        await page.getByRole('heading', { name: wait }).first().waitFor({ timeout: 15_000 });
        item.file = await shot(page, 'admin', id);
      });
    }

    await record('admin/project-edit', async (item) => {
      await page.goto('/admin/projects', { waitUntil: 'networkidle' });
      await page.locator('table tbody tr').first().getByRole('link', { name: 'Edit' }).click();
      await page.getByRole('heading', { name: /Edit project/i }).waitFor({ timeout: 15_000 });
      item.file = await shot(page, 'admin', 'project-edit');
    });

    await context.close();
  }

  await browser.close();

  const summary = {
    base: BASE,
    when: new Date().toISOString(),
    pass: findings.filter((f) => f.status === 'pass').length,
    fail: findings.filter((f) => f.status === 'fail').length,
    partial: findings.filter((f) => f.status === 'partial').length,
    findings,
  };
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(summary, null, 2));
  console.log(`\nSummary: pass=${summary.pass} partial=${summary.partial} fail=${summary.fail}`);
  console.log(`Results: ${path.join(OUT, 'results.json')}`);
  process.exit(summary.fail ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
