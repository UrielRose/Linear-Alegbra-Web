import { expect, test } from '@playwright/test';

/**
 * System tests of the shared feature-page shell + Step Viewer, run against the
 * foundation demo page (demo.html, built only with LA_DEMO=1). Feature packages add
 * their own specs (tests/e2e/<feature>.spec.ts) against the real pages.
 */
test.describe('step viewer (demo page)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/demo.html');
    await expect(page.locator('.step-counter')).toHaveText(/^Step 1 of \d+$/);
  });

  test('navigates with buttons and keyboard; hash tracks the step', async ({ page }) => {
    const next = page.getByRole('button', { name: 'Next step' });
    await next.click();
    await expect(page.locator('.step-counter')).toHaveText(/^Step 2 of/);
    await expect(page).toHaveURL(/#step=2$/);
    await page.locator('body').press('ArrowRight');
    await expect(page.locator('.step-counter')).toHaveText(/^Step 3 of/);
    await page.locator('body').press('End');
    await expect(page.getByRole('button', { name: 'Next step' })).toHaveAttribute('aria-disabled', 'true');
    await expect(page.locator('.sr-narration')).toContainText('Done. The rank of A is 3.');
  });

  test('shortcuts are ignored while typing in a matrix cell', async ({ page }) => {
    const cell = page.getByLabel('A row 1 column 1');
    await cell.focus();
    await cell.press('ArrowRight');
    await expect(page.locator('.step-counter')).toHaveText(/^Step 1 of/);
  });

  test('reload restores input and step (UX-AC-09)', async ({ page }) => {
    await page.locator('#preset-1, .preset-menu__select').first().selectOption('rank2');
    await page.getByRole('button', { name: 'Next step' }).click();
    await page.getByRole('button', { name: 'Next step' }).click();
    const url = page.url();
    expect(url).toContain('A=1%2C2%2C3');
    await page.goto(url);
    await expect(page.locator('.step-counter')).toHaveText(/^Step 3 of/);
    await expect(page.getByLabel('A row 3 column 3')).toHaveValue('9');
  });

  test('a #step hash alone selects the step of the default preset', async ({ page }) => {
    await page.goto('/demo.html#step=4');
    await expect(page.locator('.step-counter')).toHaveText(/^Step 4 of/);
  });

  test('invalid entries are flagged and block Visualize (UX-AC-03)', async ({ page }) => {
    const cell = page.getByLabel('A row 2 column 2');
    await cell.fill('3//4');
    await cell.blur();
    await expect(cell).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('.matrix-input__error')).toContainText('Row 2, column 2');
    await expect(page.getByTestId('visualize')).toHaveAttribute('aria-disabled', 'true');
    // aria-disabled keeps it focusable; activating it anyway focuses the first bad cell.
    await page.getByTestId('visualize').click({ force: true });
    await expect(cell).toBeFocused();
    await cell.fill('6/8');
    await cell.blur();
    await expect(cell).toHaveValue('3/4');
    await expect(cell).not.toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByTestId('visualize')).toHaveAttribute('aria-disabled', 'false');
  });

  test('reduced motion: no running animations after a step change (UX-AC-06)', async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await context.newPage();
    await page.goto('/demo.html');
    await page.getByRole('button', { name: 'Next step' }).click();
    const transforms = await page.evaluate(() =>
      document.getAnimations().filter((a) => {
        const kf = (a.effect as KeyframeEffect | null)?.getKeyframes() ?? [];
        return kf.some((k) => k['transform'] && k['transform'] !== 'none');
      }).length,
    );
    expect(transforms).toBe(0);
    await context.close();
  });

  test('method tabs switch the algorithm and are encoded in the URL', async ({ page }) => {
    await page.getByRole('tab', { name: 'Cofactor expansion' }).click();
    await expect(page.getByRole('tab', { name: 'Cofactor expansion' })).toHaveAttribute('aria-selected', 'true');
    await expect(page).toHaveURL(/method=cofactor/);
    await page.getByRole('button', { name: 'Next step' }).click();
    await expect(page.locator('.step-viewer__title')).toHaveText(/^Expand along/);
    await expect(page.locator('.matrix--signs')).toHaveCount(1);
  });

  test('timeline slider is keyboard operable', async ({ page }) => {
    const slider = page.getByRole('slider', { name: 'Step timeline' });
    await slider.focus();
    await slider.press('ArrowRight');
    await expect(slider).toHaveAttribute('aria-valuenow', '2');
    await slider.press('End');
    await expect(page.getByRole('button', { name: 'Last step' })).toHaveAttribute('aria-disabled', 'true');
  });

  test('no page-level horizontal scroll at 360px with a 5×5 matrix', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/demo.html?A=1,2,3,4,5;6,7,8,9,10;1,0,1,0,1;2,2,3,3,4;9,8,7,6,5');
    await expect(page.locator('.step-counter')).toHaveText(/^Step 1 of/);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
