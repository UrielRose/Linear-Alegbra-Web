/**
 * Diagonalization / Jordan form (PRD F4, ARCHITECTURE §9 WP-4).
 *
 * Pure: exact rationals in → `JordanResult` / `Step[]` out. No DOM, no floats.
 *
 * Math outline
 * - p(λ) = det(A − λI) from core; rational roots via `factorRational`. Any residual factor
 *   of degree > 0 means some eigenvalue is not rational → `non-rational` result (JF-AC-07).
 * - For each eigenvalue λ (ascending), N = A − λI:
 *     r_k = rank(Nᵏ) for k = 1, 2, … until r_k = n − a(λ) (the stable value)  (JF-AC-06)
 *     #blocks of size ≥ k = r_{k−1} − r_k (r₀ = n)
 *     g(λ) = n − r₁                                                          (JF-AC-05)
 * - Chains, PRD top-down rule (ARCHITECTURE D-5): for s from the largest block size down to
 *   1, start (#blocks ≥ s) − (#blocks ≥ s+1) new chains. Each new chain takes the first basis
 *   vector of ker Nˢ (in `nullSpace` order) that increases the rank of
 *   (basis of ker Nˢ⁻¹ ∪ level-s vectors already placed); then v_{i−1} = N vᵢ. Each chain is
 *   rescaled as a whole to primitive integer entries (JF-AC-09).
 * - Order: eigenvalues ascending, blocks by size descending, P columns v₁…v_s per chain (JF-AC-04).
 */
import { characteristicPolynomial } from '../../core/cofactor';
import * as M from '../../core/matrix';
import type { Matrix } from '../../core/matrix';
import { factoredTex, factorRational, superscript, type Factorization, type Polynomial } from '../../core/polynomial';
import { Fraction, gcd, lcm } from '../../core/rational';
import { inverse, nullSpace, rank } from '../../core/rref';
import { plusMinusTex } from '../../core/surd';
import { matrixTex, vectorTex } from '../../latex/tex';
import { matrixView, op, stepIds, vectorView } from '../../steps/build';
import { rowCellKey, rowReductionSteps } from '../../steps/rowop-steps';
import type { Annotation, ComputeResult, CustomBlock, MatrixView, Role, Step } from '../../steps/types';

// ---------------------------------------------------------------------------------------
// Public API (ARCHITECTURE §9 WP-4)
// ---------------------------------------------------------------------------------------

export interface EigenInfo {
  value: Fraction;
  algebraic: number;
  geometric: number;
  /** Basis of the eigenspace, primitive integer vectors (JF-AC-09). */
  eigenvectors: Fraction[][];
  /** r_k = rank((A − λI)^k), k = 1.. until stable (JF-AC-06). */
  rankSequence: number[];
  /** Jordan block sizes for this eigenvalue, descending. */
  blockSizes: number[];
}

export interface JordanBlock {
  eigenvalue: Fraction;
  size: number;
}

export type JordanResult =
  | {
      kind: 'ok';
      diagonalizable: boolean;
      eigen: EigenInfo[];
      blocks: JordanBlock[];
      /** One chain per block (block order), each [v₁ (eigenvector), v₂, …, v_s]. */
      chains: Fraction[][][];
      P: Fraction[][];
      J: Fraction[][];
      Pinv: Fraction[][];
    }
  | { kind: 'non-rational'; poly: Polynomial; factorization: Factorization; distinct: boolean };

/** Largest supported size (PRD §4, JF-AC-08). */
export const MAX_SIZE = 4;
export const SIZE_LIMIT_MESSAGE = 'Jordan form supports up to 4×4.';
export const NON_RATIONAL_MESSAGE =
  'This matrix has eigenvalues that are not rational numbers. Step-by-step Jordan form is supported only for matrices with rational eigenvalues.';
export const COMPLEX_DIAGONALIZABLE_NOTE = 'A is diagonalizable over ℂ (distinct eigenvalues).';

// ---------------------------------------------------------------------------------------
// Decomposition
// ---------------------------------------------------------------------------------------

/** Internal per-chain data used to narrate the chain-building steps. */
interface ChainDetail {
  /** Chain vectors v₁ … v_s (after integer rescaling). */
  vectors: Fraction[][];
  /** Index of the chosen top vector in the nullSpace(Nˢ) basis. */
  candidateIndex: number;
  /** The rescaling factor applied to the whole chain (1 when none). */
  scale: Fraction;
}

interface EigenDetail {
  info: EigenInfo;
  /** N = A − λI. */
  N: Fraction[][];
  /** powers[k−1] = Nᵏ for k = 1..K. */
  powers: Fraction[][][];
  /** atLeast[k] = number of blocks of size ≥ k, for k = 1..K (index 0 unused = 0). */
  atLeast: number[];
  chains: ChainDetail[];
}

interface Analysis {
  poly: Polynomial;
  factorization: Factorization;
  eigen: EigenDetail[];
}

function rankOfVectors(vs: readonly (readonly Fraction[])[]): number {
  return vs.length === 0 ? 0 : rank(vs);
}

/** Scale a list of vectors by one common factor so that all entries are coprime integers. */
function primitiveTogether(vs: readonly (readonly Fraction[])[]): { vectors: Fraction[][]; scale: Fraction } {
  const all = vs.flat();
  if (all.every((x) => x.isZero())) return { vectors: vs.map((v) => [...v]), scale: Fraction.ONE };
  const L = all.reduce((acc, x) => lcm(acc, x.den), 1n);
  const g = all.reduce((acc, x) => gcd(acc, x.num * (L / x.den)), 0n);
  const scale = Fraction.of(L, g);
  return { vectors: vs.map((v) => v.map((x) => x.mul(scale))), scale };
}

function analyzeEigenvalue(a: Matrix, value: Fraction, algebraic: number): EigenDetail {
  const n = M.rows(a);
  const N = M.sub(a, M.scale(M.identity(n), value));
  const stable = n - algebraic;
  const rankSequence: number[] = [];
  const powers: Fraction[][][] = [];
  let P = N;
  for (let k = 1; k <= n; k++) {
    const r = rank(P);
    rankSequence.push(r);
    powers.push(P);
    if (r <= stable) break;
    P = M.multiply(P, N);
  }
  const K = rankSequence.length;
  const r = (k: number): number => (k === 0 ? n : rankSequence[k - 1]!);
  const atLeast = [0];
  for (let k = 1; k <= K; k++) atLeast.push(r(k - 1) - r(k));
  const exact = (k: number): number => (atLeast[k] ?? 0) - (atLeast[k + 1] ?? 0);
  const blockSizes: number[] = [];
  for (let k = K; k >= 1; k--) for (let c = 0; c < exact(k); c++) blockSizes.push(k);

  // Kernel bases: kernels[s] = basis of ker Nˢ (kernels[0] = {0}).
  const kernels: Fraction[][][] = [[], ...powers.map((p) => nullSpace(p))];
  const chains: ChainDetail[] = [];
  for (let s = K; s >= 1; s--) {
    const needed = exact(s);
    if (needed === 0) continue;
    // Level-s vectors already placed: v_s of every (longer) chain started earlier.
    let current: Fraction[][] = [...kernels[s - 1]!, ...chains.map((c) => c.vectors[s - 1]!)];
    let currentRank = rankOfVectors(current);
    let added = 0;
    const candidates = kernels[s]!;
    for (let idx = 0; idx < candidates.length && added < needed; idx++) {
      const cand = candidates[idx]!;
      const trial = [...current, cand];
      const trialRank = rankOfVectors(trial);
      if (trialRank <= currentRank) continue;
      // Build the chain top-down: v_s = cand, v_{i−1} = N vᵢ.
      const topDown: Fraction[][] = [cand];
      for (let i = 1; i < s; i++) topDown.push(M.matVec(N, topDown[i - 1]!));
      const { vectors, scale } = primitiveTogether(topDown.reverse());
      chains.push({ vectors, candidateIndex: idx, scale });
      current = [...current, vectors[s - 1]!];
      currentRank = trialRank;
      added++;
    }
    if (added < needed) throw new Error(`Jordan chain construction failed for λ = ${value.toString()}`);
  }

  const eigenvectors = kernels[1]!;
  return {
    info: { value, algebraic, geometric: n - r(1), eigenvectors, rankSequence, blockSizes },
    N,
    powers,
    atLeast,
    chains,
  };
}

