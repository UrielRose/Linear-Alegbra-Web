/** Entry point for /multiply.html (PRD F2, ARCHITECTURE §9 WP-1). */
import '../../styles/main.css';
import './multiply.css';
import { mountFeaturePage, type FeaturePage } from '../../ui/feature-page';
import { h } from '../../ui/dom';
import { checkDimensions, defaultShowProducts, multiplySteps, type MulGranularity } from './algorithm';
import { PRESETS } from './presets';

let page: FeaturePage | null = null;

/** "Show each product" defaults to on for sizes up to 3×3; resizing re-applies the default. */
function applyShowProductsDefault(): void {
  if (!page) return;
  const a = page.inputs['A'];
  const b = page.inputs['B'];
  if (!a || !b) return;
  page.setOption('showProducts', String(defaultShowProducts(a.rows, a.cols, b.rows, b.cols)));
}

const sizeOptions = { minRows: 1, maxRows: 5, minCols: 1, maxCols: 5, identityButton: true, onResize: applyShowProductsDefault };

mountFeaturePage({
  id: 'multiply',
  intro: 'Each entry of AB is a row of A combined with a column of B. Watch them meet, one entry at a time.',
  inputs: [
    { key: 'A', options: { rows: 2, cols: 2, ...sizeOptions } },
    { key: 'B', options: { rows: 2, cols: 2, ...sizeOptions } },
  ],
  presets: PRESETS,
  options: [
    {
      name: 'granularity',
      label: 'Steps',
      type: 'select',
      choices: [
        { value: 'entry', label: 'One per entry' },
        { value: 'row', label: 'One per row of C' },
      ],
      default: 'entry',
    },
    {
      name: 'showProducts',
      label: 'Show each product',
      type: 'checkbox',
      default: 'true',
      hint: 'Adds one step per product before each entry (per-entry steps only). On by default up to 3×3.',
    },
  ],
  compute: ({ matrices, options }) => {
    const granularity: MulGranularity = options['granularity'] === 'row' ? 'row' : 'entry';
    return multiplySteps(matrices['A']!, matrices['B']!, { granularity, showProducts: options['showProducts'] !== 'false' });
  },
  setup: (p) => {
    page = p;
    const tryBA = h('button', { class: 'btn btn--secondary btn--block mul-try-ba', type: 'button', 'data-testid': 'try-ba' }, 'Try B·A instead');
    tryBA.addEventListener('click', () => {
      const a = p.inputs['A']!.getRaw();
      const b = p.inputs['B']!.getRaw();
      p.inputs['A']!.setValues(b);
      p.inputs['B']!.setValues(a);
      applyShowProductsDefault();
      p.visualize();
    });
    p.onComputed.push(() => {
      const a = p.inputs['A']!.read();
      const b = p.inputs['B']!.read();
      const dims = a.ok && b.ok ? checkDimensions(a.matrix, b.matrix) : null;
      const show = dims !== null && !dims.ok && dims.reverseDefined;
      if (show) {
        if (!tryBA.isConnected) p.extrasEl.prepend(tryBA);
      } else tryBA.remove();
    });
  },
});
