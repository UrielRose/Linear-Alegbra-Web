import { describe, expect, it } from 'vitest';
import { multiply, type Matrix } from '../../core/matrix';
import { gcd, type Fraction } from '../../core/rational';
import { F } from '../../steps/build';
import { validateSteps } from '../../steps/validate';
import { isOperator, type MatrixView, type Step } from '../../steps/types';
import { checkDimensions, defaultShowProducts, entryTerms, multiplySteps, type MultiplyOptions } from './algorithm';
import { PRESETS } from './presets';

const M = (rows: (string | number)[][]): Fraction[][] => rows.map((r) => r.map((x) => F(x)));
const ENTRY: MultiplyOptions = { granularity: 'entry', showProducts: false };
const DETAIL: MultiplyOptions = { granularity: 'entry', showProducts: true };
const ROW: MultiplyOptions = { granularity: 'row', showProducts: false };
const ALL_OPTIONS = [ENTRY, DETAIL, ROW];

function steps(a: Matrix, b: Matrix, o: MultiplyOptions = ENTRY): Step[] {
  const r = multiplySteps(a, b, o);
  if (!r.ok) throw new Error(r.message);
  return r.steps;
}

function view(step: Step, key: string): MatrixView {
  const v = step.matrices.find((x) => x.key === key);
  if (!v || isOperator(v)) throw new Error(`no matrix ${key} in ${step.id}`);
  return v;
}

/** Final C as display strings. */
function finalC(s: Step[]): string[][] {
  const last = s[s.length - 1]!;
  expect(last.final).toBe(true);
  return view(last, 'C').cells.map((r) => r.map((c) => c.value));
}

const display = (m: Matrix): string[][] => m.map((r) => r.map((x) => x.toDisplay()));
const isEntryStep = (s: Step): boolean => /^Entry \(\d, \d\): row \d × column \d$/.test(s.title);
const isProductStep = (s: Step): boolean => /^Entry \(\d, \d\): product \d of \d$/.test(s.title);
const isRowStep = (s: Step): boolean => /^Row \d of C$/.test(s.title);

/** Cells with a role, as "i,j". */
function withRole(v: MatrixView, role: string): string[] {
  const out: string[] = [];
  v.cells.forEach((r, i) => r.forEach((c, j) => c.roles.includes(role as never) && out.push(`${i},${j}`)));
  return out;
}

// PRD §7 reference cases.
const REF = {
  r2x3_3x2: { a: M([[1, 2, 3], [4, 5, 6]]), b: M([[1, 2], [0, 1], [2, -1]]), c: [['7', '1'], ['16', '7']] },
  r1x3_3x1: { a: M([[1, -2, 3]]), b: M([[4], [0], [-1]]), c: [['1']] },
  r3x1_1x3: { a: M([[1], [2], [-1]]), b: M([[3, 0, '1/2']]), c: [['3', '0', '1/2'], ['6', '0', '1'], ['−3', '0', '−1/2']] },
  fractions: { a: M([['1/2', '2/3'], ['3/4', -1]]), b: M([[2, '1/3'], ['-3/2', '6/5']]), c: [['0', '29/30'], ['3', '−19/20']] },
};
const MISMATCH_NEITHER = { a: M([[1, 2], [3, 4], [5, 6]]), b: M([[1, 0], [0, 1], [1, 1]]) }; // 3×2 · 3×2
const MISMATCH_BA = { a: M([[1, 2, 3], [4, 5, 6]]), b: M([[1, 0], [2, 1]]) }; // 2×3 · 2×2

describe('checkDimensions', () => {
  it('returns m, n, p when the inner sizes match', () => {
    expect(checkDimensions(REF.r2x3_3x2.a, REF.r2x3_3x2.b)).toEqual({ ok: true, m: 2, n: 3, p: 2 });
  });
  it('MUL-AC-03: reverseDefined only when p = m', () => {
    expect(checkDimensions(MISMATCH_NEITHER.a, MISMATCH_NEITHER.b)).toEqual({ ok: false, aCols: 2, bRows: 3, reverseDefined: false });
    expect(checkDimensions(MISMATCH_BA.a, MISMATCH_BA.b)).toEqual({ ok: false, aCols: 3, bRows: 2, reverseDefined: true });
  });
});

