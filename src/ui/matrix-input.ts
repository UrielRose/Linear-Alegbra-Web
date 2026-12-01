/**
 * Matrix Input component (DESIGN §5, PRD UX-03): editable grid with size steppers,
 * validation, arrow-key navigation, paste, Random / Clear / Identity.
 */
import { Fraction, parseEntry, DEFAULT_ENTRY_LIMITS, ENTRY_HINT, type EntryLimits } from '../core/rational';
import { h, uid } from './dom';
import { isReducedMotion } from './theme';

export interface MatrixInputOptions {
  /** Matrix name, e.g. "A" (used in labels: "A row 2 column 3"). */
  name: string;
  rows: number;
  cols: number;
  minRows?: number;
  maxRows?: number;
  minCols?: number;
  maxCols?: number;
  /** Square matrices: one "Size n×n" stepper. */
  square?: boolean;
  rowsLabel?: string;
  colsLabel?: string;
  limits?: EntryLimits;
  /** Show the Identity button (default: square). */
  identityButton?: boolean;
  /** Custom randomiser (default: integers in [−5, 5]). */
  random?: (rows: number, cols: number) => string[][];
  /** Called whenever values or size change (debounce-free). */
  onChange?: () => void;
  /** Called when the size changes (after the grid is rebuilt). */
  onResize?: (rows: number, cols: number) => void;
  /** Extra note under the grid (defaults to the accepted-syntax hint). */
  hint?: string;
  /**
   * Shown (as visible text under the size steppers and as the + buttons' tooltip) while the
   * input is at its maximum size, e.g. "Jordan form supports up to 4×4." (PRD F4 edge case).
   */
  limitNote?: string;
}

export interface CellError {
  row: number;
  col: number;
  message: string;
}

export type ReadResult = { ok: true; matrix: Fraction[][] } | { ok: false; errors: CellError[] };

export function defaultRandom(rows: number, cols: number): string[][] {
  return Array.from({ length: rows }, () => Array.from({ length: cols }, () => String(Math.floor(Math.random() * 11) - 5)));
}

/**
 * Parse pasted text into a grid: rows separated by newlines or ';', cells by
 * whitespace, ',' or tabs. Brackets are ignored ("[[1,2],[3,4]]" works too).
 */
