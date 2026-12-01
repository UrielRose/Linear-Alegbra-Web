import { describe, expect, it } from 'vitest';
import * as M from '../../core/matrix';
import { Polynomial } from '../../core/polynomial';
import { Fraction } from '../../core/rational';
import { findDecimal, validateSteps } from '../../steps/validate';
import { isOperator, type MatrixView, type Step } from '../../steps/types';
import { analyzeCharPoly, charPolySteps, coloredPolyTex, COMPLEX_DIAGONALIZABLE_NOTE, monomialTex, termTable, type PolyTableData } from './algorithm';
import { PRESETS, randomCharpolyMatrix } from './presets';

const mat = (rows: (number | string)[][]): Fraction[][] => M.matrix(rows);
const desc = (...c: (number | string)[]): Polynomial => Polynomial.fromDescending(c);

function stepsOf(a: Fraction[][]): Step[] {
  const r = charPolySteps(a);
  if (!r.ok) throw new Error(r.message);
  return r.steps;
}

function view(step: Step, key: string): MatrixView {
  const v = step.matrices.find((m) => m.key === key);
  if (!v || isOperator(v)) throw new Error(`no matrix ${key} in ${step.id}`);
  return v;
}

/** Independent check: p(c) = det(A − cI) for n + 1 points determines p (degree n). */
function matchesDeterminants(a: Fraction[][], p: Polynomial): boolean {
  const n = a.length;
  for (let c = -1; c <= n; c++) {
    const shifted = M.sub(a, M.scale(M.identity(n), c));
    if (!p.eval(c).equals(M.determinant(shifted))) return false;
  }
  return p.degree() === n;
}

/** PRD §7 CP reference cases (+ edge cases) with hand-derived expected p(λ) = det(A − λI). */
const REFERENCE: { name: string; a: (number | string)[][]; p: Polynomial }[] = [
  { name: '1×1', a: [[5]], p: desc(-1, 5) },
  { name: '[[2,1],[1,2]] → (λ−1)(λ−3)', a: [[2, 1], [1, 2]], p: desc(1, -4, 3) },
  { name: '[[0,−1],[1,0]] → λ²+1', a: [[0, -1], [1, 0]], p: desc(1, 0, 1) },
  { name: '[[1,1],[1,0]] → λ²−λ−1', a: [[1, 1], [1, 0]], p: desc(1, -1, -1) },
  { name: '3×3 repeated root (5, 2, 2)', a: [[3, 1, 1], [1, 3, 1], [1, 1, 3]], p: desc(-1, 9, -24, 20) },
  { name: '3×3 integer roots', a: [[1, 2, 0], [2, 1, 0], [0, 0, 2]], p: desc(-1, 4, -1, -6) },
  { name: '3×3 fractions', a: [['1/2', 1, 0], [0, '3/2', 0], [1, 0, -1]], p: desc(-1, 1, '5/4', '-3/4') },
  { name: '3×3 zero matrix → −λ³', a: [[0, 0, 0], [0, 0, 0], [0, 0, 0]], p: desc(-1, 0, 0, 0) },
  { name: '3×3 companion of λ³ − 2', a: [[0, 0, 2], [1, 0, 0], [0, 1, 0]], p: desc(-1, 0, 0, 2) },
  { name: '4×4 triangular', a: [[1, 2, 0, 3], [0, 2, 1, -1], [0, 0, 2, 4], [0, 0, 0, -1]], p: desc(1, -4, 3, 4, -4) },
  {
    name: '5×5 block',
    a: [[2, 1, 0, 0, 1], [1, 2, 0, 0, 0], [0, 0, 0, -1, 0], [0, 0, 1, 0, 0], [0, 0, 0, 0, 5]],
    p: desc(-1, 9, -24, 24, -23, 15),
  },
  // Dense 5×5: p(λ) = −λ⁵ + tr·λ⁴ − … ; verified below against det(A − cI) and by hand for tr/det.
  {
    name: '5×5 dense integer',
    a: [[1, 2, 0, 1, 3], [2, -1, 1, 0, 1], [0, 1, 2, 1, 0], [1, 0, 1, 3, 2], [3, 1, 0, 2, -2]],
    p: Polynomial.ZERO, // filled from the determinant interpolation check
  },
];

