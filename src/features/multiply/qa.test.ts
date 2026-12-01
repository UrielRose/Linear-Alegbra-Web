/**
 * QA unit tests for matrix multiplication (docs/test-plans/multiplication.md).
 *
 * Independent of the developer's algorithm.test.ts: the expected products come from a
 * naive BigInt rational implementation written here (no use of src/core arithmetic), and
 * from hand-verified reference values. Inputs are generated from a seeded PRNG so failures
 * are reproducible.
 */
import { describe, expect, it } from 'vitest';
import { Fraction } from '../../core/rational';
import { validateSteps } from '../../steps/validate';
import { isOperator, type MatrixView, type Step } from '../../steps/types';
import { checkDimensions, multiplySteps, type MultiplyOptions } from './algorithm';
import { PRESETS } from './presets';

// ---- independent exact rational arithmetic (BigInt pairs) ---------------------------

type Q = { n: bigint; d: bigint };
const babs = (x: bigint): bigint => (x < 0n ? -x : x);
const bgcd = (a: bigint, b: bigint): bigint => {
  a = babs(a);
  b = babs(b);
  while (b) [a, b] = [b, a % b];
  return a;
};
function q(n: bigint, d = 1n): Q {
  if (d === 0n) throw new Error('zero denominator');
  if (d < 0n) [n, d] = [-n, -d];
  const g = bgcd(n, d) || 1n;
  return { n: n / g, d: d / g };
}
const qadd = (a: Q, b: Q): Q => q(a.n * b.d + b.n * a.d, a.d * b.d);
const qmul = (a: Q, b: Q): Q => q(a.n * b.n, a.d * b.d);
/** Expected cell display: reduced, U+2212 minus, integers without "/1". */
const qshow = (x: Q): string => `${x.n < 0n ? '−' : ''}${babs(x.n)}${x.d === 1n ? '' : `/${x.d}`}`;
/** Parse the app's accepted syntax independently (integer, a/b, finite decimal). */
function qparse(s: string): Q {
  const t = s.trim().replace('−', '-');
  const f = /^(-?\d+)\/(-?\d+)$/.exec(t);
  if (f) return q(BigInt(f[1]!), BigInt(f[2]!));
  const dm = /^(-?)(\d*)\.?(\d*)$/.exec(t)!;
  const digits = dm[3] ?? '';
  const n = BigInt(`${dm[2] || '0'}${digits}`);
  return q(dm[1] === '-' ? -n : n, 10n ** BigInt(digits.length));
}
function naiveProduct(a: Q[][], b: Q[][]): Q[][] {
  return a.map((row) => b[0]!.map((_, j) => row.reduce((s, x, k) => qadd(s, qmul(x, b[k]![j]!)), q(0n))));
}

// ---- seeded inputs -------------------------------------------------------------------

function prng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}
const int = (r: () => number, lo: number, hi: number): number => lo + Math.floor(r() * (hi - lo + 1));
/** A random entry string in one of the accepted syntaxes. */
function randomEntry(r: () => number): string {
  const kind = int(r, 0, 3);
  if (kind === 0) return String(int(r, -9, 9));
  if (kind === 1) return `${int(r, -12, 12)}/${int(r, 1, 9) * (r() < 0.2 ? -1 : 1)}`;
  if (kind === 2) return `${r() < 0.5 ? '-' : ''}${int(r, 0, 3)}.${int(r, 0, 99).toString().padStart(2, '0')}`;
  return '0';
}
const randomRaw = (r: () => number, m: number, n: number): string[][] => Array.from({ length: m }, () => Array.from({ length: n }, () => randomEntry(r)));
const toApp = (raw: string[][]): Fraction[][] =>
  raw.map((row) =>
    row.map((s) => {
      const p = Fraction.parse(s);
      if (!p.ok) throw new Error(`bad entry ${s}`);
      return p.value;
    }),
  );
const toQ = (raw: string[][]): Q[][] => raw.map((row) => row.map(qparse));

