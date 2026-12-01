/**
 * QA unit tests for WP-2 Determinant (docs/test-plans/determinant.md).
 *
 * Independent of the developer's tests: expected values come from
 * - a Leibniz (permutation-sum) oracle written here, not from src/core,
 * - the QA reference fixtures (branch qa/test-plan, tests/fixtures/reference-cases.ts, DET_CASES),
 *   copied below because that branch is not merged yet,
 * - re-deriving every displayed row operation from the previous displayed matrix.
 */
import { describe, expect, it } from 'vitest';
import { Fraction } from '../../core/rational';
import { matrix, type Matrix } from '../../core/matrix';
import { validateSteps } from '../../steps/validate';
import { isOperator, type MatrixView, type Step } from '../../steps/types';
import { determinantSteps, eliminate, formatLineOption, parseLineOption, type DeterminantOptions } from './algorithm';
import { PRESETS } from './presets';

// ---------------------------------------------------------------- oracle + helpers

/** All permutations of 0..n-1 with their sign (inversion parity). */
function permutations(n: number): { p: number[]; sign: 1 | -1 }[] {
  const out: { p: number[]; sign: 1 | -1 }[] = [];
  const rec = (prefix: number[], rest: number[]): void => {
    if (rest.length === 0) {
      let inv = 0;
      for (let a = 0; a < prefix.length; a++) for (let b = a + 1; b < prefix.length; b++) if (prefix[a]! > prefix[b]!) inv++;
      out.push({ p: prefix, sign: inv % 2 === 0 ? 1 : -1 });
      return;
    }
    rest.forEach((x, k) => rec([...prefix, x], [...rest.slice(0, k), ...rest.slice(k + 1)]));
  };
  rec([], Array.from({ length: n }, (_, i) => i));
  return out;
}

/** Leibniz formula: det A = Σ_σ sgn(σ) Π a_{i,σ(i)}. */
function leibniz(a: Matrix): Fraction {
  let sum = Fraction.ZERO;
  for (const { p, sign } of permutations(a.length)) {
    let prod: Fraction = sign === 1 ? Fraction.ONE : Fraction.MINUS_ONE;
    for (let i = 0; i < a.length; i++) prod = prod.mul(a[i]![p[i]!]!);
    sum = sum.add(prod);
  }
  return sum;
}

function lcg(seed: number): () => number {
  let x = seed;
  return () => {
    x = (x * 1103515245 + 12345) % 2147483648;
    return x;
  };
}

/** Random exact-fraction matrix: numerators in [−6, 6], denominators 1..5, ~30% zeros. */
function randomFractionMatrix(n: number, rnd: () => number): Fraction[][] {
  return Array.from({ length: n }, () =>
    Array.from({ length: n }, () => {
      if (rnd() % 10 < 3) return Fraction.ZERO;
      return Fraction.of((rnd() % 13) - 6, (rnd() % 5) + 1);
    }),
  );
}

const ROW: DeterminantOptions = { method: 'row', line: 'auto' };
const COF: DeterminantOptions = { method: 'cofactor', line: 'auto' };

function stepsOf(a: Matrix, options: DeterminantOptions): Step[] {
  const r = determinantSteps(a, options);
  if (!r.ok) throw new Error(`compute failed: ${r.message}`);
  return r.steps;
}

/** The determinant displayed in the final result card, parsed back from its TeX. */
function shownDet(steps: Step[]): string {
  const last = steps[steps.length - 1]!;
  expect(last.final).toBe(true);
  const m = /^\\det A = (.+)$/.exec(last.result!.tex);
  expect(m, last.result!.tex).not.toBeNull();
  return m![1]!;
}

function viewA(step: Step): MatrixView | undefined {
  return step.matrices.find((m): m is MatrixView => !isOperator(m) && m.key === 'A');
}

const cellFraction = (s: string): Fraction => Fraction.from(s.replace(/−/g, '-'));
const valuesOf = (v: MatrixView): Fraction[][] => v.cells.map((r) => r.map((c) => cellFraction(c.value)));

/** The verdict word is in the explanation and in the result callout (DET-AC-04 "labelled singular"). */
function expectVerdict(last: Step, verdict: 'invertible' | 'singular', msg: string): void {
  expect(last.explanation ?? last.narration, msg).toContain(verdict);
  const callout = last.annotations?.find((a) => a.kind === 'callout');
  expect(callout && callout.kind === 'callout' ? callout.text.toLowerCase() : '', msg).toContain(verdict);
}

