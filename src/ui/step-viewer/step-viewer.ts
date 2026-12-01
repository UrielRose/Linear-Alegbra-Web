/**
 * Shared Step Viewer (DESIGN §2): stage, controls, timeline, explanation panel,
 * aria-live narration, keyboard shortcuts, autoplay, keyed transitions.
 *
 *   const viewer = new StepViewer(root, { customRenderers: { 'vec-diagram': drawDiagram } });
 *   viewer.setSteps(steps);
 *
 * The viewer is a pure renderer of `steps[i]`; it never computes math.
 */
import { h, isEditableTarget, uid } from '../dom';
import { renderTex } from '../katex';
import { ICONS } from '../icons';
import { isReducedMotion, setReducedMotion } from '../theme';
import { ROLE_LABELS, type Step } from '../../steps/types';
import { animateStage, DURATIONS, snapshotStage, type TransitionMode } from './animate';
import { calloutElement, ensureSvgDefs, renderCallouts, renderChips, renderRichText, renderStageItems, rolesUsed, stripRichText } from './render';
import { Timeline } from './timeline';

export interface RenderContext {
  step: Step;
  index: number;
  mode: TransitionMode;
  reducedMotion: boolean;
  speed: number;
}

/**
 * Renders a CustomBlock's `data` into `container` (already emptied, keyed by block key).
 * May return a cleanup function, called before the next render.
 */
export type CustomRenderer = (container: HTMLElement, data: unknown, ctx: RenderContext) => void | (() => void);

export interface StepViewerOptions {
  customRenderers?: Record<string, CustomRenderer>;
  /** Register global keyboard shortcuts (DESIGN §2.8). Default true. */
  keyboard?: boolean;
  /** Called after every step change (used for URL state). */
  onStepChange?: (index: number, step: Step) => void;
  /** Heading level for the step title. Default 2. */
  headingLevel?: 2 | 3;
}

export const SPEEDS = [0.5, 1, 1.5, 2] as const;

let activeKeyboardViewer: StepViewer | null = null;

export class StepViewer {
  readonly root: HTMLElement;
  private steps: Step[] = [];
  private idx = 0;
  private playing = false;
  private playTimer: ReturnType<typeof setTimeout> | null = null;
  private narrationTimer: ReturnType<typeof setTimeout> | null = null;
  private running: Animation[] = [];
  private lastTransition = 0;
  private cleanups: (() => void)[] = [];
  private speedValue = 1;
  private readonly opts: StepViewerOptions;

  // DOM
  private readonly titleEl: HTMLElement;
  private readonly counterEl: HTMLElement;
  private readonly chipsEl: HTMLElement;
  private readonly stageEl: HTMLElement;
  private readonly calloutsEl: HTMLElement;
  private readonly legendEl: HTMLElement;
  private readonly liveEl: HTMLElement;
  private readonly btnFirst: HTMLButtonElement;
  private readonly btnPrev: HTMLButtonElement;
  private readonly btnPlay: HTMLButtonElement;
  private readonly btnNext: HTMLButtonElement;
  private readonly btnLast: HTMLButtonElement;
  private readonly btnMotion: HTMLButtonElement;
  private readonly speedGroup: HTMLElement;
  private readonly timeline: Timeline;
  private readonly explainTitle: HTMLElement;
  private readonly explainText: HTMLElement;
  private readonly explainMath: HTMLElement;
  private readonly explainCustom: HTMLElement;
  private readonly sofar: HTMLElement;
  private readonly why: HTMLDetailsElement;
  private readonly onKeyDown = (e: KeyboardEvent): void => this.handleKey(e);
  private readonly onMotionChange = (): void => this.syncMotionButton();
  private readonly onResize = (): void => this.syncScrollables();

