import { describe, expect, it } from 'vitest';
import * as M from './matrix';
import { frac } from './rational';

const A = M.matrix([
  [1, 2, 3],
  [4, 5, 6],
]);
const B = M.matrix([
  [7, 8],
  [9, 10],
  [11, 12],
]);

describe('matrix basics', () => {
  it('dims, transpose, identity', () => {
    expect(M.dims(A)).toEqual([2, 3]);
    expect(M.toStrings(M.transpose(A))).toEqual([
      ['1', '4'],
      ['2', '5'],
      ['3', '6'],
    ]);
    expect(M.toStrings(M.identity(2))).toEqual([
      ['1', '0'],
      ['0', '1'],
    ]);
  });
  it('rejects ragged input', () => {
    expect(() => M.matrix([[1, 2], [3]])).toThrow();
  });
  it('multiplies (PRD MUL 2×3 · 3×2)', () => {
    expect(M.toStrings(M.multiply(A, B))).toEqual([
      ['58', '64'],
      ['139', '154'],
    ]);
    expect(() => M.multiply(A, A)).toThrow(/Cannot multiply 2×3 by 2×3/);
  });
  it('dot and outer products (MUL-AC-07)', () => {
    const row = M.matrix([[1, 2, 3]]);
    const col = M.matrix([[4], [5], [6]]);
    expect(M.toStrings(M.multiply(row, col))).toEqual([['32']]);
    expect(M.dims(M.multiply(col, row))).toEqual([3, 3]);
  });
  it('fractions reduce (MUL-AC-08)', () => {
    const P = M.matrix([['1/2', '1/3']]);
    const Q = M.matrix([['2/3'], ['3/4']]);
    expect(M.toStrings(M.multiply(P, Q))).toEqual([['7/12']]);
  });
  it('trace, minor, power', () => {
    const S = M.matrix([
      [1, 2],
      [3, 4],
    ]);
    expect(M.trace(S).toString()).toBe('5');
    expect(M.toStrings(M.minor(M.matrix([[1, 2, 3], [4, 5, 6], [7, 8, 9]]), 1, 1))).toEqual([
      ['1', '3'],
      ['7', '9'],
    ]);
    expect(M.toStrings(M.power(S, 2))).toEqual([
      ['7', '10'],
      ['15', '22'],
    ]);
    expect(M.equals(M.power(S, 0), M.identity(2))).toBe(true);
  });
  it('shape predicates', () => {
    expect(M.isUpperTriangular(M.matrix([[1, 2], [0, 3]]))).toBe(true);
    expect(M.isLowerTriangular(M.matrix([[1, 0], [2, 3]]))).toBe(true);
    expect(M.isDiagonal(M.matrix([[1, 0], [0, 3]]))).toBe(true);
    expect(M.isZeroMatrix(M.zeros(2, 3))).toBe(true);
  });
});

describe('determinant (reference)', () => {
  it.each([
    [[[2, 1], [1, 3]], '5'],
    [[[1, 2, 3], [4, 5, 6], [7, 8, 10]], '-3'],
    [[[1, 2, 3], [4, 5, 6], [7, 8, 9]], '0'],
    [[[0, 1], [1, 0]], '-1'],
    [[[7]], '7'],
    [[['1/2', '1/3'], ['1/4', '1/5']], '1/60'],
  ])('det %j = %s', (rows, expected) => {
    expect(M.determinant(M.matrix(rows)).toString()).toBe(expected);
  });
  it('identity 5×5 and a 5×5 integer matrix', () => {
    expect(M.determinant(M.identity(5)).toString()).toBe('1');
    const m = M.matrix([
      [2, 0, 1, 3, -1],
      [1, 1, 0, 2, 4],
      [0, 3, 1, 1, 2],
      [5, 2, -2, 0, 1],
      [1, 0, 4, 1, 3],
    ]);
    // Cross-checked against cofactor expansion in cofactor.test.ts.
    expect(M.determinant(m).toString()).toBe(M.determinant(M.transpose(m)).toString());
  });
});

describe('vectors', () => {
  it('dot, add, scale, primitive integer form', () => {
    const u = M.vector([1, 2, 2]);
    expect(M.dot(u, u).toString()).toBe('9');
    expect(M.vadd(u, u).map(String)).toEqual(['2', '4', '4']);
    expect(M.vscale(u, '1/2').map(String)).toEqual(['1/2', '1', '1']);
    const { vector, factor } = M.toPrimitiveIntegerVector(M.vector(['1/2', '-1/3', 0]));
    expect(vector.map(String)).toEqual(['3', '-2', '0']);
    expect(factor.toString()).toBe('6');
    expect(M.toPrimitiveIntegerVector(M.vector([2, 4])).vector.map(String)).toEqual(['1', '2']);
  });
  it('fromColumns / getColumn / matVec', () => {
    const P = M.fromColumns([M.vector([1, 0]), M.vector([1, 1])]);
    expect(M.toStrings(P)).toEqual([
      ['1', '1'],
      ['0', '1'],
    ]);
    expect(M.getColumn(P, 1).map(String)).toEqual(['1', '1']);
    expect(M.matVec(P, [frac(2), frac(3)]).map(String)).toEqual(['5', '3']);
  });
});
