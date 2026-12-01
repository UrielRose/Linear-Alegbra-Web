/**
 * Helpers for building Step data from core values. Keeps key conventions consistent
 * across features: cell key = `${matrixKey}:${row}:${col}` (0-based) unless overridden.
 */
import { Fraction } from '../core/rational';
import type { CellView, MatrixRegion, MatrixView, Role, StageOperator } from './types';

/** Anything that formats itself (Fraction, Polynomial, Surd) or a ready display string. */
export type CellValue = string | { toDisplay(): string; toSpeech(): string };

export function cellKey(matrixKey: string, i: number, j: number): string {
  return `${matrixKey}:${i}:${j}`;
}

/** Display text for a cell value (U+2212 minus). */
export function display(v: CellValue): string {
  if (typeof v === 'string') return v;
  return v.toDisplay();
}

/** Spoken text for a cell value. */
export function speech(v: CellValue): string {
  if (typeof v === 'string') return v.replace(/−/g, 'minus ');
  return v.toSpeech();
}

export interface MatrixViewOptions {
  label?: string;
  ariaName?: string;
  /** Roles for each cell (0-based). */
  roles?: (i: number, j: number) => Role[] | undefined;
  /** Override cell keys, e.g. to make a minor's cells keep their parent's keys for FLIP. */
  key?: (i: number, j: number) => string;
  badge?: (i: number, j: number) => number | undefined;
  tag?: (i: number, j: number) => string | undefined;
  decoration?: MatrixView['decoration'];
  size?: MatrixView['size'];
  area?: string;
  columnHeaders?: string[];
  augmentAfter?: number;
  regions?: MatrixRegion[];
}

/** Build a MatrixView from a 2-D array of values. */
export function matrixView(key: string, values: readonly (readonly CellValue[])[], opts: MatrixViewOptions = {}): MatrixView {
  const cells: CellView[][] = values.map((row, i) =>
    row.map((v, j) => {
      const cell: CellView = {
        key: opts.key ? opts.key(i, j) : cellKey(key, i, j),
        value: display(v),
        roles: opts.roles?.(i, j) ?? [],
      };
      const s = speech(v);
      if (s !== cell.value) cell.speech = s;
      const badge = opts.badge?.(i, j);
      if (badge !== undefined) cell.badge = badge;
      const tag = opts.tag?.(i, j);
      if (tag !== undefined) cell.tag = tag;
      return cell;
    }),
  );
  const view: MatrixView = { key, cells };
  if (opts.label !== undefined) view.label = opts.label;
  if (opts.ariaName !== undefined) view.ariaName = opts.ariaName;
  if (opts.decoration) view.decoration = opts.decoration;
  if (opts.size) view.size = opts.size;
  if (opts.area) view.area = opts.area;
  if (opts.columnHeaders) view.columnHeaders = opts.columnHeaders;
  if (opts.augmentAfter !== undefined) view.augmentAfter = opts.augmentAfter;
  if (opts.regions?.length) view.regions = opts.regions;
  return view;
}

/** Column vector view (n×1). */
export function vectorView(key: string, values: readonly CellValue[], opts: MatrixViewOptions = {}): MatrixView {
  return matrixView(key, values.map((v) => [v]), opts);
}

/** Placeholder matrix ("?") for not-yet-computed results. */
export function placeholderView(key: string, rows: number, cols: number, opts: MatrixViewOptions = {}): MatrixView {
  const values = Array.from({ length: rows }, () => Array.from({ length: cols }, () => '?'));
  return matrixView(key, values, { ...opts, roles: (i, j) => opts.roles?.(i, j) ?? ['placeholder'] });
}

export function op(key: string, text: string, tex = false, area?: string): StageOperator {
  const o: StageOperator = { key, text };
  if (tex) o.tex = true;
  if (area) o.area = area;
  return o;
}

/** Return a copy of a view with extra roles added to the selected cells. */
export function withRoles(view: MatrixView, pick: (i: number, j: number) => Role[] | undefined): MatrixView {
  return {
    ...view,
    cells: view.cells.map((row, i) =>
      row.map((c, j) => {
        const extra = pick(i, j);
        return extra?.length ? { ...c, roles: [...new Set([...c.roles, ...extra])] } : c;
      }),
    ),
  };
}

/**
 * Generates sequential unique step ids with a feature prefix: `det-1`, `det-2`, …
 * Ids are deterministic so snapshot tests are stable.
 */
export function stepIds(prefix: string): () => string {
  let n = 0;
  return () => `${prefix}-${++n}`;
}

/** Fraction shortcut used by tests and presets. */
export const F = (x: string | number): Fraction => Fraction.from(x);