function analyze(a: Matrix): Analysis {
  if (!M.isSquare(a)) throw new RangeError('Jordan form requires a square matrix');
  const poly = characteristicPolynomial(a);
  const factorization = factorRational(poly);
  if (factorization.residual.degree() > 0) return { poly, factorization, eigen: [] };
  const eigen = factorization.roots.map(({ value, multiplicity }) => analyzeEigenvalue(a, value, multiplicity));
  return { poly, factorization, eigen };
}

/** Jordan matrix with 1s on the superdiagonal inside each block (block order as given). */
export function jordanMatrix(blocks: readonly JordanBlock[]): Fraction[][] {
  const n = blocks.reduce((s, b) => s + b.size, 0);
  const J = M.zeros(n);
  let start = 0;
  for (const b of blocks) {
    for (let i = 0; i < b.size; i++) {
      J[start + i]![start + i] = b.eigenvalue;
      if (i + 1 < b.size) J[start + i]![start + i + 1] = Fraction.ONE;
    }
    start += b.size;
  }
  return J;
}

function resultFromAnalysis(an: Analysis): JordanResult {
  if (an.eigen.length === 0) {
    return { kind: 'non-rational', poly: an.poly, factorization: an.factorization, distinct: an.poly.isSquareFree() };
  }
  const blocks: JordanBlock[] = [];
  const chains: Fraction[][][] = [];
  for (const e of an.eigen) {
    for (const c of e.chains) {
      blocks.push({ eigenvalue: e.info.value, size: c.vectors.length });
      chains.push(c.vectors);
    }
  }
  const P = M.fromColumns(chains.flat());
  const J = jordanMatrix(blocks);
  const Pinv = inverse(P);
  if (!Pinv) throw new Error('Internal error: P is singular');
  return {
    kind: 'ok',
    diagonalizable: an.eigen.every((e) => e.info.geometric === e.info.algebraic),
    eigen: an.eigen.map((e) => e.info),
    blocks,
    chains,
    P,
    J,
    Pinv,
  };
}

export function jordanDecomposition(a: Matrix): JordanResult {
  return resultFromAnalysis(analyze(a));
}

// ---------------------------------------------------------------------------------------
// Random "Jordan-friendly" matrices (DESIGN §5.5): A = P J P⁻¹ with unimodular integer P
// ---------------------------------------------------------------------------------------

/**
 * Random integer matrix with integer eigenvalues: A = P J P⁻¹ where P is an integer matrix
 * with det ±1 (product of unit lower/upper triangular matrices and a row sign flip), so
 * P⁻¹ and A are integer. Entries are kept small (|aᵢⱼ| ≤ 12). `rng` returns [0, 1).
 */
export function randomJordanFriendly(n: number, rng: () => number = Math.random): string[][] {
  const size = Math.max(1, Math.min(MAX_SIZE, Math.trunc(n)));
  const int = (lo: number, hi: number): number => lo + Math.floor(rng() * (hi - lo + 1));
  for (let attempt = 0; attempt < 200; attempt++) {
    // Block structure: split `size` into random parts, random integer eigenvalues in [−3, 3].
    const blocks: JordanBlock[] = [];
    let left = size;
    while (left > 0) {
      const s = int(1, Math.min(left, 3));
      // Sometimes repeat the previous eigenvalue, so repeated / defective cases appear.
      const prev = blocks[blocks.length - 1];
      const ev = prev && rng() < 0.35 ? prev.eigenvalue : Fraction.of(int(-3, 3));
      blocks.push({ eigenvalue: ev, size: s });
      left -= s;
    }
    const J = jordanMatrix(blocks);
    const L = M.identity(size);
    const U = M.identity(size);
    for (let i = 0; i < size; i++)
      for (let j = 0; j < size; j++) {
        if (i > j) L[i]![j] = Fraction.of(int(-1, 1));
        if (i < j) U[i]![j] = Fraction.of(int(-1, 1));
      }
    const P = M.multiply(L, U);
    if (rng() < 0.5) P[0] = P[0]!.map((x) => x.neg());
    const Pinv = inverse(P);
    if (!Pinv) continue;
    const A = M.multiply(M.multiply(P, J), Pinv);
    const max = A.flat().reduce((m, x) => (x.abs().gt(m) ? x.abs() : m), Fraction.ZERO);
    if (max.gt(12) || A.flat().some((x) => !x.isInteger())) continue;
    return M.toStrings(A);
  }
  // Fallback (practically unreachable): a diagonal matrix.
  return M.toStrings(M.map(M.identity(size), (x, i, j) => (i === j ? Fraction.of(i + 1) : x)));
}

// ---------------------------------------------------------------------------------------
// Formatting helpers
// ---------------------------------------------------------------------------------------

const SUB = ['₀', '₁', '₂', '₃', '₄', '₅', '₆', '₇', '₈', '₉'];
function subscript(k: number): string {
  return String(k)
    .split('')
    .map((d) => SUB[Number(d)] ?? d)
    .join('');
}

/** Identity colour index (1..4) of the k-th eigenvalue (0-based), DESIGN §3.4. */
export function eigenColor(k: number): number {
  return (k % 4) + 1;
}

/** `\htmlClass{tex-eig-1}{…}` */
function eigTex(k: number, body: string): string {
  return `\\htmlClass{tex-eig-${eigenColor(k)}}{${body}}`;
}

function lambdaName(k: number): string {
  return `\\lambda_{${k + 1}}`;
}

/** TeX label for A − λI: `A - 2I`, `A + 3I`, `A - \tfrac{1}{2}I`, `A - 0I`. */
function shiftTex(value: Fraction): string {
  const c = value.abs();
  const coef = c.isOne() ? '' : c.isInteger() ? c.toTex() : c.toTex('tfrac');
  return `A ${value.isNegative() ? '+' : '-'} ${coef}I`;
}

/** Plain-text version for titles: "A − 2I", "A + 3I". */
function shiftText(value: Fraction): string {
  const c = value.abs();
  return `A ${value.isNegative() ? '+' : '−'} ${c.isOne() ? '' : c.toDisplay()}I`;
}

