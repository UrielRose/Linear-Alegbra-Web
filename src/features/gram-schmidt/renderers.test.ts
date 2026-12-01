// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { Fraction } from '../../core/rational';
import type { Step } from '../../steps/types';
import type { RenderContext } from '../../ui/step-viewer';
import { gramSchmidtSteps, type DotTableData, type VecDiagramData } from './algorithm';
import { diagramSvg, getView, renderDotTable, renderVecDiagram, resetView, toFloat } from './renderers';

const vecs = (...vs: number[][]): Fraction[][] => vs.map((v) => v.map((x) => Fraction.from(x)));
function allSteps(vs: Fraction[][]): Step[] {
  const r = gramSchmidtSteps(vs);
  if (!r.ok) throw new Error(r.message);
  return r.steps;
}
const ctx = (step: Step, extra: Partial<RenderContext> = {}): RenderContext => ({ step, index: 0, mode: 'none', reducedMotion: true, speed: 1, ...extra });
const diag = (s: Step): VecDiagramData => s.custom!.find((c) => c.kind === 'vec-diagram')!.data as VecDiagramData;

describe('vec-diagram renderer (GS-AC-08)', () => {
  it('GS-AC-08 toFloat is for drawing only and reads n/d·√r', () => {
    expect(toFloat({ n: '3', d: '10', r: '10' })).toBeCloseTo(0.9487, 3);
  });

  it('GS-AC-08 3D: renders a focusable, labelled image with rotate controls', () => {
    resetView();
    const steps = allSteps(vecs([1, 1, 0], [1, 0, 1], [0, 1, 1]));
    const s = steps.find((x) => x.title === 'Project v₂ onto u₁')!;
    const el = document.createElement('div');
    renderVecDiagram(el, diag(s), ctx(s));
    const canvas = el.querySelector<HTMLElement>('.vec-diagram__canvas')!;
    expect(canvas.getAttribute('role')).toBe('img');
    expect(canvas.getAttribute('aria-label')).toMatch(/^3D vector diagram, use arrow keys to rotate\. /);
    expect(canvas.tabIndex).toBe(0);
    expect(el.querySelector('[data-arrow="p1"]')).not.toBeNull();
    expect(el.querySelector('.vec-diagram__drop')).not.toBeNull();
    expect(el.querySelectorAll('.vec-diagram__axis')).toHaveLength(3);
    expect(el.querySelector('.vec-diagram')!.getAttribute('data-anim')).toBe('project');
    // arrow keys rotate and do not bubble to the step viewer
    let bubbled = false;
    el.addEventListener('keydown', () => (bubbled = true));
    canvas.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
    expect(getView().yaw).toBe(40);
    expect(bubbled).toBe(false);
    canvas.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    expect(getView().pitch).toBe(30);
    el.querySelector<HTMLButtonElement>('.vec-diagram__tools button')!.click();
    expect(getView()).toEqual({ yaw: 35, pitch: 25 });
  });

  it('GS-AC-08 2D: no rotation, unit circle on normalization, ‖u‖ length note', () => {
    const steps = allSteps(vecs([3, 1], [2, 2]));
    const s = steps.find((x) => x.title === 'Normalize u₁')!;
    const el = document.createElement('div');
    renderVecDiagram(el, diag(s), ctx(s));
    expect(el.querySelector('.vec-diagram__canvas')!.hasAttribute('tabindex')).toBe(false);
    expect(el.querySelector('.vec-diagram__tools')).toBeNull();
    expect(el.querySelectorAll('.vec-diagram__unit')).toHaveLength(1);
    expect(el.querySelector('.vec-diagram__note')!.textContent).toBe('‖u₁‖ = √10');
    expect(el.querySelector('.vec-diagram__arrow--e circle')).not.toBeNull();
  });

  it('GS-AC-08 animation: tweens from the start position (t = 0) to the final one (t = 1)', () => {
    const s = allSteps(vecs([3, 1], [2, 2])).find((x) => x.title === 'Project v₂ onto u₁')!;
    const d = diag(s);
    const atStart = diagramSvg(d, 0);
    const atEnd = diagramSvg(d, 1);
    expect(atStart).not.toBe(atEnd);
    expect(atStart).toContain('class="vec-diagram__extras" opacity="0"');
    // the projection arrow has zero length at t = 0, so no shaft is drawn yet
    expect(atStart).not.toMatch(/data-arrow="p1"[^>]*><line/);
    expect(atEnd).toMatch(/data-arrow="p1"[^>]*><line/);
  });

  it('GS-AC-08 forward transitions animate with requestAnimationFrame; reduced motion draws the final state', () => {
    const s = allSteps(vecs([3, 1], [2, 2])).find((x) => x.title === 'Project v₂ onto u₁')!;
    const frames: FrameRequestCallback[] = [];
    const g = globalThis as unknown as { requestAnimationFrame: (cb: FrameRequestCallback) => number; cancelAnimationFrame: (n: number) => void };
    const saved = [g.requestAnimationFrame, g.cancelAnimationFrame];
    g.requestAnimationFrame = (cb) => frames.push(cb);
    g.cancelAnimationFrame = () => undefined;
    try {
      const el = document.createElement('div');
      const cleanup = renderVecDiagram(el, diag(s), ctx(s, { mode: 'forward', reducedMotion: false }));
      const root = el.querySelector<HTMLElement>('.vec-diagram')!;
      expect(root.dataset['animState']).toBe('running');
      frames.shift()!(0);
      frames.shift()!(10_000);
      expect(root.dataset['animState']).toBe('done');
      if (typeof cleanup === 'function') cleanup();

      const el2 = document.createElement('div');
      renderVecDiagram(el2, diag(s), ctx(s, { mode: 'forward', reducedMotion: true }));
      expect(el2.querySelector<HTMLElement>('.vec-diagram')!.dataset['animState']).toBe('done');
      expect(frames).toHaveLength(0);
    } finally {
      [g.requestAnimationFrame, g.cancelAnimationFrame] = saved as [typeof g.requestAnimationFrame, typeof g.cancelAnimationFrame];
    }
  });

  it('draws the 3D span plane and every step without throwing; no decimals in text', () => {
    for (const s of allSteps(vecs([1, 1, 0], [1, 0, 1], [0, 1, 1], [1, 2, 3]))) {
      const svg = diagramSvg(diag(s));
      const texts = [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]!);
      for (const t of texts) expect(t).not.toMatch(/\d\.\d/);
    }
    const withPlane = allSteps(vecs([1, 1, 0], [1, 0, 1], [0, 1, 1])).find((s) => diag(s).plane)!;
    expect(diagramSvg(diag(withPlane))).toContain('vec-diagram__plane');
  });
});

describe('gs-dots renderer (component view, GS-AC-08)', () => {
  it('GS-AC-08 renders the running dot-product table with ticked zeros', () => {
    const steps = allSteps(vecs([1, 1, 1, 1], [1, 2, 3, 4], [1, 0, 0, -1]));
    const blocks = steps.flatMap((s) => s.custom ?? []).filter((c) => c.kind === 'gs-dots');
    const data = blocks.at(-1)!.data as DotTableData;
    const el = document.createElement('div');
    renderDotTable(el, data, ctx(steps[0]!));
    expect(el.querySelector('.gs-component__note')!.textContent).toContain('Diagram available for 2D and 3D');
    expect(el.querySelectorAll('tbody tr')).toHaveLength(3);
    expect(el.querySelectorAll('.gs-dots__cell--zero')).toHaveLength(3);
    expect(el.querySelector('.gs-dots__cell--zero')!.textContent).toBe('0 ✓');
  });
});
