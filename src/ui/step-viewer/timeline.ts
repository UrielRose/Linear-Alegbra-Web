/**
 * Timeline / scrubber (DESIGN §2.6): one tick per step grouped by Step.group,
 * role="slider" with keyboard support, click to jump, drag to scrub.
 */
import { h } from '../dom';
import type { Step } from '../../steps/types';

export interface TimelineOptions {
  onJump: (index: number) => void;
}

/** Contiguous runs of equal `group` values. */
export function groupRuns(steps: readonly Step[]): { label: string; start: number; end: number }[] {
  const runs: { label: string; start: number; end: number }[] = [];
  steps.forEach((s, i) => {
    const label = s.group ?? '';
    const last = runs[runs.length - 1];
    if (last && last.label === label) last.end = i;
    else runs.push({ label, start: i, end: i });
  });
  return runs;
}

export class Timeline {
  readonly el: HTMLElement;
  private readonly track: HTMLElement;
  private steps: readonly Step[] = [];
  private current = 0;
  private ticks: HTMLElement[] = [];
  private dragging = false;

  constructor(private readonly opts: TimelineOptions) {
    this.track = h('div', { class: 'step-timeline__track' });
    this.el = h('div', {
      class: 'step-timeline',
      role: 'slider',
      tabindex: '0',
      'aria-label': 'Step timeline',
      'aria-valuemin': '1',
      'aria-valuemax': '1',
      'aria-valuenow': '1',
    });
    this.el.append(this.track);
    this.el.addEventListener('keydown', (e) => this.onKey(e));
    this.el.addEventListener('pointerdown', (e) => {
      if (this.steps.length === 0) return;
      this.dragging = true;
      this.el.setPointerCapture?.(e.pointerId);
      this.jumpToPointer(e.clientX);
    });
    this.el.addEventListener('pointermove', (e) => {
      if (this.dragging) this.jumpToPointer(e.clientX);
    });
    const stop = (): void => {
      this.dragging = false;
    };
    this.el.addEventListener('pointerup', stop);
    this.el.addEventListener('pointercancel', stop);
  }

  setSteps(steps: readonly Step[]): void {
    this.steps = steps;
    this.current = 0;
    this.track.replaceChildren();
    this.ticks = [];
    this.el.hidden = steps.length === 0;
    this.el.setAttribute('aria-valuemax', String(Math.max(steps.length, 1)));
    this.el.classList.toggle('step-timeline--dense', steps.length > 40);
    for (const run of groupRuns(steps)) {
      const group = h('div', { class: 'step-timeline__group', style: `flex-grow:${run.end - run.start + 1}` });
      if (run.label) group.append(h('span', { class: 'step-timeline__group-label', 'aria-hidden': 'true' }, run.label));
      const ticks = h('div', { class: 'step-timeline__ticks' });
      for (let i = run.start; i <= run.end; i++) {
        const tick = h('span', { class: 'step-timeline__tick', 'data-step': String(i), title: steps[i]!.title, 'aria-hidden': 'true' });
        ticks.append(tick);
        this.ticks.push(tick);
      }
      group.append(ticks);
      this.track.append(group);
    }
  }

  setCurrent(i: number): void {
    this.current = i;
    const step = this.steps[i];
    this.el.setAttribute('aria-valuenow', String(i + 1));
    this.el.setAttribute('aria-valuetext', step ? `Step ${i + 1} of ${this.steps.length}: ${step.title}` : '');
    this.ticks.forEach((t, k) => {
      t.classList.toggle('is-current', k === i);
      t.classList.toggle('is-visited', k < i);
    });
  }

  private jumpToPointer(clientX: number): void {
    // Nearest tick by horizontal distance.
    let best = this.current;
    let bestD = Infinity;
    this.ticks.forEach((t, k) => {
      const r = t.getBoundingClientRect();
      const d = Math.abs(r.left + r.width / 2 - clientX);
      if (d < bestD) {
        bestD = d;
        best = k;
      }
    });
    if (best !== this.current) this.opts.onJump(best);
  }

  private onKey(e: KeyboardEvent): void {
    const n = this.steps.length;
    if (n === 0) return;
    let target: number;
    const runs = groupRuns(this.steps);
    const runIdx = runs.findIndex((r) => this.current >= r.start && this.current <= r.end);
    switch (e.key) {
      case 'ArrowRight':
      case 'ArrowUp':
        target = this.current + 1;
        break;
      case 'ArrowLeft':
      case 'ArrowDown':
        target = this.current - 1;
        break;
      case 'Home':
        target = 0;
        break;
      case 'End':
        target = n - 1;
        break;
      case 'PageDown':
        target = runs[runIdx + 1]?.start ?? n - 1;
        break;
      case 'PageUp': {
        const r = runs[runIdx];
        target = r && this.current > r.start ? r.start : (runs[runIdx - 1]?.start ?? 0);
        break;
      }
      default:
        return;
    }
    e.preventDefault();
    target = Math.min(n - 1, Math.max(0, target));
    if (target !== this.current) this.opts.onJump(target);
  }
}
