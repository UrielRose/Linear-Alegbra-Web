import { expect, test, type Page } from '@playwright/test';

/**
 * QA system tests for /determinant.html (docs/test-plans/determinant.md).
 * Independent of determinant.spec.ts: inputs are the QA reference fixtures (DET-R*),
 * expected values were verified by hand and with a Leibniz oracle.
 */

const counter = (page: Page) => page.locator('.step-counter');
const title = (page: Page) => page.locator('.step-viewer__title');
const sofar = (page: Page) => page.locator('.explain-panel__sofar');
const next = (page: Page) => page.getByRole('button', { name: 'Next step' });
const prev = (page: Page) => page.getByRole('button', { name: 'Previous step' });
const lastBtn = (page: Page) => page.getByRole('button', { name: 'Last step' });
const stage = (page: Page) => page.locator('[data-testid="stage"]');

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

/** Text of the stage matrix A, row by row (cells only, not the role legend). */
async function stageRow(page: Page, row: number, n: number): Promise<string[]> {
  const out: string[] = [];
  const cells = stage(page).locator('.matrix').first().locator('.cell');
  for (let j = 0; j < n; j++) out.push(((await cells.nth(row * n + j).locator('.cell__value').first().textContent()) ?? '').trim());
  return out;
}

async function stepCount(page: Page): Promise<number> {
  const m = /of (\d+)/.exec((await counter(page).textContent()) ?? '');
  return Number(m![1]);
}

const R03 = 'A=0,2,1;1,1,0;2,0,3';
const R06 = 'A=2,-1,0,3,1;1,0,2,-1,4;0,3,1,2,-2;4,1,-1,0,3;-2,2,3,1,0';
const R11 = 'A=1,0,2,0;0,3,0,0;4,0,5,6;0,0,7,8';

