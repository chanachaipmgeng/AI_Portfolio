import { expect, test } from '@playwright/test';

test.describe('Chat GraphRAG flow', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('ai_portfolio_locale', 'en');
    });
  });

  test('Ask yields assistant reply or readable rate-limit error', async ({ page }) => {
    await page.goto('/chat');
    await expect(page.getByRole('heading', { name: /Chat with my experience/i })).toBeVisible();

    const question = page.locator('#question');
    await question.fill('Which skills were applied in the GraphRAG portfolio platform?');
    await page.getByRole('button', { name: 'Ask', exact: true }).click();

    const assistant = page.locator('article.bubble[data-role="assistant"]').first();
    const rateOrError = page.locator('p.error[role="alert"]');

    await expect
      .poll(
        async () => {
          const hasAssistant = await assistant.isVisible().catch(() => false);
          const hasError = await rateOrError.isVisible().catch(() => false);
          return hasAssistant || hasError;
        },
        { timeout: 45_000 },
      )
      .toBe(true);

    if (await assistant.isVisible()) {
      await expect(assistant).toContainText(/\S/, { timeout: 5_000 });
      const chip = page.locator('button.source__chip').first();
      if (await chip.isVisible().catch(() => false)) {
        await chip.focus();
        await expect(page.locator('.source__preview').first()).toBeVisible();
      }
      const helpful = page.getByRole('button', { name: 'Helpful' }).first();
      await expect(helpful).toBeVisible({ timeout: 10_000 });
      await helpful.click();
      await expect(page.getByText(/Thanks — feeds retrieval reweight|Thanks — stored for review/i).first()).toBeVisible();
    } else {
      await expect(rateOrError).toContainText(/429|rate|limit|try again|too many/i);
    }
  });
});
