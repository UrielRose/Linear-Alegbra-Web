/**
 * Gram–Schmidt orthonormalization (PRD F5, ARCHITECTURE §9 WP-5).
 *
 * Pure module: Fractions in → GSResult / ComputeResult (Step[]) out. Classical Gram–Schmidt
 * with *unnormalized* u's (PRD F5, D-4): every projection is (v·u / u·u)·u with exact
 * rationals; only the final normalization introduces surds (Surd), never decimals.
 */
import { Fraction } from '../../core/rational';
import { Surd } from '../../core/surd';
import { dot, isZeroVector, toPrimitiveIntegerVector, vscale, vsub, vequals, getColumn, getRow, fromColumns, type Matrix } from '../../core/matrix';
import { rank } from '../../core/rref';
import { coefTex, matrixTex, productSumTex, vectorTex } from '../../latex/tex';
import { matrixView, op, stepIds, vectorView } from '../../steps/build';
import type { Annotation, ComputeResult, CustomBlock, Role, StageItem, Step } from '../../steps/types';

// ---------------------------------------------------------------------------
// Math
// ---------------------------------------------------------------------------

export interface GSProjection {
  /** 0-based index of the kept basis vector u (in `GSResult.basis` order). */
  onto: number;
  /** v · u */
  dotVU: Fraction;
  /** u · u */
  dotUU: Fraction;
  /** dotVU / dotUU, reduced. */
  coef: Fraction;
  /** coef · u */
  vector: Fraction[];
}

export interface GSStepData {
  /** 0-based index of the input vector v. */
  index: number;
  v: Fraction[];
  /** One projection per previously kept u (empty for a zero input). */
  projections: GSProjection[];
  /** v − Σ proj (zero when dependent). */
  u: Fraction[];
  /** u = 0: v lies in the span of the previous vectors (also true for a zero input). */
  dependent: boolean;
  /** v itself is the zero vector. */
  zeroInput: boolean;
}

export interface GSBasisVector {
  /** Unnormalized orthogonal vector from the trace. */
  u: Fraction[];
  /** u rescaled by a positive rational to coprime integers (same direction). */
  uInt: Fraction[];
  /** ‖u‖² (rational). */
  normSq: Fraction;
  /** ‖u‖ as a simplified surd. */
  norm: Surd;
  /** 1 / ‖uInt‖, so that e = scale · uInt. */
  scale: Surd;
  /** 0-based index of the input vector this u came from. */
  source: number;
}

export interface GSResult {
  vectors: Fraction[][];
  trace: GSStepData[];
  basis: GSBasisVector[];
  /** 0-based indices of skipped input vectors (zero or dependent). */
  discarded: number[];
  /** Number of kept vectors = dim span. */
  rank: number;
}

/** GS-AC-09: split the input grid into vectors (columns by default, rows when `asRows`). */
export function vectorsFromMatrix(m: Matrix, asRows: boolean): Fraction[][] {
  if (m.length === 0) return [];
  if (asRows) return m.map((_, i) => getRow(m, i));
  return (m[0] ?? []).map((_, j) => getColumn(m, j));
}

/** Classical Gram–Schmidt with unnormalized u's (input order preserved). */
export function gramSchmidt(vectors: Fraction[][]): GSResult {
  const trace: GSStepData[] = [];
  const basis: GSBasisVector[] = [];
  const discarded: number[] = [];
  vectors.forEach((v, index) => {
    const zeroInput = isZeroVector(v);
    const projections: GSProjection[] = [];
    let u = [...v];
    if (!zeroInput) {
      basis.forEach((b, onto) => {
        const dotVU = dot(v, b.u);
        const dotUU = b.normSq;
        const coef = dotVU.div(dotUU);
        const vector = vscale(b.u, coef);
        projections.push({ onto, dotVU, dotUU, coef, vector });
        u = vsub(u, vector);
      });
    }
    const dependent = isZeroVector(u);
    trace.push({ index, v: [...v], projections, u, dependent, zeroInput });
    if (dependent) {
      discarded.push(index);
      return;
    }
    // uInt = factor · u (factor > 0), so ‖u‖ = ‖uInt‖ / factor: one exact square root per vector.
    const { vector: uInt, factor } = toPrimitiveIntegerVector(u);
    const intNorm = Surd.sqrt(dot(uInt, uInt));
    basis.push({ u, uInt, normSq: dot(u, u), norm: intNorm.mul(factor.inv()), scale: intNorm.inv(), source: index });
  });
  return { vectors: vectors.map((v) => [...v]), trace, basis, discarded, rank: basis.length };
}

/** The unit vector e = scale · uInt, as exact surds. */
export function unitVector(b: GSBasisVector): Surd[] {
  return b.uInt.map((x) => b.scale.mul(x));
}

/**
 * GS-AC-07: QᵀQ computed exactly, entry by entry. With eᵢ = sᵢ·ũᵢ (sᵢ = 1/‖ũᵢ‖):
 *   eᵢ·eⱼ = sᵢ·sⱼ·(ũᵢ·ũⱼ),   and on the diagonal sᵢ² = 1/(ũᵢ·ũᵢ) is rational.
 * (Factoring the scalars out keeps the big-integer surd simplification to one per vector.)
 */
export function gramMatrix(basis: GSBasisVector[]): Surd[][] {
  return basis.map((a, i) =>
    basis.map((b, j) => {
      const d = dot(a.uInt, b.uInt);
      if (d.isZero()) return Surd.rational(0);
      if (i === j) return Surd.rational(a.scale.square().mul(d));
      return a.scale.mul(b.scale).mul(d);
    }),
  );
}

// ---------------------------------------------------------------------------
// Diagram data (plain JSON for the `vec-diagram` renderer; floats only in the renderer)
// ---------------------------------------------------------------------------

