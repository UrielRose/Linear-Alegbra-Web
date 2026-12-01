import { describe, expect, it } from 'vitest';
import { Fraction } from '../../core/rational';
import { Surd } from '../../core/surd';
import { dot, fromColumns, transpose } from '../../core/matrix';
import { rank } from '../../core/rref';
import { validateSteps } from '../../steps/validate';
import type { Step } from '../../steps/types';
import {
  EMPTY_BASIS_MESSAGE,
  gramMatrix,
  gramSchmidt,
  gramSchmidtSteps,
  sub,
  unitFormTex,
  unitVector,
  vectorsFromMatrix,
  type DotTableData,
  type VecDiagramData,
} from './algorithm';
import { PRESETS, randomIndependent } from './presets';

const F = (x: string | number): Fraction => Fraction.from(x);
const vecs = (...vs: (string | number)[][]): Fraction[][] => vs.map((v) => v.map(F));
const grid = (rows: string[][]): Fraction[][] => rows.map((r) => r.map(F));
const str = (v: readonly { toString(): string }[]): string[] => v.map((x) => x.toString());

function steps(vs: Fraction[][]): Step[] {
  const r = gramSchmidtSteps(vs);
  if (!r.ok) throw new Error(r.message);
  return r.steps;
}

/** PRD §7 GS reference cases (+ presets below). */
const REFERENCE: Record<string, Fraction[][]> = {
  'PRD (1,1,0),(1,0,1),(0,1,1)': vecs([1, 1, 0], [1, 0, 1], [0, 1, 1]),
  '2D pair': vecs([3, 1], [2, 2]),
  'dependent set in Q3': vecs([1, 0, 1], [1, 1, 0], [2, 1, 1]),
  'k > n': vecs([1, 2], [3, 1], [-1, 1]),
  'all-zero input': vecs([0, 0, 0], [0, 0, 0]),
  'already orthogonal': vecs([1, 1, 0], [1, -1, 0], [0, 0, 2]),
  '5 vectors in Q5': vecs([1, 1, 0, 0, 1], [1, 0, 1, 0, 0], [0, 1, 1, 1, 0], [0, 0, 1, 1, 1], [1, 0, 0, 1, 1]),
  'fractions': vecs(['1/2', '1/3', '0'], ['0', '1', '-2/7'], ['3', '0', '1']),
  'n = 1': vecs([-3], [5]),
  'zero first, then dependent': vecs([0, 0], [1, 1], [2, 2], [1, -1]),
};
const PRESET_INPUTS: Record<string, Fraction[][]> = Object.fromEntries(PRESETS.map((p) => [`preset ${p.id}`, vectorsFromMatrix(grid(p.values['A']!), false)]));
const ALL_CASES = { ...REFERENCE, ...PRESET_INPUTS };

describe('GS-AC-01: orthonormal, unit norm and same span (exact)', () => {
  for (const [name, vs] of Object.entries(ALL_CASES)) {
    it(`GS-AC-01 ${name}`, () => {
      const res = gramSchmidt(vs);
      const es = res.basis.map(unitVector);
      // pairwise orthogonal u's and e's (exact)
      res.basis.forEach((a, i) =>
        res.basis.forEach((b, j) => {
          if (i !== j) expect(dot(a.u, b.u).isZero()).toBe(true);
        }),
      );
      // unit norm: e·e = 1 exactly, via the Gram matrix
      const G = gramMatrix(res.basis);
      G.forEach((row, i) => row.forEach((x, j) => expect(x.equals(Surd.rational(i === j ? 1 : 0))).toBe(true)));
      es.forEach((e) => expect(e.reduce((s, x) => s.add(x.square()), Fraction.ZERO).isOne()).toBe(true));
      // same span: rank(V) = r and rank([V | U]) = r
      const n = vs[0]!.length;
      const r = rank(fromColumns(vs));
      expect(res.rank).toBe(r);
      if (r > 0) expect(rank(fromColumns([...vs, ...res.basis.map((b) => b.uInt)]))).toBe(r);
      expect(res.rank).toBeLessThanOrEqual(n);
    });
  }
});

