/**
 * WP-2 Determinant (PRD F1, DESIGN §3.2). Pure: Fractions in → ComputeResult (Step[]) out.
 *
 * Methods:
 * - Row reduction (default): Gaussian elimination to upper-triangular form using only row
 *   swaps and "add a multiple of another row" (never scaling), so only swaps change the
 *   determinant. Stops at the first column without a pivot (singular, det = 0).
 * - Cofactor expansion (n ≤ 4): Laplace expansion via the shared `cofactorExpand` +
 *   `cofactorExpansionSteps`, along the line with the most zeros or a user-chosen line.
 * - n = 2: both methods show the ad − bc formula. n = 1: a single step.
 */
import { cofactorExpand, chooseExpansionLine, RationalRing, type ExpansionLine } from '../../core/cofactor';
import { Fraction } from '../../core/rational';
import { at, clone, isSquare, type Matrix } from '../../core/matrix';
import { applyRowOp, type RowOp } from '../../core/rref';
import { factorTex, matrixTex, roleTex, rowOpSpeech, rowOpTex } from '../../latex/tex';
import { matrixView, stepIds } from '../../steps/build';
import { cofactorExpansionSteps } from '../../steps/cofactor-steps';
import { rowCellKey } from '../../steps/rowop-steps';
import type { Annotation, ComputeResult, Role, Step } from '../../steps/types';

export type { ExpansionLine } from '../../core/cofactor';

export type DetMethod = 'row' | 'cofactor';

export interface DeterminantOptions {
  method: DetMethod;
  /** Cofactor expansion line: automatic (most zeros) or an explicit row / column (0-based). */
  line: 'auto' | ExpansionLine;
}

export interface EliminationOp {
  op: RowOp;
  pivot: { row: number; col: number };
  before: Fraction[][];
  after: Fraction[][];
}

export interface EliminationTrace {
  ops: EliminationOp[];
  /** Matrix after the last op (upper-triangular unless a pivot was missing). */
  upper: Fraction[][];
  /** Number of row swaps s; det A = (−1)^s · ∏ uᵢᵢ. */
  swaps: number;
  det: Fraction;
  /** First column (0-based) with no non-zero pivot candidate, or null. */
  singularColumn: number | null;
}

/** Largest size for cofactor expansion (PRD F1: 5×5 has 120 terms). */
export const MAX_COFACTOR_SIZE = 4;
export const MAX_SIZE = 5;

export const COFACTOR_LIMIT_MESSAGE = 'Cofactor expansion is limited to 4×4: a 5×5 expansion has 120 terms. Use row reduction for 5×5 matrices.';

/**
 * Gaussian elimination without scaling (PRD F1). For each column j: the pivot is the first
 * row i ≥ j with a non-zero entry (swap if i ≠ j); then every row below with a non-zero
 * entry in column j gets R_k ← R_k − (a_kj / a_jj)·R_j. Stops at a missing pivot.
 */
export function eliminate(a: Matrix): EliminationTrace {
  const n = a.length;
  let m = clone(a);
  const ops: EliminationOp[] = [];
  let swaps = 0;
  let singularColumn: number | null = null;
  const doOp = (op: RowOp, pivot: { row: number; col: number }): void => {
    const after = applyRowOp(m, op);
    ops.push({ op, pivot, before: m, after });
    m = after;
  };
  for (let j = 0; j < n; j++) {
    let p = j;
    while (p < n && at(m, p, j).isZero()) p++;
    if (p === n) {
      singularColumn = j;
      break;
    }
    const pivot = { row: j, col: j };
    if (p !== j) {
      doOp({ kind: 'swap', i: j, j: p }, pivot);
      swaps++;
    }
    for (let k = j + 1; k < n; k++) {
      const v = at(m, k, j);
      if (v.isZero()) continue;
      doOp({ kind: 'add', target: k, source: j, factor: v.div(at(m, j, j)).neg() }, pivot);
    }
  }
  let det = Fraction.ZERO;
  if (singularColumn === null) {
    det = swaps % 2 === 0 ? Fraction.ONE : Fraction.MINUS_ONE;
    for (let i = 0; i < n; i++) det = det.mul(at(m, i, i));
  }
  return { ops, upper: m, swaps, det, singularColumn };
}

