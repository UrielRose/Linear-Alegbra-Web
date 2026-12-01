/**
 * Univariate polynomials over ℚ, immutable. coeffs[k] is the coefficient of x^k.
 * The zero polynomial has coeffs = [] and degree -1.
 */
import { Fraction, bigAbs, gcd, lcm, type FractionLike } from './rational';
import { solveQuadratic, type QuadraticRoots } from './surd';

export class Polynomial {
  readonly coeffs: readonly Fraction[];

  private constructor(coeffs: readonly Fraction[]) {
    this.coeffs = coeffs;
  }

  /** From ascending coefficients: `Polynomial.of([c0, c1, c2])` = c0 + c1 x + c2 x². */
  static of(ascending: readonly FractionLike[]): Polynomial {
    const c = ascending.map((x) => Fraction.from(x));
    while (c.length > 0 && c[c.length - 1]!.isZero()) c.pop();
    return new Polynomial(c);
  }
  /** From descending coefficients: `fromDescending([1, -3, 2])` = x² − 3x + 2. */
  static fromDescending(desc: readonly FractionLike[]): Polynomial {
    return Polynomial.of([...desc].reverse());
  }
  static constant(c: FractionLike): Polynomial {
    return Polynomial.of([c]);
  }
  /** The monomial c·x^k. */
  static monomial(c: FractionLike, k: number): Polynomial {
    const arr: FractionLike[] = Array.from({ length: k }, () => 0);
    arr.push(c);
    return Polynomial.of(arr);
  }
  /** x − r */
  static linear(r: FractionLike): Polynomial {
    return Polynomial.of([Fraction.from(r).neg(), 1]);
  }
  static readonly ZERO = new Polynomial([]);
  static readonly ONE = new Polynomial([Fraction.ONE]);
  /** The variable x itself. */
  static readonly X = new Polynomial([Fraction.ZERO, Fraction.ONE]);

  degree(): number {
    return this.coeffs.length - 1;
  }
  isZero(): boolean {
    return this.coeffs.length === 0;
  }
  isConstant(): boolean {
    return this.coeffs.length <= 1;
  }
  /** Coefficient of x^k (zero beyond the degree). */
  coeff(k: number): Fraction {
    return this.coeffs[k] ?? Fraction.ZERO;
  }
  leading(): Fraction {
    return this.coeffs[this.coeffs.length - 1] ?? Fraction.ZERO;
  }
  equals(o: Polynomial): boolean {
    return this.coeffs.length === o.coeffs.length && this.coeffs.every((c, i) => c.equals(o.coeffs[i]!));
  }

  add(o: Polynomial | FractionLike): Polynomial {
    const p = toPoly(o);
    const n = Math.max(this.coeffs.length, p.coeffs.length);
    return Polynomial.of(Array.from({ length: n }, (_, i) => this.coeff(i).add(p.coeff(i))));
  }
  sub(o: Polynomial | FractionLike): Polynomial {
    return this.add(toPoly(o).neg());
  }
  neg(): Polynomial {
    return new Polynomial(this.coeffs.map((c) => c.neg()));
  }
  scale(k: FractionLike): Polynomial {
    const f = Fraction.from(k);
    return Polynomial.of(this.coeffs.map((c) => c.mul(f)));
  }
  mul(o: Polynomial | FractionLike): Polynomial {
    const p = toPoly(o);
    if (this.isZero() || p.isZero()) return Polynomial.ZERO;
    const out: Fraction[] = Array.from({ length: this.coeffs.length + p.coeffs.length - 1 }, () => Fraction.ZERO);
    this.coeffs.forEach((a, i) => p.coeffs.forEach((b, j) => (out[i + j] = out[i + j]!.add(a.mul(b)))));
    return Polynomial.of(out);
  }
  pow(e: number): Polynomial {
    let r = Polynomial.ONE;
    for (let i = 0; i < e; i++) r = r.mul(this);
    return r;
  }
  /** Horner evaluation at a rational point. */
  eval(x: FractionLike): Fraction {
    const v = Fraction.from(x);
    let acc = Fraction.ZERO;
    for (let i = this.coeffs.length - 1; i >= 0; i--) acc = acc.mul(v).add(this.coeffs[i]!);
    return acc;
  }
  derivative(): Polynomial {
    return Polynomial.of(this.coeffs.slice(1).map((c, i) => c.mul(i + 1)));
  }
  /** Monic version (leading coefficient 1). Zero stays zero. */
  monic(): Polynomial {
    return this.isZero() ? this : this.scale(this.leading().inv());
  }

