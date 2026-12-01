import { expect, test, type Page } from '@playwright/test';

/** System tests for the Diagonalization & Jordan form page (PRD F4, ARCHITECTURE §9 WP-4). */

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

const title = (page: Page) => page.locator('.step-viewer__title');
const counter = (page: Page) => page.locator('.step-counter');

/** Step forward with the Next button until the step title matches. */
async function goToTitle(page: Page, re: RegExp): Promise<void> {
  for (let i = 0; i < 80; i++) {
    if (re.test((await title(page).textContent()) ?? '')) return;
    await page.getByRole('button', { name: 'Next step' }).click();
  }
  throw new Error(`No step with title ${re}`);
}

async function noHorizontalScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

test.describe('jordan page', () => {
  test('UX-AC-04: every preset loads and computes without console errors', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/jordan.html');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Diagonalization & Jordan form');
    await expect(counter(page)).toHaveText(/^Step 1 of \d+$/);
    const select = page.locator('.preset-menu__select');
    const ids = await select.locator('option').evaluateAll((opts) => opts.map((o) => (o as HTMLOptionElement).value).filter(Boolean));
    expect(ids.length).toBeGreaterThanOrEqual(3);
    for (const id of ids) {
      await select.selectOption(id);
      await expect(counter(page)).toHaveText(/^Step 1 of \d+$/);
      await page.locator('body').press('End');
      await expect(page.getByRole('button', { name: 'Next step' })).toHaveAttribute('aria-disabled', 'true');
      await expect(page.locator('.stage .cell, .stage .callout, .stage-callouts .callout').first()).toBeVisible();
    }
    expect(errors).toEqual([]);
  });

  test('JF-AC-01 / JF-AC-10: diagonalizable preset ends verified with every AP = PD entry ticked', async ({ page }) => {
    await page.goto('/jordan.html');
    await goToTitle(page, /^Verdict/);
    await expect(title(page)).toHaveText('Verdict: A is diagonalizable');
    await expect(page.locator('.stage-custom--eigen-plane svg')).toBeVisible();
    await goToTitle(page, /^Check AP = PD$/);
    const ticks = page.locator('.stage .cell__tag', { hasText: '✓' });
    await expect(ticks).toHaveCount(8);
    await expect(page.locator('.callout--success')).toContainText('Verified: AP = PD');
    await page.locator('body').press('End');
    await expect(title(page)).toHaveText('Result: A = PDP⁻¹');
    await expect(page.locator('[data-matrix-key="Pinv"]')).toBeVisible();
  });

  test('JF-AC-02 / JF-AC-06: defective preset shows ranks, block diagram, chain and outlined J', async ({ page }) => {
    await page.goto('/jordan.html');
    await page.locator('.preset-menu__select').selectOption('block2plus1');
    await goToTitle(page, /^Verdict/);
    await expect(title(page)).toHaveText('Verdict: A is not diagonalizable');
    await expect(page.locator('.stage-callouts')).toContainText('g < a for λ = 2');
    await goToTitle(page, /^Rank of \(A − 2I\)²$/);
    await expect(page.locator('.stage-chips')).toContainText('r');
    await goToTitle(page, /^Jordan blocks for/);
    await expect(page.locator('.block-diagram__row')).toHaveCount(1);
    await expect(page.locator('.block-diagram__cell')).toHaveCount(2);
    await goToTitle(page, /^Top of the chain/);
    await expect(page.locator('.jordan-chain__vec')).toHaveCount(2);
    await expect(page.locator('.jordan-chain__placeholder')).toHaveCount(1);
    await goToTitle(page, /^Assemble J$/);
    await expect(page.locator('[data-matrix-grid="J"] .jordan-block')).toHaveCount(2);
    await goToTitle(page, /^Check AP = PJ$/);
    await expect(page.locator('.stage .cell__tag', { hasText: '✓' })).toHaveCount(18);
  });

  test('JF-AC-07: rotation shows the rational-only message and the ℂ note, without errors', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/jordan.html');
    await page.locator('.preset-menu__select').selectOption('rotation');
    await expect(page.locator('.input-panel')).toContainText('This matrix has non-rational eigenvalues — try a preset.');
    await goToTitle(page, /^Characteristic polynomial$/);
    await expect(page.locator('.stage-callouts')).toContainText('Step-by-step Jordan form is supported only for matrices with rational eigenvalues.');
    await page.locator('body').press('End');
    await expect(page.locator('.stage-callouts')).toContainText('A is diagonalizable over ℂ (distinct eigenvalues).');
    // Choosing a rational preset clears the note.
    await page.locator('.preset-menu__select').selectOption('diag2');
    await expect(page.locator('.input-panel')).not.toContainText('non-rational eigenvalues');
    expect(errors).toEqual([]);
  });

  test('JF-AC-08: the size control stops at 4×4 with the tooltip', async ({ page }) => {
    await page.goto('/jordan.html');
    const plus = page.getByRole('button', { name: 'Increase size' });
    for (let i = 0; i < 4; i++) if (await plus.isEnabled()) await plus.click();
    await expect(page.locator('.size-stepper__value')).toHaveText('4×4');
    await expect(plus).toBeDisabled();
    await expect(plus).toHaveAttribute('title', 'Jordan form supports up to 4×4.');
    await expect(page.locator('.matrix-input__hint')).toContainText('Jordan form supports up to 4×4.');
    // A 5×5 matrix in the URL is clamped to 4×4.
    await page.goto('/jordan.html?A=1,0,0,0,0;0,2,0,0,0;0,0,3,0,0;0,0,0,4,0;0,0,0,0,5');
    await expect(page.locator('.size-stepper__value')).toHaveText('4×4');
  });

  test('Jordan → charpoly hand-off link carries the matrix', async ({ page }) => {
    await page.goto('/jordan.html?A=3,1;-1,1');
    await goToTitle(page, /^Characteristic polynomial/);
    const link = page.getByTestId('charpoly-link');
    await expect(link).toHaveAttribute('href', 'charpoly.html?A=3%2C1%3B-1%2C1');
    await link.click();
    await expect(page).toHaveURL(/charpoly\.html\?A=3%2C1%3B-1%2C1$/);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });

  test('UX-AC-09: URL round-trip restores input and step', async ({ page }) => {
    await page.goto('/jordan.html');
    await page.locator('.preset-menu__select').selectOption('block3');
    for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Next step' }).click();
    await expect(counter(page)).toHaveText(/^Step 4 of/);
    const url = page.url();
    expect(url).toContain('A=0%2C1%2C0%3B-1%2C1%2C1%3B-1%2C0%2C2');
    const stepTitle = await title(page).textContent();
    await page.goto(url);
    await expect(counter(page)).toHaveText(/^Step 4 of/);
    await expect(title(page)).toHaveText(stepTitle!);
    await expect(page.getByLabel('A row 2 column 1')).toHaveValue('-1');
  });

  test('Random fills a Jordan-friendly integer matrix that visualizes without errors', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/jordan.html');
    for (let i = 0; i < 3; i++) {
      await page.getByRole('button', { name: 'Fill A with random values' }).click();
      await page.getByTestId('visualize').click();
      await expect(counter(page)).toHaveText(/^Step 1 of \d+$/);
      await expect(page.locator('.input-panel')).not.toContainText('non-rational eigenvalues');
    }
    expect(errors).toEqual([]);
  });

  test('UX-AC-07: no page-level horizontal scroll at 360 px with the largest input', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/jordan.html');
    await page.locator('.preset-menu__select').selectOption('two-blocks');
    await noHorizontalScroll(page);
    for (const re of [/^Form A/, /^Eigenvectors for/, /^Check AP = PJ$/, /^P⁻¹ and/]) {
      await goToTitle(page, re);
      await noHorizontalScroll(page);
    }
    await page.locator('body').press('End');
    await noHorizontalScroll(page);
  });

  test('UX-AC-06: reduced motion shows the eigen-plane end state without animation', async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await context.newPage();
    await page.goto('/jordan.html');
    await goToTitle(page, /^Verdict/);
    const transforms = await page.evaluate(
      () =>
        document.getAnimations().filter((a) => {
          const kf = (a.effect as KeyframeEffect | null)?.getKeyframes() ?? [];
          return kf.some((k) => k['transform'] && k['transform'] !== 'none');
        }).length,
    );
    expect(transforms).toBe(0);
    await expect(page.locator('.eigen-plane__vec').first()).toBeVisible();
    await context.close();
  });
});