/** Exact number n/d · √r as strings (the renderer converts to floats for drawing only). */
export interface DiagramNum {
  n: string;
  d: string;
  r: string;
}
export type DiagramArrowKind = 'v' | 'u' | 'e' | 'proj';
export interface DiagramArrow {
  id: string;
  kind: DiagramArrowKind;
  /** Plain-text tip label, e.g. "v₂". */
  label: string;
  /** 1-based identity colour (input vector index); ignored for 'proj'. */
  color: number;
  tip: DiagramNum[];
  /** Tail point (defaults to the origin). */
  tail?: DiagramNum[];
  /** Animation start positions (tween from → final on forward transitions). */
  fromTip?: DiagramNum[];
  fromTail?: DiagramNum[];
  /** Dimmed (35 % opacity) while another vector is in focus. */
  dim?: boolean;
  /** Faded "ghost" of a vector already consumed. */
  ghost?: boolean;
  /** Exact text drawn along the middle of the arrow, e.g. "‖u₁‖ = √2". */
  note?: string;
}
/** Dashed drop line from a vector tip to its projection foot, with a right-angle marker. */
export interface DiagramDrop {
  from: DiagramNum[];
  foot: DiagramNum[];
  along: DiagramNum[];
}
/** Right-angle marker at the origin between two orthogonal directions. */
export interface DiagramAngle {
  a: DiagramNum[];
  b: DiagramNum[];
}
export interface VecDiagramData {
  dim: 2 | 3;
  /** Squared length of the longest vector of the whole run (stable auto-fit scale). */
  extentSq: DiagramNum;
  arrows: DiagramArrow[];
  drops: DiagramDrop[];
  angles: DiagramAngle[];
  /** Draw the unit circle / sphere. */
  unit: boolean;
  /** Translucent span plane of two orthogonal vectors (3D). */
  plane?: [DiagramNum[], DiagramNum[]];
  anim: 'none' | 'project' | 'subtract' | 'normalize';
  /** Plain-text summary for the diagram's aria-label. */
  summary: string;
}

/** Running dot-product table for the component view (n ∉ {2, 3}). */
export interface DotTableData {
  /** TeX labels of the vectors in the table (kept u's, plus the candidate). */
  labels: string[];
  /** Upper-triangular display strings of u_i · u_j (null below the diagonal). */
  cells: (string | null)[][];
  note: string;
}

function num(x: Fraction | Surd): DiagramNum {
  if (x instanceof Surd) return { n: x.coef.num.toString(), d: x.coef.den.toString(), r: x.rad.toString() };
  return { n: x.num.toString(), d: x.den.toString(), r: '1' };
}
const nums = (v: readonly (Fraction | Surd)[]): DiagramNum[] => v.map(num);

// ---------------------------------------------------------------------------
// Steps
// ---------------------------------------------------------------------------

const SUB = '₀₁₂₃₄₅₆₇₈₉';
/** Unicode subscript digits: 12 → "₁₂". */
export function sub(n: number): string {
  return String(n)
    .split('')
    .map((c) => SUB[Number(c)] ?? c)
    .join('');
}
const vName = (j: number): string => `v${sub(j + 1)}`;
const vSay = (j: number): string => `v ${j + 1}`;
const vTex = (j: number): string => `v_{${j + 1}}`;
const uTex = (i: number): string => `u_{${i + 1}}`;
const uName = (i: number): string => `u${sub(i + 1)}`;
const eTex = (i: number): string => `e_{${i + 1}}`;
const eName = (i: number): string => `e${sub(i + 1)}`;
const tildeTex = (i: number): string => `\\tilde{u}_{${i + 1}}`;

const vecTex = (v: readonly (Fraction | Surd)[]): string => vectorTex(v);

/** `a·b + c·d + … = s` written out for a dot product. */
function dotExpansionTex(a: readonly Fraction[], b: readonly Fraction[]): string {
  return productSumTex(a.map((x, i) => [x, b[i]!] as const));
}

/** Squared-length expansion: 1² + (−1)² + 2². */
function squaresTex(a: readonly Fraction[]): string {
  return a.map((x) => (x.isNegative() || !x.isInteger() ? `\\left(${x.toTex()}\\right)^2` : `${x.toTex()}^2`)).join(' + ');
}

/** ‖u‖ = √(q) = simplified (skips the raw form when it is already simplest). */
function normTex(normSq: Fraction, norm: Surd): string {
  if (normSq.isOne()) return '1';
  const raw = `\\sqrt{${normSq.toTex()}}`;
  const simple = norm.toTex();
  return raw === simple ? simple : `${raw} = ${simple}`;
}

/** e = (1/√6)·ũ = (√6/6)·ũ, both scalar forms when they differ. */
function scaleFormsTex(scale: Surd, body: string): string {
  const recip = scale.toTexReciprocal();
  const rat = scale.toTex();
  if (scale.coef.isOne() && scale.isRational()) return body;
  return recip === rat ? `${rat}\\,${body}` : `${recip}\\,${body} = ${rat}\\,${body}`;
}

/** GS-AC-02: e as "scalar · integer vector", e.g. \frac{1}{\sqrt{6}} [1, 2, −1]ᵀ. */
export function unitFormTex(b: GSBasisVector): string {
  const body = vecTex(b.uInt);
  return b.scale.isRational() && b.scale.coef.isOne() ? body : `${b.scale.toTexReciprocal()}\\,${body}`;
}

/** Spoken surd/fraction. */
const say = (x: Fraction | Surd): string => x.toSpeech();

interface Ctx {
  ids: () => string;
  n: number;
  k: number;
  res: GSResult;
  diagram: boolean;
  extentSq: Fraction;
}

/** Identity colour of uᵢ / eᵢ (kept index, matching the column panel). */
const colorOf = (_ctx: Ctx, basisIndex: number): number => basisIndex + 1;

