/**
 * Exact surds: values of the form  coef · √rad  with coef ∈ ℚ and rad a square-free
 * positive integer (rad = 1 means the value is rational).
 *
 * Used for Gram–Schmidt norms (‖u‖ = √(u·u)) and for roots of irreducible quadratics.
 * No floating point anywhere.
 */
import { Fraction, bigAbs, lcm, type FractionLike } from './rational';

/** Integer square root: largest r with r² ≤ n (n ≥ 0). */
export function isqrt(n: bigint): bigint {
  if (n < 0n) throw new RangeError('isqrt of negative number');
  if (n < 2n) return n;
  // Newton iteration from a power-of-two upper bound.
  let x = 1n << BigInt(Math.ceil(n.toString(2).length / 2));
  for (;;) {
    const y = (x + n / x) >> 1n;
    if (y >= x) return x;
    x = y;
  }
}

export function isPerfectSquare(n: bigint): boolean {
  if (n < 0n) return false;
  const r = isqrt(n);
  return r * r === n;
}

/** Trial-division bound for square-factor extraction. Radicands met in practice are tiny. */
const TRIAL_LIMIT = 50_000n;
/** How often (in trial divisors) to check whether the remaining cofactor is a perfect square. */
const SQUARE_CHECK_EVERY = 1024;

/**
 * Split n > 0 into outside² · inside. `inside` is square-free whenever every repeated prime
 * factor of n is ≤ TRIAL_LIMIT (5·10⁴) or the cofactor left after trial division is a perfect
 * square — always the case for this app's input sizes. Otherwise the result is still exact,
 * just not fully simplified. Cost is bounded (≤ 25k BigInt divisions) even for 70-digit n.
 */
export function extractSquare(n: bigint): { outside: bigint; inside: bigint } {
  if (n <= 0n) throw new RangeError('extractSquare expects a positive integer');
  let outside = 1n;
  let inside = 1n;
  let m = n;
  if (isPerfectSquare(m)) return { outside: isqrt(m), inside: 1n };
  let tick = 0;
  for (let p = 2n; p * p <= m && p <= TRIAL_LIMIT; p += p === 2n ? 1n : 2n) {
    let e = 0;
    while (m % p === 0n) {
      m /= p;
      e++;
    }
    if (e > 0) {
      outside *= p ** BigInt(e >> 1);
      if (e & 1) inside *= p;
    }
    // Early exit: once the rest is a perfect square there is nothing left to extract.
    if (++tick % SQUARE_CHECK_EVERY === 0 && isPerfectSquare(m)) break;
  }
  if (m > 1n) {
    if (isPerfectSquare(m)) outside *= isqrt(m);
    else inside *= m;
  }
  return { outside, inside };
}

export class Surd {
  /** Rational coefficient. */
  readonly coef: Fraction;
  /** Square-free positive radicand; 1 means rational. */
  readonly rad: bigint;

  private constructor(coef: Fraction, rad: bigint) {
    this.coef = coef;
    this.rad = coef.isZero() ? 1n : rad;
  }

  /** coef · √rad, simplified (square factors pulled out). */
  static of(coef: FractionLike, rad: bigint | number = 1n): Surd {
    const c = Fraction.from(coef);
    const r = BigInt(rad);
    if (r < 0n) throw new RangeError('Surd radicand must be ≥ 0 (complex values: see QuadraticRoots)');
    if (r === 0n || c.isZero()) return new Surd(Fraction.ZERO, 1n);
    const { outside, inside } = extractSquare(r);
    return new Surd(c.mul(Fraction.of(outside)), inside);
  }

  static rational(q: FractionLike): Surd {
    return new Surd(Fraction.from(q), 1n);
  }

  /** Exact √q for q ≥ 0, with the denominator rationalised: √(p/d) = √(p·d) / d. */
  static sqrt(q: FractionLike): Surd {
    const f = Fraction.from(q);
    if (f.isNegative()) throw new RangeError('sqrt of a negative rational');
    return Surd.of(Fraction.of(1n, f.den), f.num * f.den);
  }

  isRational(): boolean {
    return this.rad === 1n;
  }
  isZero(): boolean {
    return this.coef.isZero();
  }
  equals(o: Surd): boolean {
    return this.rad === o.rad && this.coef.equals(o.coef);
  }
  /** The exact square (always rational). */
  square(): Fraction {
    return this.coef.mul(this.coef).mul(Fraction.of(this.rad));
  }
  neg(): Surd {
    return new Surd(this.coef.neg(), this.rad);
  }
  mul(o: Surd | FractionLike): Surd {
    if (!(o instanceof Surd)) return new Surd(this.coef.mul(Fraction.from(o)), this.rad);
    return Surd.of(this.coef.mul(o.coef), this.rad * o.rad);
  }
  /** 1 / (c√r) = √r / (c·r). */
  inv(): Surd {
    if (this.isZero()) throw new RangeError('Division by zero');
    return new Surd(this.coef.mul(Fraction.of(this.rad)).inv(), this.rad);
  }
  div(o: Surd | FractionLike): Surd {
    return this.mul(o instanceof Surd ? o.inv() : Fraction.from(o).inv());
  }
  /** Sum is only exact as a single surd when radicands match. */
  add(o: Surd): Surd {
    if (this.isZero()) return o;
    if (o.isZero()) return this;
    if (this.rad !== o.rad) throw new RangeError('Cannot add surds with different radicands');
    return new Surd(this.coef.add(o.coef), this.rad);
  }