function shiftSpeech(value: Fraction): string {
  return `A ${value.isNegative() ? 'plus' : 'minus'} ${value.abs().toSpeech()} I`;
}

function plural(n: number, word: string, many = `${word}s`): string {
  return `${n} ${n === 1 ? word : many}`;
}

function listWords(items: readonly string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]!}`;
}

function vecSpeech(v: readonly Fraction[]): string {
  return `(${v.map((x) => x.toSpeech()).join(', ')})`;
}

/** Chain vector cell key: shared by the chain steps and the columns of P (assembly FLIP). */
function chainKey(chain: number, level: number, i: number): string {
  return `chain${chain}:${level}:${i}`;
}

/** Letter for the vectors of the k-th eigenvalue: v when there is one eigenvalue, else u, v, w, z. */
function vecLetter(an: Analysis, k: number): string {
  return an.eigen.length === 1 ? 'v' : (['u', 'v', 'w', 'z'][k] ?? 'v');
}

/**
 * Label of a chain vector (eigenvalue k, chain ci of that eigenvalue, level ℓ = 1..s):
 * only eigenvectors → u₁, u₂ (or u); one chain → v₁, v₂, v₃; several chains → v₁,₂.
 */
function chainLabel(an: Analysis, k: number, ci: number, level: number): { tex: string; text: string } {
  const e = an.eigen[k]!;
  const L = vecLetter(an, k);
  const count = e.chains.length;
  const allOne = e.chains.every((c) => c.vectors.length === 1);
  const subs = allOne ? (count === 1 ? [] : [ci + 1]) : count === 1 ? [level] : [ci + 1, level];
  return { tex: subs.length ? `${L}_{${subs.join(',')}}` : L, text: L + subs.map(subscript).join(',') };
}

/** Global chain index (block order) → eigenvalue index and chain index within it. */
function chainOwner(an: Analysis, g: number): { k: number; ci: number } {
  let rest = g;
  for (let k = 0; k < an.eigen.length; k++) {
    const c = an.eigen[k]!.chains.length;
    if (rest < c) return { k, ci: rest };
    rest -= c;
  }
  throw new RangeError('chain index out of range');
}

function vectorBlock(
  key: string,
  v: readonly Fraction[],
  label: string,
  cellKey: (i: number) => string,
  roles?: Role[],
  header?: string,
): MatrixView {
  return vectorView(key, v, {
    label,
    ariaName: `Vector ${key}`,
    key: (i) => cellKey(i),
    ...(roles ? { roles: () => roles } : {}),
    ...(header ? { columnHeaders: [header] } : {}),
  });
}

function polyTex(p: Polynomial): string {
  return p.toTex();
}

/** Exact eigenvalue list TeX (rational roots + quadratic residual roots). */
function eigenvalueListTex(f: Factorization): string {
  const parts: string[] = f.roots.map((r) => `${r.value.toTex()}${r.multiplicity > 1 ? `\\ (\\times ${r.multiplicity})` : ''}`);
  const q = f.residualQuadratic;
  if (q) {
    if (q.kind === 'rational') parts.push(...q.roots.map((x) => x.toTex()));
    else parts.push(plusMinusTex(q.p, q.q, q.kind === 'complex'));
  }
  return parts.join(',\\ ');
}

// ---------------------------------------------------------------------------------------
// Steps
// ---------------------------------------------------------------------------------------

/** Data for the `charpoly-link` custom block (rendered as a link to charpoly.html?A=…). */
export interface CharpolyLinkData {
  matrix: string[][];
}
/** Data for the `block-diagram` custom block (Young-diagram style Jordan block picture). */
export interface BlockDiagramData {
  eigenvalue: string;
  color: number;
  sizes: number[];
}
/** Data for the `jordan-chain` custom block: v₁ ← N ← v₂ ← N ← … */
export interface ChainDiagramData {
  operator: string;
  color: number;
  /** Vector TeX labels in chain order v₁…v_s; null = not built yet. */
  vectors: { label: string; tex: string | null }[];
}
/** Data for the `jordan-blocks` custom block: outlines over the blocks of J. */
export interface BlockOutlineData {
  matrixKey: string;
  blocks: { start: number; size: number; color: number }[];
}
/** Data for the `eigen-plane` custom block (n = 2). Entries as exact "num/den" strings. */
export interface EigenPlaneData {
  matrix: string[][];
  lines: { vector: string[]; label: string; color: number }[];
}

function charpolyLink(a: Matrix): CustomBlock {
  const data: CharpolyLinkData = { matrix: M.toStrings(a) };
  return { key: 'charpoly-link', kind: 'charpoly-link', data, placement: 'explain' };
}

function aView(a: Matrix, roles?: (i: number, j: number) => Role[] | undefined): MatrixView {
  return matrixView('A', a, { label: 'A', ariaName: 'Matrix A', ...(roles ? { roles } : {}) });
}

interface Ctx {
  a: Matrix;
  n: number;
  ids: () => string;
}

export function jordanSteps(a: Matrix): ComputeResult {
  const n = M.rows(a);
  if (n === 0 || !M.isSquare(a)) return { ok: false, message: 'Jordan form needs a square matrix.' };
  if (n > MAX_SIZE) return { ok: false, message: SIZE_LIMIT_MESSAGE, detail: 'Reduce the size to 4×4 or smaller.' };
  const an = analyze(a);
  const ctx: Ctx = { a, n, ids: stepIds('jf') };
  const steps: Step[] = [];

  steps.push({
    id: ctx.ids(),
    title: 'Start with A',
    narration: `This is the ${n} by ${n} matrix A. We look for its eigenvalues and eigenvectors, and then for a basis in which A becomes diagonal, or as close to diagonal as possible.`,
    explanationTex: `A = ${matrixTex(a)}`,
    group: 'Eigenvalues',
    matrices: [aView(a)],
    why: 'If A = PJP⁻¹ with J diagonal (or nearly diagonal), then powers and many other functions of A become easy to compute, because they act on J one block at a time.',
  });

  if (an.eigen.length === 0) {
    steps.push(...nonRationalSteps(ctx, an));
    return { ok: true, steps };
  }
  const res = resultFromAnalysis(an);
  if (res.kind !== 'ok') throw new Error('unreachable');
  steps.push(charPolyStep(ctx, an));

  if (M.isDiagonal(a)) {
    steps.push(alreadyDiagonalStep(ctx, an));
  } else {
    an.eigen.forEach((e, k) => steps.push(...eigenspaceSteps(ctx, an, e, k, res)));
    steps.push(verdictStep(ctx, an));
    an.eigen.forEach((e, k) => {
      if (e.info.geometric < e.info.algebraic) steps.push(...jordanChainSteps(ctx, an, e, k, res));
    });
  }
  steps.push(...assemblySteps(ctx, an, res));
  steps.push(...verificationSteps(ctx, an, res));
  return { ok: true, steps };
}

function charPolyStep(ctx: Ctx, an: Analysis): Step {
  const { a } = ctx;
  const f = an.factorization;
  const chips: Annotation[] = an.eigen.map((e, k) => ({
    kind: 'chip',
    tone: 'neutral',
    tex: eigTex(k, `${lambdaName(k)} = ${e.info.value.toTex()}`) + `\\ \\ a(${lambdaName(k)}) = ${e.info.algebraic}`,
  }));
  const evWords = an.eigen.map((e) => `${e.info.value.toSpeech()} with algebraic multiplicity ${e.info.algebraic}`);
  return {
    id: ctx.ids(),
    title: 'Characteristic polynomial and eigenvalues',
    narration: `The characteristic polynomial is p of lambda equals ${an.poly.toSpeech()}. Its roots are the eigenvalues, in ascending order: ${listWords(evWords)}.`,
    explanation:
      'The eigenvalues are the roots of p(λ) = det(A − λI). The algebraic multiplicity a(λ) counts how often a root repeats. Follow the link for the full derivation of p(λ).',
    explanationTex: `p(\\lambda) = \\det(A - \\lambda I) = ${polyTex(an.poly)} = ${factoredTex(f)}`,
    group: 'Eigenvalues',
    matrices: [aView(a, (i, j) => (i === j ? ['current'] : undefined))],
    annotations: chips,
    custom: [charpolyLink(a)],
    result: {
      label: 'Eigenvalues',
      tex: an.eigen.map((e, k) => eigTex(k, `${lambdaName(k)} = ${e.info.value.toTex()}`)).join(',\\ '),
    },
  };
}

function nonRationalSteps(ctx: Ctx, an: Analysis): Step[] {
  const f = an.factorization;
  const distinct = an.poly.isSquareFree();
  const tooLarge = f.candidates === null;
  const exact = f.residual.degree() === 2 ? eigenvalueListTex(f) : null;
  const rationalPart = f.roots.length ? `Rational roots: ${listWords(f.roots.map((r) => r.value.toSpeech()))}. ` : '';
  const steps: Step[] = [];
  steps.push({
    id: ctx.ids(),
    title: 'Characteristic polynomial',
    narration: `The characteristic polynomial is p of lambda equals ${an.poly.toSpeech()}. ${rationalPart}${
      exact ? 'The remaining factor is a quadratic without rational roots, so its roots involve a square root.' : 'It has a factor without rational roots.'
    }`,
    explanation: exact
      ? 'p(λ) has a quadratic factor with no rational roots. The quadratic formula gives its roots exactly.'
      : tooLarge
        ? 'The rational-root search for this polynomial is too large to carry out, so the eigenvalues cannot be found exactly here.'
        : 'p(λ) has a factor of degree 3 or more with no rational roots. Its roots cannot be written as simple fractions.',
    explanationTex: `p(\\lambda) = ${polyTex(an.poly)} = ${factoredTex(f)}${exact ? `\\qquad \\lambda = ${exact}` : ''}`,
    group: 'Eigenvalues',
    matrices: [aView(ctx.a, (i, j) => (i === j ? ['current'] : undefined))],
    annotations: [{ kind: 'callout', tone: 'info', text: NON_RATIONAL_MESSAGE }],
    custom: [charpolyLink(ctx.a)],
    ...(exact ? { result: { label: 'Eigenvalues (exact)', tex: `\\lambda = ${exact}` } } : {}),
  });
  const notes: Annotation[] = [];
  if (distinct) notes.push({ kind: 'callout', tone: 'success', text: COMPLEX_DIAGONALIZABLE_NOTE });
  notes.push({
    kind: 'callout',
    tone: 'info',
    text: 'Try a preset with rational eigenvalues, such as “Diagonalizable 2×2” or “Jordan block 2×2 (defective)”.',
  });
  steps.push({
    id: ctx.ids(),
    title: distinct ? 'Diagonalizable over ℂ' : 'Rational eigenvalues only',
    narration: distinct
      ? `${NON_RATIONAL_MESSAGE} The ${ctx.n} eigenvalues are all different, so A is diagonalizable over the complex numbers. Try one of the presets for the full step by step construction.`
      : `${NON_RATIONAL_MESSAGE} Try one of the presets for the full step by step construction.`,
    explanation: distinct
      ? 'p(λ) has no repeated roots, so A has n distinct eigenvalues and therefore n independent eigenvectors over the complex numbers. P is not computed here.'
      : NON_RATIONAL_MESSAGE,
    explanationTex: distinct ? `\\gcd(p, p') = 1 \\;\\Rightarrow\\; \\text{${ctx.n} distinct eigenvalues}` : `p(\\lambda) = ${factoredTex(f)}`,
    group: 'Verdict',
    final: true,
    matrices: [aView(ctx.a)],
    annotations: notes,
    result: { label: 'Verdict', tex: distinct ? '\\text{diagonalizable over } \\mathbb{C}' : '\\text{not supported (non-rational eigenvalues)}' },
  });
  return steps;
}

