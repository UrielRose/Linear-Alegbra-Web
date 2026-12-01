import { expect, test, type Page } from '@playwright/test';

/** System tests for /gram-schmidt.html (WP-5, PRD F5, DESIGN §3.5). */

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
/** Stage + explanation text (the speed control's "0.5×" label is not math). */
const stageText = async (page: Page): Promise<string> => `${await page.locator('.stage').innerText()}\n${await page.locator('.explain-panel').innerText()}`;

async function goToTitle(page: Page, title: string): Promise<void> {
  await page.locator('body').press('Home');
  for (let i = 0; i < 40; i++) {
    if ((await page.locator('.step-viewer__title').innerText()) === title) return;
    await page.getByRole('button', { name: 'Next step' }).click();
  }
  throw new Error(`step "${title}" not found`);
}

test.describe('Gram–Schmidt page', () => {
  test('loads the 3D basis preset by default with no console errors', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/gram-schmidt.html');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Orthonormal basis');
    await expect(counter(page)).toHaveText('Step 1 of 14');
    await expect(page.locator('.step-viewer__title')).toHaveText('Input vectors');
    await expect(page.locator('.size-stepper__label').first()).toHaveText('Dimension n');
    await expect(page.locator('.size-stepper__label').nth(1)).toHaveText('Number of vectors k');
    expect(errors).toEqual([]);
  });

  test('UX-AC-04: every preset loads and computes without errors or decimals (UX-AC-10)', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/gram-schmidt.html');
    const ids = await presetSelect(page).locator('option').evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value).filter(Boolean));
    expect(ids.length).toBeGreaterThanOrEqual(3);
    for (const id of ids) {
      await presetSelect(page).selectOption(id);
      await expect(counter(page)).toHaveText(/^Step 1 of \d+$/);
      await page.locator('body').press('End');
      await expect(page.getByRole('button', { name: 'Next step' })).toHaveAttribute('aria-disabled', 'true');
      const text = await stageText(page);
      expect(text, id).not.toMatch(/\d\.\d/);
    }
    expect(errors).toEqual([]);
  });

  test('GS-AC-03 / GS-AC-06: projection shows both dot products; norms are simplified surds', async ({ page }) => {
    await page.goto('/gram-schmidt.html');
    await goToTitle(page, 'Project v₃ onto u₂');
    const math = page.locator('.explain-panel__math');
    await expect(math).toContainText('v3⋅u2');
    await expect(page.locator('.stage-chips')).toContainText('c=31');
    await goToTitle(page, 'Normalize u₂');
    await expect(page.locator('[data-matrix-key="e2"] .cell').first()).toHaveText(/√6\/6/);
  });

  test('GS-AC-04: a dependent vector is labelled and skipped', async ({ page }) => {
    await page.goto('/gram-schmidt.html');
    await presetSelect(page).selectOption('dependent');
    await goToTitle(page, 'v₃: linearly dependent, skipped');
    await expect(page.locator('.stage-callouts')).toContainText('linearly dependent');
    await page.locator('body').press('End');
    await expect(page.locator('.stage-callouts')).toContainText('Discarded input vector: v₃');
    await expect(page.locator('.stage [data-matrix-key^="e"]')).toHaveCount(2);
  });

  test('GS-AC-05: all-zero input shows the empty-basis message', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/gram-schmidt.html');
    await presetSelect(page).selectOption('zero');
    await page.locator('body').press('End');
    await expect(page.locator('.step-viewer__title')).toHaveText('Empty basis');
    await expect(page.locator('.stage-callouts')).toContainText('The span is the zero space; its orthonormal basis is empty.');
    await expect(page.locator('.input-panel__error')).toBeEmpty();
    expect(errors).toEqual([]);
  });

  test('GS-AC-07: the verification step shows QᵀQ = I with ticked zeros', async ({ page }) => {
    await page.goto('/gram-schmidt.html');
    await goToTitle(page, 'Check: QᵀQ = I');
    await expect(page.locator('[data-matrix-key="G"] .cell')).toHaveCount(9);
    await expect(page.locator('[data-matrix-key="G"] .cell__tag')).toHaveCount(6);
    await expect(page.locator('.explain-panel__math')).toContainText('I3');
  });

  test('GS-AC-08: 3D diagram renders, animates the projection and rotates with the keyboard', async ({ page }) => {
    await page.goto('/gram-schmidt.html');
    const diagram = page.locator('.vec-diagram');
    await expect(diagram).toHaveClass(/vec-diagram--3d/);
    await expect(diagram.locator('[data-arrow="v1"]')).toBeVisible();
    // Step 3 = first projection: animation runs then completes
    await page.getByRole('button', { name: 'Next step' }).click();
    await page.getByRole('button', { name: 'Next step' }).click();
    await expect(page.locator('.step-viewer__title')).toHaveText('Project v₂ onto u₁');
    await expect(diagram).toHaveAttribute('data-anim', 'project');
    await expect(diagram).toHaveAttribute('data-anim-state', 'done');
    await expect(diagram.locator('[data-arrow="p1"]')).toHaveCount(1);
    await expect(diagram.locator('.vec-diagram__drop')).toHaveCount(1);
    // Subtraction + normalization animations exist further on
    await page.getByRole('button', { name: 'Next step' }).click();
    await expect(diagram).toHaveAttribute('data-anim', 'subtract');
    await goToTitle(page, 'Normalize u₁');
    await expect(diagram).toHaveAttribute('data-anim', 'normalize');
    await expect(diagram.locator('.vec-diagram__unit')).toHaveCount(3);

    // keyboard rotation changes the drawing and does not change the step
    const canvas = page.getByRole('img', { name: /3D vector diagram, use arrow keys to rotate/ });
    await expect(diagram).toHaveAttribute('data-anim-state', 'done');
    const before = await canvas.innerHTML();
    const step = await counter(page).innerText();
    await canvas.focus();
    await canvas.press('ArrowRight');
    await canvas.press('ArrowUp');
    await expect(counter(page)).toHaveText(step);
    expect(await canvas.innerHTML()).not.toBe(before);
    await page.getByRole('button', { name: 'Reset view' }).click();
    expect(await canvas.innerHTML()).toBe(before);
  });

  test('GS-AC-08: the projection arrow grows over time on a forward transition', async ({ page }) => {
    await page.goto('/gram-schmidt.html');
    await page.locator('.step-controls').getByRole('radio', { name: '0.5×' }).click();
    await page.getByRole('button', { name: 'Next step' }).click();
    await page.getByRole('button', { name: 'Next step' }).click();
    const diagram = page.locator('.vec-diagram');
    await expect(diagram).toHaveAttribute('data-anim-state', 'running');
    await expect(diagram).toHaveAttribute('data-anim-state', 'done');
  });

  test('GS-AC-08: 2D preset shows a 2D diagram; 4D uses the component view', async ({ page }) => {
    await page.goto('/gram-schmidt.html');
    await presetSelect(page).selectOption('2d');
    await expect(page.locator('.vec-diagram')).toHaveClass(/vec-diagram--2d/);
    await expect(page.getByRole('button', { name: 'Reset view' })).toHaveCount(0);
    await presetSelect(page).selectOption('4d');
    await expect(page.locator('.vec-diagram')).toHaveCount(0);
    await page.getByRole('button', { name: 'Next step' }).click();
    await expect(page.locator('.gs-component__note')).toContainText('Diagram available for 2D and 3D');
    await goToTitle(page, 'Orthogonal basis');
    await expect(page.locator('.gs-dots__cell--zero')).toHaveCount(3);
  });

  test('GS-AC-08 / UX-AC-06: reduced motion draws the final diagram state immediately', async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await context.newPage();
    await page.goto('/gram-schmidt.html');
    await page.getByRole('button', { name: 'Next step' }).click();
    await page.getByRole('button', { name: 'Next step' }).click();
    await expect(page.locator('.vec-diagram')).toHaveAttribute('data-anim-state', 'done');
    await context.close();
  });

  test('GS-AC-09: the rows toggle transposes the grid and gives the same result', async ({ page }) => {
    await page.goto('/gram-schmidt.html');
    await presetSelect(page).selectOption('wide'); // 2×3: three vectors in Q²
    await page.locator('body').press('End');
    const resultCols = await page.locator('.stage').innerText();
    await page.getByLabel('Vectors as rows').check();
    await expect(page.locator('.size-stepper__label').first()).toHaveText('Number of vectors k');
    await expect(page.getByLabel('V row 3 column 1')).toHaveValue('-1');
    await page.getByTestId('visualize').click();
    await page.locator('body').press('End');
    await expect.poll(() => page.locator('.stage').innerText()).toBe(resultCols);
    expect(page.url()).toContain('rows=true');
  });

  test('UX-AC-09: reload restores input, option and step', async ({ page }) => {
    await page.goto('/gram-schmidt.html');
    await presetSelect(page).selectOption('2d');
    await page.getByRole('button', { name: 'Next step' }).click();
    await page.getByRole('button', { name: 'Next step' }).click();
    const url = page.url();
    expect(url).toMatch(/#step=3$/);
    await page.goto(url);
    await expect(counter(page)).toHaveText(/^Step 3 of/);
    await expect(page.getByLabel('V row 1 column 1')).toHaveValue('3');
    await expect(page.locator('.vec-diagram')).toHaveClass(/vec-diagram--2d/);
  });

  test('UX-AC-07: no page-level horizontal scroll at 360 px with 5 vectors in 5D', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/gram-schmidt.html');
    await presetSelect(page).selectOption('5d');
    for (const key of ['Home', 'End']) {
      await page.locator('body').press(key);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    }
    await presetSelect(page).selectOption('3d');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
  });
});
