/**
 * Pure-ish rendering of one Step's stage (matrices, operators, annotations).
 * Produces fresh DOM every time; the animator diffs old/new DOM by data-* keys.
 */
import { h } from '../dom';
import { renderTex, texElement } from '../katex';
import { ROLE_LABELS, ROLE_PRECEDENCE, isOperator, type Annotation, type CellView, type MatrixView, type Role, type Step } from '../../steps/types';

/** Primary role = the highest-precedence role, which decides the fill. */
export function primaryRole(roles: readonly Role[]): Role | null {
  for (const r of ROLE_PRECEDENCE) if (roles.includes(r)) return r;
  return null;
}

export function cellAriaLabel(cell: CellView, i: number, j: number): string {
  const roleWords = cell.roles.map((r) => ROLE_LABELS[r]).join(', ');
  const value = cell.speech ?? cell.value.replace(/−/g, 'minus ');
  return `row ${i + 1} column ${j + 1}, ${value}${roleWords ? `, ${roleWords}` : ''}`;
}

export function renderCell(cell: CellView, i: number, j: number, signPattern: boolean): HTMLElement {
  const el = h('div', {
    class: ['cell', ...cell.roles.map((r) => `cell--${r}`)].join(' '),
    role: 'cell',
    'data-cell-key': cell.key,
    'data-primary-role': primaryRole(cell.roles) ?? undefined,
    'aria-label': cellAriaLabel(cell, i, j),
  });
  el.append(h('span', { class: 'cell__value', 'aria-hidden': 'true' }, cell.value));
  if (cell.badge !== undefined) el.append(h('span', { class: 'cell__badge', 'aria-hidden': 'true' }, String(cell.badge)));
  if (cell.tag) el.append(h('span', { class: 'cell__tag', 'aria-hidden': 'true' }, cell.tag));
  if (signPattern) el.append(h('span', { class: 'cell__sign', 'aria-hidden': 'true' }, (i + j) % 2 === 0 ? '+' : '−'));
  return el;
}

export function renderMatrix(view: MatrixView, annotations: readonly Annotation[]): HTMLElement {
  const nRows = view.cells.length;
  const nCols = view.cells[0]?.length ?? 0;
  const signPattern = annotations.some((a) => a.kind === 'sign-pattern' && a.matrixKey === view.key);
  const classes = ['matrix'];
  if (view.decoration === 'det-bars') classes.push('matrix--det');
  if (view.decoration === 'none') classes.push('matrix--bare');
  if (view.size === 'compact') classes.push('matrix--compact');
  if (view.size === 'wide') classes.push('matrix--wide');
  if (signPattern) classes.push('matrix--signs');
  const grid = h('div', {
    class: classes.join(' '),
    role: 'table',
    'aria-label': `${view.ariaName ?? `Matrix ${view.key}`}, ${nRows} by ${nCols}`,
    style: `--rows:${nRows};--cols:${nCols}`,
    'data-matrix-grid': view.key,
  });
  view.cells.forEach((row, i) => {
    const rowEl = h('div', { class: 'matrix__row', role: 'row' });
    row.forEach((c, j) => {
      const cell = renderCell(c, i, j, signPattern);
      if (view.augmentAfter !== undefined && j === view.augmentAfter) cell.classList.add('cell--augment-start');
      rowEl.append(cell);
    });
    grid.append(rowEl);
  });

  for (const reg of view.regions ?? []) {
    const [r0, r1] = reg.rows;
    const [c0, c1] = reg.cols;
    const el = h('div', {
      class: `matrix__region matrix__region--${reg.tone ?? 'result'}`,
      'aria-hidden': 'true',
      style: `--r0:${r0};--c0:${c0};--rspan:${r1 - r0 + 1};--cspan:${c1 - c0 + 1}`,
    });
    if (reg.label) el.append(h('span', { class: 'matrix__region-label' }, reg.label));
    grid.append(el);
  }

  const wrap = h('figure', { class: 'matrix-wrap stage__item', 'data-matrix-key': view.key });
  if (view.area) wrap.style.gridArea = view.area;
  if (view.label) {
    const cap = h('figcaption', { class: 'matrix__label' });
    renderTex(cap, view.label);
    wrap.append(cap);
  }
  if (view.columnHeaders) {
    const headers = h('div', { class: 'matrix__col-headers', style: `--cols:${nCols}`, 'aria-hidden': 'true' });
    for (const t of view.columnHeaders) headers.append(texElement(t, false, 'matrix__col-header'));
    wrap.append(headers);
  }
  const body = h('div', { class: 'matrix-wrap__body' }, grid);

  // Row-operation gutter (DESIGN §2.3): pill aligned with the target row + curved arrow.
  const rowops = annotations.filter((a): a is Extract<Annotation, { kind: 'rowop' }> => a.kind === 'rowop' && a.matrixKey === view.key);
  if (rowops.length > 0) {
    const gutter = h('div', { class: 'rowop-gutter', style: `--rows:${nRows}` });
    for (const op of rowops) {
      const pill = h('span', { class: 'rowop-label', style: `grid-row:${op.targetRow + 1}` });
      renderTex(pill, op.tex);
      gutter.append(pill);
      if (op.sourceRow !== undefined && op.sourceRow !== op.targetRow) gutter.append(rowOpArrow(nRows, op.sourceRow, op.targetRow));
    }
    body.append(gutter);
  }
  // Bands (current row / column).
  for (const a of annotations) {
    if (a.kind !== 'band' || a.matrixKey !== view.key) continue;
    const band = h('div', {
      class: `band band--${a.axis}`,
      'aria-hidden': 'true',
      'data-band-key': `${view.key}:${a.axis}`,
      style: a.axis === 'row' ? `--band-index:${a.index};--rows:${nRows}` : `--band-index:${a.index};--cols:${nCols}`,
    });
    grid.append(band);
  }
  wrap.append(body);
  return wrap;
}

