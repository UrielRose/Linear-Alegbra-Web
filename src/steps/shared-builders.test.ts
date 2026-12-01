import { describe, expect, it } from 'vitest';
import * as M from '../core/matrix';
import { characteristicPolynomial, cofactorExpand, lambdaMatrix, PolynomialRing, RationalRing } from '../core/cofactor';
import { stepIds } from './build';
import { cofactorExpansionSteps } from './cofactor-steps';
import { rowReductionSteps } from './rowop-steps';
import { validateSteps } from './validate';
import type { Polynomial } from '../core/polynomial';
import { isOperator, type MatrixView } from './types';

const firstMatrix = (s: { matrices: unknown[] }): MatrixView => s.matrices.find((m) => !isOperator(m as never)) as MatrixView;

describe('rowReductionSteps', () => {
  const A = M.matrix([[0, 2, 1], [1, 1, 0], [2, 0, '3/2']]);
  const { steps, result } = rowReductionSteps(A, { ids: stepIds('t'), group: (c) => `Column ${c + 1}` });

  it('one valid step per row operation', () => {
    expect(steps).toHaveLength(result.steps.length);
    expect(validateSteps(steps)).toEqual([]);
    expect(steps[0]!.title).toBe('Swap rows 1 and 2');
    expect(steps[0]!.group).toBe('Column 1');
  });
  it('cell keys follow row content through swaps (FLIP)', () => {
    const before = firstMatrix(steps[0]!);
    // After swapping rows 1 and 2, the row now at position 0 is original row 1.
    expect(before.cells[0]![0]!.key).toBe('A:r1:0');
    expect(before.cells[1]![0]!.key).toBe('A:r0:0');
  });
  it('final matrix equals the RREF', () => {
    const last = firstMatrix(steps[steps.length - 1]!);
    expect(last.cells.map((r) => r.map((c) => c.value))).toEqual(M.toDisplay(result.rref));
  });
});

describe('cofactorExpansionSteps', () => {
  it('3×3 over ℚ: valid steps, sign pattern, skipped zero, final value', () => {
    const A = M.matrix([[1, 0, 2], [3, 4, 5], [6, 7, 8]]);
    const steps = cofactorExpansionSteps(cofactorExpand(A, RationalRing), { ids: stepIds('c') });
    expect(validateSteps(steps)).toEqual([]);
    expect(steps[0]!.title).toBe('Expand along row 1');
    expect(steps[0]!.annotations).toContainEqual({ kind: 'sign-pattern', matrixKey: 'A' });
    expect(steps.some((s) => s.title === 'Term 12: zero, skipped')).toBe(true);
    const last = steps[steps.length - 1]!;
    expect(last.title).toBe('Add the terms');
    expect(last.result!.tex).toBe(`\\det A = ${M.determinant(A).toTex()}`);
  });
  it('minor cells reuse parent keys so they slide out', () => {
    const A = M.matrix([[1, 2, 3], [4, 5, 6], [7, 8, 10]]);
    const steps = cofactorExpansionSteps(cofactorExpand(A, RationalRing), { ids: stepIds('c') });
    const term = steps.find((s) => s.title === 'Term 11: minor M11')!;
    const minor = term.matrices.find((m) => m.key === 'A/11') as MatrixView;
    expect(minor.cells[0]![0]!.key).toBe('A:1:1');
    const parent = term.matrices.find((m) => m.key === 'A') as MatrixView;
    expect(parent.cells[1]![1]!.key).toBe('A:1:1@p');
  });
  it('4×4 recursion nests groups', () => {
    const A = M.matrix([[1, 0, 2, 0], [0, 3, 0, 1], [2, 0, 0, 1], [0, 1, 1, 0]]);
    const steps = cofactorExpansionSteps(cofactorExpand(A, RationalRing), { ids: stepIds('c') });
    expect(validateSteps(steps)).toEqual([]);
    expect(steps.some((s) => s.group?.startsWith('Expand › M'))).toBe(true);
  });
  it('works over ℚ[λ] for the characteristic polynomial', () => {
    const A = M.matrix([[2, 1, 0], [1, 2, 0], [0, 0, 3]]);
    const node = cofactorExpand(lambdaMatrix(A), PolynomialRing);
    const steps = cofactorExpansionSteps(node, { ids: stepIds('p'), detTex: '\\det(A - \\lambda I)', detSpeech: 'the determinant of A minus lambda I', size: 'wide' });
    expect(validateSteps(steps)).toEqual([]);
    expect(node.det.equals(characteristicPolynomial(A))).toBe(true);
    expect(firstMatrix(steps[0]!).cells[0]![0]!.value).toBe('−λ + 2');
    expect(firstMatrix(steps[0]!).cells[0]![0]!.speech).toBe('minus lambda plus 2');
  });
  it('narrates a user-chosen line without claiming "most zeros"', () => {
    const A = M.matrix([[1, 2, 3], [4, 5, 6], [7, 8, 10]]);
    const node = cofactorExpand(A, RationalRing, { line: { kind: 'col', index: 2 } });
    const user = cofactorExpansionSteps(node, { ids: stepIds('u'), lineChoice: 'user' });
    expect(user[0]!.narration).toContain('the one you chose');
    expect(user[0]!.narration).not.toContain('most zeros');
    const custom = cofactorExpansionSteps(node, { ids: stepIds('v'), lineReason: 'Custom reason.' });
    expect(custom[0]!.narration).toContain('Custom reason.');
    expect(validateSteps(user)).toEqual([]);
  });
  it('every step highlights at least one cell (DET-AC-09)', () => {
    const A = M.matrix([[1, 0, 2, 0], [0, 3, 0, 1], [2, 0, 0, 1], [0, 1, 1, 0]]);
    for (const s of cofactorExpansionSteps(cofactorExpand(A, RationalRing), { ids: stepIds('h') })) {
      const roles = s.matrices.flatMap((m) => ('cells' in m ? m.cells.flat().flatMap((c) => c.roles) : []));
      expect(roles.length, s.title).toBeGreaterThan(0);
    }
  });
  it('custom cell text (constant-first polynomials)', () => {
    const node = cofactorExpand(lambdaMatrix(M.matrix([[2, 1], [1, 2]])), PolynomialRing);
    const steps = cofactorExpansionSteps(node, {
      ids: stepIds('q'),
      cell: { display: (x) => (x as Polynomial).toDisplay('λ', { ascending: true }), speech: (x) => (x as Polynomial).toSpeech('lambda', { ascending: true }) },
    });
    expect(firstMatrix(steps[0]!).cells[0]![0]).toMatchObject({ value: '2 \u2212 λ', speech: '2 minus lambda' });
  });
  it('1×1 and 2×2 roots', () => {
    expect(cofactorExpansionSteps(cofactorExpand(M.matrix([[4]]), RationalRing), { ids: stepIds('a') })).toHaveLength(1);
    const two = cofactorExpansionSteps(cofactorExpand(M.matrix([[2, 1], [1, 3]]), RationalRing), { ids: stepIds('b') });
    expect(two).toHaveLength(1);
    expect(two[0]!.explanationTex).toBe('\\det A = 2\\cdot 3 - 1\\cdot 1 = 5');
  });
});
