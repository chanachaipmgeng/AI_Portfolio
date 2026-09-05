import { expect, test } from '@playwright/test';

test.describe('Vision isolation', () => {
  test('vision route is cross-origin isolated (COOP/COEP)', async ({ page }) => {
    const response = await page.goto('/vision');
    expect(response).not.toBeNull();

    await expect(page.getByRole('heading', { name: /YOLOv8 on-device playground/i })).toBeVisible();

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
});
