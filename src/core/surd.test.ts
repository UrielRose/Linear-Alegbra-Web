import { describe, expect, it } from 'vitest';
import { extractSquare, isqrt, plusMinusTex, quadraticRootsTex, solveQuadratic, Surd } from './surd';
import { frac } from './rational';

describe('isqrt / extractSquare', () => {
  it('integer square roots', () => {
    expect(isqrt(0n)).toBe(0n);
    expect(isqrt(15n)).toBe(3n);
    expect(isqrt(16n)).toBe(4n);
    expect(isqrt(10n ** 40n)).toBe(10n ** 20n);
  });
  it('pulls out square factors', () => {
    expect(extractSquare(8n)).toEqual({ outside: 2n, inside: 2n });
    expect(extractSquare(72n)).toEqual({ outside: 6n, inside: 2n });
    expect(extractSquare(49n)).toEqual({ outside: 7n, inside: 1n });
    expect(extractSquare(30n)).toEqual({ outside: 1n, inside: 30n });
  });
});

describe('Surd', () => {
  it('simplifies √8 to 2√2 (PRD GS-AC-06)', () => {
    const s = Surd.sqrt(8);
    expect(s.toDisplay()).toBe('2√2');
    expect(s.toTex()).toBe('2\\sqrt{2}');
    expect(s.square().toString()).toBe('8');
  });
  it('rationalises denominators', () => {
    expect(Surd.sqrt(frac('1/6')).toTex()).toBe('\\frac{\\sqrt{6}}{6}');
    expect(Surd.sqrt(frac('3/4')).toTex()).toBe('\\frac{\\sqrt{3}}{2}');
    expect(Surd.sqrt(frac('8/9')).toDisplay()).toBe('2√2/3');
  });
  it('rational square roots collapse', () => {
    expect(Surd.sqrt(frac('9/4')).isRational()).toBe(true);
    expect(Surd.sqrt(frac('9/4')).toTex()).toBe('\\frac{3}{2}');
    expect(Surd.sqrt(0).isZero()).toBe(true);
  });
  it('multiplies, divides and inverts exactly', () => {
    const a = Surd.sqrt(2);
    const b = Surd.sqrt(6);
    expect(a.mul(b).toDisplay()).toBe('2√3');
    expect(Surd.sqrt(6).inv().toTex()).toBe('\\frac{\\sqrt{6}}{6}');
    expect(b.div(a).toDisplay()).toBe('√3');
    expect(Surd.of(-3, 2).toDisplay()).toBe('−3√2');
  });
  it('reciprocal form 1/√6', () => {
    expect(Surd.sqrt(frac('1/6')).toTexReciprocal()).toBe('\\frac{1}{\\sqrt{6}}');
  });
  it('speech', () => {
    expect(Surd.sqrt(8).toSpeech()).toBe('2 square root of 2');
  });
  it('rejects negative radicands', () => {
    expect(() => Surd.sqrt(-1)).toThrow();
  });
});

describe('solveQuadratic', () => {
  it('golden ratio (PRD CP reference)', () => {
    const r = solveQuadratic(1, -1, -1);
    expect(r.kind).toBe('real');
    expect(quadraticRootsTex(r)).toBe('\\lambda = \\frac{1 \\pm \\sqrt{5}}{2}');
  });
  it('±i for λ² + 1', () => {
    const r = solveQuadratic(1, 0, 1);
    expect(r.kind).toBe('complex');
    expect(quadraticRootsTex(r)).toBe('\\lambda = \\pm i');
  });
  it('1 ± √2', () => {
    expect(quadraticRootsTex(solveQuadratic(1, -2, -1))).toBe('\\lambda = 1 \\pm \\sqrt{2}');
  });
  it('complex with surd: 1 ± √2 i', () => {
    const r = solveQuadratic(1, -2, 3);
    expect(r.kind === 'complex' && plusMinusTex(r.p, r.q, true)).toBe('1 \\pm \\sqrt{2}\\,i');
  });
  it('rational roots sorted, and double root', () => {
    const r = solveQuadratic(1, -4, 3);
    expect(r.kind === 'rational' && r.roots.map(String)).toEqual(['1', '3']);
    const d = solveQuadratic(1, -4, 4);
    expect(d.kind === 'rational' && d.roots.map(String)).toEqual(['2', '2']);
  });
  it('non-monic: 2x² − 1 → ±√2/2', () => {
    const r = solveQuadratic(2, 0, -1);
    expect(r.kind === 'real' && plusMinusTex(r.p, r.q, false)).toBe('\\frac{\\pm \\sqrt{2}}{2}');
  });
});

describe('extractSquare performance on huge radicands', () => {
  it('stays fast for ~70-digit numbers (perfect square and not)', () => {
    const big = 10n ** 35n + 12345n;
    const t = performance.now();
    expect(extractSquare(big * big * 2n)).toEqual({ outside: big, inside: 2n });
    expect(extractSquare(36n * (10n ** 69n + 7n)).outside % 6n).toBe(0n);
    expect(performance.now() - t).toBeLessThan(100);
  });
});
