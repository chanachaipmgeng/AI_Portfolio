/**
 * Spot-check spacing tokens after polish (desktop + mobile + dark).
 */
import { chromium } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(__dirname, '..', '..', 'docs', 'artifacts', 'qa-screenshots', 'spacing');
const BASE = process.env.BASE_URL || 'http://localhost:18080';

import fs from 'node:fs';
fs.mkdirSync(OUT, { recursive: true });

async function checkTokens(page) {
  return page.evaluate(() => {
    const s = getComputedStyle(document.documentElement);
    return {
      spaceLg: s.getPropertyValue('--space-lg').trim(),
      sectionY: s.getPropertyValue('--section-y').trim(),
      cardGap: s.getPropertyValue('--card-gap').trim(),
      tabbar: s.getPropertyValue('--tabbar-clearance').trim(),
      shellPad: (() => {
        const el = document.querySelector('.page-shell');
        if (!el) return null;
        const cs = getComputedStyle(el);
        return `${cs.paddingTop} ${cs.paddingBottom}`;
      })(),
    };
  });
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const fails = [];

  // Desktop light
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

    for (const [id, url] of [
      ['home', '/'],
      ['work', '/work'],
      ['case', '/work/graph-rag-portfolio-platform'],
      ['profile', '/profile'],
      ['graph', '/graph'],
      ['chat', '/chat'],
      ['vision', '/vision'],
    ]) {
      await page.goto(url, { waitUntil: 'networkidle' });
      await page.waitForTimeout(600);
      await page.locator('h1').first().waitFor({ timeout: 15_000 });
      await page.screenshot({ path: path.join(OUT, `d-${id}.png`), fullPage: false });
      if (id === 'work' || id === 'profile') {
        const t = await checkTokens(page);
        console.log(id, t);
        if (t.spaceLg !== '1.5rem') fails.push(`${id}: --space-lg=${t.spaceLg}`);
        if (id === 'work' && t.shellPad && !t.shellPad.startsWith('24px')) {
          // 1.5rem = 24px at default root
          fails.push(`${id}: shell pad top unexpected ${t.shellPad}`);
        }
      }
      console.log('OK desktop', id);
    }
    await ctx.close();
  }

  // Dark home + work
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
    for (const [id, url] of [
      ['home', '/'],
      ['work', '/work'],
    ]) {
      await page.goto(url, { waitUntil: 'networkidle' });
      await page.waitForTimeout(500);
      const theme = await page.locator('html').getAttribute('data-theme');
      if (theme !== 'dark') fails.push(`dark ${id}: theme=${theme}`);
      await page.screenshot({ path: path.join(OUT, `dark-${id}.png`), fullPage: false });
      console.log('OK dark', id);
    }
    await ctx.close();
  }

  // Mobile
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
    for (const [id, url] of [
      ['home', '/'],
      ['work', '/work'],
    ]) {
      await page.goto(url, { waitUntil: 'networkidle' });
      await page.waitForTimeout(600);
      const mainPad = await page.evaluate(() => {
        const main = document.querySelector('main');
        return main ? getComputedStyle(main).paddingBottom : null;
      });
      console.log('mobile', id, 'main padding-bottom', mainPad);
      // Should include tabbar clearance (~68px + safe area)
      const px = parseFloat(mainPad || '0');
      if (px < 60) fails.push(`mobile ${id}: tabbar clearance too small ${mainPad}`);
      const fab = page.getByRole('button', { name: /Ask AI/i });
      if (await fab.isVisible()) fails.push(`mobile ${id}: FAB visible`);
      await page.screenshot({ path: path.join(OUT, `m-${id}.png`), fullPage: false });
      console.log('OK mobile', id);
    }
    await ctx.close();
  }

  await browser.close();
  if (fails.length) {
    console.error('FAILS', fails);
    process.exit(1);
  }
  console.log('All spacing spot-checks passed');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
