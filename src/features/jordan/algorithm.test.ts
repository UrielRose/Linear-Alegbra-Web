import { describe, expect, it } from 'vitest';
import * as M from '../../core/matrix';
import type { Matrix } from '../../core/matrix';
import { Fraction } from '../../core/rational';
import { inverse, rank } from '../../core/rref';
import { isOperator, type MatrixView, type Step } from '../../steps/types';
import { validateSteps } from '../../steps/validate';
import {
  COMPLEX_DIAGONALIZABLE_NOTE,
  jordanDecomposition,
  jordanMatrix,
  jordanSteps,
  MAX_SIZE,
  NON_RATIONAL_MESSAGE,
  randomJordanFriendly,
  SIZE_LIMIT_MESSAGE,
  type JordanBlock,
  type JordanResult,
} from './algorithm';
import { PRESETS } from './presets';

// ---- helpers ------------------------------------------------------------------------------

type Ok = Extract<JordanResult, { kind: 'ok' }>;
const m = (rows: (number | string)[][]): Fraction[][] => M.matrix(rows);
const F = (x: number | string): Fraction => Fraction.from(x);

function ok(a: Matrix): Ok {
  const r = jordanDecomposition(a);
  if (r.kind !== 'ok') throw new Error(`expected rational eigenvalues for ${JSON.stringify(M.toStrings(a))}`);
  return r;
}

function steps(a: Matrix): Step[] {
  const r = jordanSteps(a);
  if (!r.ok) throw new Error(r.message);
  return r.steps;
}

/** Mulberry32: small deterministic PRNG for reproducible random tests. */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A = P J P⁻¹ for a given invertible P and block list. */
function conjugate(P: (number | string)[][], blocks: [number | string, number][]): Fraction[][] {
  const p = m(P);
  const J = jordanMatrix(blocks.map(([e, s]) => ({ eigenvalue: F(e), size: s })));
  return M.multiply(M.multiply(p, J), inverse(p)!);
}

/** Random invertible integer matrix (entries in [−2, 2]); may have det ≠ ±1 (fractions in A). */
function randomInvertible(n: number, next: () => number): Fraction[][] {
  for (;;) {
    const P = Array.from({ length: n }, () => Array.from({ length: n }, () => Math.floor(next() * 5) - 2));
    if (rank(m(P)) === n) return m(P);
  }
}

/** Sorted canonical block list (eigenvalue asc, size desc) for comparing with the result. */
function canonical(blocks: [number | string, number][]): string[] {
  return [...blocks]
    .map(([e, s]) => ({ e: F(e), s }))
    .sort((x, y) => x.e.compare(y.e) || y.s - x.s)
    .map((b) => `${b.e.toString()}:${b.s}`);
}
function blockList(r: Ok): string[] {
  return r.blocks.map((b) => `${b.eigenvalue.toString()}:${b.size}`);
}

/** Full mathematical check of a successful decomposition. */
function verifyDecomposition(a: Matrix, r: Ok): void {
  const n = M.rows(a);
  // P invertible, P·P⁻¹ = I, and AP = PJ exactly.
  expect(rank(r.P)).toBe(n);
  expect(M.equals(M.multiply(r.P, r.Pinv), M.identity(n))).toBe(true);
  expect(M.equals(M.multiply(a, r.P), M.multiply(r.P, r.J))).toBe(true);
  expect(M.equals(M.multiply(M.multiply(r.P, r.J), r.Pinv), a)).toBe(true);
  // J is the Jordan matrix of the blocks.
  expect(M.equals(r.J, jordanMatrix(r.blocks))).toBe(true);
  // Chains: (A − λI)v₁ = 0 and (A − λI)vᵢ = vᵢ₋₁; all entries integer (JF-AC-09).
  r.chains.forEach((chain, ci) => {
    const λ = r.blocks[ci]!.eigenvalue;
    const N = M.sub(a, M.scale(M.identity(n), λ));
    expect(chain.length).toBe(r.blocks[ci]!.size);
    expect(M.isZeroVector(M.matVec(N, chain[0]!))).toBe(true);
    for (let i = 1; i < chain.length; i++) expect(M.vequals(M.matVec(N, chain[i]!), chain[i - 1]!)).toBe(true);
    for (const v of chain) for (const x of v) expect(x.isInteger()).toBe(true);
  });
  // Ordering (JF-AC-04).
  for (let i = 1; i < r.blocks.length; i++) {
    const p = r.blocks[i - 1]!;
    const q = r.blocks[i]!;
    expect(p.eigenvalue.lt(q.eigenvalue) || (p.eigenvalue.equals(q.eigenvalue) && p.size >= q.size)).toBe(true);
  }
  // Multiplicities.
  for (const e of r.eigen) {
    const N = M.sub(a, M.scale(M.identity(n), e.value));
    expect(e.geometric).toBe(n - rank(N));
    expect(e.blockSizes.reduce((s, x) => s + x, 0)).toBe(e.algebraic);
    expect(e.blockSizes.length).toBe(e.geometric);
    e.rankSequence.forEach((rk, k) => expect(rk).toBe(rank(M.power(N, k + 1))));
  }
  expect(r.diagonalizable).toBe(r.blocks.every((b) => b.size === 1));
}