// ---- step helpers -----------------------------------------------------------------------

const ENTRY: MultiplyOptions = { granularity: 'entry', showProducts: false };
const DETAIL: MultiplyOptions = { granularity: 'entry', showProducts: true };
const ROW: MultiplyOptions = { granularity: 'row', showProducts: false };

function run(a: Fraction[][], b: Fraction[][], o: MultiplyOptions): Step[] {
  const r = multiplySteps(a, b, o);
  if (!r.ok) throw new Error(r.message);
  return r.steps;
}
function mat(step: Step, key: string): MatrixView {
  const v = step.matrices.find((x) => x.key === key);
  if (!v || isOperator(v)) throw new Error(`no ${key}`);
  return v;
}
const values = (v: MatrixView): string[][] => v.cells.map((r) => r.map((c) => c.value));
/** "i,j" of every cell carrying any role (0-based). */
const highlighted = (v: MatrixView): string[] => v.cells.flatMap((r, i) => r.flatMap((c, j) => (c.roles.length ? [`${i},${j}`] : [])));

// ---- tests -------------------------------------------------------------------------------

describe('QA-U-01 MUL-AC-01 / MUL-AC-08: randomized exact products match an independent naive implementation', () => {
  it('QA-U-01 300 random pairs (all sizes 1..5, integers, fractions, decimals) in all three modes', () => {
    const r = prng(20261201);
    for (let t = 0; t < 300; t++) {
      const m = int(r, 1, 5);
      const n = int(r, 1, 5);
      const p = int(r, 1, 5);
      const ra = randomRaw(r, m, n);
      const rb = randomRaw(r, n, p);
      const expected = naiveProduct(toQ(ra), toQ(rb)).map((row) => row.map(qshow));
      for (const o of [ENTRY, DETAIL, ROW]) {
        const s = run(toApp(ra), toApp(rb), o);
        const last = s[s.length - 1]!;
        expect(last.final, `case ${t}`).toBe(true);
        expect(values(mat(last, 'C')), `case ${t} A=${JSON.stringify(ra)} B=${JSON.stringify(rb)}`).toEqual(expected);
      }
    }
  });

  it('QA-U-02 hand-verified reference products (PRD §7 MUL set + presets)', () => {
    const cases: [string, string[][], string[][], string[][]][] = [
      // 2×3 · 3×2: c11 = 1+0+6, c12 = 2+2−3, c21 = 4+0+12, c22 = 8+5−6
      ['2×3·3×2', [['1', '2', '3'], ['4', '5', '6']], [['1', '2'], ['0', '1'], ['2', '-1']], [['7', '1'], ['16', '7']]],
      // 1×3 · 3×1: 4 + 0 − 3
      ['1×3·3×1', [['1', '-2', '3']], [['4'], ['0'], ['-1']], [['1']]],
      // 3×1 · 1×3 outer product
      ['3×1·1×3', [['1'], ['2'], ['-1']], [['3', '0', '1/2']], [['3', '0', '1/2'], ['6', '0', '1'], ['−3', '0', '−1/2']]],
      // fractions: 1 − 1 = 0; 1/6 + 4/5 = 29/30; 3/2 + 3/2 = 3; 1/4 − 6/5 = −19/20
      ['fractions', [['1/2', '2/3'], ['3/4', '-1']], [['2', '1/3'], ['-3/2', '6/5']], [['0', '29/30'], ['3', '−19/20']]],
      // 2×2 preset: 5+14, 6+16, 15+28, 18+32
      ['2×2', [['1', '2'], ['3', '4']], [['5', '6'], ['7', '8']], [['19', '22'], ['43', '50']]],
      // rotation · scale
      ['rot·scale', [['0', '-1'], ['1', '0']], [['2', '0'], ['0', '3']], [['0', '−3'], ['2', '0']]],
      // decimals + unreduced input: 0.5·(2/4) + (−0.25)·4 = 1/4 − 1 = −3/4
      ['decimals', [['0.5', '-0.25']], [['2/4'], ['4']], [['−3/4']]],
      // negative denominator and cancellation to an integer: (3/−4)·(−8/3) = 2
      ['neg-den', [['3/-4']], [['-8/3']], [['2']]],
      // zero matrix
      ['zero', [['0', '0'], ['0', '0']], [['7', '-1/3'], ['2', '5']], [['0', '0'], ['0', '0']]],
      // B·A of the mismatch-ba preset: [[1,0],[2,1]]·[[1,2,3],[4,5,6]]
      ['B·A swap', [['1', '0'], ['2', '1']], [['1', '2', '3'], ['4', '5', '6']], [['1', '2', '3'], ['6', '9', '12']]],
    ];
    for (const [name, a, b, c] of cases)
      for (const o of [ENTRY, DETAIL, ROW]) {
        const s = run(toApp(a), toApp(b), o);
        expect(values(mat(s[s.length - 1]!, 'C')), name).toEqual(c);
      }
  });
});