function diagramBlock(ctx: Ctx, d: Omit<VecDiagramData, 'dim' | 'extentSq'>): CustomBlock[] {
  if (!ctx.diagram) return [];
  const data: VecDiagramData = { dim: ctx.n as 2 | 3, extentSq: num(ctx.extentSq), ...d };
  return [{ key: 'gs-diagram', kind: 'vec-diagram', data }];
}

/** Dot-product table for the component view (n ≥ 4 or n = 1), with kept u's 0..count−1. */
function dotTableBlock(ctx: Ctx, count: number, candidate?: { label: string; u: Fraction[] }): CustomBlock[] {
  if (ctx.diagram) return [];
  const vecs = ctx.res.basis.slice(0, count).map((b, i) => ({ label: uTex(i), u: b.u }));
  if (candidate) vecs.push(candidate);
  if (vecs.length === 0) return [];
  const cells = vecs.map((a, i) => vecs.map((b, j) => (j < i ? null : dot(a.u, b.u).toDisplay())));
  const data: DotTableData = {
    labels: vecs.map((x) => x.label),
    cells,
    note: ctx.n === 1 ? 'Component view (a diagram is available for 2D and 3D).' : 'Diagram available for 2D and 3D; showing the component view.',
  };
  return [{ key: 'gs-dots', kind: 'gs-dots', data }];
}

const roles = (r: Role[]): ((i: number, j: number) => Role[]) => () => r;

function vView(ctx: Ctx, j: number, r: Role[] = []): StageItem {
  return vectorView(`v${j + 1}`, ctx.res.vectors[j]!, { label: vTex(j), ariaName: `Vector v${j + 1}`, roles: roles(r) });
}
function uView(i: number, values: readonly Fraction[], r: Role[] = [], label = uTex(i)): StageItem {
  return vectorView(`u${i + 1}`, values, { label, ariaName: `Vector u${i + 1}`, roles: roles(r) });
}

/** Diagram arrows for the kept u's [0, count) (solid), optionally dimmed. */
function keptArrows(ctx: Ctx, count: number, dim: boolean): DiagramArrow[] {
  return ctx.res.basis.slice(0, count).map((b, i) => ({ id: `u${i + 1}`, kind: 'u' as const, label: uName(i), color: colorOf(ctx, i), tip: nums(b.u), dim }));
}
function pairAngles(ctx: Ctx, count: number): DiagramAngle[] {
  const out: DiagramAngle[] = [];
  const bs = ctx.res.basis.slice(0, count);
  bs.forEach((a, i) => bs.slice(i + 1).forEach((b) => out.push({ a: nums(a.u), b: nums(b.u) })));
  return out;
}
function planeOf(ctx: Ctx, count: number): [DiagramNum[], DiagramNum[]] | undefined {
  if (ctx.n !== 3 || count < 2) return undefined;
  return [nums(ctx.res.basis[0]!.u), nums(ctx.res.basis[1]!.u)];
}

function chunk<T>(xs: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < xs.length; i += size) out.push(xs.slice(i, i + size));
  return out;
}

function introStep(ctx: Ctx): Step {
  const { k, n, res } = ctx;
  const list = res.vectors.map((_, j) => vName(j)).join(', ');
  const annotations: Annotation[] = [];
  if (k > n)
    annotations.push({
      kind: 'callout',
      tone: 'info',
      text: `There are more vectors (k = ${k}) than the dimension (n = ${n}), so at least ${k - n} of them must be linearly dependent and will be skipped.`,
    });
  const matrices: StageItem[] = res.vectors.map((_, j) => vView(ctx, j));
  return {
    id: ctx.ids(),
    title: 'Input vectors',
    narration: `These are the ${k} input ${k === 1 ? 'vector' : 'vectors'} in a space of dimension ${n}. The goal is an orthonormal basis of their span: unit vectors that are pairwise perpendicular.`,
    explanation: `These are the input vectors ${list}. The goal is an orthonormal basis of their span: vectors of length 1 that are pairwise perpendicular (their dot product is 0).`,
    // Vectors in rows of at most 3, goal on its own line (keeps the formula narrow on phones).
    explanationTex: `\\begin{gathered} ${chunk(res.vectors.map((v, j) => `${vTex(j)} = ${vecTex(v)}`), 3)
      .map((row) => row.join(',\\quad '))
      .join(' \\\\ ')} \\\\ \\text{Goal: an orthonormal basis of } \\operatorname{span}\\{${res.vectors.map((_, j) => vTex(j)).join(', ')}\\} \\end{gathered}`,
    group: 'Input',
    matrices,
    annotations,
    custom: [
      ...diagramBlock(ctx, {
        arrows: res.vectors.map((v, j) => ({ id: `v${j + 1}`, kind: 'v' as const, label: vName(j), color: j + 1, tip: nums(v) })),
        drops: [],
        angles: [],
        unit: false,
        anim: 'none',
        summary: `The input vectors ${list} drawn as dashed arrows from the origin.`,
      }),
      ...dotTableBlock(ctx, 0),
    ],
    why: 'Classical Gram–Schmidt walks through the vectors in order. Each vector loses its components along the earlier directions, so what is left is perpendicular to all of them. Dividing by the length then makes it a unit vector.',
  };
}

function zeroStep(ctx: Ctx, t: GSStepData): Step {
  const j = t.index;
  return {
    id: ctx.ids(),
    title: `${vName(j)} is the zero vector, skipped`,
    narration: `v ${j + 1} is the zero vector, so it adds no direction to the span. It is skipped.`,
    explanation: `${vName(j)} is the zero vector (zero vector, skipped): it adds no direction to the span, so it cannot be part of a basis.`,
    explanationTex: `${vTex(j)} = ${vecTex(t.v)} = \\mathbf{0}\\quad\\Rightarrow\\quad \\text{skipped}`,
    group: vName(j),
    matrices: [vectorView(`v${j + 1}`, t.v, { label: vTex(j), ariaName: `Vector v${j + 1}`, roles: roles(['eliminated']), tag: (i) => (i === 0 ? 'skipped' : undefined) })],
    annotations: [{ kind: 'callout', tone: 'warning', text: `${vName(j)} is the zero vector, skipped. It does not change the span.` }],
    custom: [
      ...diagramBlock(ctx, {
        arrows: keptArrows(ctx, countKeptBefore(ctx, j), true),
        drops: [],
        angles: [],
        unit: false,
        anim: 'none',
        summary: `${vName(j)} is the zero vector; it has no arrow and is skipped.`,
      }),
    ],
  };
}