function views(step: Step): MatrixView[] {
  return step.matrices.filter((x): x is MatrixView => !isOperator(x));
}
function findStep(list: Step[], pred: (s: Step) => boolean): Step {
  const s = list.find(pred);
  if (!s) throw new Error('step not found');
  return s;
}
function allText(s: Step): string {
  return JSON.stringify(s);
}

// ---- PRD §7 reference matrices ----------------------------------------------------------------

const DIAG_2 = m([[4, 1], [2, 3]]); // λ = 2, 5
const DIAG_3 = m([[1, 2, 0], [0, 3, 0], [2, -4, 2]]); // λ = 1, 2, 3
const REPEATED_DIAG = m([[4, 0, 1], [2, 3, 2], [1, 0, 4]]); // λ = 3, 3, 5, diagonalizable
const SHEAR = m([[1, 1], [0, 1]]); // one 2-block
const SINGLE_3 = m([[0, 1, 0], [-1, 1, 1], [-1, 0, 2]]); // λ = 1, one 3-block
const TWO_TWO = m([[1, 1, 0, 0], [0, 1, 0, 0], [0, 1, 1, 0], [1, 1, -1, 1]]); // λ = 1, blocks 2 + 2
const TWO_ONE_ONE = conjugate([[1, 0, 0, 0], [1, 1, 0, 0], [0, 1, 1, 0], [1, 0, 1, 1]], [[2, 2], [2, 1], [2, 1]]);
const ROTATION = m([[0, -1], [1, 0]]);

describe('jordanMatrix', () => {
  it('puts eigenvalues on the diagonal and 1s on the superdiagonal inside blocks only (JF-AC-04)', () => {
    const J = jordanMatrix([
      { eigenvalue: F(2), size: 2 },
      { eigenvalue: F(2), size: 1 },
      { eigenvalue: F(5), size: 1 },
    ]);
    expect(M.toStrings(J)).toEqual([
      ['2', '1', '0', '0'],
      ['0', '2', '0', '0'],
      ['0', '0', '2', '0'],
      ['0', '0', '0', '5'],
    ]);
  });
});

describe('JF-AC-01 diagonalizable reference matrices', () => {
  it.each([
    ['2×2 distinct', DIAG_2, ['2', '5']],
    ['3×3 distinct', DIAG_3, ['1', '2', '3']],
    ['repeated eigenvalue', REPEATED_DIAG, ['3', '3', '5']],
  ])('JF-AC-01: %s is diagonalizable, D has the eigenvalues with multiplicity, AP = PD', (_name, a, diag) => {
    const r = ok(a);
    expect(r.diagonalizable).toBe(true);
    expect(M.isDiagonal(r.J)).toBe(true);
    expect(r.J.map((row, i) => row[i]!.toString())).toEqual(diag);
    verifyDecomposition(a, r);
    const list = steps(a);
    expect(list.some((s) => s.title === 'Verdict: A is diagonalizable')).toBe(true);
    const final = list[list.length - 1]!;
    expect(final.final).toBe(true);
    expect(final.title).toBe('Result: A = PDP⁻¹');
    expect(views(final).map((v) => v.label)).toEqual(['D', 'P', 'P^{-1}']);
  });

  it('JF-AC-01: the repeated-eigenvalue case has g = a = 2 for λ = 3', () => {
    const r = ok(REPEATED_DIAG);
    expect(r.eigen.map((e) => [e.value.toString(), e.algebraic, e.geometric])).toEqual([
      ['3', 2, 2],
      ['5', 1, 1],
    ]);
  });
});

