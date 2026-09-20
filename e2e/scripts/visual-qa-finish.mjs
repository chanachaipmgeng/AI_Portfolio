/**
 * Finish Visual QA: mobile, TH re-verify, admin, Ask dock context.
 */
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const OUT = path.join(ROOT, 'docs', 'artifacts', 'qa-screenshots');
const BASE = process.env.BASE_URL || 'http://localhost:18080';

const findings = [];

async function record(id, fn) {
  try {
    await fn();
    findings.push({ id, status: 'pass' });
    console.log('PASS', id);
  } catch (e) {
    const notes = e instanceof Error ? e.message.slice(0, 240) : String(e);
    findings.push({ id, status: 'fail', notes });
    console.log('FAIL', id, notes.slice(0, 140));
  }
}

async function adminLogin(page) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    await page.goto('/admin/login', { waitUntil: 'domcontentloaded' });
    await page.getByLabel('Email').fill('admin@example.com');
    await page.getByLabel('Password').fill('change-me');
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

async function main() {
  const browser = await chromium.launch({ headless: true });

  // Mobile 390
  {
    const ctx = await browser.newContext({
      baseURL: BASE,
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    await ctx.addInitScript(() => {
      localStorage.setItem('ai_portfolio_locale', 'en');
      localStorage.setItem('ai-portfolio-theme', 'light');
    });
    const page = await ctx.newPage();

    await record('mobile/tabbar-fab', async () => {
      await page.goto('/', { waitUntil: 'networkidle' });
      await page.getByRole('heading', { level: 1 }).waitFor({ timeout: 15_000 });
      const fab = page.getByRole('button', { name: /Ask AI/i });
      if (await fab.isVisible()) throw new Error('Ask FAB visible at 390');
      // bottom tab bar links
      const bottom = page.locator('nav').filter({ hasText: /^Work$/ }).or(
        page.locator('[class*="tab"]').filter({ hasText: 'Work' }),
      );
      const workTab = page.getByRole('link', { name: 'Work', exact: true }).last();
      await workTab.waitFor({ timeout: 8_000 });
      const box = await workTab.boundingBox();
      if (!box || box.y < 700) throw new Error(`Work tab not near bottom: y=${box?.y}`);
    });

    await record('mobile/hamburger', async () => {
      const menu = page.locator('button[aria-label*="menu" i], button[aria-label*="Menu" i], button[aria-label*="navigation" i]').first();
      await menu.waitFor({ timeout: 8_000 });
      await menu.click();
      await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(OUT, 'mobile', '01-home-drawer.png'), fullPage: false });
      await page.keyboard.press('Escape');
      await page.waitForTimeout(300);
    });

    for (const [id, url] of [
      ['work', '/work'],
      ['profile', '/profile'],
      ['chat', '/chat'],
      ['graph', '/graph'],
      ['vision', '/vision'],
      ['case', '/work/enterprise-hr-dashboard'],
    ]) {
      await record(`mobile/${id}`, async () => {
        await page.goto(url, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(700);
        await page.locator('h1').first().waitFor({ timeout: 12_000 });
        await page.screenshot({ path: path.join(OUT, 'mobile', `${id}.png`), fullPage: true });
      });
    }

    await record('mobile/graph-sheet', async () => {
      await page.goto('/graph', { waitUntil: 'networkidle' });
      await page.waitForTimeout(1500);
      const canvas = page.locator('canvas').first();
      if (await canvas.isVisible().catch(() => false)) {
        const box = await canvas.boundingBox();
        if (box) {
          await page.mouse.click(box.x + box.width * 0.45, box.y + box.height * 0.45);
          await page.waitForTimeout(800);
        }
      }
      await page.screenshot({ path: path.join(OUT, 'mobile', 'graph-sheet.png'), fullPage: true });
    });

    await ctx.close();
  }

  // TH + EN hubLede re-verify after fix
  {
    const ctx = await browser.newContext({
      baseURL: BASE,
      viewport: { width: 1440, height: 900 },
    });
    await ctx.addInitScript(() => {
      localStorage.setItem('ai_portfolio_locale', 'th');
      localStorage.setItem('ai-portfolio-theme', 'light');
    });
    const page = await ctx.newPage();

    await record('th/home-hubLede', async () => {
      await page.goto('/', { waitUntil: 'networkidle' });
      await page.waitForFunction(() => document.documentElement.lang === 'th');
      const text = await page.locator('#main').innerText();
      if (!text.includes('ไปยังผลงาน โปรไฟล์ แชท กราฟ หรือวิชัน')) {
        throw new Error('hubLede missing');
      }
      if (/เดโม|interactive demos/i.test(text)) throw new Error('demo wording still present');
      await page.screenshot({ path: path.join(OUT, 'th', 'home.png'), fullPage: true });
    });

    await record('th/chat', async () => {
      await page.goto('/chat', { waitUntil: 'networkidle' });
      await page.getByRole('textbox').first().waitFor();
      await page.getByRole('link', { name: 'แชท', exact: true }).first().waitFor();
      await page.screenshot({ path: path.join(OUT, 'th', 'chat.png'), fullPage: true });
    });

    await ctx.close();
  }

  {
    const ctx = await browser.newContext({
      baseURL: BASE,
      viewport: { width: 1440, height: 900 },
    });
    await ctx.addInitScript(() => {
      localStorage.setItem('ai_portfolio_locale', 'en');
      localStorage.setItem('ai-portfolio-theme', 'light');
    });
    const page = await ctx.newPage();
    await record('en/home-hubLede', async () => {
      await page.goto('/', { waitUntil: 'networkidle' });
      const text = await page.locator('#main').innerText();
      if (!text.includes('Jump to work, profile, chat, graph, or vision.')) {
        throw new Error('EN hubLede missing');
      }
      if (/interactive demos/i.test(text)) throw new Error('demos still present');
      await page.screenshot({ path: path.join(OUT, 'desktop', '01-home.png'), fullPage: true });
    });
    await ctx.close();
  }

  // Dark theme spot
  {
    const ctx = await browser.newContext({
      baseURL: BASE,
      viewport: { width: 1440, height: 900 },
    });
    await ctx.addInitScript(() => {
      localStorage.setItem('ai_portfolio_locale', 'en');
      localStorage.setItem('ai-portfolio-theme', 'dark');
    });
    const page = await ctx.newPage();
    await record('dark/home-theme', async () => {
      await page.goto('/', { waitUntil: 'networkidle' });
      const theme = await page.locator('html').getAttribute('data-theme');
      if (theme !== 'dark') throw new Error(`theme=${theme}`);
    });
    await ctx.close();
  }

  // Admin
  {
    const ctx = await browser.newContext({
      baseURL: BASE,
      viewport: { width: 1440, height: 900 },
    });
    await ctx.addInitScript(() => {
      localStorage.setItem('ai_portfolio_locale', 'en');
      localStorage.setItem('ai-portfolio-theme', 'light');
    });
    const page = await ctx.newPage();

    await record('admin/hub-feedbackHint', async () => {
      await adminLogin(page);
      const text = await page.locator('body').innerText();
      if (!/Thumbs-down soft-penalizes/.test(text)) throw new Error('feedbackHint not updated');
      if (/Downs soft-penalize/.test(text)) throw new Error('old feedbackHint still present');
      await page.screenshot({ path: path.join(OUT, 'admin', 'hub.png'), fullPage: true });
    });

    for (const [id, url, heading] of [
      ['projects', '/admin/projects', 'Projects'],
      ['skills', '/admin/skills', 'Skills'],
      ['media', '/admin/media', /Media/i],
      ['profile', '/admin/profile', /Public profile|Profile/i],
      ['projects-new', '/admin/projects/new', /New project|Create/i],
    ]) {
      await record(`admin/${id}`, async () => {
        await page.goto(url, { waitUntil: 'networkidle' });
        await page.getByRole('heading', { name: heading }).first().waitFor({ timeout: 15_000 });
        if (await page.getByRole('navigation', { name: 'Primary' }).isVisible().catch(() => false)) {
          throw new Error('public Primary nav visible on admin');
        }
        await page.screenshot({ path: path.join(OUT, 'admin', `${id}.png`), fullPage: true });
      });
    }

    await record('admin/project-edit', async () => {
      await page.goto('/admin/projects', { waitUntil: 'networkidle' });
      await page.locator('table tbody tr').first().getByRole('link', { name: 'Edit' }).click();
      await page.getByRole('heading', { name: /Edit project/i }).waitFor({ timeout: 15_000 });
      await page.screenshot({ path: path.join(OUT, 'admin', 'project-edit.png'), fullPage: true });
    });

    await ctx.close();
  }

  // Case study Ask dock context
  {
    const ctx = await browser.newContext({
      baseURL: BASE,
      viewport: { width: 1440, height: 900 },
    });
    await ctx.addInitScript(() => {
      localStorage.setItem('ai_portfolio_locale', 'en');
      localStorage.setItem('ai-portfolio-theme', 'light');
    });
    const page = await ctx.newPage();
    await record('flow/case-ask-dock', async () => {
      await page.goto('/work/graph-rag-portfolio-platform', { waitUntil: 'networkidle' });
      await page.getByRole('heading', { level: 1 }).waitFor();
      await page.getByRole('button', { name: /Ask AI/i }).click();
      const dialog = page.getByRole('dialog', { name: /Ask/i });
      await dialog.waitFor({ timeout: 8_000 });
      const t = await dialog.innerText();
      if (!/Reading:|Tell me about|GraphRAG/i.test(t)) {
        throw new Error(`missing page context: ${t.slice(0, 220)}`);
      }
      await page.screenshot({ path: path.join(OUT, 'flows', 'ask-dock-context.png'), fullPage: false });
      await page.keyboard.press('Escape');
    });
    await ctx.close();
  }

  await browser.close();

  const summary = {
    when: new Date().toISOString(),
    pass: findings.filter((f) => f.status === 'pass').length,
    fail: findings.filter((f) => f.status === 'fail').length,
    findings,
  };
  fs.writeFileSync(path.join(OUT, 'finish-results.json'), JSON.stringify(summary, null, 2));
  console.log(`\nSummary: pass=${summary.pass} fail=${summary.fail}`);
  process.exit(summary.fail ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
