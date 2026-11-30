import { describe, expect, it } from 'vitest';
import * as M from './matrix';
import { characteristicPolynomial, chooseExpansionLine, cofactorExpand, lambdaMatrix, RationalRing } from './cofactor';
import { Polynomial, factorRational } from './polynomial';

describe('chooseExpansionLine (PRD F1 rule)', () => {
  const isZero = (x: number): boolean => x === 0;
  it('picks the line with most zeros', () => {
    expect(chooseExpansionLine([[1, 2, 3], [0, 5, 0], [7, 8, 9]], isZero)).toEqual({ kind: 'row', index: 1 });
    expect(chooseExpansionLine([[1, 0, 3], [4, 0, 6], [7, 8, 9]], isZero)).toEqual({ kind: 'col', index: 1 });
  });
  it('ties → lowest index, rows before columns', () => {
    expect(chooseExpansionLine([[1, 2], [3, 4]], isZero)).toEqual({ kind: 'row', index: 0 });
    expect(chooseExpansionLine([[0, 2], [3, 4]], isZero)).toEqual({ kind: 'row', index: 0 });
  });
});

describe('cofactorExpand over ℚ', () => {
  it('matches Gaussian determinant on many matrices (DET-AC-08)', () => {
    const cases = [
      [[2, 1], [1, 3]],
      [[1, 2, 3], [4, 5, 6], [7, 8, 10]],
      [[0, 2, 1], [3, 0, 4], [1, 5, 0]],
      [['1/2', 1, 0, 2], [3, '-2/3', 1, 0], [0, 1, 4, '5/2'], [1, 0, 0, 1]],
      [[2, 0, 1, 3, -1], [1, 1, 0, 2, 4], [0, 3, 1, 1, 2], [5, 2, -2, 0, 1], [1, 0, 4, 1, 3]],
    ];
    for (const rows of cases) {
      const A = M.matrix(rows);
      expect(cofactorExpand(A, RationalRing).det.toString()).toBe(M.determinant(A).toString());
    }
  });
  it('records signs, skipped zero terms and minors (DET-AC-06)', () => {
    const node = cofactorExpand(M.matrix([[1, 0, 2], [3, 4, 5], [6, 7, 8]]), RationalRing);
    expect(node.method).toBe('expansion');
    expect(node.line).toEqual({ kind: 'row', index: 0 });
    expect(node.terms.map((t) => t.sign)).toEqual([1, -1, 1]);
    expect(node.terms.map((t) => t.skipped)).toEqual([false, true, false]);
    expect(node.terms[1]!.minorNode).toBeNull();
    expect(M.toStrings(node.terms[0]!.minor)).toEqual([['4', '5'], ['7', '8']]);
    expect(node.terms[0]!.minorNode!.method).toBe('2x2');
  });
  it('honours an override line (DET-AC-05)', () => {
    const node = cofactorExpand(M.matrix([[1, 2, 3], [4, 5, 6], [7, 8, 10]]), RationalRing, { line: { kind: 'col', index: 2 } });
    expect(node.terms.map((t) => [t.i, t.j])).toEqual([[0, 2], [1, 2], [2, 2]]);
    expect(node.det.toString()).toBe('-3');
  });
  it('1×1 and 2×2 base cases', () => {
    expect(cofactorExpand(M.matrix([[5]]), RationalRing).method).toBe('1x1');
    expect(cofactorExpand(M.matrix([[1, 2], [3, 4]]), RationalRing).det.toString()).toBe('-2');
  });
});

describe('characteristicPolynomial  p(λ) = det(A − λI)', () => {
  const P = (...d: number[]): Polynomial => Polynomial.fromDescending(d);
  it('A − λI only touches the diagonal (CP-AC-02)', () => {
    const L = lambdaMatrix(M.matrix([[1, 2], [3, 4]]));
    expect(L.map((r) => r.map((p) => p.toDisplay()))).toEqual([
      ['−λ + 1', '2'],
      ['3', '−λ + 4'],
    ]);
  });
  it.each([
    [[[2, 1], [1, 2]], P(1, -4, 3)],
    [[[0, -1], [1, 0]], P(1, 0, 1)],
    [[[1, 1], [1, 0]], P(1, -1, -1)],
    [[[2, 0, 0], [0, 3, 4], [0, 4, 9]], P(-1, 14, -35, 22)],
    [[[7]], P(-1, 7)],
  ])('p(%j)', (rows, expected) => {
    expect(characteristicPolynomial(M.matrix(rows)).equals(expected)).toBe(true);
  });
  it('trace / det sanity identities hold (CP-AC-03) for a 5×5', () => {
    const A = M.matrix([[2, 0, 1, 3, -1], [1, 1, 0, 2, 4], [0, 3, 1, 1, 2], [5, 2, -2, 0, 1], [1, 0, 4, 1, 3]]);
    const p = characteristicPolynomial(A);
    expect(p.degree()).toBe(5);
    expect(p.coeff(5).toString()).toBe('-1');
    expect(p.coeff(4).toString()).toBe(M.trace(A).toString());
    expect(p.coeff(0).toString()).toBe(M.determinant(A).toString());
  });
  it('triangular 4×4 → eigenvalues are the diagonal', () => {
    const A = M.matrix([[1, 2, 3, 4], [0, 2, 5, 6], [0, 0, 2, 7], [0, 0, 0, -3]]);
    const f = factorRational(characteristicPolynomial(A));
    expect(f.roots.map((r) => [r.value.toString(), r.multiplicity])).toEqual([['-3', 1], ['1', 1], ['2', 2]]);
  });
  it('zero matrix → (−λ)ⁿ', () => {
    expect(characteristicPolynomial(M.zeros(3)).equals(P(-1, 0, 0, 0))).toBe(true);
  });
  it('5×5 runs well under the 300 ms budget (UX-AC-11)', () => {
    const A = M.matrix([[1, 2, 3, 4, 5], [6, 7, 8, 9, 10], [11, 12, 13, 14, 15], [16, 17, 18, 19, 20], [21, 22, 23, 24, 26]]);
    const t = performance.now();
    characteristicPolynomial(A);
    expect(performance.now() - t).toBeLessThan(300);
  });
});
