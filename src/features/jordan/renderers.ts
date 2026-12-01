/**
 * Custom stage visuals for the Jordan page (DESIGN §3.4). DOM allowed here.
 * Every number printed as text comes from exact data produced by algorithm.ts; floats are
 * used only for SVG drawing coordinates (ARCHITECTURE §6).
 */
import { h } from '../../ui/dom';
import { texElement } from '../../ui/katex';
import type { CustomRenderer } from '../../ui/step-viewer';
import { encodeMatrix, featureLink } from '../../ui/url-state';
import type { BlockDiagramData, BlockOutlineData, ChainDiagramData, CharpolyLinkData, EigenPlaneData } from './algorithm';

const SVG_NS = 'http://www.w3.org/2000/svg';

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

/** "Continue to the characteristic polynomial" hand-off link (carries A in the query). */
export const charpolyLink: CustomRenderer = (container, data) => {
  const d = data as CharpolyLinkData;
  const href = featureLink('charpoly.html', { A: encodeMatrix(d.matrix) });
  container.append(h('a', { class: 'jordan-charpoly-link', href, 'data-testid': 'charpoly-link' }, 'See the full derivation of p(λ) →'));
};

/** Young-diagram style picture of the Jordan blocks of one eigenvalue. */
export const blockDiagram: CustomRenderer = (container, data) => {
  const d = data as BlockDiagramData;
  const fig = h('div', {
    class: `block-diagram block-diagram--c${d.color}`,
    role: 'img',
    'aria-label': `Jordan blocks for lambda ${d.eigenvalue}: sizes ${d.sizes.join(', ')}`,
  });
  for (const size of d.sizes) {
    const row = h('div', { class: 'block-diagram__row' });
    for (let i = 0; i < size; i++) row.append(h('span', { class: 'block-diagram__cell' }));
    row.append(h('span', { class: 'block-diagram__label' }, `${size}×${size}`));
    fig.append(row);
  }
  container.append(fig);
};

/** Chain diagram: v₁ ← (A − λI) ← v₂ ← … (vectors not built yet show "?"). */
export const chainDiagram: CustomRenderer = (container, data) => {
  const d = data as ChainDiagramData;
  const list = h('ol', { class: `jordan-chain jordan-chain--c${d.color}`, 'aria-label': 'Jordan chain' });
  d.vectors.forEach((v, i) => {
    if (i > 0) {
      const arrow = h('li', { class: 'jordan-chain__arrow', 'aria-hidden': 'true' });
      arrow.append(texElement(`\\xleftarrow{${d.operator}}`));
      list.append(arrow);
    }
    const item = h('li', { class: `jordan-chain__vec${v.tex ? '' : ' jordan-chain__vec--pending'}` });
    item.append(texElement(v.label, false, 'jordan-chain__label'));
    if (v.tex) item.append(texElement(v.tex, false, 'jordan-chain__value'));
    else item.append(h('span', { class: 'jordan-chain__value jordan-chain__placeholder' }, '?'));
    list.append(item);
  });
  container.append(list);
};

/**
 * Outlines each Jordan block of the matrix `data.matrixKey` (DESIGN `.jordan-block`).
 * The outlines are positioned inside that matrix grid with the same geometry as `.band`.
 */
export const blockOutlines: CustomRenderer = (container, data) => {
  const d = data as BlockOutlineData;
  container.hidden = true;
  let cancelled = false;
  queueMicrotask(() => {
    if (cancelled) return;
    const stage = container.parentElement;
    const grid = stage?.querySelector<HTMLElement>(`[data-matrix-grid="${d.matrixKey}"]`);
    if (!grid) return;
    grid.querySelectorAll('.jordan-block').forEach((el) => el.remove());
    for (const b of d.blocks) {
      grid.append(
        h('div', {
          class: `jordan-block jordan-block--c${b.color}`,
          'aria-hidden': 'true',
          style: `--block-start:${b.start};--block-size:${b.size}`,
        }),
      );
    }
  });
  return () => {
    cancelled = true;
  };
};

function num(s: string): number {
  const [p, q] = s.split('/');
  return Number(p) / (q === undefined ? 1 : Number(q));
}

/**
 * n = 2 geometric view: eigenvector lines, and A applied as a smooth transformation
 * M(t) = (1 − t)I + tA. Eigenvectors stay on their line (stretched, not rotated); the grey
 * reference vector turns. Reduced motion shows the end state directly.
 */
