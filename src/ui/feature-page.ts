/**
 * Feature page shell (DESIGN §1.3). Every feature page calls `mountFeaturePage(config)`
 * from its `src/features/<id>/page.ts`; the shell wires chrome, matrix inputs, presets,
 * options, method tabs, the Visualize button, URL state and the shared Step Viewer.
 *
 * A feature only supplies: input specs, presets, options, and a pure `compute` function
 * returning `Step[]` (plus optional custom stage renderers).
 */
import type { Fraction } from '../core/rational';
import type { ComputeResult } from '../steps/types';
import { mountChrome } from './chrome';
import { h, uid } from './dom';
import { getFeature, nextFeature, SITE_NAME, type FeatureId } from './features';
import { MatrixInput, type MatrixInputOptions } from './matrix-input';
import { StepViewer, calloutElement, type CustomRenderer } from './step-viewer';
import { decodeMatrix, encodeMatrix, readQuery, readStep, writeQuery, writeStep } from './url-state';

export interface InputSpec {
  /** Key used in compute input, URL and presets, e.g. "A". */
  key: string;
  options: Omit<MatrixInputOptions, 'name' | 'onChange'> & { name?: string };
}

export interface Preset {
  id: string;
  /** Named by what it teaches (DESIGN §5.5). */
  label: string;
  values: Record<string, string[][]>;
  options?: Record<string, string>;
}

export interface OptionSpec {
  name: string;
  label: string;
  type: 'select' | 'checkbox';
  /** For selects (can be replaced at runtime with `page.setOptionChoices`). */
  choices?: { value: string; label: string }[];
  /**
   * Default value ('true'/'false' for checkboxes), or a function of the current input sizes.
   * A computed default is re-evaluated whenever an input changes size (typing a size, Random,
   * loading a preset or a URL) for as long as the option is "automatic": it stops following
   * the inputs once the user, a preset or the URL sets it explicitly, and becomes automatic
   * again when a preset that does not mention it is loaded.
   */
  default: string | ((sizes: InputSizes) => string);
  hint?: string;
}

/** Current size of every matrix input, by input key. */
export type InputSizes = Record<string, { rows: number; cols: number }>;

export interface TabsSpec {
  /** Option name the tabs control (shares the options map), e.g. "method". */
  name: string;
  label: string;
  items: { value: string; label: string }[];
  default: string;
}

export interface ComputeContext {
  matrices: Record<string, Fraction[][]>;
  options: Record<string, string>;
}

export interface FeaturePageConfig {
  id: FeatureId;
  /** One-line intro under the H1. */
  intro: string;
  inputs: InputSpec[];
  presets: Preset[];
  options?: OptionSpec[];
  tabs?: TabsSpec;
  /** Scope note under the inputs (e.g. Jordan's rational-eigenvalue note). */
  scopeNote?: string;
  /** Pure: must not touch the DOM. */
  compute: (ctx: ComputeContext) => ComputeResult;
  customRenderers?: Record<string, CustomRenderer>;
  /** Hook for feature-specific wiring (extra buttons, size-limit changes, CTAs). */
  setup?: (page: FeaturePage) => void;
  /**
   * Called after an option (or tab) value actually changes, whatever the source (user,
   * preset, URL, computed default). Use it for dependent UI such as size limits
   * (`page.inputs.A.setLimits`) or dynamic choices (`page.setOptionChoices`).
   * Calling `page.setOption` from here is allowed; unchanged values do not re-trigger it.
   */
  onOptionChange?: (name: string, value: string, page: FeaturePage) => void;
}

export interface FeaturePage {
  config: FeaturePageConfig;
  viewer: StepViewer;
  inputs: Record<string, MatrixInput>;
  /** Current option values (including tabs). */
  options: Record<string, string>;
  /** Set an option explicitly (it stops following a computed default). */
  setOption(name: string, value: string): void;
  /** Replace a select option's choices; keeps the value if still valid, else picks the first. */
  setOptionChoices(name: string, choices: { value: string; label: string }[]): void;
  /** Current input sizes. */
  sizes(): InputSizes;
  /** Validate, compute and show steps. Returns false when inputs are invalid. */
  visualize(opts?: { focus?: boolean; step?: number }): boolean;
  loadPreset(id: string): void;
  /** Region below the Visualize button for feature extras (e.g. "Try B·A"). */
  extrasEl: HTMLElement;
  /** Region in the input panel for whole-matrix errors. */
  showInputError(message: string | null): void;
  /** Called after every successful compute (for feature CTAs). */
  onComputed: ((result: ComputeResult) => void)[];
}