describe('JF-AC-02 non-diagonalizable reference matrices', () => {
  it.each([
    ['[[1,1],[0,1]] (one 2-block)', SHEAR, ['1:2'], ['1']],
    ['3×3 single 3-block', SINGLE_3, ['1:3'], ['1']],
    ['4×4 blocks 2 + 2 (same λ)', TWO_TWO, ['1:2', '1:2'], ['1']],
    ['4×4 blocks 2 + 1 + 1 (same λ)', TWO_ONE_ONE, ['2:2', '2:1', '2:1'], ['2']],
    ['3×3 with one 2-block', m([[1, 1, 0], [-1, 3, 0], [1, -1, 3]]), ['2:2', '3:1'], ['2']],
  ])('JF-AC-02: %s has the right blocks, names the defective λ, AP = PJ', (_name, a, blocks, defective) => {
    const r = ok(a);
    expect(r.diagonalizable).toBe(false);
    expect(blockList(r)).toEqual(blocks);
    verifyDecomposition(a, r);
    const list = steps(a);
    const verdict = findStep(list, (s) => s.title === 'Verdict: A is not diagonalizable');
    for (const d of defective) {
      expect(verdict.explanation).toContain(`λ = ${d}`);
      expect(verdict.narration).toContain(`lambda equals ${d}`);
    }
    expect(verdict.annotations?.some((x) => x.kind === 'callout' && x.text.includes('g < a'))).toBe(true);
    expect(list[list.length - 1]!.title).toBe('Result: A = PJP⁻¹');
  });

  it('JF-AC-02: the eigenvalue step shows the "not enough eigenvectors" callout when g < a', () => {
    const list = steps(SHEAR);
    const g = findStep(list, (s) => s.title.startsWith('Geometric multiplicity'));
    expect(g.annotations?.some((x) => x.kind === 'callout' && x.tone === 'info' && x.text.includes('g = 1 < a = 2'))).toBe(true);
  });
});

describe('JF-AC-03 P is invertible and P⁻¹ is shown', () => {
  it.each(PRESETS.map((p) => [p.label, p.values['A']!] as const))('JF-AC-03: %s', (_label, values) => {
    const a = m(values);
    const r = jordanDecomposition(a);
    if (r.kind !== 'ok') return; // rotation preset: covered by JF-AC-07
    expect(M.determinant(r.P).isZero()).toBe(false);
    expect(M.equals(r.Pinv, inverse(r.P)!)).toBe(true);
    const list = steps(a);
    const pinvSteps = list.filter((s) => views(s).some((v) => v.key === 'Pinv'));
    expect(pinvSteps.length).toBeGreaterThanOrEqual(2);
    const shown = views(pinvSteps[0]!).find((v) => v.key === 'Pinv')!;
    expect(shown.cells.map((row) => row.map((c) => c.value))).toEqual(M.toDisplay(r.Pinv));
  });
});

describe('JF-AC-04 ordering', () => {
  it('JF-AC-04: eigenvalues ascending, blocks by size descending, 1s on the superdiagonal', () => {
    // Eigenvalues given out of order: 3 (1-block), −1 (1-block and 2-block).
    const a = conjugate([[1, 0, 1, 0], [1, 1, 0, 0], [0, 1, 1, 1], [0, 0, 1, 1]], [[3, 1], [-1, 1], [-1, 2]]);
    const r = ok(a);
    expect(blockList(r)).toEqual(['-1:2', '-1:1', '3:1']);
    expect(M.toStrings(r.J)).toEqual([
      ['-1', '1', '0', '0'],
      ['0', '-1', '0', '0'],
      ['0', '0', '-1', '0'],
      ['0', '0', '0', '3'],
    ]);
    expect(r.eigen.map((e) => e.value.toString())).toEqual(['-1', '3']);
    // P columns: chain v₁, v₂ of the 2-block first.
    expect(M.vequals(M.getColumn(r.P, 0), r.chains[0]![0]!)).toBe(true);
    expect(M.vequals(M.getColumn(r.P, 1), r.chains[0]![1]!)).toBe(true);
    verifyDecomposition(a, r);
    // Step groups follow the same ascending order.
    const groups = [...new Set(steps(a).map((s) => s.group))];
    expect(groups.indexOf('λ₁ = −1')).toBeGreaterThanOrEqual(0);
    expect(groups.indexOf('λ₁ = −1')).toBeLessThan(groups.indexOf('λ₂ = 3'));
  });
});

