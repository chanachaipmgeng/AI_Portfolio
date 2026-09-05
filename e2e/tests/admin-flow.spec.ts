import { expect, test } from '@playwright/test';

const adminEmail = process.env.ADMIN_EMAIL || 'admin@example.com';
const adminPassword = process.env.ADMIN_PASSWORD || 'change-me';

test.describe('Admin CMS flow', () => {
  test('login shows hub then projects table with sync badge', async ({ page }) => {
    await page.goto('/admin/login');
    await expect(page.getByRole('heading', { name: 'Admin CMS' })).toBeVisible();

    await page.getByLabel('Email').fill(adminEmail);
    await page.getByLabel('Password').fill(adminPassword);
    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(page.getByRole('heading', { name: /CMS Hub/i })).toBeVisible({ timeout: 15_000 });
    await page.getByRole('link', { name: 'Projects' }).first().click();
    await expect(page.getByRole('heading', { name: 'Projects' })).toBeVisible({ timeout: 10_000 });
    await expect(page.locator('table')).toBeVisible();
    await expect(page.locator('table tbody tr').first()).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('span.badge[data-status]').first()).toBeVisible();
  });
});