/** "auto" | "r1".."r5" | "c1".."c5" → line (0-based). Anything else → "auto". */
export function parseLineOption(value: string): 'auto' | ExpansionLine {
  const m = /^([rc])([1-5])$/.exec(value.trim().toLowerCase());
  if (!m) return 'auto';
  return { kind: m[1] === 'r' ? 'row' : 'col', index: Number(m[2]) - 1 };
}

/** Inverse of parseLineOption. */
export function formatLineOption(line: 'auto' | ExpansionLine): string {
  return line === 'auto' ? 'auto' : `${line.kind === 'row' ? 'r' : 'c'}${line.index + 1}`;
}

// ---- shared helpers --------------------------------------------------------------------

const lineName = (l: ExpansionLine): string => `${l.kind === 'row' ? 'row' : 'column'} ${l.index + 1}`;
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

function zeroLines(a: Matrix): { rows: number[]; cols: number[] } {
  const n = a.length;
  const rows: number[] = [];
  const cols: number[] = [];
  for (let i = 0; i < n; i++) if (a[i]!.every((x) => x.isZero())) rows.push(i);
  for (let j = 0; j < n; j++) if (a.every((r) => r[j]!.isZero())) cols.push(j);
  return { rows, cols };
}

/** Plain sentence naming why det = 0 is obvious (zero row / column), or null. */
function zeroLineReason(a: Matrix): string | null {
  const { rows, cols } = zeroLines(a);
  if (rows.length === a.length) return 'Every entry of A is 0, so det A = 0.';
  if (rows.length > 0) return `Row ${rows[0]! + 1} of A is all zeros, so det A = 0: expanding along that row gives only zero terms.`;
  if (cols.length > 0) return `Column ${cols[0]! + 1} of A is all zeros, so det A = 0: expanding along that column gives only zero terms.`;
  return null;
}

function verdictCallout(det: Fraction): Annotation {
  return det.isZero()
    ? { kind: 'callout', tone: 'warning', text: 'Singular: det A = 0, so A has no inverse and its rows are linearly dependent.' }
    : { kind: 'callout', tone: 'success', text: 'Invertible: det A ≠ 0, so A has an inverse and its rows are linearly independent.' };
}

function verdictWord(det: Fraction): string {
  return det.isZero() ? 'singular' : 'invertible';
}

function finalStep(id: string, a: Matrix, det: Fraction, extra: { why?: string; reason?: string | null; key?: (i: number, j: number) => string; tex?: string; roles?: (i: number, j: number) => Role[] | undefined } = {}): Step {
  const word = verdictWord(det);
  const reason = extra.reason ? ` ${extra.reason}` : '';
  const step: Step = {
    id,
    title: det.toDisplay().length <= 24 ? `det A = ${det.toDisplay()} (${word})` : `Result: A is ${word}`,
    narration: `The determinant of A is ${det.toSpeech()}, so A is ${word}.${reason}`,
    explanation: det.isZero()
      ? `The determinant is 0, so A is singular (not invertible).${reason}`
      : `The determinant is non-zero, so A is invertible.${reason}`,
    explanationTex: extra.tex ?? `\\det A = ${det.toTex()}`,
    group: 'Result',
    final: true,
    matrices: [matrixView('A', a, { label: 'A', ariaName: 'Matrix A', ...(extra.key ? { key: extra.key } : {}), ...(extra.roles ? { roles: extra.roles } : {}) })],
    annotations: [verdictCallout(det)],
    result: { label: 'Determinant', tex: `\\det A = ${det.toTex()}` },
  };
  if (extra.why) step.why = extra.why;
  return step;
}

function introStep(id: string, a: Matrix, method: DetMethod, key?: (i: number, j: number) => string): Step {
  const n = a.length;
  const reason = zeroLineReason(a);
  const goal =
    method === 'row'
      ? 'Goal: reach upper-triangular form with row swaps and by adding multiples of one row to another, while tracking how the determinant changes. Row scaling is never used, so only swaps change it (each one flips the sign).'
      : 'Goal: expand the determinant along one row or column into smaller determinants (minors), each with a checkerboard sign.';
  const annotations: Annotation[] = [];
  if (reason) annotations.push({ kind: 'callout', tone: 'info', text: `${reason} We still run the method to see how it shows up.` });
  const step: Step = {
    id,
    title: 'Start with A',
    narration: `This is the ${n} by ${n} matrix A. ${goal}`,
    explanation: goal,
    explanationTex: `A = ${matrixTex(a)}`,
    group: 'Setup',
    matrices: [matrixView('A', a, { label: 'A', ariaName: 'Matrix A', ...(key ? { key } : {}) })],
  };
  if (annotations.length) step.annotations = annotations;
  return step;
}

