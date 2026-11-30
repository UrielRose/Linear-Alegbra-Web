import { describe, expect, it } from 'vitest';
import { chooseExpansionLine } from '../../core/cofactor';
import { determinant, identity, matrix, type Matrix } from '../../core/matrix';
import { Fraction } from '../../core/rational';
import { applyRowOp } from '../../core/rref';
import { validateSteps } from '../../steps/validate';
import { isOperator, type MatrixView, type Step } from '../../steps/types';
import {
  COFACTOR_LIMIT_MESSAGE,
  determinantSteps,
  eliminate,
  formatLineOption,
  parseLineOption,
  type DeterminantOptions,
  type DetMethod,
} from './algorithm';
import { PRESETS } from './presets';

const ROW: DeterminantOptions = { method: 'row', line: 'auto' };
const COF: DeterminantOptions = { method: 'cofactor', line: 'auto' };

function stepsOf(a: Matrix, options: DeterminantOptions): Step[] {
  const r = determinantSteps(a, options);
  if (!r.ok) throw new Error(`compute failed: ${r.message}`);
  return r.steps;
}

function finalOf(steps: Step[]): Step {
  const last = steps[steps.length - 1]!;
  expect(last.final).toBe(true);
  return last;
}

/** det value as written in the final result box. */
function finalDetTex(steps: Step[]): string {
  return finalOf(steps).result!.tex;
}

function views(step: Step): MatrixView[] {
  return step.matrices.filter((m): m is MatrixView => !isOperator(m));
}

const presetMatrix = (id: string): Fraction[][] => matrix(PRESETS.find((p) => p.id === id)!.values['A']!);

/** Deterministic pseudo-random integer matrices (LCG), entries in [−4, 4] with some zeros. */
function randomMatrices(count: number, n: number, seed = 7): Fraction[][][] {
  let x = seed;
  const rnd = (): number => {
    x = (x * 1103515245 + 12345) % 2147483648;
    return x;
  };
  return Array.from({ length: count }, () => Array.from({ length: n }, () => Array.from({ length: n }, () => Fraction.of((rnd() % 9) - 4))));
}

// PRD §7 DET reference cases.
const REFERENCE: { name: string; a: Fraction[][]; det: Fraction }[] = [
  { name: 'I₃', a: identity(3), det: Fraction.ONE },
  { name: '[[2,1],[1,3]]', a: matrix([[2, 1], [1, 3]]), det: Fraction.of(5) },
  { name: '3×3 needing a row swap', a: matrix([[0, 2, 1], [1, 1, 0], [2, 0, 3]]), det: Fraction.of(-8) },
  { name: 'singular 3×3 (dependent rows)', a: matrix([[1, 2, 3], [4, 5, 6], [7, 8, 9]]), det: Fraction.ZERO },
  {
    name: '4×4 with fractions',
    a: matrix([['1/2', 1, 0, 2], [1, '1/3', 1, 0], [0, 2, '1/4', 1], [3, 0, 1, '-1/2']]),
    det: Fraction.of(95, 16), // independent permutation-expansion value
  },
  {
    name: '5×5 integer',
    a: matrix([[2, 1, 0, 3, 1], [1, 0, 2, 1, 4], [0, 3, 1, 2, 0], [4, 1, 1, 0, 2], [1, 2, 3, 1, 1]]),
    det: Fraction.of(-204), // independent permutation-expansion value
  },
  { name: '1×1', a: matrix([[-7]]), det: Fraction.of(-7) },
  { name: '3×3 zero-friendly column', a: matrix([[2, 1, 3], [4, 0, 1], [-2, 0, 5]]), det: Fraction.of(-22) },
  { name: '4×4 sparse', a: matrix([[1, 0, 2, 0], [0, 3, 0, 1], [2, 0, 0, 1], [0, 1, 1, 0]]), det: Fraction.ONE },
];

