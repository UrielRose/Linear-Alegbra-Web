/**
 * Custom stage renderers for Gram–Schmidt (DESIGN §3.5):
 *  - `vec-diagram`: SVG vector picture for n ∈ {2, 3} (orthographic 3D, drag / arrow-key rotate);
 *  - `gs-dots`: running table of pairwise dot products (component view for n ∉ {2, 3}).
 *
 * Floats are used for drawing coordinates only; every number printed as text comes from
 * the exact values in the step data.
 */
import { h } from '../../ui/dom';
import { texElement } from '../../ui/katex';
import type { CustomRenderer, RenderContext } from '../../ui/step-viewer';
import type { DiagramArrow, DiagramNum, DotTableData, VecDiagramData } from './algorithm';

type V3 = [number, number, number];

/** Drawing-only conversion of an exact n/d·√r to a float. */
export function toFloat(x: DiagramNum): number {
  return (Number(x.n) / Number(x.d)) * Math.sqrt(Number(x.r));
}
const vec3 = (p: readonly DiagramNum[] | undefined): V3 => [p?.[0] ? toFloat(p[0]) : 0, p?.[1] ? toFloat(p[1]) : 0, p?.[2] ? toFloat(p[2]) : 0];
const lerp3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const add3 = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub3 = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul3 = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const len3 = (a: V3): number => Math.hypot(a[0], a[1], a[2]);
const unit3 = (a: V3): V3 => {
  const l = len3(a);
  return l > 1e-12 ? mul3(a, 1 / l) : [0, 0, 0];
};

export const DEFAULT_VIEW = { yaw: 35, pitch: 25 } as const;
/** Rotation persists across steps (module state, one diagram per page). */
const view: { yaw: number; pitch: number } = { yaw: DEFAULT_VIEW.yaw, pitch: DEFAULT_VIEW.pitch };
export function resetView(): void {
  view.yaw = DEFAULT_VIEW.yaw;
  view.pitch = DEFAULT_VIEW.pitch;
}
export function getView(): { yaw: number; pitch: number } {
  return { ...view };
}

const SIZE = 320;
const C = SIZE / 2;
const DURATION = 480;

function escapeXml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}
const f = (x: number): string => (Math.round(x * 100) / 100).toString();

function colorVar(a: DiagramArrow): string {
  return a.kind === 'proj' ? 'var(--vec-proj)' : `var(--vec-${((Math.max(1, a.color) - 1) % 4) + 1})`;
}

interface Projector {
  (p: V3): [number, number];
  scale: number;
}

function projector(dim: 2 | 3, extent: number): Projector {
  const scale = (C * 0.85) / extent;
  const yaw = (view.yaw * Math.PI) / 180;
  const pitch = (view.pitch * Math.PI) / 180;
  const fn = ((p: V3): [number, number] => {
    if (dim === 2) return [C + p[0] * scale, C - p[1] * scale];
    // z up; rotate around z by yaw, then tilt by pitch (orthographic).
    const x1 = p[0] * Math.cos(yaw) - p[1] * Math.sin(yaw);
    const y1 = p[0] * Math.sin(yaw) + p[1] * Math.cos(yaw);
    const up = p[2] * Math.cos(pitch) + y1 * Math.sin(pitch);
    return [C + x1 * scale, C - up * scale];
  }) as Projector;
  fn.scale = scale;
  return fn;
}

function niceStep(x: number): number {
  const p = 10 ** Math.floor(Math.log10(x));
  const m = x / p;
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
}