function countKeptBefore(ctx: Ctx, j: number): number {
  return ctx.res.basis.filter((b) => b.source < j).length;
}

function firstStep(ctx: Ctx, t: GSStepData): Step {
  const j = t.index;
  return {
    id: ctx.ids(),
    title: `Start: ${uName(0)} = ${vName(j)}`,
    narration: `There is nothing to subtract yet, so the first orthogonal vector u 1 is v ${j + 1} itself.`,
    explanation: `There is nothing to subtract yet, so the first orthogonal vector is [[result:${uName(0)}]] = [[current:${vName(j)}]].`,
    explanationTex: `${uTex(0)} = ${vTex(j)} = ${vecTex(t.u)}`,
    group: vName(j),
    matrices: [vView(ctx, j, ['current']), op('eq', '='), uView(0, t.u, ['result'])],
    result: { label: 'Orthogonal vectors so far', tex: `${uTex(0)} = ${vecTex(t.u)}` },
    custom: [
      ...diagramBlock(ctx, {
        arrows: [
          { id: `v${j + 1}`, kind: 'v', label: vName(j), color: j + 1, tip: nums(t.v), ghost: true },
          { id: 'u1', kind: 'u', label: uName(0), color: 1, tip: nums(t.u), fromTip: nums(t.v) },
        ],
        drops: [],
        angles: [],
        unit: false,
        anim: 'none',
        summary: `u1 equals ${vName(j)}.`,
      }),
      ...dotTableBlock(ctx, 1),
    ],
  };
}

function projectionStep(ctx: Ctx, t: GSStepData, p: GSProjection, kept: number): Step {
  const j = t.index;
  const i = p.onto;
  const b = ctx.res.basis[i]!;
  const orthogonal = p.dotVU.isZero();
  const coefT = p.coef.toTex();
  const label = `\\operatorname{proj}_{${uTex(i)}} ${vTex(j)}`;
  const tex =
    `\\begin{aligned}` +
    `${vTex(j)}\\cdot ${uTex(i)} &= ${dotExpansionTex(t.v, b.u)} = ${p.dotVU.toTex()}\\\\ ` +
    `${uTex(i)}\\cdot ${uTex(i)} &= ${dotExpansionTex(b.u, b.u)} = ${p.dotUU.toTex()}\\\\ ` +
    `${label} &= \\frac{${vTex(j)}\\cdot ${uTex(i)}}{${uTex(i)}\\cdot ${uTex(i)}}\\,${uTex(i)} = \\frac{${p.dotVU.toTex()}}{${p.dotUU.toTex()}}\\,${uTex(i)} = ${coefT}\\,${uTex(i)} = ${vecTex(p.vector)}` +
    `\\end{aligned}`;
  const annotations: Annotation[] = [
    { kind: 'chip', label: 'dot', tex: `${vTex(j)}\\cdot ${uTex(i)} = ${p.dotVU.toTex()}`, tone: 'current' },
    { kind: 'chip', label: 'dot', tex: `${uTex(i)}\\cdot ${uTex(i)} = ${p.dotUU.toTex()}`, tone: 'neutral' },
    { kind: 'chip', label: orthogonal ? 'already orthogonal' : 'coefficient', tex: `c = ${coefT}`, tone: orthogonal ? 'result' : 'changed' },
  ];
  const narration = orthogonal
    ? `v ${j + 1} dot u ${i + 1} is 0, so v ${j + 1} is already orthogonal to u ${i + 1} and the projection is the zero vector.`
    : `v ${j + 1} dot u ${i + 1} is ${say(p.dotVU)} and u ${i + 1} dot u ${i + 1} is ${say(p.dotUU)}, so the coefficient is ${say(p.coef)}. The projection is ${say(p.coef)} times u ${i + 1}.`;
  const explanation = orthogonal
    ? `[[current:${vName(j)}]] is already orthogonal to [[operand:${uName(i)}]]: their dot product is 0, so the projection is the zero vector.`
    : `Project [[current:${vName(j)}]] onto [[operand:${uName(i)}]]: divide the two dot products to get the coefficient ${p.coef.toDisplay()}, then scale ${uName(i)} by it. The result is the part of ${vName(j)} that points along ${uName(i)}.`;
  return {
    id: ctx.ids(),
    title: `Project ${vName(j)} onto ${uName(i)}`,
    narration,
    explanation,
    explanationTex: tex,
    group: vName(j),
    matrices: [vView(ctx, j, ['current']), uView(i, b.u, ['operand']), op('arrow', '→'), vectorView(`p${j + 1}-${i + 1}`, p.vector, { label, ariaName: `Projection of v${j + 1} onto u${i + 1}`, roles: roles(['changed']) })],
    annotations,
    custom: [
      ...diagramBlock(ctx, {
        arrows: [
          ...keptArrows(ctx, kept, true).map((a, m) => (m === i ? { ...a, dim: false } : a)),
          { id: `v${j + 1}`, kind: 'v', label: vName(j), color: j + 1, tip: nums(t.v) },
          { id: `p${i + 1}`, kind: 'proj', label: `proj${sub(i + 1)}`, color: 0, tip: nums(p.vector), fromTip: nums(p.vector.map(() => Fraction.ZERO)) },
        ],
        drops: orthogonal ? [] : [{ from: nums(t.v), foot: nums(p.vector), along: nums(b.u) }],
        angles: orthogonal ? [{ a: nums(t.v), b: nums(b.u) }] : [],
        unit: false,
        plane: planeOf(ctx, kept),
        anim: 'project',
        summary: orthogonal
          ? `${vName(j)} is already perpendicular to ${uName(i)}; the projection is zero.`
          : `${vName(j)} and its projection onto ${uName(i)}, drawn as a dotted arrow along ${uName(i)} with a right-angle marker.`,
      }),
      ...dotTableBlock(ctx, kept),
    ],
    why: 'The projection of v onto u is the multiple of u closest to v. The leftover v − proj is perpendicular to u, which is exactly what Gram–Schmidt needs.',
  };
}