describe('MUL-AC-01: C equals the exact product for every reference pair', () => {
  for (const [name, { a, b, c }] of Object.entries(REF)) {
    it(`MUL-AC-01 ${name}`, () => {
      for (const o of ALL_OPTIONS) {
        expect(finalC(steps(a, b, o))).toEqual(c);
        expect(finalC(steps(a, b, o))).toEqual(display(multiply(a, b)));
      }
    });
  }
  it('MUL-AC-01 zero and identity matrices work normally', () => {
    const b = M([[2, -1, 3], [0, 4, 1], [5, 2, -2]]);
    const i3 = M([[1, 0, 0], [0, 1, 0], [0, 0, 1]]);
    const z = M([[0, 0, 0], [0, 0, 0], [0, 0, 0]]);
    expect(finalC(steps(i3, b))).toEqual(display(b));
    expect(finalC(steps(b, i3))).toEqual(display(b));
    expect(finalC(steps(z, b))).toEqual(display(z));
  });
  it('MUL-AC-01 entryTerms keeps each product a_ik·b_kj and their sum', () => {
    const { a, b } = REF.r2x3_3x2;
    const t = entryTerms(a, b, 1, 0); // row 2 of A · column 1 of B = 4·1 + 5·0 + 6·2
    expect(t.products.map(String)).toEqual(['4', '0', '12']);
    expect(t.value.toString()).toBe('16');
  });
});

describe('MUL-AC-02: dimension check shows the result size m×p', () => {
  it('MUL-AC-02 2×3 · 3×2 → 2×2', () => {
    const first = steps(REF.r2x3_3x2.a, REF.r2x3_3x2.b)[0]!;
    expect(first.title).toBe('Check the sizes');
    expect(first.explanationTex).toMatch(/\\longrightarrow\\; 2 \\times 2$/);
    expect(first.narration).toContain('is 2 by 2');
    const c = view(first, 'C');
    expect(c.cells.length).toBe(2);
    expect(c.cells[0]!.length).toBe(2);
    expect(c.cells.flat().every((x) => x.value === '?' && x.roles.includes('placeholder'))).toBe(true);
    expect(first.annotations).toContainEqual(expect.objectContaining({ kind: 'chip', label: 'C = AB', tex: '2 \\times 2' }));
  });
  it('MUL-AC-02 the inner dimension n is highlighted', () => {
    const first = steps(REF.r3x1_1x3.a, REF.r3x1_1x3.b)[0]!;
    expect(first.explanationTex).toBe('(3 \\times \\htmlClass{tex-result}{\\underline{1}}) \\cdot (\\htmlClass{tex-result}{\\underline{1}} \\times 3) \\;\\longrightarrow\\; 3 \\times 3');
  });
});

describe('MUL-AC-03: mismatch', () => {
  for (const [name, c, reverse] of [
    ['3×2 · 3×2 (B·A not defined)', MISMATCH_NEITHER, false],
    ['2×3 · 2×2 (B·A defined)', MISMATCH_BA, true],
  ] as const) {
    it(`MUL-AC-03 ${name}: single error step, no product, names both numbers`, () => {
      for (const o of ALL_OPTIONS) {
        const r = multiplySteps(c.a, c.b, o);
        expect(r.ok).toBe(true);
        if (!r.ok) return;
        expect(r.steps).toHaveLength(1);
        const s = r.steps[0]!;
        expect(s.matrices.some((x) => x.key === 'C')).toBe(false);
        const n = c.a[0]!.length;
        const q = c.b.length;
        const error = s.annotations?.find((x) => x.kind === 'callout' && x.tone === 'error');
        expect(error).toEqual({
          kind: 'callout',
          tone: 'error',
          text: `A has ${n} columns but B has ${q} rows. To multiply, the number of columns of A must equal the number of rows of B.`,
        });
        // Both mismatched numbers are highlighted (role colour + box) in the formula and as chips.
        expect(s.explanationTex).toContain(`\\htmlClass{tex-pivot}{\\boxed{${n}}}`);
        expect(s.explanationTex).toContain(`\\htmlClass{tex-pivot}{\\boxed{${q}}}`);
        expect(s.annotations).toContainEqual({ kind: 'chip', label: 'Columns of A', tex: String(n), tone: 'warning' });
        expect(s.annotations).toContainEqual({ kind: 'chip', label: 'Rows of B', tex: String(q), tone: 'warning' });
        const info = s.annotations?.find((x) => x.kind === 'callout' && x.tone === 'info');
        expect(info && 'text' in info && info.text.includes('Try B·A')).toBe(reverse);
        expect(validateSteps(r.steps)).toEqual([]);
      }
    });
  }
});