describe('JF-AC-05 geometric multiplicity', () => {
  it.each([
    ['DIAG_3', DIAG_3],
    ['REPEATED_DIAG', REPEATED_DIAG],
    ['TWO_ONE_ONE', TWO_ONE_ONE],
    ['SINGLE_3', SINGLE_3],
  ])('JF-AC-05: %s shows g(λ) = n − rank(A − λI)', (_n, a) => {
    const r = ok(a);
    const n = M.rows(a);
    const list = steps(a);
    r.eigen.forEach((e, k) => {
      const rk = rank(M.sub(a, M.scale(M.identity(n), e.value)));
      expect(e.geometric).toBe(n - rk);
      const s = findStep(list, (x) => x.title === `Geometric multiplicity of λ${'₁₂₃₄'[k]}`);
      expect(s.explanationTex).toContain(`= ${n} - ${rk} = ${e.geometric}`);
      expect(s.annotations?.some((x) => x.kind === 'chip' && x.tex.includes(`= ${n} - ${rk} = ${e.geometric}`))).toBe(true);
    });
  });
});

describe('JF-AC-06 rank sequence and block counts', () => {
  it.each([
    ['single 3-block', SINGLE_3, [2, 1, 0], [3], ['1', '1', '1']],
    ['2 + 2', TWO_TWO, [2, 0], [2, 2], ['2', '2']],
    ['2 + 1 + 1', TWO_ONE_ONE, [1, 0], [2, 1, 1], ['3', '1']],
    ['shear', SHEAR, [1, 0], [2], ['1', '1']],
  ])('JF-AC-06: %s has the right r_k and block counts, and both are displayed', (_n, a, ranks, sizes, atLeast) => {
    const r = ok(a);
    const e = r.eigen[0]!;
    expect(e.rankSequence).toEqual(ranks);
    expect(e.blockSizes).toEqual(sizes);
    const list = steps(a);
    const rankSteps = list.filter((x) => x.title.startsWith('Rank of'));
    expect(rankSteps.length).toBe(ranks.length);
    ranks.forEach((rk, k) => {
      expect(rankSteps[k]!.explanationTex).toMatch(new RegExp(`^r_\\{${k + 1}\\} = .* = ${rk}$`));
      expect(rankSteps[k]!.annotations).toContainEqual(expect.objectContaining({ kind: 'chip', tex: `r_{${k + 1}} = ${rk}` }));
    });
    const table = findStep(list, (x) => x.title.startsWith('Jordan blocks for'));
    const n = M.rows(a);
    expect(table.explanationTex).toContain(`r_k & ${[n, ...ranks].join(' & ')}`);
    expect(table.explanationTex).toContain(`r_{k-1} - r_k & & ${atLeast.join(' & ')}`);
    expect(table.custom?.[0]).toMatchObject({ kind: 'block-diagram', data: { sizes } });
  });

  it('JF-AC-06: one rank step per power until the ranks are stable', () => {
    const list = steps(SINGLE_3);
    expect(list.filter((s) => s.title.startsWith('Rank of')).map((s) => s.title)).toEqual(['Rank of A − I', 'Rank of (A − I)²', 'Rank of (A − I)³']);
  });
});