describe('eliminate (row reduction without scaling)', () => {
  it('DET-AC-01: the triangular product matches the reference determinant for every reference case', () => {
    for (const { name, a, det } of REFERENCE) {
      expect(eliminate(a).det.equals(det), name).toBe(true);
    }
  });

  it('DET-AC-01: the reference values agree with the core reference determinant()', () => {
    for (const { name, a, det } of REFERENCE) expect(determinant(a).equals(det), name).toBe(true);
  });

  it('DET-AC-01: agrees with the core reference determinant on 300 random matrices (sizes 3–5)', () => {
    for (const n of [3, 4, 5]) for (const a of randomMatrices(100, n, n * 31)) expect(eliminate(a).det.equals(determinant(a))).toBe(true);
  });

  it('DET-AC-02: never scales a row; only swaps and row additions are used', () => {
    for (const n of [3, 4, 5]) for (const a of randomMatrices(50, n)) for (const o of eliminate(a).ops) expect(['swap', 'add']).toContain(o.op.kind);
  });

  it('PRD F1 pivoting: the pivot is the first non-zero row at or below the diagonal', () => {
    const t = eliminate(matrix([[0, 0, 1], [0, 2, 0], [3, 0, 0]]));
    expect(t.ops[0]!.op).toEqual({ kind: 'swap', i: 0, j: 2 });
    expect(t.swaps).toBe(1);
    expect(t.det.equals(-6)).toBe(true);
  });

  it('DET-AC-03: each elimination uses multiplier a_kj / a_jj and zeroes the entry; before/after are consistent', () => {
    for (const a of [...REFERENCE.map((r) => r.a), ...randomMatrices(30, 4, 99)]) {
      const t = eliminate(a);
      for (const o of t.ops) {
        expect(applyRowOp(o.before, o.op).map((r) => r.map(String))).toEqual(o.after.map((r) => r.map(String)));
        if (o.op.kind === 'add') {
          const { row, col } = o.pivot;
          const mult = o.before[o.op.target]![col]!.div(o.before[row]![col]!);
          expect(o.op.factor.equals(mult.neg())).toBe(true);
          expect(o.after[o.op.target]![col]!.isZero()).toBe(true);
          expect(o.op.target).toBeGreaterThan(row);
        }
      }
    }
  });

  it('DET-AC-04: stops at the first column without a pivot (singular)', () => {
    const t = eliminate(matrix([[1, 2, 3], [4, 5, 6], [7, 8, 9]]));
    expect(t.singularColumn).toBe(2);
    expect(t.det.isZero()).toBe(true);
    const z = eliminate(matrix([[0, 1, 2], [0, 3, 4], [0, 5, 6]]));
    expect(z.singularColumn).toBe(0);
    expect(z.ops).toEqual([]);
  });

  it('returns an upper-triangular matrix when non-singular', () => {
    const t = eliminate(REFERENCE[5]!.a);
    expect(t.singularColumn).toBeNull();
    t.upper.forEach((row, i) => row.forEach((x, j) => (j < i ? expect(x.isZero()).toBe(true) : undefined)));
  });
});

describe('parseLineOption', () => {
  it('DET-AC-05: parses auto, r1..r5, c1..c5 and rejects anything else', () => {
    expect(parseLineOption('auto')).toBe('auto');
    expect(parseLineOption('r1')).toEqual({ kind: 'row', index: 0 });
    expect(parseLineOption('c5')).toEqual({ kind: 'col', index: 4 });
    expect(parseLineOption('R3')).toEqual({ kind: 'row', index: 2 });
    for (const bad of ['', 'r0', 'r6', 'x1', 'row1', 'c']) expect(parseLineOption(bad)).toBe('auto');
    for (const v of ['auto', 'r2', 'c4']) expect(formatLineOption(parseLineOption(v))).toBe(v);
  });
});