describe('GS-AC-02: exact surd forms (classical GS, input order)', () => {
  it('GS-AC-02 PRD case (1,1,0),(1,0,1),(0,1,1)', () => {
    const res = gramSchmidt(REFERENCE['PRD (1,1,0),(1,0,1),(0,1,1)']!);
    expect(res.basis.map((b) => str(b.u))).toEqual([['1', '1', '0'], ['1/2', '-1/2', '1'], ['-2/3', '2/3', '2/3']]);
    expect(res.basis.map((b) => str(b.uInt))).toEqual([['1', '1', '0'], ['1', '-1', '2'], ['-1', '1', '1']]);
    expect(res.basis.map((b) => b.scale.toString())).toEqual(['√2/2', '√6/6', '√3/3']);
    expect(res.basis.map((b) => b.norm.toString())).toEqual(['√2', '√6/2', '2√3/3']);
    expect(res.basis.map((b) => b.source)).toEqual([0, 1, 2]);
    expect(unitVector(res.basis[1]!).map((x) => x.toDisplay())).toEqual(['√6/6', '−√6/6', '√6/3']);
    expect(unitFormTex(res.basis[0]!)).toBe('\\frac{1}{\\sqrt{2}}\\,\\begin{bmatrix} 1 \\\\ 1 \\\\ 0 \\end{bmatrix}');
    expect(unitFormTex(res.basis[1]!)).toContain('\\frac{1}{\\sqrt{6}}');
    expect(unitFormTex(res.basis[2]!)).toContain('\\frac{1}{\\sqrt{3}}');
    // intermediate values named by the PRD steps
    const t2 = res.trace[2]!;
    expect(t2.projections.map((p) => [p.dotVU.toString(), p.dotUU.toString(), p.coef.toString()])).toEqual([
      ['1', '2', '1/2'],
      ['1/2', '3/2', '1/3'],
    ]);
  });

  it('GS-AC-02 2D pair (3,1),(2,2)', () => {
    const res = gramSchmidt(REFERENCE['2D pair']!);
    expect(str(res.trace[1]!.projections[0]!.vector)).toEqual(['12/5', '4/5']);
    expect(str(res.basis[1]!.u)).toEqual(['-2/5', '6/5']);
    expect(str(res.basis[1]!.uInt)).toEqual(['-1', '3']);
    expect(unitVector(res.basis[0]!).map((x) => x.toString())).toEqual(['3√10/10', '√10/10']);
    expect(unitVector(res.basis[1]!).map((x) => x.toString())).toEqual(['-√10/10', '3√10/10']);
  });

  it('GS-AC-02 rational unit vectors and n = 1 signs', () => {
    const res = gramSchmidt(vecs([3, 4]));
    expect(unitVector(res.basis[0]!).map((x) => x.toString())).toEqual(['3/5', '4/5']);
    expect(unitFormTex(res.basis[0]!)).toContain('\\frac{1}{5}');
    expect(unitVector(gramSchmidt(vecs([-3])).basis[0]!).map(String)).toEqual(['-1']);
    expect(unitVector(gramSchmidt(vecs([5])).basis[0]!).map(String)).toEqual(['1']);
    expect(unitFormTex(gramSchmidt(vecs([1, 0])).basis[0]!)).toBe('\\begin{bmatrix} 1 \\\\ 0 \\end{bmatrix}');
  });

  it('GS-AC-02 input order is preserved (different order, different basis)', () => {
    const a = gramSchmidt(vecs([1, 0], [1, 1]));
    const b = gramSchmidt(vecs([1, 1], [1, 0]));
    expect(str(a.basis[0]!.uInt)).toEqual(['1', '0']);
    expect(str(b.basis[0]!.uInt)).toEqual(['1', '1']);
  });
});