function subtractionStep(ctx: Ctx, t: GSStepData, kept: number): Step {
  const j = t.index;
  const projs = t.projections;
  const termsTex = projs.map((p) => `\\operatorname{proj}_{${uTex(p.onto)}} ${vTex(j)}`).join(' - ');
  const valuesTex = projs.map((p) => vecTex(p.vector)).join(' - ');
  const resultKey = t.dependent ? `w${j + 1}` : `u${kept + 1}`;
  const resultTexName = t.dependent ? `w_{${j + 1}}` : uTex(kept);
  const formula = `${resultTexName} = ${vTex(j)} - ${termsTex} = ${vecTex(t.v)} - ${valuesTex} = ${vecTex(t.u)}`;
  const matrices: StageItem[] = [vView(ctx, j, ['current'])];
  projs.forEach((p) => {
    matrices.push(op(`minus${p.onto + 1}`, '−'));
    matrices.push(vectorView(`p${j + 1}-${p.onto + 1}`, p.vector, { label: `\\operatorname{proj}_{${uTex(p.onto)}} ${vTex(j)}`, ariaName: `Projection of v${j + 1} onto u${p.onto + 1}`, roles: roles(['operand']) }));
  });
  matrices.push(op('eq', '='));
  const annotations: Annotation[] = [];
  // Diagram: reversed projections head-to-tail from the tip of v.
  const arrows: DiagramArrow[] = [...keptArrows(ctx, kept, true), { id: `v${j + 1}`, kind: 'v', label: vName(j), color: j + 1, tip: nums(t.v), ghost: true }];
  let at = t.v;
  projs.forEach((p) => {
    const next = vsub(at, p.vector);
    arrows.push({
      id: `p${p.onto + 1}`,
      kind: 'proj',
      label: `−proj${sub(p.onto + 1)}`,
      color: 0,
      tail: nums(at),
      tip: nums(next),
      fromTail: nums(p.vector.map(() => Fraction.ZERO)),
      fromTip: nums(p.vector),
    });
    at = next;
  });
  if (t.dependent) {
    matrices.push(vectorView(resultKey, t.u, { label: resultTexName, ariaName: `Remainder of v${j + 1}`, roles: roles(['zero', 'eliminated']), tag: (i) => (i === 0 ? 'skipped' : undefined) }));
    annotations.push({
      kind: 'callout',
      tone: 'warning',
      text: `${vName(j)} − proj = 0, so ${vName(j)} lies in the span of the previous vectors (linearly dependent), so it adds nothing to the basis and is skipped.`,
    });
    return {
      id: ctx.ids(),
      title: `${vName(j)}: linearly dependent, skipped`,
      narration: `Subtracting the projections leaves the zero vector. v ${j + 1} lies in the span of the previous vectors, so it is linearly dependent and skipped.`,
      explanation: `Subtracting every projection from [[current:${vName(j)}]] leaves the zero vector. ${vName(j)} lies in the span of the previous vectors (linearly dependent), so it adds nothing to the basis and is skipped.`,
      explanationTex: `${formula} = \\mathbf{0}`,
      group: vName(j),
      matrices,
      annotations,
      custom: [
        ...diagramBlock(ctx, {
          arrows,
          drops: [],
          angles: [],
          unit: false,
          plane: planeOf(ctx, kept),
          anim: 'subtract',
          summary: `Subtracting the projections from ${vName(j)} returns to the origin: ${vName(j)} is linearly dependent, skipped.`,
        }),
        ...dotTableBlock(ctx, kept),
      ],
      why: 'A remainder of zero means v is a combination of the earlier vectors. It adds no new direction, so the span (and its dimension) does not change.',
    };
  }
  matrices.push(uView(kept, t.u, ['result', 'changed']));
  const checks = Array.from({ length: kept }, (_, i) => `${uTex(kept)}\\cdot ${uTex(i)} = ${dot(t.u, ctx.res.basis[i]!.u).toTex()}\\ \\checkmark`);
  for (const c of checks) annotations.push({ kind: 'chip', label: 'orthogonal', tex: c, tone: 'result' });
  arrows.push({ id: `u${kept + 1}`, kind: 'u', label: uName(kept), color: kept + 1, tip: nums(t.u), fromTip: nums(t.v) });
  const basisSoFar = ctx.res.basis.slice(0, kept + 1);
  return {
    id: ctx.ids(),
    title: `Subtract: ${uName(kept)} = ${vName(j)} − projections`,
    narration: `Subtract ${projs.length === 1 ? 'the projection' : 'all the projections'} from v ${j + 1}. What is left, u ${kept + 1}, is perpendicular to every earlier u: each dot product is 0.`,
    explanation: `Subtract ${projs.length === 1 ? 'the projection' : 'all projections'} from [[current:${vName(j)}]]. The remainder [[result:${uName(kept)}]] is perpendicular to every earlier u (each dot product is 0).`,
    explanationTex: `\\begin{aligned} ${formula.replace(' = ', ' &= ')} \\\\ ${checks.map((c) => c.replace(' = ', ' &= ')).join(' \\\\ ')} \\end{aligned}`,
    group: vName(j),
    matrices,
    annotations,
    result: { label: 'Orthogonal vectors so far', tex: basisSoFar.map((b, i) => `${uTex(i)} = ${vecTex(b.u)}`).join(',\\ ') },
    custom: [
      ...diagramBlock(ctx, {
        arrows,
        drops: [],
        angles: Array.from({ length: kept }, (_, i) => ({ a: nums(t.u), b: nums(ctx.res.basis[i]!.u) })),
        unit: false,
        plane: planeOf(ctx, kept),
        anim: 'subtract',
        summary: `${vName(j)} minus its projections gives ${uName(kept)}, which is perpendicular to ${Array.from({ length: kept }, (_, i) => uName(i)).join(' and ')}.`,
      }),
      ...dotTableBlock(ctx, kept + 1),
    ],
  };
}

