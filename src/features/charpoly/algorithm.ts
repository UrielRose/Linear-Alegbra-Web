/**
 * Characteristic polynomial (PRD F3, ARCHITECTURE §9 WP-3). Pure: Fractions in, Step[] out.
 *
 * Convention: p(λ) = det(A − λI). The monic form det(λI − A) = (−1)ⁿ p(λ) is shown too.
 *
 * Step phases (timeline groups):
 *   Setup     A, then A − λI (only the diagonal changes), then the determinant bars
 *   Expand    shared cofactor expansion over ℚ[λ] (cofactorExpansionSteps)
 *   Multiply  each top-level term multiplied out, colour-coded by degree (poly-table)
 *   Collect   like powers summed column by column → p(λ)
 *   Check     leading coefficient, trace and determinant sanity checks
 *   Factor    rational root theorem, one synthetic division per root, quadratic formula
 *             or the "roots not computed exactly" note for degree ≥ 3 residuals
 *   Result    both conventions, factored form, eigenvalues with multiplicities
 */
import { cofactorExpand, lambdaMatrix, PolynomialRing, type CofactorNode } from '../../core/cofactor';
import * as M from '../../core/matrix';
import type { Matrix } from '../../core/matrix';
import { factoredTex, factorRational, type Factorization, type Polynomial } from '../../core/polynomial';
import { Fraction } from '../../core/rational';
import { plusMinusTex, quadraticRootsTex, type QuadraticRoots } from '../../core/surd';
import { factorTex, matrixTex } from '../../latex/tex';
import { matrixView, op, stepIds } from '../../steps/build';
import { cofactorExpansionSteps } from '../../steps/cofactor-steps';
import type { Annotation, ComputeResult, CustomBlock, MatrixView, Role, StageItem, Step } from '../../steps/types';

type RolePick = (i: number, j: number) => Role[] | undefined;

// ---------------------------------------------------------------------------
// Analysis
// ---------------------------------------------------------------------------

export interface CharPolyAnalysis {
  /** det(A − λI) */
  poly: Polynomial;
  /** det(λI − A) = (−1)ⁿ p(λ) */
  monic: Polynomial;
  factorization: Factorization;
  eigenvalues: { value: Fraction; multiplicity: number }[];
  trace: Fraction;
  det: Fraction;
  triangular: boolean;
  /**
   * gcd(p, p′) = 1: no repeated roots over ℂ. Drives the "diagonalizable over ℂ" note
   * (PM decision A-4; same rule as the Jordan page, which uses `isSquareFree` too).
   */
  squareFree: boolean;
}

/** PM decision A-4: shown exactly when p(λ) is squarefree. */
export const COMPLEX_DIAGONALIZABLE_NOTE =
  'p(λ) has no repeated roots (it is squarefree: gcd(p, p′) = 1), so its n roots are distinct and A is diagonalizable over ℂ.';

export function analyzeCharPoly(a: Matrix): CharPolyAnalysis {
  const n = a.length;
  const poly = cofactorExpand(lambdaMatrix(a), PolynomialRing).det;
  const monic = poly.scale(n % 2 === 0 ? 1 : -1);
  const factorization = factorRational(poly);
  return {
    poly,
    monic,
    factorization,
    eigenvalues: factorization.roots.map((r) => ({ value: r.value, multiplicity: r.multiplicity })),
    trace: M.trace(a),
    det: M.determinant(a),
    triangular: M.isUpperTriangular(a) || M.isLowerTriangular(a),
    squareFree: poly.isSquareFree(),
  };
}

/**
 * Poly-table data: one row per power of λ (descending, from the highest degree present
 * down to the constant), with the coefficient contributed by each term and the column sum.
 */
export function termTable(terms: Polynomial[]): { degree: number; coeffs: Fraction[]; sum: Fraction }[] {
  const top = Math.max(0, ...terms.map((t) => t.degree()));
  const out: { degree: number; coeffs: Fraction[]; sum: Fraction }[] = [];
  for (let d = top; d >= 0; d--) {
    const coeffs = terms.map((t) => t.coeff(d));
    out.push({ degree: d, coeffs, sum: coeffs.reduce((s, c) => s.add(c), Fraction.ZERO) });
  }
  return out;
}

// ---------------------------------------------------------------------------
// TeX / speech helpers
// ---------------------------------------------------------------------------

const LAMBDA = '\\lambda';

