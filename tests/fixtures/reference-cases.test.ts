/**
 * Self-check of the QA reference fixtures (docs/TEST_PLAN.md §3): the hand/script-verified
 * values must agree with the foundation core (`src/core`). Two independent implementations
 * agreeing is the evidence that the fixtures are right; feature tests then import them.
 */
import { describe, expect, it } from 'vitest';
import {
  characteristicPolynomial,
  chooseExpansionLine,
  factorRational,
  Fraction,
  inverse,
  M,
  nullSpace,
  type Polynomial,
  rank,
  Surd,
  type Matrix,
} from '@/core';
import { CP_CASES, DET_CASES, GS_CASES, JF_CASES, MUL_CASES, referenceCase, type Q, type QMatrix } from './reference-cases';

const mat = (m: QMatrix): Matrix => M.matrix(m as Q[][]);
const strs = (m: Matrix): string[][] => M.toStrings(m);
const desc = (p: Polynomial): string[] => {
  const out: string[] = [];
  for (let k = p.degree(); k >= 0; k--) out.push(p.coeff(k).toString());
  return out.length ? out : ['0'];
};

describe('reference fixtures: shape', () => {
  it('IDs are unique and follow the <FEATURE>-R<nn> pattern', () => {
    const all = [...DET_CASES, ...MUL_CASES, ...CP_CASES, ...JF_CASES, ...GS_CASES];
    const ids = all.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^(DET|MUL|CP|JF|GS)-R\d{2}$/);
  });
  it('every fraction string is already reduced (round-trips through Fraction)', () => {
    for (const c of DET_CASES) for (const row of c.A) for (const x of row) expect(Fraction.from(x).toString()).toBe(x);
  });
  it('referenceCase throws on unknown IDs', () => {
    expect(() => referenceCase(DET_CASES, 'DET-R99')).toThrow();
    expect(referenceCase(DET_CASES, 'DET-R02').det).toBe('5');
  });
});

describe('DET fixtures agree with core', () => {
  for (const c of DET_CASES) {
    it(`${c.id}: det = ${c.det}`, () => {
      const A = mat(c.A);
      expect(M.determinant(A).toString()).toBe(c.det);
      expect(c.verdict).toBe(c.det === '0' ? 'singular' : 'invertible');
      const rr = c.rowReduction;
      if (rr.upper) {
        const U = mat(rr.upper);
        expect(M.isUpperTriangular(U)).toBe(true);
        let d = rr.swaps % 2 === 0 ? Fraction.ONE : Fraction.MINUS_ONE;
        for (let i = 0; i < U.length; i++) d = d.mul(M.at(U, i, i));
        expect(d.toString()).toBe(c.det);
      } else {
        expect(rr.singularColumn).not.toBeNull();
        expect(c.det).toBe('0');
      }
      expect(rr.swaps).toBe(rr.ops.filter((o) => o.kind === 'swap').length);
      expect(c.cofactorAvailable).toBe(A.length <= 4);
      if (c.autoLine) {
        const line = chooseExpansionLine(A, (x) => x.isZero());
        expect(`${line.kind === 'row' ? 'r' : 'c'}${line.index + 1}`).toBe(c.autoLine);
      }
    });
  }
});

describe('MUL fixtures agree with core', () => {
  for (const c of MUL_CASES) {
    it(`${c.id}: ${c.title}`, () => {
      const A = mat(c.A);
      const B = mat(c.B);
      expect(M.dims(A)).toEqual([c.dims.m, c.dims.n]);
      expect(M.dims(B)).toEqual([c.dims.q, c.dims.p]);
      if (c.product) {
        expect(strs(M.multiply(A, B))).toEqual(c.product);
        expect(c.entrySteps).toBe(c.dims.m * c.dims.p);
        expect(c.rowSteps).toBe(c.dims.m);
      } else {
        expect(() => M.multiply(A, B)).toThrow();
        expect(c.reverseDefined).toBe(c.dims.p === c.dims.m);
        if (c.reverseProduct) expect(strs(M.multiply(B, A))).toEqual(c.reverseProduct);
      }
    });
  }
});

describe('CP fixtures agree with core', () => {
  for (const c of CP_CASES) {
    it(`${c.id}: ${c.title}`, () => {
      const A = mat(c.A);
      const p = characteristicPolynomial(A);
      expect(desc(p)).toEqual(c.poly);
      expect(desc(p.scale(c.n % 2 === 0 ? 1 : -1))).toEqual(c.monic);
      expect(M.trace(A).toString()).toBe(c.trace);
      expect(M.determinant(A).toString()).toBe(c.det);
      // PRD F3 step 5 sanity checks, on the fixture itself
      const sign = (k: number): Fraction => (k % 2 === 0 ? Fraction.ONE : Fraction.MINUS_ONE);
      expect(p.coeff(c.n).equals(sign(c.n))).toBe(true);
      expect(p.coeff(0).toString()).toBe(c.det);
      expect(p.coeff(c.n - 1).equals(sign(c.n - 1).mul(Fraction.from(c.trace)))).toBe(true);
      const f = factorRational(p);
      expect(f.roots.map((r) => ({ value: r.value.toString(), multiplicity: r.multiplicity }))).toEqual(c.eigenvalues);
      expect(desc(f.residual)).toEqual(c.residual);
      if (c.quadratic) {
        const q = f.residualQuadratic;
        expect(q && q.kind !== 'rational' ? { kind: q.kind, p: q.p.toString(), q: q.q.toString() } : null).toEqual(c.quadratic);
      }
      expect(c.triangular).toBe(M.isUpperTriangular(A) || M.isLowerTriangular(A));
    });
  }
});