// ---- n = 1 and n = 2 -------------------------------------------------------------------

function oneByOneSteps(a: Matrix): Step[] {
  const x = at(a, 0, 0);
  const word = verdictWord(x);
  return [
    {
      id: 'det-1',
      title: x.toDisplay().length <= 24 ? `1×1 determinant: det A = ${x.toDisplay()}` : '1×1 determinant',
      narration: `The determinant of a 1 by 1 matrix is its only entry, ${x.toSpeech()}. So A is ${word}.`,
      explanation: `The determinant of a 1×1 matrix is its only [[result:entry]]. A is ${word}.`,
      explanationTex: `\\det A = \\det ${matrixTex(a)} = ${x.toTex()}`,
      group: 'Result',
      final: true,
      matrices: [matrixView('A', a, { label: 'A', ariaName: 'Matrix A', roles: () => ['result'] })],
      annotations: [verdictCallout(x)],
      result: { label: 'Determinant', tex: `\\det A = ${x.toTex()}` },
    },
  ];
}

const TAGS = [
  ['a', 'b'],
  ['c', 'd'],
] as const;

function twoByTwoSteps(a: Matrix, method: DetMethod): Step[] {
  const ids = stepIds('det');
  const [p, q] = [at(a, 0, 0), at(a, 0, 1)];
  const [r, s] = [at(a, 1, 0), at(a, 1, 1)];
  const det = p.mul(s).sub(q.mul(r));
  const intro = introStep(ids(), a, method);
  intro.explanation = `For a 2×2 matrix the determinant has a direct formula, ad − bc, so ${method === 'row' ? 'row reduction' : 'cofactor expansion'} is not needed.`;
  intro.narration = `This is the 2 by 2 matrix A. For a 2 by 2 matrix the determinant has a direct formula: a times d minus b times c.`;
  intro.annotations = [...(intro.annotations ?? []), { kind: 'callout', tone: 'info', text: 'For 2×2 matrices both methods reduce to the formula ad − bc.' }];
  const main = roleTex('result', 'ad');
  const anti = roleTex('pivot', 'bc');
  const formula: Step = {
    id: ids(),
    title: '2×2 determinant: ad − bc',
    narration: `Multiply the main diagonal, a times d, which is ${p.toSpeech()} times ${s.toSpeech()}. Subtract the other diagonal, b times c, which is ${q.toSpeech()} times ${r.toSpeech()}. The result is ${det.toSpeech()}.`,
    explanation: 'Multiply the [[result:main diagonal]] (a·d), then subtract the product of the [[pivot:other diagonal]] (b·c).',
    explanationTex: `\\det A = ${main} - ${anti} = ${roleTex('result', `${factorTex(p)}\\cdot ${factorTex(s)}`)} - ${roleTex('pivot', `${factorTex(q)}\\cdot ${factorTex(r)}`)} = ${det.toTex()}`,
    group: 'Formula',
    matrices: [
      matrixView('A', a, {
        label: 'A',
        ariaName: 'Matrix A',
        decoration: 'det-bars',
        roles: (i, j) => (i === j ? ['result'] : ['pivot']),
        tag: (i, j) => TAGS[i]![j]!,
      }),
    ],
    result: { label: 'Value', tex: `\\det A = ${det.toTex()}` },
    why: 'The 2×2 formula is the cofactor expansion of a 2×2 matrix: a times the 1×1 minor d, minus b times the 1×1 minor c. It is also what row reduction gives: a · (d − (c/a)·b) = ad − bc.',
  };
  return [intro, formula, finalStep(ids(), a, det, { roles: (i, j) => (i === j ? ['result'] : ['pivot']), tex: `\\det A = ${factorTex(p)}\\cdot ${factorTex(s)} - ${factorTex(q)}\\cdot ${factorTex(r)} = ${det.toTex()}` })];
}

// ---- row reduction ---------------------------------------------------------------------

function swapChips(swaps: number): Annotation[] {
  return Array.from({ length: swaps }, (_, k): Annotation => ({ kind: 'chip', tex: '\\times(-1)', tone: 'pivot', label: `Swap ${k + 1}` }));
}

function soFar(swaps: number): { label: string; tex: string } {
  const sign = swaps === 0 ? '' : swaps % 2 === 0 ? '(+1)\\cdot ' : '(-1)\\cdot ';
  return { label: 'So far', tex: `\\det A = ${sign}\\det(\\text{current matrix})` };
}