describe('determinantSteps: row reduction', () => {
  it('DET-AC-01: final determinant for every reference case (row reduction)', () => {
    for (const { name, a, det } of REFERENCE) expect(finalDetTex(stepsOf(a, ROW)), name).toBe(`\\det A = ${det.toTex()}`);
  });

  it('DET-AC-02: every swap step states the sign change and adds a ×(−1) factor chip', () => {
    const steps = stepsOf(presetMatrix('row-swap'), ROW);
    const swaps = steps.filter((s) => s.title.startsWith('Swap rows'));
    expect(swaps).toHaveLength(1);
    const s = swaps[0]!;
    expect(s.narration).toMatch(/changes the sign of the determinant/);
    expect(s.explanationTex).toContain('R_{1} \\leftrightarrow R_{2}');
    expect(s.explanationTex).toContain('\\times(-1)');
    const chips = (s.annotations ?? []).filter((a) => a.kind === 'chip');
    expect(chips).toEqual([{ kind: 'chip', tex: '\\times(-1)', tone: 'pivot', label: 'Swap 1' }]);
    // The factor chip stays on later steps (factor tracker).
    const later = steps.slice(steps.indexOf(s) + 1, -2);
    for (const l of later) expect((l.annotations ?? []).some((a) => a.kind === 'chip' && a.tex === '\\times(-1)')).toBe(true);
  });

  it('DET-AC-02: the final formula uses (−1)^s with the correct s', () => {
    const swapSteps = stepsOf(presetMatrix('row-swap'), ROW);
    const tri = swapSteps.find((s) => s.title.startsWith('Triangular form'))!;
    expect(tri.explanationTex).toContain('(-1)^{1} \\cdot 1 \\cdot 2 \\cdot 4 = -8');
    const noSwap = stepsOf(presetMatrix('zero-column'), ROW).find((s) => s.title.startsWith('Triangular form'))!;
    expect(noSwap.explanationTex).toContain('(-1)^{0} \\cdot 2 \\cdot \\left(-2\\right) \\cdot \\frac{11}{2} = -22');
    // Two swaps → (−1)^2.
    const two = stepsOf(matrix([[0, 1, 0], [0, 0, 1], [1, 0, 0]]), ROW);
    expect(two.filter((s) => s.title.startsWith('Swap rows'))).toHaveLength(2);
    expect(two.find((s) => s.title.startsWith('Triangular form'))!.explanationTex).toContain('(-1)^{2}');
    expect(finalDetTex(two)).toBe('\\det A = 1');
  });

  it('DET-AC-02: no step of any preset mentions scaling a row', () => {
    for (const p of PRESETS) for (const s of stepsOf(matrix(p.values['A']!), ROW)) expect(s.title).not.toMatch(/^Scale/);
  });

  it('DET-AC-03: elimination steps show the multiplier as a reduced fraction and the resulting row is correct', () => {
    const a = presetMatrix('zero-column'); // [[2,1,3],[4,0,1],[-2,0,5]]
    const steps = stepsOf(a, ROW);
    const elim = steps.filter((s) => s.title.startsWith('Clear row'));
    expect(elim.map((s) => s.title)).toEqual(['Clear row 2, column 1', 'Clear row 3, column 1', 'Clear row 3, column 2']);
    expect(elim[0]!.explanationTex).toBe('R_{2} \\leftarrow R_{2} - 2R_{1}, \\qquad m = \\frac{a_{21}}{a_{11}} = \\frac{4}{2} = 2');
    expect(elim[1]!.explanationTex).toBe('R_{3} \\leftarrow R_{3} + R_{1}, \\qquad m = \\frac{a_{31}}{a_{11}} = \\frac{-2}{2} = -1');
    // R3 = [0, 1, 8], pivot −2 → m = 1/(−2) = −1/2 (reduced), R3 ← R3 + ½R2.
    expect(elim[2]!.explanationTex).toBe('R_{3} \\leftarrow R_{3} + \\tfrac{1}{2}R_{2}, \\qquad m = \\frac{a_{32}}{a_{22}} = \\frac{1}{-2} = -\\frac{1}{2}');
    const rowValues = (s: Step, i: number): string[] => views(s)[0]!.cells[i]!.map((c) => c.value);
    expect(rowValues(elim[0]!, 1)).toEqual(['0', '−2', '−5']);
    expect(rowValues(elim[1]!, 2)).toEqual(['0', '1', '8']);
    expect(rowValues(elim[2]!, 2)).toEqual(['0', '0', '11/2']);
    // The eliminated entry is marked zero + changed, the pivot is marked pivot.
    const cells = views(elim[2]!)[0]!.cells;
    expect(cells[2]![1]!.roles).toEqual(['zero', 'changed']);
    expect(cells[1]![1]!.roles).toEqual(['pivot']);
    // Row-op pill with an arrow from the source row.
    expect(elim[2]!.annotations).toContainEqual({ kind: 'rowop', matrixKey: 'A', targetRow: 2, sourceRow: 1, tex: 'R_{3} \\leftarrow R_{3} + \\tfrac{1}{2}R_{2}' });
  });

  it('DET-AC-03: multipliers in every elimination step equal the reduced ratio for random matrices', () => {
    for (const a of randomMatrices(20, 4, 5)) {
      const t = eliminate(a);
      const elimSteps = stepsOf(a, ROW).filter((s) => s.title.startsWith('Clear row'));
      const adds = t.ops.filter((o) => o.op.kind === 'add');
      expect(elimSteps).toHaveLength(adds.length);
      adds.forEach((o, k) => {
        const m = o.op.kind === 'add' ? o.op.factor.neg() : Fraction.ZERO;
        expect(elimSteps[k]!.explanationTex!.endsWith(`= ${m.toTex()}`)).toBe(true);
        const after = views(elimSteps[k]!)[0]!.cells.map((r) => r.map((c) => c.value));
        expect(after).toEqual(o.after.map((r) => r.map((x) => x.toDisplay())));
      });
    }
  });

  it('row swaps keep cell keys with the row content (FLIP move, DET-AC-09)', () => {
    const steps = stepsOf(presetMatrix('row-swap'), ROW);
    const intro = views(steps[0]!)[0]!;
    const swap = views(steps.find((s) => s.title.startsWith('Swap rows'))!)[0]!;
    expect(swap.cells[0]![0]!.key).toBe(intro.cells[1]![0]!.key);
    expect(swap.cells[1]![0]!.key).toBe(intro.cells[0]![0]!.key);
  });

  it('DET-AC-04: a singular matrix shows the missing-pivot step and ends with det = 0, "singular"', () => {
    const steps = stepsOf(presetMatrix('singular'), ROW);
    const missing = steps.find((s) => s.title === 'No pivot in column 3: singular');
    expect(missing).toBeDefined();
    expect(missing!.narration).toMatch(/singular/);
    const last = finalOf(steps);
    expect(last.result!.tex).toBe('\\det A = 0');
    expect(last.title).toBe('det A = 0 (singular)');
    expect(last.narration).toMatch(/singular/);
    expect(last.annotations).toContainEqual(expect.objectContaining({ kind: 'callout', tone: 'warning', text: expect.stringMatching(/^Singular/) }));
    // No triangular-product step after a missing pivot.
    expect(steps.some((s) => s.title.startsWith('Triangular form'))).toBe(false);
  });

  it('DET-AC-04: zero row / zero column / zero matrix name the reason', () => {
    const zr = stepsOf(presetMatrix('zero-row'), ROW);
    expect(zr[0]!.annotations).toContainEqual(expect.objectContaining({ kind: 'callout', text: expect.stringMatching(/Row 2 of A is all zeros/) }));
    expect(finalOf(zr).narration).toMatch(/Row 2 of A is all zeros/);
    expect(finalDetTex(zr)).toBe('\\det A = 0');
    const zc = stepsOf(matrix([[1, 0, 2], [3, 0, 4], [5, 0, 6]]), ROW);
    expect(finalOf(zc).narration).toMatch(/Column 2 of A is all zeros/);
    const z = stepsOf(matrix([[0, 0, 0], [0, 0, 0], [0, 0, 0]]), COF);
    expect(finalOf(z).narration).toMatch(/Every entry of A is 0/);
    expect(finalDetTex(z)).toBe('\\det A = 0');
  });

  it('invertible matrices are labelled "invertible"', () => {
    const last = finalOf(stepsOf(presetMatrix('row-swap'), ROW));
    expect(last.title).toBe('det A = −8 (invertible)');
    expect(last.annotations).toContainEqual(expect.objectContaining({ kind: 'callout', tone: 'success' }));
  });

  it('the triangular step highlights the diagonal of U as the result', () => {
    const tri = stepsOf(presetMatrix('zero-column'), ROW).find((s) => s.title.startsWith('Triangular form'))!;
    const u = views(tri)[0]!;
    expect(u.label).toBe('U');
    u.cells.forEach((row, i) => expect(row[i]!.roles).toContain('result'));
  });
});

