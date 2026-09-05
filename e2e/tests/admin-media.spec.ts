import { expect, test } from '@playwright/test';
import path from 'node:path';

const fixturePng = path.join(process.cwd(), 'tests', 'fixtures', 'upload-dot.png');

test.describe('Admin CMS media', () => {
  test('login, upload image, see it in media library', async ({ page }) => {
    await page.goto('/admin/login');
    await page.locator('input[type="email"]').fill('admin@example.com');
    await page.locator('input[type="password"]').fill('change-me');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('heading', { name: /CMS Hub/i })).toBeVisible({ timeout: 15_000 });

    await page.goto('/admin/media');
    await expect(page.getByRole('heading', { name: /Media library/i })).toBeVisible();
    await page.locator('input[type="file"]').setInputFiles(fixturePng);
    await expect(page.getByText(/Uploaded/i)).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('.media-grid img').first()).toBeVisible();
  });
});
