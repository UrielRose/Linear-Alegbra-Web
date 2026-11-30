import { describe, expect, it } from 'vitest';
import * as M from './matrix';
import { applyRowOp, inverse, isIndependent, nullSpace, rank, rref } from './rref';
import { frac } from './rational';

describe('rref', () => {
  it('reduces a rank-2 3×3 matrix and records ops', () => {
    const A = M.matrix([
      [1, 2, 3],
      [4, 5, 6],
      [7, 8, 9],
    ]);
    const r = rref(A);
    expect(M.toStrings(r.rref)).toEqual([
      ['1', '0', '-1'],
      ['0', '1', '2'],
      ['0', '0', '0'],
    ]);
    expect(r.rank).toBe(2);
    expect(r.pivotCols).toEqual([0, 1]);
    expect(r.freeCols).toEqual([2]);
    // Replaying the recorded ops reproduces the result; before/after chain is consistent.
    let cur = M.clone(A);
    for (const s of r.steps) {
      expect(M.equals(s.before, cur)).toBe(true);
      cur = applyRowOp(cur, s.op);
      expect(M.equals(s.after, cur)).toBe(true);
    }
    expect(M.equals(cur, r.rref)).toBe(true);
  });
  it('swaps when the pivot is zero (deterministic: first non-zero row)', () => {
    const r = rref(M.matrix([[0, 1], [0, 2], [3, 0]]));
    expect(r.steps[0]!.op).toEqual({ kind: 'swap', i: 0, j: 2 });
  });
  it('echelonOnly skips scaling and back-substitution', () => {
    const r = rref(M.matrix([[2, 4], [1, 3]]), { echelonOnly: true });
    expect(r.steps.every((s) => s.op.kind !== 'scale')).toBe(true);
    expect(M.toStrings(r.rref)).toEqual([
      ['2', '4'],
      ['0', '1'],
    ]);
  });
  it('rejects scaling by zero', () => {
    expect(() => applyRowOp(M.identity(2), { kind: 'scale', row: 0, factor: frac(0) })).toThrow();
  });
});

describe('rank / nullSpace / inverse', () => {
  it('null space with integer entries (JF-AC-09)', () => {
    expect(nullSpace(M.matrix([[1, 2, 3], [4, 5, 6], [7, 8, 9]])).map((v) => v.map(String))).toEqual([['1', '-2', '1']]);
    expect(nullSpace(M.matrix([[2, 1]])).map((v) => v.map(String))).toEqual([['-1', '2']]);
    expect(nullSpace(M.matrix([[2, 1]]), { integer: false }).map((v) => v.map(String))).toEqual([['-1/2', '1']]);
    expect(nullSpace(M.identity(3))).toEqual([]);
    expect(nullSpace(M.zeros(2, 2))).toHaveLength(2);
  });
  it('null vectors really are in the kernel', () => {
    const A = M.matrix([[1, 1, 0, 2], [0, 0, 1, 3], [1, 1, 1, 5]]);
    for (const v of nullSpace(A)) expect(M.isZeroVector(M.matVec(A, v))).toBe(true);
    expect(rank(A)).toBe(2);
  });
  it('inverse', () => {
    expect(M.toStrings(inverse(M.matrix([[2, 1], [1, 1]]))!)).toEqual([
      ['1', '-1'],
      ['-1', '2'],
    ]);
    expect(inverse(M.matrix([[1, 2], [2, 4]]))).toBeNull();
    const A = M.matrix([[1, '1/2', 0], [0, 2, 1], [3, 0, 1]]);
    expect(M.equals(M.multiply(A, inverse(A)!), M.identity(3))).toBe(true);
  });
  it('independence', () => {
    expect(isIndependent([M.vector([1, 0]), M.vector([0, 1])])).toBe(true);
    expect(isIndependent([M.vector([1, 2]), M.vector([2, 4])])).toBe(false);
    expect(isIndependent([M.vector([0, 0])])).toBe(false);
  });
});