export const eigenPlane: CustomRenderer = (container, data, ctx) => {
  const d = data as EigenPlaneData;
  const A = d.matrix.map((r) => r.map(num));
  const a = A[0]![0]!;
  const b = A[0]![1]!;
  const c = A[1]![0]!;
  const e = A[1]![1]!;
  const vecs = d.lines.map((l) => l.vector.map(num) as [number, number]);
  // A reference vector that is not an eigenvector (if possible).
  const isEigen = (v: [number, number]): boolean => Math.abs((a * v[0] + b * v[1]) * v[1] - (c * v[0] + e * v[1]) * v[0]) < 1e-9;
  const ref = ([[1, 0], [0, 1], [1, 1], [1, -1]] as [number, number][]).find((v) => !isEigen(v)) ?? null;
  const apply = (t: number, v: [number, number]): [number, number] => [
    (1 - t) * v[0] + t * (a * v[0] + b * v[1]),
    (1 - t) * v[1] + t * (c * v[0] + e * v[1]),
  ];
  const extent = Math.max(2, ...[...vecs, ...(ref ? [ref] : [])].flatMap((v) => [...v, ...apply(1, v)].map(Math.abs)));
  const R = Math.min(12, Math.ceil(extent) + 1);
  const size = 240;
  const s = size / (2 * R);
  const X = (x: number): number => size / 2 + x * s;
  const Y = (y: number): number => size / 2 - y * s;

  const root = svg('svg', {
    class: 'eigen-plane',
    viewBox: `0 0 ${size} ${size}`,
    role: 'img',
    'aria-label': `The plane with the eigenvector lines of A (${d.lines.map((l) => l.label).join(', ')}). Applying A stretches vectors on these lines without turning them.`,
  });
  const gridG = svg('g', { class: 'eigen-plane__grid' });
  for (let i = -R; i <= R; i++) {
    gridG.append(svg('line', { x1: X(i), y1: Y(-R), x2: X(i), y2: Y(R) }), svg('line', { x1: X(-R), y1: Y(i), x2: X(R), y2: Y(i) }));
  }
  root.append(gridG);
  root.append(
    svg('line', { class: 'eigen-plane__axis', x1: X(-R), y1: Y(0), x2: X(R), y2: Y(0) }),
    svg('line', { class: 'eigen-plane__axis', x1: X(0), y1: Y(-R), x2: X(0), y2: Y(R) }),
  );
  const tickLabel = (x: number, y: number, text: string): SVGTextElement => {
    const t = svg('text', { class: 'eigen-plane__tick', x, y });
    t.textContent = text;
    return t;
  };
  root.append(tickLabel(X(R) - 4, Y(0) + 12, String(R)), tickLabel(X(0) + 4, Y(R) + 10, String(R)));

  // Eigenvector lines (span), dashed, in the eigenvalue colour, with a text label.
  d.lines.forEach((l, i) => {
    const v = vecs[i]!;
    const len = Math.hypot(v[0], v[1]) || 1;
    const ux = (v[0] / len) * R * 1.5;
    const uy = (v[1] / len) * R * 1.5;
    root.append(svg('line', { class: `eigen-plane__line eigen-plane--c${l.color}`, x1: X(-ux), y1: Y(-uy), x2: X(ux), y2: Y(uy) }));
  });

  const arrows: { v: [number, number]; el: SVGLineElement; head: SVGCircleElement }[] = [];
  const addArrow = (v: [number, number], cls: string): void => {
    const el = svg('line', { class: `eigen-plane__vec ${cls}`, x1: X(0), y1: Y(0), x2: X(v[0]), y2: Y(v[1]) });
    const head = svg('circle', { class: `eigen-plane__tip ${cls}`, cx: X(v[0]), cy: Y(v[1]), r: 3.5 });
    root.append(el, head);
    arrows.push({ v, el, head });
  };
  d.lines.forEach((l, i) => addArrow(vecs[i]!, `eigen-plane--c${l.color}`));
  if (ref) addArrow(ref, 'eigen-plane__vec--ref');

  const draw = (t: number): void => {
    for (const ar of arrows) {
      const [x, y] = apply(t, ar.v);
      ar.el.setAttribute('x2', String(X(x)));
      ar.el.setAttribute('y2', String(Y(y)));
      ar.head.setAttribute('cx', String(X(x)));
      ar.head.setAttribute('cy', String(Y(y)));
    }
  };

  const legend = h('ul', { class: 'eigen-plane__legend' });
  for (const l of d.lines) legend.append(h('li', { class: `eigen-plane__key eigen-plane__key--c${l.color}` }, `Eigenvector line, ${l.label}`));
  if (ref) legend.append(h('li', { class: 'eigen-plane__key eigen-plane__key--ref' }, 'Other vector (turns)'));

  let frame = 0;
  const play = (): void => {
    cancelAnimationFrame(frame);
    if (ctx.reducedMotion) {
      draw(1);
      return;
    }
    const duration = 1400 / ctx.speed;
    const start = performance.now();
    const tick = (now: number): void => {
      const p = Math.min(1, (now - start) / duration);
      draw(p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2);
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    draw(0);
    frame = requestAnimationFrame(tick);
  };
  const replay = h('button', { class: 'btn btn--ghost btn--sm', type: 'button' }, 'Apply A again');
  replay.addEventListener('click', play);
  container.append(h('figure', { class: 'eigen-plane-wrap' }, root, h('figcaption', {}, legend, replay)));
  play();
  return () => cancelAnimationFrame(frame);
};

export const renderers: Record<string, CustomRenderer> = {
  'charpoly-link': charpolyLink,
  'block-diagram': blockDiagram,
  'jordan-chain': chainDiagram,
  'jordan-blocks': blockOutlines,
  'eigen-plane': eigenPlane,
};