function orthogonalSummarySteps(ctx: Ctx): Step[] {
  const { basis } = ctx.res;
  const r = basis.length;
  const out: Step[] = [];
  const angleAll = pairAngles(ctx, r);
  out.push({
    id: ctx.ids(),
    title: 'Orthogonal basis',
    narration: `The ${r} kept ${r === 1 ? 'vector is' : 'vectors are'} pairwise orthogonal and span the same space as the input.`,
    explanation: `The kept vectors ${basis.map((_, i) => uName(i)).join(', ')} are pairwise orthogonal and span the same space as the input vectors.`,
    explanationTex: basis.map((b, i) => `${uTex(i)} = ${vecTex(b.u)}`).join(',\\quad '),
    group: 'Orthogonal basis',
    matrices: basis.map((b, i) => uView(i, b.u, ['result'])),
    annotations: pairAngles(ctx, r).length
      ? basis.flatMap((a, i) => basis.slice(i + 1).map((b, d) => ({ kind: 'chip' as const, tone: 'result' as const, tex: `${uTex(i)}\\cdot ${uTex(i + d + 1)} = ${dot(a.u, b.u).toTex()}\\ \\checkmark` })))
      : [],
    result: { label: 'Orthogonal basis', tex: `\\{${basis.map((_, i) => uTex(i)).join(', ')}\\}` },
    custom: [
      ...diagramBlock(ctx, { arrows: keptArrows(ctx, r, false), drops: [], angles: angleAll, unit: false, plane: planeOf(ctx, r), anim: 'none', summary: `The orthogonal vectors ${basis.map((_, i) => uName(i)).join(', ')}, with right-angle markers.` }),
      ...dotTableBlock(ctx, r),
    ],
  });
  // PM decision A-6: the rescale step is always shown (after all u's are computed).
  const anyRescaled = basis.some((b) => !vequals(b.u, b.uInt));
  const lines = basis.map((b, i) => {
    if (vequals(b.u, b.uInt)) return `${uTex(i)} = ${vecTex(b.uInt)}\\ \\text{(already primitive)}`;
    const c = b.uInt[b.uInt.findIndex((x) => !x.isZero())]!.div(b.u[b.u.findIndex((x) => !x.isZero())]!);
    return `${tildeTex(i)} = ${coefTex(c)}\\,${uTex(i)} = ${vecTex(b.uInt)}`;
  });
  out.push({
    id: ctx.ids(),
    title: 'Rescale to integer entries',
    narration: anyRescaled
      ? 'Multiply each u by a positive number so its entries are whole numbers with no common factor. Scaling does not change the direction, so the final unit vectors are the same.'
      : 'Every u already has whole-number entries with no common factor, so nothing needs rescaling. Scaling would not change the direction anyway.',
    explanation: anyRescaled
      ? 'Multiply each u by a positive number so its entries become whole numbers with no common factor. Scaling does not change the direction, so it does not affect the final orthonormal basis. The integer vectors are the ones we normalize.'
      : 'Every u already has whole-number entries with no common factor, so the rescaled vectors are the u’s themselves. Scaling does not change the direction, so it would not affect the final orthonormal basis.',
    explanationTex: lines.join(',\\quad '),
    group: 'Orthogonal basis',
    matrices: basis.map((b, i) => uView(i, b.uInt, vequals(b.u, b.uInt) ? [] : ['changed'], vequals(b.u, b.uInt) ? uTex(i) : tildeTex(i))),
    custom: [
      ...diagramBlock(ctx, {
        arrows: basis.map((b, i) => ({ id: `u${i + 1}`, kind: 'u' as const, label: uName(i), color: colorOf(ctx, i), tip: nums(b.u) })),
        drops: [],
        angles: angleAll,
        unit: false,
        anim: 'none',
        summary: 'Rescaling keeps every direction; the arrows are unchanged in direction.',
      }),
      ...dotTableBlock(ctx, basis.length),
    ],
    why: 'A unit vector depends only on the direction of u, and multiplying by a positive number keeps the direction. Whole-number entries make the lengths easier to compute.',
  });
  return out;
}