describe('QA-U-03 MUL-AC-02 / MUL-AC-03: dimension check over every size combination', () => {
  it('QA-U-03 all 625 (m, n, q, p) combinations: ok ⇔ n = q, reverseDefined ⇔ p = m, mismatch → one step and no C', () => {
    for (let m = 1; m <= 5; m++)
      for (let n = 1; n <= 5; n++)
        for (let qq = 1; qq <= 5; qq++)
          for (let p = 1; p <= 5; p++) {
            const a = toApp(Array.from({ length: m }, () => Array.from({ length: n }, () => '1')));
            const b = toApp(Array.from({ length: qq }, () => Array.from({ length: p }, () => '1')));
            const d = checkDimensions(a, b);
            const r = multiplySteps(a, b, ENTRY);
            expect(r.ok).toBe(true);
            if (!r.ok) continue;
            if (n === qq) {
              expect(d).toEqual({ ok: true, m, n, p });
              const first = r.steps[0]!;
              const c = mat(first, 'C');
              expect([c.cells.length, c.cells[0]!.length]).toEqual([m, p]);
              expect(first.explanationTex!.endsWith(`${m} \\times ${p}`)).toBe(true);
              expect(first.narration).toContain(`is ${m} by ${p}`);
            } else {
              expect(d).toEqual({ ok: false, aCols: n, bRows: qq, reverseDefined: p === m });
              expect(r.steps).toHaveLength(1);
              const s = r.steps[0]!;
              expect(s.matrices.some((x) => x.key === 'C')).toBe(false);
              const err = s.annotations?.find((x) => x.kind === 'callout' && x.tone === 'error');
              const text = err && 'text' in err ? err.text : '';
              const plural = (k: number, w: string): string => `${k} ${w}${k === 1 ? '' : 's'}`;
              expect(text).toBe(`A has ${plural(n, 'column')} but B has ${plural(qq, 'row')}. To multiply, the number of columns of A must equal the number of rows of B.`);
              expect(validateSteps(r.steps)).toEqual([]);
            }
          }
  });
});

