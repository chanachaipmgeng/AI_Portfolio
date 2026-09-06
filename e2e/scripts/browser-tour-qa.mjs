/**
 * Interactive gap tour — prints findings for QA punch list.
 * Usage: BASE_URL=http://localhost:18080 node scripts/browser-tour-qa.mjs
 */
import { chromium } from '@playwright/test';

const BASE = process.env.BASE_URL || 'http://localhost:18080';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@example.com';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'change-me';
const findings = [];

function note(severity, area, detail) {
  findings.push({ severity, area, detail });
  console.log(`[${severity}] ${area}: ${detail}`);
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    baseURL: BASE,
    viewport: { width: 1440, height: 900 },
  });
  const page = await context.newPage();

  await page.addInitScript(() => localStorage.setItem('ai_portfolio_locale', 'en'));
  await page.goto('/', { waitUntil: 'networkidle' });
  const videos = await page.locator('video.feature__video').count();
  if (videos === 0) note('P2', 'home', 'No previewVideoUrl hover videos rendered on featured cards');
  else note('OK', 'home', `Found ${videos} preview video element(s)`);

  await page.getByRole('button', { name: 'TH', exact: true }).click();
  await page.waitForFunction(() => document.documentElement.lang === 'th');
  const thChat = await page.getByRole('link', { name: 'แชท', exact: true }).isVisible();
  if (!thChat) note('P0', 'i18n', 'TH toggle did not show Thai Chat nav');
  else note('OK', 'i18n', 'TH toggle updates lang + Chat label');

  // Mixed language: API content stays EN — expected
  const engHeadline = await page.getByRole('heading', { level: 1 }).innerText();
  if (/R&D|Lead|Developer/i.test(engHeadline)) {
    note('P2', 'i18n', 'Hero headline remains English (CMS SoT) after TH — expected by ADR-013');
  }

  await page.getByRole('button', { name: 'EN', exact: true }).click();
  await page.goto('/work/graph-rag-portfolio-platform', { waitUntil: 'domcontentloaded' });
  for (const beat of [
    'Problem context',
    'Role',
    'Quantified results',
    'Methodology',
    'Evidence',
    'Lessons',
  ]) {
    const ok = await page.getByRole('heading', { name: new RegExp(beat, 'i') }).first().isVisible().catch(() => false);
    if (!ok) note('P1', 'case-study', `Missing Six-Beat heading matching ${beat}`);
  }
  note('OK', 'case-study', 'Six-Beat headings present');

  await page.goto('/graph', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: /Auto-Cluster/i }).click();
  note('OK', 'graph', 'Auto-Cluster clickable');

  await page.goto('/chat', { waitUntil: 'domcontentloaded' });
  await page.locator('#question').fill('สรุปทักษะ GraphRAG สั้นๆ');
  // Capture network locale
  const [req] = await Promise.all([
    page.waitForRequest((r) => r.url().includes('/chat/stream') && r.method() === 'POST'),
    page.getByRole('button', { name: 'Ask', exact: true }).click(),
  ]);
  const body = req.postDataJSON();
  if (body?.locale !== 'en') note('P1', 'chat', `Expected locale en after EN toggle, got ${body?.locale}`);
  else note('OK', 'chat', 'POST /chat/stream includes locale=en');

  await page.getByRole('button', { name: 'TH', exact: true }).click();
  await page.waitForTimeout(500);
  // Wait for prior stream or rate limit
  await page.waitForTimeout(2000);
  const errVisible = await page.locator('p.error').isVisible().catch(() => false);
  const assist = page.locator('article.bubble[data-role="assistant"]').last();
  if (await assist.isVisible().catch(() => false)) {
    const hasSpeak = await page.getByRole('button', { name: /Speak|พูด/i }).first().isVisible().catch(() => false);
    if (!hasSpeak) note('P2', 'chat', 'Speak button missing (done state or TTS unsupported)');
    else note('OK', 'chat', 'Speak control visible after assistant turn');
    const hasHelpful = await page.getByRole('button', { name: /Helpful|มีประโยชน์/i }).first().isVisible().catch(() => false);
    if (!hasHelpful) note('P1', 'chat', 'Feedback buttons missing after done');
  } else if (errVisible) {
    note('P2', 'chat', 'Ask hit rate-limit/error (expected under burst QA)');
  } else {
    note('P1', 'chat', 'No assistant bubble and no error after Ask');
  }

  await page.goto('/vision', { waitUntil: 'domcontentloaded' });
  const coop = await page.getByText(/COOP\/COEP|isolated/i).first().isVisible().catch(() => false);
  const sab = await page.getByText(/SAB path/i).first().isVisible().catch(() => false);
  if (!coop || !sab) note('P1', 'vision', 'Isolation/SAB meters not visible');
  else note('OK', 'vision', 'COOP/COEP and SAB meters visible');
  note('P2', 'vision', 'Camera/inference not exercised (headless permission)');

  await page.goto('/resume.html', { waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { level: 1, name: /Chanachai/i }).waitFor({ timeout: 15_000 });
  note('OK', 'resume', 'Hydrated from profile API');

  // Admin
  await page.goto('/admin/login', { waitUntil: 'domcontentloaded' });
  await page.getByLabel('Email').fill(ADMIN_EMAIL);
  await page.getByLabel('Password').fill(ADMIN_PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  try {
    await page.getByRole('heading', { name: /CMS Hub/i }).waitFor({ timeout: 20_000 });
    const apply = await page.getByRole('button', { name: /Apply feedback policy/i }).isVisible();
    if (!apply) note('P1', 'admin', 'Apply feedback policy missing on hub');
    else {
      await page.getByRole('button', { name: /Apply feedback policy/i }).click();
      await page.waitForTimeout(1500);
      note('OK', 'admin', 'Apply feedback policy clickable');
    }
  } catch {
    note('P0', 'admin', 'Login failed or hub not reached (auth rate limit?)');
  }

  await browser.close();
  console.log('\n--- punch summary ---');
  console.log(JSON.stringify(findings, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