describe('JF-AC-07 irrational or complex eigenvalues', () => {
  it('JF-AC-07: the rotation shows the message, ±i, and the ℂ-diagonalizable note', () => {
    const r = jordanDecomposition(ROTATION);
    expect(r.kind).toBe('non-rational');
    if (r.kind !== 'non-rational') return;
    expect(r.distinct).toBe(true);
    const list = steps(ROTATION);
    expect(validateSteps(list)).toEqual([]);
    const text = list.map(allText).join('\n');
    expect(text).toContain(NON_RATIONAL_MESSAGE);
    expect(text).toContain(COMPLEX_DIAGONALIZABLE_NOTE);
    expect(list[1]!.explanationTex).toContain('\\lambda = \\pm i');
    expect(list[list.length - 1]!.final).toBe(true);
  });

  it('JF-AC-07: [[1,1],[1,0]] shows (1 ± √5)/2', () => {
    const list = steps(m([[1, 1], [1, 0]]));
    expect(list[1]!.explanationTex).toContain('\\frac{1 \\pm \\sqrt{5}}{2}');
    expect(list.map(allText).join()).toContain(COMPLEX_DIAGONALIZABLE_NOTE);
  });

  it('JF-AC-07: mixed rational and complex eigenvalues list all exact values', () => {
    const a = m([[2, 0, 0], [0, 0, -1], [0, 1, 0]]);
    const list = steps(a);
    expect(list[1]!.explanationTex).toContain('2,\\ \\pm i');
  });

  it('JF-AC-07: repeated non-rational eigenvalues give no ℂ note and no error', () => {
    const a = m([[0, -1, 1, 0], [1, 0, 0, 1], [0, 0, 0, -1], [0, 0, 1, 0]]);
    const r = jordanDecomposition(a);
    expect(r.kind === 'non-rational' && !r.distinct).toBe(true);
    const list = steps(a);
    expect(validateSteps(list)).toEqual([]);
    const text = list.map(allText).join('\n');
    expect(text).toContain(NON_RATIONAL_MESSAGE);
    expect(text).not.toContain(COMPLEX_DIAGONALIZABLE_NOTE);
  });

  it('JF-AC-07: an irreducible cubic (x³ − 2) is handled without error', () => {
    const a = m([[0, 0, 2], [1, 0, 0], [0, 1, 0]]);
    expect(() => steps(a)).not.toThrow();
    const text = steps(a).map(allText).join('\n');
    expect(text).toContain(NON_RATIONAL_MESSAGE);
    expect(text).toContain(COMPLEX_DIAGONALIZABLE_NOTE);
  });
});

describe('JF-AC-08 size limit', () => {
  it('JF-AC-08: matrices larger than 4×4 are rejected with the tooltip text', () => {
    expect(MAX_SIZE).toBe(4);
    const r = jordanSteps(M.identity(5));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toBe(SIZE_LIMIT_MESSAGE);
    expect(SIZE_LIMIT_MESSAGE).toBe('Jordan form supports up to 4×4.');
  });

  it('JF-AC-08: randomJordanFriendly never exceeds 4×4', () => {
    expect(randomJordanFriendly(5, rng(1)).length).toBe(4);
    expect(randomJordanFriendly(0, rng(1)).length).toBe(1);
  });
});

describe('JF-AC-09 integer eigenvectors', () => {
  it('JF-AC-09: eigenvectors with fractional null-space entries are scaled to primitive integers', () => {
    // A − 2I = [[3, 2], [3/2, 1]] → kernel spanned by (−2/3, 1) → shown as (−2, 3).
    const a = m([[5, 2], ['3/2', 3]]);
    const r = ok(a);
    const e2 = r.eigen.find((e) => e.value.equals(2))!;
    expect(e2.eigenvectors.map((v) => v.map(String))).toEqual([['-2', '3']]);
    const list = steps(a);
    const s = findStep(list, (x) => x.title.startsWith('Eigenvectors for') && x.title.endsWith('= 2'));
    expect(s.narration).toContain('scaled to have integer entries');
    verifyDecomposition(a, r);
  });

  it('JF-AC-09: every eigenvector and chain vector is a primitive integer vector', () => {
    for (const a of [DIAG_2, DIAG_3, REPEATED_DIAG, SINGLE_3, TWO_TWO, TWO_ONE_ONE, m([['1/2', '1/3'], [0, '1/2']])]) {
      const r = ok(a);
      for (const e of r.eigen)
        for (const v of e.eigenvectors) {
          expect(v.every((x) => x.isInteger())).toBe(true);
          expect(M.toPrimitiveIntegerVector(v).factor.abs().isOne()).toBe(true);
        }
      for (const chain of r.chains) {
        const all = chain.flat();
        expect(all.every((x) => x.isInteger())).toBe(true);
      }
    }
  });
});