describe('GS-AC-03: projection steps show both dot products and the reduced coefficient', () => {
  it('GS-AC-03 every projection step names v·u, u·u and the coefficient', () => {
    for (const vs of Object.values(ALL_CASES)) {
      const res = gramSchmidt(vs);
      const projSteps = steps(vs).filter((s) => s.title.startsWith('Project '));
      const expected = res.trace.flatMap((t) => t.projections);
      expect(projSteps).toHaveLength(expected.length);
      projSteps.forEach((s, m) => {
        const p = expected[m]!;
        expect(s.explanationTex).toContain(`= ${p.dotVU.toTex()}\\\\`);
        expect(s.explanationTex).toContain(`= ${p.dotUU.toTex()}\\\\`);
        expect(s.explanationTex).toContain(`\\frac{${p.dotVU.toTex()}}{${p.dotUU.toTex()}}`);
        expect(s.explanationTex).toContain(`= ${p.coef.toTex()}\\,u_`);
        const chips = (s.annotations ?? []).filter((a) => a.kind === 'chip').map((a) => ('tex' in a ? a.tex : ''));
        expect(chips).toHaveLength(3);
        expect(chips[2]).toBe(`c = ${p.coef.toTex()}`);
      });
    }
  });

  it('GS-AC-03 reduced coefficient: 1/2 ÷ 3/2 = 1/3 on the PRD case', () => {
    const s = steps(REFERENCE['PRD (1,1,0),(1,0,1),(0,1,1)']!).find((x) => x.title === 'Project v₃ onto u₂')!;
    expect(s.explanationTex).toContain('\\frac{\\frac{1}{2}}{\\frac{3}{2}}');
    expect(s.explanationTex).toContain('= \\frac{1}{3}\\,u_{2}');
    expect(s.narration).toContain('coefficient is 1 over 3');
  });

  it('already-orthogonal projections are 0 and say "already orthogonal"', () => {
    const all = steps(REFERENCE['already orthogonal']!);
    const proj = all.filter((s) => s.title.startsWith('Project '));
    expect(proj).toHaveLength(3);
    for (const s of proj) {
      expect(s.narration).toContain('already orthogonal');
      expect(s.annotations?.some((a) => a.kind === 'chip' && a.label === 'already orthogonal')).toBe(true);
    }
    expect(gramSchmidt(REFERENCE['already orthogonal']!).trace.flatMap((t) => t.projections).every((p) => p.coef.isZero())).toBe(true);
  });
});

describe('GS-AC-04: dependent vectors are skipped and the count equals the rank', () => {
  it('GS-AC-04 v₃ = v₁ + v₂ gives u = 0 and is labelled', () => {
    const vs = REFERENCE['dependent set in Q3']!;
    const res = gramSchmidt(vs);
    expect(res.trace[2]!.dependent).toBe(true);
    expect(res.trace[2]!.u.every((x) => x.isZero())).toBe(true);
    expect(res.discarded).toEqual([2]);
    expect(res.basis).toHaveLength(rank(fromColumns(vs)));
    const s = steps(vs).find((x) => x.title.includes('linearly dependent, skipped'))!;
    expect(s.title).toBe('v₃: linearly dependent, skipped');
    expect(s.annotations).toContainEqual(expect.objectContaining({ kind: 'callout', tone: 'warning', text: expect.stringContaining('(linearly dependent), so it adds nothing to the basis and is skipped') }));
    expect(s.matrices.find((m) => m.key === 'w3')).toBeDefined();
    const last = steps(vs).at(-1)!;
    expect(last.annotations).toContainEqual(expect.objectContaining({ kind: 'callout', text: 'Discarded input vector: v₃ (linearly dependent).' }));
  });

  it('GS-AC-04 k > n: at least k − n skipped, info note up front, count = rank', () => {
    const vs = REFERENCE['k > n']!;
    const res = gramSchmidt(vs);
    expect(res.rank).toBe(2);
    expect(res.discarded).toEqual([2]);
    const first = steps(vs)[0]!;
    expect(first.annotations).toContainEqual(expect.objectContaining({ kind: 'callout', tone: 'info', text: expect.stringContaining('at least 1 of them must be linearly dependent') }));
  });

  it('GS-AC-04 output count equals rank for every case', () => {
    for (const vs of Object.values(ALL_CASES)) {
      const res = gramSchmidt(vs);
      expect(res.basis.length + res.discarded.length).toBe(vs.length);
      expect(res.rank).toBe(rank(fromColumns(vs)));
      const final = steps(vs).at(-1)!;
      expect(final.final).toBe(true);
      if (res.rank > 0) expect(final.matrices).toHaveLength(res.rank);
    }
  });

  it('a zero vector is marked "zero vector, skipped" and the next non-zero vector becomes u₁', () => {
    const vs = REFERENCE['zero first, then dependent']!;
    const all = steps(vs);
    expect(all[1]!.title).toBe('v₁ is the zero vector, skipped');
    expect(all[1]!.explanation).toContain('zero vector, skipped');
    expect(all[2]!.title).toBe('Start: u₁ = v₂');
    const res = gramSchmidt(vs);
    expect(res.discarded).toEqual([0, 2]);
    expect(res.basis.map((b) => b.source)).toEqual([1, 3]);
    expect(all.at(-1)!.annotations).toContainEqual(expect.objectContaining({ text: 'Discarded input vectors: v₁ (zero vector), v₃ (linearly dependent).' }));
  });
});