  /** Polynomial long division: this = q·d + r, deg r < deg d. */
  divmod(d: Polynomial): { quotient: Polynomial; remainder: Polynomial } {
    if (d.isZero()) throw new RangeError('Division by the zero polynomial');
    let r = this.add(Polynomial.ZERO);
    const q: Fraction[] = Array.from({ length: Math.max(0, this.degree() - d.degree() + 1) }, () => Fraction.ZERO);
    while (!r.isZero() && r.degree() >= d.degree()) {
      const k = r.degree() - d.degree();
      const c = r.leading().div(d.leading());
      q[k] = c;
      r = r.sub(d.mul(Polynomial.monomial(c, k)));
    }
    return { quotient: Polynomial.of(q), remainder: r };
  }

  /**
   * Synthetic division by (x − r). Returns the quotient, remainder and the working
   * table rows (descending order) used to display the classic synthetic-division layout:
   *   top    = coefficients of this (descending)
   *   middle = r · (previous bottom entry)  (first entry blank → null)
   *   bottom = running sums; last entry is the remainder.
   */
  syntheticDivide(root: FractionLike): SyntheticDivision {
    const r = Fraction.from(root);
    const top = [...this.coeffs].reverse();
    const middle: (Fraction | null)[] = [];
    const bottom: Fraction[] = [];
    top.forEach((c, i) => {
      const m = i === 0 ? null : r.mul(bottom[i - 1]!);
      middle.push(m);
      bottom.push(m ? c.add(m) : c);
    });
    const remainder = bottom[bottom.length - 1] ?? Fraction.ZERO;
    const quotient = Polynomial.fromDescending(bottom.slice(0, -1));
    return { root: r, top, middle, bottom, quotient, remainder };
  }

  /** Monic gcd (Euclid). gcd(0, 0) = 0. */
  static gcd(a: Polynomial, b: Polynomial): Polynomial {
    let x = a;
    let y = b;
    while (!y.isZero()) {
      const { remainder } = x.divmod(y);
      x = y;
      y = remainder;
    }
    return x.monic();
  }
  /** True when the polynomial has no repeated factors (over ℂ). */
  isSquareFree(): boolean {
    if (this.degree() <= 1) return true;
    return Polynomial.gcd(this, this.derivative()).degree() === 0;
  }

  /**
   * Scale by a positive rational so all coefficients are integers with gcd 1.
   * Roots are unchanged. Returns the integer coefficients (ascending) and the factor.
   */
  toPrimitiveInteger(): { coeffs: bigint[]; factor: Fraction } {
    if (this.isZero()) return { coeffs: [], factor: Fraction.ONE };
    const L = this.coeffs.reduce((acc, c) => lcm(acc, c.den), 1n);
    const ints = this.coeffs.map((c) => c.num * (L / c.den));
    const g = ints.reduce((acc, x) => gcd(acc, x), 0n);
    return { coeffs: ints.map((x) => x / g), factor: Fraction.of(L, g) };
  }

