import { expect, test, type Page } from '@playwright/test';

/** System tests for /determinant.html (WP-2, PRD F1, DESIGN §3.2). */

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

const counter = (page: Page) => page.locator('.step-counter');
const title = (page: Page) => page.locator('.step-viewer__title');
/** Cells on the stage (the role legend also uses .cell swatches). */
const stageCells = (page: Page, cls: string) => page.locator(`[data-testid="stage"] .cell${cls}`);
/** Jump to the last step (the button is aria-disabled when already there, e.g. 1×1). */
async function last(page: Page): Promise<void> {
  const btn = page.getByRole('button', { name: 'Last step' });
  if ((await btn.getAttribute('aria-disabled')) !== 'true') await btn.click();
}
const presetSelect = (page: Page) => page.locator('.preset-menu__select');
const PRESET_IDS = ['zero-column', 'row-swap', 'singular', 'sparse4', 'two-by-two', 'fractions4', 'zero-row', 'five', 'one'];

test.describe('determinant page', () => {
  test('loads the first preset with row reduction as the default tab', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/determinant.html');
    await expect(page).toHaveTitle('Determinant — Linear Algebra Visualized');
    await expect(page.getByRole('tab', { name: 'Row reduction' })).toHaveAttribute('aria-selected', 'true');
    await expect(counter(page)).toHaveText(/^Step 1 of \d+$/);
    await expect(title(page)).toHaveText('Start with A');
    expect(errors).toEqual([]);
  });

  test('UX-AC-04: every preset loads and computes without errors, both methods', async ({ page }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    await page.goto('/determinant.html');
    for (const method of ['Row reduction', 'Cofactor expansion']) {
      await page.getByRole('tab', { name: method }).click();
      for (const id of PRESET_IDS) {
        if (id === 'five' && method === 'Cofactor expansion') continue; // the 5×5 preset switches to row reduction
        await presetSelect(page).selectOption(id);
        await expect(counter(page)).toHaveText(/^Step 1 of \d+$/);
        await last(page);
        await expect(page.locator('[data-testid="stage"].is-final')).toHaveCount(1);
        await expect(page.locator('.explain-panel__sofar')).toContainText('det');
      }
    }
    expect(errors).toEqual([]);
  });

  test('DET-AC-02: a row swap shows the swap step with a ×(−1) factor chip', async ({ page }) => {
    await page.goto('/determinant.html');
    await presetSelect(page).selectOption('row-swap');
    await page.getByRole('button', { name: 'Next step' }).click();
    await expect(title(page)).toHaveText('Swap rows 1 and 2');
    await expect(page.locator('.stage-chips .chip')).toHaveCount(1);
    await expect(page.locator('.stage-chips .chip')).toContainText('Swap 1');
    await expect(stageCells(page, '--pivot')).toHaveCount(1);
  });

  test('DET-AC-03 / DET-AC-09: elimination highlights pivot, changed row and the new zero', async ({ page }) => {
    await page.goto('/determinant.html');
    await presetSelect(page).selectOption('zero-column');
    await page.getByRole('button', { name: 'Next step' }).click(); // pivot column 1
    await page.getByRole('button', { name: 'Next step' }).click(); // clear row 2
    await expect(title(page)).toHaveText('Clear row 2, column 1');
    await expect(stageCells(page, '--pivot')).toHaveCount(1);
    await expect(stageCells(page, '--zero.cell--changed')).toHaveCount(1);
    await expect(page.locator('.rowop-label')).toBeVisible();
    await expect(page.locator('.sr-narration')).toContainText('The multiplier is 4 divided by the pivot 2, which is 2.');
  });

  test('DET-AC-04: singular preset shows the missing-pivot step and the "singular" verdict', async ({ page }) => {
    await page.goto('/determinant.html');
    await presetSelect(page).selectOption('singular');
    await last(page);
    await expect(title(page)).toHaveText('det A = 0 (singular)');
    await expect(page.locator('.callout--warning')).toContainText('Singular');
    await page.locator('body').press('ArrowLeft');
    await expect(title(page)).toHaveText('No pivot in column 3: singular');
  });

  test('DET-AC-05 / DET-AC-06: cofactor tab expands along the line with the most zeros, override works', async ({ page }) => {
    await page.goto('/determinant.html');
    await page.getByRole('tab', { name: 'Cofactor expansion' }).click();
    await expect(page).toHaveURL(/method=cofactor/);
    await page.getByRole('button', { name: 'Next step' }).click();
    await expect(title(page)).toHaveText('Expand along column 2');
    await expect(page.locator('.matrix--signs')).toHaveCount(1);

    await page.getByRole('combobox', { name: 'Expand along', exact: true }).selectOption('r1');
    await page.getByTestId('visualize').click();
    await expect(page).toHaveURL(/line=r1/);
    await page.getByRole('button', { name: 'Next step' }).click();
    await expect(title(page)).toHaveText('Expand along row 1');
    await last(page);
    await expect(page.locator('.explain-panel__sofar')).toContainText('−22');
  });

  test('DET-AC-07: cofactor expansion is limited to 4×4 with an explanatory note', async ({ page }) => {
    await page.goto('/determinant.html');
    await presetSelect(page).selectOption('five');
    await expect(page.getByLabel('A row 5 column 5')).toBeVisible();
    await expect(page.getByTestId('cofactor-limit-note')).toBeHidden();
    await page.getByRole('tab', { name: 'Cofactor expansion' }).click();
    await expect(page.getByTestId('cofactor-limit-note')).toBeVisible();
    await expect(page.getByTestId('cofactor-limit-note')).toContainText('limited to 4×4');
    await expect(page.locator('.det-trim-note')).toContainText('trimmed');
    await expect(page.getByLabel('A row 5 column 5')).toHaveCount(0);
    await expect(counter(page)).toHaveText(/^Step 1 of \d+$/);
    // Back to row reduction: 5×5 is allowed again.
    await page.getByRole('tab', { name: 'Row reduction' }).click();
    await expect(page.getByTestId('cofactor-limit-note')).toBeHidden();
    await presetSelect(page).selectOption('five');
    await expect(page.getByLabel('A row 5 column 5')).toBeVisible();
  });

  test('DET-AC-10: a 2×2 input shows ad − bc with a, b, c, d tagged', async ({ page }) => {
    await page.goto('/determinant.html');
    await presetSelect(page).selectOption('two-by-two');
    await page.getByRole('button', { name: 'Next step' }).click();
    await expect(title(page)).toHaveText('2×2 determinant: ad − bc');
    await expect(page.locator('.cell__tag')).toHaveText(['a', 'b', 'c', 'd']);
    await expect(stageCells(page, '--result')).toHaveCount(2);
    await expect(stageCells(page, '--pivot')).toHaveCount(2);
    await expect(page.locator('.matrix--det')).toHaveCount(1);
  });

  test('UX-AC-09: reload restores method, matrix and step', async ({ page }) => {
    await page.goto('/determinant.html');
    await page.getByRole('tab', { name: 'Cofactor expansion' }).click();
    await presetSelect(page).selectOption('sparse4');
    await page.getByRole('button', { name: 'Next step' }).click();
    await page.getByRole('button', { name: 'Next step' }).click();
    const url = page.url();
    expect(url).toContain('method=cofactor');
    await page.goto(url);
    await expect(counter(page)).toHaveText(/^Step 3 of/);
    await expect(page.getByRole('tab', { name: 'Cofactor expansion' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByLabel('A row 2 column 2')).toHaveValue('3');
  });

  test('UX-AC-07: no page-level horizontal scroll at 360px with the 5×5 preset', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/determinant.html');
    await presetSelect(page).selectOption('five');
    for (let k = 0; k < 3; k++) await page.getByRole('button', { name: 'Next step' }).click();
    await last(page);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('UX-AC-10: no decimals rendered for a decimal input', async ({ page }) => {
    await page.goto('/determinant.html?A=0.5,1;2,0.25&method=row');
    await last(page);
    await expect(title(page)).toHaveText('det A = −15/8 (invertible)');
    // Stage + explanation only (the speed control legitimately reads "0.5×").
    const text = (await page.locator('[data-testid="stage"]').innerText()) + (await page.locator('.explain-panel').innerText());
    expect(text.match(/\d\.\d+/g) ?? []).toEqual([]);
  });
});
