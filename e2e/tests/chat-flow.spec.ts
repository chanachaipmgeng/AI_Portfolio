import { expect, test } from '@playwright/test';

test.describe('Chat GraphRAG flow', () => {
  test('Ask yields assistant reply or readable rate-limit error', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('ai_portfolio_locale', 'en');
    });
    await page.goto('/');
    await page.locator('.ask-ai-launch').click();
    await expect(page.getByRole('heading', { name: /Ask AI/i })).toBeVisible();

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
      await expect(page.getByRole('button', { name: /^Export$/i })).toBeVisible();
      await helpful.click();
      await expect(page.getByText(/Thanks — feeds retrieval reweight|Thanks — stored for review/i).first()).toBeVisible();
    } else {
      await expect(rateOrError).toContainText(/429|rate|limit|try again|too many/i);
    }
  });

  test('Thai locale Ask returns Thai reply or readable rate-limit error', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('ai_portfolio_locale', 'th');
    });
    // Cool-down after EN chat rate window when suites run back-to-back.
    await page.waitForTimeout(12_000);
    await page.goto('/');
    await page.locator('.ask-ai-launch').click();
    await expect(page.getByRole('heading', { name: /ถาม AI|Ask AI/i })).toBeVisible();

    const question = page.locator('#question');
    await question.fill('สรุปสั้น ๆ ว่า GraphRAG ในพอร์ตโฟลิโอนี้ดึงทักษะและโปรเจกต์อย่างไร');
    await page.getByRole('button', { name: /ถาม|Ask/i }).click();

    const assistant = page.locator('article.bubble[data-role="assistant"]').first();
    const rateOrError = page.locator('p.error[role="alert"]');

    await expect
      .poll(
        async () => {
          const hasAssistant = await assistant.isVisible().catch(() => false);
          const hasError = await rateOrError.isVisible().catch(() => false);
          return hasAssistant || hasError;
        },
        { timeout: 60_000 },
      )
      .toBe(true);

    if (await assistant.isVisible()) {
      await expect(assistant).toContainText(/\S/, { timeout: 5_000 });
      const text = (await assistant.innerText()).trim();
      // Thai reply should include Thai script (Gemini or grounded fallback).
      expect(text).toMatch(/[\u0E00-\u0E7F]/);
    } else {
      await expect(rateOrError).toContainText(/429|rate|limit|ลองใหม่|เกิน|too many|try again/i);
    }
  });
});