describe('GS-AC-05: all-zero input', () => {
  it('GS-AC-05 gives the empty-basis message with no error', () => {
    const r = gramSchmidtSteps(REFERENCE['all-zero input']!);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const last = r.steps.at(-1)!;
    expect(last.final).toBe(true);
    expect(last.narration).toBe(EMPTY_BASIS_MESSAGE);
    expect(EMPTY_BASIS_MESSAGE).toBe('The span is the zero space; its orthonormal basis is empty.');
    expect(last.annotations).toContainEqual({ kind: 'callout', tone: 'info', text: EMPTY_BASIS_MESSAGE });
    expect(validateSteps(r.steps)).toEqual([]);
    expect(gramSchmidt(REFERENCE['all-zero input']!).rank).toBe(0);
    expect(gramMatrix([])).toEqual([]);
  });
});

describe('GS-AC-06: simplified surd norms, no decimals', () => {
  it('GS-AC-06 √8 is shown as 2√2', () => {
    const s = steps(vecs([2, 2])).find((x) => x.title === 'Normalize u₁')!;
    expect(s.explanationTex).toContain('\\|u_{1}\\| = \\sqrt{8} = 2\\sqrt{2}');
    expect(s.annotations).toContainEqual(expect.objectContaining({ kind: 'chip', tex: '\\|u_{1}\\| = 2\\sqrt{2}' }));
    expect(s.narration).toContain('2 square root of 2');
  });

  it('GS-AC-06 fractional norms are rationalised: √(3/2) = √6/2', () => {
    const s = steps(REFERENCE['PRD (1,1,0),(1,0,1),(0,1,1)']!).find((x) => x.title === 'Normalize u₂')!;
    expect(s.explanationTex).toContain('\\sqrt{\\frac{3}{2}} = \\frac{\\sqrt{6}}{2}');
    expect(s.explanationTex).toContain('\\|\\tilde{u}_{2}\\| = \\sqrt{6}');
    const e = s.matrices.find((m) => m.key === 'e2')!;
    expect('cells' in e && e.cells.map((r) => r[0]!.value)).toEqual(['√6/6', '−√6/6', '√6/3']);
  });

  it('GS-AC-06 / UX-AC-05 / UX-AC-10 validateSteps passes for every preset and reference case', () => {
    for (const [name, vs] of Object.entries(ALL_CASES)) {
      expect({ name, issues: validateSteps(steps(vs)) }).toEqual({ name, issues: [] });
    }
  });

  it('GS-AC-06 no decimal appears anywhere in the step JSON (including diagram data)', () => {
    for (const vs of Object.values(ALL_CASES)) {
      const json = JSON.stringify(steps(vs));
      expect(json).not.toMatch(/\d\.\d/);
    }
  });

  it('already orthonormal: normalization shows ‖u‖ = 1', () => {
    const all = steps(vecs(['3/5', '4/5'], ['-4/5', '3/5']));
    const norms = all.filter((s) => s.title.startsWith('Normalize'));
    expect(norms).toHaveLength(2);
    for (const s of norms) {
      expect(s.explanationTex).toMatch(/\\\|u_\{\d\}\\\| = 1/);
      expect(s.narration).toContain('already 1');
    }
  });
});

