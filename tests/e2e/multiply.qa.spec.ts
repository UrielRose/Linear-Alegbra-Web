import { expect, test, type Locator, type Page } from '@playwright/test';

/**
 * QA system tests for /multiply.html (docs/test-plans/multiplication.md, QA-E-*).
 * Independent of the developer's multiply.spec.ts. Expected values are hand-verified in the plan.
 */

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

const counter = (page: Page): Locator => page.locator('.step-counter');
const title = (page: Page): Locator => page.locator('.step-viewer__title');
const input = (page: Page, key: 'A' | 'B'): Locator => page.locator(`[data-matrix-input="${key}"]`);
const stepper = (page: Page, key: 'A' | 'B', which: 'rows' | 'columns', dir: 'Increase' | 'Decrease'): Locator =>
  input(page, key).getByRole('button', { name: `${dir} ${which}` });
const cTable = (page: Page): Locator => page.getByRole('table', { name: /^Matrix C/ });
const showProducts = (page: Page): Locator => page.getByLabel('Show each product');

test.describe('QA: matrix multiplication', () => {
  test('QA-E-01 UX-AC-01: Prev/Next/First/Last/Restart and timeline jump; Prev disabled on step 1, Next on the last', async ({ page }) => {
    await page.goto('/multiply.html?A=1,2;3,4&B=5,6;7,8&granularity=entry&showProducts=false');
    await expect(counter(page)).toHaveText('Step 1 of 6');
    await expect(page.getByRole('button', { name: 'Previous step' })).toHaveAttribute('aria-disabled', 'true');
    await page.getByRole('button', { name: 'Next step' }).click();
    await expect(counter(page)).toHaveText('Step 2 of 6');
    await expect(title(page)).toHaveText('Entry (1, 1): row 1 × column 1');
    await page.getByRole('button', { name: 'Previous step' }).click();
    await expect(counter(page)).toHaveText('Step 1 of 6');
    await page.getByRole('button', { name: 'Last step' }).click();
    await expect(counter(page)).toHaveText('Step 6 of 6');
    await expect(title(page)).toHaveText('Result: C = AB');
    await expect(page.getByRole('button', { name: 'Next step' })).toHaveAttribute('aria-disabled', 'true');
    // Hand-verified: [[1,2],[3,4]]·[[5,6],[7,8]] = [[19,22],[43,50]]
    await expect(cTable(page).locator('.cell__value')).toHaveText(['19', '22', '43', '50']);
    await page.getByRole('button', { name: 'First step' }).click();
    await expect(counter(page)).toHaveText('Step 1 of 6');
    const slider = page.getByRole('slider', { name: 'Step timeline' });
    await slider.focus();
    await slider.press('ArrowRight');
    await slider.press('ArrowRight');
    await expect(slider).toHaveAttribute('aria-valuenow', '3');
    await expect(title(page)).toHaveText('Entry (1, 2): row 1 × column 2');
  });

  test('QA-E-02 UX-AC-02: keyboard ←/→/Home/End/Shift+→/Space work on the page and not while typing in a cell', async ({ page }) => {
    await page.goto('/multiply.html?A=1,2;3,4&B=5,6;7,8&granularity=entry&showProducts=true');
    await expect(counter(page)).toHaveText('Step 1 of 14'); // 1 + 4·(2 + 1) + 1
    const body = page.locator('body');
    await body.press('ArrowRight');
    await expect(title(page)).toHaveText('Entry (1, 1): product 1 of 2');
    await body.press('ArrowLeft');
    await expect(counter(page)).toHaveText('Step 1 of 14');
    await body.press('End');
    await expect(counter(page)).toHaveText('Step 14 of 14');
    await body.press('Home');
    await expect(counter(page)).toHaveText('Step 1 of 14');
    // Groups: Sizes | Row 1 of C (steps 2–7) | Row 2 of C (8–13) | Result.
    await body.press('Shift+ArrowRight');
    await expect(counter(page)).toHaveText('Step 2 of 14');
    await body.press('Shift+ArrowRight');
    await expect(counter(page)).toHaveText('Step 8 of 14');
    await expect(title(page)).toHaveText('Entry (2, 1): product 1 of 2');

    // Typing in a cell: arrows, Home/End, Space do not move the viewer.
    const cell = page.getByLabel('A row 1 column 1');
    await cell.focus();
    for (const k of ['ArrowRight', 'ArrowLeft', 'Home', 'End', 'Space']) await cell.press(k);
    await expect(counter(page)).toHaveText('Step 8 of 14');

    // Typing marked the input as changed; restore it and visualize (focus moves to the step title).
    await cell.fill('1');
    await page.getByTestId('visualize').click();
    await expect(counter(page)).toHaveText('Step 1 of 14');
    // Space plays; Space again pauses.
    await page.keyboard.press('Space');
    await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
    await expect(counter(page)).not.toHaveText('Step 1 of 14', { timeout: 6000 });
    await page.keyboard.press('Space');
    await expect(page.getByRole('button', { name: /^(Play|Replay)$/ })).toBeVisible();
  });

  test('QA-E-03 MUL-AC-05: every entry step of a 2×3·3×2 highlights exactly row i of A and column j of B', async ({ page }) => {
    await page.goto('/multiply.html?A=1,2,3;4,5,6&B=1,2;0,1;2,-1&granularity=entry&showProducts=false');
    const a = page.getByRole('table', { name: 'Matrix A, 2 by 3' });
    const b = page.getByRole('table', { name: 'Matrix B, 3 by 2' });
    const expected = [
      ['1,1', '7'],
      ['1,2', '1'],
      ['2,1', '16'],
      ['2,2', '7'],
    ];
    for (const [ij, value] of expected) {
      await page.locator('body').press('ArrowRight');
      const [i, j] = ij!.split(',');
      await expect(title(page)).toHaveText(`Entry (${i}, ${j}): row ${i} × column ${j}`);
      await expect(a.locator('.cell--current')).toHaveCount(3);
      for (let k = 1; k <= 3; k++) {
        await expect(a.getByRole('cell', { name: new RegExp(`^row ${i} column ${k},`) })).toHaveClass(/cell--current/);
        await expect(b.getByRole('cell', { name: new RegExp(`^row ${k} column ${j},`) })).toHaveClass(/cell--current/);
      }
      await expect(b.locator('.cell--current')).toHaveCount(3);
      await expect(cTable(page).locator('.cell--result')).toHaveCount(1);
      await expect(cTable(page).getByRole('cell', { name: `row ${i} column ${j}, ${value}, result` })).toBeVisible();
    }
    // Per-entry formula shows all products, then the values, then the sum (c_12 = 2 + 2 + (−3) = 1).
    await page.locator('body').press('Home');
    await page.locator('body').press('ArrowRight');
    await page.locator('body').press('ArrowRight');
    await expect(page.locator('.explain-panel__math annotation').first()).toContainText('1\\cdot 2 + 2\\cdot 1 + 3\\cdot \\left(-1\\right) = 2 + 2 + \\left(-3\\right)');
  });

  test('QA-E-04 MUL-AC-03: mismatch flow built with the size steppers, "Try B·A" only when p = m', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/multiply.html?A=1,2;3,4&B=5,6;7,8');
    await expect(title(page)).toHaveText('Check the sizes');
    await expect(page.getByTestId('try-ba')).toHaveCount(0);
    // A becomes 2×3 (new column filled with 0), B stays 2×2: n = 3 ≠ q = 2, and p = 2 = m.
    await stepper(page, 'A', 'columns', 'Increase').click();
    await page.getByTestId('visualize').click();
    await expect(counter(page)).toHaveText('Step 1 of 1');
    await expect(title(page)).toHaveText('Sizes don’t match');
    await expect(page.locator('.callout--error')).toHaveText(/A has 3 columns but B has 2 rows\./);
    await expect(cTable(page)).toHaveCount(0);
    await expect(page.getByTestId('try-ba')).toBeVisible();
    // B becomes 2×3 as well: still a mismatch, now p = 3 ≠ m = 2 → no button.
    await stepper(page, 'B', 'columns', 'Increase').click();
    await page.getByTestId('visualize').click();
    await expect(page.locator('.callout--error')).toHaveText(/A has 3 columns but B has 2 rows\./);
    await expect(page.locator('.callout--info')).toContainText('B·A is not defined either');
    await expect(page.getByTestId('try-ba')).toHaveCount(0);
    // Back to B 2×2 → button returns; clicking it swaps: B·A = [[5,6],[7,8]]·[[1,2,0],[3,4,0]] = [[23,34,0],[31,46,0]].
    await stepper(page, 'B', 'columns', 'Decrease').click();
    await page.getByTestId('visualize').click();
    await page.getByTestId('try-ba').click();
    await expect(title(page)).toHaveText('Check the sizes');
    await expect(page.locator('.chip').filter({ hasText: 'C = AB' })).toContainText('2×3');
    await expect(page.getByTestId('try-ba')).toHaveCount(0);
    await page.locator('body').press('End');
    await expect(cTable(page).locator('.cell__value')).toHaveText(['23', '34', '0', '31', '46', '0']);
    expect(errors).toEqual([]);
  });

  test('QA-E-05 MUL-AC-03: fixing the sizes after a mismatch removes "Try B·A"', async ({ page }) => {
    await page.goto('/multiply.html?A=1,2,3;4,5,6&B=1,0;2,1');
    await expect(page.getByTestId('try-ba')).toBeVisible();
    await stepper(page, 'A', 'columns', 'Decrease').click();
    await page.getByTestId('visualize').click();
    await expect(title(page)).toHaveText('Check the sizes');
    await expect(page.getByTestId('try-ba')).toHaveCount(0);
  });

  test('QA-E-06 UX-AC-09: a copied URL restores input, options and step in a fresh page', async ({ page, context }) => {
    await page.goto('/multiply.html');
    await page.getByLabel('A row 1 column 1').fill('1/2');
    await page.getByLabel('A row 2 column 2').fill('0.25');
    await page.getByLabel('A row 2 column 2').blur();
    await expect(page.getByLabel('A row 2 column 2')).toHaveValue('1/4');
    await page.getByLabel('Steps', { exact: true }).selectOption('row');
    await page.getByTestId('visualize').click();
    await expect(counter(page)).toHaveText('Step 1 of 4');
    await page.locator('body').press('ArrowRight');
    await page.locator('body').press('ArrowRight');
    await expect(page).toHaveURL(/#step=3$/);
    const url = page.url();
    const fresh = await context.newPage();
    await fresh.goto(url);
    await expect(counter(fresh)).toHaveText('Step 3 of 4');
    await expect(title(fresh)).toHaveText('Row 2 of C');
    await expect(fresh.getByLabel('Steps', { exact: true })).toHaveValue('row');
    await expect(fresh.getByLabel('A row 1 column 1')).toHaveValue('1/2');
    await expect(fresh.getByLabel('A row 2 column 2')).toHaveValue('1/4');
    // A = [[1/2,2],[3,1/4]], B = [[5,6],[7,8]]: row 1 = [5/2+14, 3+16] = [33/2, 19]; row 2 = [15+7/4, 18+2] = [67/4, 20]
    await expect(cTable(fresh).locator('.cell__value')).toHaveText(['33/2', '19', '67/4', '20']);
    await fresh.close();
  });

  test('QA-E-07 UX-AC-03 / MUL-AC-08: invalid cells block Visualize; fractions and decimals are normalised and the output reduced', async ({ page }) => {
    await page.goto('/multiply.html?A=1,2;3,4&B=5,6;7,8');
    const cell = page.getByLabel('B row 1 column 2');
    await cell.fill('abc');
    await cell.blur();
    await expect(cell).toHaveAttribute('aria-invalid', 'true');
    await page.getByTestId('visualize').click();
    await expect(cell).toBeFocused();
    await expect(input(page, 'B').locator('.matrix-input__error')).toContainText('Row 1, column 2');
    await cell.fill('6/8');
    await cell.blur();
    await expect(cell).toHaveValue('3/4');
    await page.getByLabel('A row 1 column 1').fill('-0.5');
    await page.getByTestId('visualize').click();
    await page.locator('body').press('End');
    // A = [[−1/2,2],[3,4]], B = [[5,3/4],[7,8]]: [−5/2+14, −3/8+16; 15+28, 9/4+32] = [23/2, 125/8; 43, 137/4]
    await expect(cTable(page).locator('.cell__value')).toHaveText(['23/2', '125/8', '43', '137/4']);
  });

  test('QA-E-08 UX-AC-10: no decimal numbers are rendered in any step for decimal inputs', async ({ page }) => {
    await page.goto('/multiply.html?A=0.5,-1.25;2,0.1&B=0.2,3;4,0.75&granularity=entry&showProducts=true');
    const n = Number((await counter(page).textContent())!.match(/of (\d+)/)![1]);
    for (let i = 0; i < n; i++) {
      // Stage + explanation only (the speed control legitimately shows "0.5×").
      const text = (await page.locator('.stage, .explain-panel').allInnerTexts()).join('\n');
      expect(text, `step ${i + 1}`).not.toMatch(/(^|[^\w.])\d*\.\d+(?!\w)/);
      await page.locator('body').press('ArrowRight');
    }
  });

  test('QA-E-09 UX-AC-06: reduced motion (OS setting and the M toggle) runs no transform animations and no long transitions', async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await context.newPage();
    await page.goto('/multiply.html?A=1,2;3,4&B=5,6;7,8');
    const moving = (): Promise<{ transforms: number; long: number }> =>
      page.evaluate(() => {
        const anims = document.getAnimations();
        return {
          transforms: anims.filter((a) => ((a.effect as KeyframeEffect | null)?.getKeyframes() ?? []).some((k) => k['transform'] && k['transform'] !== 'none')).length,
          long: anims.filter((a) => Number(a.effect?.getTiming().duration ?? 0) > 120).length,
        };
      });
    for (let i = 0; i < 3; i++) {
      await page.locator('body').press('ArrowRight');
      expect(await moving()).toEqual({ transforms: 0, long: 0 });
    }
    await context.close();

    // In-app toggle (M) without the OS setting.
    const ctx2 = await browser.newContext();
    const p2 = await ctx2.newPage();
    await p2.goto('/multiply.html?A=1,2;3,4&B=5,6;7,8');
    await p2.locator('body').press('m');
    await expect(p2.locator('html')).toHaveAttribute('data-motion', 'reduced');
    await p2.locator('body').press('ArrowRight');
    const t = await p2.evaluate(
      () => document.getAnimations().filter((a) => ((a.effect as KeyframeEffect | null)?.getKeyframes() ?? []).some((k) => k['transform'] && k['transform'] !== 'none')).length,
    );
    expect(t).toBe(0);
    await ctx2.close();
  });

  test('QA-E-10 UX-AC-07: 360 px, 5×5·5×5 in every mode: no page-level horizontal scroll on any sampled step; A, B, C stacked', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    const m = '1/2,-2,3,4,5;6,7,8,9,10;1,0,1,0,1;2,2,3,3,4;9,8,7,6,-5/3';
    for (const opts of ['granularity=entry&showProducts=true', 'granularity=entry&showProducts=false', 'granularity=row&showProducts=false']) {
      await page.goto(`/multiply.html?A=${m}&B=${m}&${opts}`);
      await expect(counter(page)).toHaveText(/^Step 1 of \d+$/);
      for (const key of ['Home', 'ArrowRight', 'ArrowRight', 'End']) {
        await page.locator('body').press(key);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(overflow, `${opts} after ${key}`).toBeLessThanOrEqual(0);
      }
      const boxes = await Promise.all(['A', 'B', 'C'].map((k) => page.locator(`.stage [data-matrix-key="${k}"]`).boundingBox()));
      expect(boxes[0]!.y).toBeLessThan(boxes[1]!.y);
      expect(boxes[1]!.y).toBeLessThan(boxes[2]!.y);
    }
    // Inputs are usable: the last cell of B can be edited at 360 px.
    const last = page.getByLabel('B row 5 column 5');
    await last.scrollIntoViewIfNeeded();
    await last.fill('7');
    await expect(last).toHaveValue('7');
  });

  test('QA-E-11 textbook layout at ≥ 768 px: B above C, A left of C, row i of A level with row i of C', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/multiply.html?A=1,2,3;4,5,6&B=1,2;0,1;2,-1&showProducts=false');
    const box = (k: string) => page.locator(`.stage [data-matrix-key="${k}"]`).boundingBox();
    const [a, b, c] = [(await box('A'))!, (await box('B'))!, (await box('C'))!];
    expect(b.y + b.height).toBeLessThanOrEqual(c.y + 1);
    expect(a.x + a.width).toBeLessThanOrEqual(c.x + 1);
    const cellY = async (key: string, i: number, j: number) => (await page.locator(`.stage [data-cell-key="${key}:${i}:${j}"]`).boundingBox())!;
    for (let i = 0; i < 2; i++) {
      const ra = await cellY('A', i, 0);
      const rc = await cellY('C', i, 0);
      expect(Math.abs(ra.y + ra.height / 2 - (rc.y + rc.height / 2))).toBeLessThan(4);
    }
    for (let j = 0; j < 2; j++) {
      const cb = await cellY('B', 0, j);
      const cc = await cellY('C', 0, j);
      expect(Math.abs(cb.x + cb.width / 2 - (cc.x + cc.width / 2))).toBeLessThan(4);
    }
  });

  test('QA-E-12 "Show each product" default follows the size: off after growing to 4×4, back on when a ≤3×3 preset loads', async ({ page }) => {
    await page.goto('/multiply.html');
    await expect(showProducts(page)).toBeChecked();
    for (let i = 0; i < 2; i++) await stepper(page, 'A', 'rows', 'Increase').click();
    await expect(showProducts(page)).not.toBeChecked();
    await page.locator('.preset-menu__select').selectOption('2x2');
    await expect(showProducts(page)).toBeChecked();
    await expect(counter(page)).toHaveText('Step 1 of 14');
  });

  test('QA-E-13 a hand-written 4×4 link without showProducts uses the size default (off): 16 entry steps', async ({ page }) => {
    const m = '1,0,0,0;0,1,0,0;0,0,1,0;0,0,0,1';
    await page.goto(`/multiply.html?A=${m}&B=${m}`);
    await expect(counter(page)).toHaveText('Step 1 of 18');
  });

  test('QA-E-14 narration: the live region announces each entry in plain words', async ({ page }) => {
    await page.goto('/multiply.html?A=1/2,2/3;3/4,-1&B=2,1/3;-3/2,6/5&showProducts=false');
    await page.locator('body').press('ArrowRight');
    await page.locator('body').press('ArrowRight');
    // c_12 = 1/2·1/3 + 2/3·6/5 = 1/6 + 4/5 = 29/30
    await expect(page.locator('.sr-narration')).toContainText('1 over 2 times 1 over 3 plus 2 over 3 times 6 over 5, which equals 29 over 30');
    await expect(page.locator('.sr-narration')).not.toContainText('\\');
  });
});
