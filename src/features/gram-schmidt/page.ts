/** Entry point for /gram-schmidt.html (WP-5, PRD F5, DESIGN §3.5). */
import '../../styles/main.css';
import './gram-schmidt.css';
import { mountFeaturePage, type FeaturePage } from '../../ui/feature-page';
import { gramSchmidtSteps, vectorsFromMatrix } from './algorithm';
import { PRESETS, randomIndependent } from './presets';
import { renderers } from './renderers';

const LABELS = {
  cols: { rows: 'Dimension n', cols: 'Number of vectors k' },
  rows: { rows: 'Number of vectors k', cols: 'Dimension n' },
} as const;

/** Keep the size-stepper labels in sync with the "vectors as rows" option. */
function relabel(page: FeaturePage): void {
  const input = page.inputs['A'];
  if (!input) return;
  const labels = page.options['rows'] === 'true' ? LABELS.rows : LABELS.cols;
  const groups = input.el.querySelectorAll<HTMLElement>('.size-stepper');
  [labels.rows, labels.cols].forEach((text, i) => {
    const g = groups[i];
    if (!g) return;
    g.setAttribute('aria-label', text);
    const span = g.querySelector('.size-stepper__label');
    if (span) span.textContent = text;
    const [minus, plus] = g.querySelectorAll('button');
    minus?.setAttribute('aria-label', `Decrease ${text.toLowerCase()}`);
    plus?.setAttribute('aria-label', `Increase ${text.toLowerCase()}`);
  });
}

mountFeaturePage({
  id: 'gram-schmidt',
  intro: 'Turn a set of vectors into an orthonormal basis of their span, one projection at a time, with exact square roots.',
  inputs: [
    {
      key: 'A',
      options: {
        name: 'V',
        rows: 3,
        cols: 3,
        minRows: 1,
        maxRows: 5,
        minCols: 1,
        maxCols: 5,
        rowsLabel: LABELS.cols.rows,
        colsLabel: LABELS.cols.cols,
        identityButton: false,
        random: randomIndependent,
      },
    },
  ],
  presets: PRESETS,
  options: [
    {
      name: 'rows',
      label: 'Vectors as rows',
      type: 'checkbox',
      default: 'false',
      hint: 'Off: each column is a vector v₁ … v_k. On: each row is a vector. Toggling keeps the same vectors.',
    },
  ],
  compute: ({ matrices, options }) => gramSchmidtSteps(vectorsFromMatrix(matrices['A']!, options['rows'] === 'true')),
  customRenderers: renderers,
  setup: (page) => {
    const input = page.inputs['A']!;
    const checkbox = input.el.closest('.input-panel')?.querySelector<HTMLInputElement>('.input-options input[type="checkbox"]');
    // GS-AC-09: switching the layout transposes the grid, so the vectors (and the result) stay the same.
    checkbox?.addEventListener('change', () => {
      const raw = input.getRaw();
      const t = (raw[0] ?? []).map((_, j) => raw.map((r) => r[j] ?? '0'));
      input.setValues(t);
      relabel(page);
    });
    page.onComputed.push(() => relabel(page));
    // Long formulas (several projections, 5D vectors) scroll horizontally inside the formula box on
    // phones; a scrollable region must be keyboard-focusable (axe scrollable-region-focusable).
    // TODO(foundation): promote — the Step Viewer should set this on .explain-panel__math itself.
    page.viewer.root.querySelector<HTMLElement>('.explain-panel__math')?.setAttribute('tabindex', '0');
  },
});
