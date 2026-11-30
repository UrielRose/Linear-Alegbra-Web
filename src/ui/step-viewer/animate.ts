/**
 * Keyed transitions between two rendered stages (DESIGN §2.4), using FLIP and the
 * Web Animations API. The stage is re-rendered from scratch for every step; before the
 * swap we snapshot each keyed element (rect, value, fill colour), after the swap we
 * animate the new elements from their old state.
 */

export const DURATIONS = {
  instant: 120,
  fast: 200,
  base: 480,
  slow: 560,
  dwell: 1400,
} as const;

export const EASE_STANDARD = 'cubic-bezier(0.2, 0, 0, 1)';
export const EASE_EMPHASIZED = 'cubic-bezier(0.3, 0, 0, 1)';

export type TransitionMode = 'forward' | 'backward' | 'jump' | 'none';

interface CellSnapshot {
  rect: DOMRect;
  value: string;
  background: string;
}

export interface StageSnapshot {
  cells: Map<string, CellSnapshot>;
  matrices: Map<string, DOMRect>;
  bands: Map<string, DOMRect>;
}

export function snapshotStage(stage: HTMLElement): StageSnapshot {
  const cells = new Map<string, CellSnapshot>();
  stage.querySelectorAll<HTMLElement>('[data-cell-key]').forEach((el) => {
    cells.set(el.dataset['cellKey']!, {
      rect: el.getBoundingClientRect(),
      value: el.querySelector('.cell__value')?.textContent ?? '',
      background: getComputedStyle(el).backgroundColor,
    });
  });
  const matrices = new Map<string, DOMRect>();
  stage.querySelectorAll<HTMLElement>('[data-matrix-key]').forEach((el) => matrices.set(el.dataset['matrixKey']!, el.getBoundingClientRect()));
  const bands = new Map<string, DOMRect>();
  stage.querySelectorAll<HTMLElement>('[data-band-key]').forEach((el) => bands.set(el.dataset['bandKey']!, el.getBoundingClientRect()));
  return { cells, matrices, bands };
}

export interface AnimateOptions {
  mode: TransitionMode;
  reducedMotion: boolean;
  /** Playback speed multiplier; durations are divided by it. */
  speed: number;
}

function canAnimate(el: Element): boolean {
  return typeof (el as HTMLElement).animate === 'function';
}

/**
 * Animate the freshly rendered `stage` from the `before` snapshot.
 * Returns the started animations (so callers can `finish()` them) and the total duration.
 */
export function animateStage(stage: HTMLElement, before: StageSnapshot | null, opts: AnimateOptions): { animations: Animation[]; duration: number } {
  const animations: Animation[] = [];
  if (!before || opts.mode === 'none' || !canAnimate(stage)) return { animations, duration: 0 };
  const k = 1 / Math.max(opts.speed, 0.25);
  const run = (el: Element, keyframes: Keyframe[], duration: number, easing = EASE_STANDARD, delay = 0): void => {
    if (duration <= 0 || !canAnimate(el)) return;
    animations.push((el as HTMLElement).animate(keyframes, { duration: duration * k, easing, delay: delay * k, fill: 'backwards' }));
  };

  // Jumps (timeline click/scrub, >1 step): one crossfade of the whole stage.
  if (opts.mode === 'jump') {
    run(stage, [{ opacity: 0.25 }, { opacity: 1 }], opts.reducedMotion ? DURATIONS.instant : DURATIONS.fast);
    return { animations, duration: DURATIONS.fast * k };
  }

  const backward = opts.mode === 'backward';
  const moveDur = backward ? DURATIONS.fast : DURATIONS.slow;
  const valueDur = backward ? DURATIONS.fast : DURATIONS.base;
  let maxDur = 0;

  stage.querySelectorAll<HTMLElement>('[data-cell-key]').forEach((el) => {
    const prev = before.cells.get(el.dataset['cellKey']!);
    const valueEl = el.querySelector<HTMLElement>('.cell__value');
    if (!prev) return;
    const now = el.getBoundingClientRect();
    const valueChanged = prev.value !== (valueEl?.textContent ?? '');
    const bg = getComputedStyle(el).backgroundColor;

    if (opts.reducedMotion) {
      // Reduced motion: no transforms; ≤120 ms opacity crossfade for value changes only.
      if (valueChanged && valueEl) run(valueEl, [{ opacity: 0 }, { opacity: 1 }], DURATIONS.instant);
      return;
    }
    if (bg !== prev.background) {
      run(el, [{ backgroundColor: prev.background }, { backgroundColor: bg }], DURATIONS.fast);
      maxDur = Math.max(maxDur, DURATIONS.fast);
    }
    const dx = prev.rect.left - now.left;
    const dy = prev.rect.top - now.top;
    const moved = Math.abs(dx) > 1 || Math.abs(dy) > 1;
    if (moved) {
      const sx = now.width > 0 ? prev.rect.width / now.width : 1;
      const sy = now.height > 0 ? prev.rect.height / now.height : 1;
      run(el, [{ transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})` }, { transform: 'none' }], moveDur, EASE_EMPHASIZED);
      maxDur = Math.max(maxDur, moveDur);
    }
    if (valueChanged && valueEl) {
      // Old value slides up and out; new value slides in from below.
      const ghost = valueEl.cloneNode() as HTMLElement;
      ghost.textContent = prev.value;
      ghost.classList.add('cell__value--ghost');
      el.append(ghost);
      const out = ghost.animate([{ transform: 'translateY(0)', opacity: 1 }, { transform: 'translateY(-8px)', opacity: 0 }], {
        duration: (valueDur / 2) * k,
        easing: EASE_EMPHASIZED,
        fill: 'forwards',
        delay: (moved ? moveDur / 2 : 0) * k,
      });
      out.finished.then(() => ghost.remove(), () => ghost.remove());
      animations.push(out);
      run(valueEl, [{ transform: 'translateY(8px)', opacity: 0 }, { transform: 'translateY(0)', opacity: 1 }], valueDur, EASE_EMPHASIZED, (moved ? moveDur / 2 : 0) + valueDur / 2);
      maxDur = Math.max(maxDur, (moved ? moveDur / 2 : 0) + valueDur);
    }
  });

  // New matrices fade + scale in.
  stage.querySelectorAll<HTMLElement>('[data-matrix-key]').forEach((el) => {
    if (before.matrices.has(el.dataset['matrixKey']!)) return;
    if (opts.reducedMotion) run(el, [{ opacity: 0 }, { opacity: 1 }], DURATIONS.instant);
    else {
      run(el, [{ opacity: 0, transform: 'scale(0.96)' }, { opacity: 1, transform: 'none' }], DURATIONS.base);
      maxDur = Math.max(maxDur, DURATIONS.base);
    }
  });

  // Bands slide to their new row / column.
  if (!opts.reducedMotion) {
    stage.querySelectorAll<HTMLElement>('[data-band-key]').forEach((el) => {
      const prev = before.bands.get(el.dataset['bandKey']!);
      if (!prev) return;
      const now = el.getBoundingClientRect();
      const dx = prev.left - now.left;
      const dy = prev.top - now.top;
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) run(el, [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], DURATIONS.base, EASE_EMPHASIZED);
    });
  }

  return { animations, duration: Math.min(maxDur, 900) * k };
}