function alreadyDiagonalStep(ctx: Ctx, an: Analysis): Step {
  const { a, n } = ctx;
  const scalar = an.eigen.length === 1;
  const sorted = a.every((row, i) => i === 0 || !row[i]!.lt(a[i - 1]![i - 1]!));
  return {
    id: ctx.ids(),
    title: 'A is already diagonal',
    narration: scalar
      ? `A is a multiple of the identity, ${an.eigen[0]!.info.value.toSpeech()} times I. Every non-zero vector is an eigenvector, so A is diagonalizable with P equal to the identity.`
      : `A is already diagonal, so its eigenvalues are the diagonal entries and the standard basis vectors are eigenvectors. A is diagonalizable.${sorted ? ' P is the identity.' : ' P only reorders the basis so the eigenvalues appear in ascending order.'}`,
    explanation: scalar
      ? 'A = λI: every non-zero vector is an eigenvector, so A is diagonalizable and P = I.'
      : `The eigenvalues are read off the diagonal and each standard basis vector eᵢ is an eigenvector. ${sorted ? 'P = I.' : 'P is a permutation matrix that sorts the eigenvalues in ascending order.'}`,
    explanationTex: scalar
      ? `A = ${an.eigen[0]!.info.value.toTex()} I_{${n}}`
      : `A e_i = a_{ii} e_i \\quad (i = 1, \\dots, ${n})`,
    group: 'Verdict',
    matrices: [aView(a, (i, j) => (i === j ? ['result'] : undefined))],
    annotations: [{ kind: 'callout', tone: 'success', text: 'A is diagonalizable.' }],
    result: { label: 'Verdict', tex: '\\text{diagonalizable}' },
  };
}