function normalizeStep(ctx: Ctx, i: number): Step {
  const { basis } = ctx.res;
  const b = basis[i]!;
  const e = unitVector(b);
  const rescaled = !vequals(b.u, b.uInt);
  const unitAlready = b.normSq.isOne();
  const baseTex = rescaled ? tildeTex(i) : uTex(i);
  const lines = [`\\|${uTex(i)}\\|^2 &= ${squaresTex(b.u)} = ${b.normSq.toTex()},\\quad \\|${uTex(i)}\\| = ${normTex(b.normSq, b.norm)}`];
  const intSq = dot(b.uInt, b.uInt);
  if (rescaled) lines.push(`\\|${tildeTex(i)}\\|^2 &= ${squaresTex(b.uInt)} = ${intSq.toTex()},\\quad \\|${tildeTex(i)}\\| = ${normTex(intSq, b.scale.inv())}`);
  const eLine = unitAlready && !rescaled
    ? `${eTex(i)} &= ${uTex(i)} = ${vecTex(e)}`
    : `${eTex(i)} &= \\frac{${baseTex}}{\\|${baseTex}\\|} = ${scaleFormsTex(b.scale, vecTex(b.uInt))} = ${vecTex(e)}`;
  lines.push(eLine);
  const doneSoFar = basis.slice(0, i + 1);
  return {
    id: ctx.ids(),
    title: `Normalize ${uName(i)}`,
    narration: unitAlready
      ? `The length of u ${i + 1} is already 1, so e ${i + 1} equals u ${i + 1}.`
      : `The squared length of u ${i + 1} is ${say(b.normSq)}, so its length is ${say(b.norm)}. Dividing by the length gives the unit vector e ${i + 1}.`,
    explanation: unitAlready
      ? `‖${uName(i)}‖ = 1 already, so [[result:${eName(i)}]] = ${uName(i)}.`
      : `Compute the length of [[current:${uName(i)}]] from its squared length, then divide to get the unit vector [[result:${eName(i)}]]. The length stays an exact square root (simplified), never a decimal.`,
    explanationTex: `\\begin{aligned} ${lines.join(' \\\\ ')} \\end{aligned}`,
    group: 'Normalize',
    matrices: [
      uView(i, b.uInt, ['current'], baseTex),
      op('arrow', '→'),
      vectorView(`e${i + 1}`, e, { label: eTex(i), ariaName: `Unit vector e${i + 1}`, roles: roles(['result', 'changed']) }),
    ],
    annotations: [{ kind: 'chip', label: 'length', tex: `\\|${uTex(i)}\\| = ${b.norm.toTex()}`, tone: unitAlready ? 'result' : 'current' }],
    result: { label: 'Orthonormal vectors so far', tex: doneSoFar.map((_, m) => eTex(m)).join(',\\ ') + ` \\quad(${i + 1}\\text{ of }${basis.length})` },
    custom: [
      ...diagramBlock(ctx, {
        arrows: basis.map((bb, m): DiagramArrow => {
          if (m < i) return { id: `u${m + 1}`, kind: 'e', label: eName(m), color: colorOf(ctx, m), tip: nums(unitVector(bb)), dim: true };
          if (m === i) return { id: `u${m + 1}`, kind: 'e', label: eName(m), color: colorOf(ctx, m), tip: nums(e), fromTip: nums(bb.u) };
          return { id: `u${m + 1}`, kind: 'u', label: uName(m), color: colorOf(ctx, m), tip: nums(bb.u), dim: true };
        }).concat(unitAlready ? [] : [{ id: `len${i + 1}`, kind: 'u', label: '', color: colorOf(ctx, i), tip: nums(b.u), ghost: true, note: `‖${uName(i)}‖ = ${b.norm.toDisplay()}` }]),
        drops: [],
        angles: [],
        unit: true,
        anim: 'normalize',
        summary: `${uName(i)} of length ${b.norm.toDisplay()} is scaled to the unit vector ${eName(i)} on the unit ${ctx.n === 2 ? 'circle' : 'sphere'}.`,
      }),
    ],
    why: 'Dividing a vector by its length keeps its direction and makes its length 1. Since the u’s are already perpendicular, the unit vectors are too.',
  };
}

function verificationStep(ctx: Ctx): Step {
  const { basis } = ctx.res;
  const r = basis.length;
  const es = basis.map(unitVector);
  const G = gramMatrix(basis);
  const Q = Array.from({ length: ctx.n }, (_, row) => es.map((e) => e[row]!));
  const rk = rank(fromColumns(ctx.res.vectors));
  const qLabel = `Q = \\begin{bmatrix} ${basis.map((_, i) => eTex(i)).join(' & ')} \\end{bmatrix}`;
  return {
    id: ctx.ids(),
    title: 'Check: QᵀQ = I',
    narration: `Put the unit vectors into the columns of Q. Every entry of Q transpose times Q is a dot product: 1 on the diagonal and 0 elsewhere, so Q transpose Q is the identity. The span has dimension ${r}, which equals the rank.`,
    explanation: `Put the unit vectors into the columns of Q. Each entry of QᵀQ is a dot product eᵢ·eⱼ: 1 on the diagonal (unit length) and 0 off the diagonal (perpendicular). So QᵀQ = I. dim span = number of vectors kept = rank = ${r}.`,
    explanationTex: `\\begin{aligned} Q^{\\mathsf T}Q &= ${matrixTex(G)} = I_{${r}} \\\\ \\dim\\operatorname{span}\\{${ctx.res.vectors.map((_, j) => vTex(j)).join(', ')}\\} &= ${r} = \\operatorname{rank}\\begin{bmatrix} ${ctx.res.vectors.map((_, j) => vTex(j)).join(' & ')} \\end{bmatrix} = ${rk} \\end{aligned}`,
    group: 'Verify',
    matrices: [
      matrixView('Q', Q, { label: qLabel, ariaName: 'Matrix Q of unit vectors', roles: () => ['operand'] }),
      op('arrow', '→'),
      matrixView('G', G, {
        label: 'Q^{\\mathsf T}Q',
        ariaName: 'Gram matrix Q transpose Q',
        roles: (a, c) => (a === c ? ['result'] : ['zero']),
        tag: (a, c) => (a !== c && G[a]![c]!.isZero() ? '✓' : undefined),
      }),
    ],
    annotations: [
      { kind: 'chip', label: 'check', tex: `Q^{\\mathsf T}Q = I_{${r}}\\ \\checkmark`, tone: 'result' },
      { kind: 'chip', label: 'dimension', tex: `\\dim\\operatorname{span} = ${r} = \\operatorname{rank}`, tone: 'neutral' },
    ],
    custom: [
      ...diagramBlock(ctx, {
        arrows: basis.map((_, i) => ({ id: `u${i + 1}`, kind: 'e' as const, label: eName(i), color: colorOf(ctx, i), tip: nums(es[i]!) })),
        drops: [],
        angles: pairAngles(ctx, r),
        unit: true,
        anim: 'none',
        summary: `The ${r} unit vectors are pairwise perpendicular and lie on the unit ${ctx.n === 2 ? 'circle' : 'sphere'}.`,
      }),
    ],
    why: 'QᵀQ collects every dot product eᵢ·eⱼ. Getting the identity matrix proves, exactly, that the vectors have length 1 and are pairwise orthogonal.',
  };
}

