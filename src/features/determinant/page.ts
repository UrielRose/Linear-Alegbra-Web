/** Entry point for /determinant.html (WP-2, PRD F1, DESIGN §3.2). */
import '../../styles/main.css';
import './determinant.css';
import { h } from '../../ui/dom';
import { mountFeaturePage, type FeaturePage } from '../../ui/feature-page';
import { calloutElement } from '../../ui/step-viewer';
import { COFACTOR_LIMIT_MESSAGE, MAX_COFACTOR_SIZE, MAX_SIZE, determinantSteps, parseLineOption, type DetMethod } from './algorithm';
import { PRESETS } from './presets';

const LINE_CHOICES = [
  { value: 'auto', label: 'Auto: row/column with most zeros' },
  ...[1, 2, 3, 4].map((k) => ({ value: `r${k}`, label: `Row ${k}` })),
  ...[1, 2, 3, 4].map((k) => ({ value: `c${k}`, label: `Column ${k}` })),
];

/** Cofactor expansion is limited to 4×4 (DET-AC-07): shrink the size limit and explain why. */
function setupMethodLimits(page: FeaturePage): void {
  const input = page.inputs['A']!;
  const note = h('p', { class: 'input-panel__note det-cofactor-note', 'data-testid': 'cofactor-limit-note' }, COFACTOR_LIMIT_MESSAGE);
  const trimmed = h('div', { class: 'det-trim-note' });
  page.extrasEl.append(note, trimmed);
  const optionsBox = page.extrasEl.closest('.input-panel')?.querySelector<HTMLElement>('.input-options') ?? null;

  const apply = (method: DetMethod): void => {
    const cofactor = method === 'cofactor';
    const before = input.getRaw().length;
    input.setLimits({ maxRows: cofactor ? MAX_COFACTOR_SIZE : MAX_SIZE, maxCols: cofactor ? MAX_COFACTOR_SIZE : MAX_SIZE });
    note.hidden = !cofactor;
    if (optionsBox) optionsBox.hidden = !cofactor;
    trimmed.replaceChildren(
      ...(cofactor && before > MAX_COFACTOR_SIZE ? [calloutElement('info', `Your ${before}×${before} matrix was trimmed to its top-left 4×4 block for cofactor expansion.`)] : []),
    );
  };

  const setOption = page.setOption.bind(page);
  page.setOption = (name, value) => {
    setOption(name, value);
    if (name === 'method') apply(value === 'cofactor' ? 'cofactor' : 'row');
  };
  apply(page.options['method'] === 'cofactor' ? 'cofactor' : 'row');
}

mountFeaturePage({
  id: 'determinant',
  intro: 'Reduce to triangular form or expand by cofactors, and watch how each step affects the determinant.',
  tabs: {
    name: 'method',
    label: 'Method',
    default: 'row',
    items: [
      { value: 'row', label: 'Row reduction' },
      { value: 'cofactor', label: 'Cofactor expansion' },
    ],
  },
  inputs: [{ key: 'A', options: { rows: 3, cols: 3, square: true, minRows: 1, maxRows: MAX_SIZE, minCols: 1, maxCols: MAX_SIZE } }],
  presets: PRESETS,
  options: [
    {
      name: 'line',
      label: 'Expand along',
      type: 'select',
      choices: LINE_CHOICES,
      default: 'auto',
      hint: 'Cofactor expansion only. Any row or column gives the same determinant; zeros save work.',
    },
  ],
  compute: ({ matrices, options }) =>
    determinantSteps(matrices['A']!, {
      method: options['method'] === 'cofactor' ? 'cofactor' : 'row',
      line: parseLineOption(options['line'] ?? 'auto'),
    }),
  setup: setupMethodLimits,
});