function rowOpArrow(nRows: number, from: number, to: number): SVGSVGElement {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'rowop-arrow');
  svg.setAttribute('viewBox', `0 0 20 ${nRows * 10}`);
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  const y1 = from * 10 + 5;
  const y2 = to * 10 + 5;
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('d', `M2 ${y1} C 16 ${y1}, 16 ${y2}, 4 ${y2}`);
  path.setAttribute('vector-effect', 'non-scaling-stroke');
  path.setAttribute('marker-end', 'url(#la-arrowhead)');
  svg.append(path);
  return svg;
}

/** Shared SVG <defs> (arrowheads) inserted once per page. */
export function ensureSvgDefs(): void {
  if (document.getElementById('la-svg-defs')) return;
  const holder = document.createElement('div');
  holder.innerHTML =
    '<svg id="la-svg-defs" width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs>' +
    '<marker id="la-arrowhead" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">' +
    '<path d="M0 0 L10 5 L0 10 z" fill="var(--role-changed-line)"/></marker></defs></svg>';
  document.body.append(holder.firstElementChild!);
}

export function renderStageItems(step: Step): HTMLElement[] {
  const annotations = step.annotations ?? [];
  return step.matrices.map((item) => {
    if (isOperator(item)) {
      const el = h('div', { class: 'stage__op stage__item', 'data-op-key': item.key, 'aria-hidden': 'true' });
      if (item.area) el.style.gridArea = item.area;
      if (item.tex) renderTex(el, item.text);
      else el.textContent = item.text;
      return el;
    }
    return renderMatrix(item, annotations);
  });
}

export function renderChips(step: Step): HTMLElement | null {
  const chips = (step.annotations ?? []).filter((a): a is Extract<Annotation, { kind: 'chip' }> => a.kind === 'chip');
  if (chips.length === 0) return null;
  const list = h('ul', { class: 'stage-chips', 'aria-label': 'Notes' });
  for (const c of chips) {
    const li = h('li', { class: `chip chip--${c.tone ?? 'neutral'}` });
    if (c.label) li.append(h('span', { class: 'chip__label' }, c.label));
    li.append(texElement(c.tex));
    list.append(li);
  }
  return list;
}

export function renderCallouts(step: Step): HTMLElement[] {
  return (step.annotations ?? [])
    .filter((a): a is Extract<Annotation, { kind: 'callout' }> => a.kind === 'callout')
    .map((c) => calloutElement(c.tone, c.text));
}

const CALLOUT_ICON: Record<string, string> = { info: 'i', warning: '!', success: '✓', error: '!' };

export function calloutElement(tone: 'info' | 'warning' | 'success' | 'error', text: string): HTMLElement {
  return h(
    'div',
    { class: `callout callout--${tone}`, role: tone === 'error' ? 'alert' : undefined },
    h('span', { class: 'callout__icon', 'aria-hidden': 'true' }, CALLOUT_ICON[tone] ?? 'i'),
    h('span', { class: 'callout__text' }, text),
  );
}

/**
 * Explanation text supports a light markup for role words (DESIGN §2.7):
 * "[[pivot:the pivot]]" → <span class="role-word role-word--pivot">the pivot</span>.
 */
export function renderRichText(text: string): DocumentFragment {
  const frag = document.createDocumentFragment();
  const re = /\[\[(\w+):([^\]]+)\]\]/g;
  let last = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > last) frag.append(text.slice(last, m.index));
    frag.append(h('span', { class: `role-word role-word--${m[1]}` }, m[2]!));
    last = m.index + m[0].length;
  }
  if (last < text.length) frag.append(text.slice(last));
  return frag;
}

/** Strip role-word markup for plain text (narration fallback). */
export function stripRichText(text: string): string {
  return text.replace(/\[\[\w+:([^\]]+)\]\]/g, '$1');
}

/** Roles present anywhere in the step list (legend lists only those, DESIGN §2.2). */
export function rolesUsed(steps: readonly Step[]): Role[] {
  const set = new Set<Role>();
  for (const s of steps)
    for (const item of s.matrices) if (!isOperator(item)) for (const row of item.cells) for (const c of row) c.roles.forEach((r) => set.add(r));
  return ROLE_PRECEDENCE.filter((r) => set.has(r));
}