function rowReductionSteps(a: Matrix): Step[] {
  const n = a.length;
  const ids = stepIds('det');
  const trace = eliminate(a);
  let rowIds = a.map((_, i) => i);
  const keyFor = (ids_: number[]) => (i: number, j: number) => rowCellKey('A', ids_[i]!, j);
  const steps: Step[] = [introStep(ids(), a, 'row', keyFor(rowIds))];
  let swaps = 0;
  let cur = clone(a);

  const view = (m: Matrix, roles: (i: number, j: number) => Role[] | undefined, label = 'A') =>
    matrixView('A', m, { label, ariaName: 'Matrix A', roles, key: keyFor(rowIds) });

  // Group the ops by pivot column so each column gets its "pivot" or "swap" step first.
  for (let j = 0; j < n; j++) {
    if (trace.singularColumn === j) break;
    const colOps = trace.ops.filter((o) => o.pivot.col === j);
    const swapOp = colOps.find((o) => o.op.kind === 'swap');
    const elimOps = colOps.filter((o) => o.op.kind === 'add');
    const group = `Column ${j + 1}`;
    const belowRoles = (i: number, c: number): Role[] | undefined => (i === j && c === j ? ['pivot'] : c === j && i > j ? ['current'] : undefined);

    if (swapOp && swapOp.op.kind === 'swap') {
      const op = swapOp.op;
      const next = [...rowIds];
      next[op.i] = rowIds[op.j]!;
      next[op.j] = rowIds[op.i]!;
      rowIds = next;
      swaps++;
      cur = swapOp.after;
      const pv = at(cur, j, j);
      steps.push({
        id: ids(),
        title: `Swap rows ${op.i + 1} and ${op.j + 1}`,
        narration: `${rowOpSpeech(op)} The entry in row ${j + 1}, column ${j + 1} is 0, so it cannot be a pivot. Row ${op.j + 1} is the first row below with a non-zero entry in column ${j + 1}, so swap it up. Swapping two rows changes the sign of the determinant.`,
        explanation: `The pivot position in column ${j + 1} holds 0, so bring up row ${op.j + 1}, the first row below with a non-zero entry. The new [[pivot:pivot]] is ${pv.toDisplay()}. A row swap changes the sign of the determinant: factor × (−1).`,
        explanationTex: `${rowOpTex(op)} \\quad\\Rightarrow\\quad \\det \\text{ changes sign: } \\times(-1)`,
        group,
        matrices: [view(cur, (i, c) => (i === j && c === j ? ['pivot'] : i === op.i || i === op.j ? ['changed'] : undefined))],
        annotations: [{ kind: 'rowop', matrixKey: 'A', targetRow: op.i, sourceRow: op.j, tex: rowOpTex(op) }, ...swapChips(swaps)],
        result: soFar(swaps),
        compound: true,
        why: 'Swapping two rows of a matrix multiplies its determinant by −1. We count the swaps s and multiply by (−1)^s at the end.',
      });
    } else if (j < n - 1) {
      const pv = at(cur, j, j);
      const nothingBelow = elimOps.length === 0;
      steps.push({
        id: ids(),
        title: `Pivot in column ${j + 1}`,
        narration: `The pivot for column ${j + 1} is ${pv.toSpeech()}, in row ${j + 1}. ${nothingBelow ? 'The entries below it are already 0, so this column needs no work.' : 'Next, clear the non-zero entries below it.'}`,
        explanation: `The [[pivot:pivot]] for column ${j + 1} is the entry in row ${j + 1}, column ${j + 1}: it is non-zero, so no swap is needed. ${nothingBelow ? 'The entries [[current:below it]] are already 0.' : 'Use it to clear the entries [[current:below it]].'}`,
        explanationTex: `\\text{pivot } a_{${j + 1}${j + 1}} = ${pv.toTex()} \\neq 0`,
        group,
        matrices: [view(cur, belowRoles)],
        annotations: [{ kind: 'band', matrixKey: 'A', axis: 'col', index: j }, ...swapChips(swaps)],
        result: soFar(swaps),
      });
    }

    for (const e of elimOps) {
      if (e.op.kind !== 'add') continue;
      const op = e.op;
      const k = op.target;
      const x = at(e.before, k, j);
      const y = at(e.before, j, j);
      const mult = x.div(y);
      cur = e.after;
      steps.push({
        id: ids(),
        title: `Clear row ${k + 1}, column ${j + 1}`,
        narration: `${rowOpSpeech(op)} The multiplier is ${x.toSpeech()} divided by the pivot ${y.toSpeech()}, which is ${mult.toSpeech()}. Adding a multiple of one row to another does not change the determinant.`,
        explanation: `Make the entry in row ${k + 1}, column ${j + 1} [[changed:zero]]: subtract ${mult.toDisplay()} times the [[current:pivot row]] (multiplier = entry ÷ [[pivot:pivot]]). This does not change the determinant.`,
        explanationTex: `${rowOpTex(op)}, \\qquad m = \\frac{a_{${k + 1}${j + 1}}}{a_{${j + 1}${j + 1}}} = \\frac{${x.toTex()}}{${y.toTex()}} = ${mult.toTex()}`,
        group,
        matrices: [
          view(cur, (i, c) => {
            if (i === j && c === j) return ['pivot'];
            if (i === k && c === j) return ['zero', 'changed'];
            if (i === k) return ['changed'];
            if (i === j) return ['current'];
            return undefined;
          }),
        ],
        annotations: [{ kind: 'rowop', matrixKey: 'A', targetRow: k, sourceRow: j, tex: rowOpTex(op) }, ...swapChips(swaps)],
        result: soFar(swaps),
        compound: true,
        why: 'Adding a multiple of one row to another row does not change the determinant: by linearity it adds a multiple of the determinant of a matrix with two equal rows, which is 0.',
      });
    }
  }

  if (trace.singularColumn !== null) {
    const j = trace.singularColumn;
    steps.push({
      id: ids(),
      title: `No pivot in column ${j + 1}: singular`,
      narration: `Every entry in column ${j + 1} from row ${j + 1} down is 0, so there is no pivot and no row swap can produce one. The matrix is singular and its determinant is 0.`,
      explanation: `Every entry of column ${j + 1} from row ${j + 1} down is [[current:0]], so no swap can produce a pivot. The triangular form would have a 0 on the diagonal, so the matrix is singular and det A = 0.`,
      explanationTex: `a_{${j + 1}${j + 1}} = \\cdots = a_{${n}${j + 1}} = 0 \\quad\\Rightarrow\\quad \\det A = 0`,
      group: `Column ${j + 1}`,
      matrices: [view(cur, (i, c) => (c === j && i >= j ? ['zero', 'current'] : undefined))],
      annotations: [{ kind: 'band', matrixKey: 'A', axis: 'col', index: j }, ...swapChips(swaps), { kind: 'callout', tone: 'warning', text: `Column ${j + 1} has no pivot, so the matrix is singular: det A = 0.` }],
      result: { label: 'So far', tex: '\\det A = 0' },
      why: 'If a column has no pivot, the columns of A are linearly dependent, and a matrix with dependent columns has determinant 0.',
    });
    steps.push(finalStep(ids(), cur, Fraction.ZERO, { reason: zeroLineReason(a) ?? `Column ${j + 1} has no pivot.`, key: keyFor(rowIds), tex: '\\det A = 0', roles: (i, c) => (c === j && i >= j ? ['zero', 'current'] : undefined) }));
    return steps;
  }

  // Upper-triangular: det = (−1)^s ∏ uᵢᵢ
  const u = trace.upper;
  const diag = u.map((row, i) => row[i]!);
  const s = trace.swaps;
  const product = diag.map((d) => factorTex(d)).join(' \\cdot ');
  const prodTex = `(-1)^{${s}} \\cdot ${product} = ${trace.det.toTex()}`;
  const diagSpeech = diag.map((d) => d.toSpeech()).join(' times ');
  steps.push({
    id: ids(),
    title: 'Triangular form: multiply the diagonal',
    narration: `The matrix is now upper triangular. Its determinant is the product of the diagonal entries, ${diagSpeech}. With ${s} ${s === 1 ? 'swap' : 'swaps'}, multiply by minus 1 to the power ${s}. So the determinant of A is ${trace.det.toSpeech()}.`,
    explanation: `The matrix is upper triangular (U), so its determinant is the product of the [[result:diagonal entries]]. ${s === 0 ? 'No rows were swapped, so the sign stays.' : `${s} row ${s === 1 ? 'swap contributes' : 'swaps contribute'} a factor of (−1) each.`}`,
    explanationTex: `\\det A = (-1)^{s}\\, u_{11}\\cdots u_{${n}${n}} = ${prodTex}`,
    group: 'Result',
    matrices: [view(u, (i, c) => (i === c ? ['result'] : i > c ? ['zero'] : undefined), 'U')],
    annotations: [...swapChips(s)],
    result: { label: 'Determinant', tex: `\\det A = ${trace.det.toTex()}` },
    why: 'The determinant of a triangular matrix is the product of its diagonal: expanding along the first column always leaves exactly one non-zero term.',
  });
  steps.push(finalStep(ids(), u, trace.det, { key: keyFor(rowIds), tex: `\\det A = ${prodTex}` }));
  // The final card shows U with its diagonal as the result.
  const last = steps[steps.length - 1]!;
  last.matrices = [view(u, (i, c) => (i === c ? ['result'] : undefined), 'U')];
  return steps;
}