describe('GS-AC-07: verification QᵀQ = I', () => {
  it('GS-AC-07 the verification step shows QᵀQ = I with ticked zeros', () => {
    for (const vs of Object.values(ALL_CASES)) {
      const res = gramSchmidt(vs);
      if (res.rank === 0) continue;
      const s = steps(vs).find((x) => x.title === 'Check: QᵀQ = I')!;
      expect(s.explanationTex).toContain(`= I_{${res.rank}}`);
      expect(s.explanationTex).toContain(`= ${res.rank} = \\operatorname{rank}`);
      const G = s.matrices.find((m) => m.key === 'G')!;
      if (!('cells' in G)) throw new Error('G is not a matrix');
      G.cells.forEach((row, i) =>
        row.forEach((c, j) => {
          expect(c.value).toBe(i === j ? '1' : '0');
          if (i !== j) expect(c.tag).toBe('✓');
        }),
      );
      const Q = s.matrices.find((m) => m.key === 'Q')!;
      expect('cells' in Q && Q.cells.length).toBe(vs[0]!.length);
    }
  });
});

function diagramOf(s: Step): VecDiagramData | undefined {
  return s.custom?.find((c) => c.kind === 'vec-diagram')?.data as VecDiagramData | undefined;
}

describe('GS-AC-08: diagram for n ∈ {2, 3}, component view otherwise', () => {
  it('GS-AC-08 n = 3: every step carries a vec-diagram with projection, subtraction and normalization animations', () => {
    const all = steps(REFERENCE['PRD (1,1,0),(1,0,1),(0,1,1)']!);
    const data = all.map(diagramOf);
    expect(data.every((d) => d && d.dim === 3)).toBe(true);
    const anims = new Set(data.map((d) => d!.anim));
    expect([...anims].sort()).toEqual(['none', 'normalize', 'project', 'subtract']);
    const proj = data.find((d) => d!.anim === 'project')!;
    const p = proj.arrows.find((a) => a.kind === 'proj')!;
    expect(p.fromTip).toEqual([{ n: '0', d: '1', r: '1' }, { n: '0', d: '1', r: '1' }, { n: '0', d: '1', r: '1' }]);
    expect(proj.drops).toHaveLength(1);
    const sub2 = data.find((d) => d!.anim === 'subtract')!;
    expect(sub2.angles.length).toBeGreaterThan(0);
    const norm = data.find((d) => d!.anim === 'normalize')!;
    expect(norm.unit).toBe(true);
    expect(norm.arrows.some((a) => a.kind === 'e' && a.fromTip)).toBe(true);
    expect(norm.arrows.some((a) => a.note === '‖u₁‖ = √2')).toBe(true);
    // span plane once two u's exist in 3D
    expect(data.some((d) => d!.plane)).toBe(true);
    expect(all.some((s) => s.custom?.some((c) => c.kind === 'gs-dots'))).toBe(false);
  });

  it('GS-AC-08 n = 2: 2D diagram; exact coordinates for the unit vectors', () => {
    const all = steps(REFERENCE['2D pair']!);
    const last = diagramOf(all.at(-1)!)!;
    expect(last.dim).toBe(2);
    expect(last.arrows[0]!.tip).toEqual([{ n: '3', d: '10', r: '10' }, { n: '1', d: '10', r: '10' }]);
    expect(last.extentSq).toEqual({ n: '10', d: '1', r: '1' });
  });

  it('GS-AC-08 n ≥ 4 (and n = 1) use the component view with a running dot-product table', () => {
    for (const vs of [PRESET_INPUTS['preset 4d']!, REFERENCE['5 vectors in Q5']!, REFERENCE['n = 1']!]) {
      const all = steps(vs);
      expect(all.some((s) => diagramOf(s))).toBe(false);
      const tables = all.flatMap((s) => s.custom?.filter((c) => c.kind === 'gs-dots') ?? []).map((c) => c.data as DotTableData);
      expect(tables.length).toBeGreaterThan(0);
      const last = tables.at(-1)!;
      // off-diagonal entries of the kept u's are all 0
      last.cells.forEach((row, i) => row.forEach((c, j) => j > i && expect(c).toBe('0')));
    }
    const t = steps(PRESET_INPUTS['preset 4d']!)[0]!.custom!;
    expect(t).toEqual([]); // nothing kept yet on the intro step
  });
});