/** Steps 2a–2d for one eigenvalue: A − λI, RREF sub-steps, free variables, g(λ). */
function eigenspaceSteps(ctx: Ctx, an: Analysis, e: EigenDetail, k: number, res: Extract<JordanResult, { kind: 'ok' }>): Step[] {
  const { n } = ctx;
  const { value, algebraic, geometric, eigenvectors } = e.info;
  const group = `λ${subscript(k + 1)} = ${value.toDisplay()}`;
  const nKey = `N${k}`;
  const label = shiftTex(value);
  const steps: Step[] = [];
  const header = eigTex(k, lambdaName(k));

  steps.push({
    id: ctx.ids(),
    title: `Form ${shiftText(value)}`,
    narration: `Subtract ${value.toSpeech()} from every diagonal entry of A. The eigenvectors for lambda ${k + 1} equals ${value.toSpeech()} are the non-zero solutions of ${shiftSpeech(value)} times v equals 0.`,
    explanation: `Subtract λ${subscript(k + 1)} = ${value.toDisplay()} from each diagonal entry. Eigenvectors for this eigenvalue are the non-zero solutions of (A − λI)v = 0.`,
    explanationTex: `${label} = ${matrixTex(e.N)}`,
    group,
    matrices: [
      matrixView(nKey, e.N, {
        label,
        ariaName: `Matrix ${shiftText(value)}`,
        key: (i, j) => rowCellKey(nKey, i, j),
        roles: (i, j) => (i === j ? ['changed'] : undefined),
      }),
    ],
    annotations: [{ kind: 'chip', tone: 'neutral', tex: eigTex(k, `${lambdaName(k)} = ${value.toTex()}`) }],
  });

  const rr = rowReductionSteps(e.N, { ids: ctx.ids, matrixKey: nKey, label, ariaName: `Matrix ${shiftText(value)}`, group });
  steps.push(...rr.steps);
  const { rref: R, pivotCols, freeCols, rank: r } = rr.result;

  // JF-AC-09: eigenvectors as primitive integer vectors. Diagonalizable λ: they become P's columns.
  const defective = geometric < algebraic;
  const chainOffset = res.blocks.findIndex((b) => b.eigenvalue.equals(value));
  const rawBasis = nullSpace(e.N, { integer: false });
  const scaled = rawBasis.some((v, m) => !M.vequals(v, eigenvectors[m]!));
  const vecKey = (m: number, i: number): string => (defective ? `eig${k}:${m}:${i}` : chainKey(chainOffset + m, 1, i));
  const vecLabel = (m: number): string => (defective ? `b_{${m + 1}}` : chainLabel(an, k, m, 1).tex);
  const vectors = (roles?: Role[]): MatrixView[] =>
    eigenvectors.map((v, m) => vectorBlock(`ev${k}:${m}`, v, vecLabel(m), (i) => vecKey(m, i), roles, header));

  const freeWords = listWords(freeCols.map((c) => `x ${c + 1}`));
  const basisTex = eigenvectors.map((v) => vectorTex(v)).join(',\\ ');
  steps.push({
    id: ctx.ids(),
    title: `Eigenvectors for λ${subscript(k + 1)} = ${value.toDisplay()}`,
    narration: `In the reduced form, the columns without a pivot belong to the free variables ${freeWords}. Setting one free variable to 1 and the others to 0 and solving for the pivot variables gives one basis vector of the eigenspace per free variable.${
      scaled ? ' Each vector was scaled to have integer entries.' : ''
    }`,
    explanation: `Columns without a pivot are [[free:free variables]] (${freeCols.map((c) => `x${subscript(c + 1)}`).join(', ')}). Set one of them to 1 and the others to 0, then solve for the pivot variables. Each free variable gives one basis vector of the eigenspace.${
      scaled ? ' Vectors are scaled to integer entries.' : ''
    }`,
    explanationTex: `E_{${value.toTex()}} = \\ker(${label}) = \\operatorname{span}\\left\\{ ${basisTex} \\right\\}`,
    group,
    matrices: [
      matrixView(nKey, R, {
        label: `\\operatorname{rref}(${label})`,
        ariaName: `Reduced form of ${shiftText(value)}`,
        key: (i, j) => rowCellKey(nKey, rr.rowIds[i]!, j),
        roles: (i, j) => (pivotCols[i] === j ? ['pivot'] : freeCols.includes(j) ? ['free'] : undefined),
        tag: (i, j) => (i === 0 && freeCols.includes(j) ? 'free' : undefined),
      }),
      op('arrow', '\\Rightarrow', true),
      ...vectors(['result']),
    ],
    result: { label: `Eigenspace basis for λ${subscript(k + 1)}`, tex: basisTex },
  });

  const annotations: Annotation[] = [
    { kind: 'chip', tone: 'neutral', label: 'geometric', tex: `g(${lambdaName(k)}) = ${n} - ${r} = ${geometric}` },
    { kind: 'chip', tone: 'neutral', label: 'algebraic', tex: `a(${lambdaName(k)}) = ${algebraic}` },
  ];
  if (defective) {
    annotations.push({
      kind: 'callout',
      tone: 'info',
      text: `g = ${geometric} < a = ${algebraic}: not enough eigenvectors for λ = ${value.toDisplay()}, so A is not diagonalizable. We will need Jordan chains.`,
    });
  }
  steps.push({
    id: ctx.ids(),
    title: `Geometric multiplicity of λ${subscript(k + 1)}`,
    narration: `The geometric multiplicity is n minus the rank of ${shiftSpeech(value)}, which is ${n} minus ${r}, so ${geometric}. The algebraic multiplicity is ${algebraic}. ${
      defective
        ? `Since ${geometric} is less than ${algebraic}, there are not enough eigenvectors for this eigenvalue.`
        : 'They are equal, so this eigenvalue has a full set of eigenvectors.'
    }`,
    explanation: `The number of independent eigenvectors g(λ) equals the number of free variables, n − rank(A − λI). ${
      defective ? 'Here g(λ) < a(λ): this eigenvalue is defective.' : 'Here g(λ) = a(λ), as needed for diagonalization.'
    }`,
    explanationTex: `g(${lambdaName(k)}) = n - \\operatorname{rank}(${label}) = ${n} - ${r} = ${geometric} ${
      defective ? '<' : '='
    } ${algebraic} = a(${lambdaName(k)})`,
    group,
    matrices: vectors(),
    annotations,
  });
  return steps;
}

function verdictStep(ctx: Ctx, an: Analysis): Step {
  const defective = an.eigen.filter((e) => e.info.geometric < e.info.algebraic);
  const diag = defective.length === 0;
  const rows = an.eigen.map((e, k) => `${eigTex(k, e.info.value.toTex())} & ${e.info.algebraic} & ${e.info.geometric} & ${e.info.geometric === e.info.algebraic ? '\\checkmark' : '\\times'}`);
  const table = `\\begin{array}{c|c|c|c} \\lambda & a(\\lambda) & g(\\lambda) & g = a \\\\ \\hline ${rows.join(' \\\\ ')} \\end{array}`;
  const names = defective.map((e) => `λ = ${e.info.value.toDisplay()}`);
  const custom: CustomBlock[] = [];
  if (ctx.n === 2) {
    const data: EigenPlaneData = {
      matrix: M.toStrings(ctx.a),
      lines: an.eigen.flatMap((e, k) =>
        e.info.eigenvectors.map((v) => ({ vector: v.map((x) => x.toString()), label: `λ = ${e.info.value.toDisplay()}`, color: eigenColor(k) })),
      ),
    };
    custom.push({ key: 'eigen-plane', kind: 'eigen-plane', data });
  }
  return {
    id: ctx.ids(),
    title: diag ? 'Verdict: A is diagonalizable' : 'Verdict: A is not diagonalizable',
    narration: diag
      ? 'For every eigenvalue the geometric multiplicity equals the algebraic multiplicity. A is diagonalizable.'
      : `A is not diagonalizable: the geometric multiplicity is smaller than the algebraic multiplicity for ${listWords(
          defective.map((e) => `lambda equals ${e.info.value.toSpeech()}`),
        )}. There are not enough eigenvectors, so we build Jordan chains of generalized eigenvectors.`,
    explanation: diag
      ? 'g(λ) = a(λ) for every eigenvalue, so the eigenvectors together form a basis. A is diagonalizable.'
      : `Not enough eigenvectors: g(λ) < a(λ) for ${listWords(names)}. A is not diagonalizable, so we build its Jordan form J instead.`,
    explanationTex: table,
    group: 'Verdict',
    matrices: [aView(ctx.a)],
    annotations: [
      diag
        ? { kind: 'callout', tone: 'success', text: 'A is diagonalizable.' }
        : { kind: 'callout', tone: 'warning', text: `A is not diagonalizable: g < a for ${listWords(names)}.` },
    ],
    custom,
    result: { label: 'Verdict', tex: diag ? '\\text{diagonalizable}' : '\\text{not diagonalizable}' },
    why: diag
      ? 'A matrix is diagonalizable exactly when it has n independent eigenvectors, which happens when g(λ) = a(λ) for every eigenvalue.'
      : 'Each eigenvalue contributes a(λ) columns to P. When g(λ) < a(λ), the missing columns are generalized eigenvectors: vectors killed by a higher power of A − λI.',
  };
}

