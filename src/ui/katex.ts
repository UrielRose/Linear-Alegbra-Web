/**
 * KaTeX rendering wrapper (bundled via npm, no CDN). Options per DESIGN §4.1:
 * throwOnError false, htmlAndMathml output, `trust` limited to \htmlClass.
 */
import katex from 'katex';
import 'katex/dist/katex.min.css';

const OPTIONS = {
  throwOnError: false,
  output: 'htmlAndMathml' as const,
  trust: (ctx: { command: string }) => ctx.command === '\\htmlClass',
  strict: 'ignore' as const,
};

export function renderTex(el: HTMLElement, tex: string, displayMode = false): void {
  katex.render(tex, el, { ...OPTIONS, displayMode });
}

export function texToHtml(tex: string, displayMode = false): string {
  return katex.renderToString(tex, { ...OPTIONS, displayMode });
}

/** Create a span (or div in display mode) containing rendered TeX. */
export function texElement(tex: string, displayMode = false, className = ''): HTMLElement {
  const el = document.createElement(displayMode ? 'div' : 'span');
  if (className) el.className = className;
  renderTex(el, tex, displayMode);
  return el;
}