  /** "2√2", "√6/6", "−3", "1/2·√3" — plain display text (U+2212 minus). */
  toDisplay(): string {
    if (this.rad === 1n) return this.coef.toDisplay();
    const neg = this.coef.isNegative();
    const c = this.coef.abs();
    const root = `√${this.rad}`;
    let body: string;
    if (c.isOne()) body = root;
    else if (c.num === 1n) body = `${root}/${c.den}`;
    else if (c.isInteger()) body = `${c.num}${root}`;
    else body = `${c.num}${root}/${c.den}`;
    return neg ? `−${body}` : body;
  }
  toString(): string {
    return this.toDisplay().replace(/−/g, '-');
  }

  /**
   * LaTeX: `2\sqrt{2}`, `\frac{\sqrt{6}}{6}`, `-\frac{3\sqrt{2}}{4}`.
   * The denominator is always rational (rationalised form).
   */
  toTex(): string {
    if (this.rad === 1n) return this.coef.toTex();
    const sign = this.coef.isNegative() ? '-' : '';
    const c = this.coef.abs();
    const n = c.num === 1n ? '' : c.num.toString();
    const top = `${n}\\sqrt{${this.rad}}`;
    return c.den === 1n ? `${sign}${top}` : `${sign}\\frac{${top}}{${c.den}}`;
  }
  /** Unrationalised reciprocal form, e.g. `\frac{1}{\sqrt{6}}` for √6/6 (readability option). */
  toTexReciprocal(): string {
    if (this.rad === 1n) return this.coef.toTex();
    const inv = this.inv(); // = coef' √rad
    // this = 1 / (coef'·√rad)
    const sign = inv.coef.isNegative() ? '-' : '';
    const c = inv.coef.abs();
    if (!c.isInteger() && c.num !== 1n) return this.toTex();
    const denom = c.isInteger() ? `${c.num === 1n ? '' : c.num}\\sqrt{${this.rad}}` : `\\sqrt{${this.rad}}`;
    const numer = c.isInteger() ? '1' : c.den.toString();
    return `${sign}\\frac{${numer}}{${denom}}`;
  }
  toSpeech(): string {
    if (this.rad === 1n) return this.coef.toSpeech();
    const neg = this.coef.isNegative();
    const c = this.coef.abs();
    const coefWords = c.isOne() ? '' : c.isInteger() ? `${c.num} ` : c.num === 1n ? '' : `${c.num} `;
    let s = `${coefWords}square root of ${this.rad}`;
    if (!c.isInteger()) s += ` over ${c.den}`;
    return neg ? `minus ${s}` : s;
  }
}

/**
 * Roots of a quadratic a·x² + b·x + c with rational coefficients, exactly:
 *   x = p ± q          (kind 'real',    q = s·√d, d > 1 square-free)
 *   x = p ± q·i        (kind 'complex', q = s·√d, d ≥ 1)
 *   x = p (double) or two rational roots   (kind 'rational')
 */
export type QuadraticRoots =
  | { kind: 'rational'; roots: [Fraction, Fraction] }
  | { kind: 'real'; p: Fraction; q: Surd }
  | { kind: 'complex'; p: Fraction; q: Surd };

export function solveQuadratic(a: FractionLike, b: FractionLike, c: FractionLike): QuadraticRoots {
  const A = Fraction.from(a);
  const B = Fraction.from(b);
  const C = Fraction.from(c);
  if (A.isZero()) throw new RangeError('Not a quadratic (a = 0)');
  const disc = B.mul(B).sub(A.mul(C).mul(4));
  const p = B.neg().div(A.mul(2));
  const twoA = A.mul(2).abs();
  if (disc.isZero()) return { kind: 'rational', roots: [p, p] };
  const root = Surd.sqrt(disc.abs()).div(twoA);
  if (!disc.isNegative()) {
    if (root.isRational()) {
      const r1 = p.sub(root.coef);
      const r2 = p.add(root.coef);
      return { kind: 'rational', roots: r1.lt(r2) ? [r1, r2] : [r2, r1] };
    }
    return { kind: 'real', p, q: root };
  }
  return { kind: 'complex', p, q: root };
}

/**
 * LaTeX for p ± q (real) or p ± q·i (complex), combined over a common denominator:
 *   (1 ± √5)/2  →  \frac{1 \pm \sqrt{5}}{2}
 *   ±i          →  \pm i
 *   1 ± √2      →  1 \pm \sqrt{2}
 */
export function quadraticRootsTex(r: QuadraticRoots, variable = '\\lambda'): string {
  if (r.kind === 'rational') {
    const [x, y] = r.roots;
    return x.equals(y) ? `${variable} = ${x.toTex()}` : `${variable} = ${x.toTex()},\\ ${y.toTex()}`;
  }
  return `${variable} = ${plusMinusTex(r.p, r.q, r.kind === 'complex')}`;
}

/** Just the value part of `quadraticRootsTex`, e.g. `\frac{1 \pm \sqrt{5}}{2}`. */
export function plusMinusTex(p: Fraction, q: Surd, imaginary: boolean): string {
  const d = lcm(p.den, q.coef.den);
  const pn = p.num * (d / p.den);
  const qn = bigAbs(q.coef.num) * (d / q.coef.den);
  const qRoot = q.rad === 1n ? '' : `\\sqrt{${q.rad}}`;
  let qPart = `${qn === 1n && qRoot ? '' : qn}${qRoot}`;
  if (imaginary) qPart = qPart === '1' ? 'i' : `${qPart}\\,i`;
  const numer = pn === 0n ? `\\pm ${qPart}` : `${pn} \\pm ${qPart}`;
  return d === 1n ? numer : `\\frac{${numer}}{${d}}`;
}