function line(a: [number, number], b: [number, number], cls: string, extra = ''): string {
  return `<line class="${cls}" x1="${f(a[0])}" y1="${f(a[1])}" x2="${f(b[0])}" y2="${f(b[1])}"${extra}/>`;
}
function poly(points: [number, number][], cls: string, closed = false): string {
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${f(p[0])} ${f(p[1])}`).join(' ') + (closed ? ' Z' : '');
  return `<path class="${cls}" d="${d}"/>`;
}

/** Right-angle marker between directions `a` and `b` at `at` (world units). */
function rightAngle(P: Projector, at: V3, a: V3, b: V3): string {
  const m = 12 / P.scale;
  const ua = mul3(unit3(a), m);
  const ub = mul3(unit3(b), m);
  if (len3(ua) === 0 || len3(ub) === 0) return '';
  return poly([P(add3(at, ua)), P(add3(add3(at, ua), ub)), P(add3(at, ub))], 'vec-diagram__right-angle');
}

function arrowSvg(P: Projector, a: DiagramArrow, t: number): string {
  const tip = a.fromTip ? lerp3(vec3(a.fromTip), vec3(a.tip), t) : vec3(a.tip);
  const tail = a.fromTail ? lerp3(vec3(a.fromTail), vec3(a.tail), t) : vec3(a.tail);
  const [x1, y1] = P(tail);
  const [x2, y2] = P(tip);
  const dx = x2 - x1;
  const dy = y2 - y1;
  const L = Math.hypot(dx, dy);
  const cls = ['vec-diagram__arrow', `vec-diagram__arrow--${a.kind}`, a.dim ? 'is-dim' : '', a.ghost ? 'is-ghost' : ''].filter(Boolean).join(' ');
  let out = `<g class="${cls}" data-arrow="${escapeXml(a.id)}" style="color:${colorVar(a)}">`;
  if (L > 0.5) {
    const ux = dx / L;
    const uy = dy / L;
    const head = Math.min(10, L * 0.45);
    const bx = x2 - ux * head;
    const by = y2 - uy * head;
    out += line([x1, y1], [bx, by], 'vec-diagram__shaft');
    out += `<path class="vec-diagram__head" d="M${f(x2)} ${f(y2)} L${f(bx - uy * head * 0.45)} ${f(by + ux * head * 0.45)} L${f(bx + uy * head * 0.45)} ${f(by - ux * head * 0.45)} Z"/>`;
    if (a.kind === 'e') out += `<circle class="vec-diagram__dot" cx="${f(x2)}" cy="${f(y2)}" r="3.5"/>`;
    if (a.label) {
      const lx = x2 + ux * 12 + (Math.abs(ux) < 0.3 ? 8 : 0);
      const ly = y2 + uy * 12 + 4;
      out += `<text class="vec-diagram__label" x="${f(lx)}" y="${f(ly)}" text-anchor="middle">${escapeXml(a.label)}</text>`;
    }
    if (a.note) out += `<text class="vec-diagram__note" x="${f((x1 + x2) / 2 - uy * 14)}" y="${f((y1 + y2) / 2 + ux * 14 + 4)}" text-anchor="middle">${escapeXml(a.note)}</text>`;
  }
  return out + '</g>';
}

/** Full SVG markup for a diagram state at animation progress t ∈ [0, 1]. */
export function diagramSvg(data: VecDiagramData, t = 1): string {
  const extent = Math.max(Math.sqrt(toFloat(data.extentSq)), 1);
  const P = projector(data.dim, extent);
  const reach = C / P.scale; // world half-width visible
  const parts: string[] = [];
  // Grid
  const step = niceStep(reach / 4);
  const g = Math.floor(reach / step) * step;
  for (let x = -g; x <= g + 1e-9; x += step) {
    if (Math.abs(x) < 1e-9) continue;
    if (data.dim === 2) {
      parts.push(line(P([x, -reach, 0]), P([x, reach, 0]), 'vec-diagram__grid'));
      parts.push(line(P([-reach, x, 0]), P([reach, x, 0]), 'vec-diagram__grid'));
    } else {
      parts.push(line(P([x, -g, 0]), P([x, g, 0]), 'vec-diagram__grid'));
      parts.push(line(P([-g, x, 0]), P([g, x, 0]), 'vec-diagram__grid'));
    }
  }
  // Axes
  const axisLen = data.dim === 2 ? reach : g || reach * 0.8;
  const axes: [string, V3][] = data.dim === 2 ? [['x', [1, 0, 0]], ['y', [0, 1, 0]]] : [['x', [1, 0, 0]], ['y', [0, 1, 0]], ['z', [0, 0, 1]]];
  for (const [name, d] of axes) {
    parts.push(line(P(mul3(d, -axisLen)), P(mul3(d, axisLen)), 'vec-diagram__axis'));
    const [lx, ly] = P(mul3(d, axisLen * 0.92));
    parts.push(`<text class="vec-diagram__axis-label" x="${f(lx + 6)}" y="${f(ly - 6)}">${name}</text>`);
  }
  // Span plane
  if (data.plane && data.dim === 3) {
    const a = mul3(unit3(vec3(data.plane[0])), extent * 0.9);
    const b = mul3(unit3(vec3(data.plane[1])), extent * 0.9);
    parts.push(poly([P(add3(a, b)), P(sub3(a, b)), P(mul3(add3(a, b), -1)), P(sub3(b, a))], 'vec-diagram__plane', true));
  }
  // Unit circle / sphere
  if (data.unit) {
    const circles: ((s: number) => V3)[] =
      data.dim === 2 ? [(s) => [Math.cos(s), Math.sin(s), 0]] : [(s) => [Math.cos(s), Math.sin(s), 0], (s) => [Math.cos(s), 0, Math.sin(s)], (s) => [0, Math.cos(s), Math.sin(s)]];
    for (const c of circles) parts.push(poly(Array.from({ length: 49 }, (_, i) => P(c((i / 48) * 2 * Math.PI))), 'vec-diagram__unit', true));
  }
  // Drops (dashed perpendicular + right angle at the foot), faded in during the animation
  const extrasOpacity = data.anim === 'none' ? 1 : t;
  const extras: string[] = [];
  for (const d of data.drops) {
    const from = vec3(d.from);
    const foot = vec3(d.foot);
    extras.push(line(P(foot), P(from), 'vec-diagram__drop'));
    const along = unit3(vec3(d.along));
    const towardOrigin = len3(foot) > 1e-9 ? mul3(unit3(foot), -1) : along;
    extras.push(rightAngle(P, foot, sub3(from, foot), towardOrigin));
  }
  for (const a of data.angles) extras.push(rightAngle(P, [0, 0, 0], vec3(a.a), vec3(a.b)));
  parts.push(`<g class="vec-diagram__extras" opacity="${f(extrasOpacity)}">${extras.join('')}</g>`);
  // Arrows: ghosts and dimmed first, focus on top
  const order = [...data.arrows].sort((x, y) => Number(!x.ghost && !x.dim) - Number(!y.ghost && !y.dim));
  for (const a of order) parts.push(arrowSvg(P, a, t));
  return `<svg class="vec-diagram__svg" viewBox="0 0 ${SIZE} ${SIZE}" focusable="false" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">${parts.join('')}</svg>`;
}

