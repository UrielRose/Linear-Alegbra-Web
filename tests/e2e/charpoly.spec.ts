import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

/**
 * System tests for the characteristic-polynomial page (WP-3, PRD F3).
 */
const PRESET_IDS = [
  'integer-roots-3',
  'distinct-2',
  'triangular-3',
  'repeated-3',
  'rotation',
  'golden',
  'cubic-irreducible',
  'triangular-4',
  'fractions-3',
  'five',
  'zero-3',
  'one',
];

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

/** Press Next until the step title matches (at most `max` times). */
async function advanceTo(page: Page, re: RegExp, max = 80): Promise<void> {
  for (let i = 0; i < max; i++) {
    if (re.test((await title(page).textContent()) ?? '')) return;
    await page.getByRole('button', { name: 'Next step' }).click();
  }
  throw new Error(`step ${re} not reached`);
}

test.describe('characteristic polynomial page', () => {
  test('loads the first preset with no console errors', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/charpoly.html');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Characteristic polynomial');
    await expect(counter(page)).toHaveText(/^Step 1 of \d+$/);
    await expect(title(page)).toHaveText('Start with A');
    expect(errors).toEqual([]);
  });

  test('UX-AC-04: every preset loads and computes without errors', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/charpoly.html');
    for (const id of PRESET_IDS) {
      await page.locator('.preset-menu__select').selectOption(id);
      await expect(counter(page)).toHaveText(/^Step 1 of \d+$/);
      await page.locator('body').press('End');
      await expect(title(page)).toHaveText('Characteristic polynomial and eigenvalues');
      await expect(page.locator('.explain-panel__math .katex')).toHaveCount(1);
      // UX-AC-10: no decimals in the rendered explanation / stage text.
      const text = (await page.locator('#viewer .stage, #viewer .explain-panel').allInnerTexts()).join(' ').replace(/\s+/g, ' ');
      expect(text).not.toMatch(/\d\.\d/);
    }
    expect(errors).toEqual([]);
  });

  test('CP-AC-02: forming A − λI changes only the diagonal cells', async ({ page }) => {
    await page.goto('/charpoly.html?A=2,1;1,2');
    await expect(title(page)).toHaveText('Start with A');
    const before = await page.locator('.stage .matrix').first().locator('.cell').allInnerTexts();
    await advanceTo(page, /^Form A − λI$/);
    const after = await page.locator('.stage .matrix').first().locator('.cell').allInnerTexts();
    expect(after).toHaveLength(4);
    expect(after[1]).toBe(before[1]);
    expect(after[2]).toBe(before[2]);
    expect(after[0]).toContain('λ');
    expect(after[3]).toContain('λ');
  });

  test('poly-table collects like terms by degree', async ({ page }) => {
    await page.goto('/charpoly.html?A=2,1;1,2');
    await advanceTo(page, /^Multiply out term 1/);
    const table = page.locator('table.poly-table');
    await expect(table).toBeVisible();
    await expect(table.locator('thead th')).toHaveCount(4); // corner + λ², λ, 1
    await expect(table.locator('tr[aria-current="true"]')).toHaveCount(1);
    await advanceTo(page, /^Collect like terms$/);
    await expect(table.locator('tfoot .poly-table__sum')).toBeVisible();
    await expect(page.locator('.explain-panel__sofar')).toContainText('p');
  });

  test('CP-AC-03: sanity-check chips are shown with ticks', async ({ page }) => {
    await page.goto('/charpoly.html?A=1,2,0;2,1,0;0,0,2');
    await advanceTo(page, /^Sanity checks/);
    const chips = page.locator('.stage-chips .chip');
    await expect(chips).toHaveCount(3);
    await expect(page.locator('.stage-chips')).toContainText('Trace');
    await expect(page.locator('.stage-chips')).toContainText('Determinant');
    await expect(page.locator('.stage-chips')).toContainText('✓');
  });

  test('CP-AC-05: rotation shows ±i exactly', async ({ page }) => {
    await page.goto('/charpoly.html?A=0,-1;1,0');
    await page.locator('body').press('End');
    await expect(page.locator('.explain-panel__sofar')).toContainText('±');
    await expect(page.locator('.explain-panel__sofar')).toContainText('i');
  });

  test('CP-AC-06: degree-3 irreducible factor shows the note without errors', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto('/charpoly.html?A=0,0,2;1,0,0;0,1,0');
    await advanceTo(page, /^No rational roots left$/);
    await expect(page.locator('.stage-callouts')).toContainText('roots not computed exactly');
    expect(errors).toEqual([]);
  });

  test('CP-AC-08: "Continue to diagonalization" opens Jordan with the same matrix (n ≤ 4)', async ({ page }) => {
    await page.goto('/charpoly.html?A=2,1;1,2');
    const cta = page.getByTestId('continue-jordan');
    await expect(cta).toHaveText('Continue to diagonalization →');
    await expect(cta).toHaveAttribute('href', 'jordan.html?A=2%2C1%3B1%2C2');
    await cta.click();
    await expect(page).toHaveURL(/jordan\.html\?A=2%2C1%3B1%2C2$/);
  });

  test('CP-AC-08: no diagonalization link for 5×5', async ({ page }) => {
    await page.goto('/charpoly.html');
    await expect(page.getByTestId('continue-jordan')).toHaveCount(1);
    await page.locator('.preset-menu__select').selectOption('five');
    await expect(counter(page)).toHaveText(/^Step 1 of/);
    await expect(page.getByTestId('continue-jordan')).toHaveCount(0);
  });

  test('UX-AC-09: URL round-trip restores matrix and step', async ({ page }) => {
    await page.goto('/charpoly.html');
    await page.locator('.preset-menu__select').selectOption('repeated-3');
    await page.getByRole('button', { name: 'Next step' }).click();
    await page.getByRole('button', { name: 'Next step' }).click();
    const url = page.url();
    expect(url).toContain('A=3%2C1%2C1');
    expect(url).toContain('#step=3');
    await page.goto(url);
    await expect(counter(page)).toHaveText(/^Step 3 of/);
    await expect(page.getByLabel('A row 3 column 3')).toHaveValue('3');
  });

  test('UX-AC-07: no page-level horizontal scroll at 360px with a 5×5 input', async ({ page }) => {
    test.slow(); // walks ~100 steps of a 5×5 expansion
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/charpoly.html?A=1,2,0,1,3;2,-1,1,0,1;0,1,2,1,0;1,0,1,3,2;3,1,0,2,-2');
    await expect(counter(page)).toHaveText(/^Step 1 of/);
    for (const re of [/^Form A − λI$/, /^Multiply out term 1/, /^Collect like terms$/, /^Characteristic polynomial and eigenvalues$/]) {
      if (re.source.includes('eigenvalues')) await page.locator('body').press('End');
      else await advanceTo(page, re, 140);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    }
  });
});

test.describe('characteristic polynomial page: accessibility of later steps', () => {
  for (const scheme of ['light', 'dark'] as const) {
    test(`UX-AC-08: axe on poly-table, checks, synthetic division and result steps (${scheme})`, async ({ page }) => {
      test.slow(); // walks every step and runs five axe scans
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
      await page.goto('/charpoly.html?A=3,1,1;1,3,1;1,1,3');
      await expect(counter(page)).toHaveText(/^Step 1 of/);
      const scan = async (): Promise<string[]> => {
        const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
        return results.violations
          .filter((v) => v.impact === 'serious' || v.impact === 'critical')
          .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(', ')}`);
      };
      for (const re of [/^Multiply out term 1/, /^Collect like terms$/, /^Sanity checks/, /^Root λ = 2/, /^Characteristic polynomial and eigenvalues$/]) {
        await advanceTo(page, re);
        expect(await scan()).toEqual([]);
      }
    });
  }
});
