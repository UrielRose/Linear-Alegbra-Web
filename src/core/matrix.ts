/**
 * Matrix and vector utilities over ℚ. Matrices are plain immutable 2-D arrays of Fractions
 * (row-major). All functions return new arrays; inputs are never mutated.
 */
import { Fraction, lcm, gcd, type FractionLike } from './rational';

export type Vector = readonly Fraction[];
export type Matrix = readonly (readonly Fraction[])[];

/** Build a matrix from numbers/strings/Fractions: `matrix([[1, '1/2'], [0, -3]])`. */
export function matrix(rows: readonly (readonly FractionLike[])[]): Fraction[][] {
  const out = rows.map((r) => r.map((x) => Fraction.from(x)));
  assertRectangular(out);
  return out;
}

export function vector(xs: readonly FractionLike[]): Fraction[] {
  return xs.map((x) => Fraction.from(x));
}

export function assertRectangular(m: Matrix): void {
  const cols = m[0]?.length ?? 0;
  for (const r of m) if (r.length !== cols) throw new RangeError('Matrix rows have different lengths');
}

export function rows(m: Matrix): number {
  return m.length;
}
export function cols(m: Matrix): number {
  return m[0]?.length ?? 0;
}
export function dims(m: Matrix): [number, number] {
  return [rows(m), cols(m)];
}
export function isSquare(m: Matrix): boolean {
  return rows(m) === cols(m);
}

/** Safe element access (throws on out-of-range instead of returning undefined). */
export function at(m: Matrix, i: number, j: number): Fraction {
  const v = m[i]?.[j];
  if (v === undefined) throw new RangeError(`Index (${i}, ${j}) out of range`);
  return v;
}

export function zeros(r: number, c: number = r): Fraction[][] {
  return Array.from({ length: r }, () => Array.from({ length: c }, () => Fraction.ZERO));
}

export function identity(n: number): Fraction[][] {
  return Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === j ? Fraction.ONE : Fraction.ZERO)),
  );
}

export function clone(m: Matrix): Fraction[][] {
  return m.map((r) => [...r]);
}

export function map(m: Matrix, f: (x: Fraction, i: number, j: number) => Fraction): Fraction[][] {
  return m.map((r, i) => r.map((x, j) => f(x, i, j)));
}

export function transpose(m: Matrix): Fraction[][] {
  const [r, c] = dims(m);
  return Array.from({ length: c }, (_, j) => Array.from({ length: r }, (_, i) => at(m, i, j)));
}

function assertSameDims(a: Matrix, b: Matrix): void {
  if (rows(a) !== rows(b) || cols(a) !== cols(b)) throw new RangeError('Matrix dimensions differ');
}

export function add(a: Matrix, b: Matrix): Fraction[][] {
  assertSameDims(a, b);
  return map(a, (x, i, j) => x.add(at(b, i, j)));
}
export function sub(a: Matrix, b: Matrix): Fraction[][] {
  assertSameDims(a, b);
  return map(a, (x, i, j) => x.sub(at(b, i, j)));
}
export function scale(m: Matrix, k: FractionLike): Fraction[][] {
  const f = Fraction.from(k);
  return map(m, (x) => x.mul(f));
}

/** Matrix product; throws if inner dimensions differ. */
export function multiply(a: Matrix, b: Matrix): Fraction[][] {
  if (cols(a) !== rows(b)) throw new RangeError(`Cannot multiply ${rows(a)}×${cols(a)} by ${rows(b)}×${cols(b)}`);
  const n = cols(a);
  return Array.from({ length: rows(a) }, (_, i) =>
    Array.from({ length: cols(b) }, (_, j) => {
      let s = Fraction.ZERO;
      for (let k = 0; k < n; k++) s = s.add(at(a, i, k).mul(at(b, k, j)));
      return s;
    }),
  );
}

/** M^k for k ≥ 0 (square M). */
export function power(m: Matrix, k: number): Fraction[][] {
  if (!isSquare(m)) throw new RangeError('power requires a square matrix');
  let result = identity(rows(m));
  for (let i = 0; i < k; i++) result = multiply(result, m);
  return result;
}

export function equals(a: Matrix, b: Matrix): boolean {
  if (rows(a) !== rows(b) || cols(a) !== cols(b)) return false;
  return a.every((r, i) => r.every((x, j) => x.equals(at(b, i, j))));
}

export function isZeroMatrix(m: Matrix): boolean {
  return m.every((r) => r.every((x) => x.isZero()));
}

/** Upper triangular (all entries below the diagonal are zero). */
export function isUpperTriangular(m: Matrix): boolean {
  return m.every((r, i) => r.every((x, j) => j >= i || x.isZero()));
}
export function isLowerTriangular(m: Matrix): boolean {
  return isUpperTriangular(transpose(m));
}
export function isDiagonal(m: Matrix): boolean {
  return m.every((r, i) => r.every((x, j) => i === j || x.isZero()));
}