  constructor(root: HTMLElement, options: StepViewerOptions = {}) {
    this.root = root;
    this.opts = options;
    ensureSvgDefs();
    root.classList.add('step-viewer');
    root.replaceChildren();
    const headingId = uid('step-title');
    root.setAttribute('aria-labelledby', headingId);

    this.titleEl = h(options.headingLevel === 3 ? 'h3' : 'h2', { class: 'step-viewer__title', id: headingId, tabindex: '-1' });
    this.counterEl = h('p', { class: 'step-counter' });
    this.chipsEl = h('div', { class: 'stage-chips-wrap' });
    this.stageEl = h('div', { class: 'stage', 'data-testid': 'stage', role: 'region', 'aria-label': 'Visualization stage' });
    this.calloutsEl = h('div', { class: 'stage-callouts' });
    this.legendEl = h('details', { class: 'role-legend' });
    this.liveEl = h('div', { class: 'sr-narration visually-hidden', 'aria-live': 'polite', 'aria-atomic': 'true' });

    const iconBtn = (label: string, icon: string, cls = 'btn btn--ghost btn--icon'): HTMLButtonElement => {
      const b = h('button', { class: cls, type: 'button', 'aria-label': label });
      b.innerHTML = icon;
      return b;
    };
    this.btnFirst = iconBtn('First step', ICONS.first);
    this.btnPrev = iconBtn('Previous step', ICONS.prev);
    this.btnPlay = iconBtn('Play', ICONS.play, 'btn btn--primary btn--icon step-controls__play');
    this.btnPlay.setAttribute('aria-pressed', 'false');
    this.btnNext = iconBtn('Next step', ICONS.next);
    this.btnLast = iconBtn('Last step', ICONS.last);
    this.btnFirst.addEventListener('click', () => this.userNav(() => this.first()));
    this.btnPrev.addEventListener('click', () => this.userNav(() => this.prev()));
    this.btnNext.addEventListener('click', () => this.userNav(() => this.next()));
    this.btnLast.addEventListener('click', () => this.userNav(() => this.last()));
    this.btnPlay.addEventListener('click', () => this.togglePlay());

    this.speedGroup = h('div', { class: 'segmented step-controls__speed', role: 'radiogroup', 'aria-label': 'Playback speed' });
    for (const s of SPEEDS) {
      const b = h('button', { class: 'segmented__option', type: 'button', role: 'radio', 'aria-checked': String(s === 1), 'data-speed': String(s), tabindex: s === 1 ? '0' : '-1' }, `${s}×`);
      b.addEventListener('click', () => this.setSpeed(s));
      this.speedGroup.append(b);
    }
    this.speedGroup.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      e.stopPropagation();
      this.stepSpeed(e.key === 'ArrowRight' ? 1 : -1);
      this.speedGroup.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
    });

    this.btnMotion = h('button', { class: 'btn btn--ghost step-controls__motion', type: 'button', 'aria-pressed': 'false' }, 'Reduce motion');
    this.btnMotion.addEventListener('click', () => setReducedMotion(!isReducedMotion()));

    const controls = h(
      'div',
      { class: 'step-controls', role: 'group', 'aria-label': 'Step controls' },
      h('div', { class: 'step-controls__nav' }, this.btnFirst, this.btnPrev, this.btnPlay, this.btnNext, this.btnLast),
      this.counterEl,
      h('div', { class: 'step-controls__extra' }, this.speedGroup, this.btnMotion),
    );

    this.timeline = new Timeline({ onJump: (i) => this.userNav(() => this.goTo(i)) });

    this.explainTitle = h('h3', { class: 'explain-panel__title' });
    this.explainText = h('p', { class: 'explain-panel__text' });
    this.explainMath = h('div', { class: 'explain-panel__math', role: 'region', 'aria-label': 'Formula for this step' });
    this.explainCustom = h('div', { class: 'explain-panel__custom' });
    this.sofar = h('div', { class: 'explain-panel__sofar', role: 'region', 'aria-label': 'Result so far' });
    this.why = h('details', { class: 'explain-why' }) as HTMLDetailsElement;
    const explain = h('section', { class: 'explain-panel', 'aria-label': 'Explanation' }, this.explainTitle, this.explainText, this.explainMath, this.explainCustom, this.sofar, this.why);

    root.append(
      h('div', { class: 'step-viewer__head' }, this.titleEl),
      this.chipsEl,
      this.stageEl,
      this.calloutsEl,
      this.legendEl,
      controls,
      this.timeline.el,
      explain,
      this.liveEl,
    );

    if (options.keyboard !== false) {
      if (activeKeyboardViewer) activeKeyboardViewer.detachKeyboard();
      document.addEventListener('keydown', this.onKeyDown);
      // eslint-disable-next-line @typescript-eslint/no-this-alias -- module-level registry of the keyboard owner
      activeKeyboardViewer = this;
    }
    window.addEventListener('la:motion', this.onMotionChange);
    window.addEventListener('resize', this.onResize);
    this.syncMotionButton();
    this.renderEmpty();
  }

  // ---- public API -----------------------------------------------------------

  get index(): number {
    return this.idx;
  }
  get length(): number {
    return this.steps.length;
  }
  get current(): Step | undefined {
    return this.steps[this.idx];
  }
  get speed(): number {
    return this.speedValue;
  }
  get isPlaying(): boolean {
    return this.playing;
  }

  /** Load a new step list and show `index` (default 0) without animation. */
  setSteps(steps: Step[], index = 0): void {
    this.pause();
    this.steps = steps;
    this.timeline.setSteps(steps);
    this.renderLegend();
    this.idx = clamp(index, 0, Math.max(steps.length - 1, 0));
    this.render('none');
  }

  /** Show an error/empty message in place of the stage. */
  showMessage(tone: 'info' | 'warning' | 'error', text: string): void {
    this.pause();
    this.steps = [];
    this.timeline.setSteps([]);
    this.renderEmpty(calloutElement(tone, text));
  }

  goTo(i: number, mode?: TransitionMode): void {
    if (this.steps.length === 0) return;
    const target = clamp(i, 0, this.steps.length - 1);
    if (target === this.idx && mode !== 'none') return;
    const m: TransitionMode = mode ?? (target === this.idx + 1 ? 'forward' : target === this.idx - 1 ? 'backward' : 'jump');
    this.idx = target;
    this.render(m);
  }
  next(): void {
    this.goTo(this.idx + 1, 'forward');
  }
  prev(): void {
    this.goTo(this.idx - 1, 'backward');
  }
  first(): void {
    this.goTo(0, 'jump');
  }
  last(): void {
    this.goTo(this.steps.length - 1, 'jump');
  }
  /** Jump to the first step of the next / previous timeline group. */
  nextGroup(): void {
    const g = this.steps[this.idx]?.group;
    let i = this.idx + 1;
    while (i < this.steps.length && this.steps[i]!.group === g) i++;
    if (i < this.steps.length) this.goTo(i, 'jump');
  }
  prevGroup(): void {
    let i = this.idx;
    const g = this.steps[i]?.group;
    while (i > 0 && this.steps[i - 1]!.group === g) i--;
    if (i === this.idx) {
      // Already at a group start: go to the start of the previous group.
      i = Math.max(0, i - 1);
      const pg = this.steps[i]?.group;
      while (i > 0 && this.steps[i - 1]!.group === pg) i--;
    }
    this.goTo(i, 'jump');
  }

  play(): void {
    if (this.steps.length === 0) return;
    if (this.idx >= this.steps.length - 1) this.goTo(0, 'jump');
    this.playing = true;
    this.syncPlayButton();
    this.scheduleNext();
  }
  pause(): void {
    this.playing = false;
    if (this.playTimer) clearTimeout(this.playTimer);
    this.playTimer = null;
    this.syncPlayButton();
  }
  togglePlay(): void {
    if (this.playing) this.pause();
    else this.play();
  }
  setSpeed(s: number): void {
    this.speedValue = s;
    this.speedGroup.querySelectorAll<HTMLElement>('[data-speed]').forEach((b) => {
      const on = Number(b.dataset['speed']) === s;
      b.setAttribute('aria-checked', String(on));
      b.tabIndex = on ? 0 : -1;
    });
    if (this.playing) this.scheduleNext();
  }
  focusTitle(): void {
    this.titleEl.focus();
  }
  destroy(): void {
    this.pause();
    this.detachKeyboard();
    window.removeEventListener('la:motion', this.onMotionChange);
    window.removeEventListener('resize', this.onResize);
    this.runCleanups();
  }

  // ---- internals -------------------------------------------------------------

  private detachKeyboard(): void {
    document.removeEventListener('keydown', this.onKeyDown);
    if (activeKeyboardViewer === this) activeKeyboardViewer = null;
  }

  private stepSpeed(dir: 1 | -1): void {
    const i = SPEEDS.indexOf(this.speedValue as (typeof SPEEDS)[number]);
    const next = SPEEDS[clamp((i < 0 ? 1 : i) + dir, 0, SPEEDS.length - 1)]!;
    this.setSpeed(next);
  }

  /** Manual navigation pauses autoplay (DESIGN §2.5). */
  private userNav(fn: () => void): void {
    this.pause();
    fn();
  }

  private scheduleNext(): void {
    if (this.playTimer) clearTimeout(this.playTimer);
    if (!this.playing) return;
    const dwell = (this.lastTransition * this.speedValue + DURATIONS.dwell) / this.speedValue;
    this.playTimer = setTimeout(() => {
      if (!this.playing) return;
      if (this.idx >= this.steps.length - 1) {
        this.pause();
        return;
      }
      this.next();
      if (this.idx >= this.steps.length - 1) this.pause();
      else this.scheduleNext();
    }, dwell);
  }

  private handleKey(e: KeyboardEvent): void {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    if (isEditableTarget(e.target)) return;
    if (document.querySelector('dialog[open]')) return;
    if (this.steps.length === 0) return;
    // Let focused widgets with their own arrow handling keep it.
    const t = e.target as HTMLElement | null;
    if (t && (t.closest('[role="slider"]') || t.closest('[role="radiogroup"]') || t.closest('[role="tablist"]'))) {
      if (['ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown'].includes(e.key)) return;
    }
    // A focused scrollable region keeps plain arrows/Home/End for native scrolling.
    if (t?.classList.contains('is-scrollable') && !e.shiftKey && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    const key = e.key;
    let handled = true;
    if ((key === 'ArrowRight' && e.shiftKey) || key === 'PageDown') this.userNav(() => this.nextGroup());
    else if ((key === 'ArrowLeft' && e.shiftKey) || key === 'PageUp') this.userNav(() => this.prevGroup());
    else if (key === 'ArrowRight' || key === 'l' || key === 'L') this.userNav(() => this.next());
    else if (key === 'ArrowLeft' || key === 'h' || key === 'H') this.userNav(() => this.prev());
    else if (key === ' ' || key === 'k' || key === 'K') {
      if (t && (t.tagName === 'BUTTON' || t.tagName === 'SUMMARY' || t.tagName === 'A') && key === ' ') return; // native activation
      this.togglePlay();
    } else if (key === 'Home') this.userNav(() => this.first());
    else if (key === 'End') this.userNav(() => this.last());
    else if (key === '+' || key === '=') this.stepSpeed(1);
    else if (key === '-' || key === '_') this.stepSpeed(-1);
    else if (key === 'm' || key === 'M') setReducedMotion(!isReducedMotion());
    else if (key === 'Escape') this.pause();
    else handled = false;
    if (handled) e.preventDefault();
  }

  private runCleanups(): void {
    for (const c of this.cleanups) c();
    this.cleanups = [];
  }

  private renderEmpty(message?: HTMLElement): void {
    this.runCleanups();
    this.titleEl.textContent = 'Nothing to show yet';
    this.counterEl.textContent = '';
    this.chipsEl.replaceChildren();
    this.stageEl.replaceChildren(...(message ? [message] : []));
    this.stageEl.className = 'stage stage--empty';
    this.calloutsEl.replaceChildren();
    this.explainTitle.textContent = '';
    this.explainText.textContent = '';
    this.explainMath.replaceChildren();
    this.explainCustom.replaceChildren();
    this.sofar.hidden = true;
    this.why.hidden = true;
    this.legendEl.hidden = true;
    this.syncButtons();
  }

  private renderLegend(): void {
    const roles = rolesUsed(this.steps).filter((r) => r !== 'zero');
    this.legendEl.hidden = roles.length === 0;
    const list = h('ul', { class: 'role-legend__list' });
    for (const r of roles) list.append(h('li', { class: 'role-legend__item' }, h('span', { class: `cell cell--${r} role-legend__swatch`, 'aria-hidden': 'true' }), ROLE_LABELS[r]));
    this.legendEl.replaceChildren(h('summary', {}, 'Legend'), list);
    if (typeof matchMedia === 'function' && !matchMedia('(max-width: 767px)').matches) (this.legendEl as HTMLDetailsElement).open = true;
  }

  private render(mode: TransitionMode): void {
    const step = this.steps[this.idx];
    if (!step) {
      this.renderEmpty();
      return;
    }
    // Never queue: finish running animations first (DESIGN §2.4).
    for (const a of this.running) a.finish();
    this.running = [];
    const reduced = isReducedMotion();
    const before = mode === 'none' ? null : snapshotStage(this.stageEl);
    this.runCleanups();

    const n = this.steps.length;
    this.titleEl.textContent = step.title;
    this.counterEl.textContent = `Step ${this.idx + 1} of ${n}`;

    // Stage
    this.stageEl.className = ['stage', step.layout ?? ''].filter(Boolean).join(' ');
    const items = renderStageItems(step);
    const ctx: RenderContext = { step, index: this.idx, mode, reducedMotion: reduced, speed: this.speedValue };
    const customStage: HTMLElement[] = [];
    const customExplain: HTMLElement[] = [];
    for (const block of step.custom ?? []) {
      const container = h('div', { class: `stage-custom stage-custom--${block.kind} stage__item`, 'data-custom-key': block.key });
      if (block.area) container.style.gridArea = block.area;
      const renderer = this.opts.customRenderers?.[block.kind];
      if (renderer) {
        const cleanup = renderer(container, block.data, ctx);
        if (typeof cleanup === 'function') this.cleanups.push(cleanup);
      } else {
        console.warn(`StepViewer: no custom renderer registered for "${block.kind}"`);
      }
      (block.placement === 'explain' ? customExplain : customStage).push(container);
    }
    this.stageEl.replaceChildren(...items, ...customStage);
    const chips = renderChips(step);
    this.chipsEl.replaceChildren(...(chips ? [chips] : []));
    this.calloutsEl.replaceChildren(...renderCallouts(step));
    this.stageEl.classList.toggle('is-final', !!step.final);

    // Explanation panel
    this.explainTitle.textContent = step.title;
    this.explainText.replaceChildren(renderRichText(step.explanation ?? step.narration));
    if (step.explanationTex) renderTex(this.explainMath, step.explanationTex, true);
    else this.explainMath.replaceChildren();
    this.explainCustom.replaceChildren(...customExplain);
    if (step.result) {
      this.sofar.hidden = false;
      const val = h('div', { class: 'explain-panel__sofar-value' });
      renderTex(val, step.result.tex, true);
      this.sofar.replaceChildren(h('p', { class: 'explain-panel__sofar-label' }, step.result.label), val);
    } else this.sofar.hidden = true;
    if (step.why) {
      this.why.hidden = false;
      this.why.replaceChildren(h('summary', {}, 'Why?'), h('p', {}, step.why));
    } else this.why.hidden = true;

    // Animate
    const { animations, duration } = animateStage(this.stageEl, before, { mode, reducedMotion: reduced, speed: this.speedValue });
    this.running = animations;
    this.lastTransition = duration;

    this.timeline.setCurrent(this.idx);
    this.syncButtons();
    this.syncScrollables();
    this.announce(step);
    this.opts.onStepChange?.(this.idx, step);
  }

  private announce(step: Step): void {
    const text = `Step ${this.idx + 1} of ${this.steps.length}. ${stripRichText(step.narration)}`;
    if (this.narrationTimer) clearTimeout(this.narrationTimer);
    const dwell = (this.lastTransition * this.speedValue + DURATIONS.dwell) / this.speedValue;
    if (this.playing && dwell < 800) {
      // Fast autoplay: announce only the step the user stops on (DESIGN §7.2).
      this.narrationTimer = setTimeout(() => (this.liveEl.textContent = text), 800);
    } else this.liveEl.textContent = text;
  }

  private syncButtons(): void {
    const n = this.steps.length;
    const atStart = n === 0 || this.idx === 0;
    const atEnd = n === 0 || this.idx >= n - 1;
    for (const b of [this.btnFirst, this.btnPrev]) setDisabled(b, atStart);
    for (const b of [this.btnNext, this.btnLast]) setDisabled(b, atEnd);
    setDisabled(this.btnPlay, n <= 1);
    this.syncPlayButton();
  }

  private syncPlayButton(): void {
    const atEnd = this.steps.length > 0 && this.idx >= this.steps.length - 1;
    if (this.playing) {
      this.btnPlay.innerHTML = ICONS.pause;
      this.btnPlay.setAttribute('aria-label', 'Pause');
    } else if (atEnd && this.steps.length > 1) {
      this.btnPlay.innerHTML = ICONS.replay;
      this.btnPlay.setAttribute('aria-label', 'Replay');
    } else {
      this.btnPlay.innerHTML = ICONS.play;
      this.btnPlay.setAttribute('aria-label', 'Play');
    }
    this.btnPlay.setAttribute('aria-pressed', String(this.playing));
    this.root.classList.toggle('is-playing', this.playing);
  }

  /**
   * axe scrollable-region-focusable (WCAG 2.1.1): regions that overflow horizontally become
   * keyboard-focusable (tabindex 0) so keyboard users can scroll them; others stay out of
   * the tab order.
   */
  private syncScrollables(): void {
    for (const el of [this.stageEl, this.explainMath, this.sofar]) {
      const scrollable = !el.hidden && el.scrollWidth > el.clientWidth + 1;
      el.classList.toggle('is-scrollable', scrollable);
      if (scrollable) el.tabIndex = 0;
      else el.removeAttribute('tabindex');
    }
  }

  private syncMotionButton(): void {
    this.btnMotion.setAttribute('aria-pressed', String(isReducedMotion()));
  }
}

/** aria-disabled keeps the button focusable so focus never drops (DESIGN §2.5). */
function setDisabled(b: HTMLButtonElement, disabled: boolean): void {
  b.setAttribute('aria-disabled', String(disabled));
  b.classList.toggle('is-disabled', disabled);
}

function clamp(x: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, x));
}