describe('GS-AC-09: rows / columns toggle', () => {
  it('GS-AC-09 vectors as rows of Mᵀ equal vectors as columns of M; identical steps', () => {
    for (const p of PRESETS) {
      const m = grid(p.values['A']!);
      const cols = vectorsFromMatrix(m, false);
      const rows = vectorsFromMatrix(transpose(m), true);
      expect(rows.map(str)).toEqual(cols.map(str));
      expect(JSON.stringify(gramSchmidtSteps(rows))).toBe(JSON.stringify(gramSchmidtSteps(cols)));
    }
  });

  it('GS-AC-09 vectorsFromMatrix splits columns by default and rows on request', () => {
    const m = grid([['1', '2', '3'], ['4', '5', '6']]);
    expect(vectorsFromMatrix(m, false).map(str)).toEqual([['1', '4'], ['2', '5'], ['3', '6']]);
    expect(vectorsFromMatrix(m, true).map(str)).toEqual([['1', '2', '3'], ['4', '5', '6']]);
    expect(vectorsFromMatrix([], false)).toEqual([]);
  });
});

describe('step list structure', () => {
  it('orders the phases: input, per-vector, orthogonal basis, normalize, verify, result', () => {
    const all = steps(REFERENCE['PRD (1,1,0),(1,0,1),(0,1,1)']!);
    expect(all.map((s) => s.title)).toEqual([
      'Input vectors',
      'Start: u₁ = v₁',
      'Project v₂ onto u₁',
      'Subtract: u₂ = v₂ − projections',
      'Project v₃ onto u₁',
      'Project v₃ onto u₂',
      'Subtract: u₃ = v₃ − projections',
      'Orthogonal basis',
      'Rescale to integer entries',
      'Normalize u₁',
      'Normalize u₂',
      'Normalize u₃',
      'Check: QᵀQ = I',
      'Orthonormal basis',
    ]);
    expect([...new Set(all.map((s) => s.group))]).toEqual(['Input', 'v₁', 'v₂', 'v₃', 'Orthogonal basis', 'Normalize', 'Verify', 'Result']);
  });

  it('PM A-6: the rescale step is always shown, even when every u is already a primitive integer vector', () => {
    const plain = steps(vecs([1, 1, 0], [1, -1, 0])).find((s) => s.title === 'Rescale to integer entries')!;
    expect(plain.narration).toContain('nothing needs rescaling');
    expect(plain.explanationTex).toContain('already primitive');
    expect(steps(REFERENCE['already orthogonal']!).some((s) => s.title === 'Rescale to integer entries')).toBe(true);
  });

  it('titles are at most 48 characters', () => {
    for (const vs of Object.values(ALL_CASES)) for (const s of steps(vs)) expect(s.title.length).toBeLessThanOrEqual(48);
  });

  it('keeps the u-vector key stable from subtraction through normalization (FLIP / value morph)', () => {
    const all = steps(REFERENCE['PRD (1,1,0),(1,0,1),(0,1,1)']!);
    const withU2 = all.filter((s) => s.matrices.some((m) => m.key === 'u2'));
    expect(withU2.length).toBeGreaterThanOrEqual(4);
  });

  it('rejects empty or ragged input', () => {
    expect(gramSchmidtSteps([]).ok).toBe(false);
    expect(gramSchmidtSteps([[]]).ok).toBe(false);
    expect(gramSchmidtSteps([[F(1)], [F(1), F(2)]]).ok).toBe(false);
  });

  it('sub() formats subscripts', () => {
    expect(sub(12)).toBe('₁₂');
  });
});

