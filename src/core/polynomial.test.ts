import { describe, expect, it } from 'vitest';
import { factoredTex, factorRational, Polynomial, positiveDivisors, rationalRootCandidates } from './polynomial';
import { frac } from './rational';

const P = (...desc: (number | string)[]): Polynomial => Polynomial.fromDescending(desc);

describe('Polynomial arithmetic', () => {
  it('normalises trailing zeros and degree', () => {
    expect(Polynomial.of([1, 2, 0, 0]).degree()).toBe(1);
    expect(Polynomial.ZERO.degree()).toBe(-1);
  });
  it('add / sub / mul / scale', () => {
    const a = P(1, -1); // x − 1
    const b = P(1, 1); // x + 1
    expect(a.mul(b).equals(P(1, 0, -1))).toBe(true);
    expect(a.add(b).equals(P(2, 0))).toBe(true);
    expect(a.sub(a).isZero()).toBe(true);
    expect(a.scale('1/2').toString()).toBe('1/2x - 1/2');
    expect(a.pow(3).equals(P(1, -3, 3, -1))).toBe(true);
  });
  it('evaluates with Horner', () => {
    expect(P(1, -3, 2).eval(2).toString()).toBe('0');
    expect(P(1, 0, 1).eval('1/2').toString()).toBe('5/4');
  });
  it('divmod and synthetic division agree', () => {
    const p = P(2, -3, 0, 5);
    const { quotient, remainder } = p.divmod(Polynomial.linear(2));
    const syn = p.syntheticDivide(2);
    expect(syn.quotient.equals(quotient)).toBe(true);
    expect(syn.remainder.toString()).toBe(remainder.coeff(0).toString());
    expect(syn.remainder.toString()).toBe(p.eval(2).toString());
    expect(syn.bottom.map(String)).toEqual(['2', '1', '2', '9']);
    expect(syn.middle[0]).toBeNull();
  });
  it('gcd and square-freeness', () => {
    const sq = P(1, -2).mul(P(1, -2)).mul(P(1, 1));
    expect(sq.isSquareFree()).toBe(false);
    expect(P(1, 0, 1).isSquareFree()).toBe(true);
    expect(Polynomial.gcd(sq, sq.derivative()).equals(P(1, -2))).toBe(true);
  });
  it('primitive integer form', () => {
    const { coeffs, factor } = Polynomial.of(['1/2', '-3/4']).toPrimitiveInteger();
    expect(coeffs).toEqual([2n, -3n]);
    expect(factor.toString()).toBe('4');
  });
});

describe('Polynomial formatting', () => {
  const p = P(-1, 14, -35, 22);
  it('tex', () => {
    expect(p.toTex()).toBe('-\\lambda^{3} + 14\\lambda^{2} - 35\\lambda + 22');
    expect(P(1, 0, 1).toTex()).toBe('\\lambda^{2} + 1');
    expect(Polynomial.ZERO.toTex()).toBe('0');
    expect(P('1/2', 0).toTex('x')).toBe('\\frac{1}{2}x');
  });
  it('display (U+2212, superscripts)', () => {
    expect(p.toDisplay()).toBe('−λ³ + 14λ² − 35λ + 22');
    expect(Polynomial.of([2, -1]).toDisplay()).toBe('−λ + 2');
  });
  it('speech', () => {
    expect(P(-1, 0, 4).toSpeech()).toBe('minus lambda squared plus 4');
  });
});

