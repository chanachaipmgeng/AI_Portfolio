import { expect, test } from '@playwright/test';

const adminEmail = process.env.ADMIN_EMAIL || 'admin@example.com';
const adminPassword = process.env.ADMIN_PASSWORD || 'change-me';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ai_portfolio_locale', 'en'));
});

async function adminLogin(page: import('@playwright/test').Page) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    await page.goto('/admin/login');
    await page.getByLabel('Email').fill(adminEmail);
    await page.getByLabel('Password').fill(adminPassword);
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


/** CMS sidebar only — public site chrome is hidden on /admin. */
function cmsNav(page: import('@playwright/test').Page) {
  return page.getByRole('navigation', { name: 'CMS' });
}

/** Reload a few times when Nginx api_limit returns 429 after parallel smoke. */
async function reloadUntil(
  page: import('@playwright/test').Page,
  assertFn: () => Promise<void>,
  attempts = 4,
): Promise<void> {
  let last: unknown;
  for (let i = 0; i < attempts; i += 1) {
    try {
      await assertFn();
      return;
    } catch (err) {
      last = err;
      if (i === attempts - 1) break;
      await page.waitForTimeout(8_000);
      await page.reload({ waitUntil: 'domcontentloaded' });
    }
  }
  throw last;
}

test.describe.configure({ mode: 'serial' });

test.describe('Admin CMS flow', () => {
  test('unauthenticated /admin redirects to login', async ({ page }) => {
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/admin\/login/);
    await expect(page.getByRole('heading', { name: 'Admin CMS' })).toBeVisible();
  });

  test('login page exposes face sign-in control without requiring webcam', async ({ page }) => {
    await page.goto('/admin/login');
    await expect(page.getByRole('heading', { name: 'Admin CMS' })).toBeVisible();
    await expect(page.getByTestId('admin-face-login')).toBeVisible();
    await expect(page.getByRole('heading', { name: /Sign in with face/i })).toBeVisible();
  });

  test('login shows hub then settings face enroll and projects table', async ({ page }) => {
    await adminLogin(page);

    await expect(page.getByRole('link', { name: /Face login settings/i })).toBeVisible();

    await cmsNav(page).getByRole('link', { name: 'Settings' }).click();
    await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole('heading', { name: /Admin face login/i })).toBeVisible();
    await expect(page.getByTestId('admin-face-enroll')).toBeVisible();

    await cmsNav(page).getByRole('link', { name: 'Projects' }).click();
    await expect(page.getByRole('heading', { name: 'Projects' })).toBeVisible({ timeout: 10_000 });
    await expect(page.locator('table.projects-table')).toBeVisible();
    await reloadUntil(page, async () => {
      await expect(page.locator('table.projects-table tbody tr').first()).toBeVisible({ timeout: 10_000 });
      await expect(page.locator('span.badge[data-status]').first()).toBeVisible();
    });
  });

  test('skills and profile pages load after login', async ({ page }) => {
    await adminLogin(page);

    await cmsNav(page).getByRole('link', { name: 'Skills' }).click();
    await expect(page.getByRole('heading', { name: 'Skills' })).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole('button', { name: /Create skill|Update skill/i })).toBeVisible();
    await expect(page.locator('table')).toBeVisible();
    await reloadUntil(page, async () => {
      await expect(page.getByRole('cell', { name: /Angular|FastAPI|TypeScript/i }).first()).toBeVisible({
        timeout: 10_000,
      });
    });

    await cmsNav(page).getByRole('link', { name: 'Profile' }).click();
    await expect(page.getByRole('heading', { name: 'Public profile' })).toBeVisible({
      timeout: 10_000,
    });
    await reloadUntil(page, async () => {
      await expect(page.locator('input[formcontrolname="name"]').first()).toHaveValue(/.+/);
    });
    await expect(page.getByTestId('admin-profile-toc')).toBeVisible();
    await expect(page.getByTestId('admin-profile-sticky-actions')).toBeVisible();
    await expect(
      page.getByTestId('admin-profile-sticky-actions').getByRole('button', { name: /Save profile/i }),
    ).toBeVisible();
  });

  test('project edit form opens from projects table', async ({ page }) => {
    await adminLogin(page);

    await cmsNav(page).getByRole('link', { name: 'Projects' }).click();
    await reloadUntil(page, async () => {
      await expect(page.locator('table.projects-table tbody tr').first()).toBeVisible({ timeout: 10_000 });
    });
    await page.locator('table.projects-table tbody tr').first().getByRole('link', { name: 'Edit' }).click();
    await expect(page.getByRole('heading', { name: /Edit project/i })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByTestId('admin-project-edit-toc')).toBeVisible();
    await expect(page.getByTestId('admin-project-sticky-actions')).toBeVisible();
    await expect(
      page.getByTestId('admin-project-sticky-actions').getByRole('button', { name: /Save & sync/i }),
    ).toBeVisible();
  });
});