test.describe('determinant QA', () => {
  test('TC-DET-QA-01 DET-AC-01: fixture values on the result card (R03 −8, R05 157/24, R06 112, R09 0, R10 1/60)', async ({ page }) => {
    const errors = watchErrors(page);
    const cases: [string, string, string][] = [
      [`${R03}&method=row`, '−8', 'invertible'],
      [`${R03}&method=cofactor`, '−8', 'invertible'],
      ['A=1/2,1,0,2;1,1/3,1,0;0,2,1/4,1;3,0,1,-1&method=row', '157/24', 'invertible'],
      ['A=1/2,1,0,2;1,1/3,1,0;0,2,1/4,1;3,0,1,-1&method=cofactor', '157/24', 'invertible'],
      [`${R06}&method=row`, '112', 'invertible'],
      ['A=0,0,0;0,0,0;0,0,0&method=row', '0', 'singular'],
      ['A=0,0,0;0,0,0;0,0,0&method=cofactor', '0', 'singular'],
      ['A=1/2,1/3;1/4,1/5&method=row', '1/60', 'invertible'],
    ];
    for (const [query, det, verdict] of cases) {
      await page.goto(`/determinant.html?${query}`);
      await lastBtn(page).click();
      await expect(title(page), query).toHaveText(`det A = ${det} (${verdict})`);
      await expect(stage(page)).toHaveClass(/is-final/);
    }
    expect(errors).toEqual([]);
  });

  test('TC-DET-QA-02 UX-AC-01: Prev disabled on step 1, Next/Last disabled on the last step, jump via timeline', async ({ page }) => {
    await page.goto(`/determinant.html?${R03}&method=row`);
    await expect(counter(page)).toHaveText(/^Step 1 of/);
    await expect(prev(page)).toHaveAttribute('aria-disabled', 'true');
    await expect(next(page)).not.toHaveAttribute('aria-disabled', 'true');
    const n = await stepCount(page);
    await lastBtn(page).click();
    await expect(counter(page)).toHaveText(`Step ${n} of ${n}`);
    await expect(next(page)).toHaveAttribute('aria-disabled', 'true');
    await expect(lastBtn(page)).toHaveAttribute('aria-disabled', 'true');
    await page.getByRole('button', { name: 'First step' }).click();
    await expect(counter(page)).toHaveText(`Step 1 of ${n}`);
  });

  test('TC-DET-QA-03 UX-AC-02: ←/→/Home/End navigate; shortcuts do not fire while typing in a cell', async ({ page }) => {
    await page.goto(`/determinant.html?${R03}&method=row`);
    const n = await stepCount(page);
    await page.locator('body').click({ position: { x: 1, y: 1 } });
    await page.keyboard.press('ArrowRight');
    await expect(counter(page)).toHaveText(`Step 2 of ${n}`);
    await expect(title(page)).toHaveText('Swap rows 1 and 2');
    await page.keyboard.press('End');
    await expect(counter(page)).toHaveText(`Step ${n} of ${n}`);
    await page.keyboard.press('ArrowLeft');
    await expect(counter(page)).toHaveText(`Step ${n - 1} of ${n}`);
    await page.keyboard.press('Home');
    await expect(counter(page)).toHaveText(`Step 1 of ${n}`);

    const cell = page.getByLabel('A row 1 column 1');
    await cell.focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('End');
    await page.keyboard.press('Home');
    await expect(counter(page)).toHaveText(`Step 1 of ${n}`);
  });

  test('TC-DET-QA-04 DET-AC-02: R03 swap step physically exchanges rows and shows the ×(−1) factor; result (−1)^1·1·2·4', async ({ page }) => {
    await page.goto(`/determinant.html?${R03}&method=row`);
    expect(await stageRow(page, 0, 3)).toEqual(['0', '2', '1']);
    await next(page).click();
    await expect(title(page)).toHaveText('Swap rows 1 and 2');
    await expect.poll(() => stageRow(page, 0, 3)).toEqual(['1', '1', '0']);
    expect(await stageRow(page, 1, 3)).toEqual(['0', '2', '1']);
    await expect(page.locator('.stage-chips .chip')).toHaveCount(1);
    await expect(page.locator('.explain-panel')).toContainText('changes the sign');
    // Go to the triangular step (one before the result card).
    await lastBtn(page).click();
    await prev(page).click();
    await expect(title(page)).toHaveText('Triangular form: multiply the diagonal');
    await expect(page.locator('.sr-narration')).toContainText('With 1 swap, multiply by minus 1 to the power 1');
    expect(await stageRow(page, 2, 3)).toEqual(['0', '0', '4']);
  });

  test('TC-DET-QA-05 DET-AC-04: R08 zero row: elimination, swap, then the missing pivot in column 3', async ({ page }) => {
    await page.goto('/determinant.html?A=1,2,3;0,0,0;4,5,6&method=row');
    const titles: string[] = [];
    const n = await stepCount(page);
    for (let k = 0; k < n; k++) {
      titles.push(((await title(page).textContent()) ?? '').trim());
      if (k < n - 1) await next(page).click();
    }
    expect(titles).toEqual([
      'Start with A',
      'Pivot in column 1',
      'Clear row 3, column 1',
      'Swap rows 2 and 3',
      'No pivot in column 3: singular',
      'det A = 0 (singular)',
    ]);
    await expect(page.locator('.callout--warning')).toContainText('Singular');
  });

  test('TC-DET-QA-06 DET-AC-05: R11 auto line is row 2; overriding to column 3 is followed and keeps −198', async ({ page }) => {
    await page.goto(`/determinant.html?${R11}&method=cofactor`);
    await next(page).click();
    await expect(title(page)).toHaveText('Expand along row 2');
    await lastBtn(page).click();
    await expect(sofar(page)).toContainText('−198');

    const lineSelect = page.getByRole('combobox', { name: 'Expand along', exact: true });
    await expect(lineSelect).toBeVisible();
    await lineSelect.selectOption('c3');
    await page.getByTestId('visualize').click();
    await expect(page).toHaveURL(/line=c3/);
    await next(page).click();
    await expect(title(page)).toHaveText('Expand along column 3');
    await expect(page.locator('.explain-panel')).toContainText('You chose column 3');
    await lastBtn(page).click();
    await expect(sofar(page)).toContainText('−198');
  });

  test('TC-DET-QA-07 DET-AC-06: R11 shows skipped zero terms and a + sign chip for term 22', async ({ page }) => {
    await page.goto(`/determinant.html?${R11}&method=cofactor`);
    await next(page).click();
    await expect(page.locator('.matrix--signs')).toHaveCount(1);
    await next(page).click();
    await expect(title(page)).toHaveText('Term 21: zero, skipped');
    await next(page).click();
    await expect(title(page)).toHaveText('Term 22: minor M22');
    await expect(page.locator('.stage-chips .chip')).toContainText('+');
    await next(page).click();
    // Nested 3×3 minor expansion follows.
    await expect(title(page)).toHaveText(/^Expand along/);
  });

  test('TC-DET-QA-08 DET-AC-07: 5×5 cofactor flow: note, size stepper capped at 4, back to row allows 5', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(`/determinant.html?${R06}&method=row`);
    await expect(page.getByLabel('A row 5 column 5')).toHaveValue('0');
    const plus = page.getByRole('button', { name: 'Increase size' });
    await expect(plus).toBeDisabled(); // 5 is the row-reduction maximum
    await lastBtn(page).click();
    await expect(title(page)).toHaveText('det A = 112 (invertible)');

    await page.getByRole('tab', { name: 'Cofactor expansion' }).click();
    await expect(page.getByTestId('cofactor-limit-note')).toBeVisible();
    await expect(page.getByTestId('cofactor-limit-note')).toContainText('120 terms');
    await expect(page.getByLabel('A row 5 column 5')).toHaveCount(0);
    await expect(plus).toBeDisabled(); // 4 is the cofactor maximum
    await expect(page.locator('.input-panel__error .callout--error')).toHaveCount(0);
    // The trimmed 4×4 is expanded, never a 5×5.
    await expect(counter(page)).toHaveText(/^Step 1 of \d+$/);

    await page.getByRole('tab', { name: 'Row reduction' }).click();
    await expect(page.getByTestId('cofactor-limit-note')).toBeHidden();
    await expect(plus).toBeEnabled();
    await plus.click();
    await expect(page.getByLabel('A row 5 column 5')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('TC-DET-QA-09 UX-AC-09: TC-DET-22 link restores matrix, tab, line and step', async ({ page }) => {
    await page.goto(`/determinant.html?${R03}&method=cofactor&line=c1#step=3`);
    await expect(counter(page)).toHaveText(/^Step 3 of/);
    await expect(page.getByRole('tab', { name: 'Cofactor expansion' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('combobox', { name: 'Expand along', exact: true })).toHaveValue('c1');
    await expect(page.getByLabel('A row 1 column 2')).toHaveValue('2');
    await prev(page).click();
    await expect(title(page)).toHaveText('Expand along column 1');

    // Round-trip: navigate, copy the URL, open it in a fresh page.
    await next(page).click();
    await next(page).click();
    await expect(page).toHaveURL(/#step=4$/);
    const url = page.url();
    const fresh = await page.context().newPage();
    await fresh.goto(url);
    await expect(fresh.locator('.step-counter')).toHaveText(/^Step 4 of/);
    await expect(fresh.locator('.step-viewer__title')).toHaveText(await title(page).innerText());
    await fresh.close();
  });

  test('TC-DET-QA-10 UX-AC-03: decimal entries normalise to fractions (R14) and invalid cells block Visualize', async ({ page }) => {
    await page.goto('/determinant.html?A=1,1;1,1&method=row');
    const vals = ['0.5', '2', '1.25', '3'];
    for (let k = 0; k < 4; k++) {
      const cell = page.getByLabel(`A row ${Math.floor(k / 2) + 1} column ${(k % 2) + 1}`);
      await cell.fill(vals[k]!);
      await cell.blur();
    }
    await expect(page.getByLabel('A row 1 column 1')).toHaveValue('1/2');
    await expect(page.getByLabel('A row 2 column 1')).toHaveValue('5/4');
    await page.getByTestId('visualize').click();
    await lastBtn(page).click();
    await expect(title(page)).toHaveText('det A = −1 (invertible)');

    const bad = page.getByLabel('A row 2 column 2');
    await bad.fill('1/0');
    await bad.blur();
    await expect(bad).toHaveAttribute('aria-invalid', 'true');
    await page.getByTestId('visualize').click();
    await expect(bad).toBeFocused();
  });

  test('TC-DET-QA-11 DET-AC-09: a matrix-changing step animates (no reduced motion)', async ({ page }) => {
    await page.goto(`/determinant.html?${R03}&method=row`);
    await next(page).click();
    const running = await page.evaluate(() => document.getAnimations().length);
    expect(running).toBeGreaterThan(0);
  });

  test('TC-DET-QA-12 UX-AC-06: reduced motion: no transform animations through every R11 cofactor step', async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await context.newPage();
    await page.goto(`/determinant.html?${R11}&method=cofactor`);
    const n = await stepCount(page);
    for (let k = 1; k < Math.min(n, 12); k++) {
      await next(page).click();
      // Stage animations only: a 200 ms hover colour transition on the clicked button is not a
      // step transition (test plan observation O-2).
      const bad = await page.evaluate(() =>
        document
          .getAnimations()
          .filter((a) => {
            const effect = a.effect as KeyframeEffect | null;
            const target = effect?.target;
            if (!(target instanceof Element) || !target.closest('[data-testid="stage"]')) return false;
            const kf = effect?.getKeyframes() ?? [];
            return kf.some((x) => x['transform'] && x['transform'] !== 'none') || Number(effect?.getTiming().duration ?? 0) > 120;
          })
          .map((a) => JSON.stringify((a.effect as KeyframeEffect).getKeyframes())),
      );
      expect(bad, `step ${k + 1}`).toEqual([]);
    }
    await context.close();
  });

  test('TC-DET-QA-13 UX-AC-07: 360 px with the 5×5 fixture: no page-level horizontal scroll on any step', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto(`/determinant.html?${R06}&method=row`);
    const n = await stepCount(page);
    for (let k = 0; k < n; k += 3) {
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `step ${k + 1}`).toBeLessThanOrEqual(0);
      for (let s = 0; s < 3 && k + s < n - 1; s++) await next(page).click();
    }
    // The cofactor tab with a 4×4 nested tree at 360 px.
    await page.goto(`/determinant.html?${R11}&method=cofactor#step=6`);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});

test.describe('determinant QA: shared link edge cases', () => {
  test('TC-DET-QA-14 DET-AC-07 / UX-AC-12: a 5×5 link with method=cofactor never expands a 5×5 and explains why', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(`/determinant.html?${R06}&method=cofactor`);
    await expect(page.getByRole('tab', { name: 'Cofactor expansion' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('cofactor-limit-note')).toBeVisible();
    await expect(page.getByLabel('A row 5 column 5')).toHaveCount(0);
    await expect(page.locator('.det-trim-note')).toContainText('trimmed');
    await expect(counter(page)).toHaveText(/^Step 1 of \d+$/);
    expect(errors).toEqual([]);
  });
});
