/**
 * Exact rational arithmetic on BigInt.
 *
 * Invariants (enforced by the constructor helper `Fraction.of`):
 *   - gcd(|num|, den) === 1
 *   - den > 0
 *   - zero is always 0/1
 *
 * Fractions are immutable value objects. Never convert to `number` for math.
 */

export type FractionLike = Fraction | bigint | number | string;

export function bigAbs(a: bigint): bigint {
  return a < 0n ? -a : a;
}

export function gcd(a: bigint, b: bigint): bigint {
  a = bigAbs(a);
  b = bigAbs(b);
  while (b !== 0n) {
    const t = a % b;
    a = b;
    b = t;
  }
  return a;
}

export function lcm(a: bigint, b: bigint): bigint {
  if (a === 0n || b === 0n) return 0n;
  return bigAbs((a / gcd(a, b)) * b);
}

export class Fraction {
  readonly num: bigint;
  readonly den: bigint;

  /** Prefer `Fraction.of` / `frac`; this constructor assumes already-normalized input. */
  private constructor(num: bigint, den: bigint) {
    this.num = num;
    this.den = den;
  }

  static readonly ZERO = new Fraction(0n, 1n);
  static readonly ONE = new Fraction(1n, 1n);
  static readonly MINUS_ONE = new Fraction(-1n, 1n);

  /** Build a reduced fraction num/den. Throws on den = 0. */
  static of(num: bigint | number, den: bigint | number = 1n): Fraction {
    let n = toBigIntStrict(num);
    let d = toBigIntStrict(den);
    if (d === 0n) throw new RangeError('Fraction denominator must be non-zero');
    if (d < 0n) {
      n = -n;
      d = -d;
    }
    if (n === 0n) return Fraction.ZERO;
    const g = gcd(n, d);
    return new Fraction(n / g, d / g);
  }

  /** Coerce a FractionLike. Numbers must be safe integers; strings go through `parse`. */
  static from(x: FractionLike): Fraction {
    if (x instanceof Fraction) return x;
    if (typeof x === 'string') {
      const r = Fraction.parse(x);
      if (!r.ok) throw new SyntaxError(r.error);
      return r.value;
    }
    return Fraction.of(x);
  }

  /**
   * Parse "3", "-2", "2.5", ".5", "3.", "-0.25", "3/4", "-6/8", "3/-4", "−1/3" (unicode minus).
   * Whitespace around the value and around "/" is ignored. Exponents, expressions and
   * variables are rejected. Pure syntax: input-size limits are applied by `parseEntry`.
   */
  static parse(text: string): ParseResult {
    const s = text.trim().replace(/[−‒–﹣－]/g, '-');
    if (s === '') return { ok: false, error: 'Empty entry' };
    const fracMatch = /^([+-]?\d+)\s*\/\s*([+-]?\d+)$/.exec(s);
    if (fracMatch) {
      const den = BigInt(fracMatch[2]!);
      if (den === 0n) return { ok: false, error: 'Division by zero' };
      return { ok: true, value: Fraction.of(BigInt(fracMatch[1]!), den) };
    }
    const decMatch = /^([+-]?)(\d*)(?:\.(\d*))?$/.exec(s);
    if (decMatch) {
      const [, sign, intPart = '', fracPart] = decMatch;
      if (intPart === '' && (fracPart === undefined || fracPart === '')) {
        return { ok: false, error: 'Not a number' };
      }
      const digits = fracPart ?? '';
      const n = BigInt((intPart || '0') + digits);
      const d = 10n ** BigInt(digits.length);
      return { ok: true, value: Fraction.of(sign === '-' ? -n : n, d) };
    }
    return { ok: false, error: 'Not a number' };
  }

  // ---- predicates -------------------------------------------------------
  isZero(): boolean {
    return this.num === 0n;
  }
  isOne(): boolean {
    return this.num === 1n && this.den === 1n;
  }
  isInteger(): boolean {
    return this.den === 1n;
  }
  isNegative(): boolean {
    return this.num < 0n;
  }
  /** -1, 0 or 1. */
  sign(): -1 | 0 | 1 {
    return this.num === 0n ? 0 : this.num < 0n ? -1 : 1;
  }
  equals(other: FractionLike): boolean {
    const o = Fraction.from(other);
    return this.num === o.num && this.den === o.den;
  }
  /** -1 if this < other, 0 if equal, 1 if greater. */
  compare(other: FractionLike): -1 | 0 | 1 {
    const o = Fraction.from(other);
    const l = this.num * o.den;
    const r = o.num * this.den;
    return l === r ? 0 : l < r ? -1 : 1;
  }
  lt(o: FractionLike): boolean {
    return this.compare(o) < 0;
  }
  gt(o: FractionLike): boolean {
    return this.compare(o) > 0;
  }