describe('JF-AC-10 verification step', () => {
  it.each([
    ['diagonalizable', DIAG_3, 'D'],
    ['Jordan', TWO_ONE_ONE, 'J'],
  ])('JF-AC-10: %s shows AP and P%s side by side with every entry ticked', (_n, a, name) => {
    const list = steps(a);
    const s = findStep(list, (x) => x.title === `Check AP = P${name}`);
    const [ap, pj] = views(s);
    expect(ap!.key).toBe('AP');
    expect(pj!.key).toBe('PJ');
    expect(pj!.label).toBe(`P${name}`);
    expect(s.matrices.map((x) => x.key)).toEqual(['AP', 'eq3', 'PJ']);
    for (const v of [ap!, pj!])
      for (const row of v.cells)
        for (const c of row) {
          expect(c.tag).toBe('✓');
          expect(c.roles).toContain('result');
        }
    expect(ap!.cells.map((r) => r.map((c) => c.value))).toEqual(pj!.cells.map((r) => r.map((c) => c.value)));
    expect(s.annotations).toContainEqual({ kind: 'callout', tone: 'success', text: `Verified: AP = P${name}, entry by entry.` });
  });
});

describe('PRD F4 edge cases', () => {
  it('already diagonal: one-step verdict, P = I', () => {
    const a = m([[1, 0, 0], [0, 2, 0], [0, 0, 5]]);
    const r = ok(a);
    expect(M.equals(r.P, M.identity(3))).toBe(true);
    const list = steps(a);
    expect(list.filter((s) => s.group === 'Verdict').map((s) => s.title)).toEqual(['A is already diagonal']);
    expect(list.some((s) => s.title.startsWith('Form A'))).toBe(false);
  });

  it('diagonal with unsorted entries: P is a permutation that sorts the eigenvalues', () => {
    const a = m([[3, 0], [0, 1]]);
    const r = ok(a);
    expect(M.toStrings(r.J)).toEqual([['1', '0'], ['0', '3']]);
    verifyDecomposition(a, r);
  });

  it('scalar matrix λI: diagonalizable, every vector is an eigenvector', () => {
    const a = M.scale(M.identity(3), 7);
    const r = ok(a);
    expect(r.diagonalizable).toBe(true);
    expect(M.equals(r.P, M.identity(3))).toBe(true);
    expect(steps(a)[2]!.narration).toContain('Every non-zero vector is an eigenvector');
  });

  it('nilpotent single Jordan block (eigenvalue 0) works', () => {
    const a = m([[0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1], [0, 0, 0, 0]]);
    const r = ok(a);
    expect(blockList(r)).toEqual(['0:4']);
    expect(r.eigen[0]!.rankSequence).toEqual([3, 2, 1, 0]);
    verifyDecomposition(a, r);
  });

  it('singular A works normally with 0 as an eigenvalue', () => {
    const a = m([[1, 2], [2, 4]]);
    const r = ok(a);
    expect(r.eigen.map((e) => e.value.toString())).toEqual(['0', '5']);
    verifyDecomposition(a, r);
  });

  it('1×1 is trivially diagonal', () => {
    const a = m([['-3/2']]);
    const r = ok(a);
    expect(M.toStrings(r.J)).toEqual([['-3/2']]);
    expect(M.toStrings(r.P)).toEqual([['1']]);
    expect(validateSteps(steps(a))).toEqual([]);
  });

  it('zero matrix: diagonalizable with D = 0', () => {
    const a = M.zeros(3);
    const r = ok(a);
    expect(r.diagonalizable).toBe(true);
    verifyDecomposition(a, r);
  });
});