const ease = (t: number): number => 1 - (1 - t) ** 3;

export const renderVecDiagram: CustomRenderer = (container, raw, ctx: RenderContext) => {
  const data = raw as VecDiagramData;
  const is3d = data.dim === 3;
  const label = `${is3d ? '3D vector diagram, use arrow keys to rotate' : '2D vector diagram'}. ${data.summary}`;
  const canvas = h('div', { class: 'vec-diagram__canvas', role: 'img', 'aria-label': label });
  const root = h('div', { class: `vec-diagram vec-diagram--${data.dim}d`, 'data-anim': data.anim, 'data-anim-state': 'done' }, canvas);
  let t = 1;
  const draw = (): void => {
    canvas.innerHTML = diagramSvg(data, ease(t));
  };
  if (is3d) {
    canvas.tabIndex = 0;
    const rotate = (dyaw: number, dpitch: number): void => {
      view.yaw = (view.yaw + dyaw) % 360;
      view.pitch = Math.max(-89, Math.min(89, view.pitch + dpitch));
      draw();
    };
    canvas.addEventListener('keydown', (e) => {
      const d: Record<string, [number, number]> = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, 5], ArrowDown: [0, -5] };
      const r = d[e.key];
      if (!r) return;
      e.preventDefault();
      e.stopPropagation();
      rotate(r[0], r[1]);
    });
    let drag: { x: number; y: number } | null = null;
    canvas.addEventListener('pointerdown', (e) => {
      drag = { x: e.clientX, y: e.clientY };
      canvas.setPointerCapture?.(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!drag) return;
      rotate((e.clientX - drag.x) * 0.5, (e.clientY - drag.y) * 0.5);
      drag = { x: e.clientX, y: e.clientY };
    });
    const end = (): void => {
      drag = null;
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    const reset = h('button', { class: 'btn btn--ghost btn--sm', type: 'button' }, 'Reset view');
    reset.addEventListener('click', () => {
      resetView();
      draw();
    });
    root.append(h('div', { class: 'vec-diagram__tools' }, reset, h('span', { class: 'vec-diagram__hint' }, 'Drag or use arrow keys to rotate')));
  }
  container.append(root);

  const animate = data.anim !== 'none' && ctx.mode === 'forward' && !ctx.reducedMotion && typeof requestAnimationFrame === 'function';
  if (!animate) {
    draw();
    return;
  }
  t = 0;
  draw();
  root.dataset['animState'] = 'running';
  const duration = DURATION / (ctx.speed || 1);
  let start: number | null = null;
  let raf = 0;
  const frame = (now: number): void => {
    start ??= now;
    t = Math.min(1, (now - start) / duration);
    draw();
    if (t < 1) raf = requestAnimationFrame(frame);
    else root.dataset['animState'] = 'done';
  };
  raf = requestAnimationFrame(frame);
  return () => {
    cancelAnimationFrame(raf);
  };
};

export const renderDotTable: CustomRenderer = (container, raw) => {
  const data = raw as DotTableData;
  const table = h('table', { class: 'gs-dots' });
  table.append(h('caption', { class: 'gs-dots__caption' }, 'Dot products of the orthogonal vectors'));
  const head = h('tr', {}, h('th', { scope: 'col' }, h('span', { class: 'visually-hidden' }, 'Vector')));
  for (const l of data.labels) head.append(h('th', { scope: 'col' }, texElement(l)));
  table.append(h('thead', {}, head));
  const body = h('tbody', {});
  data.cells.forEach((row, i) => {
    const tr = h('tr', {}, h('th', { scope: 'row' }, texElement(data.labels[i] ?? '')));
    row.forEach((c, j) => {
      if (c === null) {
        tr.append(h('td', { class: 'gs-dots__cell gs-dots__cell--empty' }));
        return;
      }
      const zero = i !== j && c === '0';
      tr.append(h('td', { class: `gs-dots__cell${zero ? ' gs-dots__cell--zero' : ''}${i === j ? ' gs-dots__cell--diag' : ''}` }, zero ? '0 ✓' : c));
    });
    body.append(tr);
  });
  table.append(body);
  container.append(h('div', { class: 'gs-component' }, h('p', { class: 'gs-component__note' }, data.note), h('div', { class: 'gs-dots__scroll' }, table)));
};

export const renderers: Record<string, CustomRenderer> = {
  'vec-diagram': renderVecDiagram,
  'gs-dots': renderDotTable,
};