// ---- cofactor expansion ----------------------------------------------------------------

function cofactorSteps(a: Matrix, requested: 'auto' | ExpansionLine): Step[] {
  const n = a.length;
  const ids = stepIds('det');
  const auto = chooseExpansionLine(a, (x) => x.isZero());
  const outOfRange = requested !== 'auto' && requested.index >= n;
  const line = requested === 'auto' || outOfRange ? auto : requested;
  const intro = introStep(ids(), a, 'cofactor');
  const zerosOn = (l: ExpansionLine): number => (l.kind === 'row' ? a[l.index]!.filter((x) => x.isZero()).length : a.filter((r) => r[l.index]!.isZero()).length);
  const notes: Annotation[] = [];
  if (outOfRange) notes.push({ kind: 'callout', tone: 'info', text: `A ${n}×${n} matrix has no ${lineName(requested)}, so the automatic choice (${lineName(auto)}) is used.` });
  intro.annotations = [...(intro.annotations ?? []), ...notes];

  const root = cofactorExpand(a, RationalRing, { line });
  const expansion = cofactorExpansionSteps(root, { ids, detTex: '\\det A', detSpeech: 'the determinant of A', group: 'Expand' });
  const first = expansion[0];
  if (first) {
    const userChosen = requested !== 'auto' && !outOfRange;
    const count = zerosOn(line);
    const zeros = `${count} ${count === 1 ? 'zero' : 'zeros'}`;
    const choice = userChosen
      ? `You chose ${lineName(line)} (${zeros}). The automatic choice would be ${lineName(auto)}, the line with the most zeros.`
      : `${cap(lineName(line))} has the most zeros (${zeros}); ties go to the lowest index, rows before columns.`;
    first.narration = `Expand the determinant of A along ${lineName(line)}. ${choice} Each zero entry removes a whole term. Signs follow the checkerboard pattern plus, minus, plus.`;
    first.explanation = `Expand along ${lineName(line)}. ${choice} Each entry is multiplied by its sign (checkerboard pattern) and its minor.`;
    first.why = 'The sign of the term for entry (i, j) is (−1)^(i+j): plus on the main diagonal, alternating like a checkerboard. Any row or column gives the same determinant, so picking one with many zeros saves work.';
  }
  return [intro, ...expansion, finalStep(ids(), a, root.det, { reason: zeroLineReason(a), roles: (i, j) => ((line.kind === 'row' ? i : j) === line.index ? ['result'] : undefined) })];
}

// ---- entry point -----------------------------------------------------------------------

export function determinantSteps(a: Matrix, options: DeterminantOptions): ComputeResult {
  const n = a.length;
  if (n === 0 || !isSquare(a)) return { ok: false, message: 'The determinant needs a square matrix.', detail: 'Use the Size control to make A n×n.' };
  if (n > MAX_SIZE) return { ok: false, message: `Matrices up to ${MAX_SIZE}×${MAX_SIZE} are supported.`, detail: 'Make the matrix smaller.' };
  if (options.method === 'cofactor' && n > MAX_COFACTOR_SIZE) {
    return { ok: false, message: COFACTOR_LIMIT_MESSAGE, detail: 'Switch to the Row reduction tab, or make the matrix 4×4 or smaller.' };
  }
  if (n === 1) return { ok: true, steps: oneByOneSteps(a) };
  if (n === 2) return { ok: true, steps: twoByTwoSteps(a, options.method) };
  return { ok: true, steps: options.method === 'cofactor' ? cofactorSteps(a, options.line) : rowReductionSteps(a) };
}