  // ---- arithmetic -------------------------------------------------------
  add(other: FractionLike): Fraction {
    const o = Fraction.from(other);
    return Fraction.of(this.num * o.den + o.num * this.den, this.den * o.den);
  }
  sub(other: FractionLike): Fraction {
    const o = Fraction.from(other);
    return Fraction.of(this.num * o.den - o.num * this.den, this.den * o.den);
  }
  mul(other: FractionLike): Fraction {
    const o = Fraction.from(other);
    return Fraction.of(this.num * o.num, this.den * o.den);
  }
  div(other: FractionLike): Fraction {
    const o = Fraction.from(other);
    if (o.isZero()) throw new RangeError('Division by zero');
    return Fraction.of(this.num * o.den, this.den * o.num);
  }
  neg(): Fraction {
    return this.num === 0n ? this : new Fraction(-this.num, this.den);
  }
  abs(): Fraction {
    return this.num < 0n ? new Fraction(-this.num, this.den) : this;
  }
  inv(): Fraction {
    if (this.isZero()) throw new RangeError('Division by zero');
    return Fraction.of(this.den, this.num);
  }
  /** Integer power (negative exponents allowed for non-zero values). */
  pow(e: number): Fraction {
    if (!Number.isInteger(e)) throw new RangeError('Exponent must be an integer');
    if (e < 0) return this.inv().pow(-e);
    const k = BigInt(e);
    return Fraction.of(this.num ** k, this.den ** k);
  }

  // ---- formatting -------------------------------------------------------
  /** ASCII form: "3/4", "-2", "0". Stable; used for URLs, keys and snapshots. */
  toString(): string {
    return this.den === 1n ? this.num.toString() : `${this.num}/${this.den}`;
  }
  /** Display form for matrix cells: uses the real minus sign U+2212. "−3/4". */
  toDisplay(): string {
    const s = this.abs().toString();
    return this.num < 0n ? `−${s}` : s;
  }
  /** LaTeX form. `\frac{3}{4}`, `-\frac{3}{4}`; `style: 'tfrac'` for inline-size fractions. */
  toTex(style: 'frac' | 'tfrac' | 'dfrac' | 'slash' = 'frac'): string {
    if (this.den === 1n) return this.num.toString();
    const sign = this.num < 0n ? '-' : '';
    const n = bigAbs(this.num).toString();
    if (style === 'slash') return `${sign}${n}/${this.den}`;
    return `${sign}\\${style}{${n}}{${this.den}}`;
  }
  /** Plain words for screen-reader narration: "minus 3 over 4". */
  toSpeech(): string {
    const s = this.den === 1n ? bigAbs(this.num).toString() : `${bigAbs(this.num)} over ${this.den}`;
    return this.num < 0n ? `minus ${s}` : s;
  }
  /** JSON-friendly representation (string form). */
  toJSON(): string {
    return this.toString();
  }
}

export type ParseResult = { ok: true; value: Fraction } | { ok: false; error: string };

/** Shorthand constructor: frac(3, 4), frac('3/4'), frac(-2). */
export function frac(a: FractionLike, b?: bigint | number): Fraction {
  if (b === undefined) return Fraction.from(a);
  const fa = Fraction.from(a);
  return fa.div(Fraction.of(b));
}

function toBigIntStrict(x: bigint | number): bigint {
  if (typeof x === 'bigint') return x;
  if (!Number.isSafeInteger(x)) throw new RangeError(`Not a safe integer: ${x}`);
  return BigInt(x);
}

// ---------------------------------------------------------------------------
// User-entry parsing with product limits (PRD §4 / DESIGN §5.4)
// ---------------------------------------------------------------------------

export interface EntryLimits {
  /** Max digits of the reduced numerator and of the reduced denominator. */
  maxDigits: number;
}

/** PRD §4: at most 6 digits in each numerator and denominator. */
export const DEFAULT_ENTRY_LIMITS: EntryLimits = { maxDigits: 6 };

export const ENTRY_HINT = 'Enter an integer, a fraction like 3/4, or a decimal like 2.5.';

/**
 * Parse one matrix-cell entry and return a user-facing error message on failure.
 * Messages are short and suitable for inline display next to the grid.
 */
export function parseEntry(text: string, limits: EntryLimits = DEFAULT_ENTRY_LIMITS): ParseResult {
  if (text.trim() === '') return { ok: false, error: `This entry is empty. ${ENTRY_HINT}` };
  const r = Fraction.parse(text);
  if (!r.ok) {
    if (r.error === 'Division by zero') return { ok: false, error: 'A fraction cannot have denominator 0.' };
    return { ok: false, error: `“${text.trim()}” isn’t a number. ${ENTRY_HINT}` };
  }
  const max = 10n ** BigInt(limits.maxDigits);
  if (bigAbs(r.value.num) >= max || r.value.den >= max) {
    return { ok: false, error: `Use at most ${limits.maxDigits} digits in the numerator and denominator.` };
  }
  return r;
}
