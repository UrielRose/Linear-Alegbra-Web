/**
 * Generic Laplace (cofactor) expansion over any commutative ring. Shared by the
 * determinant feature (entries in ℚ) and the characteristic-polynomial feature
 * (entries in ℚ[λ]). Produces a full expansion tree that features turn into steps.
 */
import { Fraction } from './rational';
import { Polynomial } from './polynomial';
import type { Matrix } from './matrix';

export interface Ring<T> {
  readonly zero: T;
  readonly one: T;
  add(a: T, b: T): T;
  sub(a: T, b: T): T;
  mul(a: T, b: T): T;
  neg(a: T): T;
  isZero(a: T): boolean;
  equals(a: T, b: T): boolean;
}

export const RationalRing: Ring<Fraction> = {
  zero: Fraction.ZERO,
  one: Fraction.ONE,
  add: (a, b) => a.add(b),
  sub: (a, b) => a.sub(b),
  mul: (a, b) => a.mul(b),
  neg: (a) => a.neg(),
  isZero: (a) => a.isZero(),
  equals: (a, b) => a.equals(b),
};

export const PolynomialRing: Ring<Polynomial> = {
  zero: Polynomial.ZERO,
  one: Polynomial.ONE,
  add: (a, b) => a.add(b),
  sub: (a, b) => a.sub(b),
  mul: (a, b) => a.mul(b),
  neg: (a) => a.neg(),
  isZero: (a) => a.isZero(),
  equals: (a, b) => a.equals(b),
};

/** 0-based row or column index. */
export interface ExpansionLine {
  kind: 'row' | 'col';
  index: number;
}

/**
 * PRD F1: the row or column with the most zeros; ties go to the lowest index,
 * rows before columns.
 */
export function chooseExpansionLine<T>(m: readonly (readonly T[])[], isZero: (x: T) => boolean): ExpansionLine {
  const n = m.length;
  let best: ExpansionLine = { kind: 'row', index: 0 };
  let bestZeros = -1;
  for (let i = 0; i < n; i++) {
    const z = m[i]!.filter(isZero).length;
    if (z > bestZeros) {
      best = { kind: 'row', index: i };
      bestZeros = z;
    }
  }
  for (let j = 0; j < n; j++) {
    const z = m.filter((r) => isZero(r[j]!)).length;
    if (z > bestZeros) {
      best = { kind: 'col', index: j };
      bestZeros = z;
    }
  }
  return best;
}

export function genericMinor<T>(m: readonly (readonly T[])[], i: number, j: number): T[][] {
  return m.filter((_, r) => r !== i).map((row) => row.filter((_, c) => c !== j));
}

export interface CofactorTerm<T> {
  /** Position of the expansion entry in the parent matrix (0-based). */
  i: number;
  j: number;
  entry: T;
  /** (−1)^(i+j) */
  sign: 1 | -1;
  minor: T[][];
  /** True when entry = 0: the term is shown as skipped and its minor is not expanded. */
  skipped: boolean;
  /** Expansion of the minor (null when skipped). */
  minorNode: CofactorNode<T> | null;
  /** sign · entry · det(minor) (zero when skipped). */
  value: T;
}

export interface CofactorNode<T> {
  matrix: T[][];
  size: number;
  /** '1x1': det = a; '2x2': det = ad − bc; 'expansion': Laplace along `line`. */
  method: '1x1' | '2x2' | 'expansion';
  line: ExpansionLine | null;
  terms: CofactorTerm<T>[];
  det: T;
}

export interface CofactorOptions {
  /** Override the top-level expansion line (sub-minors always choose automatically). */
  line?: ExpansionLine;
  /** Expand 2×2 matrices by Laplace too instead of ad − bc (default false). */
  expand2x2?: boolean;
}

export function cofactorExpand<T>(m: readonly (readonly T[])[], ring: Ring<T>, options: CofactorOptions = {}): CofactorNode<T> {
  const n = m.length;
  const matrix = m.map((r) => [...r]);
  if (n === 0) return { matrix, size: 0, method: '1x1', line: null, terms: [], det: ring.one };
  if (m.some((r) => r.length !== n)) throw new RangeError('Cofactor expansion requires a square matrix');
  if (n === 1) return { matrix, size: 1, method: '1x1', line: null, terms: [], det: matrix[0]![0]! };
  if (n === 2 && !options.expand2x2) {
    const [[a, b], [c, d]] = matrix as [[T, T], [T, T]];
    return { matrix, size: 2, method: '2x2', line: null, terms: [], det: ring.sub(ring.mul(a, d), ring.mul(b, c)) };
  }
  const line = options.line ?? chooseExpansionLine(matrix, ring.isZero);
  const terms: CofactorTerm<T>[] = [];
  let det = ring.zero;
  for (let k = 0; k < n; k++) {
    const i = line.kind === 'row' ? line.index : k;
    const j = line.kind === 'row' ? k : line.index;
    const entry = matrix[i]![j]!;
    const sign: 1 | -1 = (i + j) % 2 === 0 ? 1 : -1;
    const minor = genericMinor(matrix, i, j);
    const skipped = ring.isZero(entry);
    const minorNode = skipped ? null : cofactorExpand(minor, ring, { expand2x2: options.expand2x2 ?? false });
    let value = ring.zero;
    if (minorNode) {
      const prod = ring.mul(entry, minorNode.det);
      value = sign === 1 ? prod : ring.neg(prod);
    }
    det = ring.add(det, value);
    terms.push({ i, j, entry, sign, minor, skipped, minorNode, value });
  }
  return { matrix, size: n, method: 'expansion', line, terms, det };
}

/** A − λI as a matrix of polynomials in λ. */
export function lambdaMatrix(a: Matrix): Polynomial[][] {
  return a.map((row, i) => row.map((x, j) => (i === j ? Polynomial.of([x, -1]) : Polynomial.constant(x))));
}

/** p(λ) = det(A − λI) (PRD F3 convention). Leading coefficient is (−1)ⁿ. */
export function characteristicPolynomial(a: Matrix): Polynomial {
  return cofactorExpand(lambdaMatrix(a), PolynomialRing).det;
}