/** λ^k as TeX: 1, λ, λ^{k}. */
function powerTex(k: number): string {
  return k === 0 ? '1' : k === 1 ? LAMBDA : `${LAMBDA}^{${k}}`;
}

/** c·λ^k as TeX with its own sign: "-3\lambda^{2}", "\lambda", "\frac{1}{2}". */
export function monomialTex(c: Fraction, k: number): string {
  const sign = c.isNegative() ? '-' : '';
  const a = c.abs();
  if (k === 0) return `${sign}${a.toTex()}`;
  return `${sign}${a.isOne() ? '' : a.toTex()}${powerTex(k)}`;
}

/** Wrap TeX in the degree colour class (paired with degree columns in the poly-table). */
export function degreeTex(k: number, body: string): string {
  return `\\htmlClass{tex-poly-${k}}{${body}}`;
}

/** Polynomial in descending powers with each monomial coloured by its degree. */
export function coloredPolyTex(p: Polynomial): string {
  if (p.isZero()) return '0';
  let out = '';
  for (let k = p.degree(); k >= 0; k--) {
    const c = p.coeff(k);
    if (c.isZero()) continue;
    const body = monomialTex(c.abs(), k);
    if (out === '') out = c.isNegative() ? `-${degreeTex(k, body)}` : degreeTex(k, body);
    else out += c.isNegative() ? ` - ${degreeTex(k, body)}` : ` + ${degreeTex(k, body)}`;
  }
  return out;
}

/** (λ − r) as TeX; λ for r = 0. */
function linearFactorTex(r: Fraction): string {
  if (r.isZero()) return LAMBDA;
  return `(${LAMBDA} ${r.isNegative() ? '+' : '-'} ${r.abs().toTex()})`;
}

function linearFactorSpeech(r: Fraction): string {
  if (r.isZero()) return 'lambda';
  return `lambda ${r.isNegative() ? 'plus' : 'minus'} ${r.abs().toSpeech()}`;
}

/** (−1)ⁿ as display text (U+2212 minus). */
function signPowerText(n: number): string {
  return n % 2 === 0 ? '1' : '−1';
}

function quadraticSpeech(r: QuadraticRoots): string {
  if (r.kind === 'rational') return r.roots.map((x) => x.toSpeech()).join(' and ');
  const q = r.q.coef.abs();
  const rad = r.q.rad;
  const qWords = `${q.isOne() ? '' : `${q.toSpeech()} times `}${rad === 1n ? (r.kind === 'complex' ? 'i' : '1') : `the square root of ${rad}${r.kind === 'complex' ? ' times i' : ''}`}`;
  return r.p.isZero() ? `plus or minus ${qWords}` : `${r.p.toSpeech()} plus or minus ${qWords}`;
}

/** Up to `max` positive candidates as "\pm 1, \pm 2, …". */
function candidatesTex(cands: Fraction[], max = 16): string {
  const pos = cands.filter((c) => !c.isNegative() && !c.isZero());
  const shown = pos.slice(0, max).map((c) => `\\pm ${c.toTex()}`);
  if (pos.length > max) shown.push(`\\ldots\\ (${pos.length * 2}\\text{ in all})`);
  return shown.join(',\\ ');
}

const ORD = (i: number): number => i + 1;

// ---------------------------------------------------------------------------
// Poly-table custom block (rendered by renderers.ts)
// ---------------------------------------------------------------------------

export interface PolyTableRow {
  /** KaTeX label of the term, e.g. "+a_{11}M_{11}". */
  label: string;
  /** TeX of the monomial in each degree column (null = empty cell). */
  cells: (string | null)[];
  state: 'done' | 'current' | 'pending';
}

export interface PolyTableData {
  caption: string;
  /** Degrees of the columns, descending. */
  degrees: number[];
  rows: PolyTableRow[];
  /** Column sums (TeX per degree) once collected, else null. */
  sum: string[] | null;
}

interface TopTerm {
  label: string;
  labelSpeech: string;
  productTex: string;
  productSpeech: string;
  value: Polynomial;
  /** Cells of A − λI used by the term (pivot highlight). */
  cells: [number, number][];
}

