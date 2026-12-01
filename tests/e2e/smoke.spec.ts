import { expect, test, type Page } from '@playwright/test';

/** Collect console errors and failed requests for the "no console errors" rule (PRD §3.6). */
function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('requestfailed', (r) => errors.push(`request failed: ${r.url()}`));
  return errors;
}

test.describe('landing page', () => {
  test('shows hero, five feature cards and working nav', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/');
    await expect(page).toHaveTitle('Linear Algebra Visualized');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('See linear algebra happen, one step at a time.');
    const cards = page.locator('.feature-card');
    await expect(cards).toHaveCount(5);
    await expect(cards.nth(0)).toContainText('Matrix multiplication');
    await expect(cards.nth(4)).toContainText('Orthonormal basis');

    await cards.nth(1).click();
    // Feature pages append ?inputs and #step=N once live, so only anchor the page name.
    await expect(page).toHaveURL(/determinant\.html(\?|#|$)/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Determinant');
    expect(errors).toEqual([]);
  });

  test('theme toggle switches and persists', async ({ page }) => {
    await page.goto('/');
    const html = page.locator('html');
    const before = await html.getAttribute('data-theme');
    await page.locator('.theme-toggle').click();
    const after = await html.getAttribute('data-theme');
    expect(after).not.toBe(before);
    await page.reload();
    await expect(html).toHaveAttribute('data-theme', after!);
  });

  test('no page-level horizontal scroll at 360px (UX-AC-07)', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('makes no network requests to other origins (UX-AC-12)', async ({ page, baseURL }) => {
    const foreign: string[] = [];
    page.on('request', (r) => {
      if (!r.url().startsWith(baseURL!) && !r.url().startsWith('data:')) foreign.push(r.url());
    });
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    expect(foreign).toEqual([]);
  });

  test('shortcuts dialog opens with ?', async ({ page }) => {
    await page.goto('/');
    await page.keyboard.press('?');
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
  });
});

test.describe('feature pages', () => {
  for (const path of ['multiply.html', 'determinant.html', 'charpoly.html', 'jordan.html', 'gram-schmidt.html']) {
    test(`${path} loads without errors`, async ({ page }) => {
      const errors = watchErrors(page);
      await page.goto(`/${path}`);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(page.locator(`.site-nav__link[aria-current="page"]`)).toHaveCount(1);
      expect(errors).toEqual([]);
    });
  }
});