describe('QA-U-04 MUL-AC-04 / MUL-AC-05 / MUL-AC-06: step sequence verified against the naive product', () => {
  const r = prng(42);
  const sizes: [number, number, number][] = [
    [1, 1, 1],
    [1, 4, 1],
    [4, 1, 3],
    [2, 3, 4],
    [3, 3, 3],
    [5, 2, 5],
  ];
  for (const [m, n, p] of sizes) {
    const ra = randomRaw(r, m, n);
    const rb = randomRaw(r, n, p);
    const A = toApp(ra);
    const B = toApp(rb);
    const expected = naiveProduct(toQ(ra), toQ(rb));
    const qa = toQ(ra);
    const qb = toQ(rb);

    it(`QA-U-04 per entry ${m}×${n}·${n}×${p}: m·p entry steps, row-major, exact row/column highlight, value drops into c_ij`, () => {
      const s = run(A, B, ENTRY);
      expect(s).toHaveLength(m * p + 2);
      expect(s[0]!.title).toBe('Check the sizes');
      expect(s[s.length - 1]!.final).toBe(true);
      let idx = 1;
      for (let i = 0; i < m; i++)
        for (let j = 0; j < p; j++, idx++) {
          const st = s[idx]!;
          expect(st.title).toBe(`Entry (${i + 1}, ${j + 1}): row ${i + 1} × column ${j + 1}`);
          // Exactly row i of A and column j of B carry a role; nothing else.
          expect(highlighted(mat(st, 'A'))).toEqual(Array.from({ length: n }, (_, k) => `${i},${k}`));
          expect(highlighted(mat(st, 'B'))).toEqual(Array.from({ length: n }, (_, k) => `${k},${j}`));
          // C: the cells before (i, j) in row-major order hold the naive values, the rest are '?'.
          const c = values(mat(st, 'C'));
          c.forEach((row, x) =>
            row.forEach((v, y) => {
              const done = x * p + y <= i * p + j;
              expect(v).toBe(done ? qshow(expected[x]![y]!) : '?');
            }),
          );
          // Formula: every one of the n products written out (n \cdot) before the result.
          const tex = st.explanationTex!;
          const parts = tex.split(' = ');
          expect(parts[0]).toBe(`c_{${i + 1}${j + 1}}`);
          expect(parts[2]!.split('\\cdot').length - 1).toBe(n);
          expect(tex.endsWith(`= \\htmlClass{tex-result}{${Fraction.of(expected[i]![j]!.n, expected[i]![j]!.d).toTex()}}`)).toBe(true);
          // Narration speaks every product.
          expect(st.narration.split(' times ').length - 1).toBe(n + 1); // n products + "row i of A times column j of B"
          expect(st.title.length).toBeLessThanOrEqual(48);
        }
    });

    it(`QA-U-05 show each product ${m}×${n}·${n}×${p}: n product steps with the running sum precede each entry step`, () => {
      const s = run(A, B, DETAIL);
      expect(s).toHaveLength(m * p * (n + 1) + 2);
      let idx = 1;
      for (let i = 0; i < m; i++)
        for (let j = 0; j < p; j++) {
          let running = q(0n);
          for (let k = 0; k < n; k++, idx++) {
            const st = s[idx]!;
            expect(st.title).toBe(`Entry (${i + 1}, ${j + 1}): product ${k + 1} of ${n}`);
            const prod = qmul(qa[i]![k]!, qb[k]![j]!);
            running = qadd(running, prod);
            const A_ = mat(st, 'A');
            const B_ = mat(st, 'B');
            // Only the k-th pair is an operand, with matching badges k+1.
            expect(A_.cells.flatMap((r2, x) => r2.flatMap((c, y) => (c.roles.includes('operand') ? [`${x},${y}`] : [])))).toEqual([`${i},${k}`]);
            expect(B_.cells.flatMap((r2, x) => r2.flatMap((c, y) => (c.roles.includes('operand') ? [`${x},${y}`] : [])))).toEqual([`${k},${j}`]);
            expect(A_.cells[i]![k]!.badge).toBe(k + 1);
            expect(B_.cells[k]![j]!.badge).toBe(k + 1);
            expect(st.explanationTex!.endsWith(` = ${Fraction.of(prod.n, prod.d).toTex()}`)).toBe(true);
            expect(st.result!.tex.endsWith(Fraction.of(running.n, running.d).toTex())).toBe(true);
            expect(values(mat(st, 'C'))[i]![j]).toBe('?');
          }
          expect(s[idx]!.title).toBe(`Entry (${i + 1}, ${j + 1}): row ${i + 1} × column ${j + 1}`);
          expect(qshow(running)).toBe(qshow(expected[i]![j]!));
          expect(values(mat(s[idx]!, 'C'))[i]![j]).toBe(qshow(expected[i]![j]!));
          idx++;
        }
    });

    it(`QA-U-06 per row ${m}×${n}·${n}×${p}: m row steps, each fills row i of C`, () => {
      const s = run(A, B, ROW);
      expect(s).toHaveLength(m + 2);
      for (let i = 0; i < m; i++) {
        const st = s[i + 1]!;
        expect(st.title).toBe(`Row ${i + 1} of C`);
        expect(highlighted(mat(st, 'A'))).toEqual(Array.from({ length: n }, (_, k) => `${i},${k}`));
        const c = values(mat(st, 'C'));
        c.forEach((row, x) => row.forEach((v, y) => expect(v).toBe(x <= i ? qshow(expected[x]![y]!) : '?')));
        expect(st.explanationTex!.split('&=').length - 1).toBe(p);
      }
    });
  }
});

