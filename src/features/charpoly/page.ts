/** Entry point for /charpoly.html (ARCHITECTURE §9 WP-3). */
import '../../styles/main.css';
import './charpoly.css';
import { h } from '../../ui/dom';
import { mountFeaturePage } from '../../ui/feature-page';
import { encodeMatrix, featureLink } from '../../ui/url-state';
import { charPolySteps } from './algorithm';
import { PRESETS, randomCharpolyMatrix } from './presets';
import { renderers } from './renderers';

/** PRD F3 step 7 / CP-AC-08: the Jordan page supports matrices up to 4×4. */
const JORDAN_MAX = 4;

mountFeaturePage({
  id: 'charpoly',
  intro: 'Build det(A − λI), expand it into a polynomial term by term, check it against the trace and determinant, and factor it to find the eigenvalues.',
  inputs: [{ key: 'A', options: { rows: 3, cols: 3, square: true, minRows: 1, maxRows: 5, minCols: 1, maxCols: 5, random: (r, c) => randomCharpolyMatrix(r, c) } }],
  presets: PRESETS,
  compute: ({ matrices }) => charPolySteps(matrices['A']!),
  customRenderers: renderers,
  setup: (page) => {
    // TODO(foundation): promote. Wide formulas (5×5 polynomials) make the explanation's
    // math box scroll horizontally; a scrollable region must be keyboard-focusable
    // (axe scrollable-region-focusable, WCAG 2.1.1). Belongs in ui/step-viewer.
    // The same applies to the stage (wide A − λI next to the poly-table at 360 px).
    for (const [selector, label] of [
      ['#viewer .explain-panel__math', 'Formula'],
      ['#viewer .stage', 'Stage'],
      ['#viewer .explain-panel__sofar', 'So far'],
    ] as const) {
      const el = document.querySelector<HTMLElement>(selector);
      if (!el) continue;
      el.tabIndex = 0;
      el.setAttribute('role', 'region');
      el.setAttribute('aria-label', label);
    }
    const cta = h('div', { class: 'charpoly-cta' });
    page.onComputed.push((result) => {
      const raw = page.inputs['A']!.getRaw();
      const n = raw.length;
      if (!result.ok || n > JORDAN_MAX) {
        cta.replaceChildren();
        cta.remove();
        return;
      }
      const link = h(
        'a',
        { class: 'btn btn--secondary', href: featureLink('jordan.html', { A: encodeMatrix(raw) }), 'data-testid': 'continue-jordan' },
        'Continue to diagonalization →',
      );
      cta.replaceChildren(link);
      page.extrasEl.append(cta);
    });
  },
});