describe('exact verification on many matrices (A·P = P·J, P invertible)', () => {
  const structures: [number | string, number][][] = [
    [[1, 1], [2, 1]],
    [[3, 2]],
    [[0, 2]],
    [['1/2', 2]],
    [[1, 1], [1, 1], [2, 1]],
    [[1, 2], [4, 1]],
    [[-2, 3]],
    [[2, 1], [2, 1], [2, 1]],
    [[5, 2], [5, 2]],
    [[5, 2], [5, 1], [5, 1]],
    [[1, 3], [1, 1]],
    [[1, 4]],
    [[0, 2], [0, 1], [3, 1]],
    [[-1, 2], [2, 2]],
    [[-1, 1], [0, 1], [1, 1], [2, 1]],
    [['-1/3', 2], ['2/3', 1], [0, 1]],
    [[2, 2], [2, 2]],
    [[3, 3], [3, 1]],
  ];
  it.each(structures.map((s, i) => [i, s] as const))('structure %i with random invertible P (several seeds)', (i, blocks) => {
    const n = blocks.reduce((s, [, size]) => s + size, 0);
    const next = rng(1000 + i);
    for (let trial = 0; trial < 6; trial++) {
      const P = randomInvertible(n, next);
      const a = M.multiply(M.multiply(P, jordanMatrix(blocks.map(([e, s]) => ({ eigenvalue: F(e), size: s })))), inverse(P)!);
      const r = ok(a);
      expect(blockList(r)).toEqual(canonical(blocks));
      verifyDecomposition(a, r);
    }
  });

  it('randomJordanFriendly: integer entries, small, rational eigenvalues, AP = PJ (200 seeds)', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const n = (seed % 4) + 1;
      const vals = randomJordanFriendly(n, rng(seed));
      expect(vals.length).toBe(n);
      const a = m(vals);
      for (const x of a.flat()) {
        expect(x.isInteger()).toBe(true);
        expect(x.abs().lt(13)).toBe(true);
      }
      const r = ok(a);
      verifyDecomposition(a, r);
    }
  });

  it('randomJordanFriendly is deterministic for a given rng and produces defective cases', () => {
    expect(randomJordanFriendly(4, rng(42))).toEqual(randomJordanFriendly(4, rng(42)));
    let defective = 0;
    for (let seed = 1; seed <= 60; seed++) if (!ok(m(randomJordanFriendly(4, rng(seed)))).diagonalizable) defective++;
    expect(defective).toBeGreaterThan(0);
  });

  it('random small integer matrices with rational eigenvalues all verify (and never throw otherwise)', () => {
    const next = rng(7);
    let checked = 0;
    for (let t = 0; t < 400; t++) {
      const n = 1 + Math.floor(next() * 4);
      const a = m(Array.from({ length: n }, () => Array.from({ length: n }, () => Math.floor(next() * 7) - 3)));
      const r = jordanDecomposition(a);
      const s = jordanSteps(a);
      expect(s.ok).toBe(true);
      if (r.kind === 'ok') {
        verifyDecomposition(a, r);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(50);
  });
});

