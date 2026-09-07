import { expect, test } from '@playwright/test';

test.describe('Vision isolation', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('ai_portfolio_locale', 'en'));
  });

  test('vision route is cross-origin isolated (COOP/COEP)', async ({ page }) => {
    const response = await page.goto('/vision');
    expect(response).not.toBeNull();

    await expect(page.getByRole('heading', { name: /Real-time vision in your browser/i })).toBeVisible();
    await expect(page.getByRole('option', { name: /Face enroll/i })).toBeAttached();

    const isolated = await page.evaluate(() => globalThis.crossOriginIsolated === true);
    if (isolated) {
      expect(isolated).toBe(true);
      return;
    }

    // Fallback: assert isolation headers on the document response
    const headers = response!.headers();
    const coop = headers['cross-origin-opener-policy'] || '';
    const coep = headers['cross-origin-embedder-policy'] || '';
    expect(coop.toLowerCase()).toMatch(/same-origin/);
    expect(coep.toLowerCase()).toMatch(/require-corp|credentialless/);
  });

  test('Start camera attempt surfaces running state or readable error', async ({ context, page }) => {
    await page.goto('/vision');
    await context.grantPermissions(['camera']).catch(() => undefined);

    await expect(page.getByRole('heading', { name: /Real-time vision in your browser/i })).toBeVisible();
    const start = page.getByRole('button', { name: /Start camera/i });
    await expect(start).toBeVisible();
    await start.click();

    const stop = page.getByRole('button', { name: /^Stop$/i });
    const error = page.locator('.error[role="alert"]');

    await expect
      .poll(
        async () => {
          if (await stop.isVisible().catch(() => false)) return 'ok';
          if (await error.isVisible().catch(() => false)) return 'ok';
          return 'pending';
        },
        { timeout: 20_000 },
      )
      .toBe('ok');

    await expect(page.getByRole('heading', { name: /Real-time vision in your browser/i })).toBeVisible();
  });
});
