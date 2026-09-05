import { expect, test } from '@playwright/test';

test.describe('AI Portfolio smoke', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('ai_portfolio_locale', 'en');
    });
  });

  test('home shows brand and R&D landing sections', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('link', { name: /AI Portfolio home/i })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: /R&D Lead Developer/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Executive summary & core competencies/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Featured R&D work/i })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/selectable copy|30–60s|30-60s|AI resume/i).first()).toBeVisible();
    await expect(page.getByRole('heading', { name: /^Experience$/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Education & certifications/i })).toBeVisible();
    await expect(page.getByText(/myHR Corporation Limited/i).first()).toBeVisible();
    await expect(page.getByText(/Dhurakij Pundit University/i).first()).toBeVisible();
    await expect(page.getByRole('heading', { name: /Ask my AI about my experience/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /^Contact$/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /chanachai\.pmg\.eng@gmail\.com/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /Resume \(print/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /^LinkedIn$/i }).first()).toBeVisible();
    await expect(page.getByRole('link', { name: /Ask AI about my experience/i })).toBeVisible();
  });

  test('language toggle switches html lang and nav copy', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    const th = page.getByRole('button', { name: 'TH', exact: true });
    await expect(th).toBeVisible();
    await th.click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'th');
    await expect(page.getByRole('navigation', { name: /เมนูหลัก/i })).toBeVisible();
    await expect(page.getByRole('link', { name: 'แชท', exact: true })).toBeVisible();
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
    await expect(page.getByText('Nodes')).toBeVisible();
    await expect(page.getByRole('button', { name: /Auto-Cluster/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Physics/i })).toBeVisible();
  });

  test('vision playground shows controls', async ({ page }) => {
    await page.goto('/vision');
    await expect(page.getByRole('heading', { name: /YOLOv8 on-device playground/i })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Start camera' })).toBeVisible();
    await expect(page.getByLabel(/UI FPS sparkline/i)).toBeVisible();
    await expect(page.getByText(/COOP\/COEP|SAB path/i).first()).toBeVisible();
  });

  test('chat page composer is ready', async ({ page }) => {
    await page.goto('/chat');
    await expect(page.getByRole('heading', { name: /Chat with my experience/i })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ask', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /Voice|Mic|voice input/i })).toBeVisible();
  });

  test('high contrast toggle updates document', async ({ page }) => {
    await page.goto('/');
    const toggle = page.getByRole('button', { name: /Contrast/i });
    await expect(toggle).toBeVisible();
    await toggle.click();
    await expect(page.locator('html')).toHaveAttribute('data-contrast', 'high');
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  });

  test('admin login form is reachable', async ({ page }) => {
    await page.goto('/admin/login');
    await expect(page.getByRole('heading', { name: 'Admin CMS' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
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
    await expect(page.getByRole('link', { name: /chanachai\.pmg\.eng@gmail\.com/i })).toBeVisible();
  });
});