export function mountFeaturePage(config: FeaturePageConfig, root: HTMLElement = document.getElementById('app') ?? document.body): FeaturePage {
  const feature = getFeature(config.id);
  document.title = `${feature.title} — ${SITE_NAME}`;
  mountChrome({ current: config.id, mainId: 'main', skipLabel: 'Skip to visualization' });

  const main = h('main', { class: 'feature-page', id: 'main', tabindex: '-1' });
  root.replaceChildren(main);

  // ---- page head + tabs -------------------------------------------------------
  const options: Record<string, string> = {};
  // Static defaults now; computed defaults are applied once the inputs exist.
  const autoOptions = new Set<string>();
  for (const o of config.options ?? []) {
    if (typeof o.default === 'function') autoOptions.add(o.name);
    else options[o.name] = o.default;
  }
  if (config.tabs) options[config.tabs.name] = config.tabs.default;

  const head = h('div', { class: 'page-head' }, h('h1', {}, feature.title), h('p', { class: 'page-head__intro' }, config.intro));
  let tabButtons: HTMLButtonElement[] = [];
  if (config.tabs) {
    const tabs = config.tabs;
    const list = h('div', { class: 'tabs', role: 'tablist', 'aria-label': tabs.label });
    tabButtons = tabs.items.map((item) => {
      const b = h('button', { class: 'tabs__tab', role: 'tab', type: 'button', id: uid('tab'), 'data-value': item.value, 'aria-controls': 'viewer' }, item.label) as HTMLButtonElement;
      b.addEventListener('click', () => {
        page.setOption(tabs.name, item.value);
        page.visualize({ focus: false });
      });
      return b;
    });
    list.addEventListener('keydown', (e) => {
      const i = tabButtons.findIndex((b) => b === document.activeElement);
      if (i < 0) return;
      let j: number;
      if (e.key === 'ArrowRight') j = (i + 1) % tabButtons.length;
      else if (e.key === 'ArrowLeft') j = (i - 1 + tabButtons.length) % tabButtons.length;
      else if (e.key === 'Home') j = 0;
      else if (e.key === 'End') j = tabButtons.length - 1;
      else return;
      e.preventDefault();
      tabButtons[j]!.focus();
      tabButtons[j]!.click();
    });
    list.append(...tabButtons);
    head.append(list);
  }

  // ---- input panel ------------------------------------------------------------
  const inputs: Record<string, MatrixInput> = {};
  const panel = h('section', { class: 'input-panel', 'aria-label': 'Input' });
  // Filled in once the buttons exist (inputs may fire onChange before that).
  const btns: { visualize?: HTMLButtonElement; stale?: HTMLButtonElement } = {};
  const markStale = (): void => {
    if (viewer.length > 0) stageWrap.classList.add('is-stale');
    syncVisualizeEnabled();
  };
  /**
   * PRD UX-AC-03: Visualize is disabled while any cell is invalid. Uses aria-disabled so the
   * button stays focusable; activating it anyway moves focus to the first invalid cell
   * (DESIGN §5.4).
   */
  function syncVisualizeEnabled(): void {
    const visualizeBtnEl = btns.visualize;
    if (!visualizeBtnEl) return;
    const invalid = Object.values(inputs).some((mi) => !mi.isValid());
    visualizeBtnEl.setAttribute('aria-disabled', String(invalid));
    visualizeBtnEl.classList.toggle('is-disabled', invalid);
    visualizeBtnEl.title = invalid ? 'Fix the highlighted entries first' : '';
    btns.stale?.setAttribute('aria-disabled', String(invalid));
  }
  for (const spec of config.inputs) {
    const mi = new MatrixInput({
      ...spec.options,
      name: spec.options.name ?? spec.key,
      onChange: markStale,
      onResize: (r, c) => {
        spec.options.onResize?.(r, c);
        applyComputedDefaults();
      },
    });
    inputs[spec.key] = mi;
    panel.append(mi.el);
  }

  const sizes = (): InputSizes => Object.fromEntries(Object.entries(inputs).map(([k, mi]) => [k, { rows: mi.rows, cols: mi.cols }]));
  let applyOption: (name: string, value: string) => void = (name, value) => {
    options[name] = value;
  };
  function applyComputedDefaults(): void {
    for (const o of config.options ?? []) {
      if (typeof o.default === 'function' && autoOptions.has(o.name)) applyOption(o.name, o.default(sizes()));
    }
  }
  applyComputedDefaults();

  // Presets
  const presetSelect = h('select', { class: 'preset-menu__select', id: uid('preset') }) as HTMLSelectElement;
  presetSelect.append(h('option', { value: '' }, 'Choose a preset…'));
  for (const p of config.presets) presetSelect.append(h('option', { value: p.id }, p.label));
  presetSelect.addEventListener('change', () => {
    if (presetSelect.value) page.loadPreset(presetSelect.value);
  });
  panel.prepend(h('div', { class: 'preset-menu' }, h('label', { for: presetSelect.id }, 'Presets'), presetSelect));

  // Options
  const optionControls: Record<string, HTMLInputElement | HTMLSelectElement> = {};
  if (config.options?.length) {
    const box = h('fieldset', { class: 'input-options' }, h('legend', {}, 'Options'));
    for (const o of config.options) {
      const id = uid('opt');
      if (o.type === 'checkbox') {
        const cb = h('input', { type: 'checkbox', id }) as HTMLInputElement;
        cb.checked = options[o.name] === 'true';
        cb.addEventListener('change', () => {
          page.setOption(o.name, String(cb.checked));
          markStale();
        });
        optionControls[o.name] = cb;
        box.append(h('div', { class: 'input-options__row input-options__row--check' }, cb, h('label', { for: id }, o.label)));
      } else {
        const sel = h('select', { id }) as HTMLSelectElement;
        for (const c of o.choices ?? []) sel.append(h('option', { value: c.value }, c.label));
        sel.value = options[o.name] ?? '';
        sel.addEventListener('change', () => {
          page.setOption(o.name, sel.value);
          markStale();
        });
        optionControls[o.name] = sel;
        box.append(h('div', { class: 'input-options__row' }, h('label', { for: id }, o.label), sel));
      }
      if (o.hint) box.append(h('p', { class: 'input-options__hint' }, o.hint));
    }
    panel.append(box);
  }
  if (config.scopeNote) panel.append(h('p', { class: 'input-panel__note' }, config.scopeNote));

  const inputError = h('div', { class: 'input-panel__error' });
  const visualizeBtn = h('button', { class: 'btn btn--primary btn--block', type: 'button', 'data-testid': 'visualize' }, 'Visualize ▶');
  btns.visualize = visualizeBtn;
  const assertive = h('div', { class: 'visually-hidden', 'aria-live': 'assertive' });
  const extrasEl = h('div', { class: 'input-panel__extras' });
  panel.append(inputError, visualizeBtn, extrasEl, assertive);

  // ---- viewer -------------------------------------------------------------------
  const viewerEl = h('section', { id: 'viewer', 'aria-label': 'Step-by-step visualization' });
  const staleBtn = h('button', { class: 'btn btn--primary', type: 'button' }, 'Matrix changed — press Visualize');
  btns.stale = staleBtn;
  const staleOverlay = h('div', { class: 'stage-stale' }, staleBtn);
  const stageWrap = h('div', { class: 'viewer-wrap' }, viewerEl, staleOverlay);
  staleBtn.addEventListener('click', () => page.visualize());

  const next = nextFeature(config.id);
  const footerNav = next ? h('nav', { class: 'next-topic', 'aria-label': 'Next topic' }, h('a', { href: next.href }, `Next topic: ${next.title} →`)) : null;

  main.append(head, h('div', { class: 'feature-page__body' }, panel, stageWrap));
  if (footerNav) main.append(footerNav);

  const viewer = new StepViewer(viewerEl, {
    customRenderers: config.customRenderers ?? {},
    onStepChange: (i) => writeStep(i),
  });

  // ---- behaviour ----------------------------------------------------------------
  const syncTabs = (): void => {
    if (!config.tabs) return;
    for (const b of tabButtons) {
      const on = b.dataset['value'] === options[config.tabs.name];
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
    }
  };

  const page: FeaturePage = {
    config,
    viewer,
    inputs,
    options,
    extrasEl,
    onComputed: [],
    setOption(name, value) {
      autoOptions.delete(name);
      applyOption(name, value);
    },
    setOptionChoices(name, choices) {
      const sel = optionControls[name];
      if (!(sel instanceof HTMLSelectElement)) return;
      sel.replaceChildren(...choices.map((c) => h('option', { value: c.value }, c.label)));
      const cur = options[name];
      const next = choices.some((c) => c.value === cur) ? cur! : (choices[0]?.value ?? '');
      sel.value = next;
      if (next !== cur) applyOption(name, next);
    },
    sizes,
    showInputError(message) {
      inputError.replaceChildren(...(message ? [calloutElement('error', message)] : []));
    },
    visualize({ focus = true, step } = {}) {
      const matrices: Record<string, Fraction[][]> = {};
      let invalid = 0;
      for (const [key, mi] of Object.entries(inputs)) {
        const r = mi.validate();
        if (r.ok) matrices[key] = r.matrix;
        else invalid += r.errors.length;
      }
      if (invalid > 0) {
        assertive.textContent = `${invalid} ${invalid === 1 ? 'entry needs' : 'entries need'} fixing.`;
        Object.values(inputs).find((mi) => !mi.read().ok)?.focusFirstInvalid();
        return false;
      }
      page.showInputError(null);
      let result: ComputeResult;
      try {
        result = config.compute({ matrices, options: { ...options } });
      } catch (err) {
        console.error(err);
        result = { ok: false, message: 'Something went wrong while computing the steps. Try a preset or a smaller matrix.' };
      }
      stageWrap.classList.remove('is-stale');
      if (result.ok) {
        viewer.setSteps(result.steps, step ?? 0);
        if (focus) viewer.focusTitle();
      } else {
        page.showInputError(result.message);
        viewer.showMessage('info', result.detail ?? 'Fix the input above to see the steps.');
      }
      const params: Record<string, string> = {};
      for (const [key, mi] of Object.entries(inputs)) params[key] = encodeMatrix(mi.getRaw());
      Object.assign(params, options);
      writeQuery(params);
      for (const cb of page.onComputed) cb(result);
      return true;
    },
    loadPreset(id) {
      const p = config.presets.find((x) => x.id === id);
      if (!p) return;
      // Options the preset does not mention go back to following their computed default.
      for (const o of config.options ?? []) if (typeof o.default === 'function' && !(o.name in (p.options ?? {}))) autoOptions.add(o.name);
      for (const [name, value] of Object.entries(p.options ?? {})) page.setOption(name, value);
      for (const [key, vals] of Object.entries(p.values)) inputs[key]?.setValues(vals);
      applyComputedDefaults();
      presetSelect.value = id;
      page.visualize({ focus: false });
    },
  };

  applyOption = (name, value) => {
    const changed = options[name] !== value;
    options[name] = value;
    const ctl = optionControls[name];
    if (ctl instanceof HTMLInputElement) ctl.checked = value === 'true';
    else if (ctl) ctl.value = value;
    syncTabs();
    if (changed) config.onOptionChange?.(name, value, page);
  };
  syncTabs();
  config.setup?.(page);
  // Let dependent UI (size limits, choices) reflect the initial option values.
  for (const [name, value] of Object.entries(options)) config.onOptionChange?.(name, value, page);
  visualizeBtn.addEventListener('click', () => page.visualize());

  // ---- initial state: URL → else first preset ------------------------------------
  const q = readQuery();
  const initialStep = readStep();
  let fromUrl = false;
  for (const spec of config.inputs) {
    const m = decodeMatrix(q.get(spec.key));
    if (m) {
      inputs[spec.key]!.setValues(m);
      fromUrl = true;
    }
  }
  for (const name of Object.keys(options)) {
    const v = q.get(name);
    if (v !== null) page.setOption(name, v);
  }
  if (fromUrl) {
    const ok = page.visualize({ focus: false, step: initialStep ?? 0 });
    if (!ok) {
      const first = config.presets[0];
      if (first) page.loadPreset(first.id);
      extrasEl.prepend(calloutElement('info', 'The link contained an invalid matrix, so a preset was loaded instead.'));
    }
  } else if (config.presets[0]) {
    const s = readStep(); // read before loadPreset rewrites the hash
    page.loadPreset(config.presets[0].id);
    if (s !== null) viewer.goTo(s, 'none');
  }
  stageWrap.classList.remove('is-stale');
  syncVisualizeEnabled();
  return page;
}

/** Placeholder page for features not implemented yet (foundation stubs). */
export function mountComingSoon(id: FeatureId, root: HTMLElement = document.getElementById('app') ?? document.body): void {
  const feature = getFeature(id);
  document.title = `${feature.title} — ${SITE_NAME}`;
  mountChrome({ current: id, mainId: 'main' });
  const next = nextFeature(id);
  const main = h(
    'main',
    { class: 'feature-page feature-page--soon', id: 'main', tabindex: '-1' },
    h('div', { class: 'page-head' }, h('h1', {}, feature.title), h('p', { class: 'page-head__intro' }, feature.description)),
    calloutElement('info', 'Coming soon: this visualization is being built.'),
    next ? h('nav', { class: 'next-topic', 'aria-label': 'Next topic' }, h('a', { href: next.href }, `Next topic: ${next.title} →`)) : null,
  );
  root.replaceChildren(main);
}
