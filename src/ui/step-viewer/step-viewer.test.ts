// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StepViewer } from './step-viewer';
import { matrixView } from '../../steps/build';
import type { Step } from '../../steps/types';

function makeSteps(n: number): Step[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `s${i + 1}`,
    title: `Step title ${i + 1}`,
    narration: `Narration ${i + 1}.`,
    explanationTex: `x_{${i}}`,
    group: i < 2 ? 'First' : 'Second',
    matrices: [matrixView('A', [[String(i), '1']], { roles: (_r, c) => (c === 0 ? ['changed'] : []) })],
    annotations: i === 1 ? [{ kind: 'rowop', matrixKey: 'A', targetRow: 0, tex: 'R_1' }, { kind: 'callout', tone: 'info', text: 'Note' }] : [],
  }));
}

const key = (k: string, init: KeyboardEventInit = {}): void => {
  document.body.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init }));
};

describe('StepViewer', () => {
  let root: HTMLElement;
  let viewer: StepViewer;
  const onStepChange = vi.fn();

  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
    root = document.createElement('section');
    document.body.append(root);
    viewer = new StepViewer(root, { onStepChange });
    viewer.setSteps(makeSteps(5));
  });
  afterEach(() => {
    viewer.destroy();
    vi.useRealTimers();
  });

  const q = (sel: string): HTMLElement => root.querySelector<HTMLElement>(sel)!;
  const btn = (label: string): HTMLButtonElement => root.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;

  it('renders the first step with counter, title, stage and narration', () => {
    expect(q('.step-counter').textContent).toBe('Step 1 of 5');
    expect(q('.step-viewer__title').textContent).toBe('Step title 1');
    expect(root.querySelectorAll('[data-cell-key]')).toHaveLength(2);
    expect(q('[data-cell-key="A:0:0"]').classList.contains('cell--changed')).toBe(true);
    expect(q('[data-cell-key="A:0:0"]').getAttribute('aria-label')).toBe('row 1 column 1, 0, changed');
    expect(q('.sr-narration').textContent).toBe('Step 1 of 5. Narration 1.');
    expect(q('.explain-panel__math').querySelector('.katex')).not.toBeNull();
  });

  it('disables Prev/First at the start and Next/Last at the end (UX-AC-01)', () => {
    expect(btn('Previous step').getAttribute('aria-disabled')).toBe('true');
    expect(btn('Next step').getAttribute('aria-disabled')).toBe('false');
    viewer.last();
    expect(btn('Next step').getAttribute('aria-disabled')).toBe('true');
    expect(btn('Last step').getAttribute('aria-disabled')).toBe('true');
    expect(root.querySelector('.step-controls__play')!.getAttribute('aria-label')).toBe('Replay');
  });

  it('buttons navigate and report step changes', () => {
    btn('Next step').click();
    expect(viewer.index).toBe(1);
    expect(onStepChange).toHaveBeenLastCalledWith(1, expect.objectContaining({ id: 's2' }));
    expect(q('.rowop-label')).not.toBeNull();
    expect(q('.stage-callouts .callout--info').textContent).toContain('Note');
    btn('Previous step').click();
    expect(viewer.index).toBe(0);
  });

  it('keyboard shortcuts work (UX-AC-02)', () => {
    key('ArrowRight');
    expect(viewer.index).toBe(1);
    key('l');
    expect(viewer.index).toBe(2);
    key('ArrowLeft');
    expect(viewer.index).toBe(1);
    key('End');
    expect(viewer.index).toBe(4);
    key('Home');
    expect(viewer.index).toBe(0);
    key('ArrowRight', { shiftKey: true });
    expect(viewer.index).toBe(2); // next group
    key('ArrowLeft', { shiftKey: true });
    expect(viewer.index).toBe(0);
  });

  it('ignores shortcuts while typing in an input', () => {
    const input = document.createElement('input');
    document.body.append(input);
    input.focus();
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(viewer.index).toBe(0);
  });

  it('space toggles autoplay, which advances and stops at the end', () => {
    vi.useFakeTimers();
    key(' ');
    expect(viewer.isPlaying).toBe(true);
    vi.advanceTimersByTime(20_000);
    expect(viewer.index).toBe(4);
    expect(viewer.isPlaying).toBe(false);
  });

  it('manual navigation pauses autoplay', () => {
    vi.useFakeTimers();
    viewer.play();
    key('ArrowRight');
    expect(viewer.isPlaying).toBe(false);
  });

  it('speed control and timeline slider semantics', () => {
    key('+');
    expect(viewer.speed).toBe(1.5);
    key('-');
    key('-');
    expect(viewer.speed).toBe(0.5);
    const slider = q('[role="slider"]');
    expect(slider.getAttribute('aria-valuemax')).toBe('5');
    viewer.goTo(3);
    expect(slider.getAttribute('aria-valuenow')).toBe('4');
    expect(slider.getAttribute('aria-valuetext')).toBe('Step 4 of 5: Step title 4');
    expect(root.querySelectorAll('.step-timeline__group')).toHaveLength(2);
    slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    expect(viewer.index).toBe(0);
  });

  it('reduce-motion toggle persists (DESIGN §7.5)', () => {
    key('m');
    expect(localStorage.getItem('la-motion')).toBe('reduced');
    expect(document.documentElement.dataset['motion']).toBe('reduced');
    expect(root.querySelector('.step-controls__motion')!.getAttribute('aria-pressed')).toBe('true');
    key('m');
    expect(localStorage.getItem('la-motion')).toBe('full');
  });

  it('custom renderers receive block data', () => {
    const render = vi.fn((el: HTMLElement, data: unknown) => {
      el.textContent = String((data as { n: number }).n);
    });
    const v2root = document.createElement('div');
    document.body.append(v2root);
    const v2 = new StepViewer(v2root, { customRenderers: { demo: render }, keyboard: false });
    v2.setSteps([{ id: 'a', title: 't', narration: 'n', matrices: [], custom: [{ key: 'd', kind: 'demo', data: { n: 42 } }] }]);
    expect(render).toHaveBeenCalledOnce();
    expect(v2root.querySelector('[data-custom-key="d"]')!.textContent).toBe('42');
    v2.destroy();
  });

  it('showMessage clears steps', () => {
    viewer.showMessage('error', 'Bad input');
    expect(viewer.length).toBe(0);
    expect(q('.stage').textContent).toContain('Bad input');
  });
});