describe('QA-U-07 step quality on random inputs', () => {
  it('QA-U-07 validateSteps (titles, narration, TeX, unique keys, no decimals) on 60 random decimal-heavy inputs', () => {
    const r = prng(7);
    for (let t = 0; t < 60; t++) {
      const m = int(r, 1, 4);
      const n = int(r, 1, 4);
      const p = int(r, 1, 4);
      const A = toApp(randomRaw(r, m, n));
      const B = toApp(randomRaw(r, n, p));
      for (const o of [ENTRY, DETAIL, ROW]) expect(validateSteps(run(A, B, o)), `case ${t}`).toEqual([]);
    }
  });

  it('QA-U-08 cell keys are stable across all steps (A:i:j, B:i:j, C:i:j) so values slide into their cells', () => {
    const A = toApp([['1', '2'], ['3', '4']]);
    const B = toApp([['5', '6'], ['7', '8']]);
    for (const st of run(A, B, DETAIL))
      for (const key of ['A', 'B', 'C']) mat(st, key).cells.forEach((row, i) => row.forEach((c, j) => expect(c.key).toBe(`${key}:${i}:${j}`)));
  });

  it('QA-U-09 UX-AC-11: worst case 5×5·5×5 with 6-digit fractions and every product builds in < 300 ms', () => {
    const r = prng(99);
    const big = (): string[][] => Array.from({ length: 5 }, () => Array.from({ length: 5 }, () => `${int(r, -999999, 999999)}/${int(r, 100000, 999999)}`));
    const ra = big();
    const rb = big();
    const A = toApp(ra);
    const B = toApp(rb);
    run(A, B, DETAIL); // warm-up
    const t0 = performance.now();
    const s = run(A, B, DETAIL);
    expect(performance.now() - t0).toBeLessThan(300);
    expect(values(mat(s[s.length - 1]!, 'C'))).toEqual(naiveProduct(toQ(ra), toQ(rb)).map((row) => row.map(qshow)));
  });

  it('QA-U-10 UX-AC-04: every preset parses, and the ones with matching sizes produce the naive product', () => {
    expect(PRESETS.length).toBeGreaterThanOrEqual(3);
    for (const pr of PRESETS) {
      const ra = pr.values['A']!;
      const rb = pr.values['B']!;
      const r = multiplySteps(toApp(ra), toApp(rb), DETAIL);
      expect(r.ok, pr.id).toBe(true);
      if (!r.ok) continue;
      expect(validateSteps(r.steps), pr.id).toEqual([]);
      if (ra[0]!.length === rb.length) expect(values(mat(r.steps[r.steps.length - 1]!, 'C')), pr.id).toEqual(naiveProduct(toQ(ra), toQ(rb)).map((row) => row.map(qshow)));
      else expect(r.steps, pr.id).toHaveLength(1);
    }
  });
});

describe('QA-U-11 presets carry the size-based "Show each product" default (fix for D-1)', () => {
  it('QA-U-11 every preset sets showProducts to true (all presets are ≤ 3×3)', () => {
    for (const p of PRESETS) expect(p.options?.['showProducts'], p.id).toBe('true');
  });
});
