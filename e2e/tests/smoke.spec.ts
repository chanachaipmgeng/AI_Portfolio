import { expect, test } from '@playwright/test';

test.describe('AI Portfolio smoke', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('ai_portfolio_locale', 'en');
      localStorage.setItem('ai-portfolio-intro-seen', '1');
    });
  });

  test('home shows brand and R&D landing sections', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('link', { name: /AI Portfolio home/i })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: /R&D Lead Developer/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Executive summary & core competencies/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Featured work/i })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('button', { name: /Ask AI about my experience/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /See all work/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /About me/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /View full profile/i })).toBeVisible();
    await expect(page.getByRole('navigation', { name: /Quick links/i })).toBeVisible();
    await expect(page.getByRole('navigation', { name: /Quick links/i }).getByRole('link', { name: /^Graph$/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /View full profile/i })).toBeVisible();
    await expect(page.getByRole('contentinfo')).toContainText(/myHR Corporation Limited/i);
    await expect(page.getByRole('heading', { name: /Ask my AI about my experience/i })).toBeVisible();
    const footer = page.getByRole('contentinfo');
    await expect(footer.getByRole('link', { name: /^Email$/i })).toHaveAttribute('href', /^mailto:chanachai\.pmg\.eng@gmail\.com$/);
    await expect(footer.getByRole('link', { name: /^Resume$/i })).toHaveAttribute('href', '/resume.html');
    await expect(footer.getByRole('link', { name: /^LinkedIn$/i })).toBeVisible();
  });

  test('work index lists all projects and filters by type', async ({ page }) => {
    await page.goto('/work');
    await expect(page.getByRole('heading', { level: 1, name: /All work/i })).toBeVisible({
      timeout: 15_000,
    });

    const cards = page.locator('.project-card').filter({ has: page.getByRole('heading', { level: 2 }) });
    await expect(cards.first()).toBeVisible({ timeout: 15_000 });
    const allCount = await cards.count();
    expect(allCount).toBeGreaterThan(1);

    const typeFilter = page
      .getByRole('group', { name: /By type/i })
      .getByRole('button')
      .first();
    await typeFilter.click();
    await expect(typeFilter).toHaveAttribute('aria-pressed', 'true');
    await expect(cards.first()).toBeVisible({ timeout: 15_000 });
    expect(await cards.count()).toBeLessThanOrEqual(allCount);

    await page.getByRole('search', { name: /Filter work/i }).getByRole('button', { name: /Clear filters/i }).click();
    await expect(page.locator('.project-card').first()).toBeVisible({ timeout: 15_000 });
  });

  test('profile page shows experience, education and skills', async ({ page }) => {
    await page.goto('/profile');
    await expect(page.getByRole('heading', { level: 1, name: /Chanachai Otepim/i })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByRole('heading', { name: /^Experience$/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /^Education$/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Certifications/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Skills & tools/i })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText(/Coverage by discipline/i)).toBeVisible();
    // Radar is @defer (on viewport): bring its placeholder into view to load it.
    const radarSlot = page.locator('.skills-layout__radar');
    await radarSlot.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await expect(radarSlot.getByRole('img', { name: /Radar chart of skill coverage/i })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText(/Dhurakij Pundit University/i).first()).toBeVisible();
    await expect(page.getByRole('link', { name: /View my work/i })).toBeVisible();
  });

  test('language toggle switches html lang and nav copy', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    const th = page.getByRole('button', { name: 'TH', exact: true });
    await expect(th).toBeVisible();
    await th.click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'th');
    const primary = page.getByRole('navigation', { name: /เมนูหลัก/i });
    await expect(primary).toBeVisible();
    await expect(primary.getByRole('link', { name: 'ผลงาน', exact: true })).toBeVisible();
    await expect(primary.getByRole('link', { name: 'แชท', exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'EN', exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });

  test('case study page loads featured slug', async ({ page }) => {
    await page.goto('/work/graph-rag-portfolio-platform');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('#main')).toContainText(/GraphRAG|portfolio|Neo4j|Background|sync/i);
  });

  const seededSlugs = [
    {
      slug: 'enterprise-hr-dashboard',
      expect: /HR|myHR|Angular|Azure/i,
    },
    {
      slug: 'ai-vision-detection-pipelines',
      expect: /IVAP|YOLOv8|InsightFace|vision|Video/i,
    },
    {
      slug: 'graph-rag-portfolio-platform',
      expect: /GraphRAG|Neo4j|portfolio/i,
    },
    {
      slug: 'testing-cicd-automation',
      expect: /CI\/CD|Playwright|testing|Jenkins/i,
    },
  ] as const;

  for (const entry of seededSlugs) {
    test(`case study loads ${entry.slug}`, async ({ page }) => {
      await page.goto(`/work/${entry.slug}`);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 15_000 });
      await expect(page.locator('#main')).toContainText(entry.expect);
    });
  }

  test('unknown path redirects to home', async ({ page }) => {
    await page.goto('/this-route-does-not-exist-xyz');
    await expect(page.getByRole('link', { name: /AI Portfolio home/i })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByRole('heading', { level: 1, name: /R&D Lead Developer/i })).toBeVisible();
  });

  test('graph workspace loads', async ({ page }) => {
    await page.goto('/graph');
    await expect(page.getByRole('heading', { name: /Skill & project network|Skill/i })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText('Nodes', { exact: true })).toBeVisible();
    // Layout tools sit in the collapsed "More controls" disclosure.
    await page.locator('details.graph__controls > summary').click();
    await expect(page.getByRole('button', { name: /Lengthen edges/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Jump to project/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /By type|Labels/i }).first()).toBeVisible();
  });

  test('vision page shows controls', async ({ page }) => {
    await page.goto('/vision');
    await expect(page.getByRole('heading', { name: /Real-time vision in your browser/i })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Start camera' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Hands' })).toBeVisible();
    await expect(page.getByLabel(/UI FPS sparkline/i)).toBeVisible();
    await expect(page.getByText(/Isolation|Shared memory/i).first()).toBeVisible();
  });

  test('chat page composer is ready', async ({ page }) => {
    await page.goto('/');
    await page.locator('.ask-ai-launch').click();
    const dock = page.getByRole('dialog', { name: /^Ask AI$/i });
    await expect(dock).toBeVisible();
    await expect(dock.getByRole('heading', { name: /^Ask AI$/i })).toBeVisible();
    await expect(dock.getByRole('button', { name: 'Ask', exact: true })).toBeVisible();
    await expect(dock.getByRole('button', { name: /Voice|Mic|voice input/i })).toBeVisible();
  });

  test('high contrast toggle updates document', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /Appearance settings/i }).click();
    const panel = page.getByRole('dialog', { name: /Appearance/i });
    await expect(panel).toBeVisible();
    const high = panel.getByRole('radio', { name: /^High$/i });
    await high.click();
    await expect(page.locator('html')).toHaveAttribute('data-contrast', 'high');
    await expect(high).toHaveAttribute('aria-checked', 'true');
  });

  test('primary nav keeps Work Profile Graph; Ask lives on FAB/tab; Admin in footer', async ({ page }) => {
    await page.goto('/');
    const primary = page.getByRole('navigation', { name: /Primary/i });
    await expect(primary.getByRole('link', { name: /^Work$/i })).toBeVisible();
    await expect(primary.getByRole('link', { name: /^Profile$/i })).toBeVisible();
    await expect(primary.getByRole('link', { name: /^Chat$/i })).toHaveCount(0);
    await expect(primary.getByRole('link', { name: /^Graph$/i })).toBeVisible();
    await expect(primary.locator('summary', { hasText: /^More$/i })).toBeVisible();
    await expect(primary.getByRole('link', { name: /^Admin$/i })).toHaveCount(0);
    await expect(page.getByRole('contentinfo').getByRole('link', { name: /^Admin$/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Ask AI about my experience/i })).toBeVisible();
  });

  test('Ask FAB opens on graph workspace', async ({ page }) => {
    await page.goto('/graph');
    await expect(page.getByRole('heading', { name: /Skill & project network|Skill/i })).toBeVisible({
      timeout: 15_000,
    });
    await page.getByRole('button', { name: /Ask AI about my experience/i }).click();
    await expect(page.getByRole('dialog', { name: /^Ask AI$/i })).toBeVisible();
  });

  test('admin routes hide public header and footer', async ({ page }) => {
    await page.goto('/admin/login');
    await expect(page.getByRole('heading', { name: 'Admin CMS' })).toBeVisible();
    await expect(page.getByRole('banner')).toHaveCount(0);
    await expect(page.getByRole('contentinfo')).toHaveCount(0);
    await expect(page.getByRole('link', { name: /View site/i })).toBeVisible();
  });

  test('admin login form is reachable', async ({ page }) => {
    await page.goto('/admin/login');
    await expect(page.getByRole('heading', { name: 'Admin CMS' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
    await expect(page.getByTestId('admin-face-login')).toBeVisible();
  });

  test('resume.html hydrates from profile API', async ({ page }) => {
    await page.goto('/resume.html');
    await expect(page.getByRole('heading', { level: 1, name: /Chanachai Otepim/i })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByRole('heading', { name: /Professional summary/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /^Experience$/i })).toBeVisible();
    await expect(page.getByText(/Front-End Developer Manager/i).first()).toBeVisible();
    await expect(page.getByRole('heading', { name: /Selected impact/i })).toBeVisible();
    await expect(page.locator('#impact li').first()).toBeVisible();
    await expect(page.getByRole('link', { name: /^Email$/i })).toHaveAttribute('href', /^mailto:chanachai\.pmg\.eng@gmail\.com$/);
  });

  test('case study shows on-this-page and copy link', async ({ page }) => {
    await page.goto('/work/graph-rag-portfolio-platform');
    await expect(page.getByRole('navigation', { name: /On this page/i }).first()).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByRole('button', { name: /Copy link/i })).toBeVisible();
  });

  test('chat query param auto-asks', async ({ page }) => {
    await page.goto('/');
    await page.locator('.ask-ai-launch').click();
    const dock = page.getByRole('dialog', { name: /^Ask AI$/i });
    await expect(dock).toBeVisible();
    await dock.locator('#question').fill('What is the portfolio stack?');
    await dock.getByRole('button', { name: 'Ask', exact: true }).click();
    await expect(dock.getByRole('heading', { name: /^Ask AI$/i })).toBeVisible();
    await expect(dock.getByText('What is the portfolio stack?').first()).toBeVisible({ timeout: 15_000 });
    await expect(page).not.toHaveURL(/[?&]q=/);
  });

  test('ask button opens the dock and keeps the thread', async ({ page }) => {
    await page.goto('/work');
    await expect(page.getByRole('heading', { level: 1, name: /All work/i })).toBeVisible({ timeout: 15_000 });
    await page.getByRole('button', { name: /Ask AI about my experience/i }).click();
    const dock = page.getByRole('dialog', { name: /^Ask AI$/i });
    await expect(dock).toBeVisible();
    await expect(dock.getByRole('textbox', { name: /Question/i })).toBeFocused();
    await dock.locator('.voice-settings > summary').click();
    await expect(dock.getByRole('checkbox', { name: /Send voice questions automatically/i })).toBeVisible();
    await dock.getByRole('textbox', { name: /Question/i }).focus();
    await expect(page.locator('.ask-ai-launch')).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(dock).toBeHidden();
    await expect(page.getByRole('button', { name: /Ask AI about my experience/i })).toBeFocused();
  });

  test('mobile tab bar replaces the ask button', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await expect(page.getByRole('navigation', { name: /Primary pages/i })).toBeVisible();
    await expect(page.locator('.ask-ai-launch')).toBeHidden();
  });

  test('command palette opens with ctrl+k', async ({ page }) => {
    await page.goto('/');
    await page.keyboard.press('Control+k');
    await expect(page.getByRole('dialog', { name: /Open command palette/i })).toBeVisible();
    await expect(page.getByRole('combobox')).toBeVisible();
  });

  test('profile sub-nav lists sections', async ({ page }) => {
    await page.goto('/profile');
    await expect(page.getByRole('navigation', { name: /Profile sections/i })).toBeVisible();
    await expect(page.getByRole('navigation', { name: /Profile sections/i }).getByRole('link', { name: /About/i })).toBeVisible();
  });

  test('appearance panel sets dark theme', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('ai-portfolio-theme', 'light');
      localStorage.setItem('ai-portfolio-style', 'modern');
    });
    await page.goto('/');
    await page.getByRole('button', { name: /Appearance settings|ตั้งค่าหน้าตา|Look|หน้าตา/i }).click();
    const panel = page.getByRole('dialog', { name: /Appearance|หน้าตา/i });
    await expect(panel).toBeVisible();
    await panel.getByRole('radio', { name: /^Dark$|^มืด$/i }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  });
});