describe('MUL-AC-04: per-entry mode', () => {
  it('MUL-AC-04 produces exactly m·p entry steps plus the dimension and final steps, in row-major order', () => {
    const a = M([[1, 2, 3], [4, 5, 6], [7, 8, 9]]);
    const b = M([[1, 0, 1, 2], [0, 1, 1, 3], [1, 1, 0, 4]]);
    const s = steps(a, b, ENTRY);
    expect(s).toHaveLength(3 * 4 + 2);
    expect(s[0]!.title).toBe('Check the sizes');
    expect(s[s.length - 1]!.final).toBe(true);
    const order = s.filter(isEntryStep).map((x) => x.title.slice(0, 12));
    const expected: string[] = [];
    for (let i = 1; i <= 3; i++) for (let j = 1; j <= 4; j++) expected.push(`Entry (${i}, ${j})`);
    expect(order).toEqual(expected);
    expect(s.slice(1, -1).every(isEntryStep)).toBe(true);
  });
  it('MUL-AC-04 with showProducts: still m·p entry steps, each preceded by its n product steps', () => {
    const { a, b } = REF.r2x3_3x2;
    const s = steps(a, b, DETAIL);
    expect(s.filter(isEntryStep)).toHaveLength(4);
    expect(s.filter(isProductStep)).toHaveLength(4 * 3);
    expect(s).toHaveLength(2 + 4 * (3 + 1));
    // Pattern: product 1..n then the entry, for each entry in row-major order.
    const pattern = s.slice(1, -1).map((x) => (isEntryStep(x) ? 'E' : 'P')).join('');
    expect(pattern).toBe('PPPE'.repeat(4));
  });
  it('MUL-AC-04 C fills one entry per step; earlier results keep their values', () => {
    const { a, b } = REF.r2x3_3x2;
    const s = steps(a, b, ENTRY);
    const placeholders = s.slice(0, -1).map((x) => view(x, 'C').cells.flat().filter((c) => c.value === '?').length);
    expect(placeholders).toEqual([4, 3, 2, 1, 0]);
    const third = view(s[3]!, 'C');
    expect(withRole(third, 'result')).toEqual(['1,0']);
    expect(third.cells[0]!.map((c) => c.value)).toEqual(['7', '1']);
    // C cells keep stable keys (placeholder → value slides into the same cell).
    expect(view(s[0]!, 'C').cells[1]![0]!.key).toBe(third.cells[1]![0]!.key);
  });
});

describe('MUL-AC-05: entry steps show all n products before the sum and highlight row i / column j', () => {
  it('MUL-AC-05 the formula writes every product out, then the values, then the sum', () => {
    const { a, b } = REF.r2x3_3x2;
    const s = steps(a, b, ENTRY).filter(isEntryStep);
    expect(s[2]!.explanationTex).toBe('c_{21} = \\sum_{k} a_{2k} b_{k1} = 4\\cdot 1 + 5\\cdot 0 + 6\\cdot 2 = 4 + 0 + 12 = \\htmlClass{tex-result}{16}');
    expect(s[1]!.explanationTex).toBe('c_{12} = \\sum_{k} a_{1k} b_{k2} = 1\\cdot 2 + 2\\cdot 1 + 3\\cdot \\left(-1\\right) = 2 + 2 + \\left(-3\\right) = \\htmlClass{tex-result}{1}');
    expect(s[2]!.narration).toContain('4 times 1 plus 5 times 0 plus 6 times 2, which equals 16');
  });
  it('MUL-AC-05 every entry step highlights exactly row i of A and column j of B (role + band + paired badges)', () => {
    const a = M([[1, 2, 3], [4, 5, 6], [7, 8, 9]]);
    const b = M([[1, 0], [0, 1], [1, 1]]);
    for (const o of [ENTRY, DETAIL]) {
      const all = steps(a, b, o);
      for (const s of all.filter((x) => isEntryStep(x) || isProductStep(x))) {
        const [, i, j] = /Entry \((\d), (\d)\)/.exec(s.title)!.map(Number) as [number, number, number];
        const va = view(s, 'A');
        const vb = view(s, 'B');
        expect(withRole(va, 'current')).toEqual([0, 1, 2].map((k) => `${i - 1},${k}`));
        expect(withRole(vb, 'current')).toEqual([0, 1, 2].map((k) => `${k},${j - 1}`));
        expect(s.annotations).toContainEqual({ kind: 'band', matrixKey: 'A', axis: 'row', index: i - 1 });
        expect(s.annotations).toContainEqual({ kind: 'band', matrixKey: 'B', axis: 'col', index: j - 1 });
        if (isEntryStep(s)) {
          // Matched pairs a_ik ↔ b_kj carry the same index badge.
          expect(va.cells[i - 1]!.map((c) => c.badge)).toEqual([1, 2, 3]);
          expect(vb.cells.map((r) => r[j - 1]!.badge)).toEqual([1, 2, 3]);
          expect(withRole(view(s, 'C'), 'result')).toEqual([`${i - 1},${j - 1}`]);
        }
      }
    }
  });
  it('MUL-AC-05 detail steps mark the k-th pair as operands with the same badge and a running sum', () => {
    const { a, b } = REF.r2x3_3x2;
    const s = steps(a, b, DETAIL).filter(isProductStep);
    const p2 = s.find((x) => x.title === 'Entry (2, 1): product 3 of 3')!;
    expect(withRole(view(p2, 'A'), 'operand')).toEqual(['1,2']);
    expect(withRole(view(p2, 'B'), 'operand')).toEqual(['2,0']);
    expect(view(p2, 'A').cells[1]![2]!.badge).toBe(3);
    expect(view(p2, 'B').cells[2]![0]!.badge).toBe(3);
    expect(p2.explanationTex).toBe('\\htmlClass{tex-operand}{a_{23} b_{31}} = 6 \\cdot 2 = 12');
    expect(p2.result?.tex).toBe('c_{21} \\leftarrow 4 + 0 + 12 = 16');
    expect(p2.annotations).toContainEqual(expect.objectContaining({ kind: 'chip', tex: '4\\cdot 1 + 5\\cdot 0 + 6\\cdot 2 = 16' }));
    // The target cell is still a placeholder until the entry step writes it.
    expect(view(p2, 'C').cells[1]![0]!.value).toBe('?');
  });
});