/** Step 5 for one defective eigenvalue: rank sequence, block sizes, chains. */
function jordanChainSteps(ctx: Ctx, an: Analysis, e: EigenDetail, k: number, res: Extract<JordanResult, { kind: 'ok' }>): Step[] {
  const { n } = ctx;
  const { value, rankSequence, blockSizes, algebraic } = e.info;
  const group = `Chains λ${subscript(k + 1)} = ${value.toDisplay()}`;
  const label = shiftTex(value);
  const Ntext = shiftText(value);
  const steps: Step[] = [];
  const K = rankSequence.length;
  const r = (j: number): number => (j === 0 ? n : rankSequence[j - 1]!);

  // 5a. Powers and ranks.
  for (let j = 1; j <= K; j++) {
    const Pj = e.powers[j - 1]!;
    const powLabel = j === 1 ? `(${label})` : `(${label})^{${j}}`;
    const stable = r(j) === n - algebraic;
    steps.push({
      id: ctx.ids(),
      title: j === 1 ? `Rank of ${Ntext}` : `Rank of (${Ntext})${superscript(j)}`,
      narration: `${j === 1 ? `The matrix ${shiftSpeech(value)}` : `The power ${j} of ${shiftSpeech(value)}`} has rank ${r(j)}.${
        stable ? ` This equals n minus the algebraic multiplicity, ${n} minus ${algebraic}, so the ranks have stabilised.` : ''
      }`,
      explanation: `r${subscript(j)} = rank((A − λI)${superscript(j)}) = ${r(j)}.${stable ? ` The ranks stop decreasing at n − a(λ) = ${n - algebraic}.` : ''}`,
      explanationTex: `r_{${j}} = \\operatorname{rank} ${powLabel} = ${r(j)}`,
      group,
      matrices: [matrixView(`Npow${k}`, Pj, { label: powLabel, ariaName: `Power ${j} of ${Ntext}`, key: (i, c) => `Npow${k}:${i}:${c}` })],
      annotations: [{ kind: 'chip', tone: stable ? 'result' : 'neutral', tex: `r_{${j}} = ${r(j)}` }],
    });
  }

  // 5b. Rank table + block-size diagram.
  const ks = Array.from({ length: K + 1 }, (_, j) => j);
  const table =
    `\\begin{array}{c|${'c'.repeat(K + 1)}} k & ${ks.join(' & ')} \\\\ \\hline ` +
    `r_k & ${ks.map((j) => r(j)).join(' & ')} \\\\ ` +
    `\\#\\{\\text{blocks} \\geq k\\} = r_{k-1} - r_k & & ${ks.slice(1).map((j) => e.atLeast[j]).join(' & ')} \\end{array}`;
  const diagram: BlockDiagramData = { eigenvalue: value.toDisplay(), color: eigenColor(k), sizes: blockSizes };
  steps.push({
    id: ctx.ids(),
    title: `Jordan blocks for λ${subscript(k + 1)} = ${value.toDisplay()}`,
    narration: `The number of blocks of size at least k is r k minus 1 minus r k. ${ks
      .slice(1)
      .map((j) => `For k equals ${j}: ${r(j - 1)} minus ${r(j)} equals ${e.atLeast[j]}.`)
      .join(' ')} So the Jordan blocks for lambda equals ${value.toSpeech()} have sizes ${listWords(blockSizes.map(String))}.`,
    explanation: `Each drop in rank counts blocks: r₍ₖ₋₁₎ − rₖ blocks have size at least k (r₀ = n = ${n}). Block sizes: ${blockSizes.join(', ')}.`,
    explanationTex: table,
    group,
    matrices: [],
    annotations: ks.slice(1).map((j) => ({ kind: 'chip', tone: 'neutral', label: `size ≥ ${j}`, tex: `r_{${j - 1}} - r_{${j}} = ${r(j - 1)} - ${r(j)} = ${e.atLeast[j]}` })),
    custom: [{ key: `blocks${k}`, kind: 'block-diagram', data: diagram }],
    result: { label: `Blocks for λ${subscript(k + 1)}`, tex: blockSizes.map((s) => `J_{${s}}(${value.toTex()})`).join(' \\oplus ') },
    why: 'A Jordan block of size s for λ adds one to the rank drop at every k ≤ s, so the drops r₍ₖ₋₁₎ − rₖ count the blocks of size at least k.',
  });

  // 5c. Chains, each vector its own step.
  const chainOffset = res.blocks.findIndex((b) => b.eigenvalue.equals(value));
  const count = e.chains.length;
  e.chains.forEach((c, ci) => {
    const s = c.vectors.length;
    const globalChain = chainOffset + ci;
    const lab = (lvl: number): string => chainLabel(an, k, ci, lvl).tex;
    const labText = (lvl: number): string => chainLabel(an, k, ci, lvl).text;
    const chainData = (built: number): ChainDiagramData => ({
      operator: label,
      color: eigenColor(k),
      vectors: c.vectors.map((v, lvl) => ({ label: lab(lvl + 1), tex: lvl + 1 >= built ? vectorTex(v) : null })),
    });
    const top = c.vectors[s - 1]!;
    const topView = (roles?: Role[]): MatrixView =>
      vectorBlock(`chainvec${globalChain}:${s}`, top, lab(s), (i) => chainKey(globalChain, s, i), roles, eigTex(k, lambdaName(k)));
    const scaledNote = c.scale.isOne() ? '' : ' The chain is scaled so all of its vectors have integer entries.';
    const kerPrev = s === 1 ? '\\{0\\}' : `\\ker (${label})^{${s - 1}}`;
    const placedBefore = e.chains.slice(0, ci).length > 0;
    steps.push({
      id: ctx.ids(),
      title: s === 1 ? `Extra eigenvector ${labText(1)}` : count === 1 ? `Top of the chain: ${labText(s)}` : `Chain ${ci + 1}: top vector ${labText(s)}`,
      narration:
        s === 1
          ? `This block has size 1, so its chain is a single eigenvector, chosen independent of the vectors already used. It is ${vecSpeech(top)}.${scaledNote}`
          : `For a block of size ${s}, choose a vector killed by the power ${s} of ${shiftSpeech(value)} but not by the power ${s - 1}${
              placedBefore ? ', and independent of the chains already chosen' : ''
            }. We take ${vecSpeech(top)}.${scaledNote}`,
      explanation:
        s === 1
          ? `A block of size 1 needs one more eigenvector, independent of those already in the chains.${scaledNote}`
          : `Pick ${labText(s)} in ker (A − λI)${superscript(s)} but not in ker (A − λI)${superscript(s - 1)}${
              placedBefore ? ', independent of the vectors already chosen' : ''
            }. It is basis vector ${c.candidateIndex + 1} of ker (A − λI)${superscript(s)}.${scaledNote}`,
      explanationTex: `${lab(s)} = ${vectorTex(top)} \\in \\ker (${label})^{${s}} \\setminus ${kerPrev}`,
      group,
      matrices: [topView(['result'])],
      custom: [{ key: `chain${globalChain}`, kind: 'jordan-chain', data: chainData(s) }],
    });
    for (let lvl = s - 1; lvl >= 1; lvl--) {
      const src = c.vectors[lvl]!;
      const dst = c.vectors[lvl - 1]!;
      steps.push({
        id: ctx.ids(),
        title: `${labText(lvl)} = (${Ntext})${labText(lvl + 1)}`,
        narration: `Multiply by ${shiftSpeech(value)}: the next vector down the chain is ${vecSpeech(dst)}.${
          lvl === 1 ? ' This last vector is an ordinary eigenvector.' : ''
        }`,
        explanation: `Apply A − λI to ${labText(lvl + 1)} to get ${labText(lvl)}.${lvl === 1 ? ` The bottom of every chain is an eigenvector: (A − λI)${labText(1)} = 0.` : ''}`,
        explanationTex: `${lab(lvl)} = (${label})\\,${lab(lvl + 1)} = ${matrixTex(e.N)} ${vectorTex(src)} = ${vectorTex(dst)}`,
        group,
        matrices: [
          matrixView(`Nmul${k}`, e.N, { label, ariaName: `Matrix ${Ntext}`, key: (i, j) => `Nmul${k}:${i}:${j}` }),
          op('dot', '·'),
          vectorBlock(`chainvec${globalChain}:${lvl + 1}`, src, lab(lvl + 1), (i) => chainKey(globalChain, lvl + 1, i), ['operand']),
          op('eq', '='),
          vectorBlock(`chainvec${globalChain}:${lvl}`, dst, lab(lvl), (i) => chainKey(globalChain, lvl, i), ['result']),
        ],
        custom: [{ key: `chain${globalChain}`, kind: 'jordan-chain', data: chainData(lvl) }],
      });
    }
  });
  return steps;
}