function finalStep(ctx: Ctx): Step {
  const { basis, discarded } = ctx.res;
  const r = basis.length;
  const annotations: Annotation[] = [];
  if (discarded.length)
    annotations.push({
      kind: 'callout',
      tone: 'info',
      text: `Discarded input ${discarded.length === 1 ? 'vector' : 'vectors'}: ${discarded.map((j) => `${vName(j)} (${ctx.res.trace[j]!.zeroInput ? 'zero vector' : 'linearly dependent'})`).join(', ')}.`,
    });
  const discardedSpeech = discarded.length ? ` Discarded: ${discarded.map((j) => vSay(j)).join(', ')}.` : ' No vectors were discarded.';
  const eForms = basis.map((b, i) => `${eTex(i)} = ${unitFormTex(b)}`);
  return {
    id: ctx.ids(),
    title: 'Orthonormal basis',
    narration: `The orthonormal basis has ${r} ${r === 1 ? 'vector' : 'vectors'}, so the span has dimension ${r}.${discardedSpeech}`,
    explanation: `The orthonormal basis {${basis.map((_, i) => eName(i)).join(', ')}} has ${r} ${r === 1 ? 'vector' : 'vectors'}, so the span has dimension ${r}.${discarded.length ? ` Discarded: ${discarded.map(vName).join(', ')}.` : ''}`,
    explanationTex: eForms.join(',\\quad '),
    group: 'Result',
    final: true,
    matrices: basis.map((b, i) => vectorView(`e${i + 1}`, unitVector(b), { label: eTex(i), ariaName: `Unit vector e${i + 1}`, roles: roles(['result']) })),
    annotations,
    result: { label: 'Orthonormal basis', tex: `\\{${basis.map((_, i) => eTex(i)).join(', ')}\\},\\quad r = ${r}` },
    custom: [
      ...diagramBlock(ctx, {
        arrows: basis.map((b, i) => ({ id: `u${i + 1}`, kind: 'e' as const, label: eName(i), color: colorOf(ctx, i), tip: nums(unitVector(b)) })),
        drops: [],
        angles: pairAngles(ctx, r),
        unit: true,
        anim: 'none',
        summary: `The orthonormal basis ${basis.map((_, i) => eName(i)).join(', ')} on the unit ${ctx.n === 2 ? 'circle' : 'sphere'}.`,
      }),
    ],
  };
}

export const EMPTY_BASIS_MESSAGE = 'The span is the zero space; its orthonormal basis is empty.';

function emptyStep(ctx: Ctx): Step {
  return {
    id: ctx.ids(),
    title: 'Empty basis',
    narration: EMPTY_BASIS_MESSAGE,
    explanationTex: `\\operatorname{span}\\{${ctx.res.vectors.map((_, j) => vTex(j)).join(', ')}\\} = \\{\\mathbf{0}\\},\\qquad \\text{basis} = \\varnothing`,
    group: 'Result',
    final: true,
    matrices: ctx.res.vectors.map((_, j) => vView(ctx, j, ['eliminated'])),
    annotations: [{ kind: 'callout', tone: 'info', text: EMPTY_BASIS_MESSAGE }],
    result: { label: 'Orthonormal basis', tex: '\\varnothing\\quad(\\dim = 0)' },
    custom: diagramBlock(ctx, { arrows: [], drops: [], angles: [], unit: false, anim: 'none', summary: 'All vectors are zero; there is nothing to draw.' }),
  };
}

/** Stage layout class: diagram beside (≥ 1024 px) or above the column panel. */
const withLayout = (steps: Step[]): Step[] => steps.map((s) => ({ ...s, layout: 'stage--gs' }));

/** Build every step of classical Gram–Schmidt for the given vectors. */
export function gramSchmidtSteps(vectors: Fraction[][]): ComputeResult {
  const k = vectors.length;
  const n = vectors[0]?.length ?? 0;
  if (k === 0 || n === 0) return { ok: false, message: 'Enter at least one vector with at least one entry.' };
  if (vectors.some((v) => v.length !== n)) return { ok: false, message: 'All vectors must have the same number of entries.' };
  const res = gramSchmidt(vectors);
  let extentSq = Fraction.ONE;
  for (const v of [...res.vectors, ...res.basis.map((b) => b.u), ...res.trace.flatMap((t) => t.projections.map((p) => p.vector))]) {
    const s = dot(v, v);
    if (s.gt(extentSq)) extentSq = s;
  }
  const ctx: Ctx = { ids: stepIds('gs'), n, k, res, diagram: n === 2 || n === 3, extentSq };
  const steps: Step[] = [introStep(ctx)];
  let kept = 0;
  for (const t of res.trace) {
    if (t.zeroInput) {
      steps.push(zeroStep(ctx, t));
      continue;
    }
    if (kept === 0) {
      steps.push(firstStep(ctx, t));
      kept = 1;
      continue;
    }
    for (const p of t.projections) steps.push(projectionStep(ctx, t, p, kept));
    steps.push(subtractionStep(ctx, t, kept));
    if (!t.dependent) kept++;
  }
  if (res.rank === 0) {
    steps.push(emptyStep(ctx));
    return { ok: true, steps: withLayout(steps) };
  }
  steps.push(...orthogonalSummarySteps(ctx));
  for (let i = 0; i < res.rank; i++) steps.push(normalizeStep(ctx, i));
  steps.push(verificationStep(ctx));
  steps.push(finalStep(ctx));
  return { ok: true, steps: withLayout(steps) };
}