  // ---- formatting ------------------------------------------------------
  /** LaTeX in descending powers, e.g. `-\lambda^{3} + 4\lambda^{2} - \lambda - 6`. */
  toTex(variable = '\\lambda', options: FormatOptions = {}): string {
    return formatTerms(this, variable, (c) => c.toTex(), (k) => (k === 1 ? variable : `${variable}^{${k}}`), '-', options.ascending);
  }
  /** Plain display text with U+2212, e.g. "2 − λ", "λ² − 3λ + 2". */
  toDisplay(variable = 'λ', options: FormatOptions = {}): string {
    return formatTerms(this, variable, (c) => c.toString(), (k) => (k === 1 ? variable : `${variable}${superscript(k)}`), '−', options.ascending);
  }
  toString(variable = 'x'): string {
    return formatTerms(this, variable, (c) => c.toString(), (k) => (k === 1 ? variable : `${variable}^${k}`), '-');
  }
  /** Words for screen-reader narration: "minus lambda cubed plus 4 lambda squared minus 6". */
  toSpeech(variable = 'lambda', options: FormatOptions = {}): string {
    if (this.isZero()) return '0';
    const parts: string[] = [];
    for (const k of degreeOrder(this.degree(), options.ascending)) {
      const c = this.coeff(k);
      if (c.isZero()) continue;
      const neg = c.isNegative();
      const a = c.abs();
      const pw = k === 0 ? '' : k === 1 ? variable : k === 2 ? `${variable} squared` : k === 3 ? `${variable} cubed` : `${variable} to the ${k}`;
      const coefWords = k > 0 && a.isOne() ? '' : a.toSpeech();
      const term = [coefWords, pw].filter(Boolean).join(' ');
      if (parts.length === 0) parts.push(neg ? `minus ${term}` : term);
      else parts.push(`${neg ? 'minus' : 'plus'} ${term}`);
    }
    return parts.join(' ');
  }
}

/** Term order for formatting: descending powers (default) or constant first ("2 − λ"). */
export interface FormatOptions {
  ascending?: boolean;
}

function degreeOrder(deg: number, ascending = false): number[] {
  const ks = Array.from({ length: deg + 1 }, (_, i) => deg - i);
  return ascending ? ks.reverse() : ks;
}

export interface SyntheticDivision {
  root: Fraction;
  top: Fraction[];
  middle: (Fraction | null)[];
  bottom: Fraction[];
  quotient: Polynomial;
  remainder: Fraction;
}

function toPoly(o: Polynomial | FractionLike): Polynomial {
  return o instanceof Polynomial ? o : Polynomial.constant(o);
}

const SUP = ['⁰', '¹', '²', '³', '⁴', '⁵', '⁶', '⁷', '⁸', '⁹'];
export function superscript(k: number): string {
  return String(k)
    .split('')
    .map((d) => SUP[Number(d)] ?? d)
    .join('');
}

