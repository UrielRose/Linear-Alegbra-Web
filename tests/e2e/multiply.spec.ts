import { expect, test, type Page } from '@playwright/test';

/** System tests for /multiply.html (PRD F2, ARCHITECTURE §9 WP-1). */

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

const counter = (page: Page) => page.locator('.step-counter');
const presetSelect = (page: Page) => page.locator('.preset-menu__select');

test.describe('matrix multiplication page', () => {
  test('UX-AC-04: every preset loads and computes without console errors', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/multiply.html');
    await expect(counter(page)).toHaveText(/^Step 1 of \d+$/);
    const ids = await presetSelect(page).locator('option').evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value).filter(Boolean));
    expect(ids.length).toBeGreaterThanOrEqual(3);
    for (const id of ids) {
      await presetSelect(page).selectOption(id);
      await expect(counter(page)).toHaveText(/^Step 1 of \d+$/);
      await expect(page.locator('.step-viewer__title')).not.toBeEmpty();
      await page.locator('body').press('End');
      await expect(page.getByRole('button', { name: 'Next step' })).toHaveAttribute('aria-disabled', 'true');
    }
    expect(errors).toEqual([]);
  });

  test('MUL-AC-02: the first step checks the sizes and shows an empty m×p result in the textbook layout', async ({ page }) => {
    await page.goto('/multiply.html?A=1,2,3;4,5,6&B=1,2;0,1;2,-1');
    await expect(page.locator('.step-viewer__title')).toHaveText('Check the sizes');
    await expect(page.locator('.stage.stage--falk')).toHaveCount(1);
    const c = page.getByRole('table', { name: 'Matrix C equals A B, 2 by 2' });
    await expect(c).toBeVisible();
    await expect(c.locator('.cell--placeholder')).toHaveCount(4);
    await expect(page.locator('.chip').filter({ hasText: 'C = AB' })).toContainText('2×2');
  });

  test('MUL-AC-05: an entry step highlights row i of A and column j of B and writes c_ij', async ({ page }) => {
    await page.goto('/multiply.html?A=1,2,3;4,5,6&B=1,2;0,1;2,-1&granularity=entry&showProducts=false');
    await expect(counter(page)).toHaveText('Step 1 of 6');
    for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Next step' }).click();
    await expect(page.locator('.step-viewer__title')).toHaveText('Entry (2, 1): row 2 × column 1');
    const a = page.getByRole('table', { name: 'Matrix A, 2 by 3' });
    const b = page.getByRole('table', { name: 'Matrix B, 3 by 2' });
    await expect(a.locator('.cell--current')).toHaveCount(3);
    await expect(a.getByRole('cell', { name: /^row 2 column 1, 4, in use/ })).toBeVisible();
    await expect(b.locator('.cell--current')).toHaveCount(3);
    await expect(b.getByRole('cell', { name: /^row 3 column 1, 2, in use/ })).toBeVisible();
    await expect(a.locator('.band--row')).toHaveCount(1);
    await expect(b.locator('.band--col')).toHaveCount(1);
    await expect(a.locator('.cell__badge')).toHaveText(['1', '2', '3']);
    await expect(page.getByRole('cell', { name: 'row 2 column 1, 16, result' })).toBeVisible();
    await expect(page.locator('.sr-narration')).toContainText('4 times 1 plus 5 times 0 plus 6 times 2, which equals 16');
  });

  test('"Show each product" adds one detail step per product (MUL-AC-04)', async ({ page }) => {
    await page.goto('/multiply.html?A=1,2;3,4&B=5,6;7,8');
    await expect(counter(page)).toHaveText('Step 1 of 14'); // 1 + 4·(2 + 1) + 1, on by default for 2×2
    await page.getByLabel('Show each product').uncheck();
    await page.getByTestId('visualize').click();
    await expect(counter(page)).toHaveText('Step 1 of 6'); // 1 + 4 + 1
    await expect(page).toHaveURL(/showProducts=false/);
  });

  test('MUL-AC-06: per-row mode gives m row steps', async ({ page }) => {
    await page.goto('/multiply.html?A=1,2,3;4,5,6;7,8,9&B=1,0;0,1;1,1');
    await page.getByLabel('Steps', { exact: true }).selectOption('row');
    await page.getByTestId('visualize').click();
    await expect(counter(page)).toHaveText('Step 1 of 5');
    await page.getByRole('button', { name: 'Next step' }).click();
    await expect(page.locator('.step-viewer__title')).toHaveText('Row 1 of C');
    await expect(page.getByRole('table', { name: /^Matrix C/ }).locator('.cell--result')).toHaveCount(2);
  });

  test('MUL-AC-03: mismatch where B·A is defined offers "Try B·A", which swaps and computes', async ({ page }) => {
    await page.goto('/multiply.html');
    await presetSelect(page).selectOption('mismatch-ba');
    await expect(counter(page)).toHaveText('Step 1 of 1');
    await expect(page.locator('.callout--error')).toContainText('A has 3 columns but B has 2 rows.');
    await expect(page.getByRole('table', { name: /^Matrix C/ })).toHaveCount(0);
    const tryBA = page.getByTestId('try-ba');
    await expect(tryBA).toBeVisible();
    await tryBA.click();
    await expect(page.locator('.step-viewer__title')).toHaveText('Check the sizes');
    await expect(page.getByLabel('A row 2 column 2')).toHaveValue('1');
    await expect(page.getByLabel('B row 2 column 3')).toHaveValue('6');
    await expect(tryBA).toHaveCount(0);
    await page.locator('body').press('End');
    await expect(page.getByRole('cell', { name: 'row 2 column 3, 12, result' })).toBeVisible(); // (2,1)·(3,6) = 6 + 6
  });

  test('MUL-AC-03: mismatch where B·A is not defined has no "Try B·A" button', async ({ page }) => {
    await page.goto('/multiply.html');
    await presetSelect(page).selectOption('mismatch');
    await expect(page.locator('.callout--error')).toContainText('A has 2 columns but B has 3 rows.');
    await expect(page.locator('.callout--info')).toContainText('B·A is not defined either');
    await expect(page.getByTestId('try-ba')).toHaveCount(0);
  });

  test('MUL-AC-08: fractions give reduced fractions', async ({ page }) => {
    await page.goto('/multiply.html');
    await presetSelect(page).selectOption('fractions');
    await page.locator('body').press('End');
    const c = page.getByRole('table', { name: /^Matrix C/ });
    await expect(c.locator('.cell__value')).toHaveText(['0', '29/30', '3', '−19/20']);
  });

  test('UX-AC-09: the URL round-trips input, options and step', async ({ page }) => {
    await page.goto('/multiply.html');
    await presetSelect(page).selectOption('2x3-3x2');
    await page.getByRole('button', { name: 'Next step' }).click();
    await page.getByRole('button', { name: 'Next step' }).click();
    const url = page.url();
    expect(url).toContain('A=1%2C2%2C3%3B4%2C5%2C6');
    expect(url).toContain('granularity=entry');
    expect(url).toMatch(/#step=3$/);
    await page.goto('about:blank');
    await page.goto(url);
    await expect(counter(page)).toHaveText(/^Step 3 of/);
    await expect(page.getByLabel('B row 3 column 2')).toHaveValue('-1');
  });

  test('UX-AC-07: no page-level horizontal scroll at 360px with 5×5 · 5×5', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    const m = '1,2,3,4,5;6,7,8,9,10;1,0,1,0,1;2,2,3,3,4;9,8,7,6,5';
    await page.goto(`/multiply.html?A=${m}&B=${m}&showProducts=false`);
    await expect(counter(page)).toHaveText('Step 1 of 27');
    await page.locator('body').press('End');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