describe('determinantSteps: cofactor expansion', () => {
  it('DET-AC-01: final determinant for every reference case up to 4×4 (cofactor)', () => {
    for (const { name, a, det } of REFERENCE.filter((r) => r.a.length <= 4)) expect(finalDetTex(stepsOf(a, COF)), name).toBe(`\\det A = ${det.toTex()}`);
  });

  it('DET-AC-05: by default expands along the line with the most zeros (ties: lowest index, rows first)', () => {
    const a = presetMatrix('zero-column'); // column 2 has two zeros
    const steps = stepsOf(a, COF);
    expect(steps[1]!.title).toBe('Expand along column 2');
    expect(steps[1]!.narration).toMatch(/Column 2 has the most zeros \(2 zeros\)/);
    expect(chooseExpansionLine(a, (x) => x.isZero())).toEqual({ kind: 'col', index: 1 });
    // Tie: identity has 2 zeros on every line → row 1.
    expect(stepsOf(identity(3), COF)[1]!.title).toBe('Expand along row 1');
    // Row with the most zeros beats columns.
    expect(stepsOf(presetMatrix('zero-row'), COF)[1]!.title).toBe('Expand along row 2');
  });

  it('DET-AC-05: the user can override the expansion line; the determinant is unchanged', () => {
    const a = presetMatrix('sparse4');
    const auto = stepsOf(a, COF);
    for (const v of ['r1', 'r2', 'r3', 'r4', 'c1', 'c2', 'c3', 'c4']) {
      const line = parseLineOption(v);
      const steps = stepsOf(a, { method: 'cofactor', line });
      const name = line === 'auto' ? '' : `${line.kind === 'row' ? 'row' : 'column'} ${line.index + 1}`;
      expect(steps[1]!.title).toBe(`Expand along ${name}`);
      expect(steps[1]!.narration).toMatch(/You chose/);
      expect(finalDetTex(steps)).toBe(finalDetTex(auto));
    }
  });

  it('DET-AC-05: an override outside the matrix falls back to auto with a note', () => {
    const steps = stepsOf(presetMatrix('zero-column'), { method: 'cofactor', line: parseLineOption('r4') });
    expect(steps[1]!.title).toBe('Expand along column 2');
    expect(steps[0]!.annotations).toContainEqual(expect.objectContaining({ kind: 'callout', text: expect.stringMatching(/has no row 4/) }));
  });

  it('DET-AC-06: zero entries are shown as skipped terms', () => {
    const steps = stepsOf(presetMatrix('row-swap'), { method: 'cofactor', line: parseLineOption('r1') }); // row 1 = [0, 2, 1]
    const skipped = steps.filter((s) => /zero, skipped$/.test(s.title));
    expect(skipped.map((s) => s.title)).toEqual(['Term 11: zero, skipped']);
    expect(skipped[0]!.explanationTex).toBe('+\\,0\\cdot M_{11} = 0');
    expect(finalDetTex(steps)).toBe('\\det A = -8');
  });

  it('DET-AC-06: the sign of every term is (−1)^(i+j), including nested minors', () => {
    for (const p of PRESETS.filter((x) => x.values['A']!.length >= 3 && x.values['A']!.length <= 4)) {
      const steps = stepsOf(matrix(p.values['A']!), COF);
      for (const s of steps) {
        const m = /^Term (\d)(\d): minor/.exec(s.title);
        const z = /^Term (\d)(\d): zero, skipped/.exec(s.title);
        if (m) {
          const sign = (Number(m[1]) + Number(m[2])) % 2 === 0 ? '+' : '-';
          expect(s.annotations).toContainEqual(expect.objectContaining({ kind: 'chip', tex: sign, label: 'Sign' }));
          expect(s.explanationTex).toContain(`(-1)^{${m[1]}+${m[2]}}`);
        }
        if (z) {
          const sign = (Number(z[1]) + Number(z[2])) % 2 === 0 ? '+' : '-';
          expect(s.explanationTex!.startsWith(sign)).toBe(true);
        }
      }
      // Every expand step shows the checkerboard overlay.
      for (const s of steps.filter((x) => x.title.startsWith('Expand along'))) expect(s.annotations).toContainEqual(expect.objectContaining({ kind: 'sign-pattern' }));
    }
  });

  it('DET-AC-07: cofactor expansion is unavailable for 5×5 and explains why', () => {
    const r = determinantSteps(REFERENCE[5]!.a, COF);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.message).toBe(COFACTOR_LIMIT_MESSAGE);
      expect(r.message).toMatch(/limited to 4×4/);
      expect(r.message).toMatch(/120 terms/);
      expect(r.detail).toMatch(/Row reduction/);
    }
    expect(determinantSteps(REFERENCE[5]!.a, ROW).ok).toBe(true);
  });
});