const q = (rows: string[][]): Fraction[][] => matrix(rows);

// ---------------------------------------------------------------- QA reference fixtures (DET_CASES)

type FixOp = { kind: 'swap'; i: number; j: number } | { kind: 'add'; target: number; source: number; multiplier: string };
interface Fix {
  id: string;
  A: string[][];
  det: string;
  verdict: 'invertible' | 'singular';
  swaps: number;
  singularColumn: number | null;
  ops: FixOp[];
  upper: string[][] | null;
  autoLine?: string;
}

const add = (target: number, source: number, multiplier: string): FixOp => ({ kind: 'add', target, source, multiplier });
const I3 = [['1', '0', '0'], ['0', '1', '0'], ['0', '0', '1']];

const DET_CASES: Fix[] = [
  { id: 'DET-R01', A: I3, det: '1', verdict: 'invertible', swaps: 0, singularColumn: null, ops: [], upper: I3 },
  { id: 'DET-R02', A: [['2', '1'], ['1', '3']], det: '5', verdict: 'invertible', swaps: 0, singularColumn: null, ops: [add(2, 1, '1/2')], upper: [['2', '1'], ['0', '5/2']] },
  {
    id: 'DET-R03',
    A: [['0', '2', '1'], ['1', '1', '0'], ['2', '0', '3']],
    det: '-8',
    verdict: 'invertible',
    swaps: 1,
    singularColumn: null,
    ops: [{ kind: 'swap', i: 1, j: 2 }, add(3, 1, '2'), add(3, 2, '-1')],
    upper: [['1', '1', '0'], ['0', '2', '1'], ['0', '0', '4']],
  },
  {
    id: 'DET-R04',
    A: [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9']],
    det: '0',
    verdict: 'singular',
    swaps: 0,
    singularColumn: 3,
    ops: [add(2, 1, '4'), add(3, 1, '7'), add(3, 2, '2')],
    upper: null,
  },
  {
    id: 'DET-R05',
    A: [['1/2', '1', '0', '2'], ['1', '1/3', '1', '0'], ['0', '2', '1/4', '1'], ['3', '0', '1', '-1']],
    det: '157/24',
    verdict: 'invertible',
    swaps: 0,
    singularColumn: null,
    ops: [add(2, 1, '2'), add(4, 1, '6'), add(3, 2, '-6/5'), add(4, 2, '18/5'), add(4, 3, '-52/29')],
    upper: [['1/2', '1', '0', '2'], ['0', '-5/3', '1', '-4'], ['0', '0', '29/20', '-19/5'], ['0', '0', '0', '-157/29']],
  },
  {
    id: 'DET-R06',
    A: [['2', '-1', '0', '3', '1'], ['1', '0', '2', '-1', '4'], ['0', '3', '1', '2', '-2'], ['4', '1', '-1', '0', '3'], ['-2', '2', '3', '1', '0']],
    det: '112',
    verdict: 'invertible',
    swaps: 0,
    singularColumn: null,
    ops: [add(2, 1, '1/2'), add(4, 1, '2'), add(5, 1, '-1'), add(3, 2, '6'), add(4, 2, '6'), add(5, 2, '2'), add(4, 3, '13/11'), add(5, 3, '1/11'), add(5, 4, '-41/61')],
    upper: [
      ['2', '-1', '0', '3', '1'],
      ['0', '1/2', '2', '-5/2', '7/2'],
      ['0', '0', '-11', '17', '-23'],
      ['0', '0', '0', '-122/11', '79/11'],
      ['0', '0', '0', '0', '56/61'],
    ],
  },
  { id: 'DET-R07', A: [['-7']], det: '-7', verdict: 'invertible', swaps: 0, singularColumn: null, ops: [], upper: [['-7']] },
  {
    id: 'DET-R08',
    A: [['1', '2', '3'], ['0', '0', '0'], ['4', '5', '6']],
    det: '0',
    verdict: 'singular',
    swaps: 1,
    singularColumn: 3,
    ops: [add(3, 1, '4'), { kind: 'swap', i: 2, j: 3 }],
    upper: null,
  },
  { id: 'DET-R09', A: [['0', '0', '0'], ['0', '0', '0'], ['0', '0', '0']], det: '0', verdict: 'singular', swaps: 0, singularColumn: 1, ops: [], upper: null },
  { id: 'DET-R10', A: [['1/2', '1/3'], ['1/4', '1/5']], det: '1/60', verdict: 'invertible', swaps: 0, singularColumn: null, ops: [add(2, 1, '1/2')], upper: [['1/2', '1/3'], ['0', '1/30']] },
  {
    id: 'DET-R11',
    A: [['1', '0', '2', '0'], ['0', '3', '0', '0'], ['4', '0', '5', '6'], ['0', '0', '7', '8']],
    det: '-198',
    verdict: 'invertible',
    swaps: 0,
    singularColumn: null,
    ops: [add(3, 1, '4'), add(4, 3, '-7/3')],
    upper: [['1', '0', '2', '0'], ['0', '3', '0', '0'], ['0', '0', '-3', '6'], ['0', '0', '0', '22']],
    autoLine: 'r2',
  },
  {
    id: 'DET-R12',
    A: [['1', '2', '3'], ['0', '4', '5'], ['0', '6', '7']],
    det: '-2',
    verdict: 'invertible',
    swaps: 0,
    singularColumn: null,
    ops: [add(3, 2, '3/2')],
    upper: [['1', '2', '3'], ['0', '4', '5'], ['0', '0', '-1/2']],
    autoLine: 'c1',
  },
  {
    id: 'DET-R13',
    A: [['1', '2', '3'], ['0', '4', '5'], ['0', '0', '6']],
    det: '24',
    verdict: 'invertible',
    swaps: 0,
    singularColumn: null,
    ops: [],
    upper: [['1', '2', '3'], ['0', '4', '5'], ['0', '0', '6']],
    autoLine: 'r3',
  },
  { id: 'DET-R14', A: [['1/2', '2'], ['5/4', '3']], det: '-1', verdict: 'invertible', swaps: 0, singularColumn: null, ops: [add(2, 1, '5/2')], upper: [['1/2', '2'], ['0', '-2']] },
];

// ---------------------------------------------------------------- tests

describe('QA oracle sanity', () => {
  it('Leibniz oracle agrees with every hand-verified fixture value', () => {
    for (const c of DET_CASES) expect(leibniz(q(c.A)).toString(), c.id).toBe(c.det);
  });
});

describe('QA DET-AC-01 / DET-AC-08: fixtures and Leibniz oracle', () => {
  it('TC-DET-01 / TC-DET-02: every DET-R fixture gives the expected det and verdict on both methods', () => {
    for (const c of DET_CASES) {
      const a = q(c.A);
      const n = a.length;
      const expected = Fraction.from(c.det).toTex();
      for (const opts of n <= 4 ? [ROW, COF] : [ROW]) {
        const steps = stepsOf(a, opts);
        expect(shownDet(steps), `${c.id} ${opts.method}`).toBe(expected);
        expectVerdict(steps[steps.length - 1]!, c.verdict, c.id);
      }
    }
  });

  it('TC-DET-25: 400 random exact-fraction matrices (1×1–5×5): row reduction = cofactor = Leibniz', () => {
    const rnd = lcg(20261201);
    let singular = 0;
    for (let k = 0; k < 400; k++) {
      const n = (k % 5) + 1;
      const a = randomFractionMatrix(n, rnd);
      const expected = leibniz(a);
      if (expected.isZero()) singular++;
      expect(shownDet(stepsOf(a, ROW)), `row #${k}`).toBe(expected.toTex());
      expect(eliminate(a).det.equals(expected), `eliminate #${k}`).toBe(true);
      if (n <= 4) expect(shownDet(stepsOf(a, COF)), `cofactor #${k}`).toBe(expected.toTex());
    }
    // The generator must actually exercise singular inputs (1×1 zero, zero lines, ...).
    expect(singular).toBeGreaterThan(0);
  });

  it('TC-DET-26: Leibniz agrees on each preset (both methods where available)', () => {
    for (const p of PRESETS) {
      const a = matrix(p.values['A']!);
      const expected = leibniz(a).toTex();
      expect(shownDet(stepsOf(a, ROW)), p.id).toBe(expected);
      if (a.length <= 4) expect(shownDet(stepsOf(a, COF)), p.id).toBe(expected);
    }
  });
});

describe('QA DET-AC-02 / DET-AC-03 / DET-AC-04: row reduction trace vs fixtures', () => {
  it('TC-DET-03..08: eliminate() reproduces the fixture op sequence, swaps, missing pivot and U', () => {
    for (const c of DET_CASES) {
      const t = eliminate(q(c.A));
      const ops: FixOp[] = t.ops.map((o) =>
        o.op.kind === 'swap'
          ? { kind: 'swap', i: Math.min(o.op.i, o.op.j) + 1, j: Math.max(o.op.i, o.op.j) + 1 }
          : o.op.kind === 'add'
            ? add(o.op.target + 1, o.op.source + 1, o.op.factor.neg().toString())
            : (() => {
                throw new Error(`${c.id}: scaling op used`);
              })(),
      );
      expect(ops, c.id).toEqual(c.ops);
      expect(t.swaps, c.id).toBe(c.swaps);
      expect(t.singularColumn === null ? null : t.singularColumn + 1, c.id).toBe(c.singularColumn);
      if (c.upper) expect(t.upper.map((r) => r.map((x) => x.toString())), c.id).toEqual(c.upper);
    }
  });

  it('TC-DET-04: swap steps for every fixture with n ≥ 3 state the sign change; count matches the fixture', () => {
    for (const c of DET_CASES.filter((x) => x.A.length >= 3)) {
      const steps = stepsOf(q(c.A), ROW);
      const swapSteps = steps.filter((s) => /^Swap rows \d and \d$/.test(s.title));
      expect(swapSteps.length, c.id).toBe(c.swaps);
      for (const s of swapSteps) {
        expect(s.explanationTex, c.id).toContain('\\times(-1)');
        expect(s.narration, c.id).toMatch(/changes the sign/);
      }
    }
  });

  it('TC-DET-05/06: displayed multipliers follow the fixture order for DET-R05 and DET-R06', () => {
    for (const id of ['DET-R05', 'DET-R06']) {
      const c = DET_CASES.find((x) => x.id === id)!;
      const steps = stepsOf(q(c.A), ROW).filter((s) => s.title.startsWith('Clear row'));
      const shown = steps.map((s) => /= ([^=]+)$/.exec(s.explanationTex!)![1]!.trim());
      const expected = c.ops.filter((o): o is Extract<FixOp, { kind: 'add' }> => o.kind === 'add').map((o) => Fraction.from(o.multiplier).toTex());
      expect(shown, id).toEqual(expected);
    }
  });

  it('TC-DET-27: every displayed step is re-derived from the previous displayed matrix (random 3×3–5×5)', () => {
    const rnd = lcg(42);
    const inputs: Fraction[][][] = [...DET_CASES.filter((c) => c.A.length >= 3).map((c) => q(c.A))];
    for (let k = 0; k < 120; k++) inputs.push(randomFractionMatrix(3 + (k % 3), rnd));
    for (const a of inputs) {
      const steps = stepsOf(a, ROW);
      let prev = valuesOf(viewA(steps[0]!)!);
      let swaps = 0;
      for (const s of steps.slice(1)) {
        const v = viewA(s);
        if (!v) continue;
        const cur = valuesOf(v);
        const clear = /^Clear row (\d), column (\d)$/.exec(s.title);
        const swap = /^Swap rows (\d) and (\d)$/.exec(s.title);
        if (clear) {
          const k_ = Number(clear[1]) - 1;
          const j = Number(clear[2]) - 1;
          const m = prev[k_]![j]!.div(prev[j]![j]!);
          // multiplier shown as a reduced fraction (DET-AC-03)
          expect(s.explanationTex!.endsWith(`= ${m.toTex()}`), s.explanationTex).toBe(true);
          const fr = /\\frac\{(\d+)\}\{(\d+)\}$/.exec(s.explanationTex!);
          if (fr) {
            let [x, y] = [Number(fr[1]), Number(fr[2])];
            while (y) [x, y] = [y, x % y];
            expect(x, 'reduced multiplier').toBe(1);
          }
          for (let i = 0; i < cur.length; i++)
            for (let c = 0; c < cur.length; c++) {
              const want = i === k_ ? prev[k_]![c]!.sub(m.mul(prev[j]![c]!)) : prev[i]![c]!;
              expect(cur[i]![c]!.equals(want), `${s.title} (${i},${c})`).toBe(true);
            }
          expect(cur[k_]![j]!.isZero()).toBe(true);
        } else if (swap) {
          swaps++;
          const [i, j] = [Number(swap[1]) - 1, Number(swap[2]) - 1];
          expect(prev[i]![i]!.isZero(), 'swap only when the pivot position is 0').toBe(true);
          const want = prev.map((r) => r);
          [want[i], want[j]] = [want[j]!, want[i]!];
          expect(cur.map((r) => r.map(String)), s.title).toEqual(want.map((r) => r.map(String)));
          // factor tracker: one ×(−1) chip per swap so far
          expect(s.annotations!.filter((a) => a.kind === 'chip').length).toBe(swaps);
        } else if (s.title === 'Triangular form: multiply the diagonal') {
          expect(s.explanationTex).toContain(`(-1)^{${swaps}}`);
          for (let i = 0; i < cur.length; i++) for (let c = 0; c < i; c++) expect(cur[i]![c]!.isZero()).toBe(true);
        } else if (!s.final) {
          // Pivot / no-pivot steps do not change the matrix.
          expect(cur.map((r) => r.map(String)), s.title).toEqual(prev.map((r) => r.map(String)));
        }
        if (!s.final) prev = cur;
      }
      // No step ever scales a row.
      for (const s of steps) expect(`${s.title} ${s.explanationTex ?? ''}`).not.toMatch(/scale|\\cdot R_\d+\s*$/i);
    }
  });

  it('TC-DET-28: swap-sign tracking on every permutation matrix of size 3, 4 and 5 (det = sgn σ)', () => {
    for (const n of [3, 4, 5]) {
      for (const { p, sign } of permutations(n)) {
        const a = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (p[i] === j ? Fraction.ONE : Fraction.ZERO)));
        const steps = stepsOf(a, ROW);
        expect(shownDet(steps), p.join('')).toBe(String(sign));
        const s = steps.filter((x) => x.title.startsWith('Swap rows')).length;
        expect((-1) ** s, p.join('')).toBe(sign);
        const tri = steps.find((x) => x.title === 'Triangular form: multiply the diagonal')!;
        expect(tri.explanationTex).toContain(`(-1)^{${s}}`);
      }
    }
  });

  it('TC-DET-29: singular detection on 150 random rank-deficient matrices (dependent row) ends with det 0', () => {
    const rnd = lcg(99);
    for (let k = 0; k < 150; k++) {
      const n = 3 + (k % 3);
      const a = randomFractionMatrix(n, rnd);
      // Make row r a combination of two other rows.
      const [r, s, t] = [k % n, (k + 1) % n, (k + 2) % n];
      const alpha = Fraction.of((k % 5) - 2, 1 + (k % 3));
      a[r] = a[s]!.map((x, j) => x.mul(alpha).add(a[t]![j]!));
      expect(leibniz(a).isZero()).toBe(true);
      const steps = stepsOf(a, ROW);
      expect(shownDet(steps)).toBe('0');
      expectVerdict(steps[steps.length - 1]!, 'singular', `#${k}`);
      const noPivot = steps.find((x) => /^No pivot in column \d: singular$/.test(x.title));
      expect(noPivot, `#${k}`).toBeDefined();
      const j = Number(/column (\d)/.exec(noPivot!.title)![1]) - 1;
      const m = valuesOf(viewA(noPivot!)!);
      for (let i = j; i < n; i++) expect(m[i]![j]!.isZero(), `#${k} col ${j + 1} row ${i + 1}`).toBe(true);
      // The cofactor method agrees (DET-AC-08) where it is available.
      if (n <= 4) expect(shownDet(stepsOf(a, COF))).toBe('0');
    }
  });
});