export function parsePastedGrid(text: string): string[][] {
  const cleaned = text.replace(/\]\s*,\s*\[/g, ';').replace(/[[\]]/g, ' ');
  return cleaned
    .split(/[\n;]+/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((line) => line.split(/[\s,\t]+/).filter((c) => c.length > 0));
}

export class MatrixInput {
  readonly el: HTMLElement;
  private readonly opts: Required<Pick<MatrixInputOptions, 'minRows' | 'maxRows' | 'minCols' | 'maxCols'>> & MatrixInputOptions;
  private r: number;
  private c: number;
  private values: string[][];
  private inputs: HTMLInputElement[][] = [];
  private readonly gridEl: HTMLElement;
  private readonly errorEl: HTMLElement;
  private readonly limitEl: HTMLElement;
  private readonly rowsOut: HTMLOutputElement;
  private readonly colsOut: HTMLOutputElement | null;
  private readonly errorId = uid('mi-err');
  private readonly limits: EntryLimits;

  constructor(options: MatrixInputOptions) {
    this.opts = { minRows: 1, maxRows: 5, minCols: 1, maxCols: 5, ...options };
    this.limits = options.limits ?? DEFAULT_ENTRY_LIMITS;
    this.r = options.rows;
    this.c = options.square ? options.rows : options.cols;
    this.values = Array.from({ length: this.r }, () => Array.from({ length: this.c }, () => '0'));

    this.el = h('div', { class: 'matrix-input', 'data-matrix-input': options.name });
    const title = h('div', { class: 'matrix-input__title' }, h('span', { class: 'matrix-input__name' }, options.name));
    const tools = h('div', { class: 'matrix-input__tools' });
    const randomBtn = h('button', { class: 'btn btn--ghost btn--sm', type: 'button', 'aria-label': `Fill ${options.name} with random values` }, 'Random');
    randomBtn.addEventListener('click', () => this.randomize());
    const clearBtn = h('button', { class: 'btn btn--ghost btn--sm', type: 'button', 'aria-label': `Clear ${options.name}` }, 'Clear');
    clearBtn.addEventListener('click', () => this.clear());
    tools.append(randomBtn, clearBtn);
    if (options.identityButton ?? options.square) {
      const idBtn = h('button', { class: 'btn btn--ghost btn--sm', type: 'button', 'aria-label': `Set ${options.name} to the identity matrix` }, 'Identity');
      idBtn.addEventListener('click', () => this.identity());
      tools.append(idBtn);
    }
    title.append(tools);

    const sizeRow = h('div', { class: 'matrix-input__size' });
    const rowsStepper = this.stepper(options.square ? 'Size' : (options.rowsLabel ?? 'Rows'), (d) =>
      options.square ? this.setSize(this.r + d, this.r + d) : this.setSize(this.r + d, this.c),
    );
    this.rowsOut = rowsStepper.out;
    sizeRow.append(rowsStepper.el);
    if (!options.square) {
      const colsStepper = this.stepper(options.colsLabel ?? 'Columns', (d) => this.setSize(this.r, this.c + d));
      this.colsOut = colsStepper.out;
      sizeRow.append(h('span', { class: 'matrix-input__times', 'aria-hidden': 'true' }, '×'), colsStepper.el);
    } else this.colsOut = null;

    this.gridEl = h('div', { class: 'matrix-input__grid matrix', role: 'group', 'aria-label': `Matrix ${options.name} entries` });
    this.errorEl = h('p', { class: 'matrix-input__error', id: this.errorId, hidden: true });
    this.limitEl = h('p', { class: 'matrix-input__limit', hidden: true, 'aria-live': 'polite' });
    const hint = h('p', { class: 'matrix-input__hint' }, options.hint ?? ENTRY_HINT);
    this.el.append(title, sizeRow, this.limitEl, h('div', { class: 'matrix-input__scroll' }, this.gridEl), this.errorEl, hint);
    this.rebuild();
  }

  get rows(): number {
    return this.r;
  }
  get cols(): number {
    return this.c;
  }
  get name(): string {
    return this.opts.name;
  }

  /** Change size limits (e.g. cofactor 4×4 vs row reduction 5×5); clamps the current size. */
  setLimits(limits: { minRows?: number; maxRows?: number; minCols?: number; maxCols?: number; limitNote?: string }): void {
    Object.assign(this.opts, limits);
    this.setSize(this.r, this.c);
    this.syncSteppers();
  }

  setSize(rows: number, cols: number): void {
    const nr = clamp(rows, this.opts.minRows, this.opts.maxRows);
    const nc = this.opts.square ? nr : clamp(cols, this.opts.minCols, this.opts.maxCols);
    if (nr === this.r && nc === this.c) {
      this.syncSteppers();
      return;
    }
    this.captureValues();
    // Preserve the top-left block; new cells hold 0 (DESIGN §5.2).
    this.values = Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => this.values[i]?.[j] ?? '0'));
    this.r = nr;
    this.c = nc;
    this.rebuild();
    this.opts.onResize?.(nr, nc);
    this.opts.onChange?.();
  }

  /** Set values (resizes to fit, within limits). Accepts strings or Fractions. */
  setValues(values: readonly (readonly (string | Fraction)[])[]): void {
    const [oldR, oldC] = [this.r, this.c];
    const rows = values.length;
    const cols = values[0]?.length ?? 0;
    this.values = values.map((r) => r.map((v) => (typeof v === 'string' ? v : v.toString())));
    this.r = clamp(rows, this.opts.minRows, this.opts.maxRows);
    this.c = this.opts.square ? this.r : clamp(cols, this.opts.minCols, this.opts.maxCols);
    this.values = Array.from({ length: this.r }, (_, i) => Array.from({ length: this.c }, (_, j) => this.values[i]?.[j] ?? '0'));
    this.rebuild();
    if (this.r !== oldR || this.c !== oldC) this.opts.onResize?.(this.r, this.c);
    this.opts.onChange?.();
  }

  /** Raw strings as typed. */
  getRaw(): string[][] {
    this.captureValues();
    return this.values.map((r) => [...r]);
  }

  /** Parse all cells without touching the UI. */
  read(): ReadResult {
    const raw = this.getRaw();
    const errors: CellError[] = [];
    const matrix = raw.map((row, i) =>
      row.map((text, j) => {
        const r = parseEntry(text, this.limits);
        if (r.ok) return r.value;
        errors.push({ row: i, col: j, message: r.error });
        return Fraction.ZERO;
      }),
    );
    return errors.length ? { ok: false, errors } : { ok: true, matrix };
  }

  /** Validate every cell, mark invalid ones, show the message. Returns the read result. */
  validate(): ReadResult {
    const res = this.read();
    this.inputs.forEach((row, i) => row.forEach((inp, j) => this.markCell(inp, res.ok ? null : (res.errors.find((e) => e.row === i && e.col === j) ?? null))));
    this.renderErrors(res.ok ? [] : res.errors);
    return res;
  }

  focusFirstInvalid(): void {
    this.el.querySelector<HTMLInputElement>('input[aria-invalid="true"]')?.focus();
  }
  focusCell(i: number, j: number): void {
    const inp = this.inputs[i]?.[j];
    if (inp) {
      inp.focus();
      inp.select();
    }
  }

  clear(): void {
    this.values = this.values.map((r) => r.map(() => ''));
    this.rebuild();
    this.opts.onChange?.();
    this.focusCell(0, 0);
  }
  identity(): void {
    this.values = this.values.map((r, i) => r.map((_, j) => (i === j ? '1' : '0')));
    this.rebuild();
    this.opts.onChange?.();
  }
  randomize(): void {
    this.values = (this.opts.random ?? defaultRandom)(this.r, this.c);
    this.rebuild();
    if (!isReducedMotion()) {
      this.inputs.flat().forEach((inp, k) => inp.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 120, delay: k * 15, fill: 'backwards' }));
    }
    this.opts.onChange?.();
  }

  // ---- internals -------------------------------------------------------------

  /**
   * Rename the size steppers at runtime, e.g. Gram–Schmidt's "Dimension n" / "Number of
   * vectors k" when the "vectors as rows" option swaps their meaning.
   */
  setLabels(labels: { rows?: string; cols?: string }): void {
    const groups = this.el.querySelectorAll<HTMLElement>('.size-stepper');
    const apply = (g: HTMLElement | undefined, label: string | undefined): void => {
      if (!g || !label) return;
      g.setAttribute('aria-label', label);
      g.querySelector('.size-stepper__label')!.textContent = label;
      const [minus, plus] = g.querySelectorAll('button');
      minus?.setAttribute('aria-label', `Decrease ${label.toLowerCase()}`);
      plus?.setAttribute('aria-label', `Increase ${label.toLowerCase()}`);
    };
    apply(groups[0], labels.rows);
    apply(groups[1], labels.cols);
  }

  /** True when every cell parses (no UI side effects). */
  isValid(): boolean {
    return this.read().ok;
  }

  private stepper(label: string, onStep: (delta: number) => void): { el: HTMLElement; out: HTMLOutputElement } {
    const minus = h('button', { class: 'btn btn--secondary btn--icon btn--sm', type: 'button', 'aria-label': `Decrease ${label.toLowerCase()}` }, '−');
    const plus = h('button', { class: 'btn btn--secondary btn--icon btn--sm', type: 'button', 'aria-label': `Increase ${label.toLowerCase()}` }, '+');
    const out = h('output', { class: 'size-stepper__value', 'aria-live': 'polite' }) as HTMLOutputElement;
    minus.addEventListener('click', () => onStep(-1));
    plus.addEventListener('click', () => onStep(1));
    const el = h('div', { class: 'size-stepper', role: 'group', 'aria-label': label }, h('span', { class: 'size-stepper__label' }, label), minus, out, plus);
    return { el, out };
  }

  private syncSteppers(): void {
    this.rowsOut.textContent = this.opts.square ? `${this.r}×${this.r}` : String(this.r);
    if (this.colsOut) this.colsOut.textContent = String(this.c);
    const [rowsGroup, colsGroup] = this.el.querySelectorAll<HTMLElement>('.size-stepper');
    const setBtns = (g: HTMLElement | undefined, v: number, min: number, max: number): void => {
      if (!g) return;
      const [minus, plus] = g.querySelectorAll('button');
      if (minus) minus.disabled = v <= min;
      if (plus) {
        plus.disabled = v >= max;
        if (plus.disabled && this.opts.limitNote) plus.title = this.opts.limitNote;
        else plus.removeAttribute('title');
      }
    };
    setBtns(rowsGroup, this.r, this.opts.minRows, this.opts.maxRows);
    setBtns(colsGroup, this.c, this.opts.minCols, this.opts.maxCols);
    const atMax = this.r >= this.opts.maxRows || (!this.opts.square && this.c >= this.opts.maxCols);
    this.limitEl.hidden = !(atMax && this.opts.limitNote);
    this.limitEl.textContent = atMax && this.opts.limitNote ? this.opts.limitNote : '';
  }

  private captureValues(): void {
    this.inputs.forEach((row, i) => row.forEach((inp, j) => (this.values[i]![j] = inp.value)));
  }

  private rebuild(): void {
    this.gridEl.replaceChildren();
    this.gridEl.style.setProperty('--cols', String(this.c));
    this.gridEl.style.setProperty('--rows', String(this.r));
    this.inputs = this.values.map((row, i) =>
      row.map((v, j) => {
        const inp = h('input', {
          class: 'matrix-input__cell',
          type: 'text',
          inputmode: 'decimal',
          autocomplete: 'off',
          spellcheck: 'false',
          'aria-label': `${this.opts.name} row ${i + 1} column ${j + 1}`,
          'data-row': i,
          'data-col': j,
        }) as HTMLInputElement;
        inp.value = v;
        this.wireCell(inp, i, j);
        this.gridEl.append(inp);
        return inp;
      }),
    );
    this.renderErrors([]);
    this.syncSteppers();
  }

  private wireCell(inp: HTMLInputElement, i: number, j: number): void {
    inp.addEventListener('focus', () => inp.select());
    inp.addEventListener('input', () => {
      this.values[i]![j] = inp.value;
      // Only clear an existing error once valid (don't nag mid-typing).
      if (inp.getAttribute('aria-invalid') === 'true' && parseEntry(inp.value, this.limits).ok) {
        this.markCell(inp, null);
        this.refreshErrorSummary();
      }
      this.opts.onChange?.();
    });
    inp.addEventListener('blur', () => {
      const r = parseEntry(inp.value, this.limits);
      if (r.ok) {
        const normalized = r.value.toString();
        if (normalized !== inp.value.trim()) {
          inp.value = normalized;
          this.values[i]![j] = normalized;
          inp.classList.add('is-normalized');
          setTimeout(() => inp.classList.remove('is-normalized'), 200);
          this.opts.onChange?.();
        }
        this.markCell(inp, null);
      } else if (inp.value.trim() !== '') {
        this.markCell(inp, { row: i, col: j, message: r.error });
      }
      this.refreshErrorSummary();
    });
    inp.addEventListener('keydown', (e) => this.onCellKey(e, inp, i, j));
    inp.addEventListener('paste', (e) => {
      const text = e.clipboardData?.getData('text') ?? '';
      const grid = parsePastedGrid(text);
      if (grid.length <= 1 && (grid[0]?.length ?? 0) <= 1) return; // single value: default paste
      e.preventDefault();
      this.pasteGrid(grid, i, j);
    });
  }

  /** Paste a block starting at (i, j); grows the matrix within limits if needed. */
  pasteGrid(grid: string[][], i = 0, j = 0): void {
    this.captureValues();
    const needR = i + grid.length;
    const needC = j + Math.max(...grid.map((r) => r.length));
    let nr = Math.max(this.r, Math.min(needR, this.opts.maxRows));
    let nc = Math.max(this.c, Math.min(needC, this.opts.maxCols));
    if (this.opts.square) nr = nc = Math.min(Math.max(nr, nc), this.opts.maxRows);
    const vals = Array.from({ length: nr }, (_, a) => Array.from({ length: nc }, (_, b) => this.values[a]?.[b] ?? '0'));
    grid.forEach((row, a) => row.forEach((v, b) => {
      if (i + a < nr && j + b < nc) vals[i + a]![j + b] = v;
    }));
    this.values = vals;
    const resized = nr !== this.r || nc !== this.c;
    this.r = nr;
    this.c = nc;
    this.rebuild();
    if (resized) this.opts.onResize?.(nr, nc);
    this.opts.onChange?.();
    this.validate();
  }

  private onCellKey(e: KeyboardEvent, inp: HTMLInputElement, i: number, j: number): void {
    const atStart = inp.selectionStart === 0 && inp.selectionEnd === 0;
    const atEnd = inp.selectionStart === inp.value.length && inp.selectionEnd === inp.value.length;
    const allSelected = inp.selectionStart === 0 && inp.selectionEnd === inp.value.length;
    const force = e.ctrlKey || e.altKey;
    let target: [number, number] | null = null;
    switch (e.key) {
      case 'ArrowLeft':
        if (force || atStart || allSelected) target = [i, j - 1];
        break;
      case 'ArrowRight':
        if (force || atEnd || allSelected) target = [i, j + 1];
        break;
      case 'ArrowUp':
        target = [i - 1, j];
        break;
      case 'ArrowDown':
      case 'Enter':
        target = [i + 1, j];
        break;
      default:
        return;
    }
    if (!target) return;
    const [ti, tj] = target;
    if (ti < 0 || tj < 0 || ti >= this.r || tj >= this.c) {
      if (e.key !== 'Enter') e.preventDefault();
      return;
    }
    e.preventDefault();
    this.focusCell(ti, tj);
  }

  private markCell(inp: HTMLInputElement, err: CellError | null): void {
    if (err) {
      inp.classList.add('is-invalid');
      inp.setAttribute('aria-invalid', 'true');
      inp.setAttribute('aria-describedby', this.errorId);
      inp.dataset['error'] = err.message;
    } else {
      inp.classList.remove('is-invalid');
      inp.removeAttribute('aria-invalid');
      inp.removeAttribute('aria-describedby');
      delete inp.dataset['error'];
    }
  }

  private refreshErrorSummary(): void {
    const errors: CellError[] = [];
    this.inputs.forEach((row, i) => row.forEach((inp, j) => {
      const m = inp.dataset['error'];
      if (m) errors.push({ row: i, col: j, message: m });
    }));
    this.renderErrors(errors);
  }

  private renderErrors(errors: CellError[]): void {
    if (errors.length === 0) {
      this.errorEl.hidden = true;
      this.errorEl.textContent = '';
      return;
    }
    const first = errors[0]!;
    const more = errors.length > 1 ? ` (${errors.length - 1} more ${errors.length === 2 ? 'entry needs' : 'entries need'} fixing)` : '';
    this.errorEl.hidden = false;
    this.errorEl.textContent = `Row ${first.row + 1}, column ${first.col + 1}: ${first.message}${more}`;
  }
}

function clamp(x: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, x));
}