describe('JF fixtures agree with core', () => {
  for (const c of JF_CASES) {
    it(`${c.id}: ${c.title}`, () => {
      const A = mat(c.A);
      const n = c.n;
      if (c.kind === 'non-rational') {
        const p = characteristicPolynomial(A);
        expect(desc(p)).toEqual(c.poly);
        const f = factorRational(p);
        expect(f.residual.degree()).toBeGreaterThan(0);
        expect(desc(f.residual)).toEqual(c.residual);
        expect(p.isSquareFree()).toBe(c.distinct);
        return;
      }
      const J = mat(c.J);
      const P = mat(c.P);
      expect(strs(M.multiply(A, P))).toEqual(strs(M.multiply(P, J)));
      const Pinv = inverse(P);
      expect(Pinv && strs(Pinv)).toEqual(c.Pinv);
      expect(c.diagonalizable).toBe(M.isDiagonal(J));
      // ascending eigenvalues, blocks descending, 1s only on the superdiagonal
      const values = c.eigen.map((e) => Fraction.from(e.value));
      for (let i = 1; i < values.length; i++) expect(values[i - 1]!.lt(values[i]!)).toBe(true);
      for (const e of c.eigen) {
        const N = M.sub(A, M.scale(M.identity(n), e.value));
        expect(e.geometric).toBe(n - rank(N));
        expect(nullSpace(N).map((v) => v.map(String))).toEqual(e.eigenvectors);
        e.rankSequence.forEach((r, k) => expect(rank(M.power(N, k + 1))).toBe(r));
        expect([...e.blockSizes].sort((a, b) => b - a)).toEqual(e.blockSizes);
        expect(e.blockSizes.reduce((s, x) => s + x, 0)).toBe(e.algebraic);
        expect(e.blockSizes.length).toBe(e.geometric);
        expect(c.defective.includes(e.value)).toBe(e.geometric < e.algebraic);
      }
      const p = characteristicPolynomial(A);
      const f = factorRational(p);
      expect(f.roots.map((r) => [r.value.toString(), r.multiplicity])).toEqual(c.eigen.map((e) => [e.value, e.algebraic]));
    });
  }
});

describe('GS fixtures agree with core', () => {
  for (const c of GS_CASES) {
    it(`${c.id}: ${c.title}`, () => {
      const vs = c.vectors.map((v) => M.vector(v));
      expect(rank(M.fromColumns(vs))).toBe(c.rank);
      expect(c.basis.length).toBe(c.rank);
      // replay the trace with core arithmetic
      const kept: Fraction[][] = [];
      for (const t of c.trace) {
        const v = vs[t.index - 1]!;
        if (t.zeroInput) {
          expect(M.isZeroVector(v)).toBe(true);
          continue;
        }
        let u = [...v];
        t.projections.forEach((pr, i) => {
          const ui = kept[i]!;
          expect(pr.onto).toBe(i + 1);
          expect(M.dot(v, ui).toString()).toBe(pr.dotVU);
          expect(M.dot(ui, ui).toString()).toBe(pr.dotUU);
          const coef = M.dot(v, ui).div(M.dot(ui, ui));
          expect(coef.toString()).toBe(pr.coef);
          u = M.vsub(u, M.vscale(ui, coef));
        });
        expect(u.map(String)).toEqual(t.u);
        expect(M.isZeroVector(u)).toBe(t.dependent);
        if (!t.dependent) kept.push(u);
      }
      expect(c.trace.filter((t) => t.dependent).map((t) => t.index)).toEqual(c.discarded);
      c.basis.forEach((b, i) => {
        const uInt = M.vector(b.uInt);
        expect(M.toPrimitiveIntegerVector(kept[i]!).vector.map(String)).toEqual(b.uInt);
        expect(M.dot(uInt, uInt).toString()).toBe(b.normSq);
        const norm = Surd.sqrt(b.normSq);
        expect(norm.toString()).toBe(b.norm);
        expect(norm.inv().toString()).toBe(b.scale);
        expect(uInt.map((x) => norm.inv().mul(x).toString())).toEqual(b.unit);
        // unit length, exactly: Σ e_k² = 1
        const sumSq = uInt.reduce((s, x) => s.add(norm.inv().mul(x).square()), Fraction.ZERO);
        expect(sumSq.isOne()).toBe(true);
      });
      // pairwise orthogonal
      for (let i = 0; i < c.basis.length; i++)
        for (let j = i + 1; j < c.basis.length; j++)
          expect(M.dot(M.vector(c.basis[i]!.uInt), M.vector(c.basis[j]!.uInt)).isZero()).toBe(true);
    });
  }
});