function columnHeaders(an: Analysis, res: Extract<JordanResult, { kind: 'ok' }>): string[] {
  const idxOf = (v: Fraction): number => an.eigen.findIndex((e) => e.info.value.equals(v));
  return res.blocks.flatMap((b) => Array.from({ length: b.size }, () => eigTex(idxOf(b.eigenvalue), lambdaName(idxOf(b.eigenvalue)))));
}

/** Column index → (chain, level) for P's cell keys. */
function columnMap(res: Extract<JordanResult, { kind: 'ok' }>): { chain: number; level: number }[] {
  return res.chains.flatMap((c, ci) => c.map((_, lvl) => ({ chain: ci, level: lvl + 1 })));
}

function pView(res: Extract<JordanResult, { kind: 'ok' }>, headers: string[], roles?: (i: number, j: number) => Role[] | undefined): MatrixView {
  const cols = columnMap(res);
  return matrixView('P', res.P, {
    label: 'P',
    ariaName: 'Matrix P',
    key: (i, j) => chainKey(cols[j]!.chain, cols[j]!.level, i),
    columnHeaders: headers,
    ...(roles ? { roles } : {}),
  });
}

function jName(res: Extract<JordanResult, { kind: 'ok' }>): 'D' | 'J' {
  return res.diagonalizable ? 'D' : 'J';
}

function jView(an: Analysis, res: Extract<JordanResult, { kind: 'ok' }>, key = 'J', roles = true): MatrixView {
  const name = jName(res);
  return matrixView(key, res.J, {
    label: name,
    ariaName: `Matrix ${name}`,
    key: (i, j) => `${key}:${i}:${j}`,
    columnHeaders: columnHeaders(an, res),
    ...(roles ? { roles: (i: number, j: number): Role[] | undefined => (i === j ? ['result'] : j === i + 1 && res.J[i]![j]!.isOne() ? ['current'] : undefined) } : {}),
  });
}

function blockOutline(an: Analysis, res: Extract<JordanResult, { kind: 'ok' }>, matrixKey = 'J'): CustomBlock {
  let start = 0;
  const blocks = res.blocks.map((b) => {
    const out = { start, size: b.size, color: eigenColor(an.eigen.findIndex((e) => e.info.value.equals(b.eigenvalue))) };
    start += b.size;
    return out;
  });
  const data: BlockOutlineData = { matrixKey, blocks };
  return { key: `outline-${matrixKey}`, kind: 'jordan-blocks', data };
}

function assemblySteps(ctx: Ctx, an: Analysis, res: Extract<JordanResult, { kind: 'ok' }>): Step[] {
  const headers = columnHeaders(an, res);
  const name = jName(res);
  const cols = columnMap(res);
  const steps: Step[] = [];
  const diagonal = M.isDiagonal(ctx.a);
  const vecLabel = (chain: number, level: number): string => {
    const { k, ci } = chainOwner(an, chain);
    return chainLabel(an, k, ci, level).tex;
  };

  // All the vectors, in P's column order (their cells then FLIP into P).
  steps.push({
    id: ctx.ids(),
    title: res.diagonalizable ? 'Collect the eigenvectors' : 'Collect the chains',
    narration: res.diagonalizable
      ? `Line up the ${plural(ctx.n, 'eigenvector')}, grouped by eigenvalue in ascending order.`
      : 'Line up the chain vectors: eigenvalues in ascending order, longer chains first, and inside each chain the eigenvector first.',
    explanation: res.diagonalizable
      ? 'The eigenvectors, grouped by eigenvalue in ascending order, will be the columns of P.'
      : 'Order: eigenvalues ascending, blocks by size descending, and in each chain the eigenvector first, then the vectors above it.',
    explanationTex: `P = \\begin{bmatrix} ${cols.map((c) => vecLabel(c.chain, c.level)).join(' & ')} \\end{bmatrix}`,
    group: 'Assemble',
    matrices: cols.map((c, j) =>
      vectorBlock(`col${j}`, res.chains[c.chain]![c.level - 1]!, vecLabel(c.chain, c.level), (i) => chainKey(c.chain, c.level, i), undefined, headers[j]),
    ),
  });

  steps.push({
    id: ctx.ids(),
    title: 'Assemble P',
    narration: `Each vector becomes a column of P, in the same order. P is ${ctx.n} by ${ctx.n}.${diagonal && M.equals(res.P, M.identity(ctx.n)) ? ' Here P is the identity.' : ''}`,
    explanation: 'Each vector moves into its column of P. The label above each column shows its eigenvalue.',
    explanationTex: `P = ${matrixTex(res.P)}`,
    group: 'Assemble',
    matrices: [pView(res, headers, () => ['result'])],
  });

  steps.push({
    id: ctx.ids(),
    title: `Assemble ${name}`,
    narration: res.diagonalizable
      ? `D is diagonal with the eigenvalues in the same order as the columns of P: ${listWords(res.blocks.map((b) => b.eigenvalue.toSpeech()))}.`
      : `J has one Jordan block per chain: ${listWords(blockWords(res))}. Each block has its eigenvalue on the diagonal and 1s just above the diagonal.`,
    explanation: res.diagonalizable
      ? 'D holds the eigenvalues on the diagonal, matching the columns of P.'
      : 'Each chain v₁, …, v_s gives a Jordan block: λ on the diagonal and 1s on the superdiagonal, because (A − λI)vᵢ = vᵢ₋₁ means Avᵢ = λvᵢ + vᵢ₋₁.',
    explanationTex: `${name} = ${matrixTex(res.J)}`,
    group: 'Assemble',
    matrices: [pView(res, headers), jView(an, res)],
    custom: [blockOutline(an, res)],
    result: { label: name === 'D' ? 'Diagonal form' : 'Jordan form', tex: `${name} = ${matrixTex(res.J)}` },
  });
  return steps;
}