describe('determinism and performance', () => {
  it('UX-AC-11: the largest input (5 vectors in Q5) builds all steps in < 300 ms', () => {
    const dense = Array.from({ length: 5 }, (_, j) => Array.from({ length: 5 }, (_, i) => F((((i + 1) * 104729 * (j + 2)) % 999) - 500)));
    // PM A-12: best of 3 runs.
    for (const vs of [PRESET_INPUTS['preset 5d']!, dense]) {
      let best = Infinity;
      for (let run = 0; run < 3; run++) {
        const t0 = performance.now();
        expect(gramSchmidtSteps(vs).ok).toBe(true);
        best = Math.min(best, performance.now() - t0);
      }
      expect(best).toBeLessThan(300);
    }
  });

  it('same input gives the same JSON (PRD §4 determinism)', () => {
    for (const vs of Object.values(ALL_CASES)) expect(JSON.stringify(steps(vs))).toBe(JSON.stringify(steps(vs)));
  });

  // Stress case: 6-digit fractions everywhere. About 170 ms on an idle laptop, dominated by core
  // extractSquare (trial division to 10^6 on ~70-digit radicands, one per basis vector), so the
  // bound here is looser to stay stable on loaded CI runners. See the WP-5 report (foundation note).
  it('UX-AC-11 stress: 5 dense 6-digit fractional vectors in Q5 stay well under a second', () => {
    const big = Array.from({ length: 5 }, (_, j) => Array.from({ length: 5 }, (_, i) => F(`${((i + 2) * (j + 3) * 7919) % 999983}/${(i * 5 + j) * 131 + 1009}`)));
    // Best of three runs (PM A-12) (the first one also pays JIT warm-up). Dominated by core extractSquare on ~70-digit radicands.
    let ms = Infinity;
    let r = gramSchmidtSteps(big);
    for (let run = 0; run < 3; run++) {
      const t0 = performance.now();
      r = gramSchmidtSteps(big);
      ms = Math.min(ms, performance.now() - t0);
    }
    expect(r.ok).toBe(true);
    if (r.ok) expect(validateSteps(r.steps)).toEqual([]);
    expect(gramSchmidt(big).rank).toBe(rank(fromColumns(big)));
    expect(ms).toBeLessThan(1000);
  });
});

describe('presets', () => {
  it('UX-AC-04: at least 3 presets, first is the PRD 3D case, all compute', () => {
    expect(PRESETS.length).toBeGreaterThanOrEqual(3);
    expect(PRESETS[0]!.label).toBe('3D basis');
    for (const p of PRESETS) expect(gramSchmidtSteps(vectorsFromMatrix(grid(p.values['A']!), false)).ok).toBe(true);
    expect(PRESETS.map((p) => p.label)).toEqual(expect.arrayContaining(['2D basis', '3D basis', '3D with a dependent vector', 'Already orthogonal']));
  });

  it('randomIndependent returns full-rank small integers', () => {
    let seed = 1;
    const rand = (): number => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    for (const [r, c] of [[3, 3], [2, 3], [5, 5], [4, 2]] as const) {
      const g = randomIndependent(r, c, rand);
      expect(g).toHaveLength(r);
      expect(rank(grid(g))).toBe(Math.min(r, c));
      expect(g.flat().every((x) => /^-?\d$/.test(x))).toBe(true);
    }
    expect(randomIndependent(1, 1, () => 3 / 7)).toEqual([['0']]); // gives up after 50 tries, still returns a grid
  });
});