describe('rational roots', () => {
  it('divisors', () => {
    expect(positiveDivisors(12n)).toEqual([1n, 2n, 3n, 4n, 6n, 12n]);
    expect(positiveDivisors(-7n)).toEqual([1n, 7n]);
  });
  it('candidates ±p/q sorted', () => {
    expect(rationalRootCandidates(P(2, 0, -1))!.map(String)).toEqual(['-1', '-1/2', '1/2', '1']);
  });
  it('factors (2 − λ)(λ − 1)(λ − 11)', () => {
    const f = factorRational(P(-1, 14, -35, 22));
    expect(f.roots.map((r) => [r.value.toString(), r.multiplicity])).toEqual([
      ['1', 1],
      ['2', 1],
      ['11', 1],
    ]);
    expect(f.leading.toString()).toBe('-1');
    expect(f.residual.degree()).toBe(0);
    expect(factoredTex(f)).toBe('-(\\lambda - 1)(\\lambda - 2)(\\lambda - 11)');
    expect(f.trace).toHaveLength(3);
  });
  it('repeated roots with multiplicity (CP-AC-04)', () => {
    const f = factorRational(P(1, -3, 0, 4)); // (λ−2)²(λ+1)
    expect(f.roots.map((r) => [r.value.toString(), r.multiplicity])).toEqual([
      ['-1', 1],
      ['2', 2],
    ]);
    expect(factoredTex(f)).toBe('(\\lambda + 1)(\\lambda - 2)^{2}');
  });
  it('zero roots', () => {
    const f = factorRational(P(1, -3, 0, 0));
    expect(f.roots.map((r) => [r.value.toString(), r.multiplicity])).toEqual([
      ['0', 2],
      ['3', 1],
    ]);
    expect(factoredTex(f)).toBe('\\lambda^{2}(\\lambda - 3)');
  });
  it('fractional roots', () => {
    const f = factorRational(P(6, -5, 1)); // (2λ−1)(3λ−1)
    expect(f.roots.map((r) => r.value.toString())).toEqual(['1/3', '1/2']);
    expect(f.leading.toString()).toBe('6');
  });
  it('irreducible quadratic residual (CP-AC-05)', () => {
    const f = factorRational(P(1, 0, 0, 0, -1)); // (λ−1)(λ+1)(λ²+1)
    expect(f.roots.map((r) => r.value.toString())).toEqual(['-1', '1']);
    expect(f.residual.equals(P(1, 0, 1))).toBe(true);
    expect(f.residualQuadratic?.kind).toBe('complex');
    expect(factoredTex(f)).toBe('(\\lambda + 1)(\\lambda - 1)(\\lambda^{2} + 1)');
  });
  it('irreducible cubic (CP-AC-06) does not throw', () => {
    const f = factorRational(P(1, 0, 0, -2));
    expect(f.roots).toEqual([]);
    expect(f.residual.degree()).toBe(3);
    expect(f.residualQuadratic).toBeUndefined();
  });
  it('constants', () => {
    const f = factorRational(Polynomial.constant(frac(-3)));
    expect(factoredTex(f)).toBe('-3');
  });
});

describe('rational roots by isolation (fallback for huge coefficients)', () => {
  it('simplestBetween', async () => {
    const { simplestBetween } = await import('./polynomial');
    expect(simplestBetween(frac('1/3'), frac('1/2')).toString()).toBe('1/2');
    expect(simplestBetween(frac('3/10'), frac('4/10')).toString()).toBe('1/3');
    expect(simplestBetween(frac('-5/2'), frac('-2.2')).toString()).toBe('-5/2');
    expect(simplestBetween(frac('-2.4'), frac('-2.2')).toString()).toBe('-7/3');
    expect(simplestBetween(frac(-1), frac(1)).toString()).toBe('0');
  });
  it('agrees with candidate enumeration', async () => {
    const { rationalRootsByIsolation } = await import('./polynomial');
    const p = P(6, -5, 1).mul(P(1, 0, 1)).mul(P(1, 3)).mul(P(1, 3)); // roots 1/3, 1/2, −3 (double), ±i
    expect(rationalRootsByIsolation(p).map(String)).toEqual(['-3', '1/3', '1/2']);
    expect(rationalRootsByIsolation(P(1, 0, -2))).toEqual([]);
  });
  it('finds roots whose constant term is too hard to enumerate', () => {
    // (λ − 1000003/7)(λ + 999983)(λ² + 1): constant term has two large prime factors.
    const p = Polynomial.of([frac('-1000003/7'), 1]).mul(P(1, 999983)).mul(P(1, 0, 1));
    expect(rationalRootCandidates(p)).toBeNull();
    const f = factorRational(p);
    expect(f.candidates).toBeNull();
    expect(f.roots.map((r) => r.value.toString())).toEqual(['-999983', '1000003/7']);
    expect(f.residual.equals(P(1, 0, 1))).toBe(true);
  });
});

describe('constant-first formatting', () => {
  it('formats A − λI cells as "2 − λ"', () => {
    const p = Polynomial.of([2, -1]);
    expect(p.toDisplay('λ', { ascending: true })).toBe('2 − λ');
    expect(p.toTex('\\lambda', { ascending: true })).toBe('2 - \\lambda');
    expect(p.toSpeech('lambda', { ascending: true })).toBe('2 minus lambda');
    expect(Polynomial.of([0, -1]).toDisplay('λ', { ascending: true })).toBe('−λ');
    expect(P(1, -3, 2).toDisplay()).toBe('λ² − 3λ + 2');
  });
});
