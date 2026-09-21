import { expect, test } from '@playwright/test';
import path from 'node:path';

const fixturePng = path.join(process.cwd(), 'tests', 'fixtures', 'upload-dot.png');
const adminEmail = process.env.ADMIN_EMAIL || 'admin@example.com';
const adminPassword = process.env.ADMIN_PASSWORD || 'change-me';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ai_portfolio_locale', 'en'));
});

async function adminLogin(page: import('@playwright/test').Page) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    await page.goto('/admin/login');
    await page.locator('input[type="email"]').fill(adminEmail);
    await page.locator('input[type="password"]').fill(adminPassword);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    try {
      await expect(page.getByRole('heading', { name: /CMS Hub/i })).toBeVisible({ timeout: 12_000 });
      return;
    } catch {
      if (attempt === 4) throw new Error('Admin login failed after retries (possible auth rate limit)');
      await page.waitForTimeout(15_000);
    }
  }
}


test.describe('Admin CMS media', () => {
  test('login, upload image, see it in media library', async ({ page }) => {
    await adminLogin(page);

    await page.goto('/admin/media');
    await expect(page.getByRole('heading', { name: /Media library/i })).toBeVisible();
    await page.locator('input[type="file"]').setInputFiles(fixturePng);
    await expect(page.getByRole('status').filter({ hasText: /Uploaded/i }).first()).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.locator('.media-grid img').first()).toBeVisible();
  });
});