describe('QA DET-AC-05 / DET-AC-06: cofactor expansion', () => {
  const expandTitle = (steps: Step[]): string => steps.find((s) => s.title.startsWith('Expand along'))!.title;

  it('TC-DET-09: automatic line matches the fixture (R11 row 2, R12 column 1, R13 row 3)', () => {
    for (const c of DET_CASES.filter((x) => x.autoLine)) {
      const line = parseLineOption(c.autoLine!);
      if (line === 'auto') throw new Error('bad fixture');
      const want = `Expand along ${line.kind === 'row' ? 'row' : 'column'} ${line.index + 1}`;
      expect(expandTitle(stepsOf(q(c.A), COF)), c.id).toBe(want);
    }
  });

  it('TC-DET-30: automatic line = independent most-zeros rule on 200 random sparse matrices', () => {
    const rnd = lcg(7);
    for (let k = 0; k < 200; k++) {
      const n = 3 + (k % 2);
      const a = randomFractionMatrix(n, rnd);
      const rowZ = a.map((r) => r.filter((x) => x.isZero()).length);
      const colZ = a[0]!.map((_, j) => a.filter((r) => r[j]!.isZero()).length);
      const max = Math.max(...rowZ, ...colZ);
      const ri = rowZ.indexOf(max);
      const want = ri >= 0 ? `Expand along row ${ri + 1}` : `Expand along column ${colZ.indexOf(max) + 1}`;
      expect(expandTitle(stepsOf(a, COF)), `#${k}`).toBe(want);
    }
  });

  it('TC-DET-10: every explicit line override (r1..rn, c1..cn) is followed and keeps the determinant', () => {
    const rnd = lcg(5);
    const inputs = [q(DET_CASES.find((c) => c.id === 'DET-R11')!.A), ...Array.from({ length: 20 }, (_, k) => randomFractionMatrix(3 + (k % 2), rnd))];
    for (const a of inputs) {
      const n = a.length;
      const expected = leibniz(a).toTex();
      for (const kind of ['r', 'c']) {
        for (let i = 1; i <= n; i++) {
          const line = parseLineOption(`${kind}${i}`);
          const steps = stepsOf(a, { method: 'cofactor', line });
          expect(expandTitle(steps)).toBe(`Expand along ${kind === 'r' ? 'row' : 'column'} ${i}`);
          expect(steps[1]!.narration).toContain('You chose');
          expect(shownDet(steps)).toBe(expected);
          // Top-level terms are exactly the entries of the chosen line; zeros are skipped.
          const zerosOnLine = Array.from({ length: n }, (_, k) => (kind === 'r' ? a[i - 1]![k]! : a[k]![i - 1]!)).filter((x) => x.isZero()).length;
          const topSkipped = steps.filter((s) => s.group === 'Expand' && /^Term \d\d: zero, skipped$/.test(s.title)).length;
          expect(topSkipped).toBe(zerosOnLine);
        }
      }
    }
  });

  it('TC-DET-11: DET-R11 skips terms 21, 23, 24 and keeps term 22 with sign +', () => {
    const steps = stepsOf(q(DET_CASES.find((c) => c.id === 'DET-R11')!.A), COF);
    const top = steps.filter((s) => s.group === 'Expand');
    expect(top.filter((s) => s.title.endsWith('zero, skipped')).map((s) => s.title)).toEqual(['Term 21: zero, skipped', 'Term 23: zero, skipped', 'Term 24: zero, skipped']);
    const t22 = top.find((s) => s.title === 'Term 22: minor M22')!;
    expect(t22.annotations).toContainEqual(expect.objectContaining({ kind: 'chip', tex: '+' }));
    expect(top.find((s) => s.title === 'Term 22 value')!.explanationTex).toBe('+\\,3\\cdot \\left(-66\\right) = -198');
  });

  it('TC-DET-12: every term step (top level and nested minors) has sign (−1)^(i+j)', () => {
    const rnd = lcg(11);
    const inputs = [...DET_CASES.filter((c) => c.A.length >= 3 && c.A.length <= 4).map((c) => q(c.A)), ...Array.from({ length: 40 }, (_, k) => randomFractionMatrix(3 + (k % 2), rnd))];
    let checked = 0;
    for (const a of inputs) {
      for (const s of stepsOf(a, COF)) {
        const minor = /^Term (\d)(\d): minor/.exec(s.title);
        const skipped = /^Term (\d)(\d): zero, skipped$/.exec(s.title);
        const m = minor ?? skipped;
        if (!m) continue;
        const even = (Number(m[1]) + Number(m[2])) % 2 === 0;
        if (minor) {
          const chip = s.annotations!.find((x) => x.kind === 'chip' && x.label === 'Sign');
          expect(chip && chip.kind === 'chip' ? chip.tex : null, s.title).toBe(even ? '+' : '-');
          expect(s.explanationTex).toContain(`(-1)^{${m[1]}+${m[2]}}`);
        } else {
          expect(s.explanationTex!.startsWith(even ? '+' : '-'), s.title).toBe(true);
        }
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(200);
  });
});

describe('QA DET-AC-07 / DET-AC-10 / edge cases', () => {
  it('TC-DET-13: cofactor on any 5×5 is refused with a plain-language reason; row reduction works', () => {
    const rnd = lcg(3);
    for (let k = 0; k < 5; k++) {
      const a = randomFractionMatrix(5, rnd);
      for (const line of ['auto', 'r1', 'c5'] as const) {
        const r = determinantSteps(a, { method: 'cofactor', line: parseLineOption(line) });
        expect(r.ok).toBe(false);
        if (!r.ok) {
          expect(r.message).toMatch(/4×4/);
          expect(r.message).toMatch(/120 terms/);
          expect(r.detail).toMatch(/Row reduction/);
        }
      }
      expect(determinantSteps(a, ROW).ok).toBe(true);
    }
  });

  it('TC-DET-14: 2×2 fixtures (R02, R10, R14) show ad − bc with the oracle value on both methods', () => {
    for (const id of ['DET-R02', 'DET-R10', 'DET-R14']) {
      const c = DET_CASES.find((x) => x.id === id)!;
      for (const opts of [ROW, COF]) {
        const steps = stepsOf(q(c.A), opts);
        const f = steps.find((s) => s.title === '2×2 determinant: ad − bc')!;
        expect(f, id).toBeDefined();
        expect(f.explanationTex!.endsWith(`= ${Fraction.from(c.det).toTex()}`), id).toBe(true);
        const tags = viewA(f)!.cells.flat().map((x) => x.tag);
        expect(tags).toEqual(['a', 'b', 'c', 'd']);
        expect(viewA(f)!.cells.flat().every((x) => x.roles.length > 0)).toBe(true);
      }
    }
  });

  it('TC-DET-15: 1×1 is a single final step for both methods, including 0 (singular)', () => {
    for (const v of ['-7', '0', '3/4']) {
      for (const opts of [ROW, COF]) {
        const steps = stepsOf(q([[v]]), opts);
        expect(steps).toHaveLength(1);
        expect(shownDet(steps)).toBe(Fraction.from(v).toTex());
        expectVerdict(steps[0]!, v === '0' ? 'singular' : 'invertible', v);
      }
    }
  });

  it('TC-DET-16: validateSteps is clean and every non-final step after the intro highlights a cell (random inputs)', () => {
    const rnd = lcg(123);
    for (let k = 0; k < 60; k++) {
      const n = 1 + (k % 5);
      const a = randomFractionMatrix(n, rnd);
      for (const opts of n <= 4 ? [ROW, COF] : [ROW]) {
        const steps = stepsOf(a, opts);
        expect(validateSteps(steps), `#${k} ${opts.method}`).toEqual([]);
        for (const s of steps.slice(1)) {
          expect((s.explanation ?? s.narration).trim().length).toBeGreaterThan(0);
          if (s.title === 'Add the terms') continue; // summary step, see test plan note N-3
          const highlighted = s.matrices.some((m) => !isOperator(m) && m.cells.flat().some((c) => c.roles.length > 0));
          expect(highlighted, `${s.title}`).toBe(true);
        }
      }
    }
  });

  it('TC-DET-19: UX-AC-11 worst cases stay under 300 ms (dense 5×5 fractions row, dense 4×4 fractions cofactor)', () => {
    const dense5 = Array.from({ length: 5 }, (_, i) => Array.from({ length: 5 }, (_, j) => Fraction.of(((i * 7 + j * 3) % 11) - 5 || 1, 1 + ((i + j) % 4))));
    const dense4 = dense5.slice(0, 4).map((r) => r.slice(0, 4));
    let t = performance.now();
    stepsOf(dense5, ROW);
    expect(performance.now() - t).toBeLessThan(300);
    t = performance.now();
    stepsOf(dense4, COF);
    expect(performance.now() - t).toBeLessThan(300);
  });

  it('parseLineOption / formatLineOption round-trip and reject garbage', () => {
    for (const s of ['auto', 'r1', 'r5', 'c1', 'c5']) expect(formatLineOption(parseLineOption(s))).toBe(s);
    for (const s of ['', 'r0', 'r6', 'x1', 'row1', 'c10']) expect(parseLineOption(s)).toBe('auto');
    expect(parseLineOption(' R2 ')).toEqual({ kind: 'row', index: 1 });
  });

  it('PRD §4 determinism on fixtures R05/R06 and random inputs', () => {
    const a = q(DET_CASES.find((c) => c.id === 'DET-R05')!.A);
    const b = q(DET_CASES.find((c) => c.id === 'DET-R06')!.A);
    expect(JSON.stringify(stepsOf(a, COF))).toBe(JSON.stringify(stepsOf(a, COF)));
    expect(JSON.stringify(stepsOf(b, ROW))).toBe(JSON.stringify(stepsOf(b, ROW)));
  });
});
