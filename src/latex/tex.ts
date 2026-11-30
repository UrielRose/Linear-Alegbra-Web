/**
 * LaTeX string builders for KaTeX. Pure functions, no DOM. Rendering lives in ui/katex.ts.
 *
 * Role colouring inside formulas uses `\htmlClass{tex-<role>}{...}` (see roleTex); the
 * renderer enables KaTeX `trust` for `\htmlClass` only.
 */
import { Fraction } from '../core/rational';
import type { Matrix } from '../core/matrix';
import type { RowOp } from '../core/rref';
import type { Polynomial } from '../core/polynomial';
import type { Surd } from '../core/surd';
import type { Role } from '../steps/types';

export type TexValue = Fraction | Polynomial | Surd | string | number | bigint;

/** Convert any supported value to TeX. Strings are passed through as raw TeX. */
export function tex(v: TexValue): string {
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'bigint') return Fraction.of(v).toTex();
  return v.toTex();
}

/** Wrap negative values (or sums) in parentheses for use as a factor: 2·(−3). */
export function factorTex(v: TexValue): string {
  const t = tex(v);
  return needsParens(t) ? `\\left(${t}\\right)` : t;
}

function needsParens(t: string): boolean {
  const s = t.trim();
  if (s.startsWith('-')) return true;
  // A top-level + or - after the first character means a sum.
  let depth = 0;
  for (let i = 1; i < s.length; i++) {
    const ch = s[i];
    if (ch === '{' || ch === '(') depth++;
    else if (ch === '}' || ch === ')') depth--;
    else if (depth === 0 && (ch === '+' || ch === '-') && !s.slice(0, i).endsWith('\\pm')) return true;
  }
  return false;
}

export type MatrixEnv = 'bmatrix' | 'pmatrix' | 'vmatrix';

/** `\begin{bmatrix} 1 & \frac{1}{2} \\ 0 & -3 \end{bmatrix}` */
export function matrixTex(m: readonly (readonly TexValue[])[], env: MatrixEnv = 'bmatrix'): string {
  const body = m.map((r) => r.map(tex).join(' & ')).join(' \\\\ ');
  return `\\begin{${env}} ${body} \\end{${env}}`;
}

/** Column vector. */
export function vectorTex(v: readonly TexValue[], env: MatrixEnv = 'bmatrix'): string {
  return matrixTex(v.map((x) => [x]), env);
}

/** Augmented matrix [A | B] with a vertical bar after `splitCol` columns. */
export function augmentedTex(m: Matrix, splitCol: number): string {
  const n = m[0]?.length ?? 0;
  const spec = `${'c'.repeat(splitCol)}|${'c'.repeat(n - splitCol)}`;
  const body = m.map((r) => r.map((x) => x.toTex()).join(' & ')).join(' \\\\ ');
  return `\\left[\\begin{array}{${spec}} ${body} \\end{array}\\right]`;
}

/** Subscripted row name, 0-based in → 1-based out: R_{2}. */
export function rowName(i: number): string {
  return `R_{${i + 1}}`;
}

/** `R_{2} \leftarrow R_{2} - 3R_{1}`, `R_{1} \leftrightarrow R_{3}`, `R_{2} \leftarrow \frac{1}{2}R_{2}`. */
export function rowOpTex(op: RowOp): string {
  switch (op.kind) {
    case 'swap':
      return `${rowName(op.i)} \\leftrightarrow ${rowName(op.j)}`;
    case 'scale':
      return `${rowName(op.row)} \\leftarrow ${coefTex(op.factor)}${rowName(op.row)}`;
    case 'add': {
      const neg = op.factor.isNegative();
      const c = op.factor.abs();
      return `${rowName(op.target)} \\leftarrow ${rowName(op.target)} ${neg ? '-' : '+'} ${coefTex(c)}${rowName(op.source)}`;
    }
  }
}

/** Coefficient prefix: 1 → '', −1 → '-', 3 → '3', 1/2 → '\tfrac{1}{2}'. */
export function coefTex(c: Fraction): string {
  if (c.isOne()) return '';
  if (c.equals(-1)) return '-';
  return c.toTex('tfrac');
}

/** Plain-words row-op narration: "Replace row 2 with row 2 minus 3 times row 1." */
export function rowOpSpeech(op: RowOp): string {
  switch (op.kind) {
    case 'swap':
      return `Swap row ${op.i + 1} and row ${op.j + 1}.`;
    case 'scale':
      return `Multiply row ${op.row + 1} by ${op.factor.toSpeech()}.`;
    case 'add': {
      const neg = op.factor.isNegative();
      return `Replace row ${op.target + 1} with row ${op.target + 1} ${neg ? 'minus' : 'plus'} ${op.factor.abs().toSpeech()} times row ${op.source + 1}.`;
    }
  }
}

/** Colour a TeX fragment with a role class (rendered as `.tex-<role>`). */
export function roleTex(role: Role, body: string): string {
  return `\\htmlClass{tex-${role}}{${body}}`;
}

/** Sum of products written out: `2\cdot 3 + (-1)\cdot 4 + 0\cdot 5`. */
export function productSumTex(pairs: readonly (readonly [TexValue, TexValue])[]): string {
  if (pairs.length === 0) return '0';
  return pairs.map(([a, b]) => `${factorTex(a)}\\cdot ${factorTex(b)}`).join(' + ');
}

/** Join signed terms: ['3', '-2', '\\lambda'] → `3 - 2 + \lambda`. */
export function signedSumTex(terms: readonly string[]): string {
  if (terms.length === 0) return '0';
  return terms
    .map((t, i) => {
      const s = t.trim();
      if (i === 0) return s;
      return s.startsWith('-') ? `- ${s.slice(1).trim()}` : `+ ${s}`;
    })
    .join(' ');
}

/** Escape plain text for use inside `\text{...}`. */
export function escapeText(s: string): string {
  return s.replace(/[\\{}$&#^_%~]/g, (c) => `\\${c}`);
}