describe('steps', () => {
  const cases: [string, Fraction[][]][] = [
    ...PRESETS.map((p) => [`preset ${p.label}`, m(p.values['A']!)] as [string, Fraction[][]]),
    ['shear', SHEAR],
    ['2+1+1', TWO_ONE_ONE],
    ['diagonal', m([[3, 0], [0, 1]])],
    ['scalar', M.scale(M.identity(2), 4)],
    ['1×1', m([[5]])],
    ['fractions', m([['1/2', '1/3'], [0, '1/2']])],
    ['golden', m([[1, 1], [1, 0]])],
    ['nilpotent', m([[0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1], [0, 0, 0, 0]])],
  ];

  it.each(cases)('UX-AC-05 / UX-AC-10: %s passes validateSteps', (_n, a) => {
    const list = steps(a);
    expect(validateSteps(list)).toEqual([]);
    for (const s of list) expect(s.title.length).toBeLessThanOrEqual(48);
  });

  it.each(cases)('determinism: %s gives identical steps twice', (_n, a) => {
    expect(JSON.stringify(steps(a))).toBe(JSON.stringify(steps(a)));
  });

  it('there are at least 3 presets and the first one is diagonalizable 2×2 (UX-AC-04)', () => {
    expect(PRESETS.length).toBeGreaterThanOrEqual(3);
    expect(PRESETS[0]!.label).toBe('Diagonalizable 2×2');
    for (const p of PRESETS) expect(jordanSteps(m(p.values['A']!)).ok).toBe(true);
  });

  it('phase order: eigenvalues → per-λ eigenspaces → verdict → chains → assemble → verify → result', () => {
    const groups = [...new Set(steps(TWO_ONE_ONE).map((s) => s.group))];
    expect(groups).toEqual(['Eigenvalues', 'λ₁ = 2', 'Verdict', 'Chains λ₁ = 2', 'Assemble', 'Verify', 'Result']);
  });

  it('each chain vector is its own step (top vector, then one step per Nv)', () => {
    const list = steps(SINGLE_3);
    expect(list.filter((s) => s.custom?.some((c) => c.kind === 'jordan-chain')).map((s) => s.title)).toEqual([
      'Top of the chain: v₃',
      'v₂ = (A − I)v₃',
      'v₁ = (A − I)v₂',
    ]);
  });

  it('row reduction of A − λI appears as row-operation sub-steps with free columns marked', () => {
    const list = steps(DIAG_2);
    const ops = list.filter((s) => s.annotations?.some((a) => a.kind === 'rowop'));
    expect(ops.length).toBeGreaterThan(0);
    const ev = findStep(list, (s) => s.title === 'Eigenvectors for λ₁ = 2');
    const rrefView = views(ev)[0]!;
    expect(rrefView.cells.some((row) => row.some((c) => c.roles.includes('free')))).toBe(true);
    expect(rrefView.cells[0]!.some((c) => c.tag === 'free')).toBe(true);
  });

  it('assembly FLIP: chain-vector cell keys are reused as the cell keys of P', () => {
    for (const a of [DIAG_3, TWO_ONE_ONE]) {
      const list = steps(a);
      const collect = findStep(list, (s) => s.title.startsWith('Collect the'));
      const assemble = findStep(list, (s) => s.title === 'Assemble P');
      const P = views(assemble)[0]!;
      const cols = views(collect);
      expect(cols.length).toBe(P.cells.length);
      cols.forEach((v, j) => v.cells.forEach((row, i) => expect(P.cells[i]![j]!.key).toBe(row[0]!.key)));
    }
  });

  it('the J step outlines each Jordan block and the charpoly step links to the charpoly page', () => {
    const list = steps(TWO_ONE_ONE);
    const j = findStep(list, (s) => s.title === 'Assemble J');
    expect(j.custom).toContainEqual({
      key: 'outline-J',
      kind: 'jordan-blocks',
      data: { matrixKey: 'J', blocks: [{ start: 0, size: 2, color: 1 }, { start: 2, size: 1, color: 1 }, { start: 3, size: 1, color: 1 }] },
    });
    expect(list[1]!.custom).toContainEqual({ key: 'charpoly-link', kind: 'charpoly-link', data: { matrix: M.toStrings(TWO_ONE_ONE) }, placement: 'explain' });
  });

  it('the n = 2 verdict step carries the eigen-plane picture', () => {
    const v = findStep(steps(DIAG_2), (s) => s.title.startsWith('Verdict'));
    expect(v.custom?.[0]).toMatchObject({ kind: 'eigen-plane', data: { matrix: [['4', '1'], ['2', '3']] } });
  });

  it('non-square input is rejected', () => {
    expect(jordanSteps(m([[1, 2, 3], [4, 5, 6]])).ok).toBe(false);
  });

  it('UX-AC-11: the largest inputs build all steps in < 300 ms', () => {
    const big = [
      TWO_TWO,
      TWO_ONE_ONE,
      m([['123456', '-654321', '1/7', '2'], ['3', '999999/7', '0', '-1'], ['5/3', '2', '-9', '4'], ['1', '1', '1', '1']]),
      conjugate([[1, 2, 0, 1], [0, 1, 3, 0], [2, 0, 1, 1], [1, 1, 1, 2]], [['-7/3', 2], ['5/2', 2]]),
    ];
    for (const a of big) {
      const t0 = performance.now();
      const r = jordanSteps(a);
      const dt = performance.now() - t0;
      expect(r.ok).toBe(true);
      expect(dt).toBeLessThan(300);
    }
  });
});

// Keep the block type exported and used (API surface check).
const _blocks: JordanBlock[] = [{ eigenvalue: F(1), size: 1 }];
void _blocks;