describe('MUL-AC-06: per-row mode', () => {
  it('MUL-AC-06 produces exactly m row steps', () => {
    for (const [m, n, p] of [
      [1, 3, 1],
      [3, 1, 3],
      [2, 3, 2],
      [5, 5, 5],
      [4, 2, 5],
    ] as const) {
      const a = Array.from({ length: m }, (_, i) => Array.from({ length: n }, (_, j) => F(i + j)));
      const b = Array.from({ length: n }, (_, i) => Array.from({ length: p }, (_, j) => F(i - j)));
      const s = steps(a, b, ROW);
      expect(s.filter(isRowStep)).toHaveLength(m);
      expect(s).toHaveLength(m + 2);
      expect(s.slice(1, -1).map((x) => x.title)).toEqual(Array.from({ length: m }, (_, i) => `Row ${i + 1} of C`));
    }
  });
  it('MUL-AC-06 a row step fills the whole row i of C and highlights row i of A', () => {
    const { a, b } = REF.r2x3_3x2;
    const s = steps(a, b, ROW)[2]!;
    expect(withRole(view(s, 'C'), 'result')).toEqual(['1,0', '1,1']);
    expect(view(s, 'C').cells[1]!.map((c) => c.value)).toEqual(['16', '7']);
    expect(withRole(view(s, 'A'), 'current')).toEqual(['1,0', '1,1', '1,2']);
    expect(s.explanationTex).toContain('c_{21} &= 4\\cdot 1 + 5\\cdot 0 + 6\\cdot 2 = \\htmlClass{tex-result}{16}');
  });
});

describe('MUL-AC-07: 1×n · n×1 and n×1 · 1×p', () => {
  it('MUL-AC-07 1×3 · 3×1 gives a 1×1 dot product', () => {
    const s = steps(REF.r1x3_3x1.a, REF.r1x3_3x1.b);
    expect(s).toHaveLength(3);
    expect(finalC(s)).toEqual([['1']]);
    expect(s[1]!.explanationTex).toContain('1\\cdot 4 + \\left(-2\\right)\\cdot 0 + 3\\cdot \\left(-1\\right)');
    expect(s[s.length - 1]!.narration).toContain('The only entry of C is computed');
  });
  it('MUL-AC-07 3×1 · 1×3 gives a 3×3 outer product (one product per entry)', () => {
    const s = steps(REF.r3x1_1x3.a, REF.r3x1_1x3.b, DETAIL);
    expect(s.filter(isEntryStep)).toHaveLength(9);
    expect(s.filter(isProductStep)).toHaveLength(9);
    expect(finalC(s)).toEqual(REF.r3x1_1x3.c);
    // A single product: no separate "values" line before the sum.
    expect(s.filter(isEntryStep)[2]!.explanationTex).toBe('c_{13} = \\sum_{k} a_{1k} b_{k3} = 1\\cdot \\frac{1}{2} = \\htmlClass{tex-result}{\\frac{1}{2}}');
  });
  it('MUL-AC-07 1×1 · 1×1', () => {
    expect(finalC(steps(M([[3]]), M([['-2/3']])))).toEqual([['−2']]);
  });
});