function verificationSteps(ctx: Ctx, an: Analysis, res: Extract<JordanResult, { kind: 'ok' }>): Step[] {
  const { a } = ctx;
  const name = jName(res);
  const AP = M.multiply(a, res.P);
  const PJ = M.multiply(res.P, res.J);
  const headers = columnHeaders(an, res);
  const steps: Step[] = [];

  steps.push({
    id: ctx.ids(),
    title: 'Compute AP',
    narration: 'Multiply A by P. Column j of AP is A times column j of P.',
    explanationTex: `AP = ${matrixTex(AP)}`,
    group: 'Verify',
    matrices: [aView(a), op('dot1', '·'), pView(res, headers), op('eq1', '='), matrixView('AP', AP, { label: 'AP', ariaName: 'Matrix AP', roles: () => ['result'] })],
  });
  steps.push({
    id: ctx.ids(),
    title: `Compute P${name}`,
    narration: `Multiply P by ${name}.`,
    explanationTex: `P${name} = ${matrixTex(PJ)}`,
    group: 'Verify',
    matrices: [pView(res, headers), op('dot2', '·'), jView(an, res, 'J', false), op('eq2', '='), matrixView('PJ', PJ, { label: `P${name}`, ariaName: `Matrix P${name}`, roles: () => ['result'] })],
  });

  // JF-AC-10: side by side, matching entries ticked.
  const match = (i: number, j: number): boolean => AP[i]![j]!.equals(PJ[i]![j]!);
  const allMatch = M.equals(AP, PJ);
  const tick = (i: number, j: number): string | undefined => (match(i, j) ? '✓' : undefined);
  steps.push({
    id: ctx.ids(),
    title: `Check AP = P${name}`,
    narration: allMatch
      ? `Compare A P and P ${name} entry by entry: all ${ctx.n * ctx.n} entries match, so A P equals P ${name}.`
      : `Compare A P and P ${name} entry by entry: some entries differ.`,
    explanation: `Entry by entry, AP and P${name} agree (✓). Since P is invertible, this means A = P${name}P⁻¹.`,
    explanationTex: `AP = ${matrixTex(AP)} = ${matrixTex(PJ)} = P${name}`,
    group: 'Verify',
    matrices: [
      matrixView('AP', AP, { label: 'AP', ariaName: 'Matrix AP', roles: (i, j) => (match(i, j) ? ['result'] : ['changed']), tag: tick }),
      op('eq3', '='),
      matrixView('PJ', PJ, { label: `P${name}`, ariaName: `Matrix P${name}`, roles: (i, j) => (match(i, j) ? ['result'] : ['changed']), tag: tick }),
    ],
    annotations: [{ kind: 'callout', tone: allMatch ? 'success' : 'error', text: allMatch ? `Verified: AP = P${name}, entry by entry.` : `AP ≠ P${name}.` }],
  });

  steps.push({
    id: ctx.ids(),
    title: `P⁻¹ and A = P${name}P⁻¹`,
    narration: `P is invertible. Its inverse, found by row reducing P next to the identity, is shown on the right. Together, A equals P ${name} P inverse.`,
    explanation: `P has full rank, so P⁻¹ exists (computed by row-reducing [P | I]; shown as a result only). Multiplying AP = P${name} on the right by P⁻¹ gives A = P${name}P⁻¹.`,
    explanationTex: `A = P${name}P^{-1} = ${matrixTex(res.P)} ${matrixTex(res.J)} ${matrixTex(res.Pinv)}`,
    group: 'Verify',
    matrices: [
      aView(a),
      op('eq4', '='),
      pView(res, headers),
      jView(an, res, 'J', false),
      matrixView('Pinv', res.Pinv, { label: 'P^{-1}', ariaName: 'Matrix P inverse', roles: () => ['result'] }),
    ],
    custom: [blockOutline(an, res)],
  });

  const blocksTex = res.blocks.map((b) => `J_{${b.size}}(${b.eigenvalue.toTex()})`).join(' \\oplus ');
  const defective = an.eigen.filter((e) => e.info.geometric < e.info.algebraic).map((e) => e.info.value.toDisplay());
  const verdictText = res.diagonalizable
    ? 'Diagonalizable'
    : `Not diagonalizable (g < a for λ = ${defective.join(', ')}); Jordan blocks ${res.blocks.map((b) => `${b.size}×${b.size}`).join(', ')}`;
  steps.push({
    id: ctx.ids(),
    title: res.diagonalizable ? 'Result: A = PDP⁻¹' : 'Result: A = PJP⁻¹',
    narration: res.diagonalizable
      ? `A is diagonalizable: A equals P D P inverse, with D holding the eigenvalues ${listWords(res.blocks.map((b) => b.eigenvalue.toSpeech()))}.`
      : `A is not diagonalizable. Its Jordan form J has blocks of ${listWords(blockWords(res))}, and A equals P J P inverse.`,
    explanation: verdictText + '.',
    explanationTex: `A = P${name}P^{-1}, \\quad ${name} = ${res.diagonalizable ? `\\operatorname{diag}(${res.blocks.map((b) => b.eigenvalue.toTex()).join(', ')})` : blocksTex}`,
    group: 'Result',
    final: true,
    matrices: [
      jView(an, res),
      pView(res, headers),
      matrixView('Pinv', res.Pinv, { label: 'P^{-1}', ariaName: 'Matrix P inverse' }),
    ],
    custom: [blockOutline(an, res)],
    annotations: [{ kind: 'callout', tone: 'success', text: `${verdictText}. Verified: A = P${name}P⁻¹.` }],
    result: { label: 'Verdict', tex: res.diagonalizable ? '\\text{diagonalizable}' : `\\text{not diagonalizable: } ${blocksTex}` },
  });
  return steps;
}

function blockWords(res: Extract<JordanResult, { kind: 'ok' }>): string[] {
  return res.blocks.map((b) => `size ${b.size} for ${b.eigenvalue.toSpeech()}`);
}
