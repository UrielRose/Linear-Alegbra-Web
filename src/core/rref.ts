/**
 * Gauss–Jordan elimination to reduced row echelon form, recording every elementary
 * row operation so features can turn the trace into animated steps.
 *
 * Deterministic pivoting (PRD §4): in each column, the pivot is the FIRST row at or below
 * the current pivot row with a non-zero entry. Order of operations per pivot column:
 *   1. swap (if needed)  2. scale pivot row to make the pivot 1 (if needed)
 *   3. eliminate every other row with a non-zero entry in that column, top to bottom.
 */
import { Fraction } from './rational';
import { at, clone, cols, identity, isZeroVector, rows, toPrimitiveIntegerVector, type Matrix } from './matrix';

export type RowOp =
  /** Rᵢ ↔ Rⱼ */
  | { kind: 'swap'; i: number; j: number }
  /** Rᵢ ← c·Rᵢ (c ≠ 0) */
  | { kind: 'scale'; row: number; factor: Fraction }
  /** R_target ← R_target + c·R_source */
  | { kind: 'add'; target: number; source: number; factor: Fraction };

export interface RrefStep {
  op: RowOp;
  /** Pivot position this op serves (0-based). */
  pivot: { row: number; col: number };
  /** Matrix before / after the op. */
  before: Fraction[][];
  after: Fraction[][];
}

export interface RrefResult {
  input: Fraction[][];
  rref: Fraction[][];
  steps: RrefStep[];
  /** Pivot column for each pivot row, in order (length = rank). */
  pivotCols: number[];
  rank: number;
  /** Columns (< pivotColumnLimit) without a pivot: free variables. */
  freeCols: number[];
}

export interface RrefOptions {
  /**
   * Only search for pivots in columns [0, pivotColumnLimit). Use for augmented matrices,
   * e.g. [A | I] → pass cols(A). Defaults to all columns.
   */
  pivotColumnLimit?: number;
  /** Stop after reaching row echelon form (skip elimination above pivots and scaling). */
  echelonOnly?: boolean;
}

export function applyRowOp(m: Matrix, op: RowOp): Fraction[][] {
  const a = clone(m);
  switch (op.kind) {
    case 'swap': {
      const t = a[op.i]!;
      a[op.i] = a[op.j]!;
      a[op.j] = t;
      return a;
    }
    case 'scale':
      if (op.factor.isZero()) throw new RangeError('Row scaling by 0 is not elementary');
      a[op.row] = a[op.row]!.map((x) => x.mul(op.factor));
      return a;
    case 'add': {
      const src = a[op.source]!;
      a[op.target] = a[op.target]!.map((x, k) => x.add(op.factor.mul(src[k]!)));
      return a;
    }
  }
}

export function rref(input: Matrix, options: RrefOptions = {}): RrefResult {
  const nRows = rows(input);
  const limit = Math.min(options.pivotColumnLimit ?? cols(input), cols(input));
  let a = clone(input);
  const steps: RrefStep[] = [];
  const pivotCols: number[] = [];
  const doOp = (op: RowOp, pivot: { row: number; col: number }): void => {
    const after = applyRowOp(a, op);
    steps.push({ op, pivot, before: a, after });
    a = after;
  };

  let r = 0;
  for (let c = 0; c < limit && r < nRows; c++) {
    let p = r;
    while (p < nRows && at(a, p, c).isZero()) p++;
    if (p === nRows) continue;
    const pivot = { row: r, col: c };
    if (p !== r) doOp({ kind: 'swap', i: r, j: p }, pivot);
    if (!options.echelonOnly) {
      const pv = at(a, r, c);
      if (!pv.isOne()) doOp({ kind: 'scale', row: r, factor: pv.inv() }, pivot);
    }
    for (let k = options.echelonOnly ? r + 1 : 0; k < nRows; k++) {
      if (k === r) continue;
      const v = at(a, k, c);
      if (v.isZero()) continue;
      doOp({ kind: 'add', target: k, source: r, factor: v.div(at(a, r, c)).neg() }, pivot);
    }
    pivotCols.push(c);
    r++;
  }
  const freeCols: number[] = [];
  for (let c = 0; c < limit; c++) if (!pivotCols.includes(c)) freeCols.push(c);
  return { input: clone(input), rref: a, steps, pivotCols, rank: pivotCols.length, freeCols };
}

export function rank(m: Matrix): number {
  return rref(m, { echelonOnly: true }).rank;
}

/**
 * Basis of the null space {x : Mx = 0}, one vector per free variable (in free-column order).
 * Each basis vector has a 1 in its free variable before integer scaling; with
 * `integer: true` (default) vectors are rescaled to primitive integer vectors (PRD JF-AC-09).
 */
export function nullSpace(m: Matrix, options: { integer?: boolean } = {}): Fraction[][] {
  const { rref: R, pivotCols, freeCols } = rref(m);
  const n = cols(m);
  return freeCols.map((free) => {
    const v: Fraction[] = Array.from({ length: n }, () => Fraction.ZERO);
    v[free] = Fraction.ONE;
    pivotCols.forEach((pc, row) => {
      v[pc] = at(R, row, free).neg();
    });
    return options.integer === false ? v : toPrimitiveIntegerVector(v).vector;
  });
}

/** Inverse via Gauss–Jordan on [M | I]; null when M is singular. */
export function inverse(m: Matrix): Fraction[][] | null {
  const n = rows(m);
  if (n !== cols(m)) throw new RangeError('inverse requires a square matrix');
  const I = identity(n);
  const aug = m.map((row, i) => [...row, ...I[i]!]);
  const res = rref(aug, { pivotColumnLimit: n });
  if (res.rank < n) return null;
  return res.rref.map((row) => row.slice(n));
}

/** True if the vectors are linearly independent. */
export function isIndependent(vectors: readonly (readonly Fraction[])[]): boolean {
  if (vectors.length === 0) return true;
  if (vectors.some((v) => isZeroVector(v))) return false;
  return rank(vectors) === vectors.length;
}
