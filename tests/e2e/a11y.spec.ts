import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

/** UX-AC-08: zero serious/critical axe violations. Feature packages add their pages here. */
const PAGES = ['/', '/demo.html', '/multiply.html', '/determinant.html', '/charpoly.html', '/jordan.html', '/gram-schmidt.html'];

for (const scheme of ['light', 'dark'] as const) {
  for (const path of PAGES) {
    test(`axe: ${path} (${scheme})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
      expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(', ')}`)).toEqual([]);
    });
  }
}

test('axe: demo with a 5×5 matrix at 360px (scrollable regions are focusable)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/demo.html?A=1,2,3,4,5;6,7,8,9,10;1,0,1,0,1;2,2,3,3,4;9,8,7,6,5&method=cofactor#step=3');
  await expect(page.locator('.step-counter')).toHaveText(/^Step 3 of/);
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(serious.map((v) => v.id)).toEqual([]);
});
