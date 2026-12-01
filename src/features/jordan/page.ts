/** Entry point for /jordan.html: Diagonalization & Jordan form (PRD F4, ARCHITECTURE §9 WP-4). */
import '../../styles/main.css';
import './jordan.css';
import { ENTRY_HINT } from '../../core/rational';
import { mountFeaturePage } from '../../ui/feature-page';
import { calloutElement } from '../../ui/step-viewer';
import { jordanDecomposition, jordanSteps, MAX_SIZE, randomJordanFriendly, SIZE_LIMIT_MESSAGE } from './algorithm';
import { PRESETS } from './presets';
import { renderers } from './renderers';

mountFeaturePage({
  id: 'jordan',
  intro: 'Find the eigenvalues and eigenvectors, decide whether A is diagonalizable, and build A = PJP⁻¹ step by step.',
  inputs: [
    {
      key: 'A',
      options: {
        rows: 2,
        cols: 2,
        square: true,
        minRows: 1,
        maxRows: MAX_SIZE,
        minCols: 1,
        maxCols: MAX_SIZE,
        random: (rows) => randomJordanFriendly(rows),
        hint: `${ENTRY_HINT} ${SIZE_LIMIT_MESSAGE}`,
      },
    },
  ],
  presets: PRESETS,
  scopeNote: 'Exact for matrices with rational eigenvalues; presets cover diagonalizable, defective (Jordan) and repeated-eigenvalue cases.',
  compute: ({ matrices }) => jordanSteps(matrices['A']!),
  customRenderers: renderers,
  setup: (page) => {
    const input = page.inputs['A']!;
    // JF-AC-08: the size control stops at 4×4, with the explanatory tooltip.
    const stepper = input.el.querySelector<HTMLElement>('.size-stepper');
    stepper?.setAttribute('title', SIZE_LIMIT_MESSAGE);
    stepper?.querySelector<HTMLButtonElement>('button[aria-label^="Increase"]')?.setAttribute('title', SIZE_LIMIT_MESSAGE);

    // Inline info (not an error) when the eigenvalues are not rational (DESIGN §3.4).
    const note = document.createElement('div');
    note.className = 'jordan-scope-note';
    page.extrasEl.append(note);
    page.onComputed.push((result) => {
      note.replaceChildren();
      if (!result.ok) return;
      const r = input.read();
      if (r.ok && jordanDecomposition(r.matrix).kind === 'non-rational') {
        note.append(calloutElement('info', 'This matrix has non-rational eigenvalues — try a preset.'));
      }
    });
  },
});
