import { expect, test } from '@playwright/test';

const adminEmail = process.env.ADMIN_EMAIL || 'admin@example.com';
const adminPassword = process.env.ADMIN_PASSWORD || 'change-me';

async function adminLogin(page: import('@playwright/test').Page) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    await page.goto('/admin/login');
    await page.getByLabel('Email').fill(adminEmail);
    await page.getByLabel('Password').fill(adminPassword);
    await page.getByRole('button', { name: 'Sign in' }).click();
    try {
      await expect(page.getByRole('heading', { name: /CMS Hub/i })).toBeVisible({ timeout: 12_000 });
      return;
    } catch {
      if (attempt === 4) throw new Error('Admin login failed after retries (possible auth rate limit)');
      await page.waitForTimeout(15_000);
    }
  }
}

test.describe.configure({ mode: 'serial' });

test.describe('Admin CMS flow', () => {
  test('unauthenticated /admin redirects to login', async ({ page }) => {
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/admin\/login/);
    await expect(page.getByRole('heading', { name: 'Admin CMS' })).toBeVisible();
  });

  test('login shows hub then projects table with sync badge', async ({ page }) => {
    await adminLogin(page);

    await page.getByRole('link', { name: 'Projects' }).first().click();
    await expect(page.getByRole('heading', { name: 'Projects' })).toBeVisible({ timeout: 10_000 });
    await expect(page.locator('table')).toBeVisible();
    await expect(page.locator('table tbody tr').first()).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('span.badge[data-status]').first()).toBeVisible();
  });

  test('skills and profile pages load after login', async ({ page }) => {
    await adminLogin(page);

    await page.getByRole('link', { name: 'Skills' }).first().click();
    await expect(page.getByRole('heading', { name: 'Skills' })).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole('button', { name: /Create skill|Update skill/i })).toBeVisible();
    await expect(page.locator('table')).toBeVisible();
    await expect(page.getByRole('cell', { name: /Angular|FastAPI|TypeScript/i }).first()).toBeVisible({
      timeout: 15_000,
    });

    await page.getByRole('link', { name: 'Profile' }).first().click();
    await expect(page.getByRole('heading', { name: 'Public profile' })).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.locator('input[formcontrolname="name"]')).toHaveValue(/.+/);
    await expect(page.getByRole('button', { name: /Save profile/i })).toBeVisible();
  });

  test('project edit form opens from projects table', async ({ page }) => {
    await adminLogin(page);

    await page.getByRole('link', { name: 'Projects' }).first().click();
    await expect(page.locator('table tbody tr').first()).toBeVisible({ timeout: 15_000 });
    await page.locator('table tbody tr').first().getByRole('link', { name: 'Edit' }).click();
    await expect(page.getByRole('heading', { name: /Edit project/i })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByRole('button', { name: /Save & sync/i })).toBeVisible();
  });
});