function formatTerms(
  p: Polynomial,
  _variable: string,
  coefStr: (c: Fraction) => string,
  power: (k: number) => string,
  minus: string,
  ascending = false,
): string {
  if (p.isZero()) return '0';
  let out = '';
  for (const k of degreeOrder(p.degree(), ascending)) {
    const c = p.coeff(k);
    if (c.isZero()) continue;
    const neg = c.isNegative();
    const a = c.abs();
    let body: string;
    if (k === 0) body = coefStr(a);
    else if (a.isOne()) body = power(k);
    else body = `${coefStr(a)}${power(k)}`;
    if (out === '') out = neg ? `${minus}${body}` : body;
    else out += neg ? ` ${minus} ${body}` : ` + ${body}`;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Factoring over ℚ
// ---------------------------------------------------------------------------

/** Cap on the number of divisors enumerated for a single integer (safety valve). */
const MAX_DIVISORS = 20_000;
const DIVISOR_TRIAL_LIMIT = 100_000n;

/** Positive divisors of |n| (n ≠ 0), ascending. Returns null if |n| is too hard to factor. */
export function positiveDivisors(n: bigint): bigint[] | null {
  let m = bigAbs(n);
  if (m === 0n) throw new RangeError('divisors of 0');
  const primes: [bigint, number][] = [];
  for (let p = 2n; p * p <= m; p += p === 2n ? 1n : 2n) {
    if (p > DIVISOR_TRIAL_LIMIT) return null;
    let e = 0;
    while (m % p === 0n) {
      m /= p;
      e++;
    }
    if (e) primes.push([p, e]);
  }
  if (m > 1n) primes.push([m, 1]);
  let divs: bigint[] = [1n];
  for (const [p, e] of primes) {
    const next: bigint[] = [];
    for (const d of divs) {
      let pk = 1n;
      for (let i = 0; i <= e; i++) {
        next.push(d * pk);
        pk *= p;
      }
    }
    divs = next;
    if (divs.length > MAX_DIVISORS) return null;
  }
  return divs.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

/**
 * Rational-root-theorem candidates ±p/q (p | a₀, q | aₙ) for a polynomial with non-zero
 * constant term, deduplicated and sorted ascending. Returns null when too many to list.
 */
export function rationalRootCandidates(poly: Polynomial): Fraction[] | null {
  const { coeffs } = poly.toPrimitiveInteger();
  const a0 = coeffs[0] ?? 0n;
  const an = coeffs[coeffs.length - 1] ?? 0n;
  if (a0 === 0n) throw new RangeError('Factor out x first (constant term is 0)');
  const ps = positiveDivisors(a0);
  const qs = positiveDivisors(an);
  if (!ps || !qs) return null;
  const seen = new Map<string, Fraction>();
  for (const p of ps)
    for (const q of qs)
      for (const s of [1n, -1n]) {
        const f = Fraction.of(s * p, q);
        seen.set(f.toString(), f);
      }
  if (seen.size > MAX_DIVISORS) return null;
  return [...seen.values()].sort((a, b) => a.compare(b));
}

export interface RationalRoot {
  value: Fraction;
  multiplicity: number;
}

/** A trace of the rational-root search, for building factoring steps. */
export interface RootSearchStep {
  /** The polynomial being divided at this point. */
  poly: Polynomial;
  root: Fraction;
  division: SyntheticDivision;
}

export interface Factorization {
  /** The input polynomial. */
  poly: Polynomial;
  /** Leading coefficient c such that poly = c · ∏(x − rᵢ)^mᵢ · ∏ residual factors (monic). */
  leading: Fraction;
  /** Rational roots, ascending, with multiplicities. */
  roots: RationalRoot[];
  /**
   * Monic remaining factor with no rational roots (degree 0 when fully split).
   * Not further factored over ℚ (degree ≥ 4 residuals could still split into quadratics;
   * out of scope per PRD §8).
   */
  residual: Polynomial;
  /** Exact roots of the residual when it is a quadratic. */
  residualQuadratic?: QuadraticRoots;
  /** Candidates tested (null when the candidate list was too large). */
  candidates: Fraction[] | null;
  /** One entry per root divided out (in the order found), for step generation. */
  trace: RootSearchStep[];
}

/**
 * Factor over ℚ as far as rational roots allow: divide out every rational root
 * (with multiplicity) by synthetic division; report the monic residual and, when it is
 * quadratic, its exact roots. Deterministic: candidates are tried in ascending order.
 */
export function factorRational(poly: Polynomial): Factorization {
  if (poly.isZero()) throw new RangeError('Cannot factor the zero polynomial');
  const leading = poly.leading();
  let current = poly.monic();
  const found = new Map<string, RationalRoot>();
  const trace: RootSearchStep[] = [];
  const record = (r: Fraction): void => {
    const division = current.syntheticDivide(r);
    trace.push({ poly: current, root: r, division });
    current = division.quotient;
    const key = r.toString();
    const prev = found.get(key);
    if (prev) prev.multiplicity++;
    else found.set(key, { value: r, multiplicity: 1 });
  };
  // Zero roots first.
  while (current.degree() > 0 && current.coeff(0).isZero()) record(Fraction.ZERO);
  let candidates: Fraction[] | null = [];
  if (current.degree() > 0) {
    candidates = rationalRootCandidates(current);
    // Too many candidates (or an integer too hard to factor): find the rational roots
    // exactly by Sturm isolation instead, so they are never misreported as non-rational.
    for (const c of candidates ?? rationalRootsByIsolation(current)) {
      while (current.degree() > 0 && current.eval(c).isZero()) record(c);
    }
  }
  const roots = [...found.values()].sort((a, b) => a.value.compare(b.value));
  const result: Factorization = { poly, leading, roots, residual: current, candidates, trace };
  if (current.degree() === 2) {
    result.residualQuadratic = solveQuadratic(current.coeff(2), current.coeff(1), current.coeff(0));
  }
  return result;
}

/**
 * LaTeX of the factored form, e.g. `-(\lambda - 1)(\lambda - 3)^{2}(\lambda^{2} + 1)`.
 */
export function factoredTex(f: Factorization, variable = '\\lambda'): string {
  const factors: string[] = f.roots.map(({ value, multiplicity }) => {
    const base = value.isZero()
      ? variable
      : `(${variable} ${value.isNegative() ? '+' : '-'} ${value.abs().toTex()})`;
    return multiplicity > 1 ? `${base}^{${multiplicity}}` : base;
  });
  if (f.residual.degree() > 0) factors.push(`(${f.residual.toTex(variable)})`);
  let lead = '';
  if (f.leading.equals(-1)) lead = '-';
  else if (!f.leading.isOne()) lead = f.leading.toTex();
  if (factors.length === 0) return f.leading.toTex();
  return lead + factors.join('');
}

// ---------------------------------------------------------------------------
// Rational roots without enumerating candidates (fallback for huge coefficients)
// ---------------------------------------------------------------------------

/** Simplest fraction (smallest denominator) in the closed interval [l, h]. */
export function simplestBetween(l: Fraction, h: Fraction): Fraction {
  if (l.gt(h)) return simplestBetween(h, l);
  if (l.sign() <= 0 && h.sign() >= 0) return Fraction.ZERO;
  if (h.isNegative()) return simplestBetween(h.neg(), l.neg()).neg();
  const fl = Fraction.of(l.num / l.den); // floor, l > 0
  if (l.isInteger()) return l;
  if (fl.add(1).compare(h) <= 0) return fl.add(1);
  return fl.add(simplestBetween(h.sub(fl).inv(), l.sub(fl).inv()).inv());
}

function sturmSequence(p: Polynomial): Polynomial[] {
  const seq = [p, p.derivative()];
  while (!seq[seq.length - 1]!.isZero() && seq[seq.length - 1]!.degree() > 0) {
    const r = seq[seq.length - 2]!.divmod(seq[seq.length - 1]!).remainder.neg();
    if (r.isZero()) break;
    seq.push(r);
  }
  return seq;
}

function signVariations(seq: Polynomial[], x: Fraction): number {
  let count = 0;
  let prev = 0;
  for (const q of seq) {
    const s = q.eval(x).sign();
    if (s === 0) continue;
    if (prev !== 0 && s !== prev) count++;
    prev = s;
  }
  return count;
}

/**
 * All rational roots of p (ascending, without multiplicity), found exactly:
 * isolate each real root of the square-free part with a Sturm sequence, shrink its
 * interval below 1/D² (D = leading coefficient of the primitive square-free part, which
 * every rational root's denominator divides), then test the simplest fraction inside.
 */
export function rationalRootsByIsolation(p: Polynomial): Fraction[] {
  if (p.degree() < 1) return [];
  const g = Polynomial.gcd(p, p.derivative());
  const sf = g.degree() > 0 ? p.divmod(g).quotient : p;
  const { coeffs } = sf.toPrimitiveInteger();
  const D = bigAbs(coeffs[coeffs.length - 1]!);
  const maxWidth = Fraction.of(1n, 2n * D * D);
  const lead = sf.leading().abs();
  const bound = sf.coeffs.reduce((m, c) => (c.abs().div(lead).gt(m) ? c.abs().div(lead) : m), Fraction.ZERO).add(1);
  const seq = sturmSequence(sf);
  const count = (a: Fraction, b: Fraction): number => signVariations(seq, a) - signVariations(seq, b);
  const roots: Fraction[] = [];
  const stack: [Fraction, Fraction][] = [[bound.neg(), bound]];
  while (stack.length > 0) {
    let [a, b] = stack.pop()!;
    const n = count(a, b);
    if (n === 0) continue;
    if (n > 1) {
      const m = a.add(b).div(2);
      stack.push([a, m], [m, b]);
      continue;
    }
    // Exactly one root in (a, b]: shrink, then test the simplest fraction.
    while (b.sub(a).gt(maxWidth)) {
      if (sf.eval(b).isZero()) break;
      const m = a.add(b).div(2);
      if (count(a, m) === 1) b = m;
      else a = m;
    }
    if (sf.eval(b).isZero()) roots.push(b);
    else {
      const c = simplestBetween(a, b);
      if (c.gt(a) && sf.eval(c).isZero()) roots.push(c);
    }
  }
  return roots.sort((x, y) => x.compare(y));
}