export function trace(m: Matrix): Fraction {
  if (!isSquare(m)) throw new RangeError('trace requires a square matrix');
  return m.reduce((s, r, i) => s.add(r[i]!), Fraction.ZERO);
}

/** Remove row i and column j (0-based). */
export function minor(m: Matrix, i: number, j: number): Fraction[][] {
  return m.filter((_, r) => r !== i).map((row) => row.filter((_, c) => c !== j));
}

export function getRow(m: Matrix, i: number): Fraction[] {
  const r = m[i];
  if (!r) throw new RangeError(`Row ${i} out of range`);
  return [...r];
}
export function getColumn(m: Matrix, j: number): Fraction[] {
  return m.map((r) => {
    const v = r[j];
    if (v === undefined) throw new RangeError(`Column ${j} out of range`);
    return v;
  });
}
/** Matrix whose columns are the given vectors. */
export function fromColumns(columns: readonly Vector[]): Fraction[][] {
  if (columns.length === 0) return [];
  return transpose(columns.map((c) => [...c]));
}

/**
 * Determinant by fraction-exact Gaussian elimination (no steps recorded). Use for checks
 * and verification; the determinant feature generates its own step-by-step trace.
 */
export function determinant(m: Matrix): Fraction {
  if (!isSquare(m)) throw new RangeError('determinant requires a square matrix');
  const a = clone(m);
  const n = a.length;
  let det = Fraction.ONE;
  for (let c = 0; c < n; c++) {
    let p = c;
    while (p < n && a[p]![c]!.isZero()) p++;
    if (p === n) return Fraction.ZERO;
    if (p !== c) {
      [a[p], a[c]] = [a[c]!, a[p]!];
      det = det.neg();
    }
    const pivot = a[c]![c]!;
    det = det.mul(pivot);
    for (let r = c + 1; r < n; r++) {
      const f = a[r]![c]!.div(pivot);
      if (f.isZero()) continue;
      a[r] = a[r]!.map((x, k) => x.sub(f.mul(a[c]![k]!)));
    }
  }
  return det;
}

// ---------------------------------------------------------------------------
// Vectors
// ---------------------------------------------------------------------------

export function dot(u: Vector, v: Vector): Fraction {
  if (u.length !== v.length) throw new RangeError('Vector lengths differ');
  return u.reduce((s, x, i) => s.add(x.mul(v[i]!)), Fraction.ZERO);
}
export function vadd(u: Vector, v: Vector): Fraction[] {
  if (u.length !== v.length) throw new RangeError('Vector lengths differ');
  return u.map((x, i) => x.add(v[i]!));
}
export function vsub(u: Vector, v: Vector): Fraction[] {
  if (u.length !== v.length) throw new RangeError('Vector lengths differ');
  return u.map((x, i) => x.sub(v[i]!));
}
export function vscale(v: Vector, k: FractionLike): Fraction[] {
  const f = Fraction.from(k);
  return v.map((x) => x.mul(f));
}
export function isZeroVector(v: Vector): boolean {
  return v.every((x) => x.isZero());
}
export function vequals(u: Vector, v: Vector): boolean {
  return u.length === v.length && u.every((x, i) => x.equals(v[i]!));
}
export function matVec(m: Matrix, v: Vector): Fraction[] {
  return m.map((r) => dot(r, v));
}

/**
 * Scale a vector by a positive rational so all entries are integers with gcd 1
 * (direction preserved; sign preserved). The zero vector is returned unchanged.
 * Also returns the factor used: result = factor · v.
 */
export function toPrimitiveIntegerVector(v: Vector): { vector: Fraction[]; factor: Fraction } {
  if (isZeroVector(v)) return { vector: [...v], factor: Fraction.ONE };
  const L = v.reduce((acc, x) => lcm(acc, x.den), 1n);
  const ints = v.map((x) => x.num * (L / x.den));
  const g = ints.reduce((acc, x) => gcd(acc, x), 0n);
  const factor = Fraction.of(L, g);
  return { vector: ints.map((x) => Fraction.of(x / g)), factor };
}

// ---------------------------------------------------------------------------
// Conversion helpers
// ---------------------------------------------------------------------------

/** ASCII strings ("3/4") — stable for URLs, snapshots and keys. */
export function toStrings(m: Matrix): string[][] {
  return m.map((r) => r.map((x) => x.toString()));
}
/** Display strings with U+2212 minus, for matrix cells on stage. */
export function toDisplay(m: Matrix): string[][] {
  return m.map((r) => r.map((x) => x.toDisplay()));
}