/** The top-level terms of det(A − λI) as polynomials (n ≥ 2). */
function topTerms(root: CofactorNode<Polynomial>): TopTerm[] {
  if (root.method === '2x2') {
    const [[a, b], [c, d]] = root.matrix as [[Polynomial, Polynomial], [Polynomial, Polynomial]];
    return [
      {
        label: 'a_{11}a_{22}',
        labelSpeech: 'the main diagonal product',
        productTex: `${factorTex(a.toTex())}\\cdot ${factorTex(d.toTex())}`,
        productSpeech: `${a.toSpeech()}, times ${d.toSpeech()}`,
        value: a.mul(d),
        cells: [
          [0, 0],
          [1, 1],
        ],
      },
      {
        label: '-a_{12}a_{21}',
        labelSpeech: 'minus the other diagonal product',
        productTex: `-${factorTex(b.toTex())}\\cdot ${factorTex(c.toTex())}`,
        productSpeech: `minus ${b.toSpeech()}, times ${c.toSpeech()}`,
        value: b.mul(c).neg(),
        cells: [
          [0, 1],
          [1, 0],
        ],
      },
    ];
  }
  return root.terms
    .filter((t) => !t.skipped)
    .map((t) => {
      const ij = `${ORD(t.i)}${ORD(t.j)}`;
      const s = t.sign === 1 ? '+' : '-';
      const detTex = t.minorNode!.det.toTex();
      return {
        label: `${s}a_{${ij}}M_{${ij}}`,
        labelSpeech: `the term for row ${ORD(t.i)}, column ${ORD(t.j)}`,
        productTex: `${s}\\,${factorTex(t.entry.toTex())}\\cdot ${factorTex(detTex)}`,
        productSpeech: `${t.sign === 1 ? 'plus' : 'minus'} ${t.entry.toSpeech()}, times ${t.minorNode!.det.toSpeech()}`,
        value: t.value,
        cells: [[t.i, t.j]],
      };
    });
}

function polyTableBlock(terms: TopTerm[], degrees: number[], upTo: number, collected: Polynomial | null): CustomBlock {
  const data: PolyTableData = {
    caption: 'Terms of the expansion sorted into columns by power of lambda',
    degrees,
    rows: terms.map((t, r) => ({
      label: t.label,
      cells: degrees.map((k) => {
        if (r > upTo) return null;
        const c = t.value.coeff(k);
        return c.isZero() ? null : monomialTex(c, k);
      }),
      state: r < upTo ? 'done' : r === upTo ? 'current' : 'pending',
    })),
    sum: collected ? degrees.map((k) => monomialTex(collected.coeff(k), k)) : null,
  };
  return { key: 'poly-table', kind: 'poly-table', data };
}

// ---------------------------------------------------------------------------
// Steps
// ---------------------------------------------------------------------------

const DET_TEX = '\\det(A - \\lambda I)';
const DET_SPEECH = 'the determinant of A minus lambda I';
const LAMBDA_LABEL = 'A - \\lambda I';
const LAMBDA_ARIA = 'Matrix A minus lambda I';

