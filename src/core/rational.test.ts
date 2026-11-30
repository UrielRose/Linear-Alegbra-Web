import { describe, expect, it } from 'vitest';
import { Fraction, frac, gcd, lcm, parseEntry } from './rational';

describe('gcd / lcm', () => {
  it('handles signs and zero', () => {
    expect(gcd(12n, -18n)).toBe(6n);
    expect(gcd(0n, 5n)).toBe(5n);
    expect(lcm(4n, 6n)).toBe(12n);
    expect(lcm(0n, 6n)).toBe(0n);
  });
});

describe('Fraction normalisation', () => {
  it('reduces and keeps the denominator positive', () => {
    const f = Fraction.of(6, -8);
    expect(f.num).toBe(-3n);
    expect(f.den).toBe(4n);
    expect(Fraction.of(0, -5).toString()).toBe('0');
    expect(Fraction.of(0, -5).den).toBe(1n);
  });
  it('rejects zero denominators and unsafe numbers', () => {
    expect(() => Fraction.of(1, 0)).toThrow(RangeError);
    expect(() => Fraction.of(0.5)).toThrow(RangeError);
  });
  it('handles big integers exactly', () => {
    const big = Fraction.of(10n ** 30n + 1n, 3n);
    expect(big.mul(3).toString()).toBe((10n ** 30n + 1n).toString());
  });
});

describe('Fraction.parse', () => {
  const ok: [string, string][] = [
    ['3', '3'],
    ['-2', '-2'],
    ['+7', '7'],
    ['2.5', '5/2'],
    ['.5', '1/2'],
    ['3.', '3'],
    ['-0.25', '-1/4'],
    ['3/4', '3/4'],
    ['-6/8', '-3/4'],
    ['3/-4', '-3/4'],
    ['−1/3', '-1/3'],
    [' 4 / 6 ', '2/3'],
    ['0.000', '0'],
  ];
  it.each(ok)('parses %s → %s', (input, expected) => {
    const r = Fraction.parse(input);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.toString()).toBe(expected);
  });
  it.each(['', '3//4', '1/0', 'abc', '1e3', '1+2', 'sqrt(2)', '.', '-', '1.2.3', '2x'])('rejects %j', (input) => {
    expect(Fraction.parse(input).ok).toBe(false);
  });
});

describe('parseEntry limits', () => {
  it('allows up to 6 digits', () => {
    expect(parseEntry('999999').ok).toBe(true);
    expect(parseEntry('1/999999').ok).toBe(true);
  });
  it('rejects 7 digits with a helpful message', () => {
    const r = parseEntry('1234567');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/6 digits/);
  });
  it('explains empty and malformed entries', () => {
    const e = parseEntry('  ');
    expect(e.ok).toBe(false);
    const m = parseEntry('3//4');
    expect(!m.ok && m.error).toMatch(/isn’t a number/);
    const z = parseEntry('1/0');
    expect(!z.ok && z.error).toMatch(/denominator 0/);
  });
});

describe('Fraction arithmetic', () => {
  const a = frac('1/2');
  const b = frac('-1/3');
  it('adds, subtracts, multiplies, divides', () => {
    expect(a.add(b).toString()).toBe('1/6');
    expect(a.sub(b).toString()).toBe('5/6');
    expect(a.mul(b).toString()).toBe('-1/6');
    expect(a.div(b).toString()).toBe('-3/2');
    expect(() => a.div(0)).toThrow(RangeError);
  });
  it('compares', () => {
    expect(a.compare(b)).toBe(1);
    expect(b.lt(a)).toBe(true);
    expect(frac('2/4').equals('1/2')).toBe(true);
    expect(b.sign()).toBe(-1);
  });
  it('powers and inverses', () => {
    expect(frac('2/3').pow(3).toString()).toBe('8/27');
    expect(frac('2/3').pow(-2).toString()).toBe('9/4');
    expect(frac(-4).inv().toString()).toBe('-1/4');
    expect(() => Fraction.ZERO.inv()).toThrow();
  });
  it('frac(a, b) divides', () => {
    expect(frac(3, 6).toString()).toBe('1/2');
  });
});

describe('Fraction formatting', () => {
  it('display uses U+2212', () => {
    expect(frac('-3/4').toDisplay()).toBe('−3/4');
    expect(frac(5).toDisplay()).toBe('5');
  });
  it('tex', () => {
    expect(frac('-3/4').toTex()).toBe('-\\frac{3}{4}');
    expect(frac('3/4').toTex('tfrac')).toBe('\\tfrac{3}{4}');
    expect(frac(-2).toTex()).toBe('-2');
  });
  it('speech', () => {
    expect(frac('-3/4').toSpeech()).toBe('minus 3 over 4');
    expect(frac(7).toSpeech()).toBe('7');
  });
  it('JSON round-trips through strings', () => {
    expect(JSON.stringify({ x: frac('2/6') })).toBe('{"x":"1/3"}');
  });
});