describe('MUL-AC-08: fractions in inputs give reduced fractions in the output', () => {
  it('MUL-AC-08 fraction reference case', () => {
    const s = steps(REF.fractions.a, REF.fractions.b, DETAIL);
    expect(finalC(s)).toEqual(REF.fractions.c);
    for (const step of s)
      for (const item of step.matrices) {
        if (isOperator(item)) continue;
        for (const c of item.cells.flat()) {
          const m = /^−?(\d+)\/(\d+)$/.exec(c.value);
          if (m) expect(gcd(BigInt(m[1]!), BigInt(m[2]!))).toBe(1n);
        }
      }
  });
  it('MUL-AC-08 products that cancel are shown reduced (1/2 · 2/3 = 1/3)', () => {
    const s = steps(M([['1/2']]), M([['2/3']]), DETAIL);
    expect(s[1]!.explanationTex).toBe('\\htmlClass{tex-operand}{a_{11} b_{11}} = \\frac{1}{2} \\cdot \\frac{2}{3} = \\frac{1}{3}');
    expect(finalC(s)).toEqual([['1/3']]);
  });
});

describe('presets and step-list quality', () => {
  const parsed = PRESETS.map((p) => ({ id: p.id, a: M(p.values['A']!), b: M(p.values['B']!) }));

  it('UX-AC-04: at least 3 presets incl. the DESIGN names and both mismatch cases', () => {
    expect(PRESETS.length).toBeGreaterThanOrEqual(3);
    expect(PRESETS.map((p) => p.label)).toEqual(expect.arrayContaining(['2×2 · 2×2', '2×3 · 3×2', 'Identity check', 'Rotation · scale']));
    const dims = parsed.map((p) => checkDimensions(p.a, p.b));
    expect(dims.some((d) => !d.ok && d.reverseDefined)).toBe(true);
    expect(dims.some((d) => !d.ok && !d.reverseDefined)).toBe(true);
  });

  it('UX-AC-05 / UX-AC-10: validateSteps passes for every preset and reference case in every mode', () => {
    const cases = [...parsed, ...Object.entries(REF).map(([id, r]) => ({ id, a: r.a, b: r.b })), { id: 'mm', ...MISMATCH_BA }, { id: 'mn', ...MISMATCH_NEITHER }];
    for (const c of cases)
      for (const o of ALL_OPTIONS) {
        const r = multiplySteps(c.a, c.b, o);
        expect(r.ok, c.id).toBe(true);
        if (r.ok) expect(validateSteps(r.steps), `${c.id} ${JSON.stringify(o)}`).toEqual([]);
      }
  });

  it('UX-AC-11: the largest input (5×5 · 5×5 with every product) builds in < 300 ms', () => {
    const a = Array.from({ length: 5 }, (_, i) => Array.from({ length: 5 }, (_, j) => F(`${(i * 7 + j * 3) % 11 - 5}/${(j % 4) + 1}`)));
    const b = Array.from({ length: 5 }, (_, i) => Array.from({ length: 5 }, (_, j) => F(`${(i * 5 + j * 2) % 13 - 6}/${(i % 3) + 1}`)));
    const t0 = performance.now();
    const s = steps(a, b, DETAIL);
    const dt = performance.now() - t0;
    expect(s).toHaveLength(2 + 25 * 6);
    expect(dt).toBeLessThan(300);
    expect(finalC(s)).toEqual(display(multiply(a, b)));
    expect(validateSteps(s)).toEqual([]);
  });

  it('determinism: the same input gives the same JSON', () => {
    const { a, b } = REF.fractions;
    for (const o of ALL_OPTIONS) expect(JSON.stringify(steps(a, b, o))).toBe(JSON.stringify(steps(a, b, o)));
  });

  it('steps use the falk layout with areas a/b/c', () => {
    const s = steps(REF.r2x3_3x2.a, REF.r2x3_3x2.b);
    for (const step of s) {
      expect(step.layout).toBe('stage--falk');
      expect(['A', 'B', 'C'].map((k) => view(step, k).area)).toEqual(['a', 'b', 'c']);
    }
  });

  it('showProducts defaults to on up to 3×3 only', () => {
    expect(defaultShowProducts(3, 3, 3, 3)).toBe(true);
    expect(defaultShowProducts(1, 3, 3, 1)).toBe(true);
    expect(defaultShowProducts(2, 4, 4, 2)).toBe(false);
    expect(defaultShowProducts(3, 3, 3, 5)).toBe(false);
  });

  it('empty matrices are rejected with a message', () => {
    expect(multiplySteps([], M([[1]]), ENTRY).ok).toBe(false);
  });
});