describe('determinantSteps: both methods', () => {
  it('DET-AC-08: both methods give the same determinant for every preset ≤ 4×4 and 150 random matrices', () => {
    const cases = [...PRESETS.map((p) => matrix(p.values['A']!)).filter((a) => a.length <= 4), ...[2, 3, 4].flatMap((n) => randomMatrices(50, n, n + 3))];
    for (const a of cases) expect(finalDetTex(stepsOf(a, COF))).toBe(finalDetTex(stepsOf(a, ROW)));
  });

  it('DET-AC-10: a 2×2 input shows the ad − bc step with a, b, c, d tagged and highlighted (both methods)', () => {
    for (const method of ['row', 'cofactor'] as DetMethod[]) {
      const steps = stepsOf(matrix([[2, 1], [1, 3]]), { method, line: 'auto' });
      const f = steps.find((s) => s.title === '2×2 determinant: ad − bc');
      expect(f, method).toBeDefined();
      const v = views(f!)[0]!;
      expect(v.decoration).toBe('det-bars');
      expect(v.cells.map((r) => r.map((c) => c.tag))).toEqual([['a', 'b'], ['c', 'd']]);
      expect(v.cells[0]![0]!.roles).toEqual(['result']);
      expect(v.cells[1]![1]!.roles).toEqual(['result']);
      expect(v.cells[0]![1]!.roles).toEqual(['pivot']);
      expect(v.cells[1]![0]!.roles).toEqual(['pivot']);
      expect(f!.explanationTex).toContain('\\htmlClass{tex-result}{ad} - \\htmlClass{tex-pivot}{bc}');
      expect(f!.explanationTex!.endsWith('= 5')).toBe(true);
      expect(finalDetTex(steps)).toBe('\\det A = 5');
    }
  });

  it('n = 1 is a single (final) step for both methods', () => {
    for (const method of ['row', 'cofactor'] as DetMethod[]) {
      const steps = stepsOf(matrix([[-7]]), { method, line: 'auto' });
      expect(steps).toHaveLength(1);
      expect(steps[0]!.final).toBe(true);
      expect(steps[0]!.result!.tex).toBe('\\det A = -7');
      expect(stepsOf(matrix([[0]]), { method, line: 'auto' })[0]!.narration).toMatch(/singular/);
    }
  });

  it('UX-AC-05 / UX-AC-10: validateSteps passes for every preset and reference case, both methods', () => {
    const cases = [...PRESETS.map((p) => ({ name: p.id, a: matrix(p.values['A']!) })), ...REFERENCE.map((r) => ({ name: r.name, a: r.a }))];
    for (const { name, a } of cases)
      for (const method of ['row', 'cofactor'] as DetMethod[]) {
        if (method === 'cofactor' && a.length > 4) continue;
        expect(validateSteps(stepsOf(a, { method, line: 'auto' })), `${name} / ${method}`).toEqual([]);
      }
  });

  it('DET-AC-09: every step has an explanation, and every step after the intro highlights entries', () => {
    for (const p of PRESETS)
      for (const method of ['row', 'cofactor'] as DetMethod[]) {
        const a = matrix(p.values['A']!);
        if (method === 'cofactor' && a.length > 4) continue;
        const steps = stepsOf(a, { method, line: 'auto' });
        for (const [k, s] of steps.entries()) {
          expect(s.narration.length, `${p.id}/${method}/${s.id}`).toBeGreaterThan(20);
          expect(s.explanationTex, s.id).toBeTruthy();
          if (k === 0 && steps.length > 1) continue; // "Start with A" shows the untouched input
          if (s.title === 'Add the terms') continue; // shared cofactor summary step: value lives in the So-far box
          const highlighted = views(s).some((v) => v.cells.some((r) => r.some((c) => c.roles.length > 0)));
          expect(highlighted, `${p.id}/${method}: ${s.title}`).toBe(true);
        }
      }
  });

  it('DET-AC-09: consecutive steps keep the matrix key "A" so the viewer animates the transition', () => {
    for (const method of ['row', 'cofactor'] as DetMethod[]) {
      const steps = stepsOf(presetMatrix('sparse4'), { method, line: 'auto' });
      expect(views(steps[0]!)[0]!.key).toBe('A');
      expect(views(steps[1]!).some((v) => v.key === 'A')).toBe(true);
      // Some cell keys carry over between the intro and the next step.
      const k0 = new Set(views(steps[0]!).flatMap((v) => v.cells.flat().map((c) => c.key)));
      expect(views(steps[1]!).flatMap((v) => v.cells.flat().map((c) => c.key)).some((k) => k0.has(k))).toBe(true);
    }
  });

  it('PRD §4 determinism: the same input gives identical steps', () => {
    for (const method of ['row', 'cofactor'] as DetMethod[]) {
      const a = presetMatrix('fractions4');
      expect(JSON.stringify(stepsOf(a, { method, line: 'auto' }))).toBe(JSON.stringify(stepsOf(matrix(PRESETS.find((p) => p.id === 'fractions4')!.values['A']!), { method, line: 'auto' })));
    }
  });

  it('UX-AC-11: the largest inputs build all steps in < 300 ms', () => {
    const big5 = REFERENCE[5]!.a;
    const dense4 = matrix([[1, 2, 3, 4], [5, 6, 7, 8], [2, 3, 5, 7], [1, 4, 9, 16]]);
    let t = performance.now();
    determinantSteps(big5, ROW);
    expect(performance.now() - t).toBeLessThan(300);
    t = performance.now();
    determinantSteps(dense4, COF);
    expect(performance.now() - t).toBeLessThan(300);
  });

  it('rejects non-square input with a plain-language message', () => {
    const r = determinantSteps(matrix([[1, 2, 3], [4, 5, 6]]), ROW);
    expect(r.ok).toBe(false);
  });

  it('UX-AC-04: has at least 3 presets with the DESIGN §5.5 names, all of them valid', () => {
    expect(PRESETS.length).toBeGreaterThanOrEqual(3);
    const labels = PRESETS.map((p) => p.label);
    for (const l of ['Needs a row swap', 'Singular (det = 0)', '4×4 sparse']) expect(labels).toContain(l);
    for (const p of PRESETS) expect(determinantSteps(matrix(p.values['A']!), { method: (p.options?.['method'] as DetMethod) ?? 'row', line: 'auto' }).ok).toBe(true);
  });
});