describe('charpoly algorithm', () => {
  describe('CP-AC-01: expanded p(λ) equals the expected polynomial (1×1 … 5×5)', () => {
    for (const ref of REFERENCE) {
      it(`CP-AC-01 ${ref.name}`, () => {
        const a = mat(ref.a);
        const an = analyzeCharPoly(a);
        if (!ref.p.isZero()) expect(an.poly.toString()).toBe(ref.p.toString());
        expect(matchesDeterminants(a, an.poly)).toBe(true);
        // The polynomial shown in the Collect step and the final card is the same p(λ).
        const steps = stepsOf(a);
        const final = steps[steps.length - 1]!;
        expect(final.final).toBe(true);
        expect(final.explanationTex).toContain(`= ${an.poly.toTex()} =`);
        if (a.length >= 2) {
          const collect = steps.find((s) => s.title === 'Collect like terms')!;
          expect(collect.result?.tex).toBe(`p(\\lambda) = ${an.poly.toTex()}`);
        }
      });
    }

    it('CP-AC-01 dense 5×5 has the right trace and determinant coefficients', () => {
      const a = mat(REFERENCE[REFERENCE.length - 1]!.a);
      const an = analyzeCharPoly(a);
      expect(an.poly.coeff(5).toString()).toBe('-1');
      expect(an.poly.coeff(4).equals(M.trace(a))).toBe(true);
      expect(an.poly.coeff(0).equals(M.determinant(a))).toBe(true);
    });

    it('CP-AC-01 random integer matrices 1×1 … 5×5 match det(A − cI) at n + 2 points', () => {
      let seed = 12345;
      const rand = (): number => {
        seed = (seed * 1103515245 + 12345) % 2147483648;
        return seed / 2147483648;
      };
      for (let n = 1; n <= 5; n++) {
        for (let k = 0; k < 6; k++) {
          const a = mat(randomCharpolyMatrix(n, n, rand));
          expect(matchesDeterminants(a, analyzeCharPoly(a).poly)).toBe(true);
          expect(validateSteps(stepsOf(a))).toEqual([]);
        }
      }
    });

    it('CP-AC-01 the "Collect like terms" table sums to p(λ)', () => {
      const a = mat([[1, 2, 0], [2, 1, 0], [0, 0, 2]]);
      const steps = stepsOf(a);
      const collect = steps.find((s) => s.title === 'Collect like terms')!;
      const data = collect.custom![0]!.data as PolyTableData;
      expect(data.degrees).toEqual([3, 2, 1, 0]);
      expect(data.sum).toEqual(['-\\lambda^{3}', '4\\lambda^{2}', '-\\lambda', '-6']);
      expect(data.rows.every((r) => r.state === 'done')).toBe(true);
    });
  });

  describe('CP-AC-02: the A − λI step changes only the diagonal entries', () => {
    for (const p of PRESETS) {
      it(`CP-AC-02 preset ${p.id}`, () => {
        const a = mat(p.values['A']!);
        const n = a.length;
        const steps = stepsOf(a);
        const start = steps.find((s) => s.title === 'Start with A')!;
        const form = steps.find((s) => s.title === 'Form A − λI')!;
        const before = view(start, 'A');
        const after = view(form, 'A');
        expect(after.label).toBe('A - \\lambda I');
        for (let i = 0; i < n; i++)
          for (let j = 0; j < n; j++) {
            const b = before.cells[i]![j]!;
            const c = after.cells[i]![j]!;
            expect(c.key).toBe(b.key); // same keys → value-change animation only
            if (i === j) {
              expect(c.value).not.toBe(b.value);
              expect(c.value).toBe(Polynomial.of([a[i]![j]!, -1]).toDisplay());
              expect(c.roles).toContain('changed');
            } else {
              expect(c.value).toBe(b.value);
              expect(c.roles).not.toContain('changed');
            }
          }
      });
    }

    it('CP-AC-02 the subtraction step shows λ only on the diagonal of λI', () => {
      const steps = stepsOf(mat([[1, 2], [3, 4]]));
      const sub = steps.find((s) => s.title === 'Subtract λ on the diagonal')!;
      const li = view(sub, 'LI');
      expect(li.cells.map((r) => r.map((c) => c.value))).toEqual([['λ', '0'], ['0', 'λ']]);
    });
  });

  describe('CP-AC-03: trace and determinant sanity checks are shown and pass', () => {
    const cases = [...PRESETS.map((p) => ({ name: p.id, a: p.values['A']! as (number | string)[][] })), ...REFERENCE.map((r) => ({ name: r.name, a: r.a }))];
    for (const c of cases) {
      it(`CP-AC-03 ${c.name}`, () => {
        const a = mat(c.a);
        const n = a.length;
        const an = analyzeCharPoly(a);
        expect(an.poly.coeff(n).equals(n % 2 === 0 ? 1 : -1)).toBe(true);
        expect(an.poly.coeff(n - 1).equals(an.trace.mul(n % 2 === 1 ? 1 : -1))).toBe(true);
        expect(an.poly.coeff(0).equals(an.det)).toBe(true);
        const check = stepsOf(a).find((s) => s.group === 'Check')!;
        const chips = (check.annotations ?? []).filter((x) => x.kind === 'chip');
        expect(chips.map((x) => ('label' in x ? x.label : ''))).toEqual(['Leading', 'Trace', 'Determinant']);
        for (const chip of chips) {
          expect(chip.kind === 'chip' && chip.tone).toBe('result');
          expect(chip.kind === 'chip' && chip.tex).toContain('\\checkmark');
        }
        expect(check.result?.tex).toBe('\\text{3 of 3 passed}');
        expect(check.explanationTex).not.toContain('\\times');
      });
    }
  });

  describe('CP-AC-04: all rational roots with correct algebraic multiplicities', () => {
    const ev = (a: (number | string)[][]): string[] => analyzeCharPoly(mat(a)).eigenvalues.map((e) => `${e.value.toString()}^${e.multiplicity}`);
    it('CP-AC-04 [[2,1],[1,2]] → 1, 3', () => expect(ev([[2, 1], [1, 2]])).toEqual(['1^1', '3^1']));
    it('CP-AC-04 repeated root 3×3 → 2 (×2), 5', () => expect(ev([[3, 1, 1], [1, 3, 1], [1, 1, 3]])).toEqual(['2^2', '5^1']));
    it('CP-AC-04 4×4 triangular → diagonal entries with multiplicity', () => expect(ev([[1, 2, 0, 3], [0, 2, 1, -1], [0, 0, 2, 4], [0, 0, 0, -1]])).toEqual(['-1^1', '1^1', '2^2']));
    it('CP-AC-04 zero matrix → 0 (×3)', () => expect(ev([[0, 0, 0], [0, 0, 0], [0, 0, 0]])).toEqual(['0^3']));
    it('CP-AC-04 fractional roots', () => expect(ev([['1/2', 1, 0], [0, '3/2', 0], [1, 0, -1]])).toEqual(['-1^1', '1/2^1', '3/2^1']));
    it('CP-AC-04 5×5 → 1, 3, 5 and a complex pair', () => expect(ev([[2, 1, 0, 0, 1], [1, 2, 0, 0, 0], [0, 0, 0, -1, 0], [0, 0, 1, 0, 0], [0, 0, 0, 0, 5]])).toEqual(['1^1', '3^1', '5^1']));
    it('CP-AC-04 1×1 → its entry', () => expect(ev([[5]])).toEqual(['5^1']));

    it('CP-AC-04 one synthetic-division step per root found (with multiplicity), remainder 0', () => {
      const a = mat([[3, 1, 1], [1, 3, 1], [1, 1, 3]]);
      const steps = stepsOf(a);
      const divs = steps.filter((s) => s.group === 'Factor' && s.title.startsWith('Root λ = '));
      expect(divs.map((s) => s.title)).toEqual(['Root λ = 2: divide it out', 'Root λ = 2: divide it out', 'Root λ = 5: divide it out']);
      for (const d of divs) {
        const syn = view(d, 'syn');
        expect(syn.cells.length).toBe(3);
        const last = syn.cells[2]![syn.cells[2]!.length - 1]!;
        expect(last.value).toBe('0');
        expect(last.tag).toBe('remainder');
      }
      const final = steps[steps.length - 1]!;
      expect(final.result?.tex).toBe('\\lambda = 2\\ (\\times 2),\\quad \\lambda = 5');
      expect(final.explanationTex).toContain('-(\\lambda - 2)^{2}(\\lambda - 5)');
    });

    it('CP-AC-04 triangular input notes that the eigenvalues are the diagonal entries', () => {
      const steps = stepsOf(mat([[2, 1, -1], [0, -1, 4], [0, 0, 3]]));
      const final = steps[steps.length - 1]!;
      expect(analyzeCharPoly(mat([[2, 1, -1], [0, -1, 4], [0, 0, 3]])).triangular).toBe(true);
      expect(final.annotations?.some((x) => x.kind === 'callout' && /diagonal entries/.test(x.text))).toBe(true);
      expect(view(final, 'A').cells.every((r, i) => r.every((c, j) => (i === j) === c.roles.includes('result')))).toBe(true);
    });
  });

  describe('CP-AC-05: irreducible quadratic → exact roots, no decimals', () => {
    it('CP-AC-05 rotation [[0,−1],[1,0]] → ±i', () => {
      const steps = stepsOf(mat([[0, -1], [1, 0]]));
      const quad = steps.find((s) => s.title === 'Quadratic formula for the rest')!;
      expect(quad.result?.tex).toBe('\\lambda = \\pm i');
      expect(quad.explanationTex).toContain('\\Delta = 0^{2} - 4\\cdot 1 = -4');
      expect(steps[steps.length - 1]!.result?.tex).toBe('\\lambda = \\pm i');
    });
    it('CP-AC-05 [[1,1],[1,0]] → (1 ± √5)/2', () => {
      const steps = stepsOf(mat([[1, 1], [1, 0]]));
      const quad = steps.find((s) => s.title === 'Quadratic formula for the rest')!;
      expect(quad.result?.tex).toBe('\\lambda = \\frac{1 \\pm \\sqrt{5}}{2}');
      expect(quad.narration).toContain('irrational');
    });
    it('CP-AC-05 [[1,2],[1,1]] → 1 ± √2', () => {
      const steps = stepsOf(mat([[1, 2], [1, 1]]));
      expect(steps[steps.length - 1]!.result?.tex).toBe('\\lambda = 1 \\pm \\sqrt{2}');
    });
    it('CP-AC-05 5×5 with a rational part and a complex pair', () => {
      const steps = stepsOf(mat([[2, 1, 0, 0, 1], [1, 2, 0, 0, 0], [0, 0, 0, -1, 0], [0, 0, 1, 0, 0], [0, 0, 0, 0, 5]]));
      expect(steps[steps.length - 1]!.result?.tex).toBe('\\lambda = 1,\\quad \\lambda = 3,\\quad \\lambda = 5,\\quad \\lambda = \\pm i');
    });
    it('CP-AC-05 / UX-AC-10 no decimals anywhere (custom poly-table data included)', () => {
      for (const p of PRESETS) {
        for (const s of stepsOf(mat(p.values['A']!))) {
          const json = JSON.stringify(s.custom ?? []);
          expect(findDecimal(json.replace(/\\\\/g, ' '))).toBeNull();
          for (const a of s.annotations ?? []) if (a.kind === 'callout') expect(findDecimal(a.text)).toBeNull();
        }
      }
    });
  });

  describe('CP-AC-06: irreducible factor of degree ≥ 3', () => {
    it('CP-AC-06 companion of λ³ − 2 shows "roots not computed exactly" and does not error', () => {
      const a = mat([[0, 0, 2], [1, 0, 0], [0, 1, 0]]);
      const r = charPolySteps(a);
      expect(r.ok).toBe(true);
      const steps = stepsOf(a);
      const note = steps.find((s) => s.title === 'No rational roots left')!;
      expect(note.explanation).toContain('No rational roots; roots not computed exactly');
      expect(note.annotations?.some((x) => x.kind === 'callout' && x.text.includes('roots not computed exactly'))).toBe(true);
      const final = steps[steps.length - 1]!;
      expect(final.result?.tex).toContain('not computed exactly');
      expect(validateSteps(steps)).toEqual([]);
    });
    it('CP-AC-06 degree-4 factor with no rational roots ((λ²+1)(λ²+2) block matrix)', () => {
      const a = mat([[0, -1, 0, 0], [1, 0, 0, 0], [0, 0, 0, -2], [0, 0, 1, 0]]);
      const steps = stepsOf(a);
      expect(steps.some((s) => s.title === 'No rational roots left')).toBe(true);
      expect(analyzeCharPoly(a).factorization.residual.degree()).toBe(4);
    });
  });

  describe('PM decision A-4: exact roots only for quadratic factors; ℂ note exactly when p is squarefree', () => {
    const hasNote = (steps: Step[]): boolean => (steps.at(-1)!.annotations ?? []).some((x) => x.kind === 'callout' && x.text === COMPLEX_DIAGONALIZABLE_NOTE);
    it('A-4 / CP-AC-06 (λ² − 2)²: message, no exact roots, no ℂ note', () => {
      const a = mat([[0, 2, 0, 0], [1, 0, 0, 0], [0, 0, 0, 2], [0, 0, 1, 0]]);
      const an = analyzeCharPoly(a);
      expect(an.poly.toString()).toBe(desc(1, 0, -4, 0, 4).toString());
      expect(an.squareFree).toBe(false);
      expect(an.factorization.residual.degree()).toBe(4);
      const steps = stepsOf(a);
      expect(steps.some((s) => s.title === 'No rational roots left')).toBe(true);
      expect(steps.some((s) => s.title === 'Quadratic formula for the rest')).toBe(false);
      expect(JSON.stringify(steps)).not.toContain('\\\\sqrt');
      expect(hasNote(steps)).toBe(false);
    });
    it('A-4 squarefree irreducible cubic (λ³ − 2) gets the ℂ note', () => {
      const steps = stepsOf(mat([[0, 0, 2], [1, 0, 0], [0, 1, 0]]));
      expect(hasNote(steps)).toBe(true);
    });
    it('A-4 squarefree with a quadratic factor (rotation, golden, 5×5 block) gets the ℂ note', () => {
      for (const a of [[[0, -1], [1, 0]], [[1, 1], [1, 0]], [[2, 1, 0, 0, 1], [1, 2, 0, 0, 0], [0, 0, 0, -1, 0], [0, 0, 1, 0, 0], [0, 0, 0, 0, 5]]]) {
        expect(hasNote(stepsOf(mat(a)))).toBe(true);
      }
    });
    it('A-4 repeated roots → no ℂ note (repeated 3×3, 4×4 triangular, zero matrix)', () => {
      for (const a of [[[3, 1, 1], [1, 3, 1], [1, 1, 3]], [[1, 2, 0, 3], [0, 2, 1, -1], [0, 0, 2, 4], [0, 0, 0, -1]], [[0, 0, 0], [0, 0, 0], [0, 0, 0]]]) {
        const m = mat(a);
        expect(analyzeCharPoly(m).squareFree).toBe(false);
        expect(hasNote(stepsOf(m))).toBe(false);
      }
    });
    it('A-4 the note appears exactly when gcd(p, p′) = 1, for every preset and reference case', () => {
      for (const a of [...PRESETS.map((p) => p.values['A']! as (number | string)[][]), ...REFERENCE.map((r) => r.a)]) {
        const m = mat(a);
        const p = analyzeCharPoly(m).poly;
        expect(hasNote(stepsOf(m))).toBe(Polynomial.gcd(p, p.derivative()).degree() === 0);
      }
    });
  });

  describe('CP-AC-07: both det(A − λI) and det(λI − A) are shown and differ by (−1)ⁿ', () => {
    for (const ref of REFERENCE) {
      it(`CP-AC-07 ${ref.name}`, () => {
        const a = mat(ref.a);
        const n = a.length;
        const an = analyzeCharPoly(a);
        expect(an.monic.equals(an.poly.scale(n % 2 === 0 ? 1 : -1))).toBe(true);
        expect(an.monic.leading().isOne()).toBe(true);
        const final = stepsOf(a).at(-1)!;
        expect(final.explanationTex).toContain(`p(\\lambda) = \\det(A - \\lambda I) = ${an.poly.toTex()}`);
        expect(final.explanationTex).toContain(`\\det(\\lambda I - A) = (-1)^{${n}}\\,p(\\lambda) = ${an.monic.toTex()}`);
        expect(final.why).toMatch(/\(−1\)ⁿ/);
      });
    }
  });

  describe('structure, ordering and shared contracts', () => {
    it('UX-AC-04/05/10: every preset passes validateSteps', () => {
      expect(PRESETS.length).toBeGreaterThanOrEqual(3);
      for (const p of PRESETS) expect({ id: p.id, issues: validateSteps(stepsOf(mat(p.values['A']!))) }).toEqual({ id: p.id, issues: [] });
    });

    it('UX-AC-05/10: every reference case passes validateSteps', () => {
      for (const r of REFERENCE) expect({ name: r.name, issues: validateSteps(stepsOf(mat(r.a))) }).toEqual({ name: r.name, issues: [] });
    });

    it('phases come in PRD order', () => {
      const groups = stepsOf(mat([[1, 2, 0], [2, 1, 0], [0, 0, 2]])).map((s) => s.group!.split(' › ')[0]);
      const order = [...new Set(groups)];
      expect(order).toEqual(['Setup', 'Expand', 'Multiply out', 'Collect', 'Check', 'Factor', 'Result']);
    });

    it('3×3 expansion uses the shared cofactor steps along the line with most zeros, with det(A − λI) labels', () => {
      const steps = stepsOf(mat([[1, 2, 0], [2, 1, 0], [0, 0, 2]]));
      const expand = steps.filter((s) => s.group === 'Expand');
      expect(expand[0]!.title).toBe('Expand along row 3');
      expect(expand[0]!.explanationTex!.startsWith('\\det(A - \\lambda I) =')).toBe(true);
      expect(view(expand[0]!, 'A').decoration).toBe('det-bars');
      expect(view(expand[0]!, 'A').size).toBe('wide');
      expect(view(expand[0]!, 'A').label).toBe('\\det(A - \\lambda I)');
    });

    it('multiply-out: one step per non-skipped top-level term, then the table is complete', () => {
      const steps = stepsOf(mat([[1, 2, 0], [2, 1, 0], [0, 0, 2]]));
      const mult = steps.filter((s) => s.group === 'Multiply out');
      expect(mult).toHaveLength(1); // row 3 has two zeros → one term
      const steps2 = stepsOf(mat([[1, 2], [3, 4]]));
      const mult2 = steps2.filter((s) => s.group === 'Multiply out');
      expect(mult2.map((s) => (s.custom![0]!.data as PolyTableData).rows.map((r) => r.state))).toEqual([
        ['current', 'pending'],
        ['done', 'current'],
      ]);
      expect(mult2[0]!.explanationTex).toContain('\\htmlClass{tex-poly-2}{\\lambda^{2}}');
    });

    it('1×1: p(λ) = a − λ, no multiply-out phase', () => {
      const steps = stepsOf(mat([[5]]));
      expect(steps.some((s) => s.group === 'Multiply out')).toBe(false);
      expect(steps.at(-1)!.explanationTex).toContain('-\\lambda + 5');
    });

    it('rejects non-square and oversize input with a message', () => {
      expect(charPolySteps(mat([[1, 2]])).ok).toBe(false);
      const six = Array.from({ length: 6 }, () => Array.from({ length: 6 }, () => 1));
      expect(charPolySteps(mat(six)).ok).toBe(false);
    });

    it('UX-AC-11: the largest (5×5 dense, fractions) input builds all steps in < 300 ms', () => {
      const a = mat([
        ['1/2', 2, '-3/4', 1, 3],
        [2, '-1/3', 1, 5, 1],
        [4, 1, 2, '1/5', -6],
        [1, '7/2', 1, 3, 2],
        [3, 1, '-2/7', 2, -2],
      ]);
      // PM decision A-12: best of 3 runs.
      const times: number[] = [];
      for (let k = 0; k < 3; k++) {
        const t0 = performance.now();
        const r = charPolySteps(a);
        times.push(performance.now() - t0);
        expect(r.ok).toBe(true);
      }
      expect(Math.min(...times)).toBeLessThan(300);
    });

    it('determinism: same input → identical JSON', () => {
      const a = mat([[3, 1, 1], [1, 3, 1], [1, 1, 3]]);
      expect(JSON.stringify(stepsOf(a))).toBe(JSON.stringify(stepsOf(a)));
    });

    it('snapshot of the 2×2 reference case', () => {
      expect(stepsOf(mat([[2, 1], [1, 2]])).map((s) => `${s.group} | ${s.title} | ${s.explanationTex}`)).toMatchSnapshot();
    });
  });

  describe('helpers', () => {
    it('termTable groups coefficients by degree, descending', () => {
      const t = termTable([desc(1, -3, 2), desc(-4)]);
      expect(t.map((r) => r.degree)).toEqual([2, 1, 0]);
      expect(t.map((r) => r.coeffs.map((c) => c.toString()))).toEqual([['1', '0'], ['-3', '0'], ['2', '-4']]);
      expect(t.map((r) => r.sum.toString())).toEqual(['1', '-3', '-2']);
      expect(termTable([])).toEqual([{ degree: 0, coeffs: [], sum: Fraction.ZERO }]);
    });
    it('monomialTex and coloredPolyTex', () => {
      expect(monomialTex(Fraction.from(-3), 2)).toBe('-3\\lambda^{2}');
      expect(monomialTex(Fraction.from(1), 1)).toBe('\\lambda');
      expect(monomialTex(Fraction.from('1/2'), 0)).toBe('\\frac{1}{2}');
      expect(coloredPolyTex(desc(-1, 0, 2))).toBe('-\\htmlClass{tex-poly-2}{\\lambda^{2}} + \\htmlClass{tex-poly-0}{2}');
      expect(coloredPolyTex(Polynomial.ZERO)).toBe('0');
    });
    it('randomCharpolyMatrix gives integers in [−5, 5] with some zeros', () => {
      const m = randomCharpolyMatrix(5, 5);
      expect(m).toHaveLength(5);
      for (const row of m) for (const x of row) expect(Number(x)).toBeGreaterThanOrEqual(-5);
      for (const row of m) for (const x of row) expect(Number(x)).toBeLessThanOrEqual(5);
    });
  });
});