export function charPolySteps(a: Matrix): ComputeResult {
  const n = a.length;
  if (n === 0 || a.some((r) => r.length !== n)) {
    return { ok: false, message: 'The characteristic polynomial needs a square matrix.', detail: 'Use the size stepper to make A square (n×n).' };
  }
  if (n > 5) return { ok: false, message: 'Matrices up to 5×5 are supported.', detail: 'Reduce the size of A to at most 5×5.' };

  const ids = stepIds('cp');
  const an = analyzeCharPoly(a);
  const lam = lambdaMatrix(a);
  const root = cofactorExpand(lam, PolynomialRing);
  const { poly, monic, factorization: fz } = an;
  const steps: Step[] = [];

  const aView = (roles?: RolePick): MatrixView =>
    matrixView('A', a, { label: 'A', ariaName: 'Matrix A', ...(roles ? { roles } : {}) });
  const lamView = (opts: { det?: boolean; roles?: RolePick } = {}): MatrixView =>
    matrixView('A', lam, {
      label: opts.det ? DET_TEX : LAMBDA_LABEL,
      ariaName: LAMBDA_ARIA,
      size: 'wide',
      decoration: opts.det ? 'det-bars' : 'brackets',
      ...(opts.roles ? { roles: opts.roles } : {}),
    });
  const diag: RolePick = (i, j) => (i === j ? ['changed'] : undefined);

  const triangularNote: Annotation[] = an.triangular
    ? [{ kind: 'callout', tone: 'info', text: 'A is triangular, so A − λI is triangular too: its determinant is the product of the diagonal entries, and the eigenvalues are exactly the diagonal entries of A.' }]
    : [];

  // ---- Setup -------------------------------------------------------------------
  steps.push({
    id: ids(),
    group: 'Setup',
    title: 'Start with A',
    narration: `This is the ${n} by ${n} matrix A. Its characteristic polynomial is p of lambda equals the determinant of A minus lambda I. Its roots are the eigenvalues of A.`,
    explanation: 'The characteristic polynomial is p(λ) = det(A − λI). Its roots are the eigenvalues of A: the numbers λ for which A − λI is singular.',
    explanationTex: `\\begin{gathered} A = ${matrixTex(a)} \\\\ p(\\lambda) = ${DET_TEX} \\end{gathered}`,
    matrices: [aView()],
    annotations: triangularNote,
  });

  const lambdaI: MatrixView = matrixView(
    'LI',
    Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 'λ' : '0'))),
    { label: '\\lambda I', ariaName: 'Matrix lambda I', roles: (i, j) => (i === j ? ['pivot'] : ['zero']) },
  );
  for (const row of lambdaI.cells) for (const c of row) if (c.value === 'λ') c.speech = 'lambda';
  steps.push({
    id: ids(),
    group: 'Setup',
    title: 'Subtract λ on the diagonal',
    narration: `Lambda I is the identity matrix scaled by lambda: lambda on the diagonal and 0 everywhere else. Subtracting it from A only changes the ${n} diagonal entries.`,
    explanation: 'λI has [[pivot:λ on the diagonal]] and 0 elsewhere, so subtracting it from A changes only the diagonal entries.',
    explanationTex: `A - \\lambda I = ${matrixTex(a)} - ${matrixTex(Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? LAMBDA : '0'))))}`,
    matrices: [aView((i, j) => (i === j ? ['current'] : undefined)), op('minus', '−'), lambdaI],
  });

  steps.push({
    id: ids(),
    group: 'Setup',
    title: 'Form A − λI',
    narration: `Each diagonal entry a i i becomes a i i minus lambda. The ${n * n - n} off-diagonal entries are unchanged.`,
    explanation: `The [[changed:diagonal entries]] become aᵢᵢ − λ. The other ${n * n - n} entries are copied unchanged.`,
    explanationTex: `A - \\lambda I = ${matrixTex(lam)}`,
    matrices: [lamView({ roles: diag })],
    why: 'An eigenvector v satisfies Av = λv, i.e. (A − λI)v = 0 with v ≠ 0. That only happens when A − λI is singular, which means det(A − λI) = 0.',
  });

  steps.push({
    id: ids(),
    group: 'Setup',
    title: 'Take the determinant',
    narration: `Now take the determinant of A minus lambda I. The entries are polynomials in lambda, so the determinant is a polynomial of degree ${n}.`,
    explanation: `The brackets become determinant bars. With entries in λ, the result is a polynomial of degree ${n}: the characteristic polynomial.`,
    explanationTex: `p(\\lambda) = ${DET_TEX} = ${matrixTex(lam, 'vmatrix')}`,
    matrices: [lamView({ det: true })],
  });

  // ---- Expand (shared cofactor generator) --------------------------------------
  const expansion = cofactorExpansionSteps(root, { ids, matrixKey: 'A', detTex: DET_TEX, detSpeech: DET_SPEECH, group: 'Expand', size: 'wide' }).map((s) => ({
    ...s,
    matrices: s.matrices.map((item): StageItem => (item.key === 'A' && 'cells' in item ? { ...item, label: DET_TEX, ariaName: LAMBDA_ARIA } : item)),
  }));
  steps.push(...expansion);

  // ---- Multiply out & collect ---------------------------------------------------
  if (n >= 2) {
    const terms = topTerms(root);
    const degrees = Array.from({ length: n + 1 }, (_, i) => n - i);
    terms.forEach((t, r) => {
      steps.push({
        id: ids(),
        group: 'Multiply out',
        title: `Multiply out term ${r + 1} of ${terms.length}`,
        narration: `Multiply out ${t.labelSpeech}: ${t.productSpeech}, equals ${t.value.toSpeech()}. Each power of lambda goes into its own column.`,
        explanation: 'Expand the product and sort its pieces by power of λ: each colour and column is one power, so like terms line up.',
        explanationTex: `${t.productTex} = ${coloredPolyTex(t.value)}`,
        matrices: [lamView({ det: true, roles: (i, j) => (t.cells.some(([x, y]) => x === i && y === j) ? ['current'] : undefined) })],
        custom: [polyTableBlock(terms, degrees, r, null)],
      });
    });
    const table = termTable(terms.map((t) => t.value));
    // "(4 - 1)" style grouping per power: one signed piece per non-empty column.
    const pieces = table
      .filter((row) => row.coeffs.some((c) => !c.isZero()))
      .map((row) => {
        const nz = row.coeffs.filter((c) => !c.isZero());
        if (nz.length === 1) {
          const c = nz[0]!;
          return { neg: c.isNegative(), tex: degreeTex(row.degree, monomialTex(c.abs(), row.degree)) };
        }
        const inner = nz.map((c, i) => (i === 0 ? c.toTex() : c.isNegative() ? `- ${c.abs().toTex()}` : `+ ${c.toTex()}`)).join(' ');
        return { neg: false, tex: degreeTex(row.degree, `(${inner})${row.degree === 0 ? '' : powerTex(row.degree)}`) };
      });
    const sumsTex = pieces.map((p, i) => (i === 0 ? `${p.neg ? '-' : ''}${p.tex}` : `${p.neg ? '-' : '+'} ${p.tex}`)).join(' ') || '0';
    steps.push({
      id: ids(),
      group: 'Collect',
      title: 'Collect like terms',
      narration: `Add each column. The characteristic polynomial is p of lambda equals ${poly.toSpeech()}.`,
      explanation: 'Add down each column: all terms with the same power of λ combine into one coefficient. Written in descending powers, this is p(λ).',
      explanationTex: pieces.length > 0 && table.every((row) => row.coeffs.filter((c) => !c.isZero()).length <= 1) ? `p(\\lambda) = ${coloredPolyTex(poly)}` : `p(\\lambda) = ${sumsTex} = ${coloredPolyTex(poly)}`,
      matrices: [lamView({ det: true })],
      custom: [polyTableBlock(terms, degrees, terms.length, poly)],
      result: { label: 'Characteristic polynomial', tex: `p(\\lambda) = ${poly.toTex()}` },
    });
  }

  // ---- Sanity checks ---------------------------------------------------------------
  const lead = poly.coeff(n);
  const next = poly.coeff(n - 1);
  const constant = poly.coeff(0);
  const expectedNext = an.trace.mul(n % 2 === 1 ? 1 : -1); // (−1)^{n−1} tr A
  const ok1 = lead.equals(n % 2 === 0 ? 1 : -1);
  const ok2 = next.equals(expectedNext);
  const ok3 = constant.equals(an.det);
  const mark = (ok: boolean): string => (ok ? '\\ \\checkmark' : '\\ \\times');
  const trTex = `\\operatorname{tr}A = ${a.map((_, i) => factorTex(a[i]![i]!.toTex())).join(' + ')} = ${an.trace.toTex()}`;
  steps.push({
    id: ids(),
    group: 'Check',
    title: 'Sanity checks: trace and determinant',
    narration: `Three quick checks. The coefficient of lambda to the ${n} is ${lead.toSpeech()}, as it must be. The coefficient of lambda to the ${n - 1} is ${next.toSpeech()}, which matches plus or minus the trace of A, ${an.trace.toSpeech()}. The constant term ${constant.toSpeech()} equals the determinant of A.`,
    explanation: `The [[current:diagonal]] adds up to the trace. The λ${n > 1 ? `ⁿ⁻¹` : '⁰'} coefficient must be (−1)ⁿ⁻¹·tr(A), and setting λ = 0 shows the constant term must be det(A).`,
    explanationTex: [
      `\\lambda^{${n}}: ${lead.toTex()} = (-1)^{${n}}${mark(ok1)}`,
      `\\lambda^{${n - 1}}: ${next.toTex()} = (-1)^{${n - 1}}\\operatorname{tr}A${mark(ok2)}`,
      `\\lambda^{0}: ${constant.toTex()} = p(0) = \\det A${mark(ok3)}`,
    ].join(' \\\\ ').replace(/^/, '\\begin{gathered} ').concat(' \\end{gathered}'),
    matrices: [aView((i, j) => (i === j ? ['current'] : undefined))],
    annotations: [
      { kind: 'chip', tone: ok1 ? 'result' : 'warning', label: 'Leading', tex: `${monomialTex(lead, n)} = (-1)^{${n}}${powerTex(n)}${mark(ok1)}` },
      { kind: 'chip', tone: ok2 ? 'result' : 'warning', label: 'Trace', tex: `${trTex}${mark(ok2)}` },
      { kind: 'chip', tone: ok3 ? 'result' : 'warning', label: 'Determinant', tex: `\\det A = ${an.det.toTex()} = p(0)${mark(ok3)}` },
    ],
    result: { label: 'Checks', tex: `\\text{3 of 3 passed}` },
  });
  if (!(ok1 && ok2 && ok3)) {
    // Defensive: cannot happen with exact arithmetic, but never show a wrong "3 of 3".
    steps[steps.length - 1]!.result = { label: 'Checks', tex: `\\text{${[ok1, ok2, ok3].filter(Boolean).length} of 3 passed}` };
  }

  // ---- Factor ------------------------------------------------------------------------
  const sign = signPowerText(n);
  const zeroRoots = fz.trace.filter((t) => t.root.isZero()).length;
  const monicHeaders = (deg: number): string[] => Array.from({ length: deg + 1 }, (_, i) => powerTex(deg - i));
  const coeffRow = (p: Polynomial): Fraction[] => Array.from({ length: p.degree() + 1 }, (_, i) => p.coeff(p.degree() - i));
  const topKey = (j: number): string => `syn-top:${j}`;

  let factorIntro: string;
  let factorIntroSpeech: string;
  if (n === 1) {
    factorIntro = 'A linear polynomial has exactly one root.';
    factorIntroSpeech = 'A polynomial of degree 1 has exactly one root.';
  } else if (fz.candidates !== null && fz.candidates.length === 0) {
    factorIntro = 'The constant term is 0, so λ = 0 is a root; we divide it out until nothing is left.';
    factorIntroSpeech = 'The constant term is 0, so lambda equals 0 is a root. We divide it out until nothing is left.';
  } else if (fz.candidates === null) {
    factorIntro = 'By the rational root theorem, any rational root is ±p/q with p dividing the constant term and q the leading coefficient (after clearing denominators). There are too many candidates to list, so we test them in increasing order.';
    factorIntroSpeech = 'By the rational root theorem, every rational root is a divisor of the constant term over a divisor of the leading coefficient. There are many candidates; we test them in increasing order.';
  } else {
    factorIntro = `${zeroRoots > 0 ? `The constant term is 0, so λ = 0 is a root${zeroRoots > 1 ? ' (several times)' : ''}; we divide it out first. ` : ''}By the rational root theorem, any rational root is ±p/q with p dividing the constant term and q dividing the leading coefficient (after clearing denominators). Each root found is divided out by synthetic division.`;
    factorIntroSpeech = `${zeroRoots > 0 ? 'The constant term is 0, so lambda equals 0 is a root. ' : ''}By the rational root theorem, every rational root is a divisor of the constant term over a divisor of the leading coefficient. We test the candidates in increasing order.`;
  }
  const candTex = fz.candidates && fz.candidates.length > 0 ? `\\\\ \\text{candidates: } ${candidatesTex(fz.candidates)}` : '';
  steps.push({
    id: ids(),
    group: 'Factor',
    title: 'Look for rational roots',
    narration: `To factor, use the monic form: the determinant of lambda I minus A equals ${monic.toSpeech()}. It has the same roots as p. ${factorIntroSpeech}`,
    explanation: `Factor the monic form det(λI − A) = (−1)ⁿ·p(λ): it has the same roots. ${factorIntro}`,
    explanationTex: `\\begin{gathered} \\det(\\lambda I - A) = ${n % 2 === 0 ? '' : '-'}p(\\lambda) = ${monic.toTex()} ${candTex} \\end{gathered}`,
    matrices: [matrixView('syn', [coeffRow(monic)], { label: '\\det(\\lambda I - A)', ariaName: 'Coefficients of the monic polynomial', decoration: 'none', columnHeaders: monicHeaders(n), key: (_i, j) => topKey(j) })],
    annotations: triangularNote,
  });

  const foundTex: string[] = [];
  fz.trace.forEach((t, k) => {
    const d = t.division;
    const len = d.top.length;
    const prevKey = (j: number): string => (k === 0 ? topKey(j) : `syn-b${k - 1}:${j}`);
    const values: string[][] = [
      d.top.map((c) => c.toDisplay()),
      d.middle.map((c) => (c ? c.toDisplay() : '')),
      d.bottom.map((c) => c.toDisplay()),
    ];
    const view = matrixView('syn', values, {
      label: `\\text{divide by } ${linearFactorTex(t.root)}`,
      ariaName: `Synthetic division by lambda ${t.root.isZero() ? '' : t.root.isNegative() ? 'plus ' + t.root.abs().toSpeech() : 'minus ' + t.root.toSpeech()}`.trim(),
      decoration: 'none',
      columnHeaders: monicHeaders(len - 1),
      key: (i, j) => (i === 0 ? prevKey(j) : i === 1 ? `syn-m${k}:${j}` : `syn-b${k}:${j}`),
      roles: (i, j) => (i === 2 ? (j === len - 1 ? ['zero'] : ['result']) : i === 1 && j > 0 ? ['operand'] : undefined),
      tag: (i, j) => (i === 2 && j === len - 1 ? 'remainder' : undefined),
    });
    // Empty middle cell: speak it as "blank".
    const blank = view.cells[1]?.[0];
    if (blank) blank.speech = 'blank';
    foundTex.push(linearFactorTex(t.root));
    const rest = d.quotient;
    const soFar = `${foundTex.join('')}${rest.degree() > 0 ? `\\left(${rest.toTex()}\\right)` : ''}`;
    const isZero = t.root.isZero();
    steps.push({
      id: ids(),
      group: 'Factor',
      title: `Root λ = ${t.root.toDisplay()}: divide it out`,
      narration: `${isZero ? 'The constant term is 0, so lambda equals 0 is a root.' : `Test lambda equals ${t.root.toSpeech()}: the polynomial evaluates to 0, so it is a root.`} Synthetic division by ${linearFactorSpeech(t.root)} leaves remainder 0 and the quotient ${rest.toSpeech()}.`,
      explanation: `${isZero ? 'The constant term is 0, so λ = 0 is a root.' : `Plugging in λ = ${t.root.toDisplay()} gives 0, so it is a root.`} Synthetic division: bring the first coefficient down, then repeatedly [[operand:multiply by ${t.root.toDisplay()}]] and add. The last entry is the remainder, 0.`,
      explanationTex: `${t.poly.toTex()} = ${linearFactorTex(t.root)}${rest.isConstant() ? `\\cdot ${factorTex(rest.toTex())}` : `\\left(${rest.toTex()}\\right)`}`,
      matrices: [view],
      result: { label: 'Factored so far', tex: `\\det(\\lambda I - A) = ${soFar}` },
    });
  });

  const residual = fz.residual;
  const finalStage = (): MatrixView =>
    matrixView('syn', [coeffRow(residual)], {
      label: '\\text{remaining factor}',
      ariaName: 'Coefficients of the remaining factor',
      decoration: 'none',
      columnHeaders: monicHeaders(residual.degree()),
      key: (_i, j) => (fz.trace.length === 0 ? topKey(j) : `syn-b${fz.trace.length - 1}:${j}`),
      roles: () => ['current'],
    });
  if (residual.degree() === 2 && fz.residualQuadratic) {
    const b = residual.coeff(1);
    const c = residual.coeff(0);
    const disc = b.mul(b).sub(c.mul(4));
    const q = fz.residualQuadratic;
    steps.push({
      id: ids(),
      group: 'Factor',
      title: 'Quadratic formula for the rest',
      narration: `The remaining factor ${residual.toSpeech()} has no rational roots. The quadratic formula gives the discriminant ${disc.toSpeech()}, so the roots are ${q.kind === 'complex' ? 'complex: ' : 'irrational: '}${quadraticSpeech(q)}.`,
      explanation: `The quadratic factor has no rational roots. The quadratic formula gives them exactly: the discriminant b² − 4c is ${disc.isNegative() ? 'negative, so the two roots are complex conjugates' : 'not a perfect square, so the two roots are irrational'}. No decimals: the roots stay in exact surd form.`,
      explanationTex: `\\begin{gathered} ${residual.toTex()} = 0 \\\\ \\Delta = ${factorTex(b.toTex())}^{2} - 4\\cdot ${factorTex(c.toTex())} = ${disc.toTex()} \\\\ ${quadraticRootsTex(q)} \\end{gathered}`,
      matrices: [finalStage()],
      result: { label: 'Roots of the quadratic', tex: quadraticRootsTex(q) },
    });
  } else if (residual.degree() >= 3) {
    steps.push({
      id: ids(),
      group: 'Factor',
      title: 'No rational roots left',
      narration: `None of the candidates is a root of ${residual.toSpeech()}. This factor has no rational roots; its roots are not computed exactly.`,
      explanation: `No candidate is a root of the remaining degree-${residual.degree()} factor. No rational roots; roots not computed exactly. Its roots are real or complex numbers that cannot be found with the rational root theorem.`,
      explanationTex: `${residual.toTex()}\\ \\text{has no rational roots}`,
      matrices: [finalStage()],
      annotations: [{ kind: 'callout', tone: 'info', text: 'No rational roots; roots not computed exactly. Finding roots of irreducible factors of degree 3 or more is out of scope.' }],
    });
  }

  // ---- Result ------------------------------------------------------------------------
  const eigenParts: string[] = an.eigenvalues.map((e) => `${LAMBDA} = ${e.value.toTex()}${e.multiplicity > 1 ? `\\ (\\times ${e.multiplicity})` : ''}`);
  if (residual.degree() === 2 && fz.residualQuadratic) eigenParts.push(quadraticRootsTex(fz.residualQuadratic));
  else if (residual.degree() >= 3) eigenParts.push(`\\text{roots of } ${residual.toTex()}\\ \\text{(not computed exactly)}`);
  const eigenSpeech: string[] = an.eigenvalues.map((e) => `${e.value.toSpeech()}${e.multiplicity > 1 ? ` with multiplicity ${e.multiplicity}` : ''}`);
  if (residual.degree() === 2 && fz.residualQuadratic) eigenSpeech.push(quadraticSpeech(fz.residualQuadratic));
  else if (residual.degree() >= 3) eigenSpeech.push(`the roots of ${residual.toSpeech()}, not computed exactly`);

  const factored = factoredTex(fz);
  const chips: Annotation[] = an.eigenvalues.map((e, i) => ({
    kind: 'chip',
    tone: 'result',
    label: `Eigenvalue ${i + 1}`,
    tex: `${LAMBDA}_{${i + 1}} = ${e.value.toTex()}${e.multiplicity > 1 ? `\\ (\\text{alg. mult. } ${e.multiplicity})` : ''}`,
  }));
  if (residual.degree() === 2 && fz.residualQuadratic) {
    const q = fz.residualQuadratic;
    chips.push({ kind: 'chip', tone: 'result', label: q.kind === 'complex' ? 'Complex pair' : 'Irrational pair', tex: q.kind === 'rational' ? quadraticRootsTex(q) : `${LAMBDA} = ${plusMinusTex(q.p, q.q, q.kind === 'complex')}` });
  }
  steps.push({
    id: ids(),
    group: 'Result',
    title: 'Characteristic polynomial and eigenvalues',
    narration: `Result: p of lambda equals ${poly.toSpeech()}. The other convention, the determinant of lambda I minus A, equals ${monic.toSpeech()}; the two differ by the factor minus 1 to the power ${n}. Eigenvalues: ${eigenSpeech.join('; ') || 'none'}.`,
    explanation: `p(λ) = det(A − λI) in expanded and factored form. Some books use det(λI − A) instead; it differs by the factor (−1)ⁿ = ${sign} and has the same roots.${an.triangular ? ' A is triangular, so the eigenvalues are its diagonal entries.' : ''}`,
    explanationTex: `\\begin{gathered} p(\\lambda) = ${DET_TEX} = ${poly.toTex()} = ${factored} \\\\ \\det(\\lambda I - A) = (-1)^{${n}}\\,p(\\lambda) = ${monic.toTex()} \\end{gathered}`,
    matrices: [aView((i, j) => (an.triangular && i === j ? ['result'] : undefined))],
    annotations: [
      ...chips,
      ...triangularNote,
      ...(residual.degree() >= 3 ? [{ kind: 'callout', tone: 'info', text: 'No rational roots; roots not computed exactly for the remaining factor.' } as Annotation] : []),
      ...(an.squareFree ? [{ kind: 'callout', tone: 'success', text: COMPLEX_DIAGONALIZABLE_NOTE } as Annotation] : []),
    ],
    result: { label: 'Eigenvalues', tex: eigenParts.length ? eigenParts.join(',\\quad ') : '\\text{none}' },
    why: 'Two conventions are common: det(A − λI), used here, has leading coefficient (−1)ⁿ; det(λI − A) is monic (leading coefficient 1). They differ by the factor (−1)ⁿ, so they have exactly the same roots, the eigenvalues.',
    final: true,
  });

  return { ok: true, steps };
}
